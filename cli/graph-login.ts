// Login único do coletor próprio do Microsoft Graph (código de dispositivo).
// Uso: GRAPH_CLIENT_ID=<id do app> [GRAPH_TENANT=common] \
//        npx tsx cli/graph-login.ts [--graph-token <arquivo>]
// Mostra o endereço e o código para autorizar no navegador; grava só o
// refresh token (permissão 600) fora do repositório. Passo a passo do app
// no Entra ID: docs/coletor-graph.md.
import { configGraph } from './args';
import { loginPorCodigoDeDispositivo } from '../src/adapters/email/graphToken';

try {
  const config = configGraph(process.argv, process.env);
  await loginPorCodigoDeDispositivo({ clientId: config.clientId, tenant: config.tenant, caminho: config.caminhoToken });
  console.error(`login concluído: refresh token gravado em ${config.caminhoToken}`);
} catch (erro) {
  console.error(`erro: ${(erro as Error).message}`);
  process.exit(1);
}
