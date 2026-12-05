// Glossário técnico usado por tooltips da interface (extraído de pipelineLogic).
export type GlossaryTermKey =
  | 'itil'
  | 'hexagonal'
  | 'ports_adapters'
  | 'dry'
  | 'clean_code'
  | 'rca'
  | 'blast_radius'
  | 'human_in_the_loop'
  | 'sandbox'
  | 'sla'
  | 'e2e'
  | 'ast'
  | 'pii'
  | 'core_domain'
  | 'value_object'
  | 'inbound_adapter'
  | 'outbound_ports'
  | 'early_return'
  | 'supabase'
  | 'workers'
  | 'open_core'
  | 'self_hosted'
  | 'pull_request'
  | 'webhook'
  | 'byok'
  | 'ollama'
  | 'auto_merge'
  | 'zero_data_retention'
  | 'stack_trace'
  | 'hmac'
  | 'backoff'
  | 'vendor_lock_in'
  | 'vpc_peering'
  | 'sso_rbac'
  | 'monorepo'
  | 'docker'
  | 'apache_2'
  | 'observabilidade'
  | 'rollback'
  | 'deterministic'
  | 'dto'
  | 'strangler_fig'
  | 'greenfield'
  | 'orm'
  | 'fakes_stubs'
  | 'controller'
  | 'adapter_layer';

export interface GlossaryEntry {
  key: GlossaryTermKey;
  term: string;
  category: string;
  summary: string;
  impact: string;
}

export const TECHNICAL_GLOSSARY: Record<GlossaryTermKey, GlossaryEntry> = {
  itil: {
    key: 'itil',
    term: 'Governança ITIL (N1 → N2 → N3)',
    category: 'Gestão Operacional',
    summary:
      'Framework corporativo que organiza chamados em níveis progressivos: N1 (triagem e SLA), N2 (investigação de causa raiz) e N3 (engenharia de correção e testes).',
    impact: 'A CLI não integra chamados, incidentes ou Pull Requests.',
  },
  hexagonal: {
    key: 'hexagonal',
    term: 'Arquitetura Hexagonal',
    category: 'Arquitetura de Software',
    summary:
      'Modelo estrutural que isola as regras de negócio (Core Domain) no centro da aplicação, comunicando-se com o mundo externo apenas por contratos bem definidos.',
    impact: 'É um padrão de projeto; os verificadores atuais cobrem apenas heurísticas configuradas.',
  },
  ports_adapters: {
    key: 'ports_adapters',
    term: 'Ports & Adapters',
    category: 'Arquitetura Hexagonal',
    summary:
      'Ports são interfaces abstratas de entrada/saída; Adapters são as implementações concretas que conectam o domínio a serviços externos como bancos, webhooks ou Git.',
    impact: 'boundary-guard faz verificações heurísticas de imports; não garante isolamento completo.',
  },
  dry: {
    key: 'dry',
    term: "DRY (Don't Repeat Yourself)",
    category: 'Qualidade & Dívida Técnica',
    summary:
      'Princípio que exige que cada regra ou política exista em uma única fonte canônica de verdade, evitando trechos duplicados espalhados pelo repositório.',
    impact: 'dry-audit procura alguns padrões textuais configurados; não gera patches.',
  },
  clean_code: {
    key: 'clean_code',
    term: 'Clean Code',
    category: 'Engenharia de Código',
    summary:
      'Conjunto de práticas para escrever código claro, modular e previsível — com funções coesas, nomes explícitos e baixa complexidade.',
    impact: 'Reduz o tempo de code review humano e facilita manutenção futura pelo time interno.',
  },
  rca: {
    key: 'rca',
    term: 'RCA (Root Cause Analysis)',
    category: 'Diagnóstico Técnico',
    summary:
      'Análise técnica que comprova a origem exata de um bug ou incidente antes de propor qualquer alteração de código.',
    impact: 'RCA automatizada e reprodução em sandbox ainda não estão implementadas.',
  },
  blast_radius: {
    key: 'blast_radius',
    term: 'Blast Radius (Raio de Impacto)',
    category: 'Segurança de Mudança',
    summary:
      'Escopo máximo de arquivos, módulos ou serviços que uma alteração pode afetar caso algo dê errado.',
    impact: 'O produto ainda não calcula dependências ou blast radius.',
  },
  human_in_the_loop: {
    key: 'human_in_the_loop',
    term: 'Human-in-the-Loop',
    category: 'Governança Corporativa',
    summary:
      'Modelo em que a automação prepara diagnóstico, patch e testes, mas a decisão final de aprovar e publicar em produção é sempre humana.',
    impact: 'A CLI não cria patches, Pull Requests ou merges; qualquer integração Git futura exigirá revisão humana.',
  },
  sandbox: {
    key: 'sandbox',
    term: 'Sandbox Isolado',
    category: 'Segurança & Isolamento',
    summary:
      'Ambiente efêmero isolado da rede e do banco de produção onde o erro é reproduzido e a suíte de testes valida a correção com segurança.',
    impact: 'Nenhum sandbox de correção ou execução isolada de testes está implementado.',
  },
  sla: {
    key: 'sla',
    term: 'SLA (Service Level Agreement)',
    category: 'Operação & Confiabilidade',
    summary:
      'Acordo de nível de serviço que define prazos máximos de resposta, triagem e disponibilidade para incidentes corporativos.',
    impact: 'O CLI não recebe incidentes nem acompanha SLAs.',
  },
  e2e: {
    key: 'e2e',
    term: 'Testes E2E (End-to-End)',
    category: 'Validação Contínua',
    summary:
      'Testes que validam o fluxo completo de ponta a ponta — da entrada do evento até a persistência e integração externa.',
    impact: 'A CLI não executa suítes E2E nem abre Pull Requests.',
  },
  ast: {
    key: 'ast',
    term: 'AST (Abstract Syntax Tree)',
    category: 'Análise Estática de Código',
    summary:
      'Árvore sintática abstrata que representa a estrutura exata do código-fonte (funções, tipos, imports e chamadas) sem depender de "chutes" por texto.',
    impact: 'Análise AST e correlação de causa raiz ainda não estão implementadas.',
  },
  pii: {
    key: 'pii',
    term: 'PII (Dados Pessoais Sensíveis)',
    category: 'Privacidade & Compliance',
    summary:
      'Informações que identificam pessoas ou expõem segredos (CPF, telefone, e-mail, tokens, URIs de banco) presentes em logs e payloads.',
    impact: 'O redator local reconhece apenas padrões conhecidos; não garante remoção completa de dados sensíveis.',
  },
  core_domain: {
    key: 'core_domain',
    term: 'Core Domain (Núcleo de Domínio)',
    category: 'Arquitetura Hexagonal',
    summary:
      'Núcleo central que concentra as regras de negócio exclusivas da aplicação, sem importar bibliotecas HTTP, bancos de dados ou SDKs externos.',
    impact: 'O guard verifica padrões heurísticos de import em caminhos configurados; falsos positivos e negativos são possíveis.',
  },
  value_object: {
    key: 'value_object',
    term: 'Value Object',
    category: 'Domain-Driven Design',
    summary:
      'Objeto imutável definido pelo seu valor (como janela de tempo ou assinatura HMAC) que garante regras de validação em um único lugar.',
    impact: 'Evita validações repetidas e inconsistentes espalhadas por controllers e helpers.',
  },
  inbound_adapter: {
    key: 'inbound_adapter',
    term: 'Inbound Ports & Adapters',
    category: 'Arquitetura Hexagonal',
    summary:
      'Camada de entrada que recebe eventos externos (webhooks de Sentry, Datadog, CloudWatch ou filas) e os traduz em comandos tipados para o núcleo.',
    impact: 'Mantém detalhes de protocolo HTTP e payloads brutos fora do Core Domain.',
  },
  outbound_ports: {
    key: 'outbound_ports',
    term: 'Outbound Ports & Adapters',
    category: 'Arquitetura Hexagonal',
    summary:
      'Contratos de saída declarados pelo núcleo para interagir com o mundo externo (abrir Pull Request no GitHub/GitLab ou notificar o Slack).',
    impact: 'Permite testar o motor inteiro em sandbox com substitutos determinísticos.',
  },
  early_return: {
    key: 'early_return',
    term: 'Early Return',
    category: 'Clean Code',
    summary:
      'Padrão de fluxo que valida e retorna casos de erro no início da função, eliminando múltiplos níveis de `if` aninhados.',
    impact: 'Torna regras críticas fáceis de ler e auditar durante a revisão do Pull Request.',
  },
  supabase: {
    key: 'supabase',
    term: 'Supabase',
    category: 'Infraestrutura de Dados',
    summary:
      'Plataforma Postgres gerenciada com autenticação, RLS e APIs — encapsulada estritamente como um Outbound Adapter de persistência.',
    impact: 'Queries e políticas ficam isoladas fora do núcleo de regras da empresa.',
  },
  workers: {
    key: 'workers',
    term: 'Workers & Edge Runtime',
    category: 'Processamento Assíncrono',
    summary:
      'Processos ou funções distribuídas que escutam filas e webhooks em segundo plano para processar eventos sem travar a API principal.',
    impact: 'A inbox Sentry event_alert está disponível; demais conectores e o fluxo de diagnóstico não existem.',
  },
  open_core: {
    key: 'open_core',
    term: 'Open-Core',
    category: 'Modelo Open-Source',
    summary:
      'Modelo em que o motor principal é 100% código aberto (auditoria livre no GitHub), enquanto recursos gerenciados em nuvem e governança corporativa são opcionais.',
    impact: 'Este repositório disponibiliza CLI open-source e inbox Sentry, mas não o motor de diagnóstico ou reparo.',
  },
  self_hosted: {
    key: 'self_hosted',
    term: 'Self-Hosted',
    category: 'Implantação & Soberania',
    summary:
      'Execução de software em infraestrutura controlada por você. Neste repositório, apenas os verificadores CLI podem ser executados localmente via Docker.',
    impact: 'O CLI não envia os arquivos analisados a um serviço HexaFlow nem usa provedores de IA.',
  },
  pull_request: {
    key: 'pull_request',
    term: 'Pull Request (PR)',
    category: 'Fluxo Git & Code Review',
    summary:
      'Solicitação formal no GitHub ou GitLab que agrupa uma correção em branch separada para revisão técnica antes de entrar no código principal.',
    impact: 'A CLI não cria Pull Requests; a integração permanece planejada.',
  },
  webhook: {
    key: 'webhook',
    term: 'Webhook',
    category: 'Integração em Tempo Real',
    summary:
      'Chamada HTTP automática disparada por serviços como Sentry, Stripe ou Datadog no instante exato em que ocorre um erro ou evento.',
    impact: 'A inbox aceita apenas Sentry event_alert; ela não inicia análise de repositório ou reparo.',
  },
  byok: {
    key: 'byok',
    term: 'BYOK (Bring Your Own Key)',
    category: 'Soberania de IA',
    summary:
      'Sigla para "Traga Sua Própria Chave": você conecta diretamente suas credenciais da OpenAI, Anthropic ou Gemini sem intermediários.',
    impact: 'BYOK não está disponível: nenhuma integração de modelo de IA está implementada.',
  },
  ollama: {
    key: 'ollama',
    term: 'Ollama (Modelos Locais)',
    category: 'IA On-Premise',
    summary:
      'Ferramenta open-source para executar modelos de linguagem (LLMs) localmente na sua própria máquina ou servidor privado, sem acesso à internet.',
    impact: 'Ollama não está integrado ao produto atual.',
  },
  auto_merge: {
    key: 'auto_merge',
    term: 'Auto-Merge (Bloqueado)',
    category: 'Segurança em Produção',
    summary:
      'Prática arriscada em que uma automação aplica código diretamente na branch principal (`main`) sem revisão de um engenheiro.',
    impact: 'A CLI não executa operações Git remotas; não há fluxo de PR ou merge implementado.',
  },
  zero_data_retention: {
    key: 'zero_data_retention',
    term: 'Zero-Data Retention',
    category: 'Privacidade & Compliance',
    summary:
      'Política técnica e contratual que proíbe armazenar logs, trechos de código ou diffs após o processamento — e impede uso para treinar modelos externos.',
    impact: 'Zero-Data Retention não é uma funcionalidade ou garantia deste protótipo.',
  },
  stack_trace: {
    key: 'stack_trace',
    term: 'Stack Trace',
    category: 'Diagnóstico de Erros',
    summary:
      'Rastro completo da sequência de chamadas de funções no momento em que ocorreu uma exceção, indicando arquivo e linha exata da falha.',
    impact: 'Alguns frames de Sentry são normalizados; não há correlação com AST ou histórico Git.',
  },
  hmac: {
    key: 'hmac',
    term: 'Verificação HMAC',
    category: 'Segurança de Webhooks',
    summary:
      'Assinatura criptográfica gerada com chave secreta compartilhada para autenticar que o webhook realmente veio de uma origem confiável.',
    impact: 'Verificação HMAC-SHA256 está implementada para Sentry event_alert; outros webhooks não estão.',
  },
  backoff: {
    key: 'backoff',
    term: 'Retry Exponencial (Backoff)',
    category: 'Resiliência de Sistemas',
    summary:
      'Política que repete operações após falhas temporárias aumentando progressivamente o intervalo de espera para não derrubar o banco ou API.',
    impact: 'Evita cascata de timeouts quando conexões atingem pico transiente em produção.',
  },
  vendor_lock_in: {
    key: 'vendor_lock_in',
    term: 'Vendor Lock-In',
    category: 'Liberdade Arquitetural',
    summary:
      'Dependência rígida de um único fornecedor ou plataforma proprietária que torna difícil ou caro migrar seu código e fluxo depois.',
    impact: 'O código publicado usa Apache-2.0; BYOK e Ollama não estão implementados.',
  },
  vpc_peering: {
    key: 'vpc_peering',
    term: 'VPC Peering & Runners Dedicados',
    category: 'Infraestrutura Enterprise',
    summary:
      'Interconexão privada direta entre redes na nuvem com executores isolados, evitando que código e logs trafeguem pela internet pública.',
    impact: 'VPC Peering e requisitos de compliance corporativo não fazem parte do produto atual.',
  },
  sso_rbac: {
    key: 'sso_rbac',
    term: 'SSO SAML & RBAC',
    category: 'Controle de Acesso',
    summary:
      'Login único corporativo (Single Sign-On via SAML) combinado com permissões baseadas em função (Role-Based Access Control) para auditoria.',
    impact: 'SSO e RBAC não estão implementados.',
  },
  monorepo: {
    key: 'monorepo',
    term: 'Monorepos & Microsserviços',
    category: 'Topologia de Código',
    summary:
      'Monorepos reúnem vários pacotes/serviços em um único repositório Git; microsserviços dividem o sistema em serviços independentes conectados por rede.',
    impact: 'O CLI trabalha sobre arquivos locais; AST e análise cross-repo não estão disponíveis.',
  },
  docker: {
    key: 'docker',
    term: 'Docker (Container)',
    category: 'Empacotamento & Execução',
    summary:
      'Plataforma de containers que empacota o motor com todas as dependências em uma imagem portátil e isolada, pronta para rodar em um comando.',
    impact: 'A imagem local executa a CLI; não é um sandbox de correção nem garante isolamento dos testes.',
  },
  apache_2: {
    key: 'apache_2',
    term: 'Licença Apache 2.0',
    category: 'Licenciamento Open-Source',
    summary:
      'Licença open-source permissiva amplamente adotada em infraestrutura corporativa, permitindo uso comercial, inspeção e modificação com proteção de patentes.',
    impact: 'A licença define permissões e condições de uso; não é uma garantia de segurança ou conformidade.',
  },
  observabilidade: {
    key: 'observabilidade',
    term: 'Observabilidade (Logs, Traces & Métricas)',
    category: 'Monitoramento em Produção',
    summary:
      'Conjunto de sinais emitidos pelo sistema em produção (erros no Sentry, latência p99 no Datadog, alarmes no CloudWatch e breadcrumbs) para entender falhas.',
    impact: 'Há apenas a inbox Sentry event_alert; outros conectores de observabilidade não estão implementados.',
  },
  rollback: {
    key: 'rollback',
    term: 'Plano de Rollback',
    category: 'Segurança de Deploy',
    summary:
      'Procedimento seguro e documentado para desfazer imediatamente uma alteração caso surjam anomalias após o deploy.',
    impact: 'O produto não gera Pull Requests ou planos de rollback.',
  },
  deterministic: {
    key: 'deterministic',
    term: 'Análise Determinística',
    category: 'Confiabilidade Técnica',
    summary:
      'Processo que aplica regras definidas para obter resultados repetíveis; regras heurísticas ainda podem produzir falsos positivos e negativos.',
    impact: 'Os verificadores atuais não usam AST, contratos de execução ou testes reais.',
  },
  dto: {
    key: 'dto',
    term: 'DTO (Data Transfer Object)',
    category: 'Arquitetura de Software',
    summary:
      'Objeto simples e fortemente tipado usado para transportar dados entre camadas (como do Adapter de entrada para o caso de uso) sem expor entidades internas.',
    impact: 'Garante validação de fronteira e desacoplamento limpo entre camadas.',
  },
  strangler_fig: {
    key: 'strangler_fig',
    term: 'Strangler Fig (Migração Incremental)',
    category: 'Sustentação & Legado',
    summary:
      'Estratégia que encapsula trechos legados atrás de Adapters e migra fluxos críticos gradualmente para um núcleo limpo, sem precisar reescrever o sistema inteiro de uma vez.',
    impact: 'Permite modernizar sistemas em produção com risco controlado e entregas contínuas.',
  },
  greenfield: {
    key: 'greenfield',
    term: 'Projeto Greenfield (Projeto Novo)',
    category: 'Arquitetura de Software',
    summary:
      'Sistema construído do zero, sem código legado prévio — onde decisões de infraestrutura como banco, fila ou framework podem ser adiadas por trás de contratos.',
    impact: 'Evita acoplamento precoce e previne dívida técnica enquanto o produto cresce.',
  },
  orm: {
    key: 'orm',
    term: 'ORM (Mapeamento Objeto-Relacional)',
    category: 'Persistência de Dados',
    summary:
      'Biblioteca (como Prisma, Drizzle ou TypeORM) que traduz objetos da aplicação em tabelas e queries SQL do banco de dados.',
    impact: 'Na Arquitetura Hexagonal, o ORM fica restrito aos Outbound Adapters, nunca no Core Domain.',
  },
  fakes_stubs: {
    key: 'fakes_stubs',
    term: 'Fakes & Stubs (Dublês de Teste)',
    category: 'Qualidade & Testes',
    summary:
      'Implementações leves em memória que simulam bancos de dados ou APIs externas seguindo exatamente o contrato de um Port.',
    impact: 'Permite rodar testes de regra de negócio em milissegundos, sem subir Docker ou rede.',
  },
  controller: {
    key: 'controller',
    term: 'Controller (Camada HTTP)',
    category: 'Arquitetura Web',
    summary:
      'Ponto de entrada que recebe requisições HTTP, valida parâmetros de transporte e aciona um caso de uso sem conter regras de negócio.',
    impact: 'Mantém rotas finas e impede que regras fiquem presas a um framework web.',
  },
  adapter_layer: {
    key: 'adapter_layer',
    term: 'Adapter (Camada Adaptadora)',
    category: 'Arquitetura Hexagonal',
    summary:
      'Implementação concreta que traduz o mundo externo (banco SQL, API REST, fila, provedor de IA) para a interface definida por um Port do domínio.',
    impact: 'Permite trocar fornecedores ou corrigir falhas de integração sem alterar o Core Domain.',
  },
};

const GLOSSARY_PATTERNS: Array<{ regex: RegExp; key: GlossaryTermKey }> = [
  { regex: /\bZero-Data Retention\b/i, key: 'zero_data_retention' },
  { regex: /\bPorts\s*&\s*Adapters\b/i, key: 'ports_adapters' },
  { regex: /\bArquitetura Hexagonal\b/i, key: 'hexagonal' },
  { regex: /\bHuman-in-the-Loop\b/i, key: 'human_in_the_loop' },
  { regex: /\bHuman Review\b/i, key: 'human_in_the_loop' },
  { regex: /\bBlast Radius\b/i, key: 'blast_radius' },
  { regex: /\bClean Code\b/i, key: 'clean_code' },
  { regex: /\bCore Domain\b/i, key: 'core_domain' },
  { regex: /\bHexatriage Core\b/i, key: 'core_domain' },
  { regex: /\bValue Objects?\b/i, key: 'value_object' },
  { regex: /\bInbound (?:Ports?|Adapters?)\b/i, key: 'inbound_adapter' },
  { regex: /\bOutbound (?:Ports?|Adapters?)\b/i, key: 'outbound_ports' },
  { regex: /\bEarly Returns?\b/i, key: 'early_return' },
  { regex: /\bPull Requests?\b/i, key: 'pull_request' },
  { regex: /\bOpen-Source Core\b/i, key: 'open_core' },
  { regex: /\bOpen-Core\b/i, key: 'open_core' },
  { regex: /\bSelf-Hosted\b/i, key: 'self_hosted' },
  { regex: /\bStack\s*traces?\b/i, key: 'stack_trace' },
  { regex: /\bvendor lock-in\b/i, key: 'vendor_lock_in' },
  { regex: /\block-in\b/i, key: 'vendor_lock_in' },
  { regex: /\bVPC Peering\b/i, key: 'vpc_peering' },
  { regex: /\bSSO SAML\b/i, key: 'sso_rbac' },
  { regex: /\bRBAC\b/, key: 'sso_rbac' },
  { regex: /\bauto[-]?merge(?:\s*:\s*false)?\b/i, key: 'auto_merge' },
  { regex: /\bApache[- ]2\.0\b/i, key: 'apache_2' },
  { regex: /\bretry exponencial\b/i, key: 'backoff' },
  { regex: /\bRetryPolicy\b/, key: 'backoff' },
  { regex: /\bbackoff\b/i, key: 'backoff' },
  { regex: /\bCloudflare Workers\b/i, key: 'workers' },
  { regex: /\bworkers?\b/i, key: 'workers' },
  { regex: /\bSupabase\b/i, key: 'supabase' },
  { regex: /\b(?:testes\s+)?E2E\b/i, key: 'e2e' },
  { regex: /\bsandbox(?:es|ed)?\b/i, key: 'sandbox' },
  { regex: /\bwebhooks?\b/i, key: 'webhook' },
  { regex: /\bmonorepos?\b/i, key: 'monorepo' },
  { regex: /\bmicrosserviços\b/i, key: 'monorepo' },
  { regex: /\bobservabilidade\b/i, key: 'observabilidade' },
  { regex: /\btraces distribuídos\b/i, key: 'observabilidade' },
  { regex: /\blatência p99\b/i, key: 'observabilidade' },
  { regex: /\bbreadcrumbs\b/i, key: 'observabilidade' },
  { regex: /\bdeterminístic[ao]s?\b/i, key: 'deterministic' },
  { regex: /\bárvore sintática\b/i, key: 'ast' },
  { regex: /\brollback\b/i, key: 'rollback' },
  { regex: /\bDocker\b/i, key: 'docker' },
  { regex: /\bOllama\b/i, key: 'ollama' },
  { regex: /\bBYOK\b/, key: 'byok' },
  { regex: /\bHMAC\b/, key: 'hmac' },
  { regex: /\bDTO\b/, key: 'dto' },
  { regex: /\bStrangler Fig\b/i, key: 'strangler_fig' },
  { regex: /\bGreenfield\b/i, key: 'greenfield' },
  { regex: /\bFakes\s*(?:&|e)\s*Stubs\b/i, key: 'fakes_stubs' },
  { regex: /\bAdapters?\b/i, key: 'adapter_layer' },
  { regex: /\bControllers?\b/i, key: 'controller' },
  { regex: /\bORMs?\b/, key: 'orm' },
  { regex: /\bPorts?\b/i, key: 'ports_adapters' },
  { regex: /\bITIL\b/i, key: 'itil' },
  { regex: /\bDRY\b/, key: 'dry' },
  { regex: /\bRCA\b/, key: 'rca' },
  { regex: /\bSLA\b/, key: 'sla' },
  { regex: /\bAST\b/, key: 'ast' },
  { regex: /\bPII\b/, key: 'pii' },
];

export type GlossaryToken =
  | { type: 'text'; value: string }
  | { type: 'term'; value: string; key: GlossaryTermKey };

export function tokenizeGlossaryText(text: string): GlossaryToken[] {
  if (!text) return [];

  const matches: Array<{ start: number; end: number; value: string; key: GlossaryTermKey }> = [];

  for (const { regex, key } of GLOSSARY_PATTERNS) {
    const globalRegex = new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : `${regex.flags}g`);
    let match: RegExpExecArray | null;
    while ((match = globalRegex.exec(text)) !== null) {
      matches.push({
        start: match.index,
        end: match.index + match[0].length,
        value: match[0],
        key,
      });
    }
  }

  matches.sort((a, b) => a.start - b.start || b.end - a.end);

  const tokens: GlossaryToken[] = [];
  const seenKeys = new Set<GlossaryTermKey>();
  let cursor = 0;

  for (const m of matches) {
    if (m.start < cursor) continue;
    if (seenKeys.has(m.key)) continue;

    if (m.start > cursor) {
      tokens.push({ type: 'text', value: text.slice(cursor, m.start) });
    }
    tokens.push({ type: 'term', value: m.value, key: m.key });
    seenKeys.add(m.key);
    cursor = m.end;
  }

  if (cursor < text.length) {
    tokens.push({ type: 'text', value: text.slice(cursor) });
  }

  return tokens.length > 0 ? tokens : [{ type: 'text', value: text }];
}

export function computeTooltipPosition(
  triggerRect: { top: number; bottom: number; left: number; width: number },
  viewport: { width: number; height: number },
  tooltipSize: { width: number; height: number }
): { top: number; left: number; placement: 'top' | 'bottom' } {
  const padding = 16;
  const gap = 10;

  const centeredLeft = triggerRect.left + triggerRect.width / 2 - tooltipSize.width / 2;
  const maxLeft = Math.max(padding, viewport.width - tooltipSize.width - padding);
  const left = Math.max(padding, Math.min(centeredLeft, maxLeft));

  const fitsBelow = triggerRect.bottom + gap + tooltipSize.height <= viewport.height - padding;
  if (fitsBelow) {
    return {
      top: triggerRect.bottom + gap,
      left,
      placement: 'bottom',
    };
  }

  return {
    top: Math.max(padding, triggerRect.top - tooltipSize.height - gap),
    left,
    placement: 'top',
  };
}
