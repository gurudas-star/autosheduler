'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { DashboardShell } from '@/components/DashboardShell';
import { api } from '@/lib/api';

type BrainState = {
  brandVoice: string;
  tone: string;
  competitors: string;
  wordsToAvoid: string;
  emojiStyle: string;
  ctaStyle: string;
  audience: string;
  products: string;
  hashtagStyle: string;
  postingNotes: string;
  hookStyle: string;
};

const empty: BrainState = {
  brandVoice: '',
  tone: '',
  competitors: '',
  wordsToAvoid: '',
  emojiStyle: 'sparingly',
  ctaStyle: 'soft CTA',
  audience: '',
  products: '',
  hashtagStyle: '3-8 niche hashtags',
  postingNotes: '',
  hookStyle: 'curiosity + value in first line',
};

export default function BrandBrainPage() {
  const params = useParams<{ id: string }>();
  const [form, setForm] = useState<BrainState>(empty);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    api<{
      brandVoice: string | null;
      tone: string | null;
      competitors: string | null;
      brain: {
        wordsToAvoid: string[];
        emojiStyle: string;
        ctaStyle: string;
        audience: string;
        products: string;
        hashtagStyle: string;
        postingNotes: string;
        hookStyle: string;
      };
    }>(`/ai/brain/${params.id}`)
      .then((res) => {
        setForm({
          brandVoice: res.brandVoice ?? '',
          tone: res.tone ?? '',
          competitors: res.competitors ?? '',
          wordsToAvoid: (res.brain.wordsToAvoid ?? []).join(', '),
          emojiStyle: res.brain.emojiStyle,
          ctaStyle: res.brain.ctaStyle,
          audience: res.brain.audience,
          products: res.brain.products,
          hashtagStyle: res.brain.hashtagStyle,
          postingNotes: res.brain.postingNotes,
          hookStyle: res.brain.hookStyle,
        });
      })
      .catch(() => undefined);
  }, [params.id]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    try {
      await api(`/ai/brain/${params.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          brandVoice: form.brandVoice || null,
          tone: form.tone || null,
          competitors: form.competitors || null,
          wordsToAvoid: form.wordsToAvoid
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          emojiStyle: form.emojiStyle,
          ctaStyle: form.ctaStyle,
          audience: form.audience,
          products: form.products,
          hashtagStyle: form.hashtagStyle,
          postingNotes: form.postingNotes,
          hookStyle: form.hookStyle,
        }),
      });
      setInfo('Brand Brain saved — all AI generations will follow it.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    }
  }

  return (
    <DashboardShell>
      <div className="animate-rise max-w-2xl">
        <Link href={`/workspaces/${params.id}`} className="text-sm text-tide">
          ← Client CRM
        </Link>
        <h1 className="mt-3 font-display text-4xl font-semibold">
          AI Brand Brain
        </h1>
        <p className="mt-2 text-ink/60">
          Every caption, assistant run, and repurpose follows these rules
          automatically.
        </p>

        <form onSubmit={onSubmit} className="mt-8 space-y-4">
          {(
            [
              ['brandVoice', 'Brand voice', true],
              ['tone', 'Tone', false],
              ['audience', 'Audience', true],
              ['products', 'Products / offers', true],
              ['competitors', 'Competitors', true],
              ['hookStyle', 'Hook style', false],
              ['ctaStyle', 'CTA style', false],
              ['emojiStyle', 'Emoji style', false],
              ['hashtagStyle', 'Hashtag style', false],
              ['wordsToAvoid', 'Words to avoid (comma-separated)', false],
              ['postingNotes', 'Posting notes', true],
            ] as const
          ).map(([key, label, multi]) => (
            <label key={key} className="block text-sm">
              {label}
              {multi ? (
                <textarea
                  value={form[key]}
                  onChange={(e) =>
                    setForm({ ...form, [key]: e.target.value })
                  }
                  rows={3}
                  className="mt-1 w-full rounded-xl border border-ink/10 px-3 py-2"
                />
              ) : (
                <input
                  value={form[key]}
                  onChange={(e) =>
                    setForm({ ...form, [key]: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-ink/10 px-3 py-2"
                />
              )}
            </label>
          ))}
          {error && <p className="text-sm text-ember">{error}</p>}
          {info && <p className="text-sm text-tide">{info}</p>}
          <button
            type="submit"
            className="rounded-full bg-tide px-6 py-3 text-sm font-semibold text-white"
          >
            Save Brand Brain
          </button>
        </form>
      </div>
    </DashboardShell>
  );
}
