'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

type WorkflowSummary = {
  id: string;
  name: string;
  key: string;
  version: number;
  isActive: boolean;
  _count: { nodes: number; transitions: number; clients: number };
};

type Workspace = {
  id: string;
  clientName: string;
  workflowDefinitionId?: string | null;
};

export default function WorkflowsPage() {
  const [items, setItems] = useState<WorkflowSummary[]>([]);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [bindClientId, setBindClientId] = useState('');
  const [bindWorkflowId, setBindWorkflowId] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [role, setRole] = useState('');

  async function load() {
    const [defs, ws, me] = await Promise.all([
      api<WorkflowSummary[]>('/workflows'),
      api<Workspace[]>('/workspaces'),
      api<{ user: { role: string } }>('/auth/me'),
    ]);
    setItems(defs);
    setWorkspaces(ws);
    setRole(me.user.role);
    if (!bindWorkflowId && defs[0]) setBindWorkflowId(defs[0].id);
    if (!bindClientId && ws[0]) setBindClientId(ws[0].id);
  }

  useEffect(() => {
    load().catch((err) =>
      setError(err instanceof Error ? err.message : 'Failed to load'),
    );
  }, []);

  const canEdit = role === 'owner' || role === 'admin';
  const canBind =
    canEdit || role === 'account_manager';

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    try {
      const created = await api<{ id: string }>('/workflows', {
        method: 'POST',
        body: JSON.stringify({ name, key }),
      });
      setName('');
      setKey('');
      setInfo('Workflow created');
      await load();
      window.location.href = `/workflows/${created.id}`;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed');
    }
  }

  async function ensureTemplates() {
    setError('');
    setInfo('');
    try {
      await api('/workflows/ensure-templates', { method: 'POST' });
      setInfo('Templates A & C ensured');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function clone(id: string) {
    setError('');
    setInfo('');
    try {
      const copy = await api<{ id: string }>(`/workflows/${id}/clone`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setInfo('Cloned — opening builder');
      window.location.href = `/workflows/${copy.id}`;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Clone failed');
    }
  }

  async function onBind(e: FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    try {
      const res = await api<{ clientName: string }>(
        `/workflows/clients/${bindClientId}/bind`,
        {
          method: 'PATCH',
          body: JSON.stringify({ workflowDefinitionId: bindWorkflowId }),
        },
      );
      setInfo(`Bound ${res.clientName} to selected workflow`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bind failed');
    }
  }

  return (
    <DashboardShell>
      <div className="animate-rise mx-auto max-w-5xl space-y-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">Workflows</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Design approval paths, then assign a definition to each client.
          </p>
        </div>

        {error ? <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p> : null}
        {info ? <p className="text-sm font-semibold text-teal-600 dark:text-teal-400">{info}</p> : null}

        <div className="grid gap-6 lg:grid-cols-2">
          {canEdit ? (
            <form
              onSubmit={onCreate}
              className="space-y-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm"
            >
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">New Workflow</h2>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Display name"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
                required
              />
              <input
                value={key}
                onChange={(e) =>
                  setKey(e.target.value.toLowerCase().replace(/\s+/g, '-'))
                }
                placeholder="kebab-key"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-mono text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
                required
              />
              <button
                type="submit"
                className="rounded-xl bg-teal-600 hover:bg-teal-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors"
              >
                Create
              </button>
            </form>
          ) : null}

          {canBind ? (
            <form
              onSubmit={onBind}
              className="space-y-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm"
            >
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Bind Client
              </h2>
              <div className="relative">
                <select
                  value={bindClientId}
                  onChange={(e) => setBindClientId(e.target.value)}
                  className="w-full appearance-none rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 pl-4 pr-10 py-2.5 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-teal-500 cursor-pointer"
                >
                  {workspaces.map((w) => (
                    <option key={w.id} value={w.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                      {w.clientName}
                    </option>
                  ))}
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-400">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </div>

              <div className="relative">
                <select
                  value={bindWorkflowId}
                  onChange={(e) => setBindWorkflowId(e.target.value)}
                  className="w-full appearance-none rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 pl-4 pr-10 py-2.5 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-teal-500 cursor-pointer"
                >
                  {items.map((w) => (
                    <option key={w.id} value={w.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                      {w.name} (v{w.version})
                    </option>
                  ))}
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-400">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </div>
              <button
                type="submit"
                className="rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors"
              >
                Assign Workflow
              </button>
            </form>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-3 pt-4">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Definitions</h2>
          {canEdit ? (
            <button
              type="button"
              onClick={ensureTemplates}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Ensure Templates A & C
            </button>
          ) : null}
        </div>

        <ul className="space-y-3">
          {items.map((w) => (
            <li
              key={w.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-4 shadow-sm"
            >
              <div>
                <Link
                  href={`/workflows/${w.id}`}
                  className="font-display text-base font-bold text-teal-600 dark:text-teal-400 hover:underline"
                >
                  {w.name}
                </Link>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono text-slate-700 dark:text-slate-300 font-semibold">{w.key}</span> · v{w.version} ·{' '}
                  {w._count.nodes} nodes · {w._count.transitions} edges ·{' '}
                  {w._count.clients} clients
                  {!w.isActive ? ' · inactive' : ''}
                </p>
              </div>
              <div className="flex gap-2">
                <Link
                  href={`/workflows/${w.id}`}
                  className="rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/60 dark:border-teal-800/60 px-4 py-2 text-xs font-bold text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors"
                >
                  Open Builder
                </Link>
                {canEdit ? (
                  <button
                    type="button"
                    onClick={() => clone(w.id)}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    Clone
                  </button>
                ) : null}
              </div>
            </li>
          ))}
          {!items.length ? (
            <li className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 px-5 py-8 text-center text-sm text-slate-400 dark:text-slate-500">
              No workflows yet. Ensure templates or create one.
            </li>
          ) : null}
        </ul>
      </div>
    </DashboardShell>
  );
}
