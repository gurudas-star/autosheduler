/**
 * Ensures client-facing comment payloads never include internal visibility.
 */
export function assertClientSafeComments(
  comments: Array<{ visibility?: string }>,
): void {
  for (const c of comments) {
    if (c.visibility && c.visibility !== 'client') {
      throw new Error('Internal comment leaked to client payload');
    }
  }
}

describe('client comment DTO safety (Phase 4)', () => {
  it('allows client-only comments', () => {
    expect(() =>
      assertClientSafeComments([
        { visibility: 'client' },
        { visibility: 'client' },
      ]),
    ).not.toThrow();
  });

  it('rejects internal visibility', () => {
    expect(() =>
      assertClientSafeComments([
        { visibility: 'client' },
        { visibility: 'internal' },
      ]),
    ).toThrow(/leaked/);
  });
});
