import express, { Express, Request, Response } from 'express';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { createV1Routes } from './api/v1/routes';
import { generateOpenApiDocument } from './api/docs/v1.openapi';
import { AppConfig } from './libraries/config';
import { errorHandler } from './libraries/errors';
import { correlationMiddleware, getLogger } from './libraries/logger';
import { isDatabaseHealthy } from './libraries/database';
import { register, metricsMiddleware, getTracingStatus } from './libraries/observability';

export function createApp(_config: AppConfig): Express {
  const app = express();
  const logger = getLogger();

  app.use(correlationMiddleware);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"], // Swagger UI needs inline styles
          scriptSrc: ["'self'", "'unsafe-inline'"], // Swagger UI needs inline scripts
          imgSrc: ["'self'", 'data:', 'validator.swagger.io'],
        },
      },
      hsts: {
        maxAge: 31536000,
        includeSubDomains: true,
        preload: true,
      },
      frameguard: { action: 'deny' },
      noSniff: true,
      xssFilter: true,
    }),
  );
  app.use(metricsMiddleware);
  app.use(
    pinoHttp({
      logger,
      autoLogging: true,
      customProps: (req) => ({
        correlationId: req.headers['x-correlation-id'],
      }),
    }),
  );
  app.use(express.json({ limit: '10kb' }));

  app.get('/metrics', async (_req: Request, res: Response) => {
    res.set('Content-Type', register.contentType);
    res.end(await register.metrics());
  });

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok' });
  });

  app.get('/health/ready', async (_req: Request, res: Response) => {
    const healthy = await isDatabaseHealthy();
    if (healthy) {
      res.status(200).json({ status: 'ready' });
      return;
    }
    res.status(503).json({ status: 'not_ready' });
  });

  app.get('/health/telemetry', (_req: Request, res: Response) => {
    const tracingStatus = getTracingStatus();
    res.status(200).json({
      tracing: tracingStatus,
      metrics: {
        enabled: true,
        endpoint: '/metrics',
      },
    });
  });

  const openApiDoc = generateOpenApiDocument();
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiDoc));
  app.use('/api/v1/docs', swaggerUi.serve, swaggerUi.setup(openApiDoc));

  app.use('/api/v1', createV1Routes());

  app.use(errorHandler);

  return app;
}
