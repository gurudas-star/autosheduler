'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

type Invoice = {
  id: string;
  number: string;
  amountCents: number;
  currency: string;
  status: string;
  dueAt: string | null;
  paidAt: string | null;
  notes: string | null;
};

export default function InvoicesPage() {
  const params = useParams<{ id: string }>();
  const [items, setItems] = useState<Invoice[]>([]);
  const [amount, setAmount] = useState('500');
  const [notes, setNotes] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [error, setError] = useState('');

  async function load() {
    setItems(await api<Invoice[]>(`/invoices/workspace/${params.id}`));
  }

  useEffect(() => {
    load().catch(() => undefined);
  }, [params.id]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const dollars = Number(amount);
      if (!Number.isFinite(dollars) || dollars < 0) {
        throw new Error('Enter a valid amount');
      }
      await api('/invoices', {
        method: 'POST',
        body: JSON.stringify({
          workspaceId: params.id,
          amountCents: Math.round(dollars * 100),
          notes: notes || undefined,
          dueAt: dueAt ? new Date(dueAt).toISOString() : undefined,
        }),
      });
      setNotes('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function markPaid(id: string) {
    await api(`/invoices/${id}/paid`, { method: 'POST' });
    await load();
  }

  return (
    <DashboardShell>
      <div className="animate-rise max-w-2xl space-y-6">
        <div>
          <Link href={`/workspaces/${params.id}`} className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline">
            ← Client CRM
          </Link>
          <h1 className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
            Invoices & Billing
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Package billing per client. Mark paid when settled.
          </p>
        </div>

        <form
          onSubmit={onCreate}
          className="space-y-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              Amount (USD)
              <input
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-teal-500"
              />
            </label>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              Due Date
              <input
                type="date"
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-teal-500"
              />
            </label>
          </div>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Line notes / package description..."
            rows={2}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
          />
          {error && <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
          <button
            type="submit"
            className="rounded-xl bg-teal-600 hover:bg-teal-700 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-colors"
          >
            Create Invoice
          </button>
        </form>

        <div className="space-y-3">
          {items.map((inv) => (
            <div
              key={inv.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-xs shadow-sm"
            >
              <div>
                <div className="font-bold text-slate-900 dark:text-white text-xs">
                  {inv.number} · <span className="text-teal-600 dark:text-teal-400">${(inv.amountCents / 100).toFixed(2)} {inv.currency}</span>
                </div>
                <div className="mt-1 text-[11px] font-medium text-slate-400 dark:text-slate-500 capitalize">
                  Status: <span className="font-bold">{inv.status}</span>
                  {inv.dueAt
                    ? ` · Due ${new Date(inv.dueAt).toLocaleDateString()}`
                    : ''}
                </div>
              </div>
              {inv.status !== 'paid' && (
                <button
                  type="button"
                  onClick={() => markPaid(inv.id).catch(() => undefined)}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Mark Paid
                </button>
              )}
            </div>
          ))}
          {!items.length && (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-6 text-center text-xs font-medium text-slate-400 dark:text-slate-500">
              No invoices created yet.
            </div>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
