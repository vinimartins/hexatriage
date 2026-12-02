import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DOCKER_QUICKSTART_COMMAND,
  HEXAGONAL_BOUNDARY_RULE,
  HEXAGONAL_CONTEXT_CARDS,
  HEXAGONAL_NODES,
  HEXATRIAGE_FAQS,
  HEXATRIAGE_TIERS,
  HOW_IT_WORKS_PILLARS,
  INTEGRATIONS_STRIP,
  SECURITY_PRINCIPLES,
  SIMULATION_TABS,
  getHexagonalNodeById,
  getSimulationTabById,
  isNodeConnectedTo,
  toggleAccordionId,
  validateOnboardingForm,
} from './hexatriageLogic';
import { TECHNICAL_GLOSSARY, tokenizeGlossaryText } from './pipelineLogic';

test('demo exposes 3 static incident lifecycle fixtures without claiming a real PR', () => {
  assert.equal(SIMULATION_TABS.length, 3);
  assert.deepEqual(
    SIMULATION_TABS.map((t) => t.id),
    ['ingest', 'ast', 'pr']
  );
  const prTab = getSimulationTabById('pr');
  assert.equal(prTab.prHeader?.number, 'EXEMPLO');
  assert.equal(prTab.prHeader?.testsBadge, 'Testes não executados');
  assert.match(prTab.summary, /não gera patch/);
  assert.ok(DOCKER_QUICKSTART_COMMAND.includes('docker build -f docker/Dockerfile.app'));
  assert.equal(INTEGRATIONS_STRIP.length, 7);
});

test('how-it-works pillars, security principles, and hexagonal diagram nodes are complete', () => {
  assert.equal(HOW_IT_WORKS_PILLARS.length, 3);
  assert.equal(SECURITY_PRINCIPLES.length, 4);

  const inbound = HEXAGONAL_NODES.filter((n) => n.group === 'inbound');
  const core = HEXAGONAL_NODES.filter((n) => n.group === 'core');
  const outbound = HEXAGONAL_NODES.filter((n) => n.group === 'outbound');
  assert.equal(inbound.length, 4);
  assert.equal(core.length, 3);
  assert.equal(outbound.length, 2);

  const sentry = getHexagonalNodeById('sentry');
  assert.equal(sentry.label, 'Sentry event_alert');
  assert.equal(isNodeConnectedTo('sentry', 'noise-filter'), true);
  assert.equal(isNodeConnectedTo('sentry', 'ast-analyzer'), false);
  assert.equal(isNodeConnectedTo('sentry', 'slack'), false);
});

test('pricing distinguishes the available self-hosted inbox and CLI from planned hosted tiers', () => {
  assert.deepEqual(
    HEXATRIAGE_TIERS.map((t) => t.id),
    ['community', 'pro', 'enterprise']
  );
  assert.equal(HEXATRIAGE_TIERS[0].price, 'Gratuito');
  assert.equal(HEXATRIAGE_TIERS[1].price, 'Planejado');
  assert.equal(HEXATRIAGE_TIERS[1].highlighted, undefined);
  assert.equal(HEXATRIAGE_TIERS[2].price, 'Planejado');
  assert.ok(HEXATRIAGE_TIERS[0].features.some((feature) => feature.includes('Inbox para Sentry')));
  assert.ok(HEXATRIAGE_TIERS[0].features.some((feature) => feature.includes('API protegida por token')));

  const astFaq = HEXATRIAGE_FAQS.find((f) => f.id === 'ast-languages');
  assert.ok(astFaq?.answer.includes('.ts'));
  assert.ok(astFaq?.answer.includes('não estão implementados'));
  assert.ok(HEXATRIAGE_TIERS[1].description.includes('não há serviço Cloud'));

  assert.deepEqual(toggleAccordionId(['a'], 'b'), ['a', 'b']);
  assert.deepEqual(toggleAccordionId(['a', 'b'], 'a'), ['b']);
});

test('validateOnboardingForm validates required fields and sanitizes input', () => {
  const invalid = validateOnboardingForm({
    name: 'A',
    email: 'bad',
    company: 'X',
    tierId: 'pro',
    stack: 'TS',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.name);
  assert.ok(invalid.errors.email);
  assert.ok(invalid.errors.company);
  assert.ok(invalid.errors.stack);

  const valid = validateOnboardingForm({
    name: '  Lucas Almeida ',
    email: ' lucas@acme.dev ',
    company: ' Acme Pay ',
    tierId: 'pro',
    stack: ' TypeScript, Sentry, Postgres ',
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.sanitized.name, 'Lucas Almeida');
  assert.equal(valid.sanitized.email, 'lucas@acme.dev');
});

test('Hexatriage technical jargons tokenize into informative glossary entries', () => {
  const sample =
    'Open-Source Core Self-Hosted via Docker com observabilidade, AST, webhook HMAC, BYOK, Ollama, Zero-Data Retention, VPC Peering, SSO SAML, RBAC e plano de rollback sem auto-merge.';
  const termKeys = tokenizeGlossaryText(sample)
    .filter((t) => t.type === 'term')
    .map((t) => t.key);

  for (const expected of [
    'open_core',
    'self_hosted',
    'docker',
    'observabilidade',
    'ast',
    'webhook',
    'hmac',
    'byok',
    'ollama',
    'zero_data_retention',
    'vpc_peering',
    'sso_rbac',
    'rollback',
    'auto_merge',
  ] as const) {
    assert.ok(termKeys.includes(expected), `Expected glossary token for ${expected}`);
    assert.ok(TECHNICAL_GLOSSARY[expected].summary.length > 20);
  }

  const archSample =
    'Adoção em Strangler Fig para legado e Greenfield para novos projetos usando ORM, Controllers, Fakes & Stubs e Adapters.';
  const archKeys = tokenizeGlossaryText(archSample)
    .filter((t) => t.type === 'term')
    .map((t) => t.key);

  for (const expected of [
    'strangler_fig',
    'greenfield',
    'orm',
    'controller',
    'fakes_stubs',
    'adapter_layer',
  ] as const) {
    assert.ok(archKeys.includes(expected), `Expected architecture glossary token for ${expected}`);
    assert.ok(TECHNICAL_GLOSSARY[expected].summary.length > 20);
  }
});

test('hexagonal context cards cover both sustentacao (legacy) and greenfield projects', () => {
  assert.equal(HEXAGONAL_CONTEXT_CARDS.length, 2);
  assert.deepEqual(
    HEXAGONAL_CONTEXT_CARDS.map((c) => c.id),
    ['sustentacao', 'greenfield']
  );
  for (const card of HEXAGONAL_CONTEXT_CARDS) {
    assert.equal(card.points.length, 4);
  }
  assert.ok(HEXAGONAL_BOUNDARY_RULE.summary.includes('Ports & Adapters'));
});
