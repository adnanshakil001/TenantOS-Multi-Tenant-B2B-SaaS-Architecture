import { Router } from 'express';
import { pingMasterDb } from '../../db/master.js';

export const healthRouter = Router();

healthRouter.get('/health', (_req, res) => {
  res.status(200).json({
    data: {
      ok: true,
      uptime: Math.floor(process.uptime()),
    },
  });
});

healthRouter.get('/ready', async (_req, res) => {
  const dbUp = await pingMasterDb();
  if (!dbUp) {
    res.status(503).json({
      data: {
        ok: false,
        db: 'down',
      },
    });
    return;
  }

  res.status(200).json({
    data: {
      ok: true,
      db: 'up',
    },
  });
});
