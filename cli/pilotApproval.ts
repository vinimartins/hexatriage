// Fronteira de autorização do operador: não cria credenciais e não comprova isolamento por si só.
import type { FilaConfig } from './processar-fila';

export function pilotApproval(config: FilaConfig,args:string[],env:NodeJS.ProcessEnv): string[] {
  const pilot=args.includes('--piloto');
  if(!pilot)return args.includes('--confirmar-piloto')?['Confirmação de piloto exige --piloto.']:[];
  const issues:string[]=[];
  const repo=config.repositorio.owner+'/'+config.repositorio.repo;
  if(!/^[\w.-]+\/[\w.-]+$/.test(repo)||repo.toLowerCase()==='vinimartins/hexatriage'||repo!==env.HEXATRIAGE_PILOT_REPO)issues.push('Repositório do piloto isolado não autorizado.');
  if(!/^[0-9a-f]{40}$/.test(env.HEXATRIAGE_PILOT_BASE_SHA??''))issues.push('SHA esperado do piloto é obrigatório.');
  if(config.tickets.tipo!=='mcp'||config.limite!==1)issues.push('Piloto externo exige MCP e um chamado por execução.');
  if(!env.HEXATRIAGE_PILOT_PROVIDER||env.HEXATRIAGE_PROVIDER!==env.HEXATRIAGE_PILOT_PROVIDER||
    !env.HEXATRIAGE_PILOT_MODEL||env.HEXATRIAGE_MODEL!==env.HEXATRIAGE_PILOT_MODEL)issues.push('Modelo do piloto não autorizado.');
  if(config.modo==='executar'&&(!args.includes('--confirmar')||!args.includes('--confirmar-piloto')))issues.push('Escrita de piloto exige autorização separada e as duas confirmações.');
  return issues;
}
