'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

type Folder = {
  id: string;
  name: string;
  parentId: string | null;
  _count: { media: number; children: number };
};

type Media = {
  id: string;
  title: string | null;
  tags: string;
  storageUrl: string;
  type: string;
  folder: { id: string; name: string } | null;
  _count: { posts: number };
  createdAt: string;
};

export default function LibraryPage() {
  const params = useParams<{ id: string }>();
  const [folders, setFolders] = useState<Folder[]>([]);
  const [media, setMedia] = useState<Media[]>([]);
  const [folderId, setFolderId] = useState<string>('');
  const [q, setQ] = useState('');
  const [newFolder, setNewFolder] = useState('');
  const [error, setError] = useState('');

  async function load(nextFolder = folderId, nextQ = q) {
    const [f, m] = await Promise.all([
      api<Folder[]>(`/library/workspace/${params.id}/folders`),
      api<Media[]>(
        `/library/workspace/${params.id}/media?${new URLSearchParams({
          ...(nextQ ? { q: nextQ } : {}),
          ...(nextFolder ? { folderId: nextFolder } : {}),
        }).toString()}`,
      ),
    ]);
    setFolders(f);
    setMedia(m);
  }

  useEffect(() => {
    load().catch(() => undefined);
  }, [params.id]);

  async function createFolder(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await api('/library/folders', {
        method: 'POST',
        body: JSON.stringify({
          workspaceId: params.id,
          name: newFolder,
          parentId: folderId || undefined,
        }),
      });
      setNewFolder('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function moveTo(mediaId: string, nextFolderId: string) {
    await api(`/library/media/${mediaId}`, {
      method: 'PATCH',
      body: JSON.stringify({ folderId: nextFolderId || null }),
    });
    await load();
  }

  return (
    <DashboardShell>
      <div className="animate-rise space-y-6">
        <div>
          <Link href={`/workspaces/${params.id}`} className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline">
            ← Client CRM
          </Link>
          <h1 className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
            Content Library
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Folders, tags, and search — organized media assets.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
          <aside className="space-y-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm h-fit">
            <button
              type="button"
              onClick={() => {
                setFolderId('');
                load('', q).catch(() => undefined);
              }}
              className={`block w-full rounded-xl px-3.5 py-2.5 text-left text-xs font-bold transition-colors ${
                !folderId ? 'bg-teal-600 text-white shadow-xs' : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              All Media
            </button>
            {folders.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setFolderId(f.id);
                  load(f.id, q).catch(() => undefined);
                }}
                className={`block w-full rounded-xl px-3.5 py-2.5 text-left text-xs font-bold transition-colors ${
                  folderId === f.id ? 'bg-teal-600 text-white shadow-xs' : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                {f.name}
                <span className="ml-2 text-[10px] opacity-75">({f._count.media})</span>
              </button>
            ))}
            <form onSubmit={createFolder} className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <input
                value={newFolder}
                onChange={(e) => setNewFolder(e.target.value)}
                placeholder="New folder name"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
                required
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white transition-colors"
              >
                + Add Folder
              </button>
            </form>
          </aside>

          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search title, tags..."
                className="min-w-[220px] flex-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500 shadow-2xs"
              />
              <button
                type="button"
                onClick={() => load(folderId, q).catch(() => undefined)}
                className="rounded-xl bg-teal-600 hover:bg-teal-700 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-colors"
              >
                Search
              </button>
            </div>
            {error && <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {media.map((m) => (
                <div
                  key={m.id}
                  className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-xs shadow-sm space-y-2"
                >
                  <div className="font-bold text-slate-900 dark:text-white">
                    {m.title || m.id.slice(0, 10)}
                  </div>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {m.type} · {m._count.posts} posts ·{' '}
                    <span className="font-bold text-teal-600 dark:text-teal-400">{m.folder?.name || 'Unfiled'}</span>
                  </p>
                  {m.tags && (
                    <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">{m.tags}</p>
                  )}
                  <select
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none focus:border-teal-500 cursor-pointer"
                    value={m.folder?.id || ''}
                    onChange={(e) =>
                      moveTo(m.id, e.target.value).catch(() => undefined)
                    }
                  >
                    <option value="" className="dark:bg-slate-900">Unfiled</option>
                    {folders.map((f) => (
                      <option key={f.id} value={f.id} className="dark:bg-slate-900">
                        {f.name}
                      </option>
                    ))}
                  </select>
                  <a
                    href={m.storageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline pt-1"
                  >
                    Open File →
                  </a>
                </div>
              ))}
              {!media.length && (
                <div className="col-span-full rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-8 text-center text-xs font-medium text-slate-400 dark:text-slate-500">
                  No media assets uploaded yet.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
