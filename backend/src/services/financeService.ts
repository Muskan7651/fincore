import crypto from 'crypto';
import { db } from '../store/memoryStore';
import {
  AccountRecord,
  BeneficiaryRecord,
  CurrencyCode,
  DisputeRecord,
  DisputeStatus,
  PaymentIntentRecord,
  StatementEntry,
  TransactionRecord,
  WalletRecord,
} from '../types/finance';
import { ApiError } from './errors';

const makeId = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
const roundMoney = (val: number) => Math.round(val * 100) / 100;

function requireActiveAccount(accountId: string): AccountRecord {
  const account = db.accounts.get(accountId);
  if (!account) {
    throw new ApiError(404, 'NOT_FOUND', `Account '${accountId}' was not found.`);
  }
  if (account.status !== 'ACTIVE') {
    throw new ApiError(
      403,
      'ACCOUNT_INACTIVE',
      `Account '${accountId}' is currently ${account.status} and cannot perform financial operations.`
    );
  }
  return account;
}

function getWalletByAccountId(accountId: string): WalletRecord {
  for (const wallet of db.wallets.values()) {
    if (wallet.accountId === accountId) {
      return wallet;
    }
  }
  throw new ApiError(404, 'NOT_FOUND', `Wallet for account '${accountId}' was not found.`);
}

export const financeService = {
  // 1. Accounts
  listAccounts(): AccountRecord[] {
    return Array.from(db.accounts.values());
  },

  getAccount(accountId: string): AccountRecord {
    const account = db.accounts.get(accountId);
    if (!account) {
      throw new ApiError(404, 'NOT_FOUND', `Account '${accountId}' was not found.`);
    }
    return account;
  },

  createAccount(input: {
    ownerName: string;
    ownerEmail: string;
    currency: CurrencyCode;
    initialBalance: number;
  }): { account: AccountRecord; wallet: WalletRecord } {
    const emailNormalized = input.ownerEmail.toLowerCase();
    for (const existing of db.accounts.values()) {
      if (existing.ownerEmail.toLowerCase() === emailNormalized) {
        throw new ApiError(409, 'CONFLICT', 'An account with this email already exists.');
      }
    }

    const now = new Date().toISOString();
    const account: AccountRecord = {
      id: makeId('acc'),
      ownerName: input.ownerName,
      ownerEmail: emailNormalized,
      currency: input.currency,
      status: 'ACTIVE',
      createdAt: now,
    };

    const wallet: WalletRecord = {
      id: makeId('wal'),
      accountId: account.id,
      currency: input.currency,
      availableBalance: roundMoney(input.initialBalance),
      reservedBalance: 0,
      updatedAt: now,
    };

    db.accounts.set(account.id, account);
    db.wallets.set(wallet.id, wallet);

    return { account, wallet };
  },

  // 2. Wallets
  getWallet(accountId: string): WalletRecord {
    this.getAccount(accountId);
    return getWalletByAccountId(accountId);
  },

  topupWallet(input: { accountId: string; amount: number }): WalletRecord {
    requireActiveAccount(input.accountId);
    const wallet = getWalletByAccountId(input.accountId);
    wallet.availableBalance = roundMoney(wallet.availableBalance + input.amount);
    wallet.updatedAt = new Date().toISOString();
    return wallet;
  },

  // 3. Beneficiaries
  listBeneficiaries(accountId: string): BeneficiaryRecord[] {
    this.getAccount(accountId);
    return Array.from(db.beneficiaries.values()).filter((b) => b.accountId === accountId);
  },

  createBeneficiary(input: {
    accountId: string;
    name: string;
    alias: string;
    accountNumber: string;
    currency: CurrencyCode;
  }): BeneficiaryRecord {
    const account = requireActiveAccount(input.accountId);
    if (account.currency !== input.currency) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        `Beneficiary currency (${input.currency}) must match account currency (${account.currency}).`
      );
    }

    for (const existing of db.beneficiaries.values()) {
      if (
        existing.accountId === input.accountId &&
        existing.alias.toLowerCase() === input.alias.toLowerCase()
      ) {
        throw new ApiError(409, 'CONFLICT', `Beneficiary alias '${input.alias}' already exists.`);
      }
    }

    const beneficiary: BeneficiaryRecord = {
      id: makeId('ben'),
      accountId: input.accountId,
      name: input.name,
      alias: input.alias,
      accountNumber: input.accountNumber,
      currency: input.currency,
      createdAt: new Date().toISOString(),
    };

    db.beneficiaries.set(beneficiary.id, beneficiary);
    return beneficiary;
  },

  // 4. Transfers
  createTransfer(input: {
    sourceAccountId: string;
    beneficiaryId?: string;
    targetAccountId?: string;
    amount: number;
    note?: string;
    simulateFailure?: boolean;
  }): TransactionRecord {
    if (!input.beneficiaryId && !input.targetAccountId) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        'Either beneficiaryId or targetAccountId must be provided.'
      );
    }

    const sourceAccount = requireActiveAccount(input.sourceAccountId);
    const sourceWallet = getWalletByAccountId(sourceAccount.id);

    if (input.targetAccountId && input.targetAccountId === input.sourceAccountId) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Self-transfer to the same account is not allowed.');
    }

    let targetWallet: WalletRecord | undefined;

    if (input.beneficiaryId) {
      const beneficiary = db.beneficiaries.get(input.beneficiaryId);
      if (!beneficiary) {
        throw new ApiError(404, 'NOT_FOUND', `Beneficiary '${input.beneficiaryId}' was not found.`);
      }
      if (beneficiary.accountId !== sourceAccount.id) {
        throw new ApiError(
          403,
          'FORBIDDEN',
          'Beneficiary does not belong to the source account.'
        );
      }
    }

    if (input.targetAccountId) {
      const targetAccount = requireActiveAccount(input.targetAccountId);
      if (targetAccount.currency !== sourceAccount.currency) {
        throw new ApiError(
          400,
          'VALIDATION_ERROR',
          'Cross-currency transfers are not supported on this endpoint.'
        );
      }
      targetWallet = getWalletByAccountId(targetAccount.id);
    }

    const amount = roundMoney(input.amount);
    if (sourceWallet.availableBalance < amount) {
      throw new ApiError(
        422,
        'INSUFFICIENT_FUNDS',
        `Insufficient wallet balance. Available: ${sourceWallet.availableBalance} ${sourceAccount.currency}.`
      );
    }

    const now = new Date().toISOString();

    // Expected downstream rail failure path (recorded safely without debiting funds)
    if (input.simulateFailure) {
      const failedTx: TransactionRecord = {
        id: makeId('tx'),
        type: 'TRANSFER',
        status: 'FAILED',
        sourceAccountId: sourceAccount.id,
        targetAccountId: input.targetAccountId,
        beneficiaryId: input.beneficiaryId,
        amount,
        currency: sourceAccount.currency,
        note: input.note,
        failureReason: 'Simulated clearing rail timeout',
        createdAt: now,
      };
      db.transactions.set(failedTx.id, failedTx);
      throw new ApiError(
        502,
        'INTERNAL_ERROR',
        `Transfer failed safely due to simulated clearing rail timeout (ref: ${failedTx.id}).`
      );
    }

    sourceWallet.availableBalance = roundMoney(sourceWallet.availableBalance - amount);
    sourceWallet.updatedAt = now;

    if (targetWallet) {
      targetWallet.availableBalance = roundMoney(targetWallet.availableBalance + amount);
      targetWallet.updatedAt = now;
    }

    const tx: TransactionRecord = {
      id: makeId('tx'),
      type: 'TRANSFER',
      status: 'COMPLETED',
      sourceAccountId: sourceAccount.id,
      targetAccountId: input.targetAccountId,
      beneficiaryId: input.beneficiaryId,
      amount,
      currency: sourceAccount.currency,
      note: input.note,
      createdAt: now,
    };

    db.transactions.set(tx.id, tx);
    return tx;
  },

  // 5. Payment Intents
  createPaymentIntent(input: {
    accountId: string;
    amount: number;
    currency?: CurrencyCode;
    description: string;
  }): PaymentIntentRecord {
    const account = requireActiveAccount(input.accountId);
    const currency = input.currency ?? account.currency;

    if (currency !== account.currency) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        `Payment intent currency (${currency}) must match account currency (${account.currency}).`
      );
    }

    const intent: PaymentIntentRecord = {
      id: makeId('pi'),
      accountId: account.id,
      amount: roundMoney(input.amount),
      currency,
      description: input.description,
      status: 'REQUIRES_CONFIRMATION',
      createdAt: new Date().toISOString(),
    };

    db.paymentIntents.set(intent.id, intent);
    return intent;
  },

  confirmPaymentIntent(
    intentId: string,
    options?: { simulateFailure?: boolean }
  ): { paymentIntent: PaymentIntentRecord; transaction?: TransactionRecord } {
    const intent = db.paymentIntents.get(intentId);
    if (!intent) {
      throw new ApiError(404, 'NOT_FOUND', `Payment intent '${intentId}' was not found.`);
    }
    if (intent.status !== 'REQUIRES_CONFIRMATION') {
      throw new ApiError(
        409,
        'CONFLICT',
        `Payment intent '${intentId}' cannot be confirmed from status '${intent.status}'.`
      );
    }

    const account = requireActiveAccount(intent.accountId);
    const wallet = getWalletByAccountId(account.id);

    if (options?.simulateFailure) {
      intent.status = 'FAILED';
      throw new ApiError(402, 'INTERNAL_ERROR', 'Payment intent authorization declined by simulated issuer.');
    }

    if (wallet.availableBalance < intent.amount) {
      throw new ApiError(
        422,
        'INSUFFICIENT_FUNDS',
        `Insufficient balance to confirm payment intent. Available: ${wallet.availableBalance} ${wallet.currency}.`
      );
    }

    const now = new Date().toISOString();
    wallet.availableBalance = roundMoney(wallet.availableBalance - intent.amount);
    wallet.updatedAt = now;
    intent.status = 'SUCCEEDED';

    const tx: TransactionRecord = {
      id: makeId('tx'),
      type: 'PAYMENT_INTENT',
      status: 'COMPLETED',
      sourceAccountId: account.id,
      paymentIntentId: intent.id,
      amount: intent.amount,
      currency: intent.currency,
      note: intent.description,
      createdAt: now,
    };

    db.transactions.set(tx.id, tx);
    return { paymentIntent: intent, transaction: tx };
  },

  // 6. Refunds
  refundTransaction(input: {
    transactionId: string;
    amount?: number;
    reason?: string;
  }): TransactionRecord {
    const original = db.transactions.get(input.transactionId);
    if (!original) {
      throw new ApiError(404, 'NOT_FOUND', `Transaction '${input.transactionId}' was not found.`);
    }
    if (original.type !== 'TRANSFER' && original.type !== 'PAYMENT_INTENT') {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        `Transactions of type '${original.type}' cannot be refunded.`
      );
    }
    if (original.status !== 'COMPLETED') {
      throw new ApiError(
        409,
        'CONFLICT',
        `Only COMPLETED transactions can be refunded (current status: ${original.status}).`
      );
    }

    const alreadyRefunded = Array.from(db.transactions.values())
      .filter((t) => t.type === 'REFUND' && t.referenceTransactionId === original.id)
      .reduce((sum, t) => sum + t.amount, 0);

    const remainingRefundable = roundMoney(original.amount - alreadyRefunded);
    const refundAmount = roundMoney(input.amount ?? remainingRefundable);

    if (refundAmount <= 0 || refundAmount > remainingRefundable) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        `Refund amount exceeds remaining refundable balance (${remainingRefundable} ${original.currency}).`
      );
    }

    requireActiveAccount(original.sourceAccountId);
    const sourceWallet = getWalletByAccountId(original.sourceAccountId);

    const now = new Date().toISOString();
    sourceWallet.availableBalance = roundMoney(sourceWallet.availableBalance + refundAmount);
    sourceWallet.updatedAt = now;

    if (roundMoney(alreadyRefunded + refundAmount) === original.amount) {
      original.status = 'REFUNDED';
    }

    const refundTx: TransactionRecord = {
      id: makeId('tx'),
      type: 'REFUND',
      status: 'COMPLETED',
      sourceAccountId: original.sourceAccountId,
      referenceTransactionId: original.id,
      amount: refundAmount,
      currency: original.currency,
      note: input.reason ?? `Refund for ${original.id}`,
      createdAt: now,
    };

    db.transactions.set(refundTx.id, refundTx);
    return refundTx;
  },

  // 7. Reversals
  reverseTransaction(input: { transactionId: string; reason?: string }): TransactionRecord {
    const original = db.transactions.get(input.transactionId);
    if (!original) {
      throw new ApiError(404, 'NOT_FOUND', `Transaction '${input.transactionId}' was not found.`);
    }
    if (original.type !== 'TRANSFER') {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Only TRANSFER transactions can be reversed.');
    }
    if (original.status !== 'COMPLETED') {
      throw new ApiError(
        409,
        'CONFLICT',
        `Transaction '${original.id}' cannot be reversed from status '${original.status}'.`
      );
    }

    requireActiveAccount(original.sourceAccountId);
    const sourceWallet = getWalletByAccountId(original.sourceAccountId);

    if (original.targetAccountId) {
      const targetWallet = getWalletByAccountId(original.targetAccountId);
      if (targetWallet.availableBalance < original.amount) {
        throw new ApiError(
          422,
          'INSUFFICIENT_FUNDS',
          'Target account has insufficient funds to execute reversal.'
        );
      }
      targetWallet.availableBalance = roundMoney(targetWallet.availableBalance - original.amount);
      targetWallet.updatedAt = new Date().toISOString();
    }

    const now = new Date().toISOString();
    sourceWallet.availableBalance = roundMoney(sourceWallet.availableBalance + original.amount);
    sourceWallet.updatedAt = now;
    original.status = 'REVERSED';

    const reversalTx: TransactionRecord = {
      id: makeId('tx'),
      type: 'REVERSAL',
      status: 'COMPLETED',
      sourceAccountId: original.sourceAccountId,
      targetAccountId: original.targetAccountId,
      referenceTransactionId: original.id,
      amount: original.amount,
      currency: original.currency,
      note: input.reason ?? `Reversal for ${original.id}`,
      createdAt: now,
    };

    db.transactions.set(reversalTx.id, reversalTx);
    return reversalTx;
  },

  // 8. Disputes
  createDispute(input: {
    accountId: string;
    transactionId: string;
    reason: string;
  }): DisputeRecord {
    this.getAccount(input.accountId);
    const tx = db.transactions.get(input.transactionId);
    if (!tx) {
      throw new ApiError(404, 'NOT_FOUND', `Transaction '${input.transactionId}' was not found.`);
    }
    if (tx.sourceAccountId !== input.accountId && tx.targetAccountId !== input.accountId) {
      throw new ApiError(
        403,
        'FORBIDDEN',
        'Account is not authorized to dispute this transaction.'
      );
    }

    for (const existing of db.disputes.values()) {
      if (
        existing.transactionId === input.transactionId &&
        (existing.status === 'OPEN' || existing.status === 'UNDER_REVIEW')
      ) {
        throw new ApiError(
          409,
          'CONFLICT',
          `An active dispute (${existing.id}) already exists for transaction '${input.transactionId}'.`
        );
      }
    }

    const now = new Date().toISOString();
    const dispute: DisputeRecord = {
      id: makeId('dsp'),
      transactionId: input.transactionId,
      accountId: input.accountId,
      reason: input.reason,
      status: 'OPEN',
      createdAt: now,
      updatedAt: now,
    };

    db.disputes.set(dispute.id, dispute);
    return dispute;
  },

  listDisputes(accountId?: string): DisputeRecord[] {
    const all = Array.from(db.disputes.values());
    return accountId ? all.filter((d) => d.accountId === accountId) : all;
  },

  updateDispute(
    disputeId: string,
    input: { status: Exclude<DisputeStatus, 'OPEN'>; resolutionNote?: string }
  ): DisputeRecord {
    const dispute = db.disputes.get(disputeId);
    if (!dispute) {
      throw new ApiError(404, 'NOT_FOUND', `Dispute '${disputeId}' was not found.`);
    }
    if (dispute.status === 'RESOLVED' || dispute.status === 'REJECTED') {
      throw new ApiError(
        409,
        'CONFLICT',
        `Dispute '${disputeId}' is already closed with status '${dispute.status}'.`
      );
    }

    dispute.status = input.status;
    if (input.resolutionNote) {
      dispute.resolutionNote = input.resolutionNote;
    }
    dispute.updatedAt = new Date().toISOString();
    return dispute;
  },

  // 9. Statements
  getStatement(accountId: string): {
    account: AccountRecord;
    wallet: WalletRecord;
    summary: {
      totalDebits: number;
      totalCredits: number;
      transactionCount: number;
    };
    entries: StatementEntry[];
  } {
    const account = this.getAccount(accountId);
    const wallet = getWalletByAccountId(accountId);

    const relatedTxs = Array.from(db.transactions.values())
      .filter((t) => t.sourceAccountId === accountId || t.targetAccountId === accountId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    let totalDebits = 0;
    let totalCredits = 0;

    const entries: StatementEntry[] = relatedTxs.map((tx) => {
      let direction: StatementEntry['direction'] = 'NEUTRAL';

      if (tx.status === 'FAILED') {
        direction = 'NEUTRAL';
      } else if (tx.type === 'REFUND' || tx.type === 'REVERSAL') {
        if (tx.sourceAccountId === accountId) {
          direction = 'CREDIT';
          totalCredits = roundMoney(totalCredits + tx.amount);
        } else if (tx.targetAccountId === accountId) {
          direction = 'DEBIT';
          totalDebits = roundMoney(totalDebits + tx.amount);
        }
      } else if (tx.sourceAccountId === accountId) {
        direction = 'DEBIT';
        totalDebits = roundMoney(totalDebits + tx.amount);
      } else if (tx.targetAccountId === accountId) {
        direction = 'CREDIT';
        totalCredits = roundMoney(totalCredits + tx.amount);
      }

      return {
        transactionId: tx.id,
        type: tx.type,
        status: tx.status,
        direction,
        amount: tx.amount,
        currency: tx.currency,
        note: tx.note ?? tx.failureReason,
        timestamp: tx.createdAt,
      };
    });

    return {
      account,
      wallet,
      summary: {
        totalDebits,
        totalCredits,
        transactionCount: entries.length,
      },
      entries,
    };
  },
};
