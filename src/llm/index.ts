import { config } from '../config';
import { type LLMProvider } from './provider';
import { createMockProvider } from './mock';
import { createOpenAIProvider } from './openai';

export function createLLMProvider(): LLMProvider {
  if (config.LLM_PROVIDER === 'openai') {
    if (!config.OPENAI_API_KEY) {
      throw new Error(
        'LLM_PROVIDER=openai mais OPENAI_API_KEY est vide. Renseigne la cle dans .env.',
      );
    }
    return createOpenAIProvider(config.OPENAI_API_KEY, config.OPENAI_MODEL);
  }

  return createMockProvider();
}
