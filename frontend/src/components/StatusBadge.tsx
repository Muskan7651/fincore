'use client';

import React from 'react';
import { DisputeStatus, TransactionStatus } from '@/types/finance';

const stylesMap: Record<string, string> = {
  COMPLETED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  RESOLVED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  PENDING: 'bg-amber-100 text-amber-800 border-amber-200',
  UNDER_REVIEW: 'bg-amber-100 text-amber-800 border-amber-200',
  OPEN: 'bg-sky-100 text-sky-800 border-sky-200',
  FAILED: 'bg-rose-100 text-rose-800 border-rose-200',
  REVERSED: 'bg-purple-100 text-purple-800 border-purple-200',
};

export function StatusBadge({ status }: { status: TransactionStatus | DisputeStatus }) {
  const cls = stylesMap[status] ?? 'bg-slate-100 text-slate-800 border-slate-200';
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}
    >
      {status}
    </span>
  );
}