export type MetaPublishInput = {
  accessToken: string;
  externalAccountId: string;
  platform: 'instagram' | 'facebook';
  mediaUrl: string;
  caption: string;
  /** reel = Reels; feed = timeline photo/video */
  contentFormat: 'reel' | 'feed';
  /** image | video — from media mime/type */
  mediaKind: 'image' | 'video';
};

export type PublishResult = {
  platformPostId: string;
  permalink: string;
  stub: boolean;
};

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

async function pollIgContainer(containerId: string, accessToken: string) {
  let status = 'IN_PROGRESS';
  for (let i = 0; i < 30 && status !== 'FINISHED'; i++) {
    await sleep(5000);
    const poll = await fetch(
      `https://graph.facebook.com/v21.0/${containerId}?fields=status_code&access_token=${accessToken}`,
    );
    const pollJson = (await poll.json()) as { status_code?: string };
    status = pollJson.status_code ?? 'IN_PROGRESS';
    if (status === 'ERROR') {
      throw new Error('Instagram media container processing failed');
    }
  }
  if (status !== 'FINISHED') {
    throw new Error('Instagram media container processing timed out');
  }
}

async function publishIgContainer(
  igUserId: string,
  creationId: string,
  accessToken: string,
  permalinkHint: 'reel' | 'p',
): Promise<PublishResult> {
  const pub = await fetch(
    `https://graph.facebook.com/v21.0/${igUserId}/media_publish`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        creation_id: creationId,
        access_token: accessToken,
      }),
    },
  );
  const pubJson = (await pub.json()) as {
    id?: string;
    error?: { message: string };
  };
  if (!pubJson.id) {
    throw new Error(pubJson.error?.message ?? 'IG publish failed');
  }
  return {
    platformPostId: pubJson.id,
    permalink:
      permalinkHint === 'reel'
        ? `https://www.instagram.com/reel/${pubJson.id}/`
        : `https://www.instagram.com/p/${pubJson.id}/`,
    stub: false,
  };
}

/** Instagram / Facebook Reels or Feed posts */
export async function publishMeta(
  input: MetaPublishInput,
): Promise<PublishResult> {
  if (input.accessToken.startsWith('stub-')) {
    return {
      platformPostId: `stub_${input.platform}_${input.contentFormat}_${Date.now()}`,
      permalink: `https://example.com/${input.platform}/${input.contentFormat}/stub`,
      stub: true,
    };
  }

  if (input.platform === 'instagram') {
    return publishInstagram(input);
  }
  return publishFacebook(input);
}

/** @deprecated use publishMeta */
export async function publishMetaReel(
  input: Omit<MetaPublishInput, 'contentFormat' | 'mediaKind' | 'mediaUrl'> & {
    videoUrl: string;
  },
): Promise<PublishResult> {
  return publishMeta({
    accessToken: input.accessToken,
    externalAccountId: input.externalAccountId,
    platform: input.platform,
    mediaUrl: input.videoUrl,
    caption: input.caption,
    contentFormat: 'reel',
    mediaKind: 'video',
  });
}

async function publishInstagram(
  input: MetaPublishInput,
): Promise<PublishResult> {
  const body: Record<string, unknown> = {
    caption: input.caption,
    access_token: input.accessToken,
  };

  if (input.contentFormat === 'reel') {
    if (input.mediaKind !== 'video') {
      throw new Error('Instagram Reels require a video');
    }
    body.media_type = 'REELS';
    body.video_url = input.mediaUrl;
  } else if (input.mediaKind === 'image') {
    // Feed photo
    body.image_url = input.mediaUrl;
  } else {
    // Feed video (not a Reel)
    body.media_type = 'VIDEO';
    body.video_url = input.mediaUrl;
  }

  const createRes = await fetch(
    `https://graph.facebook.com/v21.0/${input.externalAccountId}/media`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  );
  const createJson = (await createRes.json()) as {
    id?: string;
    error?: { message: string };
  };
  if (!createJson.id) {
    throw new Error(createJson.error?.message ?? 'Failed to create IG container');
  }

  // Photos often ready immediately; still poll for video/reel
  if (input.mediaKind === 'video' || input.contentFormat === 'reel') {
    await pollIgContainer(createJson.id, input.accessToken);
  }

  return publishIgContainer(
    input.externalAccountId,
    createJson.id,
    input.accessToken,
    input.contentFormat === 'reel' ? 'reel' : 'p',
  );
}

async function publishFacebook(
  input: MetaPublishInput,
): Promise<PublishResult> {
  if (input.contentFormat === 'reel') {
    const fb = await fetch(
      `https://graph.facebook.com/v21.0/${input.externalAccountId}/video_reels`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          upload_phase: 'finish',
          video_state: 'PUBLISHED',
          description: input.caption,
          access_token: input.accessToken,
          file_url: input.mediaUrl,
        }),
      },
    );
    const fbJson = (await fb.json()) as {
      id?: string;
      post_id?: string;
      error?: { message: string };
    };
    const id = fbJson.post_id ?? fbJson.id;
    if (!id) {
      throw new Error(fbJson.error?.message ?? 'Facebook Reel publish failed');
    }
    return {
      platformPostId: id,
      permalink: `https://www.facebook.com/${id}`,
      stub: false,
    };
  }

  // Feed post
  if (input.mediaKind === 'image') {
    const photo = await fetch(
      `https://graph.facebook.com/v21.0/${input.externalAccountId}/photos`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: input.mediaUrl,
          caption: input.caption,
          access_token: input.accessToken,
        }),
      },
    );
    const photoJson = (await photo.json()) as {
      id?: string;
      post_id?: string;
      error?: { message: string };
    };
    const id = photoJson.post_id ?? photoJson.id;
    if (!id) {
      throw new Error(photoJson.error?.message ?? 'Facebook photo publish failed');
    }
    return {
      platformPostId: id,
      permalink: `https://www.facebook.com/${id}`,
      stub: false,
    };
  }

  const video = await fetch(
    `https://graph.facebook.com/v21.0/${input.externalAccountId}/videos`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        file_url: input.mediaUrl,
        description: input.caption,
        access_token: input.accessToken,
      }),
    },
  );
  const videoJson = (await video.json()) as {
    id?: string;
    error?: { message: string };
  };
  if (!videoJson.id) {
    throw new Error(videoJson.error?.message ?? 'Facebook video publish failed');
  }
  return {
    platformPostId: videoJson.id,
    permalink: `https://www.facebook.com/${videoJson.id}`,
    stub: false,
  };
}
