import Fastify from 'fastify';
import { config } from './config';

const app = Fastify({ logger: true });

app.get('/health', async () => ({
  status: 'ok',
  time: new Date().toISOString(),
}));

async function start(): Promise<void> {
  try {
    await app.listen({ port: config.PORT, host: config.HOST });
  } catch (error) {
    app.log.error(error);
    process.exit(1);
  }
}

void start();
