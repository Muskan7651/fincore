import { Beneficiary, Dispute, Transaction, Wallet } from '@/types/finance';

const delay = (ms = 250) => new Promise((resolve) => setTimeout(resolve, ms));

let walletsState: Wallet[] = [
  {
    id: 'w-inr-main',
    name: 'Primary Operating Wallet',
    currency: 'INR',
    balance: 250000,
    isSimulated: true,
  },
  {
    id: 'w-inr-reserve',
    name: 'Simulated Reserve Wallet',
    currency: 'INR',
    balance: 120000,
    isSimulated: true,
  },
];

let beneficiariesState: Beneficiary[] = [
  {
    id: 'b-1',
    fullName: 'Aarav Sharma',
    accountHandle: 'aarav.sharma@simbank',
    bankName: 'Simulated Axis Bank',
    createdAt: '2026-12-01',
  },
  {
    id: 'b-2',
    fullName: 'Priya Verma',
    accountHandle: 'priya.verma@simpay',
    bankName: 'Simulated HDFC Bank',
    createdAt: '2026-12-02',
  },
];

let transactionsState: Transaction[] = [
  {
    id: 'tx-1001',
    fromWalletId: 'w-inr-main',
    beneficiaryId: 'b-1',
    beneficiaryName: 'Aarav Sharma',
    amount: 15000,
    currency: 'INR',
    status: 'COMPLETED',
    createdAt: '2026-12-03 10:15',
    note: 'Vendor settlement (simulated)',
  },
  {
    id: 'tx-1002',
    fromWalletId: 'w-inr-main',
    beneficiaryId: 'b-2',
    beneficiaryName: 'Priya Verma',
    amount: 75000,
    currency: 'INR',
    status: 'PENDING',
    createdAt: '2026-12-03 14:40',
    note: 'High-value transfer review',
    riskFlag: true,
  },
  {
    id: 'tx-1003',
    fromWalletId: 'w-inr-reserve',
    beneficiaryId: 'b-1',
    beneficiaryName: 'Aarav Sharma',
    amount: 4200,
    currency: 'INR',
    status: 'FAILED',
    createdAt: '2026-12-04 09:05',
    note: 'Simulated provider timeout',
  },
];

let disputesState: Dispute[] = [
  {
    id: 'dp-201',
    transactionId: 'tx-1002',
    reason: 'Transfer pending longer than expected simulated window',
    status: 'UNDER_REVIEW',
    createdAt: '2026-12-04',
  },
];

export async function getFinanceSnapshot() {
  await delay(150);
  return {
    wallets: [...walletsState],
    beneficiaries: [...beneficiariesState],
    transactions: [...transactionsState],
    disputes: [...disputesState],
  };
}

export async function addBeneficiary(input: {
  fullName: string;
  accountHandle: string;
  bankName: string;
}): Promise<Beneficiary> {
  await delay(200);
  const newBen: Beneficiary = {
    id: `b-${Date.now()}`,
    fullName: input.fullName,
    accountHandle: input.accountHandle,
    bankName: input.bankName,
    createdAt: new Date().toISOString().slice(0, 10),
  };
  beneficiariesState = [newBen, ...beneficiariesState];
  return newBen;
}

export async function executeSimulatedTransfer(input: {
  fromWalletId: string;
  beneficiaryId: string;
  amount: number;
  note?: string;
  forceSimulateFailure?: boolean;
}): Promise<Transaction> {
  await delay(250);

  const walletIndex = walletsState.findIndex((w) => w.id === input.fromWalletId);
  const beneficiary = beneficiariesState.find((b) => b.id === input.beneficiaryId);

  if (walletIndex === -1 || !beneficiary) {
    throw new Error('Selected wallet ya beneficiary nahi mila.');
  }

  const wallet = walletsState[walletIndex];
  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 16);

  // Failure path: insufficient balance, explicit simulated failure, or special trigger amount 99999
  if (input.forceSimulateFailure || input.amount === 99999 || input.amount > wallet.balance) {
    const reason =
      input.amount > wallet.balance
        ? 'Insufficient simulated wallet balance.'
        : 'Simulated transfer failed due to provider/network error.';

    const failedTx: Transaction = {
      id: `tx-${Math.floor(1000 + Math.random() * 9000)}`,
      fromWalletId: wallet.id,
      beneficiaryId: beneficiary.id,
      beneficiaryName: beneficiary.fullName,
      amount: input.amount,
      currency: wallet.currency,
      status: 'FAILED',
      createdAt: nowStr,
      note: input.note || reason,
    };

    transactionsState = [failedTx, ...transactionsState];
    throw new Error(reason);
  }

  // Deduct simulated balance & record transaction
  const updatedBalance = wallet.balance - input.amount;
  walletsState[walletIndex] = { ...wallet, balance: updatedBalance };

  const isRisky = input.amount >= 50000;
  const createdTx: Transaction = {
    id: `tx-${Math.floor(1000 + Math.random() * 9000)}`,
    fromWalletId: wallet.id,
    beneficiaryId: beneficiary.id,
    beneficiaryName: beneficiary.fullName,
    amount: input.amount,
    currency: wallet.currency,
    status: isRisky ? 'PENDING' : 'COMPLETED',
    createdAt: nowStr,
    note: input.note || 'Simulated transfer',
    riskFlag: isRisky,
  };

  transactionsState = [createdTx, ...transactionsState];
  return createdTx;
}

export async function createDispute(input: {
  transactionId: string;
  reason: string;
}): Promise<Dispute> {
  await delay(200);
  const exists = transactionsState.some((t) => t.id === input.transactionId);
  if (!exists) {
    throw new Error('Valid transaction ID select karein.');
  }

  const newDispute: Dispute = {
    id: `dp-${Math.floor(200 + Math.random() * 800)}`,
    transactionId: input.transactionId,
    reason: input.reason,
    status: 'OPEN',
    createdAt: new Date().toISOString().slice(0, 10),
  };
  disputesState = [newDispute, ...disputesState];
  return newDispute;
}

export async function updateDisputeStatus(
  disputeId: string,
  status: Dispute['status']
): Promise<Dispute> {
  await delay(150);
  const idx = disputesState.findIndex((d) => d.id === disputeId);
  if (idx === -1) throw new Error('Dispute record nahi mila.');
  disputesState[idx] = { ...disputesState[idx], status };
  return disputesState[idx];
}

export function resetSimulatedState() {
  walletsState = [
    {
      id: 'w-inr-main',
      name: 'Primary Operating Wallet',
      currency: 'INR',
      balance: 250000,
      isSimulated: true,
    },
    {
      id: 'w-inr-reserve',
      name: 'Simulated Reserve Wallet',
      currency: 'INR',
      balance: 120000,
      isSimulated: true,
    },
  ];
  beneficiariesState = [
    {
      id: 'b-1',
      fullName: 'Aarav Sharma',
      accountHandle: 'aarav.sharma@simbank',
      bankName: 'Simulated Axis Bank',
      createdAt: '2026-12-01',
    },
    {
      id: 'b-2',
      fullName: 'Priya Verma',
      accountHandle: 'priya.verma@simpay',
      bankName: 'Simulated HDFC Bank',
      createdAt: '2026-12-02',
    },
  ];
  transactionsState = [
    {
      id: 'tx-1001',
      fromWalletId: 'w-inr-main',
      beneficiaryId: 'b-1',
      beneficiaryName: 'Aarav Sharma',
      amount: 15000,
      currency: 'INR',
      status: 'COMPLETED',
      createdAt: '2026-12-03 10:15',
      note: 'Vendor settlement (simulated)',
    },
    {
      id: 'tx-1002',
      fromWalletId: 'w-inr-main',
      beneficiaryId: 'b-2',
      beneficiaryName: 'Priya Verma',
      amount: 75000,
      currency: 'INR',
      status: 'PENDING',
      createdAt: '2026-12-03 14:40',
      note: 'High-value transfer review',
      riskFlag: true,
    },
    {
      id: 'tx-1003',
      fromWalletId: 'w-inr-reserve',
      beneficiaryId: 'b-1',
      beneficiaryName: 'Aarav Sharma',
      amount: 4200,
      currency: 'INR',
      status: 'FAILED',
      createdAt: '2026-12-04 09:05',
      note: 'Simulated provider timeout',
    },
  ];
  disputesState = [
    {
      id: 'dp-201',
      transactionId: 'tx-1002',
      reason: 'Transfer pending longer than expected simulated window',
      status: 'UNDER_REVIEW',
      createdAt: '2026-12-04',
    },
  ];
}