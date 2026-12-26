import { Router } from 'express';
import { z } from 'zod';
import { allowRoles } from '../middleware/roles.js';
import { validate } from '../middleware/validate.js';
import { createPayment, getPayments, markPaymentPaid } from '../services/ledger.service.js';
import { ledgerRepo } from '../repositories/ledger.repo.js';
import { notFound, forbidden } from '../utils/errors.js';

export const paymentsRouter = Router();
paymentsRouter.get('/', (req, res) => res.json(getPayments(req.user)));
paymentsRouter.post('/', allowRoles('factory'), validate(z.object({
  batchId: z.string().min(1),
  amount: z.coerce.number().positive(),
  rate: z.coerce.number().positive().optional(),
})), (req, res) => res.status(201).json(createPayment(req.user, req.body, req)));
paymentsRouter.post('/:id/mark-paid', allowRoles('factory'), validate(z.object({ id: z.string().min(1) }), 'params'), validate(z.object({
  reference: z.string().trim().min(1).max(200),
})), (req, res) => res.json(markPaymentPaid(req.user, req.params.id, req.body, req)));
paymentsRouter.get('/:id', (req, res) => {
  const payment = ledgerRepo.payments().find((item) => item.id === req.params.id);
  if (!payment) throw notFound('Payment not found.');
  if (req.user.role !== 'admin' && payment[req.user.role] !== req.user.id) throw forbidden();
  return res.json(payment);
});
