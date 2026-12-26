import { Router } from 'express';
import { z } from 'zod';
import { publicVerifyLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { publicLookup } from '../services/verify.service.js';

export const verifyRouter = Router();
verifyRouter.get('/:batchId', publicVerifyLimiter, validate(z.object({ batchId: z.string().min(1).max(100) }), 'params'), (req, res) =>
  res.json(publicLookup(req.params.batchId)),
);
