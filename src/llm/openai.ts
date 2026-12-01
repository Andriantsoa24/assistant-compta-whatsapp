import { z } from 'zod';
import { type LLMProvider, type ParsedOperation, parsedOperationSchema } from './provider';

const apiResponseSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string() }) })).min(1),
});

const SYSTEM_PROMPT = `Tu es un assistant comptable bilingue malgache-francais.
Transforme le message de l'utilisateur en UN objet JSON avec exactement ces cles :
- kind: "expense" (depense) ou "income" (entree d'argent)
- amount: nombre positif
- currency: code a 3 lettres, "MGA" par defaut
- category: courte categorie ou null (exemples : carburant, salaire, alimentation, logement)
- description: courte description ou null
- language: "mg" si le message est en malgache, "fr" s'il est en francais
- confidence: nombre entre 0 et 1

Regles :
- "lasa" = depense, "nahazo" = entree.
- "solika" = carburant, "karama" = salaire, "sakafo" = alimentation.
- Ne invente jamais le montant : utilise uniquement celui du message.
- Reponds uniquement avec le JSON, sans texte autour.`;

export function createOpenAIProvider(apiKey: string, model: string): LLMProvider {
  return {
    name: `openai:${model}`,
    async parseOperation(text: string): Promise<ParsedOperation> {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          temperature: 0,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: text },
          ],
        }),
      });

      if (!response.ok) {
        const detail = await response.text();
        throw new Error(`OpenAI a repondu ${response.status} : ${detail.slice(0, 300)}`);
      }

      const raw: unknown = await response.json();
      const parsed = apiResponseSchema.safeParse(raw);
      if (!parsed.success) {
        throw new Error('Reponse OpenAI inattendue (aucun contenu texte).');
      }

      let content: unknown;
      try {
        content = JSON.parse(parsed.data.choices[0].message.content);
      } catch {
        throw new Error('OpenAI n a pas renvoye du JSON valide.');
      }

      return parsedOperationSchema.parse(content);
    },
  };
}
