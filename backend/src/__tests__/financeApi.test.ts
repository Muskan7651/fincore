import { createApp } from '../app';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { seedInitialData } from '../store/memoryStore';

const app = createApp();

describe('Assessment 02 — Financial REST APIs', () => {
  beforeEach(() => {
    seedInitialData();
  });

  it('checks health endpoint and lists seeded accounts and wallet', async () => {
    const healthRes = await request(app).get('/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.success).toBe(true);

    const accountsRes = await request(app).get('/api/v1/accounts');
    expect(accountsRes.status).toBe(200);
    expect(Array.isArray(accountsRes.body.data)).toBe(true);
    expect(accountsRes.body.data.length).toBeGreaterThanOrEqual(2);

    const walletRes = await request(app).get('/api/v1/wallets/acc-1001');
    expect(walletRes.status).toBe(200);
    expect(walletRes.body.data.availableBalance).toBe(50000);
  });

  it('completes account, wallet topup, beneficiary, transfer, refund, reversal, dispute, and statement flows', async () => {
    // 1. Create account
    const createAccRes = await request(app).post('/api/v1/accounts').send({
      ownerName: 'Riya Verma',
      ownerEmail: 'riya@fincore.demo',
      currency: 'INR',
      initialBalance: 10000,
    });
    expect(createAccRes.status).toBe(201);
    const newAccountId: string = createAccRes.body.data.account.id;
    expect(createAccRes.body.data.wallet.availableBalance).toBe(10000);

    // 2. Top-up wallet
    const topupRes = await request(app).post('/api/v1/wallets/topup').send({
      accountId: newAccountId,
      amount: 5000,
      note: 'Initial topup',
    });
    expect(topupRes.status).toBe(200);
    expect(topupRes.body.data.availableBalance).toBe(15000);

    // 3. Create beneficiary
    const benRes = await request(app).post('/api/v1/beneficiaries').send({
      accountId: 'acc-1001',
      name: 'Riya Verma',
      alias: 'riya-wallet',
      accountNumber: 'FIN0009999',
      currency: 'INR',
    });
    expect(benRes.status).toBe(201);
    const beneficiaryId: string = benRes.body.data.id;

    // 4. Transfer to targetAccountId
    const transferRes = await request(app).post('/api/v1/transfers').send({
      sourceAccountId: 'acc-1001',
      targetAccountId: newAccountId,
      beneficiaryId,
      amount: 4000,
      note: 'Settlement transfer',
    });
    expect(transferRes.status).toBe(201);
    expect(transferRes.body.data.status).toBe('COMPLETED');
    const transferId: string = transferRes.body.data.id;

    // 5. Payment intent create & confirm
    const intentRes = await request(app).post('/api/v1/payment-intents').send({
      accountId: 'acc-1001',
      amount: 2000,
      description: 'Cloud invoice payment',
    });
    expect(intentRes.status).toBe(201);
    const intentId: string = intentRes.body.data.id;

    const confirmRes = await request(app)
      .post(`/api/v1/payment-intents/${intentId}/confirm`)
      .send({});
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.data.paymentIntent.status).toBe('SUCCEEDED');
    const paymentTxId: string = confirmRes.body.data.transaction.id;

    // 6. Partial refund on payment intent transaction
    const refundRes = await request(app).post('/api/v1/refunds').send({
      transactionId: paymentTxId,
      amount: 500,
      reason: 'Partial overcharge adjustment',
    });
    expect(refundRes.status).toBe(201);
    expect(refundRes.body.data.type).toBe('REFUND');

    // 7. Reversal on transfer transaction
    const reversalRes = await request(app).post('/api/v1/reversals').send({
      transactionId: transferId,
      reason: 'Duplicate transfer reversal',
    });
    expect(reversalRes.status).toBe(201);
    expect(reversalRes.body.data.type).toBe('REVERSAL');

    // 8. Create and resolve dispute
    const disputeRes = await request(app).post('/api/v1/disputes').send({
      accountId: 'acc-1001',
      transactionId: paymentTxId,
      reason: 'Merchant charged twice for service',
    });
    expect(disputeRes.status).toBe(201);
    const disputeId: string = disputeRes.body.data.id;

    const resolveRes = await request(app)
      .patch(`/api/v1/disputes/${disputeId}`)
      .send({
        status: 'RESOLVED',
        resolutionNote: 'Partial refund issued and verified',
      });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.data.status).toBe('RESOLVED');

    // 9. Statement check
    const stmtRes = await request(app).get('/api/v1/statements/acc-1001');
    expect(stmtRes.status).toBe(200);
    expect(stmtRes.body.data.summary.transactionCount).toBeGreaterThanOrEqual(4);
    expect(Array.isArray(stmtRes.body.data.entries)).toBe(true);
  });

  it('rejects invalid inputs with structured 400 validation errors', async () => {
    const res = await request(app).post('/api/v1/transfers').send({
      sourceAccountId: 'acc-1001',
      targetAccountId: 'acc-1002',
      amount: -250,
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('enforces frozen account and insufficient balance boundaries', async () => {
    const frozenRes = await request(app).post('/api/v1/transfers').send({
      sourceAccountId: 'acc-1003',
      targetAccountId: 'acc-1002',
      amount: 100,
    });
    expect(frozenRes.status).toBe(403);
    expect(frozenRes.body.error.code).toBe('ACCOUNT_INACTIVE');

    const overdraftRes = await request(app).post('/api/v1/transfers').send({
      sourceAccountId: 'acc-1002',
      targetAccountId: 'acc-1001',
      amount: 999999,
    });
    expect(overdraftRes.status).toBe(422);
    expect(overdraftRes.body.error.code).toBe('INSUFFICIENT_FUNDS');
  });

  it('handles simulated transfer failure safely without exposing stack traces', async () => {
    const res = await request(app).post('/api/v1/transfers').send({
      sourceAccountId: 'acc-1001',
      targetAccountId: 'acc-1002',
      amount: 1000,
      simulateFailure: true,
    });

    expect(res.status).toBe(502);
    expect(res.body.success).toBe(false);
    expect(JSON.stringify(res.body)).not.toContain('at Object.');
    expect(JSON.stringify(res.body)).not.toContain('node_modules');
  });
});