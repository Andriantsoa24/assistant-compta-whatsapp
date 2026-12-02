import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  HOST: z.string().default('0.0.0.0'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL est obligatoire (voir .env.example).'),
  LLM_PROVIDER: z.enum(['mock', 'openai']).default('mock'),
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),
  OPENAI_API_KEY: z.string().optional(),

  // Sprint 9 : envoi des reponses vers WhatsApp
  WHAPI_TOKEN: z.string().optional(),
  WHAPI_API_URL: z.string().default('https://gate.whapi.cloud'),
  WHAPI_SEND_MODE: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.enum(['off', 'dry', 'live']).optional(),
  ),
});

export const config = envSchema.parse(process.env);
