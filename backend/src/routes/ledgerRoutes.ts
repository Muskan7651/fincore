import { NextFunction, Request, Response, Router } from 'express';
import {
  createHoldSchema,
  createLedgerAccountSchema,
  createSettlementSchema,
  holdActionSchema,
  postLedgerTransferSchema,
} from '../schemas/ledgerSchemas';
import { ApiError } from '../services/errors';
import { ledgerService } from '../services/ledgerService';
import { z } from 'zod';

export const ledgerRouter = Router();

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

const captureBodySchema = holdActionSchema.extend({
  destinationLedgerAccountId: z.string().trim().min(1, 'destinationLedgerAccountId is required.'),
});

// Ledger Accounts
ledgerRouter.get(
  '/accounts',
  asyncHandler((_req, res) => {
    res.status(200).json({ success: true, data: ledgerService.listLedgerAccounts() });
  })
);

ledgerRouter.post(
  '/accounts',
  asyncHandler((req, res) => {
    const parsed = createLedgerAccountSchema.parse(req.body);
    const account = ledgerService.createLedgerAccount(parsed);
    res.status(201).json({ success: true, data: account });
  })
);

ledgerRouter.get(
  '/accounts/:ledgerAccountId',
  asyncHandler((req, res) => {
    const id = getParam(req.params.ledgerAccountId, 'ledgerAccountId');
    const account = ledgerService.getLedgerAccount(id);
    res.status(200).json({ success: true, data: account });
  })
);

// Balanced Ledger Transfers & Transactions
ledgerRouter.get(
  '/transactions',
  asyncHandler((_req, res) => {
    res.status(200).json({ success: true, data: ledgerService.listLedgerTransactions() });
  })
);

ledgerRouter.post(
  '/transfers',
  asyncHandler((req, res) => {
    const parsed = postLedgerTransferSchema.parse(req.body);
    const out = ledgerService.postBalancedTransfer(parsed);
    res.status(out.replayed ? 200 : 201).json({
      success: true,
      replayed: out.replayed,
      data: out.transaction,
    });
  })
);

// Holds (Reserve, Capture, Release)
ledgerRouter.get(
  '/holds',
  asyncHandler((_req, res) => {
    res.status(200).json({ success: true, data: ledgerService.listHolds() });
  })
);

ledgerRouter.post(
  '/holds',
  asyncHandler((req, res) => {
    const parsed = createHoldSchema.parse(req.body);
    const out = ledgerService.createHold(parsed);
    res.status(out.replayed ? 200 : 201).json({
      success: true,
      replayed: out.replayed,
      data: out.hold,
    });
  })
);

ledgerRouter.post(
  '/holds/:holdId/capture',
  asyncHandler((req, res) => {
    const holdId = getParam(req.params.holdId, 'holdId');
    const parsed = captureBodySchema.parse(req.body);
    const out = ledgerService.captureHold(
      holdId,
      parsed.destinationLedgerAccountId,
      parsed.idempotencyKey
    );
    res.status(200).json({
      success: true,
      replayed: out.replayed,
      data: {
        hold: out.hold,
        transaction: out.transaction,
      },
    });
  })
);

ledgerRouter.post(
  '/holds/:holdId/release',
  asyncHandler((req, res) => {
    const holdId = getParam(req.params.holdId, 'holdId');
    const parsed = holdActionSchema.parse(req.body);
    const out = ledgerService.releaseHold(holdId, parsed.idempotencyKey);
    res.status(200).json({
      success: true,
      replayed: out.replayed,
      data: out.hold,
    });
  })
);

// Settlements
ledgerRouter.get(
  '/settlements',
  asyncHandler((_req, res) => {
    res.status(200).json({ success: true, data: ledgerService.listSettlements() });
  })
);

ledgerRouter.post(
  '/settlements',
  asyncHandler((req, res) => {
    const parsed = createSettlementSchema.parse(req.body);
    const out = ledgerService.createSettlement(parsed);
    res.status(out.replayed ? 200 : 201).json({
      success: true,
      replayed: out.replayed,
      data: out.settlement,
    });
  })
);

// Audit Logs & Ledger Integrity
ledgerRouter.get(
  '/audit-logs',
  asyncHandler((_req, res) => {
    res.status(200).json({ success: true, data: ledgerService.listAuditLogs() });
  })
);

ledgerRouter.get(
  '/integrity',
  asyncHandler((_req, res) => {
    const check = ledgerService.assertEntryImmutability();
    res.status(200).json({ success: true, data: check });
  })
);