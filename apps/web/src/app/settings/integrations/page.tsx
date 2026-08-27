'use client';

import { FormEvent, useEffect, useState } from 'react';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

type AppCredentials = {
  metaAppId: string;
  metaAppSecretMasked: string;
  metaConfigured: boolean;
  googleClientId: string;
  googleClientSecretMasked: string;
  googleConfigured: boolean;
};

export default function SocialIntegrationsPage() {
  const [role, setRole] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Form State
  const [metaAppId, setMetaAppId] = useState('');
  const [metaAppSecret, setMetaAppSecret] = useState('');
  const [showMetaSecret, setShowMetaSecret] = useState(false);
  const [metaConfigured, setMetaConfigured] = useState(false);

  const [googleClientId, setGoogleClientId] = useState('');
  const [googleClientSecret, setGoogleClientSecret] = useState('');
  const [showGoogleSecret, setShowGoogleSecret] = useState(false);
  const [googleConfigured, setGoogleConfigured] = useState(false);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const isAllowed = ['owner', 'admin', 'account_manager', 'manager'].includes(role);

  const metaCallbackUri = typeof window !== 'undefined' 
    ? `${window.location.origin.replace(':3000', ':4000')}/social-accounts/oauth/meta/callback` 
    : 'https://api.yourdomain.com/social-accounts/oauth/meta/callback';

  const youtubeCallbackUri = typeof window !== 'undefined' 
    ? `${window.location.origin.replace(':3000', ':4000')}/social-accounts/oauth/youtube/callback` 
    : 'https://api.yourdomain.com/social-accounts/oauth/youtube/callback';

  async function loadData() {
    setLoading(true);
    try {
      const me = await api<{ user: { role: string } }>('/auth/me');
      setRole(me.user.role);

      if (['owner', 'admin', 'account_manager', 'manager'].includes(me.user.role)) {
        const creds = await api<AppCredentials>('/social-accounts/app-credentials');
        setMetaAppId(creds.metaAppId === 'missing' ? '' : creds.metaAppId);
        setMetaAppSecret(creds.metaAppSecretMasked);
        setMetaConfigured(creds.metaConfigured);

        setGoogleClientId(creds.googleClientId === 'missing' ? '' : creds.googleClientId);
        setGoogleClientSecret(creds.googleClientSecretMasked);
        setGoogleConfigured(creds.googleConfigured);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load API credentials');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  function copyToClipboard(text: string, key: string) {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2500);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);

    try {
      await api<{ message: string }>('/social-accounts/app-credentials', {
        method: 'POST',
        body: JSON.stringify({
          metaAppId,
          metaAppSecret,
          googleClientId,
          googleClientSecret,
        }),
      });
      setSuccess('Live Social Media API Credentials updated successfully!');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save API credentials');
    } finally {
      setSaving(false);
    }
  }

  return (
    <DashboardShell>
      <div className="animate-rise max-w-5xl space-y-6">
        {/* Header Title Section */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-5">
          <div>
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                </svg>
              </div>
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                  Live Social Media API Keys
                </h1>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Configure production OAuth App IDs & Secrets for automated Instagram, Facebook, and YouTube publishing.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded-xl bg-slate-100 dark:bg-slate-800 px-3.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700/60">
              Role: <span className="text-teal-600 dark:text-teal-400 capitalize">{role || 'Account Manager'}</span>
            </span>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-3 rounded-xl border border-rose-200 dark:border-rose-900/80 bg-rose-50 dark:bg-rose-950/50 p-4 text-xs font-semibold text-rose-700 dark:text-rose-300 shadow-sm">
            <svg className="w-5 h-5 flex-shrink-0 text-rose-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="flex items-center gap-3 rounded-xl border border-teal-200 dark:border-teal-900/80 bg-teal-50 dark:bg-teal-950/50 p-4 text-xs font-bold text-teal-700 dark:text-teal-300 shadow-sm">
            <svg className="w-5 h-5 flex-shrink-0 text-teal-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>{success}</span>
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center text-xs font-semibold text-slate-400">
            <div className="inline-block animate-spin rounded-full h-6 w-6 border-2 border-teal-500 border-t-transparent mb-3"></div>
            <div>Loading security vault credentials...</div>
          </div>
        ) : !isAllowed ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3 shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            </div>
            <div className="text-base font-bold text-slate-900 dark:text-white">Access Restricted</div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              Only Agency Owners, Admins, and Account Managers have administrative permission to view or configure live social media API keys.
            </p>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-6">
            {/* Meta Integration Card (Instagram + Facebook) */}
            <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5 transition-all hover:border-slate-300 dark:hover:border-slate-700">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800/80 pb-4">
                <div className="flex items-center gap-3.5">
                  {/* Meta Vector Brand Icon */}
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-pink-500 p-0.5 shadow-xs flex items-center justify-center">
                    <div className="w-full h-full bg-slate-900 rounded-[14px] flex items-center justify-center text-white">
                      <svg className="w-6 h-6 fill-current text-white" viewBox="0 0 24 24">
                        <path d="M16.99 3H7.01C4.79 3 3 4.79 3 7.01v9.98C3 19.21 4.79 21 7.01 21h9.98c2.22 0 4.01-1.79 4.01-4.01V7.01C21 4.79 19.21 3 16.99 3zm-4.99 14.5c-3.04 0-5.5-2.46-5.5-5.5s2.46-5.5 5.5-5.5 5.5 2.46 5.5 5.5-2.46 5.5-5.5 5.5zm5.5-9.5c-.69 0-1.25-.56-1.25-1.25s.56-1.25 1.25-1.25 1.25.56 1.25 1.25-.56 1.25-1.25 1.25z" />
                      </svg>
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        Meta Graph API (Instagram & Facebook)
                      </h2>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Powers direct auto-publishing to Instagram Reels and Facebook Business Pages.
                    </p>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${
                    metaConfigured
                      ? 'bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                      : 'bg-amber-50 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${metaConfigured ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`}></span>
                  {metaConfigured ? 'Live Meta Credentials Active' : 'Dev Mode (Local Stub)'}
                </span>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Meta App ID
                  <input
                    type="text"
                    value={metaAppId}
                    onChange={(e) => setMetaAppId(e.target.value)}
                    placeholder="Enter 15-digit App ID (e.g. 1092837465019)"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-3 text-xs font-mono text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500 transition-colors"
                  />
                </label>

                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Meta App Secret
                  <div className="relative mt-1.5">
                    <input
                      type={showMetaSecret ? 'text' : 'password'}
                      value={metaAppSecret}
                      onChange={(e) => setMetaAppSecret(e.target.value)}
                      placeholder="Paste App Secret from Meta Developer Console"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-3 pr-16 text-xs font-mono text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowMetaSecret(!showMetaSecret)}
                      className="absolute right-3 top-3 text-[11px] font-bold text-teal-600 dark:text-teal-400 hover:text-teal-500 transition-colors"
                    >
                      {showMetaSecret ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </label>
              </div>

              {/* Redirect URI Box with Copy Action */}
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                    📌 Meta Valid OAuth Redirect URI
                  </span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(metaCallbackUri, 'meta')}
                    className="flex items-center gap-1 text-[11px] font-bold text-teal-600 dark:text-teal-400 hover:underline"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    {copiedKey === 'meta' ? 'Copied!' : 'Copy URI'}
                  </button>
                </div>
                <div className="font-mono text-xs text-slate-800 dark:text-slate-200 select-all bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2">
                  {metaCallbackUri}
                </div>
              </div>
            </div>

            {/* Google YouTube Integration Card */}
            <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5 transition-all hover:border-slate-300 dark:hover:border-slate-700">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800/80 pb-4">
                <div className="flex items-center gap-3.5">
                  {/* YouTube Vector Brand Icon */}
                  <div className="w-11 h-11 rounded-2xl bg-red-600 shadow-xs flex items-center justify-center text-white">
                    <svg className="w-6 h-6 fill-current text-white" viewBox="0 0 24 24">
                      <path d="M23.498 6.186a3.016 3.016 0 00-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 00.502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 002.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 002.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                    </svg>
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        Google YouTube Data API v3
                      </h2>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Powers direct video uploading to client YouTube channels and YouTube Shorts.
                    </p>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${
                    googleConfigured
                      ? 'bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                      : 'bg-amber-50 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${googleConfigured ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`}></span>
                  {googleConfigured ? 'Live YouTube Credentials Active' : 'Dev Mode (Local Stub)'}
                </span>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Google Client ID
                  <input
                    type="text"
                    value={googleClientId}
                    onChange={(e) => setGoogleClientId(e.target.value)}
                    placeholder="e.g. 9876543210-xxx.apps.googleusercontent.com"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-3 text-xs font-mono text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500 transition-colors"
                  />
                </label>

                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Google Client Secret
                  <div className="relative mt-1.5">
                    <input
                      type={showGoogleSecret ? 'text' : 'password'}
                      value={googleClientSecret}
                      onChange={(e) => setGoogleClientSecret(e.target.value)}
                      placeholder="Paste Client Secret from Google Cloud Console"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-3 pr-16 text-xs font-mono text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowGoogleSecret(!showGoogleSecret)}
                      className="absolute right-3 top-3 text-[11px] font-bold text-teal-600 dark:text-teal-400 hover:text-teal-500 transition-colors"
                    >
                      {showGoogleSecret ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </label>
              </div>

              {/* Redirect URI Box with Copy Action */}
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                    📌 Google Authorized Redirect URI
                  </span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(youtubeCallbackUri, 'youtube')}
                    className="flex items-center gap-1 text-[11px] font-bold text-teal-600 dark:text-teal-400 hover:underline"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    {copiedKey === 'youtube' ? 'Copied!' : 'Copy URI'}
                  </button>
                </div>
                <div className="font-mono text-xs text-slate-800 dark:text-slate-200 select-all bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2">
                  {youtubeCallbackUri}
                </div>
              </div>
            </div>

            {/* Save Button Bar */}
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-slate-400 dark:text-slate-500">
                🔐 Keys are stored securely in your agency's encrypted database vault.
              </p>

              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 px-8 py-3.5 text-xs font-bold text-white shadow-md hover:shadow-lg transition-all flex items-center gap-2 cursor-pointer"
              >
                {saving && (
                  <div className="animate-spin rounded-full h-3.5 w-3.5 border-2 border-white border-t-transparent"></div>
                )}
                {saving ? 'Saving Vault Credentials...' : 'Save Live API Credentials'}
              </button>
            </div>
          </form>
        )}
      </div>
    </DashboardShell>
  );
}
