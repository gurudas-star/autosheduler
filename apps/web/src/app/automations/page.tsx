'use client';

import { FormEvent, useEffect, useState } from 'react';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

type Automation = {
  id: string;
  name: string;
  trigger: string;
  enabled: boolean;
  actionsJson: Array<{ type: string }>;
  _count: { runs: number };
};

export default function AutomationsPage() {
  const [items, setItems] = useState<Automation[]>([]);
  const [name, setName] = useState('On approve → notify + report');
  const [trigger, setTrigger] = useState('approval.approved');
  const [error, setError] = useState('');

  async function load() {
    setItems(await api<Automation[]>('/automations'));
  }

  useEffect(() => {
    load().catch(() => undefined);
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await api('/automations', {
        method: 'POST',
        body: JSON.stringify({
          name,
          trigger,
          actions: [
            { type: 'notify', config: {} },
            { type: 'slack', config: { channel: '#agency' } },
            { type: 'whatsapp', config: {} },
            { type: 'generate_report', config: {} },
            { type: 'auto_publish', config: {} },
          ],
        }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function toggle(id: string, enabled: boolean) {
    await api(`/automations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    });
    await load();
  }

  return (
    <DashboardShell>
      <div className="animate-rise max-w-3xl space-y-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">Automations</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            When client approves → publish → Slack / WhatsApp → report.
          </p>
        </div>

        <form
          onSubmit={onCreate}
          className="space-y-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm"
        >
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">Create Automation Workflow</h2>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Workflow name..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
            required
          />
          <select
            value={trigger}
            onChange={(e) => setTrigger(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none focus:border-teal-500"
          >
            <option value="approval.approved" className="dark:bg-slate-900">When approved (final)</option>
            <option value="approval.rejected" className="dark:bg-slate-900">When rejected</option>
            <option value="post.published" className="dark:bg-slate-900">When published</option>
            <option value="post.failed" className="dark:bg-slate-900">When publish failed</option>
          </select>
          {error && <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
          <button
            type="submit"
            className="rounded-xl bg-teal-600 hover:bg-teal-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors"
          >
            Create workflow
          </button>
        </form>

        <div className="space-y-2.5">
          {items.map((a) => (
            <div
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-4 shadow-xs"
            >
              <div>
                <div className="font-bold text-xs text-slate-900 dark:text-white">{a.name}</div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                  <span className="font-semibold text-teal-600 dark:text-teal-400">{a.trigger}</span> · {(a.actionsJson as Array<{ type: string }>)
                    ?.map((x) => x.type)
                    .join(' → ')}{' '}
                  · {a._count.runs} runs
                </div>
              </div>
              <button
                type="button"
                onClick={() => toggle(a.id, !a.enabled)}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
              >
                {a.enabled ? 'Disable' : 'Enable'}
              </button>
            </div>
          ))}
        </div>
      </div>
    </DashboardShell>
  );
}
