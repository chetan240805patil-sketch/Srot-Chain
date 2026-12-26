import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { loginLimiter } from '../middleware/rateLimit.js';
import { loginSchema, registerSchema, login, logout, me, register } from '../services/auth.service.js';
import { ApiError } from '../utils/errors.js';

export const authRouter = Router();
authRouter.post('/register', validate(registerSchema), async (req, res) => {
  res.status(201).json(await register(req.body));
});
authRouter.post('/login', loginLimiter, validate(loginSchema), async (req, res) => {
  res.json(await login(req.body));
});
authRouter.get('/me', requireAuth, (req, res) => res.json(me(req.user)));
authRouter.post('/logout', requireAuth, (req, res) => res.json(logout(req.user)));
authRouter.use((error, _req, _res, next) => {
  if (error instanceof ApiError) return next(error);
  return next(error);
});
