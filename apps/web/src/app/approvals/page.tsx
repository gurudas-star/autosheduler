'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

type Row = {
  id: string;
  stepRole: string;
  stepIndex: number;
  createdAt: string;
  post: {
    id: string;
    workspace: { id: string; clientName: string };
    targets: Array<{ platform: string }>;
  };
};

export default function InternalApprovalsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  async function load() {
    setRows(await api<Row[]>('/approvals/internal/pending'));
  }

  useEffect(() => {
    load().catch((e) => setError(e instanceof Error ? e.message : 'Failed'));
  }, []);

  async function decide(id: string, decision: 'approved' | 'rejected') {
    setError('');
    setInfo('');
    try {
      const res = await api<{ nextStep?: { role: string } | null }>(
        `/approvals/internal/${id}/decide`,
        {
          method: 'POST',
          body: JSON.stringify({ decision }),
        },
      );
      setInfo(
        res.nextStep
          ? `Advanced to ${res.nextStep.role} step`
          : decision === 'approved'
            ? 'Final approval — scheduled'
            : 'Rejected → draft',
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  return (
    <DashboardShell>
      <div className="animate-rise max-w-3xl space-y-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
            Approval Chain
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Designer → Manager → Client. Approve your step to advance the chain.
          </p>
        </div>
        {error && <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>}
        {info && <p className="text-sm font-semibold text-teal-600 dark:text-teal-400">{info}</p>}
        <div className="space-y-3">
          {rows.map((r) => (
            <div
              key={r.id}
              className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white text-sm">
                    {r.post.workspace.clientName}
                  </div>
                  <div className="mt-1 text-xs capitalize font-medium text-slate-500 dark:text-slate-400">
                    Step {r.stepIndex + 1}: <span className="font-bold text-teal-600 dark:text-teal-400">{r.stepRole}</span> ·{' '}
                    {r.post.targets.map((t) => t.platform).join(', ')}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => decide(r.id, 'approved')}
                    className="rounded-xl bg-teal-600 hover:bg-teal-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => decide(r.id, 'rejected')}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    Request changes
                  </button>
                  <Link
                    href={`/workspaces/${r.post.workspace.id}`}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                  >
                    CRM
                  </Link>
                </div>
              </div>
            </div>
          ))}
          {!rows.length && (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 px-4 py-8 text-center text-sm text-slate-400 dark:text-slate-500">
              No internal approval steps waiting for you.
            </div>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
