'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  CheckCircle2,
  FileSpreadsheet,
  Scale,
  ShieldCheck,
  UserPlus,
  Users,
  Wallet as WalletIcon,
} from 'lucide-react';
import { SimulatedBanner } from '@/components/SimulatedBanner';
import { StatusBadge } from '@/components/StatusBadge';
import {
  beneficiarySchema,
  disputeSchema,
  transferSchema,
} from '@/schemas/financeSchemas';
import {
  addBeneficiary,
  createDispute,
  executeSimulatedTransfer,
  getFinanceSnapshot,
  resetSimulatedState,
  updateDisputeStatus,
} from '@/services/simulatedFinanceApi';
import { Dispute, UserRole } from '@/types/finance';

export function FinanceDashboard() {
  const queryClient = useQueryClient();

  const [role, setRole] = useState<UserRole>('CUSTOMER');
  const [activeTab, setActiveTab] = useState<
    'overview' | 'transfers' | 'beneficiaries' | 'disputes' | 'reports'
  >('overview');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Form states
  const [fromWalletId, setFromWalletId] = useState<string>('w-inr-main');
  const [beneficiaryId, setBeneficiaryId] = useState<string>('b-1');
  const [amountInput, setAmountInput] = useState<string>('');
  const [noteInput, setNoteInput] = useState<string>('');
  const [simulateFailure, setSimulateFailure] = useState<boolean>(false);
  const [transferError, setTransferError] = useState<string | null>(null);
  const [transferSuccess, setTransferSuccess] = useState<string | null>(null);

  const [benName, setBenName] = useState<string>('');
  const [benHandle, setBenHandle] = useState<string>('');
  const [benBank, setBenBank] = useState<string>('');
  const [benError, setBenError] = useState<string | null>(null);
  const [benSuccess, setBenSuccess] = useState<string | null>(null);

  const [disputeTxId, setDisputeTxId] = useState<string>('tx-1002');
  const [disputeReason, setDisputeReason] = useState<string>('');
  const [disputeError, setDisputeError] = useState<string | null>(null);
  const [disputeSuccess, setDisputeSuccess] = useState<string | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['financeSnapshot'],
    queryFn: getFinanceSnapshot,
  });

  const transferMutation = useMutation({
    mutationFn: executeSimulatedTransfer,
    onSuccess: (tx) => {
      setTransferError(null);
      setTransferSuccess(
        `Simulated transfer ${tx.id} (${tx.status}) recorded for ${tx.beneficiaryName}.`
      );
      setAmountInput('');
      setNoteInput('');
      queryClient.invalidateQueries({ queryKey: ['financeSnapshot'] });
    },
    onError: (err: unknown) => {
      setTransferSuccess(null);
      const message =
        err instanceof Error ? err.message : 'Unable to complete simulated transfer.';
      setTransferError(message);
      queryClient.invalidateQueries({ queryKey: ['financeSnapshot'] });
    },
  });

  const beneficiaryMutation = useMutation({
    mutationFn: addBeneficiary,
    onSuccess: (ben) => {
      setBenError(null);
      setBenSuccess(`Beneficiary "${ben.fullName}" added to simulated directory.`);
      setBenName('');
      setBenHandle('');
      setBenBank('');
      setBeneficiaryId(ben.id);
      queryClient.invalidateQueries({ queryKey: ['financeSnapshot'] });
    },
    onError: (err: unknown) => {
      setBenSuccess(null);
      setBenError(err instanceof Error ? err.message : 'Failed to add beneficiary.');
    },
  });

  const disputeMutation = useMutation({
    mutationFn: createDispute,
    onSuccess: (dp) => {
      setDisputeError(null);
      setDisputeSuccess(`Dispute ${dp.id} opened for transaction ${dp.transactionId}.`);
      setDisputeReason('');
      queryClient.invalidateQueries({ queryKey: ['financeSnapshot'] });
    },
    onError: (err: unknown) => {
      setDisputeSuccess(null);
      setDisputeError(err instanceof Error ? err.message : 'Failed to raise dispute.');
    },
  });

  const disputeStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: Dispute['status'] }) =>
      updateDisputeStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['financeSnapshot'] });
    },
  });

  const filteredTransactions = useMemo(() => {
    if (!data) return [];
    return data.transactions.filter((tx) => {
      const matchesStatus = statusFilter === 'ALL' || tx.status === statusFilter;
      const q = searchTerm.trim().toLowerCase();
      const matchesQuery =
        !q ||
        tx.id.toLowerCase().includes(q) ||
        tx.beneficiaryName.toLowerCase().includes(q) ||
        (tx.note && tx.note.toLowerCase().includes(q));
      return matchesStatus && matchesQuery;
    });
  }, [data, statusFilter, searchTerm]);

  const metrics = useMemo(() => {
    if (!data) {
      return {
        totalSimulatedBalance: 0,
        completedVolume: 0,
        pendingVolume: 0,
        failedCount: 0,
        flaggedCount: 0,
      };
    }
    const totalSimulatedBalance = data.wallets.reduce((acc, w) => acc + w.balance, 0);
    const completedVolume = data.transactions
      .filter((t) => t.status === 'COMPLETED')
      .reduce((acc, t) => acc + t.amount, 0);
    const pendingVolume = data.transactions
      .filter((t) => t.status === 'PENDING')
      .reduce((acc, t) => acc + t.amount, 0);
    const failedCount = data.transactions.filter((t) => t.status === 'FAILED').length;
    const flaggedCount = data.transactions.filter((t) => t.riskFlag).length;

    return {
      totalSimulatedBalance,
      completedVolume,
      pendingVolume,
      failedCount,
      flaggedCount,
    };
  }, [data]);

  function handleTransferSubmit(e: React.FormEvent) {
    e.preventDefault();
    setTransferError(null);
    setTransferSuccess(null);

    const parsed = transferSchema.safeParse({
      fromWalletId,
      beneficiaryId,
      amount: amountInput,
      note: noteInput || undefined,
    });

    if (!parsed.success) {
      setTransferError(parsed.error.issues[0]?.message || 'Invalid transfer input.');
      return;
    }

    transferMutation.mutate({
      ...parsed.data,
      forceSimulateFailure: simulateFailure,
    });
  }

  function handleBeneficiarySubmit(e: React.FormEvent) {
    e.preventDefault();
    setBenError(null);
    setBenSuccess(null);

    const parsed = beneficiarySchema.safeParse({
      fullName: benName,
      accountHandle: benHandle,
      bankName: benBank,
    });

    if (!parsed.success) {
      setBenError(parsed.error.issues[0]?.message || 'Invalid beneficiary details.');
      return;
    }

    beneficiaryMutation.mutate(parsed.data);
  }

  function handleDisputeSubmit(e: React.FormEvent) {
    e.preventDefault();
    setDisputeError(null);
    setDisputeSuccess(null);

    const parsed = disputeSchema.safeParse({
      transactionId: disputeTxId,
      reason: disputeReason,
    });

    if (!parsed.success) {
      setDisputeError(parsed.error.issues[0]?.message || 'Invalid dispute details.');
      return;
    }

    disputeMutation.mutate(parsed.data);
  }

  function handleResetDemoData() {
    resetSimulatedState();
    setTransferError(null);
    setTransferSuccess('Simulated demo state reset to initial baseline.');
    queryClient.invalidateQueries({ queryKey: ['financeSnapshot'] });
  }

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl p-6">
        <p className="text-sm text-slate-600">Loading simulated FinCore dashboard...</p>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="mx-auto max-w-6xl p-6">
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          Unable to load simulated finance data right now. Please refresh or reset simulated state.
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xl font-bold tracking-tight text-slate-900">FinCore</span>
              <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                Assessment 01 • Simulated UI
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Customer & Operations Workspace (Simulated Balances & Workflows)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Workspace Role Switcher"
              className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1 text-xs font-medium"
            >
              <button
                type="button"
                onClick={() => setRole('CUSTOMER')}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
                  role === 'CUSTOMER'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                Customer View
              </button>
              <button
                type="button"
                onClick={() => setRole('OPERATIONS')}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
                  role === 'OPERATIONS'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Operations View
              </button>
            </div>

            <button
              type="button"
              onClick={handleResetDemoData}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Reset Simulated Data
            </button>
          </div>
        </div>

        <div className="mx-auto max-w-6xl px-4 pb-3 sm:px-6">
          <SimulatedBanner />
        </div>

        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 sm:px-6">
          {[
            { id: 'overview', label: 'Dashboard & Balances', icon: WalletIcon },
            { id: 'transfers', label: 'Transfers & History', icon: ArrowLeftRight },
            { id: 'beneficiaries', label: 'Beneficiaries', icon: UserPlus },
            { id: 'disputes', label: 'Disputes', icon: Scale },
            { id: 'reports', label: 'Financial Reports', icon: FileSpreadsheet },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition ${
                  active
                    ? 'border-indigo-600 text-indigo-700'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {/* Top KPI Summary Cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-xs font-medium text-slate-500">Total Simulated Balance</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              ₹{metrics.totalSimulatedBalance.toLocaleString('en-IN')}
            </p>
            <span className="mt-2 inline-block rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              Simulated Funds Only
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-xs font-medium text-slate-500">Completed Transfers (Simulated)</p>
            <p className="mt-1 text-2xl font-bold text-emerald-700">
              ₹{metrics.completedVolume.toLocaleString('en-IN')}
            </p>
            <span className="mt-2 inline-block text-[11px] text-slate-500">
              Settled in mock ledger
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-xs font-medium text-slate-500">Pending / Review Volume</p>
            <p className="mt-1 text-2xl font-bold text-amber-700">
              ₹{metrics.pendingVolume.toLocaleString('en-IN')}
            </p>
            <span className="mt-2 inline-block text-[11px] text-slate-500">
              Awaiting simulated settlement
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-xs font-medium text-slate-500">
              {role === 'OPERATIONS' ? 'Risk-Flagged / Failed TXs' : 'Failed TXs / Active Disputes'}
            </p>
            <p className="mt-1 text-2xl font-bold text-rose-700">
              {role === 'OPERATIONS'
                ? `${metrics.flaggedCount} Flagged / ${metrics.failedCount} Failed`
                : `${metrics.failedCount} Failed / ${data.disputes.length} Disputes`}
            </p>
            <span className="mt-2 inline-block text-[11px] text-slate-500">
              {role === 'OPERATIONS'
                ? 'Operations review queue'
                : 'Raise disputes from Disputes tab'}
            </span>
          </div>
        </section>

        {/* Operations Queue Banner when Operations View is active */}
        {role === 'OPERATIONS' && (
          <section className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-indigo-950">
              <AlertTriangle className="h-4 w-4 text-indigo-700" />
              Operations Monitoring & Reconciliation Snapshot (Simulated)
            </div>
            <p className="mt-1 text-xs text-indigo-900">
              High-value transfers (&gt;= ₹50,000) are flagged for simulated review, and failed
              transfers are tracked for reconciliation. You can also update dispute statuses in the
              Disputes tab.
            </p>
          </section>
        )}

        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <section>
              <h2 className="mb-3 text-base font-semibold text-slate-900">
                Simulated Wallets & Accounts
              </h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {data.wallets.map((w) => (
                  <div
                    key={w.id}
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-semibold text-slate-900">{w.name}</h3>
                        <p className="text-xs text-slate-500">Wallet ID: {w.id}</p>
                      </div>
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                        Simulated Balance
                      </span>
                    </div>
                    <p className="mt-4 text-3xl font-bold text-slate-900">
                      ₹{w.balance.toLocaleString('en-IN')}{' '}
                      <span className="text-sm font-normal text-slate-500">{w.currency}</span>
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">Recent Transactions</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('transfers')}
                  className="text-xs font-medium text-indigo-600 hover:underline"
                >
                  New Transfer & Full History →
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2 pr-3">TX ID</th>
                      <th className="py-2 pr-3">Beneficiary</th>
                      <th className="py-2 pr-3">Amount (Simulated)</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.transactions.slice(0, 5).map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-2.5 pr-3 font-mono text-xs">{tx.id}</td>
                        <td className="py-2.5 pr-3">
                          {tx.beneficiaryName}
                          {tx.riskFlag && (
                            <span className="ml-2 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                              RISK FLAG
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 font-medium">
                          ₹{tx.amount.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 pr-3">
                          <StatusBadge status={tx.status} />
                        </td>
                        <td className="py-2.5 text-xs text-slate-500">{tx.createdAt}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* TRANSFERS & HISTORY TAB */}
        {activeTab === 'transfers' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-1">
              <h2 className="text-base font-semibold text-slate-900">Simulated Transfer</h2>
              <p className="mt-1 text-xs text-slate-500">
                Transfers &gt;= ₹50,000 enter PENDING review; amount 99999 or failure toggle
                simulates a failed transfer.
              </p>

              <form onSubmit={handleTransferSubmit} className="mt-4 space-y-3" noValidate>
                <div>
                  <label className="block text-xs font-medium text-slate-700">From Wallet</label>
                  <select
                    aria-label="From Wallet"
                    value={fromWalletId}
                    onChange={(e) => setFromWalletId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {data.wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} (₹{w.balance.toLocaleString('en-IN')})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">Beneficiary</label>
                  <select
                    aria-label="Beneficiary"
                    value={beneficiaryId}
                    onChange={(e) => setBeneficiaryId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {data.beneficiaries.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.fullName} ({b.accountHandle})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Amount (INR Simulated)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    aria-label="Amount"
                    placeholder="e.g. 2500"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">Note (Optional)</label>
                  <input
                    type="text"
                    aria-label="Note"
                    placeholder="Simulated payment note"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={simulateFailure}
                    onChange={(e) => setSimulateFailure(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Simulate transfer failure path
                </label>

                {transferError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800"
                  >
                    {transferError}
                  </div>
                )}

                {transferSuccess && (
                  <div
                    role="status"
                    className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{transferSuccess}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={transferMutation.isPending}
                  className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {transferMutation.isPending ? 'Processing...' : 'Submit Simulated Transfer'}
                </button>
              </form>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  Transaction History & Ledger
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    aria-label="Search transactions"
                    placeholder="Search ID or beneficiary..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <select
                    aria-label="Filter by status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="COMPLETED">COMPLETED</option>
                    <option value="PENDING">PENDING</option>
                    <option value="FAILED">FAILED</option>
                    <option value="REVERSED">REVERSED</option>
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2 pr-3">ID</th>
                      <th className="py-2 pr-3">Beneficiary</th>
                      <th className="py-2 pr-3">Amount</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTransactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-2.5 pr-3 font-mono text-xs">{tx.id}</td>
                        <td className="py-2.5 pr-3">{tx.beneficiaryName}</td>
                        <td className="py-2.5 pr-3 font-medium">
                          ₹{tx.amount.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 pr-3">
                          <StatusBadge status={tx.status} />
                        </td>
                        <td className="py-2.5 text-xs text-slate-600">{tx.note || '-'}</td>
                      </tr>
                    ))}
                    {filteredTransactions.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-xs text-slate-500">
                          No matching simulated transactions found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* BENEFICIARIES TAB */}
        {activeTab === 'beneficiaries' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-1">
              <h2 className="text-base font-semibold text-slate-900">Add Simulated Beneficiary</h2>
              <form onSubmit={handleBeneficiarySubmit} className="mt-4 space-y-3" noValidate>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Full Name</label>
                  <input
                    type="text"
                    aria-label="Beneficiary Full Name"
                    placeholder="e.g. Rohan Mehta"
                    value={benName}
                    onChange={(e) => setBenName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Account / Handle
                  </label>
                  <input
                    type="text"
                    aria-label="Account Handle"
                    placeholder="e.g. rohan.mehta@simbank"
                    value={benHandle}
                    onChange={(e) => setBenHandle(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Simulated Bank Name
                  </label>
                  <input
                    type="text"
                    aria-label="Simulated Bank Name"
                    placeholder="e.g. Simulated SBI"
                    value={benBank}
                    onChange={(e) => setBenBank(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                {benError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800"
                  >
                    {benError}
                  </div>
                )}
                {benSuccess && (
                  <div
                    role="status"
                    className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800"
                  >
                    {benSuccess}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={beneficiaryMutation.isPending}
                  className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  Save Beneficiary
                </button>
              </form>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
              <h2 className="mb-3 text-base font-semibold text-slate-900">Saved Beneficiaries</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {data.beneficiaries.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5"
                  >
                    <div className="flex items-center gap-2 font-semibold text-slate-900">
                      <Building2 className="h-4 w-4 text-slate-500" />
                      <span>{b.fullName}</span>
                    </div>
                    <p className="mt-1 font-mono text-xs text-slate-600">{b.accountHandle}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{b.bankName}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* DISPUTES TAB */}
        {activeTab === 'disputes' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-1">
              <h2 className="text-base font-semibold text-slate-900">Raise a Dispute</h2>
              <form onSubmit={handleDisputeSubmit} className="mt-4 space-y-3" noValidate>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Transaction</label>
                  <select
                    aria-label="Dispute Transaction"
                    value={disputeTxId}
                    onChange={(e) => setDisputeTxId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {data.transactions.map((tx) => (
                      <option key={tx.id} value={tx.id}>
                        {tx.id} — ₹{tx.amount.toLocaleString('en-IN')} ({tx.status})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Reason</label>
                  <textarea
                    rows={3}
                    aria-label="Dispute Reason"
                    placeholder="Describe why this simulated transaction is disputed..."
                    value={disputeReason}
                    onChange={(e) => setDisputeReason(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                {disputeError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800"
                  >
                    {disputeError}
                  </div>
                )}
                {disputeSuccess && (
                  <div
                    role="status"
                    className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800"
                  >
                    {disputeSuccess}
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  Submit Dispute
                </button>
              </form>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
              <h2 className="mb-3 text-base font-semibold text-slate-900">Dispute Cases</h2>
              <div className="space-y-3">
                {data.disputes.map((dp) => (
                  <div
                    key={dp.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3.5"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold">{dp.id}</span>
                        <span className="text-xs text-slate-500">TX: {dp.transactionId}</span>
                        <StatusBadge status={dp.status} />
                      </div>
                      <p className="mt-1 text-sm text-slate-800">{dp.reason}</p>
                      <p className="text-[11px] text-slate-500">Opened: {dp.createdAt}</p>
                    </div>

                    {role === 'OPERATIONS' && (
                      <select
                        aria-label={`Update status for ${dp.id}`}
                        value={dp.status}
                        onChange={(e) =>
                          disputeStatusMutation.mutate({
                            id: dp.id,
                            status: e.target.value as Dispute['status'],
                          })
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="OPEN">OPEN</option>
                        <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                        <option value="RESOLVED">RESOLVED</option>
                      </select>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* FINANCIAL REPORTS / STATEMENTS TAB */}
        {activeTab === 'reports' && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900">
              Simulated Statement & Financial Report Summary
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Generated from local simulated state for demonstration purposes only.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs text-slate-500">Total Simulated Transactions</p>
                <p className="mt-1 text-xl font-bold text-slate-900">
                  {data.transactions.length}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs text-slate-500">Registered Beneficiaries</p>
                <p className="mt-1 text-xl font-bold text-slate-900">
                  {data.beneficiaries.length}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs text-slate-500">Reconciliation Status (Simulated)</p>
                <p className="mt-1 text-sm font-semibold text-emerald-700">
                  {metrics.failedCount} Failed / {metrics.flaggedCount} Flagged Identified
                </p>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}