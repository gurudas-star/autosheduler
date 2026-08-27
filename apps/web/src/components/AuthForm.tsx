'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, setToken } from '@/lib/api';

type Mode = 'login' | 'signup';

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError('');
    const fd = new FormData(e.currentTarget);
    try {
      if (mode === 'signup') {
        const rawSlug = String(fd.get('agencySlug') ?? '');
        const agencySlug = rawSlug
          .trim()
          .toLowerCase()
          .replace(/\s+/g, '-')
          .replace(/[^a-z0-9-]/g, '')
          .replace(/-+/g, '-')
          .replace(/^-|-$/g, '');
        const body = {
          agencyName: String(fd.get('agencyName')),
          agencySlug,
          name: String(fd.get('name')),
          email: String(fd.get('email')),
          password: String(fd.get('password')),
        };
        const res = await api<{ accessToken: string }>('/auth/signup', {
          method: 'POST',
          body: JSON.stringify(body),
          auth: false,
        });
        setToken(res.accessToken);
      } else {
        const body = {
          email: String(fd.get('email')),
          password: String(fd.get('password')),
        };
        const res = await api<{ accessToken: string }>('/auth/login', {
          method: 'POST',
          body: JSON.stringify(body),
          auth: false,
        });
        setToken(res.accessToken);
      }
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="mx-auto w-full max-w-md space-y-4 rounded-3xl border border-white/60 bg-white/70 p-8 shadow-sm backdrop-blur"
    >
      <div>
        <div className="font-display text-3xl font-semibold">AgencyFlow</div>
        <p className="mt-1 text-sm text-ink/60">
          {mode === 'signup' ? 'Create your agency workspace' : 'Welcome back'}
        </p>
      </div>

      {mode === 'signup' && (
        <>
          <Field label="Agency name" name="agencyName" required />
          <Field
            label="Slug (lowercase, e.g. acme-agency)"
            name="agencySlug"
            placeholder="acme-agency"
            required
            pattern="[a-zA-Z0-9\- ]{2,50}"
            title="Letters, numbers, spaces or hyphens — saved as lowercase-hyphen slug"
          />
          <Field label="Your name" name="name" required />
        </>
      )}
      <Field label="Email" name="email" type="email" required />
      <Field
        label="Password (min 8 characters)"
        name="password"
        type="password"
        required
        minLength={8}
      />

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
        {loading ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Log in'}
      </button>
    </form>
  );
}

function Field({
  label,
  name,
  type = 'text',
  placeholder,
  required,
  pattern,
  title,
  minLength,
}: {
  label: string;
  name: string;
  type?: string;
  placeholder?: string;
  required?: boolean;
  pattern?: string;
  title?: string;
  minLength?: number;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-ink/70">{label}</span>
      <input
        name={name}
        type={type}
        placeholder={placeholder}
        required={required}
        pattern={pattern}
        title={title}
        minLength={minLength}
        className="w-full rounded-xl border border-ink/10 bg-white px-3 py-2 outline-none ring-tide focus:ring-2"
      />
    </label>
  );
}
