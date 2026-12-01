import { z } from 'zod';

export const parsedOperationSchema = z.object({
  kind: z.enum(['expense', 'income']),
  amount: z.coerce.number().positive(),
  currency: z.string().length(3).default('MGA'),
  category: z.string().nullable().default(null),
  description: z.string().nullable().default(null),
  language: z.enum(['mg', 'fr']),
  confidence: z.coerce.number().min(0).max(1).default(0.8),
});

export type ParsedOperation = z.infer<typeof parsedOperationSchema>;

export interface LLMProvider {
  readonly name: string;
  parseOperation(text: string): Promise<ParsedOperation>;
}
