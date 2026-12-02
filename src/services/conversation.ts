import { type LLMProvider, type ParsedOperation } from '../llm/provider';

const CONFIRM_WORDS = new Set(['oui', 'yes', 'confirme', 'confirm', 'en', 'eny', 'manaiky', 'ok']);
const CANCEL_WORDS = new Set(['non', 'no', 'annule', 'annuler', 'cancel', 'tsia', 'tsy', 'foana']);
const BALANCE_WORDS = new Set(['solde', 'balance', 'sisa', 'sold']);
const LIST_WORDS = new Set(['lisitra', 'liste', 'depense', 'depenses', 'operations', 'operation']);
const SHOW_WORDS = new Set(['montre', 'voir', 'show', 'donne', 'affiche', 'mes', 'my']);

export type ConversationAction =
  | { type: 'none' }
  | { type: 'answer' }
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

export interface StatsSummary {
  income: number;
  expense: number;
  balance: number;
  currency: string;
  count: number;
}

export interface RecentOperation {
  kind: ParsedOperation['kind'];
  amount: number;
  currency: string;
  category: string | null;
  date: string;
}

export interface StatsReader {
  summary(phone: string): Promise<StatsSummary>;
  recent(phone: string, limit: number): Promise<RecentOperation[]>;
}

export interface PendingOperation {
  operation: ParsedOperation;
  rawText: string;
}

export interface PendingStore {
  get(phone: string): Promise<PendingOperation | null>;
  set(phone: string, pending: PendingOperation): Promise<void>;
  delete(phone: string): Promise<void>;
}

const EMPTY_STATS: StatsReader = {
  async summary() {
    return { income: 0, expense: 0, balance: 0, currency: 'MGA', count: 0 };
  },
  async recent() {
    return [];
  },
};

export class MemoryPendingStore implements PendingStore {
  private readonly pending = new Map<string, PendingOperation>();

  async get(phone: string): Promise<PendingOperation | null> {
    return this.pending.get(phone) ?? null;
  }

  async set(phone: string, pending: PendingOperation): Promise<void> {
    this.pending.set(phone, pending);
  }

  async delete(phone: string): Promise<void> {
    this.pending.delete(phone);
  }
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

function balanceReply(stats: StatsSummary): string {
  return [
    `Solde : ${stats.balance} ${stats.currency}`,
    `(recettes ${stats.income} - depenses ${stats.expense}, ${stats.count} operations confirmees).`,
  ].join(' ');
}

function listReply(operations: RecentOperation[]): string {
  if (operations.length === 0) {
    return 'Aucune operation confirme pour ce numero.';
  }

  const lines = operations.map((operation, index) => {
    const category = operation.category ?? 'sans categorie';
    return `${index + 1}. ${kindLabel(operation.kind)} ${operation.amount} ${operation.currency} (${category}) - ${operation.date}`;
  });

  return ['Dernieres operations :', ...lines].join('\n');
}

export class ConversationService {
  constructor(
    private readonly llm: LLMProvider,
    private readonly stats: StatsReader = EMPTY_STATS,
    private readonly pending: PendingStore = new MemoryPendingStore(),
  ) {}

  async handleMessage(phone: string, text: string): Promise<ConversationResult> {
    const trimmed = text.trim();
    const words = wordsOf(trimmed);
    const isConfirm = words.some((word) => CONFIRM_WORDS.has(word));
    const isCancel = words.some((word) => CANCEL_WORDS.has(word));
    const waiting = await this.pending.get(phone);

    const asksBalance = words.some((word) => BALANCE_WORDS.has(word));
    const asksList =
      words.some((word) => word === 'lisitra' || word === 'liste') ||
      (words.some((word) => LIST_WORDS.has(word)) &&
        words.some((word) => SHOW_WORDS.has(word)));

    if (asksBalance) {
      return { reply: balanceReply(await this.stats.summary(phone)), action: { type: 'answer' } };
    }

    if (asksList) {
      return {
        reply: listReply(await this.stats.recent(phone, 5)),
        action: { type: 'answer' },
      };
    }

    if (waiting && (isConfirm || isCancel)) {
      await this.pending.delete(phone);
      const status = isCancel ? 'cancelled' : 'confirmed';

      return {
        reply: isCancel
          ? `Operation annulee : ${kindLabel(waiting.operation.kind)} de ${waiting.operation.amount} ${waiting.operation.currency}.`
          : `Operation enregistree : ${kindLabel(waiting.operation.kind)} de ${waiting.operation.amount} ${waiting.operation.currency}.`,
        action: {
          type: 'save',
          operation: waiting.operation,
          status,
          rawText: waiting.rawText,
        },
      };
    }

    const operation = await this.llm.parseOperation(trimmed);
    await this.pending.set(phone, { operation, rawText: trimmed });

    return {
      reply: confirmationPrompt(operation),
      action: { type: 'none' },
    };
  }
}
