'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

type Crm = {
  clientName: string;
  industry: string | null;
  tone: string | null;
  competitors: string | null;
  notes: string | null;
  brandVoice: string | null;
  packageName: string | null;
  monthlyReelsLimit: number;
  monthlyPostsLimit: number;
  monthlyShortsLimit: number;
  brandColorsJson: Record<string, string>;
  timezone: string;
  requiresApproval: boolean;
};

export default function EditCrmPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [form, setForm] = useState<Crm | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api<Crm>(`/crm/${params.id}`)
      .then(setForm)
      .catch(() => undefined);
  }, [params.id]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setError('');
    try {
      await api(`/crm/${params.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...form,
          brandColorsJson: form.brandColorsJson || {},
        }),
      });
      setSaved(true);
      router.push(`/workspaces/${params.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    }
  }

  if (!form) {
    return (
      <DashboardShell>
        <p className="text-ink/50">Loading CRM…</p>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell>
      <div className="animate-rise max-w-2xl">
        <Link
          href={`/workspaces/${params.id}`}
          className="text-sm text-tide"
        >
          ← Back to client
        </Link>
        <h1 className="mt-3 font-display text-4xl font-semibold">
          Edit client CRM
        </h1>
        <form onSubmit={onSubmit} className="mt-8 space-y-4">
          {(
            [
              ['clientName', 'Client name'],
              ['industry', 'Industry'],
              ['packageName', 'Monthly package'],
              ['tone', 'Tone'],
              ['timezone', 'Timezone'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="block text-sm">
              {label}
              <input
                value={(form[key] as string) ?? ''}
                onChange={(e) =>
                  setForm({ ...form, [key]: e.target.value })
                }
                className="mt-1 w-full rounded-xl border border-ink/10 px-3 py-2"
              />
            </label>
          ))}
          <label className="block text-sm">
            Brand primary color
            <input
              type="color"
              value={form.brandColorsJson?.primary || '#0F766E'}
              onChange={(e) =>
                setForm({
                  ...form,
                  brandColorsJson: {
                    ...form.brandColorsJson,
                    primary: e.target.value,
                  },
                })
              }
              className="mt-1 block h-10 w-20"
            />
          </label>
          <label className="block text-sm">
            Brand voice
            <textarea
              value={form.brandVoice ?? ''}
              onChange={(e) => setForm({ ...form, brandVoice: e.target.value })}
              rows={3}
              className="mt-1 w-full rounded-xl border border-ink/10 px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            Competitors
            <textarea
              value={form.competitors ?? ''}
              onChange={(e) =>
                setForm({ ...form, competitors: e.target.value })
              }
              rows={2}
              className="mt-1 w-full rounded-xl border border-ink/10 px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            Notes
            <textarea
              value={form.notes ?? ''}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              rows={3}
              className="mt-1 w-full rounded-xl border border-ink/10 px-3 py-2"
            />
          </label>
          <div className="grid grid-cols-3 gap-3">
            {(
              [
                ['monthlyReelsLimit', 'Reels / mo'],
                ['monthlyPostsLimit', 'Posts / mo'],
                ['monthlyShortsLimit', 'Shorts / mo'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="block text-sm">
                {label}
                <input
                  type="number"
                  min={0}
                  value={form[key]}
                  onChange={(e) =>
                    setForm({ ...form, [key]: Number(e.target.value) || 0 })
                  }
                  className="mt-1 w-full rounded-xl border border-ink/10 px-3 py-2"
                />
              </label>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.requiresApproval}
              onChange={(e) =>
                setForm({ ...form, requiresApproval: e.target.checked })
              }
            />
            Requires client approval
          </label>
          {error && <p className="text-sm text-ember">{error}</p>}
          {saved && <p className="text-sm text-tide">Saved</p>}
          <button
            type="submit"
            className="rounded-full bg-tide px-6 py-3 text-sm font-semibold text-white"
          >
            Save CRM
          </button>
        </form>
      </div>
    </DashboardShell>
  );
}
