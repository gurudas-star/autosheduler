import { StubAiQualityProvider } from './stub-ai-quality.provider';

describe('StubAiQualityProvider', () => {
  const provider = new StubAiQualityProvider();

  it('flags missing caption as error', async () => {
    const result = await provider.review({
      title: 'Test',
      caption: '',
      description: '',
      copy: '',
      cta: '',
      hashtags: '',
    });
    expect(result.passed).toBe(false);
    expect(result.issues.some((i) => i.code === 'missing_caption')).toBe(true);
  });

  it('passes strong caption', async () => {
    const result = await provider.review({
      title: 'Launch',
      caption:
        'Excited to announce our new product — built for teams who ship fast.',
      description: '',
      copy: '',
      cta: 'Learn more',
      hashtags: '#product #launch',
      platform: 'linkedin',
      creativeFileName: 'hero.png',
      creativeMimeType: 'image/png',
    });
    expect(result.score).toBeGreaterThanOrEqual(60);
    expect(result.passed).toBe(true);
  });
});
