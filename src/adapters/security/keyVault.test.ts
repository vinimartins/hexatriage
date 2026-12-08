import test from 'node:test';
import assert from 'node:assert/strict';
import { KeyVault, MemoryKeyRecordStore, parseMasterKey, EncryptedKeyRecord } from './keyVault';

const MASTER = Buffer.alloc(32, 7);
const SECRET = 'teste-'.repeat(6);

function vaultWith(store = new MemoryKeyRecordStore(), master = MASTER) {
  return { store, vault: new KeyVault(store, master, () => new Date('2026-12-03T12:00:00Z')) };
}

test('chave salva é recuperada somente por meio da fonte de credencial', async () => {
  const { vault } = vaultWith();
  await vault.save('cliente-1', 'anthropic', SECRET);
  const source = await vault.load('cliente-1', 'anthropic');
  assert.equal(source.getApiKey(), SECRET);
  assert.equal(source.provider, 'anthropic');
});

test('cofre aceita DeepSeek como provedor com chave de API', async () => {
  const { store, vault } = vaultWith();
  await vault.save('cliente-1', 'deepseek', SECRET);
  const record = await store.get('cliente-1', 'deepseek');
  assert.equal(record?.provider, 'deepseek');
  const source = await vault.load('cliente-1', 'deepseek');
  assert.equal(source.getApiKey(), SECRET);
  assert.equal(source.provider, 'deepseek');
});

test('registro armazenado não contém a chave em claro', async () => {
  const { store, vault } = vaultWith();
  await vault.save('cliente-1', 'openai', SECRET);
  const record = await store.get('cliente-1', 'openai');
  assert.ok(record);
  assert.doesNotMatch(JSON.stringify(record), new RegExp(SECRET));
});

test('registro copiado para outro tenant não decifra', async () => {
  const { store, vault } = vaultWith();
  await vault.save('cliente-1', 'openai', SECRET);
  const record = (await store.get('cliente-1', 'openai')) as EncryptedKeyRecord;
  await store.put({ ...record, tenantId: 'cliente-2' });
  const source = await vault.load('cliente-2', 'openai');
  assert.throws(() => source.getApiKey(), (error: unknown) => {
    assert.ok(error instanceof Error);
    assert.doesNotMatch(error.message, new RegExp(SECRET));
    return /Falha ao decifrar/.test(error.message);
  });
});

test('texto cifrado alterado é detectado', async () => {
  const { store, vault } = vaultWith();
  await vault.save('cliente-1', 'anthropic', SECRET);
  const record = (await store.get('cliente-1', 'anthropic')) as EncryptedKeyRecord;
  const bytes = Buffer.from(record.ciphertext, 'base64');
  bytes[0] ^= 0xff;
  await store.put({ ...record, ciphertext: bytes.toString('base64') });
  const source = await vault.load('cliente-1', 'anthropic');
  assert.throws(() => source.getApiKey(), /Falha ao decifrar/);
});

test('chave-mestra diferente não decifra registros existentes', async () => {
  const store = new MemoryKeyRecordStore();
  await new KeyVault(store, MASTER).save('cliente-1', 'openai', SECRET);
  const other = new KeyVault(store, Buffer.alloc(32, 9));
  const source = await other.load('cliente-1', 'openai');
  assert.throws(() => source.getApiKey(), /Falha ao decifrar/);
});

test('revogação remove a chave e nada volta a decifrar', async () => {
  const { vault } = vaultWith();
  await vault.save('cliente-1', 'openai', SECRET);
  await vault.revoke('cliente-1', 'openai');
  assert.deepEqual(await vault.status('cliente-1', 'openai'), { configured: false });
  await assert.rejects(vault.load('cliente-1', 'openai'), /Nenhuma credencial salva/);
});

test('status informa configuração e data sem revelar a chave', async () => {
  const { vault } = vaultWith();
  await vault.save('cliente-1', 'anthropic', SECRET);
  const status = await vault.status('cliente-1', 'anthropic');
  assert.deepEqual(status, { configured: true, updatedAt: '2026-12-03T12:00:00.000Z' });
});

test('entradas inválidas são recusadas sem ecoar a chave', async () => {
  const { vault } = vaultWith();
  await assert.rejects(vault.save('cliente com espaço', 'openai', SECRET), /tenant inválido/);
  await assert.rejects(
    vault.save('cliente-1', 'ollama', SECRET),
    /anthropic, openai ou deepseek/
  );
  await assert.rejects(vault.save('cliente-1', 'openai', '   '), /vazia/);
});

test('chave-mestra é lida em base64 com 32 bytes e não é ecoada em erro', () => {
  assert.throws(() => parseMasterKey(undefined), /HEXATRIAGE_MASTER_KEY/);
  const short = 'curta-nao-real';
  assert.throws(() => parseMasterKey(short), (error: unknown) => {
    assert.ok(error instanceof Error);
    assert.doesNotMatch(error.message, new RegExp(short));
    return /32 bytes/.test(error.message);
  });
  const valid = Buffer.alloc(32, 3).toString('base64');
  assert.equal(parseMasterKey(valid).length, 32);
});

test('cofre recusa chave-mestra de tamanho errado', () => {
  assert.throws(() => new KeyVault(new MemoryKeyRecordStore(), Buffer.alloc(16)), /32 bytes/);
});
