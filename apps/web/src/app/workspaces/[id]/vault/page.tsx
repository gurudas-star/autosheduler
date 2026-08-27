'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

type VaultRow = {
  id: string;
  label: string;
  username: string | null;
  url: string | null;
  notes: string | null;
  hasSecret: boolean;
};

export default function VaultPage() {
  const params = useParams<{ id: string }>();
  const [items, setItems] = useState<VaultRow[]>([]);
  const [label, setLabel] = useState('');
  const [username, setUsername] = useState('');
  const [secret, setSecret] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [revealed, setRevealed] = useState<Record<string, string>>({});

  async function load() {
    setItems(await api<VaultRow[]>(`/vault/workspace/${params.id}`));
  }

  useEffect(() => {
    load().catch(() => undefined);
  }, [params.id]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await api('/vault', {
        method: 'POST',
        body: JSON.stringify({
          workspaceId: params.id,
          label,
          username: username || undefined,
          secret,
          url: url || undefined,
        }),
      });
      setLabel('');
      setUsername('');
      setSecret('');
      setUrl('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function reveal(id: string) {
    const res = await api<{ secret: string }>(`/vault/${id}/reveal`);
    setRevealed((r) => ({ ...r, [id]: res.secret }));
  }

  return (
    <DashboardShell>
      <div className="animate-rise max-w-2xl space-y-6">
        <div>
          <Link href={`/workspaces/${params.id}`} className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline">
            ← Client CRM
          </Link>
          <h1 className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
            Password Vault
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Encrypted client credentials. Reveal action is audited.
          </p>
        </div>

        <form
          onSubmit={onCreate}
          className="space-y-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm"
        >
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Label (e.g. Instagram Client Account)"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-semibold text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
            required
          />
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Username / email"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-semibold text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
          />
          <input
            type="password"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            placeholder="Password / secret key"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-mono text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
            required
          />
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="URL (optional)"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-2.5 text-xs font-semibold text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
          />
          {error && <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
          <button
            type="submit"
            className="rounded-xl bg-teal-600 hover:bg-teal-700 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-colors"
          >
            Store Encrypted
          </button>
        </form>

        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-xs shadow-sm space-y-2"
            >
              <div className="font-bold text-slate-900 dark:text-white">{item.label}</div>
              <div className="text-slate-500 dark:text-slate-400 font-medium">
                {item.username || '—'}
                {item.url ? ` · ${item.url}` : ''}
              </div>
              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => reveal(item.id).catch(() => undefined)}
                  className="rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200/60 dark:border-teal-800 px-3 py-1.5 text-xs font-bold text-teal-700 dark:text-teal-300 hover:bg-teal-100 transition-colors"
                >
                  Reveal Secret
                </button>
                {revealed[item.id] && (
                  <code className="rounded-lg bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-white font-bold border border-slate-200 dark:border-slate-700">
                    {revealed[item.id]}
                  </code>
                )}
              </div>
            </div>
          ))}
          {!items.length && (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-6 text-center text-xs font-medium text-slate-400 dark:text-slate-500">
              Vault is empty.
            </div>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
