// Simula o fluxo de triagem completo com adapters falsos: nenhum modelo, GitHub ou sandbox real é usado.
// Uso: npm run simular
// Mostra o rascunho de PR que o fluxo abriria. Útil para demonstrar o fluxo sem credenciais.

import { runTriage } from '../src/core/usecases/runTriage';
import {
  FakeLanguageModel,
  FakePullRequests,
  FakeRepository,
  FakeSandbox,
  FakeTicketSource,
  redatorDeDemonstracao,
} from '../src/testing/fakesTriagem';

async function main(): Promise<void> {
  const arquivos = {
    'src/relatorio/totais.ts':
      'export function totalVendas(linhas, incluirResumo) {\n  const itens = [...linhas];\n  if (incluirResumo) itens.push(...linhas);\n  return itens.reduce((s, l) => s + l.valor, 0);\n}\n',
  };
  const pullRequests = new FakePullRequests();
  const repositorio = new FakeRepository(arquivos);
  const resultado = await runTriage(
    { ticketId: 'SIM-1', candidatePaths: Object.keys(arquivos) },
    {
      tickets: new FakeTicketSource({
        id: 'SIM-1',
        title: 'Total do relatório aparece em dobro',
        description: 'Cliente de teste CPF 111.444.777-35 viu o total dobrado com o resumo ativo.',
      }),
      repository: repositorio,
      model: new FakeLanguageModel(
        {
          rootCause: 'Com incluirResumo ativo, os itens são adicionados duas vezes à soma.',
          blastRadiusFiles: ['src/relatorio/totais.ts'],
        },
        [
          [
            {
              path: 'src/relatorio/totais.ts',
              content:
                'export function totalVendas(linhas, incluirResumo) {\n  return linhas.reduce((s, l) => s + l.valor, 0);\n}\n',
            },
          ],
        ]
      ),
      sandbox: new FakeSandbox([{ passed: true, summary: 'simulação: testes do projeto passaram' }]),
      pullRequests,
      redact: redatorDeDemonstracao,
    }
  );

  console.log(`Resultado: ${resultado.status}`);
  console.log(`Estado final: tier=${resultado.state.tier} status=${resultado.state.status}`);
  if (resultado.status === 'pr_opened') {
    console.log(`\nRascunho que seria aberto (draft=${resultado.draft.draft}):`);
    console.log(`Branch: ${resultado.draft.branch} → ${resultado.draft.baseRef}`);
    console.log(`Título: ${resultado.draft.title}\n`);
    console.log(resultado.draft.body);
  } else {
    console.log(`Escalado: ${resultado.reason}`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
