import type { Request } from 'express';
import { AppError } from '../errors/AppError.js';

const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 20;

/**
 * Safely parses and caps a limit query parameter to prevent database performance issues.
 *
 * @param req - Express request object
 * @param defaultLimit - Default limit to use if not provided (default: 20)
 * @returns Effective limit that's capped at MAX_LIMIT (100)
 */
export function parseCappedLimit(req: Request, defaultLimit: number = DEFAULT_LIMIT): number {
  const rawLimit = Number(req.query.limit);

  if (!Number.isFinite(rawLimit) || rawLimit <= 0 || rawLimit !== Math.floor(rawLimit)) {
    return defaultLimit;
  }

  return Math.min(rawLimit, MAX_LIMIT);
}

/**
 * Parses a paging query parameter that must be a non-negative integer.
 *
 * Unlike `parseCappedLimit`, an invalid value is rejected instead of being
 * replaced by the default.
 *
 * @throws AppError 400 `VALIDATION_ERROR` when the value is not a non-negative integer
 */
export function parseNonNegativeInt(req: Request, name: string, defaultValue: number): number {
  const raw = req.query[name];
  if (raw === undefined) return defaultValue;

  const value = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isSafeInteger(value)) {
    throw AppError.validation(`${name} must be a non-negative integer`, name);
  }
  return value;
}
