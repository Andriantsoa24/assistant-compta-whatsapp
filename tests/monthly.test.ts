import { describe, expect, it } from 'vitest';
import { createMockProvider } from '../src/llm/mock';
import {
  ConversationService,
  MemoryPendingStore,
  monthLabel,
  monthRange,
  type MonthlySummary,
  type StatsReader,
} from '../src/services/conversation';

const PHONE = '261300000010';

function makeStats(overrides: Partial<MonthlySummary> = {}) {
  const calls: Array<{ from: Date; to: Date }> = [];

  const stats: StatsReader = {
    async summary() {
      return { income: 0, expense: 0, balance: 0, currency: 'MGA', count: 0 };
    },
    async recent() {
      return [];
    },
    async monthly(_phone, from, to) {
      calls.push({ from, to });
      return {
        label: monthLabel(from),
        income: 0,
        expense: 25000,
        balance: -25000,
        currency: 'MGA',
        count: 2,
        categories: [
          { category: 'carburant', total: 20000, count: 1 },
          { category: 'alimentation', total: 5000, count: 1 },
        ],
        ...overrides,
      };
    },
  };

  return { stats, calls };
}

function makeService(stats: StatsReader, pending = new MemoryPendingStore()) {
  return new ConversationService(createMockProvider(), stats, pending);
}

describe('recap mensuel (Sprint 10)', () => {
  it('calcule les bornes du mois courant', () => {
    const { from, to } = monthRange(new Date(2026, 11, 15, 10, 30), 0);

    expect(from.getFullYear()).toBe(2026);
    expect(from.getMonth()).toBe(11);
    expect(from.getDate()).toBe(1);
    expect(from.getHours()).toBe(0);
    expect(to.getMonth()).toBe(0);
    expect(to.getFullYear()).toBe(2027);
    expect(to.getDate()).toBe(1);
  });

  it('calcule le mois precedent, meme en janvier', () => {
    const { from, to } = monthRange(new Date(2027, 0, 5), -1);

    expect(from.getFullYear()).toBe(2026);
    expect(from.getMonth()).toBe(11);
    expect(to.getFullYear()).toBe(2027);
    expect(to.getMonth()).toBe(0);
  });

  it('repond a "Recap" avec les totaux et les categories', async () => {
    const { stats } = makeStats();
    const service = makeService(stats);

    const result = await service.handleMessage(PHONE, 'Recap');

    expect(result.action.type).toBe('answer');
    expect(result.reply).toContain('Recap de');
    expect(result.reply).toContain('Recettes : 0 MGA');
    expect(result.reply).toContain('Depenses : 25000 MGA');
    expect(result.reply).toContain('Solde : -25000 MGA');
    expect(result.reply).toContain('carburant : 20000 MGA (1)');
  });

  it('comprend "Bilan du mois dernier"', async () => {
    const { stats, calls } = makeStats();
    const service = makeService(stats);

    const result = await service.handleMessage(PHONE, 'Bilan du mois dernier');
    const now = new Date();

    expect(result.action.type).toBe('answer');
    expect(calls).toHaveLength(1);
    const expectedMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    expect(calls[0]?.from.getMonth()).toBe(expectedMonth.getMonth());
    expect(calls[0]?.from.getFullYear()).toBe(expectedMonth.getFullYear());
  });

  it('comprend le malgache "Bilan volana"', async () => {
    const { stats } = makeStats();
    const service = makeService(stats);

    const result = await service.handleMessage(PHONE, 'Bilan volana');

    expect(result.action.type).toBe('answer');
    expect(result.reply).toContain('Recap de');
  });

  it('annonce un mois vide sans planter', async () => {
    const { stats } = makeStats({
      income: 0,
      expense: 0,
      balance: 0,
      count: 0,
      categories: [],
    });
    const service = makeService(stats);

    const result = await service.handleMessage(PHONE, 'Recap');

    expect(result.reply).toMatch(/Aucune operation confirmee en /);
  });

  it('ne consomme pas une operation en attente', async () => {
    const { stats } = makeStats();
    const pending = new MemoryPendingStore();
    const service = makeService(stats, pending);

    await service.handleMessage(PHONE, 'Lasa 9000 solika');
    const recap = await service.handleMessage(PHONE, 'Recap');
    const confirm = await service.handleMessage(PHONE, 'Eny');

    expect(recap.action.type).toBe('answer');
    expect(confirm.action.type).toBe('save');
    if (confirm.action.type === 'save') {
      expect(confirm.action.operation.amount).toBe(9000);
      expect(confirm.action.status).toBe('confirmed');
    }
  });
});
