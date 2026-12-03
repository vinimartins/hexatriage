import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { D1DatabaseLike, D1KeyRecordStore, D1PreparedLike } from './d1KeyRecordStore';
import { KeyVault } from './keyVault';

// Adaptador de teste: expõe um SQLite local com a mesma forma de chamada do D1 (prepare/bind/first/run).
function sqliteComoD1(db: DatabaseSync): D1DatabaseLike {
  return {
    prepare(sql: string): D1PreparedLike {
      const stmt = db.prepare(sql);
      let params: unknown[] = [];
      const preparado: D1PreparedLike = {
        bind(...valores: unknown[]) {
          params = valores;
          return preparado;
        },
        async first<T>() {
          const linha = stmt.get(...(params as never[]));
          return (linha ?? null) as T | null;
        },
        async run() {
          stmt.run(...(params as never[]));
          return { success: true };
        },
      };
      return preparado;
    },
  };
}

function bancoComMigracao(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync('migrations/0002_chaves_api.sql', 'utf8'));
  return db;
}

const MASTER = Buffer.alloc(32, 5);
const SEGREDO = 'teste-'.repeat(6);

test('migração cria a tabela de chaves cifradas', () => {
  const db = bancoComMigracao();
  const colunas = db.prepare("PRAGMA table_info('chaves_api')").all().map((c) => c.name);
  assert.deepEqual(colunas, ['tenant_id', 'provider', 'iv', 'tag', 'ciphertext', 'updated_at']);
});

test('migração rejeita provedor fora da lista', () => {
  const db = bancoComMigracao();
  assert.throws(() =>
    db.exec("INSERT INTO chaves_api VALUES ('t1', 'ollama', 'a', 'b', 'c', 'd')")
  );
});

test('cofre sobre D1: salva, lê e decifra', async () => {
  const db = bancoComMigracao();
  const vault = new KeyVault(new D1KeyRecordStore(sqliteComoD1(db)), MASTER);
  await vault.save('cliente-1', 'anthropic', SEGREDO);
  const fonte = await vault.load('cliente-1', 'anthropic');
  assert.equal(fonte.getApiKey(), SEGREDO);
});

test('linha gravada no banco não contém a chave em claro', async () => {
  const db = bancoComMigracao();
  const vault = new KeyVault(new D1KeyRecordStore(sqliteComoD1(db)), MASTER);
  await vault.save('cliente-1', 'openai', SEGREDO);
  const linhas = db.prepare('SELECT * FROM chaves_api').all();
  assert.equal(linhas.length, 1);
  assert.doesNotMatch(JSON.stringify(linhas), new RegExp(SEGREDO));
});

test('salvar de novo substitui a chave do mesmo tenant e provedor', async () => {
  const db = bancoComMigracao();
  const vault = new KeyVault(new D1KeyRecordStore(sqliteComoD1(db)), MASTER);
  await vault.save('cliente-1', 'openai', 'primeira-'.repeat(4));
  await vault.save('cliente-1', 'openai', 'segunda-'.repeat(4));
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM chaves_api').get()?.n, 1);
  const fonte = await vault.load('cliente-1', 'openai');
  assert.equal(fonte.getApiKey(), 'segunda-'.repeat(4));
});

test('tenants diferentes não enxergam a chave uns dos outros', async () => {
  const db = bancoComMigracao();
  const vault = new KeyVault(new D1KeyRecordStore(sqliteComoD1(db)), MASTER);
  await vault.save('cliente-1', 'anthropic', SEGREDO);
  assert.deepEqual(await vault.status('cliente-2', 'anthropic'), { configured: false });
});

test('revogação apaga a linha do banco', async () => {
  const db = bancoComMigracao();
  const vault = new KeyVault(new D1KeyRecordStore(sqliteComoD1(db)), MASTER);
  await vault.save('cliente-1', 'anthropic', SEGREDO);
  await vault.revoke('cliente-1', 'anthropic');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM chaves_api').get()?.n, 0);
});
