import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { routeForBatch } from '../services/ledger.service.js';

export const routeRouter = Router();
routeRouter.get('/:batchId', validate(z.object({ batchId: z.string().min(1) }), 'params'), (req, res) =>
  res.json(routeForBatch(req.params.batchId, req.user)),
);
