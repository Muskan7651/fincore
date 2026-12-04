export type UserRole = 'CUSTOMER' | 'OPERATIONS';

export type TransactionStatus = 'PENDING' | 'COMPLETED' | 'FAILED' | 'REVERSED';

export type DisputeStatus = 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED';

export interface Wallet {
  id: string;
  name: string;
  currency: 'INR' | 'USD';
  balance: number;
  isSimulated: true;
  flagged?: boolean;
}

export interface Beneficiary {
  id: string;
  fullName: string;
  accountHandle: string;
  bankName: string;
  createdAt: string;
}

export interface Transaction {
  id: string;
  fromWalletId: string;
  beneficiaryId?: string;
  beneficiaryName: string;
  amount: number;
  currency: 'INR' | 'USD';
  status: TransactionStatus;
  createdAt: string;
  note?: string;
  riskFlag?: boolean;
}

export interface Dispute {
  id: string;
  transactionId: string;
  reason: string;
  status: DisputeStatus;
  createdAt: string;
}