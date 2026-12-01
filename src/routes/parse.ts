import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { type LLMProvider } from '../llm/provider';

const bodySchema = z.object({ text: z.string().min(1) });

export function parseRoutes(provider: LLMProvider) {
  return async function register(app: FastifyInstance): Promise<void> {
    app.post('/parse', async (request, reply) => {
      const parsed = bodySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          ok: false,
          error: 'Envoie un JSON avec une cle "text" non vide.',
        });
      }

      try {
        const operation = await provider.parseOperation(parsed.data.text);
        return reply.send({
          ok: true,
          provider: provider.name,
          input: parsed.data.text,
          operation,
        });
      } catch (error) {
        app.log.error(error, 'analyse du message impossible');
        return reply.code(502).send({
          ok: false,
          error: error instanceof Error ? error.message : 'Analyse impossible.',
        });
      }
    });
  };
}
