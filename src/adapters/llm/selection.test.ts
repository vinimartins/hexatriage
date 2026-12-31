import test from 'node:test';
import assert from 'node:assert/strict';
import { MissingCredentialError } from './credentials';
import { normalizeLocalBaseUrl } from './localProvider';
import { createDiagnosisModel, selecaoDoN1, selectionFromEnv } from './modelFactory';
import type { FetchLike } from './providers';

const CPF = '123.456.789-09';
const ticket = { id: 'T-9', title: 'Erro', description: `Cliente ${CPF} sem acesso` };
const files = [{ path: 'src/a.ts', content: 'export const a = 1;' }];

type Captured = Array<{ url: string; init: RequestInit }>;

function fakeFetch(body: unknown, captured: Captured, status = 200): FetchLike {
  return async (url, init) => {
    captured.push({ url, init });
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  };
}

test('seleção vem do ambiente e exige provedor e modelo', () => {
  assert.throws(() => selectionFromEnv({}), /HEXATRIAGE_PROVIDER/);
  assert.throws(() => selectionFromEnv({ HEXATRIAGE_PROVIDER: 'ollama' }), /HEXATRIAGE_MODEL/);
  const selection = selectionFromEnv({
    HEXATRIAGE_PROVIDER: 'ollama',
    HEXATRIAGE_MODEL: 'qwen-local',
    OLLAMA_BASE_URL: 'http://127.0.0.1:11434',
  });
  assert.deepEqual(selection, { provider: 'ollama', model: 'qwen-local', baseUrl: 'http://127.0.0.1:11434' });
});

test('provedor desconhecido não ecoa o valor (que pode ser uma chave colada por engano)', () => {
  const leaked = 'teste-'.repeat(5);
  assert.throws(
    () => selectionFromEnv({ HEXATRIAGE_PROVIDER: leaked, HEXATRIAGE_MODEL: 'x' }),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.doesNotMatch(error.message, new RegExp(leaked));
      return true;
    }
  );
});

test('modelo local não exige chave e não envia cabeçalho de autorização', async () => {
  const captured: Captured = [];
  const model = createDiagnosisModel(
    { provider: 'ollama', model: 'qwen-local' },
    { env: {}, fetch: fakeFetch({ message: { content: '{"rootCause":"ok","blastRadiusFiles":[]}' } }, captured) }
  );
  const diagnosis = await model.diagnose(ticket, files);
  assert.equal(diagnosis.rootCause, 'ok');
  assert.equal(captured[0].url, 'http://localhost:11434/api/chat');
  const headers = captured[0].init.headers as Record<string, string>;
  assert.equal(headers.authorization, undefined);
  assert.equal(headers['x-api-key'], undefined);
  const body = JSON.parse(String(captured[0].init.body));
  assert.equal(body.stream, false);
  assert.equal(body.format, 'json');
});

test('CPF não sai nem para o modelo local, e a redação é registrada', async () => {
  const captured: Captured = [];
  const events: unknown[] = [];
  const model = createDiagnosisModel(
    { provider: 'ollama', model: 'qwen-local', baseUrl: 'http://10.0.0.5:11434' },
    {
      env: {},
      fetch: fakeFetch({ message: { content: '{"rootCause":"ok","blastRadiusFiles":[]}' } }, captured),
      onRedaction: (event) => events.push(event),
    }
  );
  await model.diagnose(ticket, files);
  assert.equal(captured[0].url, 'http://10.0.0.5:11434/api/chat');
  assert.doesNotMatch(String(captured[0].init.body), new RegExp(CPF.replace(/\./g, '\\.')));
  assert.equal(events.length, 1);
});

test('URL base do modelo local é validada', () => {
  assert.equal(normalizeLocalBaseUrl('http://localhost:11434/'), 'http://localhost:11434');
  assert.throws(() => normalizeLocalBaseUrl('file:///etc/passwd'), /http ou https/);
  assert.throws(() => normalizeLocalBaseUrl('http://user:senha@host:11434'), /credenciais/);
  assert.throws(() => normalizeLocalBaseUrl('não é url'), /inválida/);
});

test('provedor em nuvem sem chave falha antes de qualquer chamada de rede', async () => {
  const captured: Captured = [];
  const model = createDiagnosisModel(
    { provider: 'anthropic', model: 'claude-sonnet-5-5' },
    { env: {}, fetch: fakeFetch({}, captured) }
  );
  await assert.rejects(model.diagnose(ticket, files), MissingCredentialError);
  assert.equal(captured.length, 0);
});

test('provedor OpenAI escolhido pelo ambiente usa a chave do ambiente', async () => {
  const captured: Captured = [];
  const key = 'teste-chave-openai-'.repeat(2);
  const model = createDiagnosisModel(
    { provider: 'openai', model: 'modelo-configurado' },
    {
      env: { OPENAI_API_KEY: key },
      fetch: fakeFetch({ choices: [{ message: { content: '{"rootCause":"ok","blastRadiusFiles":[]}' } }] }, captured),
    }
  );
  await model.diagnose(ticket, files);
  assert.equal((captured[0].init.headers as Record<string, string>).authorization, `Bearer ${key}`);
});

test('N1 usa o modelo principal, salvo escolha própria', () => {
  const principal = { provider: 'claude-code', model: 'sonnet', baseUrl: undefined } as const;
  assert.equal(selecaoDoN1({}, principal), principal);
  assert.equal(selecaoDoN1({ HEXATRIAGE_N1_MODEL: 'haiku' }, principal).provider, 'claude-code');
  assert.equal(selecaoDoN1({ HEXATRIAGE_N1_PROVIDER: 'ollama', HEXATRIAGE_N1_MODEL: 'local' }, principal).provider, 'ollama');
  assert.throws(() => selecaoDoN1({ HEXATRIAGE_N1_PROVIDER: 'ollama' }, principal), /HEXATRIAGE_N1_MODEL/);
});
