import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Anthropic from '@anthropic-ai/sdk';
import {
  AiAssistantRequest,
  AiAssistantResponseSchema,
  AiCaptionResponseSchema,
  AiGenerateRequest,
  AiInsightsResponseSchema,
  AiRepurposeRequest,
  AiRepurposeResponseSchema,
  BrandBrain,
  BrandBrainSchema,
  UpdateBrandBrainInput,
} from '@agencyflow/shared';
import { AgencyRole, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

@Injectable()
export class AiService {
  private readonly client: Anthropic | null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly workspaces: WorkspacesService,
    private readonly config: ConfigService,
  ) {
    const key = this.config.get<string>('ANTHROPIC_API_KEY');
    this.client = key ? new Anthropic({ apiKey: key }) : null;
  }

  private assertRateLimit(userId: string) {
    const now = Date.now();
    const bucket = rateBuckets.get(userId);
    if (!bucket || bucket.resetAt < now) {
      rateBuckets.set(userId, { count: 1, resetAt: now + 60 * 60_000 });
      return;
    }
    if (bucket.count >= 40) {
      throw new HttpException(
        'AI rate limit exceeded (40/hour)',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    bucket.count += 1;
  }

  private model() {
    return (
      this.config.get<string>('ANTHROPIC_MODEL') ?? 'claude-sonnet-4-20250514'
    );
  }

  private parseBrain(raw: unknown): BrandBrain {
    return BrandBrainSchema.parse(raw ?? {});
  }

  private brainPrompt(
    workspace: {
      brandVoice: string | null;
      tone: string | null;
      competitors: string | null;
      industry: string | null;
      brandBrainJson: unknown;
    },
  ) {
    const brain = this.parseBrain(workspace.brandBrainJson);
    return [
      `Brand voice: ${workspace.brandVoice ?? 'professional, clear, engaging'}`,
      `Tone: ${workspace.tone ?? 'friendly'}`,
      `Industry: ${workspace.industry ?? 'general'}`,
      `Audience: ${brain.audience || 'general social audience'}`,
      `Products: ${brain.products || 'n/a'}`,
      `Emoji style: ${brain.emojiStyle}`,
      `CTA style: ${brain.ctaStyle}`,
      `Hook style: ${brain.hookStyle}`,
      `Hashtag style: ${brain.hashtagStyle}`,
      `Words to avoid: ${brain.wordsToAvoid.join(', ') || 'none'}`,
      `Competitors: ${workspace.competitors ?? 'n/a'}`,
      `Posting notes: ${brain.postingNotes || 'n/a'}`,
      'Never invent illegal claims. Follow brand brain strictly.',
    ].join('\n');
  }

  private async callJson<T>(
    prompt: string,
    schema: { parse: (v: unknown) => T },
    fallback: () => T,
  ): Promise<T> {
    if (!this.client) return fallback();
    const message = await this.client.messages.create({
      model: this.model(),
      max_tokens: 3500,
      messages: [{ role: 'user', content: prompt }],
    });
    const text = message.content
      .filter((b) => b.type === 'text')
      .map((b) => (b as { type: 'text'; text: string }).text)
      .join('\n');
    const jsonStart = text.indexOf('{');
    const jsonEnd = text.lastIndexOf('}');
    const raw = JSON.parse(text.slice(jsonStart, jsonEnd + 1));
    return schema.parse(raw);
  }

  async getBrain(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    workspaceId: string,
  ) {
    const workspace = await this.workspaces.assertAccess(
      agencyId,
      workspaceId,
      userId,
      role,
    );
    return {
      brandVoice: workspace.brandVoice,
      tone: workspace.tone,
      competitors: workspace.competitors,
      industry: workspace.industry,
      brain: this.parseBrain(workspace.brandBrainJson),
    };
  }

  async updateBrain(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    workspaceId: string,
    input: UpdateBrandBrainInput,
  ) {
    const workspace = await this.workspaces.assertAccess(
      agencyId,
      workspaceId,
      userId,
      role,
    );
    const current = this.parseBrain(workspace.brandBrainJson);
    const next = BrandBrainSchema.parse({
      ...current,
      ...Object.fromEntries(
        Object.entries(input).filter(
          ([k]) =>
            ![
              'brandVoice',
              'tone',
              'competitors',
            ].includes(k),
        ),
      ),
    });
    return this.prisma.workspace.update({
      where: { id: workspaceId },
      data: {
        brandBrainJson: next as unknown as Prisma.InputJsonValue,
        ...(input.brandVoice !== undefined
          ? { brandVoice: input.brandVoice }
          : {}),
        ...(input.tone !== undefined ? { tone: input.tone } : {}),
        ...(input.competitors !== undefined
          ? { competitors: input.competitors }
          : {}),
      },
      select: {
        id: true,
        brandVoice: true,
        tone: true,
        competitors: true,
        brandBrainJson: true,
      },
    });
  }

  async generate(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    input: AiGenerateRequest,
  ) {
    this.assertRateLimit(userId);
    const workspace = await this.workspaces.assertAccess(
      agencyId,
      input.workspaceId,
      userId,
      role,
    );

    const prompt = [
      'Generate 3 short-form social caption variants as JSON.',
      this.brainPrompt(workspace),
      `Brief: ${input.brief}`,
      `Platforms: ${input.platforms.join(', ')}`,
      'Return ONLY JSON matching: {"variants":[{"instagram":{"caption":"","hashtags":[],"firstComment":""},"facebook":{"caption":"","hashtags":[]},"youtube":{"title":"","description":"","tags":[]}}]}',
    ].join('\n');

    const generation = await this.prisma.aiGeneration.create({
      data: {
        postId: input.postId,
        workspaceId: input.workspaceId,
        prompt,
        model: this.model(),
        status: 'pending',
      },
    });

    const parsed = await this.callJson(
      prompt,
      AiCaptionResponseSchema,
      () =>
        AiCaptionResponseSchema.parse({
          variants: [1, 2, 3].map((n) => ({
            instagram: {
              caption: `${input.brief} — IG variant ${n}`,
              hashtags: ['reels', 'agencyflow'],
              firstComment: 'Link in bio',
            },
            facebook: {
              caption: `${input.brief} — FB variant ${n}`,
              hashtags: ['reels'],
            },
            youtube: {
              title: `Short #${n}: ${input.brief.slice(0, 60)}`,
              description: `${input.brief}\n\n#Shorts`,
              tags: ['shorts', 'agencyflow'],
            },
          })),
        }),
    );

    await this.prisma.aiGeneration.update({
      where: { id: generation.id },
      data: {
        outputJson: parsed as unknown as object,
        status: 'completed',
      },
    });

    if (input.postId) {
      await this.prisma.post.update({
        where: { id: input.postId },
        data: { aiGenerated: true },
      });
    }

    return { generationId: generation.id, ...parsed };
  }

  async assistant(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    input: AiAssistantRequest,
  ) {
    this.assertRateLimit(userId);
    const workspace = await this.workspaces.assertAccess(
      agencyId,
      input.workspaceId,
      userId,
      role,
    );

    const prompt = [
      'You are an agency social AI assistant. Return ONLY JSON.',
      this.brainPrompt(workspace),
      `Brief: ${input.brief}`,
      `Media type: ${input.mediaType}`,
      `Platforms: ${input.platforms.join(', ')}`,
      'Schema: {"title":"","caption":"","hashtags":[],"postingTime":"Weekday 9:00 local","thumbnailIdea":"","platforms":[],"category":"","musicMood":"","hook":"","cta":"","keywords":[],"emojiCount":0,"lengthScore":0,"seoScore":0,"platformCaptions":{"instagram":{"caption":"","hashtags":[],"firstComment":""},"facebook":{"caption":"","hashtags":[]},"youtube":{"title":"","description":"","tags":[]}}}',
      'Scores 0-100. Follow brand brain. Human will edit before publish.',
    ].join('\n');

    const generation = await this.prisma.aiGeneration.create({
      data: {
        workspaceId: input.workspaceId,
        prompt,
        model: this.model(),
        status: 'pending',
      },
    });

    const parsed = await this.callJson(
      prompt,
      AiAssistantResponseSchema,
      () => {
        const title = input.brief.slice(0, 70);
        return AiAssistantResponseSchema.parse({
          title,
          caption: `${input.brief}\n\nSave this for later.`,
          hashtags: ['reels', 'shortform', 'agencyflow'],
          postingTime: 'Tue/Thu 9:00–11:00 local',
          thumbnailIdea: 'Bold text hook + face close-up, high contrast',
          platforms: input.platforms,
          category: input.mediaType,
          musicMood: 'upbeat trending audio',
          hook: input.brief.split(/[.!?]/)[0] || input.brief,
          cta: 'Comment “guide” and we will DM you',
          keywords: input.brief
            .toLowerCase()
            .split(/\W+/)
            .filter((w) => w.length > 4)
            .slice(0, 6),
          emojiCount: 2,
          lengthScore: 78,
          seoScore: 72,
          platformCaptions: {
            instagram: {
              caption: `${input.brief}\n\n✨ Save + share`,
              hashtags: ['reels', 'agencyflow'],
              firstComment: 'Link in bio',
            },
            facebook: {
              caption: `${input.brief}\n\nWhat do you think?`,
              hashtags: ['reels'],
            },
            youtube: {
              title: title,
              description: `${input.brief}\n\n#Shorts`,
              tags: ['shorts', 'tips'],
            },
          },
        });
      },
    );

    await this.prisma.aiGeneration.update({
      where: { id: generation.id },
      data: {
        outputJson: parsed as unknown as object,
        status: 'completed',
      },
    });

    return { generationId: generation.id, ...parsed };
  }

  async repurpose(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    input: AiRepurposeRequest,
  ) {
    this.assertRateLimit(userId);
    const workspace = await this.workspaces.assertAccess(
      agencyId,
      input.workspaceId,
      userId,
      role,
    );

    const prompt = [
      'Repurpose the source into multi-format content. Return ONLY JSON.',
      this.brainPrompt(workspace),
      `Source type: ${input.sourceType}`,
      `Source:\n${input.source}`,
      'Schema keys: instagramReel{caption,hashtags}, facebookReel{caption,hashtags}, linkedinPost{caption}, twitterThread[string], blogOutline{title,sections[]}, newsletter{subject,body}, pinterestPin{title,description}, shortCaption, longCaption, email{subject,body}, youtube{title,description,tags}',
    ].join('\n');

    const generation = await this.prisma.aiGeneration.create({
      data: {
        workspaceId: input.workspaceId,
        prompt,
        model: this.model(),
        status: 'pending',
      },
    });

    const parsed = await this.callJson(
      prompt,
      AiRepurposeResponseSchema,
      () =>
        AiRepurposeResponseSchema.parse({
          instagramReel: {
            caption: `${input.source.slice(0, 180)} 🎬`,
            hashtags: ['reels', 'repost'],
          },
          facebookReel: {
            caption: `${input.source.slice(0, 280)}\n\nThoughts?`,
            hashtags: ['video'],
          },
          linkedinPost: {
            caption: `Insight:\n\n${input.source.slice(0, 400)}\n\nWhat's your take?`,
          },
          twitterThread: [
            input.source.slice(0, 240),
            'Key takeaway in reply 👇',
            'Follow for more.',
          ],
          blogOutline: {
            title: `Deep dive: ${input.source.slice(0, 60)}`,
            sections: ['Hook', 'Problem', 'Solution', 'CTA'],
          },
          newsletter: {
            subject: `This week: ${input.source.slice(0, 40)}`,
            body: input.source.slice(0, 600),
          },
          pinterestPin: {
            title: input.source.slice(0, 50),
            description: input.source.slice(0, 160),
          },
          shortCaption: input.source.slice(0, 120),
          longCaption: input.source.slice(0, 800),
          email: {
            subject: `Quick tip: ${input.source.slice(0, 40)}`,
            body: input.source.slice(0, 500),
          },
          youtube: {
            title: input.source.slice(0, 70),
            description: `${input.source}\n\n#Shorts`,
            tags: ['shorts', 'tips'],
          },
        }),
    );

    await this.prisma.aiGeneration.update({
      where: { id: generation.id },
      data: {
        outputJson: parsed as unknown as object,
        status: 'completed',
      },
    });

    return { generationId: generation.id, ...parsed };
  }

  async insights(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    workspaceId: string,
  ) {
    await this.workspaces.assertAccess(agencyId, workspaceId, userId, role);

    const targets = await this.prisma.postPlatformTarget.findMany({
      where: { post: { workspaceId }, publishStatus: 'published' },
      include: {
        analytics: { orderBy: { capturedAt: 'desc' }, take: 1 },
        post: { select: { id: true, scheduledAt: true } },
      },
      take: 50,
    });

    const scored = targets.map((t) => {
      const a = t.analytics[0];
      const score =
        (a?.views ?? 0) * 0.4 +
        (a?.likes ?? 0) * 2 +
        (a?.comments ?? 0) * 3 +
        (a?.shares ?? 0) * 4;
      const hour = t.post.scheduledAt?.getHours();
      return {
        postId: t.post.id,
        platform: t.platform,
        caption: t.caption.slice(0, 80),
        hashtags: t.hashtags,
        score,
        hour,
      };
    });
    scored.sort((a, b) => b.score - a.score);

    const top = scored.slice(0, 3).map((s) => ({
      postId: s.postId,
      label: `${s.platform}: ${s.caption || 'Untitled'}`,
      score: Math.round(s.score),
      why: 'Highest engagement-weighted score in recent publishes',
    }));
    const worst = [...scored]
      .reverse()
      .slice(0, 3)
      .map((s) => ({
        postId: s.postId,
        label: `${s.platform}: ${s.caption || 'Untitled'}`,
        score: Math.round(s.score),
        why: 'Lowest relative engagement — tighten hook or posting time',
      }));

    const hourBuckets = new Map<number, number>();
    for (const s of scored) {
      if (s.hour === undefined || s.hour === null) continue;
      hourBuckets.set(s.hour, (hourBuckets.get(s.hour) ?? 0) + s.score);
    }
    const bestHours = [...hourBuckets.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);

    const tagCounts = new Map<string, number>();
    for (const s of scored.slice(0, 10)) {
      for (const tag of s.hashtags.split(/\s+/).filter(Boolean)) {
        tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
      }
    }
    const bestHashtags = [...tagCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([t]) => t.replace(/^#/, ''));

    const fallback = AiInsightsResponseSchema.parse({
      bestPostingTimes: bestHours.length
        ? bestHours.map(([h]) => ({
            day: 'Weekdays',
            hour: `${String(h).padStart(2, '0')}:00`,
            reason: 'Highest historical engagement for this client',
          }))
        : [
            {
              day: 'Tue',
              hour: '09:00',
              reason: 'Typical B2C peak (insufficient published data yet)',
            },
            {
              day: 'Thu',
              hour: '11:00',
              reason: 'Secondary engagement window',
            },
          ],
      bestHashtags: bestHashtags.length
        ? bestHashtags
        : ['reels', 'tips', 'behindthescenes'],
      bestCaptionTraits: [
        'Hook in first line',
        'Clear CTA',
        'Under 150 words for Reels',
      ],
      topContent: top.length
        ? top
        : [
            {
              postId: 'n/a',
              label: 'Publish more to unlock rankings',
              score: 0,
              why: 'Need published posts with analytics',
            },
          ],
      worstContent: worst.length ? worst : [],
      recommendations: [
        'Lead with a curiosity hook in the first 1–2 seconds / first line',
        'Reuse winning hashtag clusters from top posts',
        'Batch-schedule at recommended times via Bulk schedule',
        'Repurpose top Reel into LinkedIn + newsletter this week',
      ],
      summary: scored.length
        ? `Analyzed ${scored.length} published platform targets. Double down on top hooks and posting windows.`
        : 'Not enough published analytics yet — recommendations use brand-safe defaults until data accumulates.',
    });

    return fallback;
  }
}
