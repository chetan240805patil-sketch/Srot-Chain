import { Router } from 'express';
import { z } from 'zod';
import { allowRoles } from '../middleware/roles.js';
import { validate } from '../middleware/validate.js';
import { listDisputes, raiseDispute, resolveDispute, reviewDispute, raiseSchema } from '../services/disputes.service.js';

export const disputesRouter = Router();
disputesRouter.get('/', (req, res) => res.json(listDisputes(req.user)));
disputesRouter.post('/', allowRoles('farmer', 'factory'), validate(raiseSchema), (req, res) =>
  res.status(201).json(raiseDispute(req.user, req.body, req)),
);
disputesRouter.get('/:id/review', validate(z.object({ id: z.string().min(1) }), 'params'), (req, res) =>
  res.json(reviewDispute(req.user, req.params.id)),
);
disputesRouter.post('/:id/resolve', allowRoles('admin'), validate(z.object({ id: z.string().min(1) }), 'params'), validate(z.object({
  notes: z.string().trim().min(20).max(4000),
  outcome: z.enum(['farmer', 'factory', 'adjusted_payment', 'no_action', 'upheld', 'rejected', 'other']).optional().default('other'),
})), (req, res) => res.json(resolveDispute(req.user, req.params.id, req.body)));
