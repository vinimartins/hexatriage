import test from 'node:test';
import assert from 'node:assert/strict';
import { MissingCredentialError, envCredentialSource } from './credentials';
import { DeepSeekDiagnosisModel } from './deepseekProvider';
import { createDiagnosisModel } from './modelFactory';
import type { TokenUsage } from './budget';
import type { FetchLike } from './providers';

const CPF = '111.444.777-35';
const KEY = 'teste-'.repeat(5);
const ticket = { id: 'T-3', title: 'Totais', description: `Cliente ${CPF} com totais duplicados` };
const files = [{ path: 'src/totais.ts', content: 'export const total = itens.reduce((a, b) => a + b, 0);' }];

type Captured = Array<{ url: string; init: RequestInit }>;

function fakeFetch(body: unknown, captured: Captured, status = 200): FetchLike {
  return async (url, init) => {
    captured.push({ url, init });
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  };
}

const reply = (text: string) => ({ choices: [{ message: { content: text } }] });

test('DeepSeek usa Bearer, max_tokens e não envia store', async () => {
  const captured: Captured = [];
  const model = new DeepSeekDiagnosisModel({
    model: 'deepseek-v4-flash',
    credentials: envCredentialSource('deepseek', 'DEEPSEEK_API_KEY', { DEEPSEEK_API_KEY: KEY }),
    fetch: fakeFetch(reply('{"rootCause":"ok","blastRadiusFiles":[]}'), captured),
  });
  await model.diagnose(ticket, files);
  assert.equal(captured[0].url, 'https://api.deepseek.com/chat/completions');
  assert.equal((captured[0].init.headers as Record<string, string>).authorization, `Bearer ${KEY}`);
  const body = JSON.parse(String(captured[0].init.body));
  assert.equal(body.max_tokens, 1024);
  assert.equal(body.store, undefined);
  assert.equal(body.max_completion_tokens, undefined);
  assert.deepEqual(body.response_format, { type: 'json_object' });
});

test('CPF não sai para o DeepSeek pela factory', async () => {
  const captured: Captured = [];
  const model = createDiagnosisModel(
    { provider: 'deepseek', model: 'deepseek-v4-flash' },
    {
      env: { DEEPSEEK_API_KEY: KEY },
      fetch: fakeFetch(reply('{"rootCause":"ok","blastRadiusFiles":[]}'), captured),
    }
  );
  await model.diagnose(ticket, files);
  assert.doesNotMatch(String(captured[0].init.body), /111\.444\.777-35/);
});

test('DeepSeek sem chave não faz chamada de rede', async () => {
  const captured: Captured = [];
  const model = createDiagnosisModel(
    { provider: 'deepseek', model: 'deepseek-v4-flash' },
    { env: {}, fetch: fakeFetch(reply('{}'), captured) }
  );
  await assert.rejects(model.diagnose(ticket, files), MissingCredentialError);
  assert.equal(captured.length, 0);
});

test('erro HTTP do DeepSeek não ecoa corpo nem chave', async () => {
  const captured: Captured = [];
  const model = new DeepSeekDiagnosisModel({
    model: 'deepseek-v4-flash',
    credentials: envCredentialSource('deepseek', 'DEEPSEEK_API_KEY', { DEEPSEEK_API_KEY: KEY }),
    fetch: fakeFetch({ error: `chave ${KEY} rejeitada` }, captured, 402),
  });
  await assert.rejects(model.diagnose(ticket, files), (error: unknown) => {
    assert.ok(error instanceof Error);
    assert.match(error.message, /HTTP 402/);
    assert.doesNotMatch(error.message, new RegExp(KEY));
    return true;
  });
});

test('DeepSeek também completa texto com o system recebido', async () => {
  const captured: Captured = [];
  const model = new DeepSeekDiagnosisModel({
    model: 'deepseek-v4-flash',
    credentials: envCredentialSource('deepseek', 'DEEPSEEK_API_KEY', { DEEPSEEK_API_KEY: KEY }),
    fetch: fakeFetch(reply('texto do patch'), captured),
  });

  assert.equal(await model.complete('SISTEMA', 'USUARIO'), 'texto do patch');
  const body = JSON.parse(String(captured[0].init.body));
  assert.equal(body.messages[0].content, 'SISTEMA');
  assert.equal(body.messages[1].content, 'USUARIO');
});

test('DeepSeek registra consumo com prompt_tokens e completion_tokens', async () => {
  const usages: TokenUsage[] = [];
  const model = new DeepSeekDiagnosisModel({
    model: 'deepseek-v4-flash',
    credentials: envCredentialSource('deepseek', 'DEEPSEEK_API_KEY', { DEEPSEEK_API_KEY: KEY }),
    onUsage: (usage) => usages.push(usage),
    fetch: fakeFetch({ ...reply('ok'), usage: { prompt_tokens: 21, completion_tokens: 7 } }, []),
  });

  await model.complete('SISTEMA', 'USUARIO');
  assert.deepEqual(usages, [{ inputTokens: 21, outputTokens: 7 }]);
});
