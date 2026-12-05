import {
  AuditLogEntry,
  FundsHold,
  LedgerAccount,
  LedgerEntry,
  LedgerTransaction,
  SettlementBatch,
} from '../types/ledger';
import { db } from './memoryStore';

export interface LedgerDatabase {
  ledgerAccounts: Map<string, LedgerAccount>;
  ledgerTransactions: Map<string, LedgerTransaction>;
  ledgerEntries: LedgerEntry[];
  holds: Map<string, FundsHold>;
  settlements: Map<string, SettlementBatch>;
  auditLogs: AuditLogEntry[];
  idempotencyRecords: Map<string, { operation: string; payloadHash: string; response: unknown }>;
  inFlightKeys: Set<string>;
}

export const ledgerDb: LedgerDatabase = {
  ledgerAccounts: new Map(),
  ledgerTransactions: new Map(),
  ledgerEntries: [],
  holds: new Map(),
  settlements: new Map(),
  auditLogs: [],
  idempotencyRecords: new Map(),
  inFlightKeys: new Set(),
};

// Exact integer minor-unit helpers (avoids IEEE 754 floating-point drift)
export const toMinorUnits = (amount: number): number => Math.round(amount * 100);
export const fromMinorUnits = (minor: number): number => Math.round(minor) / 100;

export function seedLedgerData(): void {
  ledgerDb.ledgerAccounts.clear();
  ledgerDb.ledgerTransactions.clear();
  ledgerDb.ledgerEntries.length = 0;
  ledgerDb.holds.clear();
  ledgerDb.settlements.clear();
  ledgerDb.auditLogs.length = 0;
  ledgerDb.idempotencyRecords.clear();
  ledgerDb.inFlightKeys.clear();

  const ts = new Date().toISOString();

  // Ensure base accounts exist in memoryStore
  const seededAccounts: LedgerAccount[] = [
    {
      id: 'lacc-1001',
      accountId: 'acc-1001',
      code: 'USR-INR-1001',
      name: 'Muskan Gaur Operating Liability',
      type: 'LIABILITY',
      currency: 'INR',
      postedBalance: 50000,
      heldBalance: 0,
      createdAt: ts,
    },
    {
      id: 'lacc-1002',
      accountId: 'acc-1002',
      code: 'USR-INR-1002',
      name: 'Aarav Sharma Operating Liability',
      type: 'LIABILITY',
      currency: 'INR',
      postedBalance: 15000,
      heldBalance: 0,
      createdAt: ts,
    },
    {
      id: 'lacc-clearing',
      accountId: 'acc-1001',
      code: 'SYS-CLR-INR-01',
      name: 'FinCore Settlement Clearing Asset',
      type: 'ASSET',
      currency: 'INR',
      postedBalance: 1000000,
      heldBalance: 0,
      createdAt: ts,
    },
  ];

  for (const acc of seededAccounts) {
    if (db.accounts.has(acc.accountId)) {
      ledgerDb.ledgerAccounts.set(acc.id, acc);
    }
  }
}

/**
 * Atomic transaction boundary wrapper: snapshots state before mutation and rolls back
 * completely if any constraint, validation, or simulated DB failure occurs mid-flight.
 */
export function runInLedgerTransaction<T>(work: () => T): T {
  const accountsSnapshot = new Map(
    Array.from(ledgerDb.ledgerAccounts.entries()).map(([k, v]) => [k, { ...v }])
  );
  const txSnapshot = new Map(
    Array.from(ledgerDb.ledgerTransactions.entries()).map(([k, v]) => [k, { ...v }])
  );
  const entriesLengthSnapshot = ledgerDb.ledgerEntries.length;
  const holdsSnapshot = new Map(
    Array.from(ledgerDb.holds.entries()).map(([k, v]) => [k, { ...v }])
  );
  const settlementsSnapshot = new Map(
    Array.from(ledgerDb.settlements.entries()).map(([k, v]) => [k, { ...v }])
  );
  const auditLengthSnapshot = ledgerDb.auditLogs.length;

  try {
    return work();
  } catch (err) {
    ledgerDb.ledgerAccounts.clear();
    accountsSnapshot.forEach((v, k) => ledgerDb.ledgerAccounts.set(k, v));

    ledgerDb.ledgerTransactions.clear();
    txSnapshot.forEach((v, k) => ledgerDb.ledgerTransactions.set(k, v));

    ledgerDb.ledgerEntries.length = entriesLengthSnapshot;

    ledgerDb.holds.clear();
    holdsSnapshot.forEach((v, k) => ledgerDb.holds.set(k, v));

    ledgerDb.settlements.clear();
    settlementsSnapshot.forEach((v, k) => ledgerDb.settlements.set(k, v));

    ledgerDb.auditLogs.length = auditLengthSnapshot;
    throw err;
  }
}

export function appendImmutableLedgerEntry(entry: LedgerEntry): LedgerEntry {
  const frozenEntry = Object.freeze({ ...entry });
  ledgerDb.ledgerEntries.push(frozenEntry);
  return frozenEntry;
}

seedLedgerData();