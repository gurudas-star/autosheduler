'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { clientApi, setClientToken } from '@/lib/client-api';

export default function ClientLoginPage() {
  const router = useRouter();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError('');
    const fd = new FormData(e.currentTarget);
    try {
      const res = await clientApi<{ accessToken: string }>('/client-auth/login', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({
          email: String(fd.get('email')),
          password: String(fd.get('password')),
        }),
      });
      setClientToken(res.accessToken);
      router.push('/client/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md space-y-4 rounded-3xl border border-white/60 bg-white/70 p-8 shadow-sm backdrop-blur"
      >
        <div>
          <div className="font-display text-3xl font-semibold">Client Portal</div>
          <p className="mt-1 text-sm text-ink/60">
            Review and approve content from your agency — workflow approvals and
          creative preview.
          </p>
        </div>
        <label className="block text-sm">
          <span className="mb-1 block text-ink/70">Email</span>
          <input
            name="email"
            type="email"
            required
            className="w-full rounded-xl border border-ink/10 bg-white px-3 py-2 outline-none ring-tide focus:ring-2"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-ink/70">Password</span>
          <input
            name="password"
            type="password"
            required
            className="w-full rounded-xl border border-ink/10 bg-white px-3 py-2 outline-none ring-tide focus:ring-2"
          />
        </label>
        {error && (
          <p className="rounded-xl bg-ember/10 px-3 py-2 text-sm text-ember">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-full bg-tide py-3 text-sm font-semibold text-white disabled:opacity-60"
        >
          {loading ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className="mt-4 text-sm text-ink/50">
        Agency staff?{' '}
        <Link href="/login" className="font-medium text-tide">
          Agency login
        </Link>
      </p>
    </main>
  );
}
