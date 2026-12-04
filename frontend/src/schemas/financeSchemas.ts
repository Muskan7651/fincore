import { z } from 'zod';

export const beneficiarySchema = z.object({
  fullName: z.string().trim().min(2, 'Beneficiary name kam se kam 2 characters ka hona chahiye'),
  accountHandle: z.string().trim().min(4, 'Valid account ya handle enter karein'),
  bankName: z.string().trim().min(2, 'Bank ya provider name enter karein'),
});

export const transferSchema = z.object({
  fromWalletId: z.string().min(1, 'Source wallet select karein'),
  beneficiaryId: z.string().min(1, 'Beneficiary select karein'),
  amount: z.coerce
    .number()
    .positive('Amount 0 se zyada hona chahiye')
    .max(1000000, 'Simulated single transfer limit 10,00,000 hai'),
  note: z.string().trim().max(120, 'Note 120 characters se zyada na ho').optional(),
});

export const disputeSchema = z.object({
  transactionId: z.string().min(1, 'Transaction select karein'),
  reason: z.string().trim().min(8, 'Dispute reason kam se kam 8 characters ka likhein'),
});

export type BeneficiaryInput = z.infer<typeof beneficiarySchema>;
export type TransferInput = z.infer<typeof transferSchema>;
export type DisputeInput = z.infer<typeof disputeSchema>;