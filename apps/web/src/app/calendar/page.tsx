'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

type Workspace = { id: string; clientName: string };
type Account = { id: string; platform: string; displayName: string | null };

type CalPost = {
  id: string;
  status: string;
  scheduledAt: string | null;
  workspace: { id: string; clientName: string };
  targets: Array<{ platform: string; caption: string }>;
};

function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function endOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
}

function daysInGrid(month: Date) {
  const start = startOfMonth(month);
  const end = endOfMonth(month);
  const pad = start.getDay();
  const days: Date[] = [];
  for (let i = 0; i < pad; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() - (pad - i));
    days.push(d);
  }
  for (let d = 1; d <= end.getDate(); d++) {
    days.push(new Date(month.getFullYear(), month.getMonth(), d));
  }
  while (days.length % 7 !== 0) {
    const last = days[days.length - 1];
    const n = new Date(last);
    n.setDate(n.getDate() + 1);
    days.push(n);
  }
  return days;
}

function dayKey(d: Date) {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export default function CalendarPage() {
  const [cursor, setCursor] = useState(() => startOfMonth(new Date()));
  const [posts, setPosts] = useState<CalPost[]>([]);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState('');
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [dragging, setDragging] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  // Pre-plan modal state
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [topicTitle, setTopicTitle] = useState('');
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [scheduledTime, setScheduledTime] = useState('10:00');
  const [initialBrief, setInitialBrief] = useState('');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    const from = startOfMonth(cursor);
    from.setDate(from.getDate() - 7);
    const to = endOfMonth(cursor);
    to.setDate(to.getDate() + 7);
    const rows = await api<CalPost[]>(
      `/posts/calendar?from=${from.toISOString()}&to=${to.toISOString()}`,
    );
    setPosts(rows);
  }, [cursor]);

  useEffect(() => {
    load().catch((e) => setError(e instanceof Error ? e.message : 'Failed'));
  }, [load]);

  useEffect(() => {
    api<Workspace[]>('/workspaces')
      .then((w) => {
        setWorkspaces(w);
        const stored = localStorage.getItem('af_workspace');
        const pick = w.find((x) => x.id === stored)?.id ?? w[0]?.id ?? '';
        setSelectedWorkspaceId(pick);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!selectedWorkspaceId) return;
    api<Account[]>(`/social-accounts/workspace/${selectedWorkspaceId}`)
      .then((list) => {
        setAccounts(list);
        setSelectedPlatforms(list.map((a) => a.id));
      })
      .catch(() => undefined);
  }, [selectedWorkspaceId]);

  const byDay = useMemo(() => {
    const map = new Map<string, CalPost[]>();
    for (const p of posts) {
      if (!p.scheduledAt) continue;
      const d = new Date(p.scheduledAt);
      const key = dayKey(d);
      const list = map.get(key) ?? [];
      list.push(p);
      map.set(key, list);
    }
    return map;
  }, [posts]);

  const grid = daysInGrid(cursor);
  const monthLabel = cursor.toLocaleString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  function openPlanModalForDay(day: Date) {
    setSelectedDate(day);
    setPlanModalOpen(true);
    setError('');
    setInfo('');
  }

  async function onPrePlanSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedWorkspaceId) return setError('Select a client workspace');
    if (!topicTitle.trim()) return setError('Enter a topic / post title');
    if (!selectedDate) return setError('Select a date');

    setCreating(true);
    setError('');

    try {
      const [hours, minutes] = scheduledTime.split(':').map(Number);
      const planDate = new Date(selectedDate);
      planDate.setHours(hours || 10, minutes || 0, 0, 0);

      // Create pre-planned content draft slot in workflow pipeline
      await api('/content', {
        method: 'POST',
        body: JSON.stringify({
          workspaceId: selectedWorkspaceId,
          title: topicTitle.trim(),
          brief: initialBrief.trim() || `Pre-planned topic for ${planDate.toLocaleDateString()} at ${scheduledTime}`,
        }),
      });

      // If accounts selected, also seed scheduled post entry for calendar display
      if (selectedPlatforms.length) {
        await api('/posts/bulk', {
          method: 'POST',
          body: JSON.stringify({
            workspaceId: selectedWorkspaceId,
            socialAccountIds: selectedPlatforms,
            mediaAssetIds: [],
            captions: [`[${topicTitle.trim()}] ${initialBrief.trim() || 'Draft content in progress'}`],
            startAt: planDate.toISOString(),
            intervalMinutes: 0,
            submitForApproval: false,
          }),
        }).catch(() => undefined);
      }

      setInfo(`Pre-planned topic "${topicTitle}" created for ${planDate.toLocaleDateString()} at ${scheduledTime}`);
      setPlanModalOpen(false);
      setTopicTitle('');
      setInitialBrief('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create pre-planned post slot');
    } finally {
      setCreating(false);
    }
  }

  async function dropOnDay(day: Date) {
    if (!dragging) return;
    setError('');
    setInfo('');
    try {
      const post = posts.find((p) => p.id === dragging);
      const base = post?.scheduledAt ? new Date(post.scheduledAt) : new Date();
      const when = new Date(day);
      when.setHours(base.getHours(), base.getMinutes(), 0, 0);
      await api(`/posts/${dragging}/schedule`, {
        method: 'POST',
        body: JSON.stringify({ scheduledAt: when.toISOString() }),
      });
      setInfo(`Rescheduled post to ${when.toLocaleString()}`);
      setDragging(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reschedule failed');
      setDragging(null);
    }
  }

  return (
    <DashboardShell>
      <div className="animate-rise space-y-6">
        {/* Page Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-5">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
                Calendar Schedule
              </h1>
              <span className="rounded-full bg-teal-100 dark:bg-teal-950/80 px-3 py-1 text-xs font-bold text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                Pre-Planning Mode
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Account Managers can click any date to pre-plan post topics. Team members can view, create copy, and upload media.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openPlanModalForDay(new Date())}
              className="rounded-xl bg-teal-600 hover:bg-teal-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              <span>Pre-Plan Post Topic</span>
            </button>

            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1 shadow-2xs">
              <button
                type="button"
                className="rounded-lg p-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                onClick={() =>
                  setCursor(
                    new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1),
                  )
                }
              >
                ←
              </button>
              <div className="min-w-[8rem] text-center font-display text-xs font-bold text-slate-900 dark:text-white">
                {monthLabel}
              </div>
              <button
                type="button"
                className="rounded-lg p-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                onClick={() =>
                  setCursor(
                    new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1),
                  )
                }
              >
                →
              </button>
            </div>

            <Link
              href="/bulk"
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Bulk Video Uploader
            </Link>
          </div>
        </div>

        {error && <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</div>}
        {info && <div className="rounded-xl border border-teal-200 dark:border-teal-900/60 bg-teal-50 dark:bg-teal-950/40 p-3 text-xs font-bold text-teal-600 dark:text-teal-400">{info}</div>}

        {/* Calendar Grid */}
        <div className="grid grid-cols-7 gap-px overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-200/80 dark:bg-slate-800 shadow-sm">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
            <div
              key={d}
              className="bg-slate-100/90 dark:bg-slate-900 px-2 py-2.5 text-center text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              {d}
            </div>
          ))}
          {grid.map((day) => {
            const inMonth = day.getMonth() === cursor.getMonth();
            const key = dayKey(day);
            const items = byDay.get(key) ?? [];
            const isToday = dayKey(new Date()) === key;

            return (
              <div
                key={key + String(inMonth)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void dropOnDay(day);
                }}
                className={`group relative min-h-[120px] bg-white dark:bg-slate-900 p-2 transition-colors ${
                  inMonth ? '' : 'opacity-35 dark:bg-slate-950'
                } ${dragging ? 'ring-inset hover:ring-2 hover:ring-teal-500' : ''}`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-[11px] font-bold ${isToday ? 'w-5 h-5 rounded-full bg-teal-600 text-white flex items-center justify-center' : 'text-slate-400 dark:text-slate-500'}`}>
                    {day.getDate()}
                  </span>
                  
                  {/* Quick Pre-Plan Hover Button */}
                  <button
                    type="button"
                    onClick={() => openPlanModalForDay(day)}
                    className="opacity-0 group-hover:opacity-100 rounded-md bg-teal-50 dark:bg-teal-950/80 text-teal-700 dark:text-teal-300 px-1.5 py-0.5 text-[10px] font-bold transition-opacity hover:bg-teal-100 dark:hover:bg-teal-900 cursor-pointer"
                  >
                    + Plan
                  </button>
                </div>

                <div className="mt-1.5 space-y-1">
                  {items.slice(0, 4).map((p) => (
                    <div
                      key={p.id}
                      draggable
                      onDragStart={() => setDragging(p.id)}
                      onDragEnd={() => setDragging(null)}
                      className="cursor-grab rounded-lg border border-slate-200/80 dark:border-slate-800 bg-teal-50/80 dark:bg-teal-950/60 p-1.5 text-[10px] leading-tight active:cursor-grabbing hover:border-teal-500 transition-colors shadow-2xs"
                      title={p.targets.map((t) => t.platform).join(', ')}
                    >
                      <div className="truncate font-bold text-slate-900 dark:text-slate-100">
                        {p.workspace.clientName}
                      </div>
                      <div className="truncate capitalize text-teal-700 dark:text-teal-300 font-semibold mt-0.5">
                        {p.targets.map((t) => t.platform).join(' · ')}
                      </div>
                    </div>
                  ))}
                  {items.length > 4 && (
                    <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500">
                      +{items.length - 4} more
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Pre-Plan Modal */}
        {planModalOpen && selectedDate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 animate-fade-in">
            <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Pre-Plan Post Topic
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Schedule date: <span className="font-bold text-teal-600 dark:text-teal-400">{selectedDate.toDateString()}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPlanModalOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={onPrePlanSubmit} className="space-y-4">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Client Workspace
                  <select
                    value={selectedWorkspaceId}
                    onChange={(e) => setSelectedWorkspaceId(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-teal-500"
                  >
                    {workspaces.map((w) => (
                      <option key={w.id} value={w.id} className="dark:bg-slate-900">
                        {w.clientName}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Topic / Planned Post Title
                  <input
                    type="text"
                    value={topicTitle}
                    onChange={(e) => setTopicTitle(e.target.value)}
                    placeholder="e.g. Product Launch Reel - Feature Spotlight"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
                    required
                  />
                </label>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Publishing Time (Local)
                    <input
                      type="time"
                      value={scheduledTime}
                      onChange={(e) => setScheduledTime(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-teal-500"
                    />
                  </label>

                  <div className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Target Platforms
                    <div className="mt-2 space-y-1.5 max-h-24 overflow-y-auto no-scrollbar">
                      {accounts.map((a) => (
                        <label key={a.id} className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                          <input
                            type="checkbox"
                            checked={selectedPlatforms.includes(a.id)}
                            onChange={() =>
                              setSelectedPlatforms((prev) =>
                                prev.includes(a.id)
                                  ? prev.filter((x) => x !== a.id)
                                  : [...prev, a.id],
                              )
                            }
                            className="rounded accent-teal-600"
                          />
                          <span className="capitalize">{a.platform} · {a.displayName ?? 'account'}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Initial Creative Brief / Notes (Optional)
                  <textarea
                    value={initialBrief}
                    onChange={(e) => setInitialBrief(e.target.value)}
                    rows={3}
                    placeholder="Provide direction for the Content Writer & Graphic Designer..."
                    className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
                  />
                </label>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setPlanModalOpen(false)}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 px-5 py-2 text-xs font-bold text-white shadow-xs transition-colors"
                  >
                    {creating ? 'Pre-planning Post...' : 'Create Pre-Planned Slot'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
