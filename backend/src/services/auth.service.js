import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { config } from '../config/env.js';
import { usersRepo } from '../repositories/users.repo.js';
import { ledgerRepo } from '../repositories/ledger.repo.js';
import { newId } from '../utils/ids.js';
import { nowIso } from '../utils/time.js';
import { ApiError } from '../utils/errors.js';

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().transform((value) => value.trim().toLowerCase()),
  password: z.string().min(8).max(128).regex(/[A-Za-z]/).regex(/\d/),
  phone: z.string().trim().min(7).max(24),
  role: z.enum(['farmer', 'distributor', 'transporter', 'factory']),
  region: z.string().trim().max(120).optional().default(''),
  land_size: z.coerce.number().positive().optional(),
  crop_types: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  land_record_id: z.string().trim().max(120).optional(),
  bank_account_holder: z.string().trim().max(120).optional(),
  bank_account_no: z.string().trim().max(40).optional(),
  bank_ifsc: z.string().trim().max(11).optional(),
  company_name: z.string().trim().max(160).optional(),
  license_number: z.string().trim().max(120).optional(),
  certified_products_text: z.string().trim().max(500).optional(),
  vehicle_number: z.string().trim().max(40).optional(),
  vehicle_type: z.string().trim().max(100).optional(),
  driver_name: z.string().trim().max(120).optional(),
  factory_name: z.string().trim().max(160).optional(),
  capacity: z.coerce.number().positive().optional(),
}).strict();

export const loginSchema = z.object({
  email: z.email().transform((value) => value.trim().toLowerCase()),
  password: z.string().min(1).max(128),
});

export async function register(payload) {
  if (usersRepo.findByEmail(payload.email)) throw new ApiError(409, 'An account already exists for this email.');
  const user = {
    id: newId('u'),
    name: payload.name,
    email: payload.email,
    passwordHash: await bcrypt.hash(payload.password, 12),
    role: payload.role,
    status: 'pending',
    phone: payload.phone,
    region: payload.region || '',
    meta: Object.fromEntries(
      Object.entries(payload).filter(([key]) => !['name', 'email', 'password', 'role', 'phone', 'region'].includes(key)),
    ),
    createdAt: nowIso(),
  };
  usersRepo.insert(user);
  return { message: 'Registration submitted for approval.', user: publicUser(user) };
}

export async function login({ email, password }) {
  const user = usersRepo.findByEmail(email);
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new ApiError(401, 'Invalid email or password.');
  }
  if (user.status !== 'approved') throw new ApiError(401, 'Invalid email or password.');
  const accessToken = jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: '2h' });
  ledgerRepo.addAuthEvent(newId('auth'), user.id, 'login', nowIso());
  return { user: publicUser(user), accessToken };
}

export const me = (user) => ({ user: publicUser(user) });
export const logout = (user) => {
  ledgerRepo.addAuthEvent(newId('auth'), user.id, 'logout', nowIso());
  return { success: true };
};

export function publicUser(user) {
  return Object.fromEntries(Object.entries(user).filter(([key]) => key !== 'passwordHash'));
}
