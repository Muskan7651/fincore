import { z } from 'zod';
import { currencySchema, positiveMoneySchema } from './financeSchemas';

export const idempotencyKeySchema = z
  .string()
  .trim()
  .min(8, 'Idempotency key must be at least 8 characters.')
  .max(128, 'Idempotency key must not exceed 128 characters.');

export const createLedgerAccountSchema = z.object({
  accountId: z.string().trim().min(1, 'accountId is required.'),
  code: z
    .string()
    .trim()
    .regex(/^[A-Z0-9_-]{4,32}$/, 'Code must be 4-32 uppercase alphanumeric/underscore/hyphen chars.'),
  name: z.string().trim().min(2, 'Ledger account name is required.').max(120),
  type: z.enum(['ASSET', 'LIABILITY', 'REVENUE', 'EXPENSE']),
  currency: currencySchema.default('INR'),
  initialBalance: z.number().finite().min(0).max(10_000_000).default(0),
});

export const postLedgerTransferSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  sourceLedgerAccountId: z.string().trim().min(1, 'sourceLedgerAccountId is required.'),
  destinationLedgerAccountId: z.string().trim().min(1, 'destinationLedgerAccountId is required.'),
  amount: positiveMoneySchema,
  description: z.string().trim().min(2, 'Description is required.').max(200),
  referenceType: z
    .enum(['TRANSFER', 'PAYMENT_INTENT', 'REFUND', 'REVERSAL'])
    .default('TRANSFER'),
  referenceId: z.string().trim().min(1).max(100).optional(),
  simulateFailure: z.boolean().optional(),
});

export const createHoldSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  ledgerAccountId: z.string().trim().min(1, 'ledgerAccountId is required.'),
  amount: positiveMoneySchema,
  reason: z.string().trim().min(3, 'Reason must be at least 3 characters.').max(240),
});

export const holdActionSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
});

export const createSettlementSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  currency: currencySchema.default('INR'),
  transactionIds: z
    .array(z.string().trim().min(1))
    .min(1, 'At least one transactionId is required for settlement.')
    .max(100),
});