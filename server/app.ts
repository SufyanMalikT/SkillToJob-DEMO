import express, { type Express } from 'express';
import { adminRouter } from './admin.ts';
import { adminSkillsRouter } from './adminSkills.ts';
import { assessmentsRouter } from './assessments.ts';
import { authRouter } from './auth.ts';
import { candidateRouter, skillsRouter } from './candidate.ts';
import { evaluationsRouter } from './evaluations.ts';
import { employerRouter } from './employers.ts';
import { integrityRouter } from './integrity.ts';
import { integrityAppealsRouter } from './integrityAppeals.ts';
import { integrityReviewRouter } from './integrityReview.ts';
import { passportRouter } from './passport.ts';

export function createApiApp(): Express {
  const app = express();
  app.use(express.json());

  // API v1 routes
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/candidate', candidateRouter);
  app.use('/api/v1/employer', employerRouter);
  app.use('/api/v1/skills', skillsRouter);
  app.use('/api/v1/admin/skills', adminSkillsRouter);
  app.use('/api/v1/admin', adminRouter);
  app.use('/api/v1', assessmentsRouter);
  app.use('/api/v1', integrityRouter);
  app.use('/api/v1', integrityReviewRouter);
  app.use('/api/v1', integrityAppealsRouter);
  app.use('/api/v1', evaluationsRouter);
  app.use('/api/v1', passportRouter);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  return app;
}
