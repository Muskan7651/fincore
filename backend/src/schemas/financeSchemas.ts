import { z } from 'zod';

export const currencySchema = z.enum(['INR', 'USD']);

export const positiveMoneySchema = z
  .number({ invalid_type_error: 'Amount must be a number.' })
  .finite('Amount must be finite.')
  .positive('Amount must be greater than 0.')
  .max(10_000_000, 'Amount exceeds single-operation limit.');

export const createAccountSchema = z.object({
  ownerName: z.string().trim().min(2, 'Owner name must be at least 2 characters.').max(100),
  ownerEmail: z.string().trim().email('Valid email address is required.'),
  currency: currencySchema.default('INR'),
  initialBalance: z.number().finite().min(0, 'Initial balance cannot be negative.').max(10_000_000).default(0),
});

export const walletTopupSchema = z.object({
  accountId: z.string().trim().min(1, 'accountId is required.'),
  amount: positiveMoneySchema,
  note: z.string().trim().max(200).optional(),
});

export const createBeneficiarySchema = z.object({
  accountId: z.string().trim().min(1, 'accountId is required.'),
  name: z.string().trim().min(2, 'Beneficiary name is required.').max(100),
  alias: z.string().trim().min(1, 'Alias is required.').max(50),
  accountNumber: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{6,30}$/, 'Account number must be 6-30 alphanumeric characters.'),
  currency: currencySchema.default('INR'),
});

export const createTransferSchema = z.object({
  sourceAccountId: z.string().trim().min(1, 'sourceAccountId is required.'),
  beneficiaryId: z.string().trim().min(1).optional(),
  targetAccountId: z.string().trim().min(1).optional(),
  amount: positiveMoneySchema,
  note: z.string().trim().max(200).optional(),
  simulateFailure: z.boolean().optional(),
});

export const createPaymentIntentSchema = z.object({
  accountId: z.string().trim().min(1, 'accountId is required.'),
  amount: positiveMoneySchema,
  currency: currencySchema.optional(),
  description: z.string().trim().min(2, 'Description is required.').max(200),
});

export const confirmPaymentIntentSchema = z.object({
  simulateFailure: z.boolean().optional(),
});

export const refundTransactionSchema = z.object({
  transactionId: z.string().trim().min(1, 'transactionId is required.'),
  amount: positiveMoneySchema.optional(),
  reason: z.string().trim().min(2).max(200).optional(),
});

export const reversalTransactionSchema = z.object({
  transactionId: z.string().trim().min(1, 'transactionId is required.'),
  reason: z.string().trim().min(2).max(200).optional(),
});

export const createDisputeSchema = z.object({
  accountId: z.string().trim().min(1, 'accountId is required.'),
  transactionId: z.string().trim().min(1, 'transactionId is required.'),
  reason: z.string().trim().min(5, 'Dispute reason must be at least 5 characters.').max(500),
});

export const resolveDisputeSchema = z.object({
  status: z.enum(['UNDER_REVIEW', 'RESOLVED', 'REJECTED']),
  resolutionNote: z.string().trim().min(2).max(300).optional(),
});