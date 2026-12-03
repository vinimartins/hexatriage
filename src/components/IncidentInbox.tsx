import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Clock3,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react';

interface Incident {
  schema: 'hexaflow/incident/v1';
  source: 'sentry';
  sourceEventId: string;
  issueId: string;
  title: string;
  level: string;
  occurredAt: string;
  release?: string;
  projectId?: string;
  stackFrames: Array<{
    file?: string;
    function?: string;
    line?: number;
    inApp?: boolean;
  }>;
}

interface IncidentListResponse {
  items: Incident[];
  total: number;
  limit: number;
}

type SessionState = 'checking' | 'anonymous' | 'authenticated';

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return value;
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function levelClass(level: string): string {
  if (level === 'fatal' || level === 'error') {
    return 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300';
  }
  if (level === 'warning') {
    return 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300';
  }
  return 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300';
}

export function IncidentInbox() {
  const [session, setSession] = useState<SessionState>('checking');
  const [identity, setIdentity] = useState('');
  const [logoutUrl, setLogoutUrl] = useState('');
  const [tokenDraft, setTokenDraft] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [query, setQuery] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [data, setData] = useState<IncidentListResponse | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const timeout = window.setTimeout(() => setActiveQuery(query.trim()), 250);
    return () => window.clearTimeout(timeout);
  }, [query]);

  useEffect(() => {
    let active = true;
    const checkSession = async () => {
      try {
        const response = await fetch('/api/session', {
          credentials: 'same-origin',
          cache: 'no-store',
        });
        if (!active) return;
        if (response.ok) {
          const result = (await response.json()) as { email?: string; logoutUrl?: string };
          setIdentity(result.email ?? '');
          setLogoutUrl(result.logoutUrl ?? '');
          setSession('authenticated');
        } else {
          setSession('anonymous');
        }
      } catch {
        if (active) {
          setSession('anonymous');
          setError('API indisponível. Verifique se o receiver está no ar.');
        }
      }
    };
    void checkSession();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (session !== 'authenticated') return;
    let active = true;

    const loadIncidents = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ limit: '50' });
        if (activeQuery) params.set('q', activeQuery);
        const response = await fetch(`/api/incidents?${params.toString()}`, {
          credentials: 'same-origin',
          cache: 'no-store',
        });
        if (response.status === 401) {
          if (active) {
            setSession('anonymous');
            setData(null);
            setError('Sessão expirada. Informe o token novamente para continuar.');
          }
          return;
        }
        if (!response.ok) throw new Error('Não foi possível carregar a inbox.');
        const result = (await response.json()) as IncidentListResponse;
        if (active) {
          setData(result);
          setError('');
          setSelectedId((current) =>
            result.items.some((incident) => incident.sourceEventId === current)
              ? current
              : result.items[0]?.sourceEventId ?? ''
          );
        }
      } catch {
        if (active) setError('API indisponível. Verifique se o receiver está em execução.');
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadIncidents();
    const interval = window.setInterval(() => void loadIncidents(), 15_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [session, activeQuery, refreshKey]);

  const selectedIncident = useMemo(
    () => data?.items.find((incident) => incident.sourceEventId === selectedId),
    [data, selectedId]
  );

  const connect = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = tokenDraft.trim();
    if (value.length < 32) {
      setError('O token deve ter pelo menos 32 caracteres.');
      return;
    }
    setConnecting(true);
    try {
      const response = await fetch('/api/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token: value }),
      });
      if (response.status === 401) {
        setError('Token inválido. Confira o valor e tente novamente.');
        return;
      }
      if (!response.ok) {
        setError('Não foi possível abrir a sessão. Tente novamente.');
        return;
      }
      setError('');
      setData(null);
      setTokenDraft('');
      setIdentity('');
      setLogoutUrl('');
      setSession('authenticated');
    } catch {
      setError('API indisponível. Verifique se o receiver está em execução.');
    } finally {
      setConnecting(false);
    }
  };

  const disconnect = async () => {
    if (logoutUrl) {
      window.location.assign(logoutUrl);
      return;
    }
    try {
      await fetch('/api/logout', { method: 'POST', credentials: 'same-origin' });
    } catch {
      // A sessão local é encerrada mesmo se a rede falhar.
    }
    setSession('anonymous');
    setIdentity('');
    setLogoutUrl('');
    setData(null);
    setSelectedId('');
    setError('');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100">
      <header className="border-b border-slate-200 bg-white/90 dark:border-slate-800 dark:bg-[#0F1524]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <a
              href="/"
              aria-label="Voltar para HexaTriage"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </a>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-700 dark:text-violet-300">
                HexaTriage
              </p>
              <h1 className="text-lg font-semibold">Inbox de incidentes</h1>
            </div>
          </div>
          {session === 'authenticated' && (
            <div className="flex items-center gap-3">
              {identity && (
                <span className="hidden text-xs text-slate-500 dark:text-slate-400 sm:inline">
                  {identity}
                </span>
              )}
              <button
                type="button"
                onClick={() => void disconnect()}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Sair</span>
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {session === 'checking' ? (
          <div className="mx-auto mt-20 max-w-lg text-center">
            <RefreshCw className="mx-auto h-6 w-6 animate-spin text-slate-400" aria-hidden="true" />
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Verificando sessão…</p>
          </div>
        ) : session === 'anonymous' ? (
          <section className="mx-auto mt-12 max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#0F1524] sm:p-8">
            <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-semibold">Acesso protegido</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
              Informe o token administrativo uma única vez. O servidor cria uma sessão assinada
              que fica no seu navegador por 30 dias — depois disso, basta repetir o login.
            </p>
            <form onSubmit={(event) => void connect(event)} className="mt-6 space-y-3">
              <label htmlFor="admin-token" className="block text-sm font-medium">
                Token de acesso
              </label>
              <input
                id="admin-token"
                type="password"
                autoComplete="current-password"
                value={tokenDraft}
                onChange={(event) => setTokenDraft(event.target.value)}
                placeholder="HEXATRIAGE_ADMIN_TOKEN"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-mono text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-[#0B0F19]"
              />
              {error && <p role="alert" className="text-sm text-rose-600 dark:text-rose-300">{error}</p>}
              <button
                type="submit"
                disabled={connecting}
                className="w-full rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:opacity-60"
              >
                {connecting ? 'Entrando…' : 'Entrar na inbox'}
              </button>
            </form>
            <p className="mt-5 text-xs leading-5 text-slate-500 dark:text-slate-400">
              A sessão é um cookie HttpOnly assinado com o token; ele não é legível pelo JavaScript
              da página. Não compartilhe o token e use sempre HTTPS fora do computador local.
            </p>
          </section>
        ) : (
          <>
            <section className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
              <div>
                <div className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Inbox self-hosted · Sentry</span>
                </div>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight">Alertas Sentry recebidos</h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Eventos assinados, minimizados e deduplicados. A triagem é manual; nenhuma correção
                  automática é executada.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRefreshKey((value) => value + 1)}
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-[#0F1524] dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                Atualizar
              </button>
            </section>

            {error && (
              <div role="alert" className="mt-5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
                {error}
              </div>
            )}

            <section className="mt-7 grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0F1524]">
                <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                  <Activity className="h-4 w-4" aria-hidden="true" />
                  Incidentes encontrados
                </div>
                <p className="mt-2 text-2xl font-semibold">{data?.total ?? '—'}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0F1524]">
                <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                  <Clock3 className="h-4 w-4" aria-hidden="true" />
                  Atualização
                </div>
                <p className="mt-2 text-sm font-medium">
                  {loading ? 'Sincronizando…' : 'Automática a cada 15 s'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0F1524]">
                <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  Proteção
                </div>
                <p className="mt-2 text-sm font-medium">Sessão assinada + Sentry</p>
              </div>
            </section>

            <section className="mt-6 grid min-h-[440px] gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0F1524]">
                <div className="border-b border-slate-200 p-3 dark:border-slate-800">
                  <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 dark:border-slate-700">
                    <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                    <input
                      type="search"
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Buscar título, issue ou arquivo"
                      className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none placeholder:text-slate-400"
                    />
                  </label>
                </div>
                <div className="max-h-[600px] overflow-y-auto">
                  {data?.items.length ? (
                    data.items.map((incident) => (
                      <button
                        type="button"
                        key={incident.sourceEventId}
                        onClick={() => setSelectedId(incident.sourceEventId)}
                        aria-pressed={selectedId === incident.sourceEventId}
                        className={`block w-full border-b border-slate-100 p-4 text-left transition-colors dark:border-slate-800/80 ${
                          selectedId === incident.sourceEventId
                            ? 'bg-violet-500/5 ring-1 ring-inset ring-violet-500/30'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <span className="line-clamp-2 text-sm font-semibold">{incident.title}</span>
                          <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium uppercase ${levelClass(incident.level)}`}>
                            {incident.level}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span>Issue #{incident.issueId}</span>
                          <span>{formatDate(incident.occurredAt)}</span>
                        </div>
                      </button>
                    ))
                  ) : (
                    <div className="p-8 text-center">
                      <TriangleAlert className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
                      <h3 className="mt-3 text-sm font-semibold">Nenhum incidente encontrado</h3>
                      <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                        Configure o Sentry para enviar issue alerts ao endpoint
                        <code className="mx-1 rounded bg-slate-100 px-1 py-0.5 dark:bg-slate-800">/webhooks/sentry</code>.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <article className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0F1524]">
                {selectedIncident ? (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          Sentry issue #{selectedIncident.issueId}
                        </p>
                        <h3 className="mt-1 text-lg font-semibold">{selectedIncident.title}</h3>
                      </div>
                      <span className={`rounded-full border px-2.5 py-1 text-xs font-medium uppercase ${levelClass(selectedIncident.level)}`}>
                        {selectedIncident.level}
                      </span>
                    </div>
                    <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="text-xs text-slate-500 dark:text-slate-400">Ocorrido em</dt>
                        <dd className="mt-1">{formatDate(selectedIncident.occurredAt)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500 dark:text-slate-400">Release</dt>
                        <dd className="mt-1">{selectedIncident.release ?? 'Não informado'}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500 dark:text-slate-400">Projeto Sentry</dt>
                        <dd className="mt-1">{selectedIncident.projectId ?? 'Não informado'}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500 dark:text-slate-400">Event ID</dt>
                        <dd className="mt-1 break-all font-mono text-xs">{selectedIncident.sourceEventId}</dd>
                      </div>
                    </dl>
                    <div className="mt-6">
                      <h4 className="text-sm font-semibold">Stack frames recebidos</h4>
                      {selectedIncident.stackFrames.length ? (
                        <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
                          {selectedIncident.stackFrames.map((frame, index) => (
                            <li key={`${frame.file ?? 'frame'}-${frame.line ?? index}`} className="px-3 py-2.5">
                              <p className="break-all font-mono text-xs text-slate-700 dark:text-slate-200">
                                {frame.file ?? 'Arquivo não informado'}
                                {frame.line !== undefined ? `:${frame.line}` : ''}
                              </p>
                              {frame.function && (
                                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                  {frame.function}
                                  {frame.inApp ? ' · código da aplicação' : ''}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                          O evento não trouxe frames utilizáveis.
                        </p>
                      )}
                    </div>
                    <p className="mt-5 rounded-lg bg-slate-50 px-3 py-2.5 text-xs leading-5 text-slate-600 dark:bg-slate-800/50 dark:text-slate-300">
                      Dados minimizados pelo receiver. Nenhum modelo, teste, patch ou Pull Request foi
                      executado.
                    </p>
                  </>
                ) : (
                  <div className="flex h-full min-h-72 flex-col items-center justify-center text-center">
                    <Activity className="h-7 w-7 text-slate-400" aria-hidden="true" />
                    <h3 className="mt-3 text-sm font-semibold">Selecione um incidente</h3>
                    <p className="mt-1 max-w-xs text-xs leading-5 text-slate-500 dark:text-slate-400">
                      Os detalhes normalizados serão exibidos aqui após a seleção.
                    </p>
                  </div>
                )}
              </article>
            </section>

            <p className="mt-5 text-xs leading-5 text-slate-500 dark:text-slate-400">
              A sessão fica em um cookie HttpOnly por 30 dias e é encerrada ao clicar em Sair. Use a
              inbox por HTTPS fora de localhost.
            </p>
          </>
        )}
      </main>
    </div>
  );
}
