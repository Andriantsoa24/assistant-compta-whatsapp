import { describe, expect, it } from 'vitest';
import { extractMessage } from '../src/services/message';

describe('normalisation des messages Whapi', () => {
  it('lit un vrai message texte Whapi et retire le suffixe WhatsApp du numéro', () => {
    const result = extractMessage({
      messages: [
        {
          id: 'whapi-msg-1',
          from_me: false,
          type: 'text',
          from: '261312345678@s.whatsapp.net',
          chat_id: '261312345678@s.whatsapp.net',
          text: 'Lasa 25000 solika',
        },
      ],
      event: { type: 'messages', event: 'post' },
    });

    expect(result).toEqual({
      phone: '261312345678',
      text: 'Lasa 25000 solika',
      messageId: 'whapi-msg-1',
    });
  });

  it('ignore les messages envoyés par le bot lui-même', () => {
    const result = extractMessage({
      messages: [
        {
          id: 'self-1',
          from_me: true,
          type: 'text',
          from: '261385350625@s.whatsapp.net',
          text: 'Operation enregistree',
        },
      ],
    });

    expect(result.text).toBeNull();
  });

  it('ignore les images provenant de newsletters', () => {
    const result = extractMessage({
      messages: [
        {
          id: 'newsletter-1',
          from_me: false,
          type: 'image',
          chat_id: '120363285497174087@newsletter',
          from: '@unknown',
          image: { caption: 'Bring on December!' },
        },
      ],
    });

    expect(result).toEqual({ phone: null, text: null, messageId: null });
  });

  it('continue de lire le payload simple du simulateur local', () => {
    const result = extractMessage({
      phone: '261300000001',
      text: 'Eny',
      messageId: 'test-1',
    });

    expect(result).toEqual({
      phone: '261300000001',
      text: 'Eny',
      messageId: 'test-1',
    });
  });
});
