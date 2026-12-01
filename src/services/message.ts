type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as UnknownRecord)
    : null;
}

function pickString(source: UnknownRecord | null, keys: string[]): string | null {
  if (!source) {
    return null;
  }

  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'string' && value.trim() !== '') {
      return value;
    }
  }

  return null;
}

function normalizePhone(value: string | null): string | null {
  if (!value) {
    return null;
  }

  const digits = value.split('@')[0].replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}

function isIncomingChatMessage(record: UnknownRecord): boolean {
  if (record.from_me === true) {
    return false;
  }

  const chatId = pickString(record, ['chat_id', 'chatId']) ?? '';
  if (chatId.includes('@newsletter')) {
    return false;
  }

  return pickString(record, ['from', 'sender', 'phone']) !== '@unknown';
}

function fromWhapiMessages(messages: unknown[]): NormalizedMessage | null {
  for (const item of messages) {
    const record = asRecord(item);
    if (!record || !isIncomingChatMessage(record)) {
      continue;
    }

    const type = pickString(record, ['type']);
    if (type && type !== 'text' && type !== 'extendedTextMessage') {
      continue;
    }

    const text =
      pickString(record, ['text', 'body', 'message']) ??
      pickString(asRecord(record.text), ['text', 'body', 'message']);
    const phone = normalizePhone(
      pickString(record, ['from', 'sender', 'phone']) ??
        pickString(record, ['chat_id', 'chatId']),
    );

    if (!text || !phone) {
      continue;
    }

    return {
      phone,
      text,
      messageId:
        pickString(record, ['messageId', 'id']) ??
        pickString(asRecord(record.message), ['messageId', 'id']),
    };
  }

  return null;
}

export interface NormalizedMessage {
  phone: string | null;
  text: string | null;
  messageId: string | null;
}

export function extractMessage(body: unknown): NormalizedMessage {
  const root = asRecord(body);

  if (root && Array.isArray(root.messages)) {
    const realMessage = fromWhapiMessages(root.messages);
    if (realMessage) {
      return realMessage;
    }
  }

  const nested = asRecord(root?.payload) ?? asRecord(root?.message) ?? null;

  return {
    phone: normalizePhone(
      pickString(root, ['phone', 'from', 'sender']) ??
        pickString(nested, ['phone', 'from', 'sender', 'chat_id', 'chatId']),
    ),
    text:
      pickString(root, ['text', 'body', 'message']) ??
      pickString(nested, ['text', 'body', 'message']),
    messageId:
      pickString(root, ['messageId', 'id']) ??
      pickString(nested, ['messageId', 'id']),
  };
}
