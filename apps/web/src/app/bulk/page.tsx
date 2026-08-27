'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

type Workspace = { id: string; clientName: string };
type Account = {
  id: string;
  platform: string;
  displayName: string | null;
  status: string;
};

export default function BulkSchedulePage() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState('');
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>([]);
  const [mediaIds, setMediaIds] = useState<string[]>([]);
  const [masterCaption, setMasterCaption] = useState('');
  const [hashtags, setHashtags] = useState('');
  const [startAt, setStartAt] = useState('');
  const [intervalDays, setIntervalDays] = useState(1);
  const [hourLocal, setHourLocal] = useState(9);
  const [submitApproval, setSubmitApproval] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ count: number } | null>(null);

  useEffect(() => {
    api<Workspace[]>('/workspaces')
      .then((w) => {
        setWorkspaces(w);
        const stored = localStorage.getItem('af_workspace');
        const pick = w.find((x) => x.id === stored)?.id ?? w[0]?.id ?? '';
        setWorkspaceId(pick);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!workspaceId) return;
    api<Account[]>(`/social-accounts/workspace/${workspaceId}`)
      .then((list) => {
        const active = list.filter((a) => a.status !== 'revoked');
        setAccounts(active);
        setSelectedAccounts(active.map((a) => a.id));
      })
      .catch(() => undefined);
  }, [workspaceId]);

  async function uploadFiles(files: FileList | File[]) {
    if (!workspaceId) return;
    setUploading(true);
    setError('');
    try {
      const ids: string[] = [];
      for (const file of Array.from(files)) {
        const signed = await api<{
          mediaAssetId: string;
          uploadUrl: string;
        }>(`/media/workspace/${workspaceId}/upload-url`, {
          method: 'POST',
          body: JSON.stringify({
            filename: file.name,
            contentType: file.type || 'video/mp4',
          }),
        });
        const put = await fetch(signed.uploadUrl, {
          method: 'PUT',
          body: file,
          headers: { 'Content-Type': file.type || 'video/mp4' },
        });
        if (!put.ok) throw new Error(`Upload failed: ${file.name}`);
        ids.push(signed.mediaAssetId);
      }
      setMediaIds((prev) => [...prev, ...ids]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setResult(null);
    try {
      if (!workspaceId) throw new Error('Select a client');
      if (!mediaIds.length) throw new Error('Upload at least one video');
      if (!selectedAccounts.length) throw new Error('Select platforms');
      if (!masterCaption.trim()) throw new Error('Add a master caption');
      if (!startAt) throw new Error('Pick a start date/time');
      const res = await api<{ count: number }>('/posts/bulk', {
        method: 'POST',
        body: JSON.stringify({
          workspaceId,
          socialAccountIds: selectedAccounts,
          mediaAssetIds: mediaIds,
          masterCaption: masterCaption.trim(),
          hashtags,
          startAt: new Date(startAt).toISOString(),
          intervalDays,
          hourLocal,
          submitForApproval: submitApproval,
        }),
      });
      setResult(res);
      setMediaIds([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk schedule failed');
    }
  }

  return (
    <DashboardShell>
      <div className="animate-rise max-w-3xl space-y-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">Bulk Schedule</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Drop up to 50 videos → every day at {hourLocal}:00 → done.
          </p>
        </div>

        <form onSubmit={onSubmit} className="space-y-5">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Client Workspace
            <div className="relative mt-1.5">
              <select
                value={workspaceId}
                onChange={(e) => {
                  setWorkspaceId(e.target.value);
                  localStorage.setItem('af_workspace', e.target.value);
                }}
                className="w-full appearance-none rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-4 pr-10 py-3 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-teal-500 cursor-pointer shadow-2xs"
              >
                {workspaces.map((w) => (
                  <option key={w.id} value={w.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white py-2">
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
          </label>

          <div
            className="rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center transition-colors hover:border-teal-500"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files?.length) {
                void uploadFiles(e.dataTransfer.files);
              }
            }}
          >
            <input
              type="file"
              accept="video/*"
              multiple
              disabled={uploading || !workspaceId}
              onChange={(e) => {
                if (e.target.files?.length) void uploadFiles(e.target.files);
              }}
              className="text-xs font-semibold text-slate-600 dark:text-slate-300 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-teal-50 dark:file:bg-teal-950 file:text-teal-700 dark:file:text-teal-300 hover:file:bg-teal-100 dark:hover:file:bg-teal-900 cursor-pointer"
            />
            <p className="mt-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
              {uploading
                ? 'Uploading media assets…'
                : `${mediaIds.length} video(s) ready (max 50)`}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-3">
            <div className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">Social Platforms</div>
            <div className="space-y-2">
              {accounts.map((a) => (
                <label key={a.id} className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={selectedAccounts.includes(a.id)}
                    onChange={() =>
                      setSelectedAccounts((prev) =>
                        prev.includes(a.id)
                          ? prev.filter((x) => x !== a.id)
                          : [...prev, a.id],
                      )
                    }
                    className="rounded accent-teal-600"
                  />
                  <span className="capitalize">
                    {a.platform} · {a.displayName ?? 'account'}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Master Caption
            <textarea
              value={masterCaption}
              onChange={(e) => setMasterCaption(e.target.value)}
              rows={4}
              placeholder="Write primary caption to apply across all scheduled video reels..."
              className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Hashtags
            <input
              value={hashtags}
              onChange={(e) => setHashtags(e.target.value)}
              placeholder="#marketing #socialmedia #agency"
              className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 sm:col-span-1">
              Start Date/Time
              <input
                type="datetime-local"
                value={startAt}
                onChange={(e) => setStartAt(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-teal-500"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Every N Days
              <input
                type="number"
                min={1}
                max={30}
                value={intervalDays}
                onChange={(e) => setIntervalDays(Number(e.target.value) || 1)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-teal-500"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Hour (Local)
              <input
                type="number"
                min={0}
                max={23}
                value={hourLocal}
                onChange={(e) => setHourLocal(Number(e.target.value))}
                className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-teal-500"
              />
            </label>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={submitApproval}
              onChange={(e) => setSubmitApproval(e.target.checked)}
              className="rounded accent-teal-600"
            />
            Send each post for client approval
          </label>

          {error && <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
          {result && (
            <p className="text-xs font-bold text-teal-600 dark:text-teal-400">
              Scheduled {result.count} posts.{' '}
              <Link href="/calendar" className="underline">
                Open calendar
              </Link>
            </p>
          )}

          <button
            type="submit"
            className="rounded-xl bg-teal-600 hover:bg-teal-700 px-6 py-3 text-xs font-bold text-white shadow-xs transition-colors"
          >
            Schedule All Posts
          </button>
        </form>
      </div>
    </DashboardShell>
  );
}
