import {
  AccountRecord,
  BeneficiaryRecord,
  DisputeRecord,
  PaymentIntentRecord,
  TransactionRecord,
  WalletRecord,
} from '../types/finance';

export interface FinanceDatabase {
  accounts: Map<string, AccountRecord>;
  wallets: Map<string, WalletRecord>;
  beneficiaries: Map<string, BeneficiaryRecord>;
  paymentIntents: Map<string, PaymentIntentRecord>;
  transactions: Map<string, TransactionRecord>;
  disputes: Map<string, DisputeRecord>;
}

const nowIso = () => new Date().toISOString();

export const db: FinanceDatabase = {
  accounts: new Map(),
  wallets: new Map(),
  beneficiaries: new Map(),
  paymentIntents: new Map(),
  transactions: new Map(),
  disputes: new Map(),
};

export function seedInitialData(): void {
  db.accounts.clear();
  db.wallets.clear();
  db.beneficiaries.clear();
  db.paymentIntents.clear();
  db.transactions.clear();
  db.disputes.clear();

  const ts = nowIso();

  const primaryAccount: AccountRecord = {
    id: 'acc-1001',
    ownerName: 'Muskan Gaur',
    ownerEmail: 'muskan@fincore.demo',
    currency: 'INR',
    status: 'ACTIVE',
    createdAt: ts,
  };

  const secondaryAccount: AccountRecord = {
    id: 'acc-1002',
    ownerName: 'Aarav Sharma',
    ownerEmail: 'aarav@fincore.demo',
    currency: 'INR',
    status: 'ACTIVE',
    createdAt: ts,
  };

  const frozenAccount: AccountRecord = {
    id: 'acc-1003',
    ownerName: 'Frozen Compliance Account',
    ownerEmail: 'frozen@fincore.demo',
    currency: 'INR',
    status: 'FROZEN',
    createdAt: ts,
  };

  db.accounts.set(primaryAccount.id, primaryAccount);
  db.accounts.set(secondaryAccount.id, secondaryAccount);
  db.accounts.set(frozenAccount.id, frozenAccount);

  db.wallets.set('wal-1001', {
    id: 'wal-1001',
    accountId: 'acc-1001',
    currency: 'INR',
    availableBalance: 50000,
    reservedBalance: 0,
    updatedAt: ts,
  });

  db.wallets.set('wal-1002', {
    id: 'wal-1002',
    accountId: 'acc-1002',
    currency: 'INR',
    availableBalance: 15000,
    reservedBalance: 0,
    updatedAt: ts,
  });

  db.wallets.set('wal-1003', {
    id: 'wal-1003',
    accountId: 'acc-1003',
    currency: 'INR',
    availableBalance: 5000,
    reservedBalance: 0,
    updatedAt: ts,
  });

  db.beneficiaries.set('ben-1001', {
    id: 'ben-1001',
    accountId: 'acc-1001',
    name: 'Aarav Sharma',
    alias: 'aarav-inr',
    accountNumber: 'FIN0001002',
    currency: 'INR',
    createdAt: ts,
  });
}

seedInitialData();