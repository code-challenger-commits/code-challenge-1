import pino, { Logger } from 'pino';
import { AsyncLocalStorage } from 'async_hooks';

interface CorrelationContext {
  correlationId: string;
  requestId?: string;
}

export const correlationStorage = new AsyncLocalStorage<CorrelationContext>();

let rootLogger: Logger | null = null;

export function createLogger(level = 'info'): Logger {
  rootLogger = pino({
    level,
    base: undefined,
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: {
      log(object) {
        const store = correlationStorage.getStore();
        if (!store) return object;
        return {
          ...object,
          correlationId: store.correlationId,
          ...(store.requestId && { requestId: store.requestId }),
        };
      },
    },
  });
  return rootLogger;
}

export function getLogger(): Logger {
  if (!rootLogger) {
    return createLogger();
  }
  return rootLogger;
}

export function childLogger(module: string): Logger {
  return getLogger().child({ module });
}
