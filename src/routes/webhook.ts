import type { FastifyInstance } from 'fastify';
import { extractMessage } from '../services/message';

export default async function webhookRoutes(app: FastifyInstance): Promise<void> {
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

    return reply.send({
      ok: true,
      echo: message.text,
      phone: message.phone,
      messageId: message.messageId,
    });
  });
}
