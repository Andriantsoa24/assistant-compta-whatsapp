/**
 * Envoi des reponses du bot vers WhatsApp (Sprint 9).
 *
 * Trois modes, choisis avec WHAPI_SEND_MODE :
 *   - off  : aucun envoi (la reponse reste dans la reponse HTTP et les logs)
 *   - dry  : on affiche le message qui AURAIT ete envoye, sans appeler Whapi
 *   - live : appel reel POST /messages/text sur l'API Whapi
 *
 * Le token n'est jamais journalise.
 */

export type SendMode = 'off' | 'dry' | 'live';

export interface ReplySender {
  readonly mode: SendMode;
  send(phone: string, text: string): Promise<void>;
}

interface FetchResponse {
  ok: boolean;
  status: number;
  text(): Promise<string>;
}

export type FetchLike = (
  url: string,
  init: {
    method: string;
    headers: Record<string, string>;
    body: string;
    signal?: AbortSignal;
  },
) => Promise<FetchResponse>;

export type ReplyLogger = (event: Record<string, unknown>, message: string) => void;

export interface ReplySenderOptions {
  token?: string | undefined;
  apiUrl?: string | undefined;
  mode?: SendMode | undefined;
  timeoutMs?: number | undefined;
  fetchImpl?: FetchLike | undefined;
  logger?: ReplyLogger | undefined;
}

const DEFAULT_API_URL = 'https://gate.whapi.cloud';
const DEFAULT_TIMEOUT_MS = 10_000;

export class WhapiReplySender implements ReplySender {
  readonly mode: SendMode;

  private readonly token: string | undefined;
  private readonly apiUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: FetchLike;
  private readonly logger: ReplyLogger;

  constructor(options: ReplySenderOptions = {}) {
    this.mode = options.mode ?? 'off';
    this.token = options.token;
    this.apiUrl = (options.apiUrl ?? DEFAULT_API_URL).replace(/\/+$/, '');
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.fetchImpl = options.fetchImpl ?? ((url, init) => fetch(url, init));
    this.logger = options.logger ?? (() => undefined);
  }

  async send(phone: string, text: string): Promise<void> {
    const body = text.trim();
    if (!body) {
      return;
    }

    if (this.mode === 'off') {
      this.logger({ phone }, 'envoi WhatsApp desactive (WHAPI_SEND_MODE=off)');
      return;
    }

    const payload = { to: phone, body };

    if (this.mode === 'dry') {
      this.logger({ phone, payload }, 'envoi WhatsApp simule (WHAPI_SEND_MODE=dry)');
      return;
    }

    if (!this.token) {
      throw new Error('WHAPI_TOKEN manquant : impossible d envoyer dans WhatsApp.');
    }

    const response = await this.fetchImpl(`${this.apiUrl}/messages/text`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok) {
      const details = (await response.text().catch(() => '')).slice(0, 300);
      throw new Error(`Whapi a refuse l envoi (HTTP ${response.status}) ${details}`.trim());
    }

    this.logger({ phone }, 'reponse envoyee dans WhatsApp');
  }
}

export function createReplySender(options: ReplySenderOptions = {}): ReplySender {
  const token = options.token?.trim() || undefined;
  const mode: SendMode = options.mode ?? (token ? 'live' : 'off');

  if (mode === 'live' && !token) {
    options.logger?.({}, 'WHAPI_TOKEN absent : envoi WhatsApp desactive');
    return new WhapiReplySender({ ...options, token: undefined, mode: 'off' });
  }

  return new WhapiReplySender({ ...options, token, mode });
}
