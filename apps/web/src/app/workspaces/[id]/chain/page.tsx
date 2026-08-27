'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

const OPTIONS = ['creator', 'manager', 'client'] as const;

export default function ApprovalChainSettingsPage() {
  const params = useParams<{ id: string }>();
  const [steps, setSteps] = useState<string[]>([
    'creator',
    'manager',
    'client',
  ]);
  const [info, setInfo] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api<{ approvalChainJson?: string[] }>(`/crm/${params.id}`)
      .then((crm) => {
        if (Array.isArray(crm.approvalChainJson) && crm.approvalChainJson.length) {
          setSteps(crm.approvalChainJson.map(String));
        }
      })
      .catch(() => undefined);
  }, [params.id]);

  function toggle(role: string) {
    setSteps((prev) => {
      if (prev.includes(role)) {
        if (prev.length === 1) return prev;
        return prev.filter((r) => r !== role);
      }
      const order = OPTIONS.filter(
        (r) => prev.includes(r) || r === role,
      ) as string[];
      return order;
    });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    try {
      await api(`/crm/${params.id}/approval-chain`, {
        method: 'PATCH',
        body: JSON.stringify({ steps }),
      });
      setInfo(`Chain saved: ${steps.join(' → ')}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  return (
    <DashboardShell>
      <div className="animate-rise max-w-xl space-y-6">
        <div>
          <Link href={`/workspaces/${params.id}`} className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline">
            ← Client CRM
          </Link>
          <h1 className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
            Approval Chain
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Default workflow: Creator → Manager → Client → Auto-Publish.
          </p>
        </div>

        <form onSubmit={onSubmit} className="space-y-5">
          <div className="space-y-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
            {OPTIONS.map((role) => (
              <label key={role} className="flex items-center gap-3 text-xs font-bold capitalize text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={steps.includes(role)}
                  onChange={() => toggle(role)}
                  className="rounded accent-teal-600"
                />
                {role}
              </label>
            ))}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
              Active Sequence: <span className="font-bold text-teal-600 dark:text-teal-400">{steps.join(' → ')}</span>
            </div>
          </div>

          {error && <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
          {info && <p className="text-xs font-bold text-teal-600 dark:text-teal-400">{info}</p>}

          <button
            type="submit"
            className="rounded-xl bg-teal-600 hover:bg-teal-700 px-6 py-3 text-xs font-bold text-white shadow-xs transition-colors"
          >
            Save Chain Sequence
          </button>
        </form>
      </div>
    </DashboardShell>
  );
}
