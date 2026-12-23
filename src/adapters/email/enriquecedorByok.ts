// Enriquecimento inteligente opcional (BYOK): usa o provedor já existente
// do HexaTriage quando HEXATRIAGE_PROVIDER/MODEL + chave do operador estão
// no ambiente. Sem chave ou com erro, devolve undefined e o serviço segue
// determinístico — inteligência nunca é pré-requisito nem bloqueia o ciclo.
import type { AlertaTriado } from '../../core/domain/alertaEmail';
import type { EnriquecedorPort } from '../../core/ports/alertaPort';
import { createCompletionModel, selectionFromEnv } from '../llm/modelFactory';
import { ModelBudget } from '../llm/budget';

export class EnriquecedorByok implements EnriquecedorPort {
  constructor(private readonly env: NodeJS.ProcessEnv = process.env) {}

  async enriquecer(alerta: AlertaTriado): Promise<string | undefined> {
    try {
      const modelo = createCompletionModel(selectionFromEnv(this.env), {
        env: this.env,
        budget: new ModelBudget({ maxCalls: 1, maxTotalTokens: 2000 }),
      });
      const texto = await modelo.complete(
        'Você resume alertas de infraestrutura em português, em uma frase, sem inventar números.',
        `Alerta ${alerta.severidade}: ${alerta.resumo} Ações: ${alerta.acoes.join(', ')}.`,
      );
      return texto.trim().slice(0, 500) || undefined;
    } catch {
      return undefined; // fallback determinístico
    }
  }
}
