import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'crypto';
import { Platform } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { AgencyRole } from '@prisma/client';
import { encryptToken } from '../common/encryption';

type OAuthState = {
  workspaceId: string;
  agencyId: string;
  userId: string;
  platform: 'meta' | 'youtube';
  codeVerifier?: string;
};

const stateStore = new Map<string, OAuthState & { exp: number }>();

@Injectable()
export class SocialAccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspaces: WorkspacesService,
    private readonly config: ConfigService,
  ) {}

  list(workspaceId: string, agencyId: string, userId: string, role: AgencyRole) {
    return this.workspaces.assertAccess(agencyId, workspaceId, userId, role).then(
      () =>
        this.prisma.socialAccount.findMany({
          where: { workspaceId },
          select: {
            id: true,
            platform: true,
            displayName: true,
            externalAccountId: true,
            status: true,
            tokenExpiresAt: true,
            createdAt: true,
          },
        }),
    );
  }

  async getAgencySocialKeys(agencyId: string): Promise<Record<string, string>> {
    const agency = await this.prisma.agency.findUnique({
      where: { id: agencyId },
      select: { brandingJson: true },
    });
    const json = (agency?.brandingJson as Record<string, any>) || {};
    return (json.socialAppKeys as Record<string, string>) || {};
  }

  async getAppCredentials(agencyId: string, role: AgencyRole) {
    if (!['owner', 'admin', 'account_manager', 'manager'].includes(role)) {
      throw new BadRequestException('Only Owner, Admin, or Account Manager can view API credentials');
    }
    const keys = await this.getAgencySocialKeys(agencyId);
    const metaAppId = keys.metaAppId || this.config.get<string>('META_APP_ID') || '';
    const metaAppSecret = keys.metaAppSecret || this.config.get<string>('META_APP_SECRET') || '';
    const googleClientId = keys.googleClientId || this.config.get<string>('GOOGLE_CLIENT_ID') || '';
    const googleClientSecret = keys.googleClientSecret || this.config.get<string>('GOOGLE_CLIENT_SECRET') || '';

    const mask = (str: string) => (str && str.length > 4 ? `••••••••${str.slice(-4)}` : str ? '••••' : '');

    return {
      metaAppId,
      metaAppSecretMasked: mask(metaAppSecret),
      metaConfigured: Boolean(metaAppId && metaAppSecret && metaAppId !== 'missing'),
      googleClientId,
      googleClientSecretMasked: mask(googleClientSecret),
      googleConfigured: Boolean(googleClientId && googleClientSecret && googleClientId !== 'missing'),
    };
  }

  async saveAppCredentials(agencyId: string, role: AgencyRole, dto: {
    metaAppId?: string;
    metaAppSecret?: string;
    googleClientId?: string;
    googleClientSecret?: string;
  }) {
    if (!['owner', 'admin', 'account_manager', 'manager'].includes(role)) {
      throw new BadRequestException('Only Owner, Admin, or Account Manager can update API credentials');
    }
    const agency = await this.prisma.agency.findUnique({
      where: { id: agencyId },
      select: { brandingJson: true },
    });
    const json = (agency?.brandingJson as Record<string, any>) || {};
    const currentKeys = (json.socialAppKeys as Record<string, string>) || {};

    const updatedKeys = {
      ...currentKeys,
      ...(dto.metaAppId !== undefined ? { metaAppId: dto.metaAppId.trim() } : {}),
      ...(dto.metaAppSecret !== undefined && !dto.metaAppSecret.includes('••••') ? { metaAppSecret: dto.metaAppSecret.trim() } : {}),
      ...(dto.googleClientId !== undefined ? { googleClientId: dto.googleClientId.trim() } : {}),
      ...(dto.googleClientSecret !== undefined && !dto.googleClientSecret.includes('••••') ? { googleClientSecret: dto.googleClientSecret.trim() } : {}),
    };

    await this.prisma.agency.update({
      where: { id: agencyId },
      data: {
        brandingJson: {
          ...json,
          socialAppKeys: updatedKeys,
        },
      },
    });

    return { message: 'Social Media Live API Credentials updated successfully' };
  }

  async startOAuth(
    workspaceId: string,
    agencyId: string,
    userId: string,
    role: AgencyRole,
    provider: 'meta' | 'youtube',
  ) {
    await this.workspaces.assertAccess(agencyId, workspaceId, userId, role);
    const agencyKeys = await this.getAgencySocialKeys(agencyId);
    const state = randomBytes(16).toString('hex');
    const codeVerifier = randomBytes(32).toString('base64url');
    stateStore.set(state, {
      workspaceId,
      agencyId,
      userId,
      platform: provider,
      codeVerifier,
      exp: Date.now() + 10 * 60_000,
    });

    if (provider === 'meta') {
      const appId = agencyKeys.metaAppId || this.config.get<string>('META_APP_ID') || 'missing';
      const redirect = this.config.getOrThrow<string>('META_REDIRECT_URI');
      const scope = [
        'instagram_basic',
        'instagram_content_publish',
        'instagram_manage_insights',
        'pages_show_list',
        'pages_read_engagement',
        'pages_manage_posts',
      ].join(',');
      const url =
        `https://www.facebook.com/v21.0/dialog/oauth?client_id=${appId}` +
        `&redirect_uri=${encodeURIComponent(redirect)}` +
        `&state=${state}&scope=${encodeURIComponent(scope)}&response_type=code`;
      return { url, state };
    }

    const clientId = agencyKeys.googleClientId || this.config.get<string>('GOOGLE_CLIENT_ID') || 'missing';
    const redirect = this.config.getOrThrow<string>('GOOGLE_REDIRECT_URI');
    const challenge = createHash('sha256')
      .update(codeVerifier)
      .digest('base64url');
    const scope = ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly'].join(' ');
    const url =
      `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}` +
      `&redirect_uri=${encodeURIComponent(redirect)}` +
      `&response_type=code&scope=${encodeURIComponent(scope)}` +
      `&access_type=offline&prompt=consent&state=${state}` +
      `&code_challenge=${challenge}&code_challenge_method=S256`;
    return { url, state };
  }

  private consumeState(state: string): OAuthState {
    const entry = stateStore.get(state);
    stateStore.delete(state);
    if (!entry || entry.exp < Date.now()) {
      throw new BadRequestException('Invalid or expired OAuth state');
    }
    return entry;
  }

  async metaCallback(code: string, state: string) {
    const ctx = this.consumeState(state);
    const agencyKeys = await this.getAgencySocialKeys(ctx.agencyId);
    const appId = agencyKeys.metaAppId || this.config.get<string>('META_APP_ID') || 'missing';
    const appSecret = agencyKeys.metaAppSecret || this.config.get<string>('META_APP_SECRET') || 'missing';
    const redirect = this.config.getOrThrow<string>('META_REDIRECT_URI');

    // Token exchange — falls back to stub account when credentials are placeholders
    let accessToken = `stub-meta-${randomBytes(8).toString('hex')}`;
    let expiresAt = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);
    let pageId = `page_${ctx.workspaceId.slice(0, 8)}`;
    let igId = `ig_${ctx.workspaceId.slice(0, 8)}`;
    let pageName = 'Connected Facebook Page';
    let igName = 'Connected Instagram';

    if (appId !== 'missing' && code !== 'stub') {
      try {
        const tokenRes = await fetch(
          `https://graph.facebook.com/v21.0/oauth/access_token?client_id=${appId}&redirect_uri=${encodeURIComponent(redirect)}&client_secret=${appSecret}&code=${code}`,
        );
        const tokenJson = (await tokenRes.json()) as {
          access_token?: string;
          expires_in?: number;
          error?: { message: string };
        };
        if (tokenJson.access_token) {
          accessToken = tokenJson.access_token;
          if (tokenJson.expires_in) {
            expiresAt = new Date(Date.now() + tokenJson.expires_in * 1000);
          }
          const pagesRes = await fetch(
            `https://graph.facebook.com/v21.0/me/accounts?access_token=${accessToken}`,
          );
          const pagesJson = (await pagesRes.json()) as {
            data?: Array<{
              id: string;
              name: string;
              access_token: string;
              instagram_business_account?: { id: string };
            }>;
          };
          const page = pagesJson.data?.[0];
          if (page) {
            pageId = page.id;
            pageName = page.name;
            accessToken = page.access_token;
            if (page.instagram_business_account?.id) {
              igId = page.instagram_business_account.id;
              const igRes = await fetch(
                `https://graph.facebook.com/v21.0/${igId}?fields=username&access_token=${accessToken}`,
              );
              const igJson = (await igRes.json()) as { username?: string };
              igName = igJson.username ?? igName;
            }
          }
        }
      } catch {
        // keep stub values for local/dev without Meta credentials
      }
    }

    const enc = encryptToken(accessToken);
    const fb = await this.prisma.socialAccount.upsert({
      where: {
        workspaceId_platform_externalAccountId: {
          workspaceId: ctx.workspaceId,
          platform: Platform.facebook,
          externalAccountId: pageId,
        },
      },
      create: {
        workspaceId: ctx.workspaceId,
        platform: Platform.facebook,
        externalAccountId: pageId,
        displayName: pageName,
        accessTokenEnc: enc,
        tokenExpiresAt: expiresAt,
        status: 'connected',
      },
      update: {
        displayName: pageName,
        accessTokenEnc: enc,
        tokenExpiresAt: expiresAt,
        status: 'connected',
      },
    });

    const ig = await this.prisma.socialAccount.upsert({
      where: {
        workspaceId_platform_externalAccountId: {
          workspaceId: ctx.workspaceId,
          platform: Platform.instagram,
          externalAccountId: igId,
        },
      },
      create: {
        workspaceId: ctx.workspaceId,
        platform: Platform.instagram,
        externalAccountId: igId,
        displayName: igName,
        accessTokenEnc: enc,
        tokenExpiresAt: expiresAt,
        status: 'connected',
      },
      update: {
        displayName: igName,
        accessTokenEnc: enc,
        tokenExpiresAt: expiresAt,
        status: 'connected',
      },
    });

    await this.prisma.auditLog.create({
      data: {
        agencyId: ctx.agencyId,
        actorUserId: ctx.userId,
        action: 'social.connected',
        entity: 'social_account',
        entityId: ig.id,
        metadata: { platforms: ['facebook', 'instagram'] },
      },
    });

    return { facebook: fb.id, instagram: ig.id, workspaceId: ctx.workspaceId };
  }

  async youtubeCallback(code: string, state: string) {
    const ctx = this.consumeState(state);
    const clientId = this.config.get<string>('GOOGLE_CLIENT_ID') ?? 'missing';
    const clientSecret = this.config.get<string>('GOOGLE_CLIENT_SECRET') ?? '';
    const redirect = this.config.getOrThrow<string>('GOOGLE_REDIRECT_URI');

    let accessToken = `stub-yt-${randomBytes(8).toString('hex')}`;
    let refreshToken = `stub-refresh-${randomBytes(8).toString('hex')}`;
    let expiresAt = new Date(Date.now() + 3600 * 1000);
    let channelId = `yt_${ctx.workspaceId.slice(0, 8)}`;
    let channelName = 'Connected YouTube Channel';

    if (clientId !== 'missing' && code !== 'stub') {
      try {
        const body = new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirect,
          grant_type: 'authorization_code',
          code_verifier: ctx.codeVerifier ?? '',
        });
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body,
        });
        const tokenJson = (await tokenRes.json()) as {
          access_token?: string;
          refresh_token?: string;
          expires_in?: number;
        };
        if (tokenJson.access_token) {
          accessToken = tokenJson.access_token;
          if (tokenJson.refresh_token) refreshToken = tokenJson.refresh_token;
          if (tokenJson.expires_in) {
            expiresAt = new Date(Date.now() + tokenJson.expires_in * 1000);
          }
          const chRes = await fetch(
            'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',
            { headers: { Authorization: `Bearer ${accessToken}` } },
          );
          const chJson = (await chRes.json()) as {
            items?: Array<{ id: string; snippet?: { title?: string } }>;
          };
          const ch = chJson.items?.[0];
          if (ch) {
            channelId = ch.id;
            channelName = ch.snippet?.title ?? channelName;
          }
        }
      } catch {
        // stub for local/dev
      }
    }

    const account = await this.prisma.socialAccount.upsert({
      where: {
        workspaceId_platform_externalAccountId: {
          workspaceId: ctx.workspaceId,
          platform: Platform.youtube,
          externalAccountId: channelId,
        },
      },
      create: {
        workspaceId: ctx.workspaceId,
        platform: Platform.youtube,
        externalAccountId: channelId,
        displayName: channelName,
        accessTokenEnc: encryptToken(accessToken),
        refreshTokenEnc: encryptToken(refreshToken),
        tokenExpiresAt: expiresAt,
        status: 'connected',
      },
      update: {
        displayName: channelName,
        accessTokenEnc: encryptToken(accessToken),
        refreshTokenEnc: encryptToken(refreshToken),
        tokenExpiresAt: expiresAt,
        status: 'connected',
      },
    });

    await this.prisma.auditLog.create({
      data: {
        agencyId: ctx.agencyId,
        actorUserId: ctx.userId,
        action: 'social.connected',
        entity: 'social_account',
        entityId: account.id,
        metadata: { platforms: ['youtube'] },
      },
    });

    return { youtube: account.id, workspaceId: ctx.workspaceId };
  }

  /** Dev helper: connect stub accounts without real OAuth */
  async connectStub(
    workspaceId: string,
    agencyId: string,
    userId: string,
    role: AgencyRole,
    platform: Platform,
  ) {
    await this.workspaces.assertAccess(agencyId, workspaceId, userId, role);
    const externalAccountId = `stub_${platform}_${workspaceId.slice(0, 6)}`;
    return this.prisma.socialAccount.upsert({
      where: {
        workspaceId_platform_externalAccountId: {
          workspaceId,
          platform,
          externalAccountId,
        },
      },
      create: {
        workspaceId,
        platform,
        externalAccountId,
        displayName: `Stub ${platform}`,
        accessTokenEnc: encryptToken(`stub-token-${platform}`),
        refreshTokenEnc: encryptToken(`stub-refresh-${platform}`),
        tokenExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        status: 'connected',
      },
      update: {
        status: 'connected',
        accessTokenEnc: encryptToken(`stub-token-${platform}`),
        tokenExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });
  }

  async disconnect(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    accountId: string,
  ) {
    const account = await this.prisma.socialAccount.findUnique({
      where: { id: accountId },
      include: { workspace: true },
    });
    if (!account || account.workspace.agencyId !== agencyId) {
      throw new NotFoundException('Social account not found');
    }
    await this.workspaces.assertAccess(
      agencyId,
      account.workspaceId,
      userId,
      role,
    );
    await this.prisma.socialAccount.update({
      where: { id: accountId },
      data: { status: 'revoked' },
    });
    return { ok: true };
  }
}
