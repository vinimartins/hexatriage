// Avalia o diagnóstico com um modelo real, usando o conjunto de casos sintéticos (Gate 2).
// Uso:
//   npm run avaliar -- --validar                 valida o conjunto, sem chamar modelo algum
//   HEXATRIAGE_PROVIDER=... HEXATRIAGE_MODEL=... npm run avaliar -- [--limite=N] [--saida=arquivo.json]
// Configuração do provedor e chaves: ver docs/modelos.md. Nenhuma chave é impressa.

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  EvalCase,
  pontuarCaso,
  resultadoComErro,
  resumirAvaliacao,
  ResultadoCaso,
  validarCaso,
} from '../src/core/domain/diagnosisScoring';
import { createDiagnosisModel, selectionFromEnv } from '../src/adapters/llm/modelFactory';

const LIMITE_APROVACAO = 0.6;
const CONJUNTO_PADRAO = resolve(process.cwd(), 'evals/casos-sinteticos.json');

function argumento(nome: string): string | undefined {
  const prefixo = `--${nome}=`;
  return process.argv.find((a) => a.startsWith(prefixo))?.slice(prefixo.length);
}

function carregarCasos(caminho: string): EvalCase[] {
  const dados = JSON.parse(readFileSync(caminho, 'utf8')) as { casos: EvalCase[] };
  return dados.casos;
}

async function main(): Promise<void> {
  const casos = carregarCasos(argumento('conjunto') ?? CONJUNTO_PADRAO);
  const problemas = casos.flatMap(validarCaso);
  if (problemas.length > 0) {
    console.error('Conjunto inválido:\n- ' + problemas.join('\n- '));
    process.exitCode = 1;
    return;
  }

  if (process.argv.includes('--validar')) {
    console.log(`Conjunto válido: ${casos.length} casos sintéticos, sem chamadas ao modelo.`);
    return;
  }

  const limite = Number(argumento('limite') ?? casos.length);
  const selecionados = casos.slice(0, Math.max(1, Math.min(limite, casos.length)));
  const selecao = selectionFromEnv(process.env);
  const modelo = createDiagnosisModel(selecao, { env: process.env });

  const resultados: ResultadoCaso[] = [];
  const detalhes: Array<Record<string, unknown>> = [];
  for (const caso of selecionados) {
    try {
      const diagnostico = await modelo.diagnose(caso.chamado, caso.arquivos);
      const r = pontuarCaso(caso, diagnostico);
      resultados.push(r);
      detalhes.push({ ...r, rootCause: diagnostico.rootCause, blastRadiusFiles: diagnostico.blastRadiusFiles });
    } catch (error) {
      const mensagem = error instanceof Error ? error.message : String(error);
      resultados.push(resultadoComErro(caso, mensagem));
      detalhes.push({ id: caso.id, passou: false, erro: mensagem });
    }
    const ultimo = resultados[resultados.length - 1];
    console.log(`${ultimo.passou ? 'OK  ' : 'FALHA'} ${caso.id}${ultimo.erro ? ` (${ultimo.erro})` : ''}`);
  }

  const resumo = resumirAvaliacao(resultados);
  const aprovado = resumo.taxa >= LIMITE_APROVACAO;
  console.log(
    `\nProvedor: ${selecao.provider} / ${selecao.model}\n` +
      `Acertos: ${resumo.aprovados}/${resumo.total} (${(resumo.taxa * 100).toFixed(0)}%). ` +
      `Gate 2 exige 60%: ${aprovado ? 'ATINGIDO' : 'NÃO ATINGIDO'}.`
  );

  const saida = argumento('saida');
  if (saida) {
    writeFileSync(saida, JSON.stringify({ provedor: selecao.provider, modelo: selecao.model, resumo, detalhes }, null, 2));
    console.log(`Detalhes gravados em ${saida}`);
  }
  if (!aprovado) process.exitCode = 2;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
