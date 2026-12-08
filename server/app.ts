import express, { type Express } from 'express';
import { assessmentsRouter } from './assessments.ts';
import { authRouter } from './auth.ts';
import { candidateRouter, skillsRouter } from './candidate.ts';
import { evaluationsRouter } from './evaluations.ts';
import { passportRouter } from './passport.ts';

export function createApiApp(): Express {
  const app = express();
  app.use(express.json());

  // API v1 routes
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/candidate', candidateRouter);
  app.use('/api/v1/skills', skillsRouter);
  app.use('/api/v1', assessmentsRouter);
  app.use('/api/v1', evaluationsRouter);
  app.use('/api/v1', passportRouter);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  return app;
}
