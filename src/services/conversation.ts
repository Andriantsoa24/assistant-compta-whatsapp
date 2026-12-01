import { type LLMProvider, type ParsedOperation } from '../llm/provider';

const CONFIRM_WORDS = new Set(['oui', 'yes', 'confirme', 'confirm', 'en', 'eny', 'manaiky', 'ok']);
const CANCEL_WORDS = new Set(['non', 'no', 'annule', 'annuler', 'cancel', 'tsia', 'tsy', 'foana']);

export type ConversationAction =
  | { type: 'none' }
  | {
      type: 'save';
      operation: ParsedOperation;
      status: 'confirmed' | 'cancelled';
      rawText: string;
    };

export interface ConversationResult {
  reply: string;
  action: ConversationAction;
}

function wordsOf(text: string): string[] {
  return (text.toLowerCase().match(/[a-zà-ÿ]+/g) ?? []).map((word) =>
    word.normalize('NFD').replace(/[\u0300-\u036f]/g, ''),
  );
}

function kindLabel(kind: ParsedOperation['kind']): string {
  return kind === 'expense' ? 'depense' : 'recette';
}

function confirmationPrompt(operation: ParsedOperation): string {
  const category = operation.category ?? 'sans categorie';
  return [
    `J'ai compris : ${kindLabel(operation.kind)} de ${operation.amount} ${operation.currency} (${category}).`,
    'Confirmez avec "Oui" / "Eny", ou annulez avec "Non" / "Tsia".',
  ].join('\n');
}

export class ConversationService {
  private readonly pending = new Map<string, ParsedOperation>();

  constructor(private readonly llm: LLMProvider) {}

  async handleMessage(phone: string, text: string): Promise<ConversationResult> {
    const trimmed = text.trim();
    const words = wordsOf(trimmed);
    const isConfirm = words.some((word) => CONFIRM_WORDS.has(word));
    const isCancel = words.some((word) => CANCEL_WORDS.has(word));
    const waiting = this.pending.get(phone);

    if (waiting && (isConfirm || isCancel)) {
      this.pending.delete(phone);
      const status = isCancel ? 'cancelled' : 'confirmed';

      return {
        reply: isCancel
          ? `Operation annulee : ${kindLabel(waiting.kind)} de ${waiting.amount} ${waiting.currency}.`
          : `Operation enregistree : ${kindLabel(waiting.kind)} de ${waiting.amount} ${waiting.currency}.`,
        action: { type: 'save', operation: waiting, status, rawText: trimmed },
      };
    }

    const operation = await this.llm.parseOperation(trimmed);
    this.pending.set(phone, operation);

    return {
      reply: confirmationPrompt(operation),
      action: { type: 'none' },
    };
  }
}
