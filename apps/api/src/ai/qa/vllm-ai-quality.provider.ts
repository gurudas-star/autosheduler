import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiQaResult, AiQaResultSchema } from '@agencyflow/shared';
import {
  AiQualityContext,
  AiQualityProvider,
} from './ai-quality.types';

/**
 * OpenAI-compatible chat client for vLLM (and similar) endpoints.
 * Default base: https://cloudapi.123ivr.in/vllm
 */
@Injectable()
export class VllmAiQualityProvider implements AiQualityProvider {
  readonly name = 'vllm';
  private readonly logger = new Logger(VllmAiQualityProvider.name);

  constructor(private readonly config: ConfigService) {}

  isConfigured(): boolean {
    const base = this.baseUrl();
    const model =
      this.config.get<string>('VLLM_MODEL')?.trim() || 'sarvam-m';
    // Key optional — some private cloud vLLM endpoints are open on the LAN/VPN
    return Boolean(base && model);
  }

  private baseUrl() {
    const raw =
      this.config.get<string>('VLLM_BASE_URL')?.trim() ||
      'https://cloudapi.123ivr.in/vllm';
    return raw.replace(/\/+$/, '');
  }

  private chatUrl() {
    const base = this.baseUrl();
    if (base.endsWith('/v1')) return `${base}/chat/completions`;
    if (base.includes('/v1/')) return `${base.replace(/\/+$/, '')}/chat/completions`;
    return `${base}/v1/chat/completions`;
  }

  async review(ctx: AiQualityContext): Promise<AiQaResult> {
    const apiKey = this.config.get<string>('VLLM_API_KEY')?.trim();
    const model =
      this.config.get<string>('VLLM_MODEL')?.trim() || 'sarvam-m';
    const prompt = this.buildPrompt(ctx);

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const res = await fetch(this.chatUrl(), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          {
            role: 'system',
            content:
              'You are a social content QA reviewer for an agency. Reply with ONLY valid JSON matching the schema. No markdown.',
          },
          { role: 'user', content: prompt },
        ],
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      this.logger.warn(`vLLM QA HTTP ${res.status}: ${body.slice(0, 300)}`);
      throw new Error(`vLLM QA failed (${res.status})`);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content ?? '';
    return this.parseResult(text);
  }

  private buildPrompt(ctx: AiQualityContext) {
    return [
      'Review this social content. Return JSON:',
      '{"score":0-100,"summary":"...","passed":true|false,"issues":[{"code":"...","severity":"info|warning|error|critical","message":"...","field":"...","suggestion":"..."}]}',
      '',
      `Title: ${ctx.title}`,
      `Topic: ${ctx.topic ?? ''}`,
      `Platform: ${ctx.platform ?? ''}`,
      `Type: ${ctx.contentType ?? ''}`,
      `Brand voice: ${ctx.brandVoice ?? ''}`,
      `Tone: ${ctx.tone ?? ''}`,
      `Industry: ${ctx.industry ?? ''}`,
      `Caption: ${ctx.caption}`,
      `Description: ${ctx.description}`,
      `Copy: ${ctx.copy}`,
      `CTA: ${ctx.cta}`,
      `Hashtags: ${ctx.hashtags}`,
      `Creative file: ${ctx.creativeFileName ?? 'none'} (${ctx.creativeMimeType ?? 'n/a'})`,
      '',
      'Check brand fit, clarity, CTA, hashtags, platform fit, tone, and missing creative.',
    ].join('\n');
  }

  private parseResult(text: string): AiQaResult {
    let cleaned = text.trim();
    // Models often wrap JSON in ```json ... ```
    cleaned = cleaned
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start < 0 || end < start) {
      throw new Error('vLLM response did not contain JSON object');
    }
    const raw = JSON.parse(cleaned.slice(start, end + 1));
    return AiQaResultSchema.parse(raw);
  }
}
