import { backoffMs, shouldRetryPublish } from './publish';

describe('publish retry logic', () => {
  it('retries until max attempts', () => {
    expect(shouldRetryPublish(1)).toBe(true);
    expect(shouldRetryPublish(2)).toBe(true);
    expect(shouldRetryPublish(3)).toBe(false);
    expect(shouldRetryPublish(4, 5)).toBe(true);
  });

  it('computes exponential backoff', () => {
    expect(backoffMs(1, 1000)).toBe(1000);
    expect(backoffMs(2, 1000)).toBe(2000);
    expect(backoffMs(3, 1000)).toBe(4000);
  });
});
