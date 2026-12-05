import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { seedLedgerData } from '../store/ledgerStore';
import { seedInitialData } from '../store/memoryStore';

const app = createApp();

describe('Assessment 03 — Double-Entry Ledger Database & APIs', () => {
  beforeEach(() => {
    seedInitialData();
    seedLedgerData();
  });

  it('posts balanced double-entry transfers, holds, settlements, and audit logs', async () => {
    // 1. Create a new ledger account
    const createAccRes = await request(app).post('/api/v1/ledger/accounts').send({
      accountId: 'acc-1001',
      code: 'USR-INR-MERCHANT',
      name: 'Merchant Settlement Liability',
      type: 'LIABILITY',
      currency: 'INR',
      initialBalance: 0,
    });
    expect(createAccRes.status).toBe(201);
    const merchantLedgerId: string = createAccRes.body.data.id;

    // 2. Post balanced transfer (1250.75 INR)
    const txRes = await request(app).post('/api/v1/ledger/transfers').send({
      idempotencyKey: 'idem-transfer-001',
      sourceLedgerAccountId: 'lacc-1001',
      destinationLedgerAccountId: merchantLedgerId,
      amount: 1250.75,
      description: 'Order #8841 settlement',
      referenceType: 'TRANSFER',
    });
    expect(txRes.status).toBe(201);
    expect(txRes.body.replayed).toBe(false);
    expect(txRes.body.data.entries).toHaveLength(2);
    expect(txRes.body.data.entries[0].direction).toBe('DEBIT');
    expect(txRes.body.data.entries[1].direction).toBe('CREDIT');
    expect(txRes.body.data.entries[0].amount).toBe(1250.75);
    expect(txRes.body.data.entries[1].amount).toBe(1250.75);
    const txId: string = txRes.body.data.id;

    // 3. Place hold and capture it
    const holdRes = await request(app).post('/api/v1/ledger/holds').send({
      idempotencyKey: 'idem-hold-001',
      ledgerAccountId: 'lacc-1001',
      amount: 500,
      reason: 'Pre-authorization for utility bill',
    });
    expect(holdRes.status).toBe(201);
    const holdId: string = holdRes.body.data.id;

    const captureRes = await request(app)
      .post(`/api/v1/ledger/holds/${holdId}/capture`)
      .send({
        idempotencyKey: 'idem-capture-001',
        destinationLedgerAccountId: merchantLedgerId,
      });
    expect(captureRes.status).toBe(200);
    expect(captureRes.body.data.hold.status).toBe('CAPTURED');
    const capturedTxId: string = captureRes.body.data.transaction.id;

    // 4. Create settlement batch for both posted transactions
    const settleRes = await request(app).post('/api/v1/ledger/settlements').send({
      idempotencyKey: 'idem-settle-001',
      currency: 'INR',
      transactionIds: [txId, capturedTxId],
    });
    expect(settleRes.status).toBe(201);
    expect(settleRes.body.data.status).toBe('SETTLED');
    expect(settleRes.body.data.totalAmount).toBe(1750.75);

    // 5. Verify immutability, double-entry balance integrity, and audit trail
    const integrityRes = await request(app).get('/api/v1/ledger/integrity');
    expect(integrityRes.status).toBe(200);
    expect(integrityRes.body.data.balancedJournals).toBe(2);
    expect(integrityRes.body.data.totalEntries).toBe(4);

    const auditRes = await request(app).get('/api/v1/ledger/audit-logs');
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data.length).toBeGreaterThanOrEqual(5);
  });

  it('handles duplicate idempotent requests safely and rejects payload conflicts', async () => {
    const first = await request(app).post('/api/v1/ledger/transfers').send({
      idempotencyKey: 'idem-dup-check-100',
      sourceLedgerAccountId: 'lacc-1001',
      destinationLedgerAccountId: 'lacc-1002',
      amount: 1000,
      description: 'Idempotent transfer test',
    });
    expect(first.status).toBe(201);
    expect(first.body.replayed).toBe(false);

    // Identical retry replays safely without deducting twice
    const replay = await request(app).post('/api/v1/ledger/transfers').send({
      idempotencyKey: 'idem-dup-check-100',
      sourceLedgerAccountId: 'lacc-1001',
      destinationLedgerAccountId: 'lacc-1002',
      amount: 1000,
      description: 'Idempotent transfer test',
    });
    expect(replay.status).toBe(200);
    expect(replay.body.replayed).toBe(true);
    expect(replay.body.data.id).toBe(first.body.data.id);

    const accAfterReplay = await request(app).get('/api/v1/ledger/accounts/lacc-1001');
    expect(accAfterReplay.body.data.postedBalance).toBe(49000);

    // Same idempotency key with modified amount must fail with 409 CONFLICT
    const conflict = await request(app).post('/api/v1/ledger/transfers').send({
      idempotencyKey: 'idem-dup-check-100',
      sourceLedgerAccountId: 'lacc-1001',
      destinationLedgerAccountId: 'lacc-1002',
      amount: 2000,
      description: 'Idempotent transfer test',
    });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe('CONFLICT');
  });

  it('enforces hold reservation boundaries and invalid input validation', async () => {
    // Place hold for 49,500 out of 50,000
    const holdRes = await request(app).post('/api/v1/ledger/holds').send({
      idempotencyKey: 'idem-hold-boundary-1',
      ledgerAccountId: 'lacc-1001',
      amount: 49500,
      reason: 'Large escrow hold',
    });
    expect(holdRes.status).toBe(201);

    // Attempting to transfer 1,000 when only 500 unheld remains must fail
    const blockedTransfer = await request(app).post('/api/v1/ledger/transfers').send({
      idempotencyKey: 'idem-transfer-over-hold',
      sourceLedgerAccountId: 'lacc-1001',
      destinationLedgerAccountId: 'lacc-1002',
      amount: 1000,
      description: 'Should fail due to active hold',
    });
    expect(blockedTransfer.status).toBe(422);
    expect(blockedTransfer.body.error.code).toBe('INSUFFICIENT_FUNDS');

    // Release hold and verify balance becomes usable again
    const releaseRes = await request(app)
      .post(`/api/v1/ledger/holds/${holdRes.body.data.id}/release`)
      .send({ idempotencyKey: 'idem-release-boundary-1' });
    expect(releaseRes.status).toBe(200);
    expect(releaseRes.body.data.status).toBe('RELEASED');

    // Invalid input check
    const invalidRes = await request(app).post('/api/v1/ledger/accounts').send({
      accountId: 'acc-1001',
      code: 'bad code!',
      name: 'X',
      type: 'INVALID_TYPE',
    });
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rolls back atomically on simulated failure without partial ledger entries or stack traces', async () => {
    const failRes = await request(app).post('/api/v1/ledger/transfers').send({
      idempotencyKey: 'idem-rollback-failure-01',
      sourceLedgerAccountId: 'lacc-1001',
      destinationLedgerAccountId: 'lacc-1002',
      amount: 2500,
      description: 'Simulated DB commit failure',
      simulateFailure: true,
    });

    expect(failRes.status).toBe(502);
    expect(failRes.body.success).toBe(false);
    expect(JSON.stringify(failRes.body)).not.toContain('at Object.');

    // Verify balances and entries remained untouched
    const accRes = await request(app).get('/api/v1/ledger/accounts/lacc-1001');
    expect(accRes.body.data.postedBalance).toBe(50000);

    const txListRes = await request(app).get('/api/v1/ledger/transactions');
    expect(txListRes.body.data).toHaveLength(0);
  });
});