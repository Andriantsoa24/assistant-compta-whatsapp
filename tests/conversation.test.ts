import { describe, expect, it } from 'vitest';
import { createMockProvider } from '../src/llm/mock';
import {
  ConversationService,
  MemoryPendingStore,
  type StatsReader,
} from '../src/services/conversation';

const PHONE = '261300000001';

const emptyStats: StatsReader = {
  async summary() {
    return { income: 0, expense: 0, balance: 0, currency: 'MGA', count: 0 };
  },
  async recent() {
    return [];
  },
  async monthly(_phone, from) {
    return {
      label: `mois ${from.getMonth()}`,
      income: 0,
      expense: 0,
      balance: 0,
      currency: 'MGA',
      count: 0,
      categories: [],
    };
  },
};

function makeService(pending = new MemoryPendingStore()): ConversationService {
  return new ConversationService(createMockProvider(), emptyStats, pending);
}

describe('workflow de confirmation', () => {
  it('ne sauvegarde pas avant confirmation', async () => {
    const service = makeService();
    const first = await service.handleMessage(PHONE, 'Lasa 25000 solika');

    expect(first.action.type).toBe('none');
    expect(first.reply).toContain('Confirmez');
    expect(first.reply).toContain('25000');
  });

  it('sauvegarde avec status confirmed apres un oui malgache', async () => {
    const service = makeService();
    await service.handleMessage(PHONE, 'Lasa 25000 solika');
    const second = await service.handleMessage(PHONE, 'Eny');

    expect(second.action.type).toBe('save');
    if (second.action.type === 'save') {
      expect(second.action.status).toBe('confirmed');
      expect(second.action.operation.amount).toBe(25000);
      expect(second.action.rawText).toBe('Lasa 25000 solika');
    }
  });

  it('sauvegarde avec status cancelled apres un non', async () => {
    const service = makeService();
    await service.handleMessage(PHONE, "J'ai payé 25 000 pour l'essence");
    const second = await service.handleMessage(PHONE, 'Non');

    expect(second.action.type).toBe('save');
    if (second.action.type === 'save') {
      expect(second.action.status).toBe('cancelled');
    }
  });

  it('oublie la confirmation apres qu elle a ete traitee', async () => {
    const service = makeService();
    await service.handleMessage(PHONE, 'Lasa 25000 solika');
    await service.handleMessage(PHONE, 'Oui');
    await expect(service.handleMessage(PHONE, 'Oui')).rejects.toThrow('Aucun montant');
  });

  it('retrouve l attente apres un redemarrage grace au store partage', async () => {
    const store = new MemoryPendingStore();
    const avantRedemarrage = makeService(store);
    await avantRedemarrage.handleMessage(PHONE, 'Lasa 25000 solika');

    const apresRedemarrage = makeService(store);
    const result = await apresRedemarrage.handleMessage(PHONE, 'Eny');

    expect(result.action.type).toBe('save');
    if (result.action.type === 'save') {
      expect(result.action.status).toBe('confirmed');
      expect(result.action.rawText).toBe('Lasa 25000 solika');
    }
  });
});
