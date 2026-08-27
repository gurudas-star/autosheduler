'use client';

type Platform = 'instagram' | 'facebook' | 'youtube';

export function PlatformPreview({
  platform,
  caption,
  hashtags,
  accountName,
}: {
  platform: Platform;
  caption: string;
  hashtags?: string;
  accountName?: string;
}) {
  const body = [caption, hashtags].filter(Boolean).join('\n\n');
  const name = accountName || platform;

  if (platform === 'instagram') {
    return (
      <div className="overflow-hidden rounded-2xl border border-ink/10 bg-[#FAFAFA]">
        <div className="flex items-center gap-2 border-b border-ink/5 px-3 py-2">
          <div className="h-7 w-7 rounded-full bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF]" />
          <div className="text-xs font-semibold">{name}</div>
        </div>
        <div className="aspect-[4/5] bg-ink/10" />
        <div className="space-y-1 px-3 py-2 text-xs">
          <div className="font-semibold">{name}</div>
          <p className="whitespace-pre-wrap text-ink/80 line-clamp-6">
            {body || 'Caption preview…'}
          </p>
        </div>
      </div>
    );
  }

  if (platform === 'facebook') {
    return (
      <div className="overflow-hidden rounded-2xl border border-ink/10 bg-white">
        <div className="flex items-center gap-2 px-3 py-2">
          <div className="h-8 w-8 rounded-full bg-[#1877F2]" />
          <div>
            <div className="text-xs font-semibold">{name}</div>
            <div className="text-[10px] text-ink/40">Just now · Public</div>
          </div>
        </div>
        <p className="whitespace-pre-wrap px-3 pb-2 text-xs text-ink/80 line-clamp-5">
          {body || 'Caption preview…'}
        </p>
        <div className="aspect-video bg-ink/10" />
        <div className="flex justify-around border-t border-ink/5 py-2 text-[10px] text-ink/50">
          <span>Like</span>
          <span>Comment</span>
          <span>Share</span>
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-ink/10 bg-[#0F0F0F] text-white">
      <div className="aspect-video bg-white/10" />
      <div className="space-y-1 px-3 py-2 text-xs">
        <div className="line-clamp-2 font-semibold">
          {caption.split('\n')[0] || 'YouTube title'}
        </div>
        <div className="text-[10px] text-white/50">{name} · Shorts</div>
        <p className="line-clamp-3 text-white/70">
          {caption.split('\n').slice(1).join('\n') || hashtags || 'Description…'}
        </p>
      </div>
    </div>
  );
}
