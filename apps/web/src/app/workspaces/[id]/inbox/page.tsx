'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

type Thread = {
  id: string;
  platform: string;
  kind: string;
  subject: string;
  status: string;
  lastMessageAt: string;
  messages: Array<{ id?: string; body: string; author: string; direction: string }>;
  _count: { messages: number };
};

type Detail = Thread & {
  messages: Array<{
    id: string;
    body: string;
    author: string;
    direction: string;
    sentAt: string;
  }>;
};

export default function InboxPage() {
  const params = useParams<{ id: string }>();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [active, setActive] = useState<Detail | null>(null);
  const [reply, setReply] = useState('');
  const [error, setError] = useState('');

  async function load() {
    setThreads(await api<Thread[]>(`/inbox/workspace/${params.id}`));
  }

  useEffect(() => {
    load().catch(() => undefined);
  }, [params.id]);

  async function seed() {
    await api(`/inbox/workspace/${params.id}/seed`, { method: 'POST' });
    await load();
  }

  async function openThread(id: string) {
    setActive(await api<Detail>(`/inbox/threads/${id}`));
  }

  async function sendReply(e: FormEvent) {
    e.preventDefault();
    if (!active) return;
    setError('');
    try {
      await api(`/inbox/threads/${active.id}/reply`, {
        method: 'POST',
        body: JSON.stringify({ body: reply }),
      });
      setReply('');
      await openThread(active.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  return (
    <DashboardShell>
      <div className="animate-rise space-y-6">
        <div>
          <Link href={`/workspaces/${params.id}`} className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline">
            ← Client CRM
          </Link>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-5">
            <div>
              <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
                Social Inbox
              </h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Comments & DMs across Instagram, Facebook, YouTube — reply here.
              </p>
            </div>
            <button
              type="button"
              onClick={() => seed().catch(() => undefined)}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Load Demo Threads
            </button>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
          <div className="space-y-2">
            {threads.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => openThread(t.id).catch(() => undefined)}
                className={`block w-full rounded-2xl border p-4 text-left text-xs transition-all ${
                  active?.id === t.id
                    ? 'border-teal-500 bg-teal-600 text-white shadow-sm'
                    : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="font-bold capitalize text-xs">
                  {t.platform} · {t.kind}
                </div>
                <div className={`mt-1.5 line-clamp-1 font-medium ${active?.id === t.id ? 'text-teal-100' : 'text-slate-500 dark:text-slate-400'}`}>
                  {t.subject}
                </div>
              </button>
            ))}
            {!threads.length && (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-6 text-center text-xs font-medium text-slate-400 dark:text-slate-500">
                Inbox empty. Click 'Load Demo Threads' to test.
              </div>
            )}
          </div>

          <div className="min-h-[360px] rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-xs shadow-sm flex flex-col justify-between">
            {!active && (
              <p className="text-slate-400 dark:text-slate-500 font-medium">Select a thread on the left to start replying.</p>
            )}
            {active && (
              <>
                <div className="space-y-4">
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-3">{active.subject}</h2>
                  <div className="max-h-[380px] space-y-3 overflow-y-auto no-scrollbar pr-1">
                    {active.messages.map((m, idx) => (
                      <div
                        key={m.id ?? idx}
                        className={`rounded-2xl p-4 text-xs font-medium ${
                          m.direction === 'outbound'
                            ? 'ml-12 bg-teal-50 dark:bg-teal-950/60 border border-teal-200/60 dark:border-teal-800 text-slate-900 dark:text-slate-100'
                            : 'mr-12 bg-slate-100 dark:bg-slate-800/80 border border-slate-200/60 dark:border-slate-800 text-slate-900 dark:text-slate-200'
                        }`}
                      >
                        <div className="text-[10px] font-bold text-teal-600 dark:text-teal-400 uppercase tracking-wider">{m.author}</div>
                        <div className="mt-1 whitespace-pre-wrap">{m.body}</div>
                      </div>
                    ))}
                  </div>
                </div>
                <form onSubmit={sendReply} className="mt-4 flex gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <input
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder="Type your reply..."
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
                    required
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-teal-600 hover:bg-teal-700 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-colors"
                  >
                    Send Reply
                  </button>
                </form>
                {error && <p className="mt-2 text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
              </>
            )}
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
