import { Router } from 'express';
import { z } from 'zod';
import { allowRoles } from '../middleware/roles.js';
import { validate } from '../middleware/validate.js';
import { pendingUsers, listUsers, rejectUser, setUserStatus } from '../services/users.service.js';

export const usersRouter = Router();
usersRouter.get('/', (req, res) => res.json(listUsers(req.user)));
usersRouter.get('/pending', allowRoles('admin'), (_req, res) => res.json(pendingUsers()));
usersRouter.post('/:id/approve', allowRoles('admin'), validate(z.object({ id: z.string().min(1) }), 'params'), (req, res) =>
  res.json({ user: setUserStatus(req.params.id, 'approved') }),
);
usersRouter.post('/:id/reject', allowRoles('admin'), validate(z.object({ id: z.string().min(1) }), 'params'), validate(z.object({ reason: z.string().trim().min(5).max(2000) })), (req, res) =>
  res.json(rejectUser(req.params.id, req.body.reason)),
);
usersRouter.post('/:id/suspend', allowRoles('admin'), validate(z.object({ id: z.string().min(1) }), 'params'), (req, res) =>
  res.json(setUserStatus(req.params.id, 'suspended')),
);
usersRouter.post('/:id/activate', allowRoles('admin'), validate(z.object({ id: z.string().min(1) }), 'params'), (req, res) =>
  res.json(setUserStatus(req.params.id, 'approved')),
);
