import { usersRepo } from '../repositories/users.repo.js';
import { publicUser } from './auth.service.js';
import { ApiError, notFound } from '../utils/errors.js';

export function listUsers(user) {
  if (user.role === 'admin') return usersRepo.list('approved').map(publicUser);
  if (user.role === 'distributor') {
    return usersRepo
      .list('approved')
      .filter((member) => member.role === 'farmer' || member.role === 'transporter')
      .map(publicUser);
  }
  throw new ApiError(403, 'You cannot view the user directory.');
}

export function pendingUsers() {
  return usersRepo.list('pending').map(publicUser);
}

export function setUserStatus(id, status) {
  const user = usersRepo.findById(id);
  if (!user) throw notFound('Registration not found.');
  if (user.role === 'admin' && status !== 'approved') throw new ApiError(409, 'Admin accounts cannot be disabled here.');
  return publicUser(usersRepo.setStatus(id, status));
}

export function rejectUser(id, reason) {
  if (reason.trim().length < 5) throw new ApiError(422, 'Provide a rejection reason of at least 5 characters.');
  const user = usersRepo.findById(id);
  if (!user || user.status !== 'pending') throw notFound('Registration not found.');
  usersRepo.setStatus(id, 'rejected');
  return { id, rejected: true, rejectionReason: reason.trim() };
}
