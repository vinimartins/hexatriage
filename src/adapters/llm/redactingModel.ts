// Decorator obrigatório: nenhum texto chega a um provedor sem passar pela redação de PII.
// Aplica-se a título, descrição do chamado e conteúdo dos arquivos de contexto.

import { redactSensitiveData } from '../../oss/piiRedactor';
import type { PiiRedactionResult } from '../../oss/types';
import type { Ticket } from '../../core/ports/triagePorts';
import type { ContextFile, Diagnosis } from './diagnosisProtocol';

export interface DiagnosisModel {
  diagnose(ticket: Ticket, files: ContextFile[]): Promise<Diagnosis>;
}

export interface RedactionEvent {
  scope: 'ticket' | 'file';
  path?: string;
  totalMatches: number;
  categories: string[];
}

export class RedactingDiagnosisModel implements DiagnosisModel {
  constructor(
    private readonly inner: DiagnosisModel,
    private readonly onRedaction: (event: RedactionEvent) => void = () => {}
  ) {}

  async diagnose(ticket: Ticket, files: ContextFile[]): Promise<Diagnosis> {
    const title = this.redact(ticket.title, { scope: 'ticket' });
    const description = this.redact(ticket.description, { scope: 'ticket' });
    const safeFiles = files.map((file) => ({
      path: file.path,
      content: this.redact(file.content, { scope: 'file', path: file.path }),
    }));
    return this.inner.diagnose({ ...ticket, title, description }, safeFiles);
  }

  private redact(text: string, where: { scope: 'ticket' | 'file'; path?: string }): string {
    const result: PiiRedactionResult = redactSensitiveData(text);
    if (result.totalMatches > 0) {
      this.onRedaction({
        ...where,
        totalMatches: result.totalMatches,
        categories: Object.keys(result.categoriesCount),
      });
    }
    return result.redactedText;
  }
}
