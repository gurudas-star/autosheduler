'use client';

import { useParams, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

type Account = {
  id: string;
  platform: string;
  displayName: string | null;
  status: string;
  tokenExpiresAt: string | null;
};

export function AccountsClient() {
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [msg, setMsg] = useState('');

  async function load() {
    const list = await api<Account[]>(
      `/social-accounts/workspace/${params.id}`,
    );
    setAccounts(list);
  }

  useEffect(() => {
    load().catch(() => undefined);
    if (search.get('connected')) {
      setMsg(`Connected ${search.get('connected')}`);
    }
  }, [params.id, search]);

  async function connect(provider: 'meta' | 'youtube') {
    const res = await api<{ url: string }>(
      `/social-accounts/workspace/${params.id}/connect/${provider}`,
      { method: 'POST' },
    );
    window.location.href = res.url;
  }

  async function stub(platform: string) {
    await api(`/social-accounts/workspace/${params.id}/stub/${platform}`, {
      method: 'POST',
    });
    setMsg(`Stub ${platform} connected`);
    await load();
  }

  return (
    <div className="animate-rise space-y-6">
      <div className="border-b border-slate-200/80 dark:border-slate-800 pb-5">
        <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">Social Accounts</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Connect Instagram/Facebook (Meta) and YouTube via official OAuth, or use stub mode for instant testing.
        </p>
      </div>
      {msg && <div className="rounded-xl border border-teal-200 dark:border-teal-900/60 bg-teal-50 dark:bg-teal-950/40 p-4 text-xs font-bold text-teal-600 dark:text-teal-400">{msg}</div>}

      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={() => connect('meta')}
          className="rounded-xl bg-teal-600 hover:bg-teal-700 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-colors flex items-center gap-2"
        >
          <span>Connect Meta (IG & FB)</span>
        </button>
        <button
          type="button"
          onClick={() => connect('youtube')}
          className="rounded-xl bg-rose-600 hover:bg-rose-700 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-colors flex items-center gap-2"
        >
          <span>Connect YouTube</span>
        </button>
        <button
          type="button"
          onClick={() => stub('instagram')}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          Stub Instagram
        </button>
        <button
          type="button"
          onClick={() => stub('facebook')}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          Stub Facebook
        </button>
        <button
          type="button"
          onClick={() => stub('youtube')}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          Stub YouTube
        </button>
        <button
          type="button"
          onClick={() => stub('linkedin')}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          Stub LinkedIn
        </button>
        <button
          type="button"
          onClick={() => stub('twitter')}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          Stub Twitter / X
        </button>
        <button
          type="button"
          onClick={() => stub('pinterest')}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          Stub Pinterest
        </button>
      </div>

      <div className="space-y-3">
        {accounts.map((a) => (
          <div
            key={a.id}
            className="flex items-center justify-between rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs shadow-sm"
          >
            <div className="capitalize font-bold text-slate-900 dark:text-white">
              {a.platform} · <span className="font-semibold text-slate-600 dark:text-slate-300">{a.displayName ?? '—'}</span>
            </div>
            <div className="font-bold text-teal-600 dark:text-teal-400 capitalize bg-teal-50 dark:bg-teal-950/60 px-3 py-1 rounded-lg border border-teal-200/60 dark:border-teal-800">
              {a.status}
            </div>
          </div>
        ))}
        {!accounts.length && (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-6 text-center text-xs font-medium text-slate-400 dark:text-slate-500">
            No social accounts connected yet.
          </div>
        )}
      </div>
    </div>
  );
}
