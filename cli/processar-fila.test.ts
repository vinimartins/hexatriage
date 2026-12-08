import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFilaConfig } from './processar-fila';

function configValida(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    connector: { command: 'node', args: ['server.js'] },
    mcp: {
      listTool: 'listar_chamados',
      getTool: 'ver_chamado',
      fields: { id: 'id', title: 'titulo', description: 'descricao' },
    },
    fila: { entrada: 'fila.json', resultados: 'resultados.jsonl' },
    repositorio: { owner: 'dono', repo: 'projeto' },
    sandbox: { testCommand: ['npm', 'test'] },
    ...extra,
  };
}

test('configuração válida usa modo planejar e limite 1 por padrão', () => {
  const { config, problems } = parseFilaConfig(configValida());
  assert.deepEqual(problems, []);
  assert.ok(config);
  assert.equal(config.modo, 'planejar');
  assert.equal(config.limite, 1);
  assert.equal(config.repositorio.owner, 'dono');
  assert.deepEqual(config.sandbox.testCommand, ['npm', 'test']);
});

test('modo executar e limite explícitos são preservados', () => {
  const { config } = parseFilaConfig(configValida({ modo: 'executar', limite: 5 }));
  assert.ok(config);
  assert.equal(config.modo, 'executar');
  assert.equal(config.limite, 5);
});

test('baseRef opcional entra apenas quando é texto', () => {
  const comRef = parseFilaConfig(
    configValida({ repositorio: { owner: 'dono', repo: 'projeto', baseRef: 'develop' } })
  );
  assert.equal(comRef.config?.repositorio.baseRef, 'develop');

  const refInvalida = parseFilaConfig(
    configValida({ repositorio: { owner: 'dono', repo: 'projeto', baseRef: 7 } })
  );
  assert.equal(refInvalida.config, undefined);
  assert.match(refInvalida.problems.join('\n'), /baseRef precisa ser texto/);
});

test('campos obrigatórios ausentes são recusados antes de conectar', () => {
  const semFila = configValida({ fila: undefined });
  assert.match(parseFilaConfig(semFila).problems.join('\n'), /fila é obrigatório/);

  const semRepo = configValida({ repositorio: undefined });
  assert.match(parseFilaConfig(semRepo).problems.join('\n'), /repositorio é obrigatório/);

  const semSandbox = configValida({ sandbox: undefined });
  assert.match(parseFilaConfig(semSandbox).problems.join('\n'), /sandbox é obrigatório/);
});

test('testCommand precisa ser uma lista não vazia de textos', () => {
  const vazio = parseFilaConfig(configValida({ sandbox: { testCommand: [] } }));
  assert.match(vazio.problems.join('\n'), /testCommand/);

  const comNumero = parseFilaConfig(configValida({ sandbox: { testCommand: ['npm', 7] } }));
  assert.match(comNumero.problems.join('\n'), /testCommand/);
});

test('modo e limite fora do contrato são recusados', () => {
  const modoInvalido = parseFilaConfig(configValida({ modo: 'publicar' }));
  assert.match(modoInvalido.problems.join('\n'), /modo precisa ser/);

  for (const limite of [0, 21, 1.5, '2']) {
    const resultado = parseFilaConfig(configValida({ limite }));
    assert.match(resultado.problems.join('\n'), /limite precisa ser/);
  }
});

test('timeoutMs precisa ser inteiro positivo', () => {
  const invalido = parseFilaConfig(configValida({ sandbox: { testCommand: ['npm', 'test'], timeoutMs: 0 } }));
  assert.match(invalido.problems.join('\n'), /timeoutMs/);

  const valido = parseFilaConfig(configValida({ sandbox: { testCommand: ['npm', 'test'], timeoutMs: 5000 } }));
  assert.equal(valido.config?.sandbox.timeoutMs, 5000);
});

test('fonte sentry-jsonl substitui o conector MCP', () => {
  const { config, problems } = parseFilaConfig(
    configValida({ tickets: { tipo: 'sentry-jsonl', caminho: 'incidents.jsonl' } })
  );
  assert.deepEqual(problems, []);
  assert.deepEqual(config?.tickets, { tipo: 'sentry-jsonl', caminho: 'incidents.jsonl' });
});

test('fonte sentry-jsonl exige caminho', () => {
  const { problems } = parseFilaConfig(configValida({ tickets: { tipo: 'sentry-jsonl' } }));
  assert.match(problems.join('\n'), /tickets\.caminho/);
});

test('tipo de fonte desconhecido é recusado', () => {
  const { problems } = parseFilaConfig(configValida({ tickets: { tipo: 'planilha' } }));
  assert.match(problems.join('\n'), /tickets\.tipo/);
});

test('fonte MCP explícita mantém connector e mcp', () => {
  const base = configValida();
  const { config, problems } = parseFilaConfig(
    configValida({
      connector: undefined,
      mcp: undefined,
      tickets: { tipo: 'mcp', connector: base.connector, mcp: base.mcp },
    })
  );
  assert.deepEqual(problems, []);
  assert.equal(config?.tickets.tipo, 'mcp');
  if (config?.tickets.tipo === 'mcp') {
    assert.deepEqual(config.tickets.connector, base.connector);
    assert.deepEqual(config.tickets.mcp, base.mcp);
  }
});

test('configuração antiga com connector e mcp no topo continua válida', () => {
  const { config } = parseFilaConfig(configValida());
  assert.equal(config?.tickets.tipo, 'mcp');
});
