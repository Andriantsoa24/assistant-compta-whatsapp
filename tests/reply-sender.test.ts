import { describe, expect, it, vi } from 'vitest';
import {
  createReplySender,
  type FetchLike,
  WhapiReplySender,
} from '../src/whapi/reply-sender';

const PHONE = '261399999999';

interface Recorded {
  url: string;
  init: { method: string; headers: Record<string, string>; body: string };
}

function fakeFetch(status = 200, body = '{"sent":true}') {
  const calls: Recorded[] = [];
  const impl: FetchLike = async (url, init) => {
    calls.push({ url, init });
    return { ok: status >= 200 && status < 300, status, text: async () => body };
  };
  return { calls, impl };
}

describe('envoi des reponses WhatsApp (Sprint 9)', () => {
  it('mode off : n appelle pas Whapi', async () => {
    const { calls, impl } = fakeFetch();
    const logs: string[] = [];
    const sender = new WhapiReplySender({
      mode: 'off',
      token: 'token-secret',
      fetchImpl: impl,
      logger: (_event, message) => logs.push(message),
    });

    await sender.send(PHONE, 'Bonjour');

    expect(calls).toHaveLength(0);
    expect(logs.join(' ')).toContain('desactive');
  });

  it('mode dry : montre le message sans appeler Whapi', async () => {
    const { calls, impl } = fakeFetch();
    const events: Array<Record<string, unknown>> = [];
    const sender = new WhapiReplySender({
      mode: 'dry',
      token: 'token-secret',
      fetchImpl: impl,
      logger: (event) => events.push(event),
    });

    await sender.send(PHONE, 'Operation enregistree : depense de 25000 MGA.');

    expect(calls).toHaveLength(0);
    expect(events).toHaveLength(1);
    expect(events[0]?.payload).toEqual({
      to: PHONE,
      body: 'Operation enregistree : depense de 25000 MGA.',
    });
  });

  it('mode live : appelle POST /messages/text avec le bon corps', async () => {
    const { calls, impl } = fakeFetch(200);
    const sender = new WhapiReplySender({
      mode: 'live',
      token: 'token-secret',
      apiUrl: 'https://gate.whapi.cloud/',
      fetchImpl: impl,
    });

    await sender.send(PHONE, 'Eny, c est note.');

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('https://gate.whapi.cloud/messages/text');
    expect(calls[0]?.init.method).toBe('POST');
    expect(calls[0]?.init.headers.Authorization).toBe('Bearer token-secret');
    expect(calls[0]?.init.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(calls[0]?.init.body ?? '{}')).toEqual({
      to: PHONE,
      body: 'Eny, c est note.',
    });
  });

  it('mode live : une erreur Whapi remonte un message clair', async () => {
    const { impl } = fakeFetch(401, '{"error":"Unauthorized"}');
    const sender = new WhapiReplySender({
      mode: 'live',
      token: 'token-secret',
      fetchImpl: impl,
    });

    await expect(sender.send(PHONE, 'test')).rejects.toThrow(/HTTP 401/);
  });

  it('ne fait rien si le texte est vide', async () => {
    const { calls, impl } = fakeFetch();
    const sender = new WhapiReplySender({ mode: 'live', token: 'token', fetchImpl: impl });

    await sender.send(PHONE, '   ');

    expect(calls).toHaveLength(0);
  });

  it('sans token, l envoi est automatiquement desactive', () => {
    const sender = createReplySender({ token: undefined, logger: () => undefined });
    expect(sender.mode).toBe('off');
  });

  it('avec un token, l envoi passe en live par defaut', () => {
    const sender = createReplySender({ token: 'token-secret' });
    expect(sender.mode).toBe('live');
  });

  it('un mode explicite est respecte meme avec un token', () => {
    const sender = createReplySender({ token: 'token-secret', mode: 'dry' });
    expect(sender.mode).toBe('dry');
  });
});

describe('whapi reply sender : garde-fous', () => {
  it('le token n apparait jamais dans les logs', async () => {
    const spy = vi.fn();
    const { impl } = fakeFetch(200);
    const sender = new WhapiReplySender({
      mode: 'live',
      token: 'super-token-prive',
      fetchImpl: impl,
      logger: spy,
    });

    await sender.send(PHONE, 'Bonjour');

    expect(JSON.stringify(spy.mock.calls)).not.toContain('super-token-prive');
  });
});
