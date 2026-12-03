// Exemplos antes/depois de DRY, Clean Code e Arquitetura Hexagonal (fixtures para testes e documentação).

export type CodeTransformationTier = 'N1' | 'N2' | 'N3';

export interface CodeTransformationStage {
  tier: CodeTransformationTier;
  tabLabel: string;
  stageTitle: string;
  summary: string;
  beforeFile: string;
  beforeIssue: string;
  beforeCode: string[];
  afterFile: string;
  afterPattern: string;
  afterCode: string[];
  principles: string[];
}


export const CODE_TRANSFORMATIONS: CodeTransformationStage[] = [
  {
    tier: 'N1',
    tabLabel: 'N1 · Triagem',
    stageTitle: 'Sanitização de Entrada & Separação de Inbound Adapter',
    summary:
      'Na etapa N1, o HexaTriage isola o payload externo (webhook WhatsApp) em um Inbound Adapter tipado, removendo PII e impedindo que o handler HTTP acesse o Supabase ou regras de domínio diretamente.',
    beforeFile: 'workers/whatsapp-webhook.ts',
    beforeIssue: 'Acoplamento HTTP + Banco + PII exposta',
    beforeCode: [
      'export async function handleWebhook(req: Request) {',
      '  const body: any = await req.json();',
      '  console.log("Payload:", body); // vaza telefone e token',
      '  const { data } = await supabase',
      '    .from("schedules")',
      '    .insert({ phone: body.from, slot: body.date });',
      '  return new Response(JSON.stringify(data));',
      '}',
    ],
    afterFile: 'adapters/inbound/WhatsAppWebhookAdapter.ts',
    afterPattern: 'Inbound Adapter -> Input Port DTO',
    afterCode: [
      'export class WhatsAppWebhookAdapter {',
      '  constructor(private readonly port: ScheduleSlotPort) {}',
      '',
      '  async handle(req: Request): Promise<Response> {',
      '    const cmd = ScheduleCommand.fromSanitizedWebhook(',
      '      await req.json()',
      '    );',
      '    await this.port.execute(cmd);',
      '    return Response.json({ accepted: true }, { status: 202 });',
      '  }',
      '}',
    ],
    principles: [
      'Sanitização de PII na fronteira N1',
      'Inbound Adapter sem regra de negócio',
      'Contrato explícito via Input Port',
    ],
  },
  {
    tier: 'N2',
    tabLabel: 'N2 · RCA & DRY',
    stageTitle: 'Auditoria DRY & Inversão de Dependência por Port',
    summary:
      'Na etapa N2, o diagnóstico de causa raiz (RCA) identifica lógica duplicada de retentativa e substitui chamadas ad-hoc pelo Port canônico de idempotência já existente no projeto.',
    beforeFile: 'services/calendar-sync-helper.ts',
    beforeIssue: 'Lógica duplicada + Race condition',
    beforeCode: [
      'export async function syncCalendar(id: string, slot: string) {',
      '  try {',
      '    await fetch("https://www.googleapis.com/calendar/v3/...", {',
      '      method: "POST",',
      '      body: JSON.stringify({ id, slot }),',
      '    });',
      '  } catch (err) {',
      '    // retry manual duplicado em 3 arquivos diferentes',
      '    await new Promise((r) => setTimeout(r, 400));',
      '    await fetch("https://www.googleapis.com/calendar/v3/...");',
      '  }',
      '}',
    ],
    afterFile: 'application/use-cases/SyncCalendarUseCase.ts',
    afterPattern: 'Auditoria DRY · Reuso de IdempotencyPort',
    afterCode: [
      'export class SyncCalendarUseCase implements ScheduleSlotPort {',
      '  constructor(',
      '    private readonly calendar: CalendarGatewayPort,',
      '    private readonly idempotency: IdempotencyPort',
      '  ) {}',
      '',
      '  async execute(cmd: ScheduleCommand): Promise<void> {',
      '    await this.idempotency.runOnce(cmd.eventKey, () =>',
      '      this.calendar.upsertAppointment(cmd.slot)',
      '    );',
      '  }',
      '}',
    ],
    principles: [
      'Zero código duplicado (DRY)',
      'Blast Radius contido em 1 Use Case',
      'Inversão de dependência via Outbound Ports',
    ],
  },
  {
    tier: 'N3',
    tabLabel: 'N3 · Sandbox',
    stageTitle: 'Clean Code, Pure Core Domain & Testes Determinísticos',
    summary:
      'Na etapa N3 em sandbox efêmero, o domínio aplica early returns legíveis, injeta relógio/repositório via Ports e valida toda a suíte unitária e E2E antes de abrir o PR para revisão humana.',
    beforeFile: 'legacy/confirm-appointment.ts',
    beforeIssue: 'Estado implícito + Não testável',
    beforeCode: [
      'export async function confirm(slot: any) {',
      '  if (slot) {',
      '    if (slot.status !== "CANCELLED") {',
      '      if (new Date(slot.startsAt) > new Date()) {',
      '        await db.query("UPDATE slots SET ok=1", [slot.id]);',
      '        return true;',
      '      }',
      '    }',
      '  }',
      '  return false;',
      '}',
    ],
    afterFile: 'domain/entities/AppointmentSlot.ts',
    afterPattern: 'Pure Domain + Early Return + ClockPort',
    afterCode: [
      'export class AppointmentSlot {',
      '  confirm(nowUtc: Instant): DomainResult<SlotConfirmed> {',
      '    if (this.status === "CANCELLED") {',
      '      return DomainResult.fail("SLOT_CANCELLED");',
      '    }',
      '    if (!this.startsAt.isAfter(nowUtc)) {',
      '      return DomainResult.fail("SLOT_EXPIRED");',
      '    }',
      '    this.status = "CONFIRMED";',
      '    return DomainResult.ok(new SlotConfirmed(this.id));',
      '  }',
      '}',
    ],
    principles: [
      'Clean Code com Early Returns',
      'Core Domain 100% isolado de SQL/SDKs',
      'Testes determinísticos + E2E em sandbox',
    ],
  },
];

export function getCodeTransformationByTier(tier: CodeTransformationTier): CodeTransformationStage {
  return CODE_TRANSFORMATIONS.find((item) => item.tier === tier) ?? CODE_TRANSFORMATIONS[0];
}
