export type YouTubePublishInput = {
  accessToken: string;
  videoUrl: string;
  title: string;
  description: string;
};

export type PublishResult = {
  platformPostId: string;
  permalink: string;
  stub: boolean;
};

/** Resumable Shorts upload per docs/03-social-api-integration.md */
export async function publishYouTubeShort(
  input: YouTubePublishInput,
): Promise<PublishResult> {
  if (input.accessToken.startsWith('stub-')) {
    return {
      platformPostId: `stub_yt_${Date.now()}`,
      permalink: `https://youtube.com/shorts/stub_${Date.now()}`,
      stub: true,
    };
  }

  const metadata = {
    snippet: {
      title: input.title.slice(0, 100),
      description: `${input.description}\n\n#Shorts`,
      categoryId: '22',
    },
    status: {
      privacyStatus: 'public',
      selfDeclaredMadeForKids: false,
    },
  };

  const init = await fetch(
    'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${input.accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': 'video/mp4',
      },
      body: JSON.stringify(metadata),
    },
  );
  const location = init.headers.get('location');
  if (!location) {
    const err = await init.text();
    throw new Error(`YouTube resumable init failed: ${err}`);
  }

  const videoRes = await fetch(input.videoUrl);
  if (!videoRes.ok) {
    throw new Error('Failed to download video for YouTube upload');
  }
  const bytes = Buffer.from(await videoRes.arrayBuffer());

  const upload = await fetch(location, {
    method: 'PUT',
    headers: {
      'Content-Type': 'video/mp4',
      'Content-Length': String(bytes.length),
    },
    body: bytes,
  });
  const uploaded = (await upload.json()) as {
    id?: string;
    error?: { message: string };
  };
  if (!uploaded.id) {
    throw new Error(uploaded.error?.message ?? 'YouTube upload failed');
  }
  return {
    platformPostId: uploaded.id,
    permalink: `https://youtube.com/shorts/${uploaded.id}`,
    stub: false,
  };
}
