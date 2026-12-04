import React from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Providers } from '@/app/providers';
import { FinanceDashboard } from '@/features/finance/FinanceDashboard';
import { resetSimulatedState } from '@/services/simulatedFinanceApi';

function renderDashboard() {
  return render(
    <Providers>
      <FinanceDashboard />
    </Providers>
  );
}

describe('Assessment 01 — Financial Customer & Operations Frontend', () => {
  beforeEach(() => {
    resetSimulatedState();
  });

  it('renders simulated environment banner, balances, and switches to Operations View', async () => {
    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText(/Simulated Environment:/i)).toBeInTheDocument();
    });

    expect(screen.getAllByText(/Simulated Balance/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Operations View/i }));
    expect(
      screen.getByText(/Operations Monitoring & Reconciliation Snapshot/i)
    ).toBeInTheDocument();
  });

  it('shows safe validation error for zero or negative transfer amount', async () => {
    renderDashboard();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Transfers & History/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Transfers & History/i }));

    const amountInput = screen.getByLabelText(/Amount/i);
    fireEvent.change(amountInput, { target: { value: '-500' } });

    fireEvent.click(screen.getByRole('button', { name: /Submit Simulated Transfer/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/0 se zyada/i);
    });
  });

  it('completes a valid simulated transfer and updates transaction history', async () => {
    renderDashboard();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Transfers & History/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Transfers & History/i }));

    fireEvent.change(screen.getByLabelText(/Amount/i), { target: { value: '2500' } });
    fireEvent.change(screen.getByLabelText(/Note/i), {
      target: { value: 'Automated test transfer' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Submit Simulated Transfer/i }));

    await waitFor(() => {
      const statuses = screen.getAllByRole('status');
      const hasTransferNotice = statuses.some((el) =>
        /Simulated transfer/i.test(el.textContent || '')
      );
      expect(hasTransferNotice).toBe(true);
    });

    expect(await screen.findByText(/Automated test transfer/i)).toBeInTheDocument();
  });

  it('handles simulated transfer failure safely without exposing stack traces', async () => {
    renderDashboard();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Transfers & History/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Transfers & History/i }));

    fireEvent.change(screen.getByLabelText(/Amount/i), { target: { value: '99999' } });
    fireEvent.click(screen.getByRole('button', { name: /Submit Simulated Transfer/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Simulated transfer failed/i);
    });

    expect(screen.queryByText(/at Object\./i)).not.toBeInTheDocument();
  });
});