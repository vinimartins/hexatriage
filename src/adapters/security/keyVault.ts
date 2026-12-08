// Cofre de chaves de API por tenant (cliente). Primitivo para o serviço hospedado.
// - Cifra com AES-256-GCM; a chave-mestra vem de fora (ambiente ou KMS), nunca do banco.
// - Amarra cada registro ao tenant e ao provedor (AAD): um registro copiado para outro tenant não decifra.
// - Nenhuma função devolve a chave em claro, exceto a CredentialSource usada pelo adaptador no momento da chamada.
// - Mensagens de erro nunca contêm a chave, a chave-mestra ou o texto cifrado.

import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { CredentialSource } from '../llm/credentials';

export type KeyedProvider = 'anthropic' | 'openai' | 'deepseek';

export interface EncryptedKeyRecord {
  tenantId: string;
  provider: KeyedProvider;
  iv: string;
  tag: string;
  ciphertext: string;
  updatedAt: string;
}

export interface KeyRecordStore {
  get(tenantId: string, provider: KeyedProvider): Promise<EncryptedKeyRecord | undefined>;
  put(record: EncryptedKeyRecord): Promise<void>;
  remove(tenantId: string, provider: KeyedProvider): Promise<void>;
}

/** Armazenamento em memória: para testes e desenvolvimento. Não persiste nada. */
export class MemoryKeyRecordStore implements KeyRecordStore {
  private readonly records = new Map<string, EncryptedKeyRecord>();

  async get(tenantId: string, provider: KeyedProvider): Promise<EncryptedKeyRecord | undefined> {
    return this.records.get(slot(tenantId, provider));
  }

  async put(record: EncryptedKeyRecord): Promise<void> {
    this.records.set(slot(record.tenantId, record.provider), record);
  }

  async remove(tenantId: string, provider: KeyedProvider): Promise<void> {
    this.records.delete(slot(tenantId, provider));
  }
}

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_BYTES = 32;
const TENANT_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const PROVIDERS: readonly KeyedProvider[] = ['anthropic', 'openai', 'deepseek'];

/** Lê a chave-mestra em base64 (32 bytes). A mensagem de erro não mostra o valor recebido. */
export function parseMasterKey(raw: string | undefined): Buffer {
  if (!raw || !raw.trim()) {
    throw new Error('Chave-mestra ausente: defina HEXATRIAGE_MASTER_KEY com 32 bytes em base64.');
  }
  const key = Buffer.from(raw.trim(), 'base64');
  if (key.length !== KEY_BYTES) {
    throw new Error('Chave-mestra inválida: são esperados exatamente 32 bytes em base64.');
  }
  return key;
}

function slot(tenantId: string, provider: KeyedProvider): string {
  return `${tenantId}\u0000${provider}`;
}

function aad(tenantId: string, provider: KeyedProvider): Buffer {
  return Buffer.from(`hexatriage:${tenantId}\u0000${provider}`, 'utf8');
}

function assertTenant(tenantId: string): void {
  if (!TENANT_PATTERN.test(tenantId)) {
    throw new Error('Identificador de tenant inválido: use letras, números, "_" ou "-" (até 64 caracteres).');
  }
}

function assertProvider(provider: string): asserts provider is KeyedProvider {
  if (!(PROVIDERS as readonly string[]).includes(provider)) {
    throw new Error('Provedor sem chave de API: use anthropic, openai ou deepseek.');
  }
}

export class KeyVault {
  constructor(
    private readonly store: KeyRecordStore,
    private readonly masterKey: Buffer,
    private readonly now: () => Date = () => new Date()
  ) {
    if (masterKey.length !== KEY_BYTES) {
      throw new Error('Chave-mestra inválida: são esperados exatamente 32 bytes.');
    }
  }

  /** Salva (ou substitui) a chave do tenant para o provedor. */
  async save(tenantId: string, provider: string, apiKey: string): Promise<void> {
    assertTenant(tenantId);
    assertProvider(provider);
    const secret = apiKey.trim();
    if (!secret) throw new Error('Chave de API vazia.');

    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.masterKey, iv, { authTagLength: TAG_BYTES });
    cipher.setAAD(aad(tenantId, provider));
    const ciphertext = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);

    await this.store.put({
      tenantId,
      provider,
      iv: iv.toString('base64'),
      tag: cipher.getAuthTag().toString('base64'),
      ciphertext: ciphertext.toString('base64'),
      updatedAt: this.now().toISOString(),
    });
  }

  /** Devolve uma fonte de credencial. A chave só é decifrada quando o adaptador a pede. */
  async load(tenantId: string, provider: string): Promise<CredentialSource> {
    assertTenant(tenantId);
    assertProvider(provider);
    const record = await this.store.get(tenantId, provider);
    if (!record) throw new Error('Nenhuma credencial salva para este tenant e provedor.');
    return {
      provider,
      getApiKey: () => this.decrypt(record),
    };
  }

  /** Revoga a chave: o registro é removido e não há como recuperá-lo. */
  async revoke(tenantId: string, provider: string): Promise<void> {
    assertTenant(tenantId);
    assertProvider(provider);
    await this.store.remove(tenantId, provider);
  }

  /** Informa se há chave configurada, sem revelar o valor. */
  async status(tenantId: string, provider: string): Promise<{ configured: boolean; updatedAt?: string }> {
    assertTenant(tenantId);
    assertProvider(provider);
    const record = await this.store.get(tenantId, provider);
    return record ? { configured: true, updatedAt: record.updatedAt } : { configured: false };
  }

  private decrypt(record: EncryptedKeyRecord): string {
    try {
      const decipher = createDecipheriv(ALGORITHM, this.masterKey, Buffer.from(record.iv, 'base64'), {
        authTagLength: TAG_BYTES,
      });
      decipher.setAAD(aad(record.tenantId, record.provider));
      decipher.setAuthTag(Buffer.from(record.tag, 'base64'));
      return Buffer.concat([
        decipher.update(Buffer.from(record.ciphertext, 'base64')),
        decipher.final(),
      ]).toString('utf8');
    } catch {
      throw new Error('Falha ao decifrar a credencial: chave-mestra incorreta ou registro alterado.');
    }
  }
}
