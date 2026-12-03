import test from 'node:test';
import assert from 'node:assert/strict';
import { redactSensitiveData } from './piiRedactor';
import { PII_SAMPLE_PAYLOAD } from './presets';

test('pii-redactor masks CPF, CNPJ, email, JWT, DB URI, and AWS key without leaving raw secrets', () => {
  const result = redactSensitiveData(PII_SAMPLE_PAYLOAD);

  assert.equal(result.allDetectedMatchesRedacted, true);
  assert.equal(result.coverage, 'heuristic');
  assert.ok(result.totalMatches >= 6);
  assert.equal(result.categoriesCount.CPF, 1);
  assert.equal(result.categoriesCount.CNPJ, 1);
  assert.equal(result.categoriesCount.EMAIL, 1);
  assert.equal(result.categoriesCount.DB_URI, 1);
  assert.equal(result.categoriesCount.API_KEY, 1);

  assert.equal(result.redactedText.includes('384.910.224-09'), false);
  assert.equal(result.redactedText.includes('SENHA_FICTICIA'), false);
  assert.equal(result.redactedText.includes('AKIAIOSFODNN7EXAMPLE'), false);
  assert.ok(result.redactedText.includes('[REDACTED:CPF]'));
  assert.ok(result.redactedText.includes('[REDACTED:DB_URI]'));
  assert.ok(result.redactedText.includes('[REDACTED:API_KEY]'));
});

test('pii-redactor keeps clean technical logs untouched', () => {
  const cleanLog = 'INFO WebhookSyncWorker: event OPS-422 deduplicated in 4ms';
  const result = redactSensitiveData(cleanLog);

  assert.equal(result.totalMatches, 0);
  assert.equal(result.redactedText, cleanLog);
});

test('pii-redactor masks common GitHub, GitLab, Slack, npm, and OpenAI token formats', () => {
  // Synthetic Slack token assembled at runtime to avoid secret-scanner false positives.
  const slackTestToken = ['xoxb', '123456789012', '123456789012', 'abcdefghijklmnop'].join('-');
  const tokens = [
    'ghp_123456789012345678901234567890123456',
    'glpat-123456789012345678901234567890',
    slackTestToken,
    'npm_123456789012345678901234567890',
    'sk-proj-123456789012345678901234567890',
  ];
  const result = redactSensitiveData(tokens.join('\n'));

  assert.equal(result.totalMatches, tokens.length);
  assert.equal(result.redactedText.includes('ghp_'), false);
  assert.equal(result.redactedText.includes('glpat-'), false);
  assert.equal(result.redactedText.includes('xoxb-'), false);
  assert.equal(result.redactedText.includes('npm_'), false);
  assert.equal(result.redactedText.includes('sk-proj-'), false);
  assert.equal(result.allDetectedMatchesRedacted, true);
  assert.equal(result.coverage, 'heuristic');
});
