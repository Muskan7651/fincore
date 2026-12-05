import { CurrencyCode } from './finance';

export type LedgerAccountType = 'ASSET' | 'LIABILITY' | 'REVENUE' | 'EXPENSE';

export type LedgerEntryDirection = 'DEBIT' | 'CREDIT';

export type LedgerTransactionStatus =
  | 'PENDING'
  | 'POSTED'
  | 'VOIDED'
  | 'SETTLED';

export type HoldStatus = 'ACTIVE' | 'CAPTURED' | 'RELEASED' | 'EXPIRED';

export type SettlementStatus = 'PENDING' | 'SETTLED' | 'FAILED';

export interface LedgerAccount {
  id: string;
  accountId: string;
  code: string;
  name: string;
  type: LedgerAccountType;
  currency: CurrencyCode;
  postedBalance: number; // Minor units or exact 2-decimal rounded amount
  heldBalance: number;
  createdAt: string;
}

export interface LedgerEntry {
  id: string;
  journalId: string;
  ledgerAccountId: string;
  direction: LedgerEntryDirection;
  amount: number;
  currency: CurrencyCode;
  description: string;
  createdAt: string;
  // Immutable by design: entries are never mutated or deleted once posted
}

export interface LedgerTransaction {
  id: string;
  idempotencyKey: string;
  referenceType: 'TRANSFER' | 'PAYMENT_INTENT' | 'REFUND' | 'REVERSAL' | 'HOLD' | 'SETTLEMENT';
  referenceId: string;
  status: LedgerTransactionStatus;
  currency: CurrencyCode;
  totalAmount: number;
  entries: LedgerEntry[];
  createdAt: string;
  settledAt?: string;
}

export interface FundsHold {
  id: string;
  idempotencyKey: string;
  ledgerAccountId: string;
  amount: number;
  currency: CurrencyCode;
  reason: string;
  status: HoldStatus;
  createdAt: string;
  updatedAt: string;
}

export interface SettlementBatch {
  id: string;
  idempotencyKey: string;
  currency: CurrencyCode;
  transactionIds: string[];
  totalAmount: number;
  status: SettlementStatus;
  createdAt: string;
  settledAt?: string;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  entityType: 'LEDGER_ACCOUNT' | 'LEDGER_TRANSACTION' | 'FUNDS_HOLD' | 'SETTLEMENT';
  entityId: string;
  idempotencyKey?: string;
  actor: string;
  metadataSummary: Record<string, string | number | boolean>;
  createdAt: string;
}