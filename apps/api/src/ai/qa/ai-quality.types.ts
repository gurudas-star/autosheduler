import { AiQaResult } from '@agencyflow/shared';

export type AiQualityContext = {
  title: string;
  topic?: string | null;
  platform?: string | null;
  contentType?: string | null;
  caption: string;
  description: string;
  copy: string;
  cta: string;
  hashtags: string;
  creativeFileName?: string | null;
  creativeMimeType?: string | null;
  brandVoice?: string | null;
  tone?: string | null;
  industry?: string | null;
};

export interface AiQualityProvider {
  readonly name: string;
  review(ctx: AiQualityContext): Promise<AiQaResult>;
}
