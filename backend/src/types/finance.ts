export type CurrencyCode = 'INR' | 'USD';

export type AccountStatus = 'ACTIVE' | 'FROZEN' | 'CLOSED';

export type TransactionType =
  | 'TRANSFER'
  | 'PAYMENT_INTENT'
  | 'REFUND'
  | 'REVERSAL';

export type TransactionStatus =
  | 'PENDING'
  | 'COMPLETED'
  | 'FAILED'
  | 'REFUNDED'
  | 'REVERSED';

export type DisputeStatus = 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED' | 'REJECTED';

export interface AccountRecord {
  id: string;
  ownerName: string;
  ownerEmail: string;
  currency: CurrencyCode;
  status: AccountStatus;
  createdAt: string;
}

export interface WalletRecord {
  id: string;
  accountId: string;
  currency: CurrencyCode;
  availableBalance: number;
  reservedBalance: number;
  updatedAt: string;
}

export interface BeneficiaryRecord {
  id: string;
  accountId: string;
  name: string;
  alias: string;
  accountNumber: string;
  currency: CurrencyCode;
  createdAt: string;
}

export interface PaymentIntentRecord {
  id: string;
  accountId: string;
  amount: number;
  currency: CurrencyCode;
  description: string;
  status: 'REQUIRES_CONFIRMATION' | 'SUCCEEDED' | 'CANCELLED' | 'FAILED';
  createdAt: string;
}

export interface TransactionRecord {
  id: string;
  type: TransactionType;
  status: TransactionStatus;
  sourceAccountId: string;
  targetAccountId?: string;
  beneficiaryId?: string;
  paymentIntentId?: string;
  referenceTransactionId?: string;
  amount: number;
  currency: CurrencyCode;
  note?: string;
  failureReason?: string;
  createdAt: string;
}

export interface DisputeRecord {
  id: string;
  transactionId: string;
  accountId: string;
  reason: string;
  status: DisputeStatus;
  resolutionNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StatementEntry {
  transactionId: string;
  type: TransactionType;
  status: TransactionStatus;
  direction: 'DEBIT' | 'CREDIT' | 'NEUTRAL';
  amount: number;
  currency: CurrencyCode;
  note?: string;
  timestamp: string;
}