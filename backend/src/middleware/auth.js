import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import { usersRepo } from '../repositories/users.repo.js';
import { ApiError } from '../utils/errors.js';

export function requireAuth(req, _res, next) {
  const token = req.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return next(new ApiError(401, 'Please sign in to continue.'));
  try {
    const claims = jwt.verify(token, config.jwtSecret);
    const user = usersRepo.findById(claims.sub);
    if (!user || user.status !== 'approved') throw new ApiError(401, 'Please sign in to continue.');
    req.user = user;
    return next();
  } catch (error) {
    return next(error instanceof ApiError ? error : new ApiError(401, 'Please sign in to continue.'));
  }
}
