import Fastify from 'fastify';
import { config } from './config';
import webhookRoutes from './routes/webhook';

const app = Fastify({ logger: true });

app.get('/health', async () => ({
  status: 'ok',
  time: new Date().toISOString(),
}));

async function start(): Promise<void> {
  try {
    await app.register(webhookRoutes);
    await app.listen({ port: config.PORT, host: config.HOST });
  } catch (error) {
    app.log.error(error);
    process.exit(1);
  }
}

void start();
