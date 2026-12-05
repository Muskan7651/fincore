import crypto from 'crypto';
import { db } from '../store/memoryStore';
import {
  appendImmutableLedgerEntry,
  fromMinorUnits,
  ledgerDb,
  runInLedgerTransaction,
  toMinorUnits,
} from '../store/ledgerStore';
import { CurrencyCode } from '../types/finance';
import {
  AuditLogEntry,
  FundsHold,
  LedgerAccount,
  LedgerEntry,
  LedgerTransaction,
  SettlementBatch,
} from '../types/ledger';
import { ApiError } from './errors';

const makeId = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;

function hashPayload(payload: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

function recordAudit(input: {
  action: string;
  entityType: AuditLogEntry['entityType'];
  entityId: string;
  idempotencyKey?: string;
  actor?: string;
  metadataSummary: Record<string, string | number | boolean>;
}): void {
  const entry: AuditLogEntry = {
    id: makeId('aud'),
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    idempotencyKey: input.idempotencyKey,
    actor: input.actor ?? 'system-ledger',
    metadataSummary: input.metadataSummary,
    createdAt: new Date().toISOString(),
  };
  ledgerDb.auditLogs.push(Object.freeze(entry));
}

function executeIdempotent<T>(
  idempotencyKey: string,
  operation: string,
  payloadForHash: unknown,
  fn: () => T
): { result: T; replayed: boolean } {
  const payloadHash = hashPayload(payloadForHash);
  const existing = ledgerDb.idempotencyRecords.get(idempotencyKey);

  if (existing) {
    if (existing.operation !== operation || existing.payloadHash !== payloadHash) {
      throw new ApiError(
        409,
        'CONFLICT',
        `Idempotency key '${idempotencyKey}' was already used with a different request payload.`
      );
    }
    return { result: existing.response as T, replayed: true };
  }

  if (ledgerDb.inFlightKeys.has(idempotencyKey)) {
    throw new ApiError(
      409,
      'CONFLICT',
      `Request with idempotency key '${idempotencyKey}' is currently in progress.`
    );
  }

  ledgerDb.inFlightKeys.add(idempotencyKey);
  try {
    const result = fn();
    ledgerDb.idempotencyRecords.set(idempotencyKey, {
      operation,
      payloadHash,
      response: result,
    });
    return { result, replayed: false };
  } finally {
    ledgerDb.inFlightKeys.delete(idempotencyKey);
  }
}

function getAvailableMinor(account: LedgerAccount): number {
  return toMinorUnits(account.postedBalance) - toMinorUnits(account.heldBalance);
}

export const ledgerService = {
  listLedgerAccounts(): LedgerAccount[] {
    return Array.from(ledgerDb.ledgerAccounts.values());
  },

  getLedgerAccount(ledgerAccountId: string): LedgerAccount {
    const acc = ledgerDb.ledgerAccounts.get(ledgerAccountId);
    if (!acc) {
      throw new ApiError(404, 'NOT_FOUND', `Ledger account '${ledgerAccountId}' not found.`);
    }
    return acc;
  },

  createLedgerAccount(input: {
    accountId: string;
    code: string;
    name: string;
    type: LedgerAccount['type'];
    currency: CurrencyCode;
    initialBalance: number;
  }): LedgerAccount {
    const parentAccount = db.accounts.get(input.accountId);
    if (!parentAccount) {
      throw new ApiError(404, 'NOT_FOUND', `Referenced account '${input.accountId}' does not exist.`);
    }
    if (parentAccount.status === 'CLOSED') {
      throw new ApiError(403, 'ACCOUNT_INACTIVE', 'Cannot open ledger account for CLOSED account.');
    }

    for (const existing of ledgerDb.ledgerAccounts.values()) {
      if (existing.code === input.code) {
        throw new ApiError(409, 'CONFLICT', `Ledger account code '${input.code}' already exists.`);
      }
    }

    const account: LedgerAccount = {
      id: makeId('lacc'),
      accountId: input.accountId,
      code: input.code,
      name: input.name,
      type: input.type,
      currency: input.currency,
      postedBalance: fromMinorUnits(toMinorUnits(input.initialBalance)),
      heldBalance: 0,
      createdAt: new Date().toISOString(),
    };

    ledgerDb.ledgerAccounts.set(account.id, account);
    recordAudit({
      action: 'LEDGER_ACCOUNT_CREATED',
      entityType: 'LEDGER_ACCOUNT',
      entityId: account.id,
      metadataSummary: {
        code: account.code,
        type: account.type,
        currency: account.currency,
        initialBalance: account.postedBalance,
      },
    });

    return account;
  },

  postBalancedTransfer(input: {
    idempotencyKey: string;
    sourceLedgerAccountId: string;
    destinationLedgerAccountId: string;
    amount: number;
    description: string;
    referenceType: LedgerTransaction['referenceType'];
    referenceId?: string;
    simulateFailure?: boolean;
  }): { transaction: LedgerTransaction; replayed: boolean } {
    const { result, replayed } = executeIdempotent(
      input.idempotencyKey,
      'postBalancedTransfer',
      {
        sourceLedgerAccountId: input.sourceLedgerAccountId,
        destinationLedgerAccountId: input.destinationLedgerAccountId,
        amount: toMinorUnits(input.amount),
        description: input.description,
        referenceType: input.referenceType,
        referenceId: input.referenceId ?? '',
      },
      () =>
        runInLedgerTransaction(() => {
          if (input.sourceLedgerAccountId === input.destinationLedgerAccountId) {
            throw new ApiError(
              400,
              'VALIDATION_ERROR',
              'Source and destination ledger accounts must be different.'
            );
          }

          const sourceAcc = this.getLedgerAccount(input.sourceLedgerAccountId);
          const destAcc = this.getLedgerAccount(input.destinationLedgerAccountId);

          if (sourceAcc.currency !== destAcc.currency) {
            throw new ApiError(
              400,
              'VALIDATION_ERROR',
              `Currency mismatch between source (${sourceAcc.currency}) and destination (${destAcc.currency}).`
            );
          }

          const amountMinor = toMinorUnits(input.amount);
          if (amountMinor <= 0) {
            throw new ApiError(400, 'VALIDATION_ERROR', 'Amount must be positive.');
          }

          const availableMinor = getAvailableMinor(sourceAcc);
          if (availableMinor < amountMinor) {
            throw new ApiError(
              422,
              'INSUFFICIENT_FUNDS',
              `Insufficient unheld balance in '${sourceAcc.id}'. Available: ${fromMinorUnits(availableMinor)} ${sourceAcc.currency}.`
            );
          }

          if (input.simulateFailure) {
            throw new ApiError(
              502,
              'INTERNAL_ERROR',
              'Simulated ledger commit failure; transaction rolled back atomically.'
            );
          }

          const now = new Date().toISOString();
          const journalId = makeId('jrn');
          const amountExact = fromMinorUnits(amountMinor);

          const debitEntry: LedgerEntry = appendImmutableLedgerEntry({
            id: makeId('le'),
            journalId,
            ledgerAccountId: sourceAcc.id,
            direction: 'DEBIT',
            amount: amountExact,
            currency: sourceAcc.currency,
            description: `${input.description} (DEBIT)`,
            createdAt: now,
          });

          const creditEntry: LedgerEntry = appendImmutableLedgerEntry({
            id: makeId('le'),
            journalId,
            ledgerAccountId: destAcc.id,
            direction: 'CREDIT',
            amount: amountExact,
            currency: destAcc.currency,
            description: `${input.description} (CREDIT)`,
            createdAt: now,
          });

          // Verify strict double-entry balance invariant: total debit === total credit
          const debitSum = debitEntry.direction === 'DEBIT' ? toMinorUnits(debitEntry.amount) : 0;
          const creditSum = creditEntry.direction === 'CREDIT' ? toMinorUnits(creditEntry.amount) : 0;
          if (debitSum !== creditSum || debitSum !== amountMinor) {
            throw new ApiError(500, 'INTERNAL_ERROR', 'Ledger entry imbalance detected; aborting.');
          }

          sourceAcc.postedBalance = fromMinorUnits(toMinorUnits(sourceAcc.postedBalance) - amountMinor);
          destAcc.postedBalance = fromMinorUnits(toMinorUnits(destAcc.postedBalance) + amountMinor);

          const tx: LedgerTransaction = {
            id: journalId,
            idempotencyKey: input.idempotencyKey,
            referenceType: input.referenceType,
            referenceId: input.referenceId ?? makeId('ref'),
            status: 'POSTED',
            currency: sourceAcc.currency,
            totalAmount: amountExact,
            entries: [debitEntry, creditEntry],
            createdAt: now,
          };

          ledgerDb.ledgerTransactions.set(tx.id, tx);
          recordAudit({
            action: 'LEDGER_JOURNAL_POSTED',
            entityType: 'LEDGER_TRANSACTION',
            entityId: tx.id,
            idempotencyKey: input.idempotencyKey,
            metadataSummary: {
              sourceLedgerAccountId: sourceAcc.id,
              destinationLedgerAccountId: destAcc.id,
              amount: amountExact,
              currency: tx.currency,
              entryCount: tx.entries.length,
            },
          });

          return tx;
        })
    );

    return { transaction: result, replayed };
  },

  createHold(input: {
    idempotencyKey: string;
    ledgerAccountId: string;
    amount: number;
    reason: string;
  }): { hold: FundsHold; replayed: boolean } {
    const { result, replayed } = executeIdempotent(
      input.idempotencyKey,
      'createHold',
      {
        ledgerAccountId: input.ledgerAccountId,
        amount: toMinorUnits(input.amount),
        reason: input.reason,
      },
      () =>
        runInLedgerTransaction(() => {
          const acc = this.getLedgerAccount(input.ledgerAccountId);
          const amountMinor = toMinorUnits(input.amount);
          const availableMinor = getAvailableMinor(acc);

          if (availableMinor < amountMinor) {
            throw new ApiError(
              422,
              'INSUFFICIENT_FUNDS',
              `Insufficient available balance to place hold. Available: ${fromMinorUnits(availableMinor)} ${acc.currency}.`
            );
          }

          const now = new Date().toISOString();
          acc.heldBalance = fromMinorUnits(toMinorUnits(acc.heldBalance) + amountMinor);

          const hold: FundsHold = {
            id: makeId('hld'),
            idempotencyKey: input.idempotencyKey,
            ledgerAccountId: acc.id,
            amount: fromMinorUnits(amountMinor),
            currency: acc.currency,
            reason: input.reason,
            status: 'ACTIVE',
            createdAt: now,
            updatedAt: now,
          };

          ledgerDb.holds.set(hold.id, hold);
          recordAudit({
            action: 'FUNDS_HOLD_CREATED',
            entityType: 'FUNDS_HOLD',
            entityId: hold.id,
            idempotencyKey: input.idempotencyKey,
            metadataSummary: {
              ledgerAccountId: acc.id,
              amount: hold.amount,
              currency: hold.currency,
              status: hold.status,
            },
          });

          return hold;
        })
    );

    return { hold: result, replayed };
  },

  releaseHold(
    holdId: string,
    idempotencyKey: string
  ): { hold: FundsHold; replayed: boolean } {
    const { result, replayed } = executeIdempotent(
      idempotencyKey,
      `releaseHold:${holdId}`,
      { holdId },
      () =>
        runInLedgerTransaction(() => {
          const hold = ledgerDb.holds.get(holdId);
          if (!hold) {
            throw new ApiError(404, 'NOT_FOUND', `Hold '${holdId}' not found.`);
          }
          if (hold.status !== 'ACTIVE') {
            throw new ApiError(
              409,
              'CONFLICT',
              `Hold '${holdId}' cannot be released from status '${hold.status}'.`
            );
          }

          const acc = this.getLedgerAccount(hold.ledgerAccountId);
          const amountMinor = toMinorUnits(hold.amount);
          acc.heldBalance = fromMinorUnits(Math.max(0, toMinorUnits(acc.heldBalance) - amountMinor));

          hold.status = 'RELEASED';
          hold.updatedAt = new Date().toISOString();

          recordAudit({
            action: 'FUNDS_HOLD_RELEASED',
            entityType: 'FUNDS_HOLD',
            entityId: hold.id,
            idempotencyKey,
            metadataSummary: {
              ledgerAccountId: acc.id,
              amount: hold.amount,
              status: hold.status,
            },
          });

          return hold;
        })
    );

    return { hold: result, replayed };
  },

  captureHold(
    holdId: string,
    destinationLedgerAccountId: string,
    idempotencyKey: string
  ): { hold: FundsHold; transaction: LedgerTransaction; replayed: boolean } {
    const { result, replayed } = executeIdempotent(
      idempotencyKey,
      `captureHold:${holdId}`,
      { holdId, destinationLedgerAccountId },
      () =>
        runInLedgerTransaction(() => {
          const hold = ledgerDb.holds.get(holdId);
          if (!hold) {
            throw new ApiError(404, 'NOT_FOUND', `Hold '${holdId}' not found.`);
          }
          if (hold.status !== 'ACTIVE') {
            throw new ApiError(
              409,
              'CONFLICT',
              `Hold '${holdId}' cannot be captured from status '${hold.status}'.`
            );
          }

          const sourceAcc = this.getLedgerAccount(hold.ledgerAccountId);
          const destAcc = this.getLedgerAccount(destinationLedgerAccountId);
          if (sourceAcc.id === destAcc.id) {
            throw new ApiError(400, 'VALIDATION_ERROR', 'Destination account must differ from source.');
          }
          if (sourceAcc.currency !== destAcc.currency) {
            throw new ApiError(400, 'VALIDATION_ERROR', 'Currency mismatch during hold capture.');
          }

          const amountMinor = toMinorUnits(hold.amount);
          if (toMinorUnits(sourceAcc.heldBalance) < amountMinor) {
            throw new ApiError(422, 'INSUFFICIENT_FUNDS', 'Held balance is lower than hold amount.');
          }
          if (toMinorUnits(sourceAcc.postedBalance) < amountMinor) {
            throw new ApiError(422, 'INSUFFICIENT_FUNDS', 'Posted balance is insufficient to capture hold.');
          }

          const now = new Date().toISOString();
          const journalId = makeId('jrn');
          const amountExact = fromMinorUnits(amountMinor);

          const debitEntry = appendImmutableLedgerEntry({
            id: makeId('le'),
            journalId,
            ledgerAccountId: sourceAcc.id,
            direction: 'DEBIT',
            amount: amountExact,
            currency: sourceAcc.currency,
            description: `Captured hold ${hold.id}: ${hold.reason} (DEBIT)`,
            createdAt: now,
          });

          const creditEntry = appendImmutableLedgerEntry({
            id: makeId('le'),
            journalId,
            ledgerAccountId: destAcc.id,
            direction: 'CREDIT',
            amount: amountExact,
            currency: destAcc.currency,
            description: `Captured hold ${hold.id}: ${hold.reason} (CREDIT)`,
            createdAt: now,
          });

          sourceAcc.heldBalance = fromMinorUnits(toMinorUnits(sourceAcc.heldBalance) - amountMinor);
          sourceAcc.postedBalance = fromMinorUnits(toMinorUnits(sourceAcc.postedBalance) - amountMinor);
          destAcc.postedBalance = fromMinorUnits(toMinorUnits(destAcc.postedBalance) + amountMinor);

          hold.status = 'CAPTURED';
          hold.updatedAt = now;

          const tx: LedgerTransaction = {
            id: journalId,
            idempotencyKey,
            referenceType: 'HOLD',
            referenceId: hold.id,
            status: 'POSTED',
            currency: sourceAcc.currency,
            totalAmount: amountExact,
            entries: [debitEntry, creditEntry],
            createdAt: now,
          };

          ledgerDb.ledgerTransactions.set(tx.id, tx);
          recordAudit({
            action: 'FUNDS_HOLD_CAPTURED',
            entityType: 'FUNDS_HOLD',
            entityId: hold.id,
            idempotencyKey,
            metadataSummary: {
              journalId: tx.id,
              amount: amountExact,
              destinationLedgerAccountId: destAcc.id,
            },
          });

          return { hold, transaction: tx };
        })
    );

    return { ...result, replayed };
  },

  createSettlement(input: {
    idempotencyKey: string;
    currency: CurrencyCode;
    transactionIds: string[];
  }): { settlement: SettlementBatch; replayed: boolean } {
    const { result, replayed } = executeIdempotent(
      input.idempotencyKey,
      'createSettlement',
      {
        currency: input.currency,
        transactionIds: [...input.transactionIds].sort(),
      },
      () =>
        runInLedgerTransaction(() => {
          const uniqueTxIds = Array.from(new Set(input.transactionIds));
          if (uniqueTxIds.length !== input.transactionIds.length) {
            throw new ApiError(
              400,
              'VALIDATION_ERROR',
              'Duplicate transactionIds in a single settlement batch are not allowed.'
            );
          }

          let totalMinor = 0;
          const txsToSettle: LedgerTransaction[] = [];

          for (const txId of uniqueTxIds) {
            const tx = ledgerDb.ledgerTransactions.get(txId);
            if (!tx) {
              throw new ApiError(404, 'NOT_FOUND', `Ledger transaction '${txId}' not found.`);
            }
            if (tx.currency !== input.currency) {
              throw new ApiError(
                400,
                'VALIDATION_ERROR',
                `Transaction '${txId}' currency (${tx.currency}) does not match settlement currency (${input.currency}).`
              );
            }
            if (tx.status !== 'POSTED') {
              throw new ApiError(
                409,
                'CONFLICT',
                `Transaction '${txId}' cannot be settled from status '${tx.status}'.`
              );
            }
            totalMinor += toMinorUnits(tx.totalAmount);
            txsToSettle.push(tx);
          }

          const now = new Date().toISOString();
          for (const tx of txsToSettle) {
            tx.status = 'SETTLED';
            tx.settledAt = now;
          }

          const settlement: SettlementBatch = {
            id: makeId('stl'),
            idempotencyKey: input.idempotencyKey,
            currency: input.currency,
            transactionIds: uniqueTxIds,
            totalAmount: fromMinorUnits(totalMinor),
            status: 'SETTLED',
            createdAt: now,
            settledAt: now,
          };

          ledgerDb.settlements.set(settlement.id, settlement);
          recordAudit({
            action: 'SETTLEMENT_BATCH_COMPLETED',
            entityType: 'SETTLEMENT',
            entityId: settlement.id,
            idempotencyKey: input.idempotencyKey,
            metadataSummary: {
              currency: settlement.currency,
              transactionCount: settlement.transactionIds.length,
              totalAmount: settlement.totalAmount,
            },
          });

          return settlement;
        })
    );

    return { settlement: result, replayed };
  },

  listLedgerTransactions(): LedgerTransaction[] {
    return Array.from(ledgerDb.ledgerTransactions.values());
  },

  listHolds(): FundsHold[] {
    return Array.from(ledgerDb.holds.values());
  },

  listSettlements(): SettlementBatch[] {
    return Array.from(ledgerDb.settlements.values());
  },

  listAuditLogs(): AuditLogEntry[] {
    return [...ledgerDb.auditLogs];
  },

  // Helper to verify that immutable ledger entries cannot be mutated or deleted in-memory
  assertEntryImmutability(): { totalEntries: number; balancedJournals: number } {
    const byJournal = new Map<string, { debits: number; credits: number }>();

    for (const entry of ledgerDb.ledgerEntries) {
      if (!Object.isFrozen(entry)) {
        throw new ApiError(500, 'INTERNAL_ERROR', 'Ledger entry immutability invariant violated.');
      }
      const current = byJournal.get(entry.journalId) ?? { debits: 0, credits: 0 };
      if (entry.direction === 'DEBIT') {
        current.debits += toMinorUnits(entry.amount);
      } else {
        current.credits += toMinorUnits(entry.amount);
      }
      byJournal.set(entry.journalId, current);
    }

    let balancedJournals = 0;
    for (const sums of byJournal.values()) {
      if (sums.debits === sums.credits && sums.debits > 0) {
        balancedJournals += 1;
      } else {
        throw new ApiError(500, 'INTERNAL_ERROR', 'Unbalanced ledger journal detected.');
      }
    }

    return {
      totalEntries: ledgerDb.ledgerEntries.length,
      balancedJournals,
    };
  },
};