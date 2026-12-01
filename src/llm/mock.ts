import { type LLMProvider, type ParsedOperation, parsedOperationSchema } from './provider';

const NUMBER_PATTERN = /(\d[\d\s\u00a0']*(?:[.,]\d{1,2})?)/;

const EXPENSE_WORDS = [
  'lasa', 'nividy', 'paye', 'dépense', 'depense', 'achat', 'achete',
  'essence', 'solika', 'carburant', 'frais',
];
const INCOME_WORDS = ['nahazo', 'recu', 'salaire', 'karama', 'gain', 'gagne', 'vente'];
const FR_WORDS = [
  'j', 'ai', 'paye', 'recu', 'salaire', 'essence', 'depense', 'achat',
  'je', 'pour', 'jai',
];
const MG_WORDS = ['lasa', 'nahazo', 'solika', 'karama', 'nividy', 'sakafo', 'vola'];

const CATEGORY_RULES: Array<{ words: string[]; category: string }> = [
  { words: ['solika', 'essence', 'carburant'], category: 'carburant' },
  { words: ['karama', 'salaire'], category: 'salaire' },
  { words: ['sakafo', 'repas', 'nourriture'], category: 'alimentation' },
  { words: ['trano', 'loyer'], category: 'logement' },
];

function wordsOf(text: string): string[] {
  return (text.toLowerCase().match(/[a-zà-ÿ]+/g) ?? []).map((word) =>
    word.normalize('NFD').replace(/[\u0300-\u036f]/g, ''),
  );
}

function countMatches(words: string[], list: string[]): number {
  return words.filter((word) => list.includes(word)).length;
}

function parseAmount(text: string): number {
  const match = text.match(NUMBER_PATTERN);
  if (!match) {
    throw new Error('Aucun montant trouve dans le message.');
  }

  const cleaned = match[1].replace(/[\s\u00a0']/g, '').replace(',', '.');
  const amount = Number.parseFloat(cleaned);

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Montant invalide dans le message.');
  }

  return amount;
}

function detectLanguage(words: string[]): 'mg' | 'fr' {
  return countMatches(words, FR_WORDS) > countMatches(words, MG_WORDS) ? 'fr' : 'mg';
}

function detectKind(words: string[]): 'expense' | 'income' {
  return countMatches(words, INCOME_WORDS) > countMatches(words, EXPENSE_WORDS)
    ? 'income'
    : 'expense';
}

function detectCategory(words: string[]): string | null {
  for (const rule of CATEGORY_RULES) {
    if (countMatches(words, rule.words) > 0) {
      return rule.category;
    }
  }
  return null;
}

function detectCurrency(text: string): string {
  if (text.includes('$')) {
    return 'USD';
  }
  if (text.includes('\u20ac')) {
    return 'EUR';
  }
  return 'MGA';
}

export function createMockProvider(): LLMProvider {
  return {
    name: 'mock-bilingue',
    async parseOperation(text: string): Promise<ParsedOperation> {
      const trimmed = text.trim();
      if (trimmed === '') {
        throw new Error('Le message est vide.');
      }

      const words = wordsOf(trimmed);

      return parsedOperationSchema.parse({
        kind: detectKind(words),
        amount: parseAmount(trimmed),
        currency: detectCurrency(trimmed),
        category: detectCategory(words),
        description: trimmed.slice(0, 200),
        language: detectLanguage(words),
        confidence: 0.65,
      });
    },
  };
}
