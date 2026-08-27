import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AgencyRole, Prisma } from '@prisma/client';
import { AiQaResult, RunAiQaInput } from '@agencyflow/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { WorkspacesService } from '../../workspaces/workspaces.service';
import { AuditService } from '../../audit/audit.service';
import { AiQualityContext } from './ai-quality.types';
import { StubAiQualityProvider } from './stub-ai-quality.provider';
import { VllmAiQualityProvider } from './vllm-ai-quality.provider';

@Injectable()
export class AiQualityService {
  private readonly logger = new Logger(AiQualityService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly workspaces: WorkspacesService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
    private readonly stub: StubAiQualityProvider,
    private readonly vllm: VllmAiQualityProvider,
  ) {}

  private resolveProviderName(): 'vllm' | 'stub' {
    const forced = (this.config.get<string>('AI_QA_PROVIDER') ?? 'auto')
      .trim()
      .toLowerCase();
    if (forced === 'stub') return 'stub';
    if (forced === 'vllm') return 'vllm';
    return this.vllm.isConfigured() ? 'vllm' : 'stub';
  }

  async run(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    input: RunAiQaInput,
  ) {
    const ctxBundle = await this.loadContext(agencyId, userId, role, input);
    const preferred = this.resolveProviderName();

    const review = await this.prisma.aiReview.create({
      data: {
        agencyId,
        workspaceId: ctxBundle.workspaceId,
        contentItemId: ctxBundle.contentItemId,
        contentVersionId: ctxBundle.contentVersionId,
        creativeVersionId: ctxBundle.creativeVersionId,
        provider: preferred,
        model:
          preferred === 'vllm'
            ? this.config.get<string>('VLLM_MODEL')?.trim() || 'sarvam-m'
            : 'stub',
        status: 'running',
        createdById: userId,
      },
    });

    try {
      let result: AiQaResult;
      let usedProvider = preferred;
      let model =
        preferred === 'vllm'
          ? this.config.get<string>('VLLM_MODEL')?.trim() || 'sarvam-m'
          : 'stub';

      if (preferred === 'vllm') {
        try {
          result = await this.vllm.review(ctxBundle.ctx);
        } catch (err) {
          this.logger.warn(
            `vLLM QA failed, falling back to stub: ${(err as Error).message}`,
          );
          result = await this.stub.review(ctxBundle.ctx);
          usedProvider = 'stub';
          model = 'stub-fallback';
        }
      } else {
        result = await this.stub.review(ctxBundle.ctx);
      }

      const updated = await this.prisma.aiReview.update({
        where: { id: review.id },
        data: {
          status: 'completed',
          provider: usedProvider,
          model,
          score: result.score,
          summary: result.summary,
          issuesJson: result.issues as unknown as Prisma.InputJsonValue,
          rawResponseJson: result as unknown as Prisma.InputJsonValue,
          error: null,
        },
      });

      await this.audit.write({
        agencyId,
        actorUserId: userId,
        action: 'ai.qa.run',
        entity: 'ai_review',
        entityId: review.id,
        after: {
          provider: usedProvider,
          score: result.score,
          passed: result.passed,
          issueCount: result.issues.length,
          contentItemId: ctxBundle.contentItemId,
        },
      });

      return this.toDto(updated, result.passed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI QA failed';
      await this.prisma.aiReview.update({
        where: { id: review.id },
        data: { status: 'failed', error: message },
      });
      throw err;
    }
  }

  async get(agencyId: string, userId: string, role: AgencyRole, id: string) {
    const review = await this.prisma.aiReview.findFirst({
      where: { id, agencyId },
    });
    if (!review) throw new NotFoundException('AI review not found');
    await this.workspaces.assertAccess(
      agencyId,
      review.workspaceId,
      userId,
      role,
    );
    const passed =
      review.status === 'completed' &&
      (review.score ?? 0) >= 60 &&
      !this.hasBlockingIssues(review.issuesJson);
    return this.toDto(review, passed);
  }

  async listForContent(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    contentItemId: string,
  ) {
    const content = await this.prisma.contentItem.findFirst({
      where: { id: contentItemId, agencyId },
    });
    if (!content) throw new NotFoundException('Content item not found');
    await this.workspaces.assertAccess(
      agencyId,
      content.workspaceId,
      userId,
      role,
    );
    const rows = await this.prisma.aiReview.findMany({
      where: { agencyId, contentItemId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return rows.map((r) =>
      this.toDto(
        r,
        r.status === 'completed' &&
          (r.score ?? 0) >= 60 &&
          !this.hasBlockingIssues(r.issuesJson),
      ),
    );
  }

  private toDto(
    review: {
      id: string;
      agencyId: string;
      workspaceId: string;
      contentItemId: string | null;
      contentVersionId: string | null;
      creativeVersionId: string | null;
      provider: string;
      model: string | null;
      status: string;
      score: number | null;
      summary: string;
      issuesJson: Prisma.JsonValue;
      error: string | null;
      createdById: string | null;
      createdAt: Date;
      updatedAt: Date;
    },
    passed: boolean,
  ) {
    return {
      id: review.id,
      agencyId: review.agencyId,
      workspaceId: review.workspaceId,
      contentItemId: review.contentItemId,
      contentVersionId: review.contentVersionId,
      creativeVersionId: review.creativeVersionId,
      provider: review.provider,
      model: review.model,
      status: review.status,
      score: review.score,
      summary: review.summary,
      issues: Array.isArray(review.issuesJson) ? review.issuesJson : [],
      passed,
      error: review.error,
      createdById: review.createdById,
      createdAt: review.createdAt,
      updatedAt: review.updatedAt,
    };
  }

  private hasBlockingIssues(issuesJson: Prisma.JsonValue) {
    if (!Array.isArray(issuesJson)) return false;
    return issuesJson.some((i) => {
      const sev = (i as { severity?: string })?.severity;
      return sev === 'error' || sev === 'critical';
    });
  }

  private async loadContext(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    input: RunAiQaInput,
  ): Promise<{
    workspaceId: string;
    contentItemId: string | null;
    contentVersionId: string | null;
    creativeVersionId: string | null;
    ctx: AiQualityContext;
  }> {
    let contentItemId = input.contentItemId ?? null;
    let contentVersionId = input.contentVersionId ?? null;
    let creativeVersionId = input.creativeVersionId ?? null;

    if (creativeVersionId && !contentItemId) {
      const cv = await this.prisma.creativeVersion.findFirst({
        where: { id: creativeVersionId },
        include: {
          creativeTask: { include: { contentItem: true } },
        },
      });
      if (!cv || cv.creativeTask.contentItem.agencyId !== agencyId) {
        throw new NotFoundException('Creative version not found');
      }
      contentItemId = cv.creativeTask.contentItemId;
    }

    if (contentVersionId && !contentItemId) {
      const ver = await this.prisma.contentVersion.findFirst({
        where: { id: contentVersionId },
        include: { contentItem: true },
      });
      if (!ver || ver.contentItem.agencyId !== agencyId) {
        throw new NotFoundException('Content version not found');
      }
      contentItemId = ver.contentItemId;
    }

    if (!contentItemId) {
      throw new BadRequestException('Unable to resolve content item');
    }

    const content = await this.prisma.contentItem.findFirst({
      where: { id: contentItemId, agencyId },
      include: {
        currentVersion: true,
        workspace: true,
        creativeTasks: {
          include: { currentVersion: true },
          take: 1,
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!content) throw new NotFoundException('Content item not found');
    await this.workspaces.assertAccess(
      agencyId,
      content.workspaceId,
      userId,
      role,
    );

    let version = content.currentVersion;
    if (contentVersionId) {
      version = await this.prisma.contentVersion.findFirst({
        where: { id: contentVersionId, contentItemId: content.id },
      });
      if (!version) throw new NotFoundException('Content version not found');
    }

    let creative = content.creativeTasks[0]?.currentVersion ?? null;
    if (creativeVersionId) {
      creative = await this.prisma.creativeVersion.findFirst({
        where: {
          id: creativeVersionId,
          creativeTask: { contentItemId: content.id },
        },
      });
      if (!creative) throw new NotFoundException('Creative version not found');
    }

    const ctx: AiQualityContext = {
      title: content.title,
      topic: content.topic,
      platform: content.platform,
      contentType: content.type,
      caption: version?.caption ?? '',
      description: version?.description ?? '',
      copy: version?.copy ?? '',
      cta: version?.cta ?? '',
      hashtags: version?.hashtags ?? '',
      creativeFileName: creative?.fileName,
      creativeMimeType: creative?.mimeType,
      brandVoice: content.workspace.brandVoice,
      tone: content.workspace.tone,
      industry: content.workspace.industry,
    };

    return {
      workspaceId: content.workspaceId,
      contentItemId: content.id,
      contentVersionId: version?.id ?? null,
      creativeVersionId: creative?.id ?? null,
      ctx,
    };
  }
}
