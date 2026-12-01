import { describe, expect, it } from 'vitest';
import { createMockProvider } from '../src/llm/mock';

const provider = createMockProvider();

describe('analyse bilingue (fournisseur simulé)', () => {
  it('comprend une dépense en malgache', async () => {
    const operation = await provider.parseOperation('Lasa 25000 solika');
    expect(operation).toMatchObject({
      kind: 'expense',
      amount: 25000,
      currency: 'MGA',
      category: 'carburant',
      language: 'mg',
    });
  });

  it('comprend la même dépense en français', async () => {
    const operation = await provider.parseOperation("J'ai payé 25 000 pour l'essence");
    expect(operation).toMatchObject({
      kind: 'expense',
      amount: 25000,
      category: 'carburant',
      language: 'fr',
    });
  });

  it('comprend une recette en français', async () => {
    const operation = await provider.parseOperation('Reçu 150 000 de salaire');
    expect(operation).toMatchObject({
      kind: 'income',
      amount: 150000,
      category: 'salaire',
      language: 'fr',
    });
  });

  it('refuse un message sans montant', async () => {
    await expect(provider.parseOperation('Bonjour')).rejects.toThrow(
      'Aucun montant trouve',
    );
  });
});
