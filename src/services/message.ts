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

export interface NormalizedMessage {
  phone: string | null;
  text: string | null;
  messageId: string | null;
}

export function extractMessage(body: unknown): NormalizedMessage {
  const root = asRecord(body);
  const nested = asRecord(root?.payload) ?? asRecord(root?.message) ?? null;

  return {
    phone:
      pickString(root, ['phone', 'from', 'sender']) ??
      pickString(nested, ['phone', 'from', 'sender', 'chat_id', 'chatId']),
    text:
      pickString(root, ['text', 'body', 'message']) ??
      pickString(nested, ['text', 'body', 'message']),
    messageId:
      pickString(root, ['messageId', 'id']) ??
      pickString(nested, ['messageId', 'id']),
  };
}
