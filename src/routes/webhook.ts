import type { FastifyInstance } from 'fastify';
import { getOrCreateUser, insertTransaction } from '../repositories/transactions';
import { ConversationService } from '../services/conversation';
import { extractMessage } from '../services/message';
import { type ReplySender, WhapiReplySender } from '../whapi/reply-sender';

export function webhookRoutes(
  conversation: ConversationService,
  replySender: ReplySender = new WhapiReplySender({ mode: 'off' }),
) {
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
        const action = result.action;

        let replyText = result.reply;
        let body: Record<string, unknown>;

        if (action.type !== 'save') {
          body = {
            ok: true,
            saved: false,
            pending: action.type === 'none',
            reply: replyText,
          };
        } else {
          const user = await getOrCreateUser(message.phone, action.operation.language);
          const transactionId = await insertTransaction(
            user.id,
            action.operation,
            message.messageId,
            action.rawText,
            action.status,
          );

          replyText = `${result.reply} (n°${transactionId})`;
          body = {
            ok: true,
            saved: true,
            transactionId,
            status: action.status,
            reply: replyText,
          };
        }

        // Sprint 9 : la reponse part aussi dans WhatsApp.
        // Un echec d'envoi ne doit jamais faire echouer le webhook ni perdre l'ecriture en base.
        try {
          await replySender.send(message.phone, replyText);
        } catch (error) {
          app.log.warn({ error }, 'reponse non envoyee dans WhatsApp');
        }

        return reply.send(body);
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
