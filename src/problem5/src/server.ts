import 'reflect-metadata';
import { config as loadDotenv } from 'dotenv';
import { createServer, Server } from 'http';
import { initializeTracing } from './libraries/observability';
import { createApp } from './app';
import { loadConfig } from './libraries/config';
import { closeDatabase, initializeDatabase } from './libraries/database';
import { createLogger, getLogger } from './libraries/logger';
import { initializeRedis, closeRedis } from './libraries/cache';

loadDotenv();

// Initialize tracing BEFORE everything else
initializeTracing();

const SHUTDOWN_TIMEOUT_MS = 30_000;

let httpServer: Server | null = null;
let isShuttingDown = false;

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  createLogger(config.LOG_LEVEL);

  await initializeDatabase(config.DATABASE_URL);
  await initializeRedis(process.env.REDIS_URL);

  const app = createApp(config);
  httpServer = createServer(app);

  httpServer.listen(config.PORT, () => {
    getLogger().info({ port: config.PORT }, 'Server started');
  });
}

async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  const logger = getLogger();
  logger.info({ signal }, 'Graceful shutdown initiated');

  const forceExitTimer = setTimeout(() => {
    logger.error('Shutdown timeout exceeded, forcing exit');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);

  try {
    if (httpServer) {
      await new Promise<void>((resolve, reject) => {
        httpServer!.close((err) => (err ? reject(err) : resolve()));
      });
    }
    await closeRedis();
    await closeDatabase();
    clearTimeout(forceExitTimer);
    logger.info('Shutdown complete');
    process.exit(0);
  } catch (error) {
    logger.error({ error }, 'Error during shutdown');
    clearTimeout(forceExitTimer);
    process.exit(1);
  }
}

function registerProcessHandlers(): void {
  const logger = getLogger();

  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('uncaughtException', (error) => {
    logger.fatal({ error }, 'Uncaught exception');
    void shutdown('uncaughtException');
  });
  process.on('unhandledRejection', (reason) => {
    logger.fatal({ reason }, 'Unhandled rejection');
    void shutdown('unhandledRejection');
  });
}

bootstrap()
  .then(() => {
    registerProcessHandlers();
  })
  .catch((error) => {
    console.error('Failed to start server', error);
    process.exit(1);
  });
