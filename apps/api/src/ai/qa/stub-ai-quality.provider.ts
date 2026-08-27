import { Injectable } from '@nestjs/common';
import { AiQaResult, AiQaResultSchema } from '@agencyflow/shared';
import {
  AiQualityContext,
  AiQualityProvider,
} from './ai-quality.types';

/**
 * Deterministic local QA — used when VLLM is not configured or fails.
 */
@Injectable()
export class StubAiQualityProvider implements AiQualityProvider {
  readonly name = 'stub';

  async review(ctx: AiQualityContext): Promise<AiQaResult> {
    const issues: AiQaResult['issues'] = [];
    const caption = (ctx.caption || ctx.copy || '').trim();
    const hashtags = ctx.hashtags.trim();

    if (!caption) {
      issues.push({
        code: 'missing_caption',
        severity: 'error',
        message: 'Caption/copy is empty',
        field: 'caption',
        suggestion: 'Add a clear caption before publishing',
      });
    } else if (caption.length < 20) {
      issues.push({
        code: 'caption_short',
        severity: 'warning',
        message: 'Caption is very short (< 20 chars)',
        field: 'caption',
        suggestion: 'Expand with a hook and CTA',
      });
    }

    if (caption.length > 2200) {
      issues.push({
        code: 'caption_long',
        severity: 'warning',
        message: 'Caption exceeds typical Instagram limit (~2200)',
        field: 'caption',
      });
    }

    if (!hashtags) {
      issues.push({
        code: 'missing_hashtags',
        severity: 'info',
        message: 'No hashtags provided',
        field: 'hashtags',
        suggestion: 'Add 3–8 relevant hashtags',
      });
    } else {
      const tags = hashtags.split(/[\s,]+/).filter(Boolean);
      if (tags.length > 30) {
        issues.push({
          code: 'too_many_hashtags',
          severity: 'warning',
          message: `Too many hashtags (${tags.length})`,
          field: 'hashtags',
        });
      }
    }

    if (!ctx.cta?.trim()) {
      issues.push({
        code: 'missing_cta',
        severity: 'info',
        message: 'No CTA set',
        field: 'cta',
        suggestion: 'Add a clear call to action',
      });
    }

    if (ctx.platform === 'youtube' && !ctx.creativeMimeType?.startsWith('video/')) {
      issues.push({
        code: 'youtube_needs_video',
        severity: 'error',
        message: 'YouTube content typically requires video creative',
        field: 'creative',
      });
    }

    if (
      (ctx.platform === 'instagram' || ctx.platform === 'facebook') &&
      !ctx.creativeFileName &&
      !ctx.creativeMimeType
    ) {
      issues.push({
        code: 'missing_creative',
        severity: 'warning',
        message: 'No creative asset attached',
        field: 'creative',
      });
    }

    const errorCount = issues.filter(
      (i) => i.severity === 'error' || i.severity === 'critical',
    ).length;
    const warnCount = issues.filter((i) => i.severity === 'warning').length;
    const score = Math.max(0, 100 - errorCount * 25 - warnCount * 10 - (issues.length - errorCount - warnCount) * 3);
    const passed = errorCount === 0 && score >= 60;

    return AiQaResultSchema.parse({
      score,
      summary: passed
        ? `Stub QA passed with score ${score}`
        : `Stub QA found ${issues.length} issue(s); score ${score}`,
      passed,
      issues,
    });
  }
}
