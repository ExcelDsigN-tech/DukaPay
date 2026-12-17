import { z } from 'zod';
import { stellarAddressSchema } from './stellarSchemas.js';

export const streamEventsQuerySchema = z
  .object({
    borrower: stellarAddressSchema.optional(),
    topic: z.literal('public-solvency').optional(),
  })
  .strict()
  .superRefine((query, context) => {
    if (query.topic && query.borrower) {
      context.addIssue({
        code: 'custom',
        message: 'A public event topic cannot be combined with a borrower filter',
        path: ['borrower'],
      });
    }
  });

export const emptyEventParamsSchema = z.object({}).strict();
export const emptyEventQuerySchema = z.object({}).strict();
export const emptyEventBodySchema = z.object({}).strict().optional();
