import type { FastifyInstance } from 'fastify';
import { getOrCreateUser, insertTransaction } from '../repositories/transactions';
import { ConversationService } from '../services/conversation';
import { extractMessage } from '../services/message';

export function webhookRoutes(conversation: ConversationService) {
  return async function register(app: FastifyInstance): Promise<void> {
    app.post('/webhooks/whapi', async (request, reply) => {
      app.log.info({ body: request.body }, 'webhook brut reçu');

      const message = extractMessage(request.body);
      app.log.info(message, 'message normalisé');

      if (!message.text) {
        return reply.code(400).send({
          ok: false,
          error: 'Texte du message introuvable dans le payload.',
        });
      }

      if (!message.phone) {
        return reply.code(400).send({
          ok: false,
          error: 'Numéro de l expediteur introuvable dans le payload.',
        });
      }

      try {
        const result = await conversation.handleMessage(message.phone, message.text);

        if (result.action.type === 'none' || result.action.type === 'answer') {
          return reply.send({
            ok: true,
            saved: false,
            pending: result.action.type === 'none',
            reply: result.reply,
          });
        }

        const user = await getOrCreateUser(message.phone, result.action.operation.language);
        const transactionId = await insertTransaction(
          user.id,
          result.action.operation,
          message.messageId,
          result.action.rawText,
          result.action.status,
        );

        return reply.send({
          ok: true,
          saved: true,
          transactionId,
          status: result.action.status,
          reply: `${result.reply} (n°${transactionId})`,
        });
      } catch (error) {
        app.log.error(error, 'traitement du message impossible');
        return reply.code(502).send({
          ok: false,
          error: error instanceof Error ? error.message : 'Traitement impossible.',
        });
      }
    });
  };
}
