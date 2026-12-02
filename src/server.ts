import Fastify from 'fastify';
import { config } from './config';
import { checkDatabase, closeDatabase } from './db';
import { createLLMProvider } from './llm';
import { DatabasePendingStore } from './repositories/pending';
import { DatabaseStatsReader } from './repositories/stats';
import { parseRoutes } from './routes/parse';
import { webhookRoutes } from './routes/webhook';
import { ConversationService } from './services/conversation';

const app = Fastify({ logger: true });

app.get('/health', async () => ({
  status: 'ok',
  time: new Date().toISOString(),
}));

app.get('/health/db', async (_request, reply) => {
  try {
    return await checkDatabase();
  } catch (error) {
    app.log.error(error, 'base de donnees indisponible');
    return reply.code(503).send({
      ok: false,
      error: 'Base de donnees indisponible.',
    });
  }
});

async function start(): Promise<void> {
  try {
    const llm = createLLMProvider();
    app.log.info({ provider: llm.name }, 'fournisseur IA actif');

    const conversation = new ConversationService(
      llm,
      new DatabaseStatsReader(),
      new DatabasePendingStore(),
    );

    await app.register(webhookRoutes(conversation));
    await app.register(parseRoutes(llm));
    await app.listen({ port: config.PORT, host: config.HOST });
  } catch (error) {
    app.log.error(error);
    process.exit(1);
  }
}

async function stop(): Promise<void> {
  await app.close();
  await closeDatabase();
  process.exit(0);
}

process.on('SIGINT', () => void stop());
process.on('SIGTERM', () => void stop());

void start();
