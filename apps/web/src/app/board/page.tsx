'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';
import {
  BoardTask,
  PIPELINE_COLUMNS,
  formatPriority,
  groupTasksByPipeline,
  isOverdue,
} from '@/lib/workflow-board';

type Workspace = { id: string; clientName: string };

export default function BoardPage() {
  const [tasks, setTasks] = useState<BoardTask[]>([]);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState('');
  const [assignedToMe, setAssignedToMe] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (workspaceId) params.set('workspaceId', workspaceId);
      if (assignedToMe) params.set('assignedToMe', 'true');
      const rows = await api<BoardTask[]>(
        `/workflow-tasks?${params.toString()}`,
      );
      setTasks(rows);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [workspaceId, assignedToMe]);

  useEffect(() => {
    api<Workspace[]>('/workspaces')
      .then((w) => {
        setWorkspaces(w);
        const stored =
          typeof window !== 'undefined'
            ? localStorage.getItem('af_workspace')
            : null;
        const pick = w.find((x) => x.id === stored)?.id ?? '';
        setWorkspaceId(pick);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const columns = groupTasksByPipeline(tasks);
  const openCount = Object.values(columns).reduce((n, col) => n + col.length, 0);

  return (
    <DashboardShell>
      <div className="animate-rise space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">Kanban Board</h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Open workflow tasks by pipeline stage. Click a card to review and transition.
            </p>
          </div>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {loading ? 'Loading…' : `${openCount} open tasks`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={workspaceId}
            onChange={(e) => {
              const id = e.target.value;
              setWorkspaceId(id);
              if (id) localStorage.setItem('af_workspace', id);
              else localStorage.removeItem('af_workspace');
            }}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none ring-teal-500/30 focus:ring-2 focus:border-teal-500"
          >
            <option value="" className="dark:bg-slate-900">All clients</option>
            {workspaces.map((w) => (
              <option key={w.id} value={w.id} className="dark:bg-slate-900">
                {w.clientName}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={assignedToMe}
              onChange={(e) => setAssignedToMe(e.target.checked)}
              className="rounded accent-teal-600"
            />
            Assigned to me
          </label>
          <button
            type="button"
            onClick={() => void load()}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            Refresh
          </button>
        </div>

        {error ? (
          <p className="rounded-2xl border border-rose-500/30 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm font-medium text-rose-700 dark:text-rose-300">
            {error}
          </p>
        ) : null}

        <div className="-mx-4 overflow-x-auto px-4 pb-4 no-scrollbar sm:-mx-6 sm:px-6 md:-mx-8 md:px-8">
          <div className="flex min-w-max gap-4">
            {PIPELINE_COLUMNS.map((col) => {
              const cards = columns[col.key] ?? [];
              return (
                <section
                  key={col.key}
                  className="flex w-72 shrink-0 flex-col rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-1.5"
                >
                  <header className="flex items-center justify-between px-3 py-2.5">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">{col.label}</h2>
                    <span className="rounded-full bg-slate-200/80 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                      {cards.length}
                    </span>
                  </header>
                  <div className="flex flex-1 flex-col gap-2 p-1.5 overflow-y-auto max-h-[70vh] no-scrollbar">
                    {cards.map((task) => (
                      <TaskCard key={task.id} task={task} />
                    ))}
                    {!cards.length && !loading ? (
                      <p className="px-2 py-8 text-center text-xs text-slate-400 dark:text-slate-500">
                        No items
                      </p>
                    ) : null}
                  </div>
                </section>
              );
            })}
            {(columns.OTHER?.length ?? 0) > 0 ? (
              <section className="flex w-72 shrink-0 flex-col rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-1.5">
                <header className="flex items-center justify-between px-3 py-2.5">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">Other</h2>
                  <span className="rounded-full bg-slate-200/80 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                    {columns.OTHER.length}
                  </span>
                </header>
                <div className="flex flex-1 flex-col gap-2 p-1.5">
                  {columns.OTHER.map((task) => (
                    <TaskCard key={task.id} task={task} />
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        </div>

        {!loading && openCount === 0 && !error ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 px-6 py-10 text-center text-sm text-slate-400 dark:text-slate-500">
            No open workflow tasks.{' '}
            <Link href="/content" className="font-bold text-teal-600 dark:text-teal-400 hover:underline">
              Open content pipeline
            </Link>
          </div>
        ) : null}
      </div>
    </DashboardShell>
  );
}

function TaskCard({ task }: { task: BoardTask }) {
  const content = task.instance.contentItem;
  const overdue = isOverdue(task.dueAt);
  const priority = content.priority || task.priority;

  return (
    <Link
      href={`/content/${content.id}`}
      className={clsx(
        'block rounded-xl border bg-white dark:bg-slate-900 p-3.5 shadow-xs transition-all hover:border-teal-500/50 dark:hover:border-teal-500/50',
        overdue
          ? 'border-rose-300 dark:border-rose-900/80 bg-rose-50/20 dark:bg-rose-950/20'
          : 'border-slate-200/80 dark:border-slate-800/80',
      )}
    >
      <div className="font-semibold text-xs leading-snug text-slate-900 dark:text-slate-100">{content.title}</div>
      <div className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
        {content.workspace.clientName}
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        {priority === 'high' || priority === 'urgent' ? (
          <span className="rounded-md bg-rose-100 dark:bg-rose-950/80 px-2 py-0.5 text-[9px] font-bold uppercase text-rose-700 dark:text-rose-300">
            {formatPriority(priority)}
          </span>
        ) : null}
        {task.status === 'REWORK' ? (
          <span className="rounded-md bg-amber-100 dark:bg-amber-950/80 px-2 py-0.5 text-[9px] font-bold uppercase text-amber-800 dark:text-amber-300">
            Rework
          </span>
        ) : null}
        {overdue ? (
          <span className="rounded-md bg-rose-500 px-2 py-0.5 text-[9px] font-bold uppercase text-white">
            Overdue
          </span>
        ) : null}
      </div>
      <div className="mt-2.5 text-[10px] font-medium text-slate-400 dark:text-slate-500 border-t border-slate-100 dark:border-slate-800/60 pt-2 flex items-center justify-between">
        <span>👤 {task.assignedUser?.name ?? 'Unassigned'}</span>
        {task.dueAt && <span>📅 {new Date(task.dueAt).toLocaleDateString()}</span>}
      </div>
    </Link>
  );
}
