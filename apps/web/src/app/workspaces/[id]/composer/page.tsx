'use client';

import Link from 'next/link';
import { FormEvent, ReactNode, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { DashboardShell } from '@/components/DashboardShell';
import { PlatformPreview } from '@/components/PlatformPreview';
import { api } from '@/lib/api';

type Account = {
  id: string;
  platform: 'instagram' | 'facebook' | 'youtube' | 'linkedin' | 'twitter' | 'pinterest';
  displayName: string | null;
  status: string;
};

type Variant = {
  instagram?: { caption: string; hashtags: string[]; firstComment?: string };
  facebook?: { caption: string; hashtags: string[] };
  youtube?: { title: string; description: string; tags: string[] };
};

type CreateResult = {
  id: string;
  status: string;
  links?: { approveUrl: string | null; portalUrl: string };
};

type AssistantPack = {
  title: string;
  caption: string;
  hashtags: string[];
  postingTime: string;
  thumbnailIdea: string;
  platforms: string[];
  category: string;
  musicMood?: string;
  hook: string;
  cta: string;
  keywords: string[];
  emojiCount: number;
  lengthScore: number;
  seoScore: number;
  platformCaptions: Variant;
};

export default function ComposerPage() {
  const params = useParams<{ id: string }>();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [contentFormat, setContentFormat] = useState<'reel' | 'feed' | 'short'>(
    'reel',
  );
  const [mediaAssetId, setMediaAssetId] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [mediaKind, setMediaKind] = useState<'image' | 'video'>('video');
  const [masterCaption, setMasterCaption] = useState('');
  const [captions, setCaptions] = useState<Record<string, string>>({});
  const [hashtags, setHashtags] = useState<Record<string, string>>({});
  const [firstComments, setFirstComments] = useState<Record<string, string>>(
    {},
  );
  const [customize, setCustomize] = useState(false);
  const [brief, setBrief] = useState('');
  const [variants, setVariants] = useState<Variant[]>([]);
  const [assistant, setAssistant] = useState<AssistantPack | null>(null);
  const [scheduledAt, setScheduledAt] = useState('');
  const [submitApproval, setSubmitApproval] = useState(true);
  const [previewPlatform, setPreviewPlatform] = useState<
    'instagram' | 'facebook' | 'youtube' | 'linkedin' | 'twitter' | 'tiktok' | 'pinterest'
  >('instagram');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [result, setResult] = useState<CreateResult | null>(null);
  const [uploading, setUploading] = useState(false);

  const loadAccounts = () => {
    api<Account[]>(`/social-accounts/workspace/${params.id}`)
      .then((list) => {
        const active = list.filter((a) => a.status !== 'revoked');
        setAccounts(active);
        if (active.length) {
          setSelected(active.map((a) => a.id));
          setPreviewPlatform(active[0].platform);
        }
      })
      .catch(() => undefined);
  };

  useEffect(() => {
    loadAccounts();
  }, [params.id]);

  async function quickConnectStub(platform: string) {
    try {
      await api(`/social-accounts/workspace/${params.id}/stub/${platform}`, {
        method: 'POST',
      });
      loadAccounts();
    } catch {
      // ignore
    }
  }

  const selectedAccounts = useMemo(
    () => accounts.filter((a) => selected.includes(a.id)),
    [accounts, selected],
  );

  function setFormat(next: 'reel' | 'feed' | 'short') {
    setContentFormat(next);
    if (next === 'feed') {
      setSelected((prev) =>
        prev.filter((id) => {
          const a = accounts.find((x) => x.id === id);
          return a && a.platform !== 'youtube';
        }),
      );
    }
    if (next === 'short') {
      setSelected((prev) =>
        prev.filter((id) => {
          const a = accounts.find((x) => x.id === id);
          return a?.platform === 'youtube';
        }),
      );
    }
  }

  function toggleAccount(id: string) {
    const acc = accounts.find((a) => a.id === id);
    if (contentFormat === 'feed' && acc?.platform === 'youtube') {
      setError('Feed posts are Instagram / Facebook only');
      return;
    }
    if (contentFormat === 'short' && acc?.platform !== 'youtube') {
      setError('Shorts format is YouTube only');
      return;
    }
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function applyMasterToAll(text: string) {
    setMasterCaption(text);
    const next: Record<string, string> = {};
    for (const id of selected) next[id] = text;
    setCaptions(next);
  }

  async function uploadMedia(file: File) {
    setUploading(true);
    setError('');
    try {
      const isImage = file.type.startsWith('image/');
      if (
        (contentFormat === 'reel' || contentFormat === 'short') &&
        isImage
      ) {
        throw new Error('Reels / Shorts need a video file');
      }
      const contentType =
        file.type || (isImage ? 'image/jpeg' : 'video/mp4');
      const signed = await api<{
        mediaAssetId: string;
        uploadUrl: string;
      }>(`/media/workspace/${params.id}/upload-url`, {
        method: 'POST',
        body: JSON.stringify({
          filename: file.name,
          contentType,
        }),
      });
      const put = await fetch(signed.uploadUrl, {
        method: 'PUT',
        body: file,
        headers: { 'Content-Type': contentType },
      });
      if (!put.ok) throw new Error('Upload failed');
      setMediaAssetId(signed.mediaAssetId);
      setPreviewUrl(URL.createObjectURL(file));
      setMediaKind(isImage ? 'image' : 'video');
      setInfo(isImage ? 'Image uploaded (feed post)' : 'Video uploaded');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  async function generateAi() {
    if (!brief.trim()) {
      setError('Enter a short brief before generating captions');
      return;
    }
    setError('');
    const platforms = selectedAccounts.map((a) => a.platform);
    const res = await api<{ variants: Variant[] }>('/ai/captions', {
      method: 'POST',
      body: JSON.stringify({
        workspaceId: params.id,
        brief: brief.trim(),
        platforms: platforms.length ? platforms : ['instagram'],
      }),
    });
    setVariants(res.variants);
  }

  async function runAssistant() {
    if (!brief.trim()) {
      setError('Enter a brief for the AI assistant');
      return;
    }
    setError('');
    const platforms = selectedAccounts.map((a) => a.platform);
    const pack = await api<AssistantPack>('/ai/assistant', {
      method: 'POST',
      body: JSON.stringify({
        workspaceId: params.id,
        brief: brief.trim(),
        platforms: platforms.length ? platforms : ['instagram'],
        mediaType:
          contentFormat === 'feed'
            ? 'post'
            : contentFormat === 'short'
              ? 'short'
              : 'reel',
      }),
    });
    setAssistant(pack);
    applyMasterToAll(pack.caption);
    applyVariant(pack.platformCaptions);
    setCustomize(true);
    setInfo(
      `Assistant ready · SEO ${pack.seoScore} · length ${pack.lengthScore} · ${pack.postingTime}`,
    );
  }

  function applyVariant(v: Variant) {
    setCustomize(true);
    for (const acc of selectedAccounts) {
      if (acc.platform === 'instagram' && v.instagram) {
        setCaptions((c) => ({ ...c, [acc.id]: v.instagram!.caption }));
        setHashtags((h) => ({
          ...h,
          [acc.id]: v.instagram!.hashtags.map((t) => `#${t}`).join(' '),
        }));
        if (v.instagram.firstComment) {
          setFirstComments((f) => ({
            ...f,
            [acc.id]: v.instagram!.firstComment!,
          }));
        }
        setMasterCaption(v.instagram.caption);
      }
      if (acc.platform === 'facebook' && v.facebook) {
        setCaptions((c) => ({ ...c, [acc.id]: v.facebook!.caption }));
        setHashtags((h) => ({
          ...h,
          [acc.id]: v.facebook!.hashtags.map((t) => `#${t}`).join(' '),
        }));
        if (!masterCaption) setMasterCaption(v.facebook.caption);
      }
      if (acc.platform === 'youtube' && v.youtube) {
        setCaptions((c) => ({
          ...c,
          [acc.id]: `${v.youtube!.title}\n\n${v.youtube!.description}`,
        }));
        setHashtags((h) => ({
          ...h,
          [acc.id]: v.youtube!.tags.map((t) => `#${t}`).join(' '),
        }));
      }
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setResult(null);
    try {
      if (!selected.length) throw new Error('Select at least one account');
      const effectiveCaptions = { ...captions };
      if (!customize && masterCaption.trim()) {
        for (const id of selected) effectiveCaptions[id] = masterCaption;
      }
      if (!selected.some((id) => (effectiveCaptions[id] ?? '').trim())) {
        throw new Error('Write a caption for at least one platform');
      }
      const targets = selected.map((id) => {
        const acc = accounts.find((a) => a.id === id)!;
        return {
          socialAccountId: id,
          platform: acc.platform,
          caption: effectiveCaptions[id] ?? '',
          hashtags: hashtags[id] ?? '',
          firstComment: firstComments[id] || undefined,
        };
      });
      const post = await api<CreateResult>('/posts', {
        method: 'POST',
        body: JSON.stringify({
          workspaceId: params.id,
          mediaAssetId: mediaAssetId || undefined,
          contentFormat,
          scheduledAt: scheduledAt
            ? new Date(scheduledAt).toISOString()
            : undefined,
          targets,
          submitForApproval: submitApproval,
        }),
      });
      setResult(post);
      setInfo(`Post saved · status: ${post.status}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  const previewAccount =
    selectedAccounts.find((a) => a.platform === previewPlatform) ||
    selectedAccounts[0];

  if (result) {
    return (
      <DashboardShell>
        <h1 className="font-display text-4xl font-semibold">Post ready</h1>
        <div className="mt-8 max-w-xl space-y-4 rounded-3xl bg-white/80 p-6">
          <p className="text-sm">
            Status: <strong className="capitalize">{result.status.replace('_', ' ')}</strong>
          </p>
          {result.status === 'pending_approval' && (
            <>
              <p className="text-sm text-ink/70">
                Client can approve in the portal, or use the magic link.
              </p>
              <div className="space-y-2 text-sm">
                <div className="rounded-xl bg-sand px-3 py-2 break-all">
                  <div className="text-xs uppercase text-ink/40">Client portal</div>
                  {result.links?.portalUrl}
                </div>
                {result.links?.approveUrl && (
                  <div className="rounded-xl bg-sand px-3 py-2 break-all">
                    <div className="text-xs uppercase text-ink/40">
                      Direct approve link
                    </div>
                    {result.links.approveUrl}
                  </div>
                )}
              </div>
            </>
          )}
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/calendar"
              className="rounded-full bg-tide px-4 py-2 text-sm text-white"
            >
              View calendar
            </Link>
            <Link
              href={`/workspaces/${params.id}`}
              className="rounded-full border border-ink/15 px-4 py-2 text-sm"
            >
              Workspace
            </Link>
            <button
              type="button"
              className="rounded-full border border-ink/15 px-4 py-2 text-sm"
              onClick={() => {
                setResult(null);
                setMediaAssetId('');
                setPreviewUrl('');
                setInfo('');
              }}
            >
              Compose another
            </button>
          </div>
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell>
      <div className="animate-rise space-y-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">Post Composer</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            One screen: upload → AI → platforms → preview → schedule → approval.
          </p>
        </div>

        <form
          onSubmit={onSubmit}
          className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]"
        >
          <div className="space-y-5">
            <Step n={1} title="Upload Media Asset">
              <div
                className="rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center transition-colors hover:border-teal-500"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f) void uploadMedia(f);
                }}
              >
                <div className="mb-4 flex flex-wrap justify-center gap-2">
                  {(
                    [
                      ['reel', 'Reel'],
                      ['feed', 'Feed Post'],
                      ['short', 'YouTube Short'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setFormat(id)}
                      className={`rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                        contentFormat === id
                          ? 'bg-teal-600 text-white shadow-xs'
                          : 'border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <input
                  type="file"
                  accept={
                    contentFormat === 'feed' ? 'image/*,video/*' : 'video/*'
                  }
                  className="mx-auto block text-xs font-semibold text-slate-600 dark:text-slate-300 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-teal-50 dark:file:bg-teal-950 file:text-teal-700 dark:file:text-teal-300 cursor-pointer"
                  disabled={uploading}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void uploadMedia(f);
                  }}
                />
                <p className="mt-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                  {uploading
                    ? 'Uploading media asset…'
                    : contentFormat === 'feed'
                      ? 'Drop a photo or video for IG / FB feed'
                      : contentFormat === 'short'
                        ? 'Drop a YouTube Short video'
                        : 'Drop an Instagram / Facebook Reel'}
                </p>
                {mediaAssetId && (
                  <p className="mt-2 text-xs font-bold text-teal-600 dark:text-teal-400">
                    Ready · {mediaAssetId.slice(0, 12)}…
                  </p>
                )}
                {previewUrl && mediaKind === 'video' && (
                  <video
                    src={previewUrl}
                    className="mx-auto mt-4 max-h-48 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm"
                    controls
                  />
                )}
                {previewUrl && mediaKind === 'image' && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={previewUrl}
                    alt="Upload preview"
                    className="mx-auto mt-4 max-h-48 rounded-xl border border-slate-200 dark:border-slate-800 object-contain shadow-sm"
                  />
                )}
              </div>
            </Step>

            <Step n={2} title="AI Caption Assistant">
              <textarea
                value={brief}
                onChange={(e) => setBrief(e.target.value)}
                placeholder="Brief / talking points for AI captions..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
                rows={3}
              />
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    runAssistant().catch((e) =>
                      setError(String(e.message || e)),
                    )
                  }
                  className="rounded-xl bg-teal-600 hover:bg-teal-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors"
                >
                  Run Full AI Assistant
                </button>
                <button
                  type="button"
                  onClick={() =>
                    generateAi().catch((e) => setError(String(e.message || e)))
                  }
                  className="rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors"
                >
                  Caption Variants Only
                </button>
                <Link
                  href={`/workspaces/${params.id}/brain`}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Brand Brain
                </Link>
                <Link
                  href={`/workspaces/${params.id}/repurpose`}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Repurpose
                </Link>
              </div>
              {assistant && (
                <div className="mt-4 grid gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-4 text-xs font-medium text-slate-700 dark:text-slate-200 sm:grid-cols-2">
                  <div>
                    <strong className="text-slate-900 dark:text-white">Title:</strong> {assistant.title}
                  </div>
                  <div>
                    <strong className="text-slate-900 dark:text-white">Hook:</strong> {assistant.hook}
                  </div>
                  <div>
                    <strong className="text-slate-900 dark:text-white">CTA:</strong> {assistant.cta}
                  </div>
                  <div>
                    <strong className="text-slate-900 dark:text-white">Post at:</strong> {assistant.postingTime}
                  </div>
                  <div>
                    <strong className="text-slate-900 dark:text-white">Thumbnail:</strong> {assistant.thumbnailIdea}
                  </div>
                  <div>
                    <strong className="text-slate-900 dark:text-white">Music:</strong> {assistant.musicMood || '—'}
                  </div>
                  <div>
                    <strong className="text-slate-900 dark:text-white">SEO:</strong> {assistant.seoScore} ·{' '}
                    <strong className="text-slate-900 dark:text-white">Length:</strong> {assistant.lengthScore} ·{' '}
                    <strong className="text-slate-900 dark:text-white">Emoji:</strong> {assistant.emojiCount}
                  </div>
                  <div>
                    <strong className="text-slate-900 dark:text-white">Keywords:</strong>{' '}
                    {assistant.keywords.join(', ') || '—'}
                  </div>
                </div>
              )}
              <div className="mt-3 space-y-2">
                {variants.map((v, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => applyVariant(v)}
                    className="block w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3.5 text-left text-xs transition-colors hover:border-teal-500"
                  >
                    <div className="font-bold text-slate-900 dark:text-white">Variant {i + 1}</div>
                    <div className="mt-1 line-clamp-2 text-slate-500 dark:text-slate-400">
                      {v.instagram?.caption ??
                        v.facebook?.caption ??
                        v.youtube?.title}
                    </div>
                  </button>
                ))}
              </div>
            </Step>

            <Step n={3} title="Target Social Platforms">
              <div className="space-y-3">
                <div className="space-y-2">
                  {accounts.map((a) => (
                    <label key={a.id} className="flex items-center gap-2.5 text-xs font-bold text-slate-900 dark:text-slate-100">
                      <input
                        type="checkbox"
                        checked={selected.includes(a.id)}
                        onChange={() => toggleAccount(a.id)}
                        className="rounded accent-teal-600 w-4 h-4"
                      />
                      <span className="capitalize">
                        {a.platform} · {a.displayName ?? a.id.slice(0, 6)}
                      </span>
                    </label>
                  ))}
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-2">
                    Quick Connect Additional Platforms:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(['facebook', 'youtube', 'linkedin', 'twitter', 'pinterest'] as const)
                      .filter((p) => !accounts.some((a) => a.platform === p))
                      .map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => void quickConnectStub(p)}
                          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 px-3 py-1.5 text-xs font-bold capitalize text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950 transition-colors"
                        >
                          + Add {p}
                        </button>
                      ))}
                    <Link
                      href={`/workspaces/${params.id}/accounts`}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                      Manage Social Accounts →
                    </Link>
                  </div>
                </div>
              </div>
            </Step>

            <Step n={4} title="Master Caption → Customize">
              <textarea
                value={masterCaption}
                onChange={(e) => applyMasterToAll(e.target.value)}
                placeholder="Master caption (applies to all selected social platforms)"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
                rows={4}
              />
              <label className="mt-3 flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={customize}
                  onChange={(e) => setCustomize(e.target.checked)}
                  className="rounded accent-teal-600"
                />
                Customize caption per platform
              </label>
              {customize &&
                selectedAccounts.map((acc) => (
                  <div key={acc.id} className="mt-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-4 space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400 capitalize">
                      {acc.platform}
                    </div>
                    <textarea
                      value={captions[acc.id] ?? ''}
                      onChange={(e) =>
                        setCaptions((c) => ({ ...c, [acc.id]: e.target.value }))
                      }
                      placeholder={`Custom ${acc.platform} caption...`}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
                      rows={3}
                    />
                    <input
                      value={hashtags[acc.id] ?? ''}
                      onChange={(e) =>
                        setHashtags((h) => ({ ...h, [acc.id]: e.target.value }))
                      }
                      placeholder="Hashtags / tags"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
                    />
                    {acc.platform === 'instagram' && (
                      <input
                        value={firstComments[acc.id] ?? ''}
                        onChange={(e) =>
                          setFirstComments((f) => ({
                            ...f,
                            [acc.id]: e.target.value,
                          }))
                        }
                        placeholder="First comment (optional)"
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-teal-500"
                      />
                    )}
                  </div>
                ))}
            </Step>

            <Step n={5} title="Schedule & Approval">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Schedule Time (Local)
                <input
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-teal-500"
                />
              </label>
              <label className="mt-3 flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={submitApproval}
                  onChange={(e) => setSubmitApproval(e.target.checked)}
                  className="rounded accent-teal-600"
                />
                Send to client for approval
              </label>
            </Step>

            {error && <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
            {info && <p className="text-xs font-bold text-teal-600 dark:text-teal-400">{info}</p>}

            <button
              type="submit"
              className="rounded-xl bg-teal-600 hover:bg-teal-700 px-6 py-3 text-xs font-bold text-white shadow-xs transition-colors"
            >
              Save & Send Post
            </button>
          </div>

          <aside className="space-y-4 xl:sticky xl:top-6 xl:self-start">
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
              <div className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">Platform Preview</div>
              <div className="flex flex-wrap gap-2">
                {(['instagram', 'facebook', 'youtube'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPreviewPlatform(p)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold capitalize transition-colors ${
                      previewPlatform === p
                        ? 'bg-teal-600 text-white shadow-xs'
                        : 'border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
              <PlatformPreview
                platform={previewPlatform}
                caption={
                  (previewAccount && captions[previewAccount.id]) ||
                  masterCaption
                }
                hashtags={
                  previewAccount ? hashtags[previewAccount.id] : undefined
                }
                accountName={
                  previewAccount?.displayName || previewPlatform
                }
              />
              <Link href="/calendar" className="block text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline pt-2">
                Open Calendar →
              </Link>
            </div>
          </aside>
        </form>
      </div>
    </DashboardShell>
  );
}

function Step({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
      <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center">
        <span className="mr-2.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-teal-600 text-xs font-bold text-white shadow-2xs">
          {n}
        </span>
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}
