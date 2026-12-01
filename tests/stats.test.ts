import { describe, expect, it } from 'vitest';
import { createMockProvider } from '../src/llm/mock';
import {
  ConversationService,
  type RecentOperation,
  type StatsReader,
  type StatsSummary,
} from '../src/services/conversation';

const PHONE = '261300000001';

const summary: StatsSummary = {
  income: 45000,
  expense: 25000,
  balance: 20000,
  currency: 'MGA',
  count: 2,
};

const recent: RecentOperation[] = [
  { kind: 'expense', amount: 25000, currency: 'MGA', category: 'carburant', date: '2026-12-01' },
  { kind: 'income', amount: 45000, currency: 'MGA', category: 'salaire', date: '2026-11-30' },
];

const fakeStats: StatsReader = {
  async summary() {
    return summary;
  },
  async recent() {
    return recent;
  },
};

function makeService(): ConversationService {
  return new ConversationService(createMockProvider(), fakeStats);
}

describe('commandes de consultation', () => {
  it('repond au solde sans toucher a la base', async () => {
    const result = await makeService().handleMessage(PHONE, 'Mon solde');

    expect(result.action.type).toBe('answer');
    expect(result.reply).toContain('Solde : 20000 MGA');
    expect(result.reply).toContain('2 operations confirmees');
  });

  it('comprend aussi le mot malgache sisa', async () => {
    const result = await makeService().handleMessage(PHONE, 'Sisa');

    expect(result.action.type).toBe('answer');
    expect(result.reply).toContain('20000');
  });

  it('liste les dernieres operations', async () => {
    const result = await makeService().handleMessage(PHONE, 'Montre mes depenses');

    expect(result.action.type).toBe('answer');
    expect(result.reply).toContain('Dernieres operations');
    expect(result.reply).toContain('carburant');
    expect(result.reply).toContain('2026-12-01');
  });

  it('garde la confirmation en attente pendant une consultation', async () => {
    const service = makeService();
    await service.handleMessage(PHONE, 'Lasa 25000 solika');
    const consultation = await service.handleMessage(PHONE, 'Solde');
    const confirmation = await service.handleMessage(PHONE, 'Eny');

    expect(consultation.action.type).toBe('answer');
    expect(confirmation.action.type).toBe('save');
    if (confirmation.action.type === 'save') {
      expect(confirmation.action.status).toBe('confirmed');
    }
  });
});
