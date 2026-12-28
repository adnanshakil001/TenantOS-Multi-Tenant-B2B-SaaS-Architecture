import { Router } from 'express';
import { pingMasterDb } from '../../db/master.js';
import { tenantPool } from '../../db/tenantPool.js';

export const healthRouter = Router();

function poolSummary() {
  const stats = tenantPool.stats();
  // Aggregate counters only — never expose the list of tenant database names publicly.
  return {
    size: stats.size,
    maxConnections: stats.maxConnections,
    idleTtlMs: stats.idleTtlMs,
    totalInFlight: stats.totalInFlight,
  };
}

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
        pool: poolSummary(),
      },
    });
    return;
  }

  res.status(200).json({
    data: {
      ok: true,
      db: 'up',
      pool: poolSummary(),
    },
  });
});
