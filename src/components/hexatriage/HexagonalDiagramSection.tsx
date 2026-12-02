import { useState } from 'react';
import { ArrowRight, CheckCircle2, Compass, Cpu, Layers, Radio, ShieldCheck, Wrench } from 'lucide-react';
import {
  HEXAGONAL_BOUNDARY_RULE,
  HEXAGONAL_CONTEXT_CARDS,
  HEXAGONAL_NODES,
  getHexagonalNodeById,
  isNodeConnectedTo,
} from '../../utils/hexatriageLogic';
import { GlossaryText, TechTerm } from '../TechTerm';

export function HexagonalDiagramSection() {
  const [selectedNodeId, setSelectedNodeId] = useState<string>('ast-analyzer');
  const activeNode = getHexagonalNodeById(selectedNodeId);

  const inboundNodes = HEXAGONAL_NODES.filter((n) => n.group === 'inbound');
  const coreNodes = HEXAGONAL_NODES.filter((n) => n.group === 'core');
  const outboundNodes = HEXAGONAL_NODES.filter((n) => n.group === 'outbound');

  return (
    <section
      id="arquitetura"
      className="scroll-mt-16 border-b border-slate-200 dark:border-slate-800/80 py-16 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-3xl">
          <p className="font-mono text-xs font-medium text-cyan-700 dark:text-[#06B6D4]">
            <GlossaryText text="02. Arquitetura Hexagonal (Ports & Adapters)" />
          </p>
          <h2
            className="mt-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl"
            style={{ textWrap: 'balance' }}
          >
            Núcleo isolado de integrações externas por contratos explícitos.
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-slate-300">
            Clique em qualquer <TechTerm termKey="ports_adapters">Port</TechTerm> de entrada, módulo do{' '}
            <TechTerm termKey="core_domain">Hexatriage Core</TechTerm> ou{' '}
            <TechTerm termKey="outbound_ports">Port de saída</TechTerm> para inspecionar o fluxo de dados e os limites
            de responsabilidade.
          </p>
        </div>

        {/* Interactive Hexagonal Diagram */}
        <div
          data-testid="hexagonal-diagram"
          className="mt-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1524] p-5 sm:p-8 shadow-sm dark:shadow-none"
        >
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
            {/* Column 1: Inbound Ports */}
            <div className="lg:col-span-3 space-y-3">
              <div className="flex items-center gap-2 font-mono text-xs font-semibold text-cyan-700 dark:text-[#06B6D4]">
                <Radio className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  <TechTerm termKey="inbound_adapter">Inbound Ports</TechTerm>
                </span>
              </div>
              <div className="space-y-2.5">
                {inboundNodes.map((node) => {
                  const isActive = node.id === selectedNodeId;
                  const isRelated = isNodeConnectedTo(selectedNodeId, node.id);
                  return (
                    <button
                      key={node.id}
                      type="button"
                      data-testid={`hex-node-${node.id}`}
                      aria-pressed={isActive}
                      onClick={() => setSelectedNodeId(node.id)}
                      className={`w-full rounded-lg border px-4 py-3 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-600 dark:focus-visible:ring-[#06B6D4] ${
                        isActive
                          ? 'border-cyan-600 dark:border-[#06B6D4] bg-cyan-50 dark:bg-[#06B6D4]/15 text-slate-950 dark:text-white'
                          : isRelated
                          ? 'border-cyan-600/40 dark:border-[#06B6D4]/45 bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F19]/70 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <div className="text-sm font-semibold">{node.label}</div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {node.sublabel}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Connector SVG 1 -> 2 */}
            <div className="hidden lg:flex lg:col-span-1 justify-center" aria-hidden="true">
              <svg width="56" height="200" viewBox="0 0 56 200" fill="none">
                <path
                  d="M4 30 C 28 30, 28 100, 52 100"
                  stroke="#06B6D4"
                  strokeOpacity="0.65"
                  strokeWidth="1.75"
                />
                <path
                  d="M4 76 C 28 76, 28 100, 52 100"
                  stroke="#06B6D4"
                  strokeOpacity="0.65"
                  strokeWidth="1.75"
                />
                <path
                  d="M4 124 C 28 124, 28 100, 52 100"
                  stroke="#7C3AED"
                  strokeOpacity="0.65"
                  strokeWidth="1.75"
                />
                <path
                  d="M4 170 C 28 170, 28 100, 52 100"
                  stroke="#7C3AED"
                  strokeOpacity="0.65"
                  strokeWidth="1.75"
                />
                <circle cx="52" cy="100" r="3" fill="#06B6D4" />
              </svg>
            </div>

            {/* Column 2: Hexatriage Core */}
            <div className="lg:col-span-4 rounded-xl border border-[#7C3AED]/40 dark:border-[#7C3AED]/50 bg-slate-50 dark:bg-[#0B0F19] p-5">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2 font-mono text-xs font-semibold text-violet-700 dark:text-[#A78BFA] whitespace-nowrap">
                  <Cpu className="h-4 w-4 text-[#7C3AED] shrink-0" aria-hidden="true" />
                  <span>
                    <TechTerm termKey="core_domain">Hexatriage Core</TechTerm>
                  </span>
                </div>
                <span className="font-mono text-[10.5px] text-emerald-700 dark:text-[#10B981] whitespace-nowrap shrink-0">
                  Zero Infra Imports
                </span>
              </div>

              <div className="mt-4 space-y-2.5">
                {coreNodes.map((node, index) => {
                  const isActive = node.id === selectedNodeId;
                  const isRelated = isNodeConnectedTo(selectedNodeId, node.id);
                  return (
                    <div key={node.id} className="space-y-2">
                      <button
                        type="button"
                        data-testid={`hex-node-${node.id}`}
                        aria-pressed={isActive}
                        onClick={() => setSelectedNodeId(node.id)}
                        className={`w-full rounded-lg border px-4 py-3 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] ${
                          isActive
                            ? 'border-[#7C3AED] bg-violet-100/80 dark:bg-[#7C3AED]/20 text-slate-950 dark:text-white'
                            : isRelated
                            ? 'border-[#7C3AED]/40 dark:border-[#7C3AED]/45 bg-white dark:bg-[#151D30] text-slate-900 dark:text-slate-100'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1524] text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold">{node.label}</span>
                          <span className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400">
                            0{index + 1}
                          </span>
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-cyan-700 dark:text-[#06B6D4]">
                          {node.portContract}
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Connector SVG 2 -> 3 */}
            <div className="hidden lg:flex lg:col-span-1 justify-center" aria-hidden="true">
              <svg width="56" height="140" viewBox="0 0 56 140" fill="none">
                <path
                  d="M4 70 C 28 70, 28 40, 52 40"
                  stroke="#10B981"
                  strokeOpacity="0.75"
                  strokeWidth="1.75"
                />
                <path
                  d="M4 70 C 28 70, 28 100, 52 100"
                  stroke="#06B6D4"
                  strokeOpacity="0.65"
                  strokeWidth="1.75"
                />
                <circle cx="4" cy="70" r="3" fill="#7C3AED" />
                <circle cx="52" cy="40" r="3" fill="#10B981" />
                <circle cx="52" cy="100" r="3" fill="#06B6D4" />
              </svg>
            </div>

            {/* Column 3: Outbound Ports */}
            <div className="lg:col-span-3 space-y-3">
              <div className="flex items-center gap-2 font-mono text-xs font-semibold text-emerald-700 dark:text-[#10B981]">
                <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  <TechTerm termKey="outbound_ports">Outbound Ports</TechTerm>
                </span>
              </div>
              <div className="space-y-2.5">
                {outboundNodes.map((node) => {
                  const isActive = node.id === selectedNodeId;
                  const isRelated = isNodeConnectedTo(selectedNodeId, node.id);
                  return (
                    <button
                      key={node.id}
                      type="button"
                      data-testid={`hex-node-${node.id}`}
                      aria-pressed={isActive}
                      onClick={() => setSelectedNodeId(node.id)}
                      className={`w-full rounded-lg border px-4 py-3.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:focus-visible:ring-[#10B981] ${
                        isActive
                          ? 'border-emerald-600 dark:border-[#10B981] bg-emerald-50 dark:bg-[#10B981]/15 text-slate-950 dark:text-white'
                          : isRelated
                          ? 'border-emerald-600/40 dark:border-[#10B981]/45 bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F19]/70 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <div className="text-sm font-semibold">{node.label}</div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {node.sublabel}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Active Node Inspector Bar */}
          <div
            data-testid="hex-node-inspector"
            className="mt-6 flex flex-col gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F19] p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                <span className="font-semibold text-slate-950 dark:text-white">{activeNode.label}</span>
                <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="text-cyan-700 dark:text-[#06B6D4]">{activeNode.portContract}</span>
              </div>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                <GlossaryText text={activeNode.description} />
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 font-mono text-xs text-emerald-700 dark:text-[#10B981] shrink-0">
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{activeNode.connectedTo.length} conexões mapeadas</span>
            </div>
          </div>
        </div>

        {/* Practical Application: Sustentacao vs. Projetos Novos */}
        <div className="mt-10" data-testid="hexagonal-contexts">
          <div className="max-w-3xl">
            <p className="font-mono text-xs font-medium text-violet-700 dark:text-[#A78BFA]">
              <GlossaryText text="Aplicação Prática · Sustentação & Greenfield" />
            </p>
            <h3 className="mt-1.5 text-xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-2xl">
              Como a <TechTerm termKey="hexagonal">Arquitetura Hexagonal</TechTerm> protege sistemas em sustentação e acelera projetos novos.
            </h3>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            {HEXAGONAL_CONTEXT_CARDS.map((card) => {
              const isSustentacao = card.id === 'sustentacao';
              return (
                <article
                  key={card.id}
                  data-testid={`hex-context-${card.id}`}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1524] p-6 shadow-sm dark:shadow-none"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                            isSustentacao
                              ? 'border-cyan-600/30 dark:border-[#06B6D4]/30 bg-cyan-50 dark:bg-[#06B6D4]/10 text-cyan-700 dark:text-[#06B6D4]'
                              : 'border-[#7C3AED]/30 bg-violet-50 dark:bg-[#7C3AED]/15 text-violet-700 dark:text-[#A78BFA]'
                          }`}
                        >
                          {isSustentacao ? (
                            <Wrench className="h-4.5 w-4.5" aria-hidden="true" />
                          ) : (
                            <Compass className="h-4.5 w-4.5" aria-hidden="true" />
                          )}
                        </div>
                        <div>
                          <div
                            className={`font-mono text-xs font-semibold ${
                              isSustentacao
                                ? 'text-cyan-700 dark:text-[#06B6D4]'
                                : 'text-violet-700 dark:text-[#A78BFA]'
                            }`}
                          >
                            <GlossaryText text={card.kicker} />
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            <GlossaryText text={card.badge} />
                          </div>
                        </div>
                      </div>
                    </div>

                    <h4 className="mt-4 text-lg font-bold tracking-tight text-slate-950 dark:text-white">
                      {card.title}
                    </h4>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      <GlossaryText text={card.subtitle} />
                    </p>

                    <ul className="mt-5 space-y-3">
                      {card.points.map((point) => (
                        <li
                          key={point.heading}
                          className="rounded-lg border border-slate-200/80 dark:border-slate-800/90 bg-slate-50/75 dark:bg-[#0B0F19]/80 px-4 py-3"
                        >
                          <div className="flex items-start gap-2.5">
                            <CheckCircle2
                              className={`mt-0.5 h-4 w-4 shrink-0 ${
                                isSustentacao
                                  ? 'text-cyan-700 dark:text-[#06B6D4]'
                                  : 'text-violet-700 dark:text-[#A78BFA]'
                              }`}
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                <GlossaryText text={point.heading} />
                              </div>
                              <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400 sm:text-[13px]">
                                <GlossaryText text={point.detail} />
                              </p>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Practical Boundary Rule Bar */}
          <div
            data-testid="hexagonal-boundary-rule"
            className="mt-5 flex flex-col gap-2.5 rounded-xl border border-emerald-600/25 dark:border-[#10B981]/30 bg-white dark:bg-[#0F1524] px-5 py-4 shadow-sm dark:shadow-none sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              <ShieldCheck
                className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-[#10B981]"
                aria-hidden="true"
              />
              <div>
                <div className="font-mono text-xs font-semibold text-emerald-700 dark:text-[#10B981]">
                  {HEXAGONAL_BOUNDARY_RULE.label}
                </div>
                <p className="mt-0.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  <GlossaryText text={HEXAGONAL_BOUNDARY_RULE.summary} />
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
