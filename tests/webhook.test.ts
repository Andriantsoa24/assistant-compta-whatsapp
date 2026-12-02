import Fastify from 'fastify';
import { describe, expect, it, vi } from 'vitest';
import { webhookRoutes } from '../src/routes/webhook';
import type { ConversationService } from '../src/services/conversation';
import type { ReplySender } from '../src/whapi/reply-sender';

const PHONE = '261399999999';

function payload(text: string, id = 'msg-1') {
  return {
    messages: [
      {
        id,
        from_me: false,
        type: 'text',
        from: `${PHONE}@s.whatsapp.net`,
        chat_id: `${PHONE}@s.whatsapp.net`,
        text,
      },
    ],
  };
}

async function buildApp(options: {
  reply: string;
  action: { type: 'none' } | { type: 'answer' };
  sender: ReplySender;
}) {
  const conversation = {
    handleMessage: vi.fn(async () => ({ reply: options.reply, action: options.action })),
  } as unknown as ConversationService;

  const app = Fastify({ logger: false });
  await app.register(webhookRoutes(conversation, options.sender));
  return app;
}

describe('webhook -> envoi WhatsApp (Sprint 9)', () => {
  it('envoie la reponse au numero qui a ecrit', async () => {
    const sent: Array<{ phone: string; text: string }> = [];
    const sender: ReplySender = {
      mode: 'dry',
      async send(phone, text) {
        sent.push({ phone, text });
      },
    };

    const app = await buildApp({
      reply: 'Confirmez-vous : depense de 25000 MGA ?',
      action: { type: 'none' },
      sender,
    });

    const res = await app.inject({
      method: 'POST',
      url: '/webhooks/whapi',
      payload: payload('Lasa 25000 solika'),
    });
    await app.close();

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ ok: true, saved: false, pending: true });
    expect(sent).toEqual([
      { phone: PHONE, text: 'Confirmez-vous : depense de 25000 MGA ?' },
    ]);
  });

  it('repond 200 meme si l envoi WhatsApp echoue', async () => {
    const sender: ReplySender = {
      mode: 'live',
      async send() {
        throw new Error('Whapi indisponible');
      },
    };

    const app = await buildApp({
      reply: 'Solde : -25000 MGA',
      action: { type: 'answer' },
      sender,
    });

    const res = await app.inject({
      method: 'POST',
      url: '/webhooks/whapi',
      payload: payload('Solde'),
    });
    await app.close();

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ ok: true, saved: false });
    expect(res.json().reply).toBe('Solde : -25000 MGA');
  });

  it('ignore un message envoye par le bot lui-meme', async () => {
    const sender: ReplySender = {
      mode: 'dry',
      send: vi.fn(async () => undefined),
    };

    const app = await buildApp({ reply: 'x', action: { type: 'answer' }, sender });

    const res = await app.inject({
      method: 'POST',
      url: '/webhooks/whapi',
      payload: {
        messages: [
          {
            id: 'self-1',
            from_me: true,
            type: 'text',
            from: `${PHONE}@s.whatsapp.net`,
            chat_id: `${PHONE}@s.whatsapp.net`,
            text: 'Lasa 25000 solika',
          },
        ],
      },
    });
    await app.close();

    expect(res.statusCode).toBe(400);
    expect(sender.send).not.toHaveBeenCalled();
  });
});
