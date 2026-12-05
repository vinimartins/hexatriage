// Armazenamento do cofre de chaves em Cloudflare D1. Recebe o binding por injeção.
// Só guarda texto cifrado: a leitura e a gravação não veem a chave em claro.

import type { EncryptedKeyRecord, KeyedProvider, KeyRecordStore } from './keyVault';

/** Subconjunto da API do D1 usado aqui (compatível com D1Database do Workers). */
export interface D1PreparedLike {
  bind(...values: unknown[]): D1PreparedLike;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<unknown>;
}

export interface D1DatabaseLike {
  prepare(sql: string): D1PreparedLike;
}

interface LinhaChave {
  tenant_id: string;
  provider: KeyedProvider;
  iv: string;
  tag: string;
  ciphertext: string;
  updated_at: string;
}

export class D1KeyRecordStore implements KeyRecordStore {
  constructor(private readonly db: D1DatabaseLike) {}

  async get(tenantId: string, provider: KeyedProvider): Promise<EncryptedKeyRecord | undefined> {
    const linha = await this.db
      .prepare('SELECT tenant_id, provider, iv, tag, ciphertext, updated_at FROM chaves_api WHERE tenant_id = ? AND provider = ?')
      .bind(tenantId, provider)
      .first<LinhaChave>();
    if (!linha) return undefined;
    return {
      tenantId: linha.tenant_id,
      provider: linha.provider,
      iv: linha.iv,
      tag: linha.tag,
      ciphertext: linha.ciphertext,
      updatedAt: linha.updated_at,
    };
  }

  async put(registro: EncryptedKeyRecord): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO chaves_api (tenant_id, provider, iv, tag, ciphertext, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (tenant_id, provider) DO UPDATE SET
           iv = excluded.iv,
           tag = excluded.tag,
           ciphertext = excluded.ciphertext,
           updated_at = excluded.updated_at`
      )
      .bind(registro.tenantId, registro.provider, registro.iv, registro.tag, registro.ciphertext, registro.updatedAt)
      .run();
  }

  async remove(tenantId: string, provider: KeyedProvider): Promise<void> {
    await this.db
      .prepare('DELETE FROM chaves_api WHERE tenant_id = ? AND provider = ?')
      .bind(tenantId, provider)
      .run();
  }
}
