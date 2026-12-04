import { NextFunction, Request, Response, Router } from 'express';
import {
  confirmPaymentIntentSchema,
  createAccountSchema,
  createBeneficiarySchema,
  createDisputeSchema,
  createPaymentIntentSchema,
  createTransferSchema,
  refundTransactionSchema,
  resolveDisputeSchema,
  reversalTransactionSchema,
  walletTopupSchema,
} from '../schemas/financeSchemas';
import { ApiError } from '../services/errors';
import { financeService } from '../services/financeService';

export const financeRouter = Router();

const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<void> | void) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

const getParam = (value: string | string[] | undefined, name: string): string => {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || raw.trim().length === 0) {
    throw new ApiError(400, 'VALIDATION_ERROR', `Path parameter ${name} is required.`);
  }
  return raw.trim();
};

// Accounts
financeRouter.get(
  '/accounts',
  asyncHandler((_req, res) => {
    const accounts = financeService.listAccounts();
    res.status(200).json({ success: true, data: accounts });
  })
);

financeRouter.post(
  '/accounts',
  asyncHandler((req, res) => {
    const parsed = createAccountSchema.parse(req.body);
    const created = financeService.createAccount(parsed);
    res.status(201).json({ success: true, data: created });
  })
);

financeRouter.get(
  '/accounts/:accountId',
  asyncHandler((req, res) => {
    const accountId = getParam(req.params.accountId, 'accountId');
    const account = financeService.getAccount(accountId);
    res.status(200).json({ success: true, data: account });
  })
);

// Wallets
financeRouter.get(
  '/wallets/:accountId',
  asyncHandler((req, res) => {
    const accountId = getParam(req.params.accountId, 'accountId');
    const wallet = financeService.getWallet(accountId);
    res.status(200).json({ success: true, data: wallet });
  })
);

financeRouter.post(
  '/wallets/topup',
  asyncHandler((req, res) => {
    const parsed = walletTopupSchema.parse(req.body);
    const wallet = financeService.topupWallet(parsed);
    res.status(200).json({ success: true, data: wallet });
  })
);

// Beneficiaries
financeRouter.get(
  '/beneficiaries',
  asyncHandler((req, res) => {
    const accountId = typeof req.query.accountId === 'string' ? req.query.accountId.trim() : '';
    if (!accountId) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Query parameter accountId is required.');
    }
    const beneficiaries = financeService.listBeneficiaries(accountId);
    res.status(200).json({ success: true, data: beneficiaries });
  })
);

financeRouter.post(
  '/beneficiaries',
  asyncHandler((req, res) => {
    const parsed = createBeneficiarySchema.parse(req.body);
    const beneficiary = financeService.createBeneficiary(parsed);
    res.status(201).json({ success: true, data: beneficiary });
  })
);

// Transfers
financeRouter.post(
  '/transfers',
  asyncHandler((req, res) => {
    const parsed = createTransferSchema.parse(req.body);
    const transaction = financeService.createTransfer(parsed);
    res.status(201).json({ success: true, data: transaction });
  })
);

// Payment Intents
financeRouter.post(
  '/payment-intents',
  asyncHandler((req, res) => {
    const parsed = createPaymentIntentSchema.parse(req.body);
    const intent = financeService.createPaymentIntent(parsed);
    res.status(201).json({ success: true, data: intent });
  })
);

financeRouter.post(
  '/payment-intents/:intentId/confirm',
  asyncHandler((req, res) => {
    const intentId = getParam(req.params.intentId, 'intentId');
    const parsed = confirmPaymentIntentSchema.parse(req.body ?? {});
    const result = financeService.confirmPaymentIntent(intentId, parsed);
    res.status(200).json({ success: true, data: result });
  })
);

// Refunds
financeRouter.post(
  '/refunds',
  asyncHandler((req, res) => {
    const parsed = refundTransactionSchema.parse(req.body);
    const refundTx = financeService.refundTransaction(parsed);
    res.status(201).json({ success: true, data: refundTx });
  })
);

// Reversals
financeRouter.post(
  '/reversals',
  asyncHandler((req, res) => {
    const parsed = reversalTransactionSchema.parse(req.body);
    const reversalTx = financeService.reverseTransaction(parsed);
    res.status(201).json({ success: true, data: reversalTx });
  })
);

// Disputes
financeRouter.get(
  '/disputes',
  asyncHandler((req, res) => {
    const accountId =
      typeof req.query.accountId === 'string' && req.query.accountId.trim().length > 0
        ? req.query.accountId.trim()
        : undefined;
    const disputes = financeService.listDisputes(accountId);
    res.status(200).json({ success: true, data: disputes });
  })
);

financeRouter.post(
  '/disputes',
  asyncHandler((req, res) => {
    const parsed = createDisputeSchema.parse(req.body);
    const dispute = financeService.createDispute(parsed);
    res.status(201).json({ success: true, data: dispute });
  })
);

financeRouter.patch(
  '/disputes/:disputeId',
  asyncHandler((req, res) => {
    const disputeId = getParam(req.params.disputeId, 'disputeId');
    const parsed = resolveDisputeSchema.parse(req.body);
    const dispute = financeService.updateDispute(disputeId, parsed);
    res.status(200).json({ success: true, data: dispute });
  })
);

// Statements
financeRouter.get(
  '/statements/:accountId',
  asyncHandler((req, res) => {
    const accountId = getParam(req.params.accountId, 'accountId');
    const statement = financeService.getStatement(accountId);
    res.status(200).json({ success: true, data: statement });
  })
);