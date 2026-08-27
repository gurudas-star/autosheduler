'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

type Task = {
  id: string;
  title: string;
  body: string;
  status: string;
  dueAt: string | null;
  assigneeUserId: string | null;
};

export default function TasksPage() {
  const params = useParams<{ id: string }>();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [error, setError] = useState('');

  async function load() {
    setTasks(await api<Task[]>(`/tasks/workspace/${params.id}`));
  }

  useEffect(() => {
    load().catch(() => undefined);
  }, [params.id]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await api('/tasks', {
        method: 'POST',
        body: JSON.stringify({
          workspaceId: params.id,
          title,
          body: body || undefined,
          dueAt: dueAt ? new Date(dueAt).toISOString() : undefined,
        }),
      });
      setTitle('');
      setBody('');
      setDueAt('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function setStatus(id: string, status: string) {
    await api(`/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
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
            Team Tasks
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            ClickUp-lite: assign work, due dates, and task status for this client.
          </p>
        </div>

        <form
          onSubmit={onCreate}
          className="space-y-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm"
        >
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Redesign thumbnail reel for Instagram"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-semibold text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
            required
          />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Task details & notes..."
            rows={2}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
          />
          <input
            type="datetime-local"
            value={dueAt}
            onChange={(e) => setDueAt(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-teal-500"
          />
          {error && <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
          <button
            type="submit"
            className="rounded-xl bg-teal-600 hover:bg-teal-700 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-colors"
          >
            Add Task
          </button>
        </form>

        <div className="space-y-3">
          {tasks.map((t) => (
            <div
              key={t.id}
              className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-2"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white text-xs">{t.title}</div>
                  {t.body && (
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{t.body}</p>
                  )}
                  <p className="mt-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                    {t.dueAt
                      ? `Due ${new Date(t.dueAt).toLocaleString()}`
                      : 'No due date'}
                  </p>
                </div>
                <select
                  value={t.status}
                  onChange={(e) =>
                    setStatus(t.id, e.target.value).catch(() => undefined)
                  }
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-bold capitalize text-slate-700 dark:text-slate-200 outline-none focus:border-teal-500 cursor-pointer"
                >
                  <option value="open" className="dark:bg-slate-900">open</option>
                  <option value="in_progress" className="dark:bg-slate-900">in_progress</option>
                  <option value="done" className="dark:bg-slate-900">done</option>
                </select>
              </div>
            </div>
          ))}
          {!tasks.length && (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-6 text-center text-xs font-medium text-slate-400 dark:text-slate-500">
              No tasks created yet.
            </div>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
