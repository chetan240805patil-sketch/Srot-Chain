import { createHash } from 'node:crypto';
import { canonicalJson } from '../utils/canonicalJson.js';

export const hashRecord = (record) =>
  createHash('sha256').update(canonicalJson(record)).digest('hex');
