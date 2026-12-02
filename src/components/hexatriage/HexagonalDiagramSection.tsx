import { useState } from 'react';
import { ArrowRight, Cpu, Layers, Radio } from 'lucide-react';
import {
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
      </div>
    </section>
  );
}
