/**
 * LinkedIn Publishing API stub — Phase 6.
 * Logs intent and returns a fake platform post id.
 * Swap for real LinkedIn UGC Posts API when credentials exist.
 */
export async function publishLinkedIn(input: {
  accessToken: string;
  externalAccountId: string;
  caption: string;
  mediaUrl?: string;
}): Promise<{ platformPostId: string; permalink: string }> {
  const isStub =
    !input.accessToken ||
    input.accessToken.startsWith('stub-token') ||
    process.env.LINKEDIN_PUBLISH_STUB === 'true';

  if (!isStub && process.env.LINKEDIN_CLIENT_ID) {
    // Real adapter reserved for later — fall through to stub until implemented.
    console.log(
      '[linkedin] real publish not implemented; using stub for',
      input.externalAccountId,
    );
  }

  const platformPostId = `li_stub_${Date.now()}`;
  console.log(
    `[linkedin:stub] account=${input.externalAccountId} captionLen=${input.caption.length} media=${input.mediaUrl ? 'yes' : 'no'} id=${platformPostId}`,
  );

  return {
    platformPostId,
    permalink: `https://www.linkedin.com/feed/update/${platformPostId}`,
  };
}
