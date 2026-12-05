import express, { Request, Response } from 'express';
import { financeRouter } from './routes/financeRoutes';
import { ledgerRouter } from './routes/ledgerRoutes';
import { ApiError, errorHandler } from './services/errors';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      service: 'fincore-backend',
      assessment: '03',
      status: 'ok',
    });
  });

  app.use('/api/v1', financeRouter);
  app.use('/api/v1/ledger', ledgerRouter);

  app.use((req: Request, _res: Response, next) => {
    next(new ApiError(404, 'NOT_FOUND', `Route '${req.method} ${req.originalUrl}' not found.`));
  });

  app.use(errorHandler);

  return app;
}