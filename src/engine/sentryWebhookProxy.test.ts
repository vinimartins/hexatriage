import test from 'node:test';
import assert from 'node:assert/strict';
import type { IncomingHttpHeaders } from 'node:http';
import { resolveClientKey, validarProxiesConfiaveis } from './sentryWebhookServer';

function request(remoteAddress: string | undefined, forwardedFor?: string) {
  const headers: IncomingHttpHeaders = {};
  if (forwardedFor !== undefined) headers['x-forwarded-for'] = forwardedFor;
  return { socket: { remoteAddress }, headers };
}

test('sem proxy confiável, o X-Forwarded-For é ignorado', () => {
  assert.equal(resolveClientKey(request('203.0.113.10', '198.51.100.7')), '203.0.113.10');
});

test('X-Forwarded-For de socket não confiável é ignorado', () => {
  assert.equal(
    resolveClientKey(request('203.0.113.10', '198.51.100.7'), ['10.0.0.1']),
    '203.0.113.10'
  );
});

test('socket confiável usa o primeiro IP válido do X-Forwarded-For', () => {
  assert.equal(
    resolveClientKey(request('10.0.0.1', '198.51.100.7, 10.0.0.1'), ['10.0.0.1']),
    '198.51.100.7'
  );
});

test('IPv4 mapeado em IPv6 é normalizado antes da comparação', () => {
  assert.equal(
    resolveClientKey(request('::ffff:10.0.0.1', '198.51.100.7'), ['10.0.0.1']),
    '198.51.100.7'
  );
});

test('cabeçalho inválido ou vazio volta para o IP do socket', () => {
  assert.equal(resolveClientKey(request('10.0.0.1', 'invalido'), ['10.0.0.1']), '10.0.0.1');
  assert.equal(resolveClientKey(request('10.0.0.1', ''), ['10.0.0.1']), '10.0.0.1');
  assert.equal(resolveClientKey(request('10.0.0.1'), ['10.0.0.1']), '10.0.0.1');
});

test('configuração de proxy inválida é recusada', () => {
  assert.throws(() => validarProxiesConfiaveis(['10.0.0.1', 'nao-e-ip']), /IP inválido/);
  assert.deepEqual(validarProxiesConfiaveis(['::ffff:10.0.0.1']), ['10.0.0.1']);
});
