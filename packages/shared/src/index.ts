import { z } from 'zod';

export const AgencyRoleSchema = z.enum([
  'owner',
  'admin',
  'manager',
  'creator',
  'account_manager',
  'content',
  'creative',
  'qa',
  'publisher',
]);
export type AgencyRole = z.infer<typeof AgencyRoleSchema>;

export const DepartmentCodeSchema = z.enum([
  'CONTENT',
  'CREATIVE',
  'QA',
  'ACCOUNTS',
  'PUBLISHING',
]);
export type DepartmentCode = z.infer<typeof DepartmentCodeSchema>;

export const ClientStatusSchema = z.enum(['active', 'archived']);
export type ClientStatus = z.infer<typeof ClientStatusSchema>;

export const WorkspaceRoleSchema = z.enum(['manager', 'creator']);
export type WorkspaceRole = z.infer<typeof WorkspaceRoleSchema>;

export const PlatformSchema = z.enum([
  'instagram',
  'facebook',
  'youtube',
  'linkedin',
]);
export type Platform = z.infer<typeof PlatformSchema>;

/** reel = IG/FB Reels; feed = IG/FB timeline photo/video; short = YouTube Shorts */
export const ContentFormatSchema = z.enum(['reel', 'feed', 'short']);
export type ContentFormat = z.infer<typeof ContentFormatSchema>;

export const PostStatusSchema = z.enum([
  'draft',
  'pending_approval',
  'scheduled',
  'publishing',
  'published',
  'failed',
]);
export type PostStatus = z.infer<typeof PostStatusSchema>;

export const PublishStatusSchema = z.enum([
  'pending',
  'publishing',
  'published',
  'failed',
]);
export type PublishStatus = z.infer<typeof PublishStatusSchema>;

export const SocialAccountStatusSchema = z.enum([
  'connected',
  'expiring',
  'revoked',
  'error',
]);
export type SocialAccountStatus = z.infer<typeof SocialAccountStatusSchema>;

export const ApprovalStatusSchema = z.enum([
  'pending',
  'approved',
  'rejected',
  'expired',
]);
export type ApprovalStatus = z.infer<typeof ApprovalStatusSchema>;

export const QUEUE_NAMES = {
  PUBLISH_POST: 'publish-post',
  AI_GENERATE: 'ai-generate',
  ANALYTICS_SYNC: 'analytics-sync',
  TOKEN_HEALTH: 'token-health',
  NOTIFY_EMAIL: 'notify-email',
  SLA_ESCALATE: 'sla-escalate',
} as const;

export type NotifyEmailJob = {
  notificationId: string;
  agencyId: string;
  to: string;
  subject: string;
  body: string;
  templateKey: string;
};

export type SlaEscalateJob = {
  /** Optional agency filter; omit = scan all tenants */
  agencyId?: string;
  triggeredBy?: 'cron' | 'manual';
};

export const AiCaptionVariantSchema = z.object({
  instagram: z
    .object({
      caption: z.string(),
      hashtags: z.array(z.string()).default([]),
      firstComment: z.string().optional(),
    })
    .optional(),
  facebook: z
    .object({
      caption: z.string(),
      hashtags: z.array(z.string()).default([]),
    })
    .optional(),
  youtube: z
    .object({
      title: z.string(),
      description: z.string(),
      tags: z.array(z.string()).default([]),
    })
    .optional(),
});

export const AiCaptionResponseSchema = z.object({
  variants: z.array(AiCaptionVariantSchema).min(1).max(5),
});
export type AiCaptionResponse = z.infer<typeof AiCaptionResponseSchema>;

export const SignupSchema = z.object({
  agencyName: z.string().min(2).max(100),
  agencySlug: z
    .string()
    .trim()
    .transform((v) =>
      v
        .toLowerCase()
        .replace(/\s+/g, '-')
        .replace(/[^a-z0-9-]/g, '')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, ''),
    )
    .pipe(
      z
        .string()
        .min(2, 'Slug must be at least 2 characters')
        .max(50)
        .regex(
          /^[a-z0-9-]+$/,
          'Slug must use lowercase letters, numbers, and hyphens only',
        ),
    ),
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name: z.string().min(1).max(100),
});
export type SignupInput = z.infer<typeof SignupSchema>;

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
export type LoginInput = z.infer<typeof LoginSchema>;

export const CreateWorkspaceSchema = z.object({
  clientName: z.string().min(1).max(120),
  timezone: z.string().optional().transform((v) => v || 'UTC'),
  requiresApproval: z.boolean().optional().transform((v) => v ?? true),
});
export type CreateWorkspaceInput = z.output<typeof CreateWorkspaceSchema>;

export const InviteMemberSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(100),
  role: AgencyRoleSchema.exclude(['owner']),
  password: z.string().min(8),
  workspaceIds: z.array(z.string().min(1)).optional(),
  departmentCodes: z.array(DepartmentCodeSchema).optional(),
});
export type InviteMemberInput = z.infer<typeof InviteMemberSchema>;

export const UpdateMemberRoleSchema = z.object({
  role: AgencyRoleSchema.exclude(['owner']),
});
export type UpdateMemberRoleInput = z.infer<typeof UpdateMemberRoleSchema>;

export const ForgotPasswordSchema = z.object({
  email: z.string().email(),
});
export type ForgotPasswordInput = z.infer<typeof ForgotPasswordSchema>;

export const ResetPasswordSchema = z.object({
  token: z.string().min(20),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});
export type ResetPasswordInput = z.infer<typeof ResetPasswordSchema>;

export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, 'Password must be at least 8 characters'),
});
export type ChangePasswordInput = z.infer<typeof ChangePasswordSchema>;

export const CreateDepartmentSchema = z.object({
  name: z.string().min(1).max(100),
  code: DepartmentCodeSchema,
});
export type CreateDepartmentInput = z.infer<typeof CreateDepartmentSchema>;

export const AddDepartmentMemberSchema = z.object({
  userId: z.string().min(1),
});
export type AddDepartmentMemberInput = z.infer<typeof AddDepartmentMemberSchema>;

export const CreateClientContactSchema = z.object({
  name: z.string().min(1).max(120),
  email: z.string().email().optional().nullable(),
  phone: z.string().max(40).optional().nullable(),
  title: z.string().max(120).optional().nullable(),
  isPrimary: z.boolean().optional(),
});
export type CreateClientContactInput = z.infer<typeof CreateClientContactSchema>;

export const UpdateClientContactSchema = CreateClientContactSchema.partial();
export type UpdateClientContactInput = z.infer<typeof UpdateClientContactSchema>;

export const CreatePostSchema = z
  .object({
    workspaceId: z.string().min(1),
    mediaAssetId: z.string().optional(),
    contentFormat: ContentFormatSchema.optional().default('reel'),
    scheduledAt: z.string().optional(),
    targets: z
      .array(
        z.object({
          socialAccountId: z.string().min(1),
          platform: PlatformSchema,
          caption: z.string().optional(),
          hashtags: z.string().optional(),
          firstComment: z.string().optional(),
        }),
      )
      .min(1),
    submitForApproval: z.boolean().optional(),
    reviewerEmail: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const format = data.contentFormat ?? 'reel';
    if (
      format === 'feed' &&
      data.targets.some((t) => t.platform === 'youtube')
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Feed posts support Instagram and Facebook only',
        path: ['targets'],
      });
    }
    if (
      format === 'short' &&
      data.targets.some((t) => t.platform !== 'youtube')
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Shorts format is YouTube only',
        path: ['targets'],
      });
    }
  })
  .transform((data) => {
    const mediaAssetId = data.mediaAssetId?.trim() || undefined;
    const scheduledAt = data.scheduledAt?.trim() || undefined;
    const reviewerEmail = data.reviewerEmail?.trim() || undefined;
    if (scheduledAt) {
      z.string().datetime().parse(scheduledAt);
    }
    if (reviewerEmail) {
      z.string().email().parse(reviewerEmail);
    }
    return {
      workspaceId: data.workspaceId,
      mediaAssetId,
      contentFormat: data.contentFormat ?? 'reel',
      scheduledAt,
      submitForApproval: data.submitForApproval ?? false,
      reviewerEmail,
      targets: data.targets.map((t) => ({
        socialAccountId: t.socialAccountId,
        platform: t.platform,
        caption: t.caption ?? '',
        hashtags: t.hashtags ?? '',
        firstComment: t.firstComment,
      })),
    };
  });
export type CreatePostInput = z.output<typeof CreatePostSchema>;

export const ApprovalDecisionSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  comment: z.string().max(2000).optional(),
  author: z.string().max(120).optional(),
});
export type ApprovalDecisionInput = z.infer<typeof ApprovalDecisionSchema>;

export const AiGenerateRequestSchema = z.object({
  postId: z.string().min(1).optional(),
  workspaceId: z.string().min(1),
  brief: z.string().min(1).max(4000),
  platforms: z.array(PlatformSchema).min(1),
});
export type AiGenerateRequest = z.infer<typeof AiGenerateRequestSchema>;

export const BrandBrainSchema = z.object({
  wordsToAvoid: z.array(z.string()).default([]),
  emojiStyle: z.string().max(200).default('sparingly'),
  ctaStyle: z.string().max(400).default('soft CTA'),
  audience: z.string().max(1000).default(''),
  products: z.string().max(2000).default(''),
  hashtagStyle: z.string().max(200).default('3-8 niche hashtags'),
  postingNotes: z.string().max(2000).default(''),
  hookStyle: z.string().max(400).default('curiosity + value in first line'),
});
export type BrandBrain = z.infer<typeof BrandBrainSchema>;

export const UpdateBrandBrainSchema = BrandBrainSchema.partial().extend({
  brandVoice: z.string().max(4000).optional().nullable(),
  tone: z.string().max(500).optional().nullable(),
  competitors: z.string().max(2000).optional().nullable(),
});
export type UpdateBrandBrainInput = z.infer<typeof UpdateBrandBrainSchema>;

export const AiAssistantRequestSchema = z.object({
  workspaceId: z.string().min(1),
  brief: z.string().min(1).max(4000),
  platforms: z.array(PlatformSchema).min(1).default(['instagram']),
  mediaType: z.enum(['reel', 'short', 'post', 'carousel']).optional().default('reel'),
});
export type AiAssistantRequest = z.output<typeof AiAssistantRequestSchema>;

export const AiAssistantResponseSchema = z.object({
  title: z.string(),
  caption: z.string(),
  hashtags: z.array(z.string()).default([]),
  postingTime: z.string(),
  thumbnailIdea: z.string(),
  platforms: z.array(z.string()).default([]),
  category: z.string(),
  musicMood: z.string().optional(),
  hook: z.string(),
  cta: z.string(),
  keywords: z.array(z.string()).default([]),
  emojiCount: z.number().int().nonnegative(),
  lengthScore: z.number().min(0).max(100),
  seoScore: z.number().min(0).max(100),
  platformCaptions: AiCaptionVariantSchema,
});
export type AiAssistantResponse = z.infer<typeof AiAssistantResponseSchema>;

export const AiRepurposeRequestSchema = z.object({
  workspaceId: z.string().min(1),
  source: z.string().min(1).max(8000),
  sourceType: z
    .enum(['reel', 'caption', 'brief'])
    .optional()
    .default('brief'),
});
export type AiRepurposeRequest = z.output<typeof AiRepurposeRequestSchema>;

export const AiRepurposeResponseSchema = z.object({
  instagramReel: z.object({ caption: z.string(), hashtags: z.array(z.string()) }),
  facebookReel: z.object({ caption: z.string(), hashtags: z.array(z.string()) }),
  linkedinPost: z.object({ caption: z.string() }),
  twitterThread: z.array(z.string()).min(1),
  blogOutline: z.object({ title: z.string(), sections: z.array(z.string()) }),
  newsletter: z.object({ subject: z.string(), body: z.string() }),
  pinterestPin: z.object({ title: z.string(), description: z.string() }),
  shortCaption: z.string(),
  longCaption: z.string(),
  email: z.object({ subject: z.string(), body: z.string() }),
  youtube: z.object({
    title: z.string(),
    description: z.string(),
    tags: z.array(z.string()),
  }),
});
export type AiRepurposeResponse = z.infer<typeof AiRepurposeResponseSchema>;

export const AiInsightsResponseSchema = z.object({
  bestPostingTimes: z.array(
    z.object({ day: z.string(), hour: z.string(), reason: z.string() }),
  ),
  bestHashtags: z.array(z.string()),
  bestCaptionTraits: z.array(z.string()),
  topContent: z.array(
    z.object({
      postId: z.string(),
      label: z.string(),
      score: z.number(),
      why: z.string(),
    }),
  ),
  worstContent: z.array(
    z.object({
      postId: z.string(),
      label: z.string(),
      score: z.number(),
      why: z.string(),
    }),
  ),
  recommendations: z.array(z.string()),
  summary: z.string(),
});
export type AiInsightsResponse = z.infer<typeof AiInsightsResponseSchema>;

export type PublishPostJob = {
  postId: string;
  agencyId: string;
  workspaceId: string;
};

export type AiGenerateJob = {
  generationId: string;
  workspaceId: string;
  brief: string;
  platforms: Platform[];
  brandVoice?: string;
};

export type JwtPayload = {
  sub: string;
  email: string;
  agencyId: string;
  role: AgencyRole;
};

export type ClientJwtPayload = {
  sub: string;
  email: string;
  agencyId: string;
  workspaceId: string;
  type: 'client';
  name: string;
};

export const CreateClientUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(100),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});
export type CreateClientUserInput = z.infer<typeof CreateClientUserSchema>;

export const ClientLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  /** Optional when same email exists on multiple workspaces */
  workspaceId: z.string().min(1).optional(),
});
export type ClientLoginInput = z.infer<typeof ClientLoginSchema>;

export const ClientWorkflowDecideSchema = z
  .object({
    decision: z.enum(['APPROVE', 'REQUEST_CHANGES']),
    reason: z.string().max(2000).optional(),
    comment: z.string().max(4000).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.decision === 'REQUEST_CHANGES' && !data.reason?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Reason is required when requesting changes',
        path: ['reason'],
      });
    }
  });
export type ClientWorkflowDecideInput = z.infer<typeof ClientWorkflowDecideSchema>;

export const ClientCreateCommentSchema = z.object({
  entityType: z.enum(['content_item', 'creative_version', 'workflow_instance']),
  entityId: z.string().min(1),
  body: z.string().min(1).max(8000),
  parentId: z.string().min(1).optional().nullable(),
});
export type ClientCreateCommentInput = z.infer<typeof ClientCreateCommentSchema>;

export const SchedulePostSchema = z.object({
  scheduledAt: z.string().datetime(),
});
export type SchedulePostInput = z.infer<typeof SchedulePostSchema>;

export const BulkCreatePostsSchema = z.object({
  workspaceId: z.string().min(1),
  socialAccountIds: z.array(z.string().min(1)).min(1),
  mediaAssetIds: z.array(z.string().min(1)).min(1).max(50),
  masterCaption: z.string().min(1).max(5000),
  hashtags: z.string().optional().transform((v) => v ?? ''),
  startAt: z.string().datetime(),
  intervalDays: z.number().int().min(1).max(30).default(1),
  hourLocal: z.number().int().min(0).max(23).optional(),
  submitForApproval: z.boolean().optional().default(true),
});
export type BulkCreatePostsInput = z.output<typeof BulkCreatePostsSchema>;

export const CalendarQuerySchema = z.object({
  from: z.string().datetime(),
  to: z.string().datetime(),
  workspaceId: z.string().min(1).optional(),
});
export type CalendarQueryInput = z.infer<typeof CalendarQuerySchema>;

export const UpdateClientCrmSchema = z.object({
  clientName: z.string().min(1).max(120).optional(),
  industry: z.string().max(120).optional().nullable(),
  tone: z.string().max(500).optional().nullable(),
  competitors: z.string().max(2000).optional().nullable(),
  notes: z.string().max(10000).optional().nullable(),
  brandVoice: z.string().max(4000).optional().nullable(),
  brandColorsJson: z.record(z.string()).optional(),
  packageName: z.string().max(120).optional().nullable(),
  monthlyReelsLimit: z.number().int().min(0).max(10000).optional(),
  monthlyPostsLimit: z.number().int().min(0).max(10000).optional(),
  monthlyShortsLimit: z.number().int().min(0).max(10000).optional(),
  timezone: z.string().optional(),
  requiresApproval: z.boolean().optional(),
  website: z
    .union([z.string().url().max(500), z.literal(''), z.null()])
    .optional()
    .transform((v) => (v === '' ? null : v)),
  logoUrl: z
    .union([z.string().url().max(1000), z.literal(''), z.null()])
    .optional()
    .transform((v) => (v === '' ? null : v)),
  brandGuidelinesUrl: z
    .union([z.string().url().max(1000), z.literal(''), z.null()])
    .optional()
    .transform((v) => (v === '' ? null : v)),
  accountManagerUserId: z.string().min(1).optional().nullable(),
  workflowDefinitionId: z.string().min(1).optional().nullable(),
  status: ClientStatusSchema.optional(),
});
export type UpdateClientCrmInput = z.output<typeof UpdateClientCrmSchema>;

export const CreateCampaignSchema = z.object({
  workspaceId: z.string().min(1),
  name: z.string().min(1).max(160),
  description: z.string().max(4000).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
});
export type CreateCampaignInput = z.infer<typeof CreateCampaignSchema>;

export const CreateFolderSchema = z.object({
  workspaceId: z.string().min(1),
  name: z.string().min(1).max(120),
  parentId: z.string().min(1).optional(),
});
export type CreateFolderInput = z.infer<typeof CreateFolderSchema>;

export const CreateTaskSchema = z.object({
  workspaceId: z.string().min(1),
  title: z.string().min(1).max(200),
  body: z.string().max(4000).optional(),
  postId: z.string().optional(),
  assigneeUserId: z.string().optional(),
  dueAt: z.string().datetime().optional(),
});
export type CreateTaskInput = z.infer<typeof CreateTaskSchema>;

export const UpdateTaskSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  body: z.string().max(4000).optional(),
  status: z.enum(['open', 'in_progress', 'done']).optional(),
  assigneeUserId: z.string().nullable().optional(),
  dueAt: z.string().datetime().nullable().optional(),
});
export type UpdateTaskInput = z.infer<typeof UpdateTaskSchema>;

export const CreateVaultItemSchema = z.object({
  workspaceId: z.string().min(1),
  label: z.string().min(1).max(160),
  username: z.string().max(200).optional(),
  secret: z.string().min(1).max(4000),
  url: z.string().max(500).optional(),
  notes: z.string().max(2000).optional(),
});
export type CreateVaultItemInput = z.infer<typeof CreateVaultItemSchema>;

export const CreateInvoiceSchema = z.object({
  workspaceId: z.string().min(1),
  number: z.string().min(1).max(60).optional(),
  amountCents: z.number().int().min(0),
  currency: z.string().length(3).optional().default('USD'),
  dueAt: z.string().datetime().optional(),
  notes: z.string().max(2000).optional(),
  lineItems: z
    .array(
      z.object({
        label: z.string(),
        amountCents: z.number().int(),
      }),
    )
    .optional(),
});
export type CreateInvoiceInput = z.output<typeof CreateInvoiceSchema>;

export const ApprovalStepRoleSchema = z.enum([
  'creator',
  'manager',
  'client',
]);
export type ApprovalStepRole = z.infer<typeof ApprovalStepRoleSchema>;

export const UpdateApprovalChainSchema = z.object({
  steps: z.array(ApprovalStepRoleSchema).min(1).max(5),
});
export type UpdateApprovalChainInput = z.infer<typeof UpdateApprovalChainSchema>;

export const CreateAutomationSchema = z.object({
  name: z.string().min(1).max(160),
  workspaceId: z.string().min(1).optional().nullable(),
  trigger: z.enum([
    'approval.approved',
    'approval.rejected',
    'post.published',
    'post.failed',
  ]),
  actions: z
    .array(
      z.object({
        type: z.enum([
          'notify',
          'slack',
          'whatsapp',
          'generate_report',
          'auto_publish',
        ]),
        config: z.record(z.unknown()).optional().default({}),
      }),
    )
    .min(1),
  enabled: z.boolean().optional().default(true),
});
export type CreateAutomationInput = z.output<typeof CreateAutomationSchema>;

export const InboxReplySchema = z.object({
  body: z.string().min(1).max(4000),
});
export type InboxReplyInput = z.infer<typeof InboxReplySchema>;

export const CreateInboxThreadSchema = z.object({
  workspaceId: z.string().min(1),
  platform: PlatformSchema,
  kind: z.enum(['comment', 'dm']).default('comment'),
  subject: z.string().max(300).optional().default(''),
  author: z.string().min(1).max(120),
  body: z.string().min(1).max(4000),
});
export type CreateInboxThreadInput = z.output<typeof CreateInboxThreadSchema>;

// --- Phase 2: Content / Creative / Workflow ---

export const ContentTypeSchema = z.enum([
  'social_post',
  'reel',
  'story',
  'youtube_video',
  'youtube_short',
  'blog',
  'advertisement',
  'banner',
  'carousel',
]);
export type ContentType = z.infer<typeof ContentTypeSchema>;

export const ContentPrioritySchema = z.enum([
  'low',
  'medium',
  'high',
  'urgent',
]);
export type ContentPriority = z.infer<typeof ContentPrioritySchema>;

export const WorkflowActionSchema = z.enum([
  'START',
  'SUBMIT',
  'APPROVE',
  'REJECT',
  'REQUEST_CHANGES',
  'SEND_TO_CLIENT',
  'COMPLETE_QA',
  'PUBLISH',
]);
export type WorkflowAction = z.infer<typeof WorkflowActionSchema>;

export const CreateContentItemSchema = z.object({
  workspaceId: z.string().min(1),
  campaignId: z.string().min(1).optional().nullable(),
  type: ContentTypeSchema.optional().default('social_post'),
  title: z.string().min(1).max(200),
  topic: z.string().max(300).optional().nullable(),
  platform: PlatformSchema.optional().nullable(),
  priority: ContentPrioritySchema.optional().default('medium'),
  dueAt: z.string().datetime().optional().nullable(),
  assignedContentUserId: z.string().min(1).optional().nullable(),
  caption: z.string().max(5000).optional().default(''),
  description: z.string().max(10000).optional().default(''),
  copy: z.string().max(10000).optional().default(''),
  cta: z.string().max(500).optional().default(''),
  hashtags: z.string().max(2000).optional().default(''),
  startWorkflow: z.boolean().optional().default(true),
  workflowDefinitionId: z.string().min(1).optional(),
});
export type CreateContentItemInput = z.output<typeof CreateContentItemSchema>;

export const UpdateContentItemSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  topic: z.string().max(300).optional().nullable(),
  platform: PlatformSchema.optional().nullable(),
  priority: ContentPrioritySchema.optional(),
  dueAt: z.string().datetime().optional().nullable(),
  assignedContentUserId: z.string().min(1).optional().nullable(),
  campaignId: z.string().min(1).optional().nullable(),
});
export type UpdateContentItemInput = z.infer<typeof UpdateContentItemSchema>;

export const CreateContentVersionSchema = z.object({
  caption: z.string().max(5000).optional().default(''),
  description: z.string().max(10000).optional().default(''),
  copy: z.string().max(10000).optional().default(''),
  cta: z.string().max(500).optional().default(''),
  hashtags: z.string().max(2000).optional().default(''),
  changeNote: z.string().max(1000).optional().nullable(),
});
export type CreateContentVersionInput = z.output<typeof CreateContentVersionSchema>;

export const CreateCreativeVersionSchema = z.object({
  mediaAssetId: z.string().min(1).optional().nullable(),
  fileName: z.string().max(300).optional().nullable(),
  mimeType: z.string().max(120).optional().nullable(),
  storageUrl: z.string().max(2000).optional().nullable(),
  comment: z.string().max(2000).optional().nullable(),
});
export type CreateCreativeVersionInput = z.output<typeof CreateCreativeVersionSchema>;

export const WorkflowTransitionSchema = z.object({
  action: z.enum(['SUBMIT', 'APPROVE', 'REJECT', 'REQUEST_CHANGES', 'SEND_TO_CLIENT', 'COMPLETE_QA', 'PUBLISH']),
  comment: z.string().max(4000).optional(),
  reason: z.string().max(2000).optional(),
  visibility: z.enum(['internal', 'client']).optional().default('internal'),
});
export type WorkflowTransitionInput = z.output<typeof WorkflowTransitionSchema>;

export const BindClientWorkflowSchema = z.object({
  workflowDefinitionId: z.string().min(1),
});
export type BindClientWorkflowInput = z.infer<typeof BindClientWorkflowSchema>;

export const WorkflowNodeTypeSchema = z.enum([
  'START',
  'TASK',
  'APPROVAL',
  'CLIENT_APPROVAL',
  'QA',
  'PUBLISH',
  'END',
  'SYSTEM',
]);
export type WorkflowNodeType = z.infer<typeof WorkflowNodeTypeSchema>;

export const CreateWorkflowDefinitionSchema = z.object({
  name: z.string().min(1).max(120),
  key: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'key must be lowercase kebab-case'),
});
export type CreateWorkflowDefinitionInput = z.infer<
  typeof CreateWorkflowDefinitionSchema
>;

export const UpdateWorkflowDefinitionSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  isActive: z.boolean().optional(),
});
export type UpdateWorkflowDefinitionInput = z.infer<
  typeof UpdateWorkflowDefinitionSchema
>;

export const CloneWorkflowDefinitionSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  key: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .optional(),
});
export type CloneWorkflowDefinitionInput = z.infer<
  typeof CloneWorkflowDefinitionSchema
>;

export const CreateWorkflowNodeSchema = z.object({
  key: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[A-Z][A-Z0-9_]*$/, 'key must be UPPER_SNAKE'),
  name: z.string().min(1).max(120),
  type: WorkflowNodeTypeSchema,
  assignedRole: AgencyRoleSchema.optional().nullable(),
  assignedDepartmentCode: DepartmentCodeSchema.optional().nullable(),
  slaHours: z.number().int().min(0).max(8760).optional().nullable(),
  allowClientVisibility: z.boolean().optional().default(false),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
});
export type CreateWorkflowNodeInput = z.infer<typeof CreateWorkflowNodeSchema>;

export const UpdateWorkflowNodeSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  type: WorkflowNodeTypeSchema.optional(),
  assignedRole: AgencyRoleSchema.optional().nullable(),
  assignedDepartmentCode: DepartmentCodeSchema.optional().nullable(),
  slaHours: z.number().int().min(0).max(8760).optional().nullable(),
  allowClientVisibility: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
});
export type UpdateWorkflowNodeInput = z.infer<typeof UpdateWorkflowNodeSchema>;

export const CreateWorkflowEdgeSchema = z.object({
  fromNodeId: z.string().min(1),
  toNodeId: z.string().min(1),
  action: z.string().min(1).max(64),
  rework: z.boolean().optional().default(false),
});
export type CreateWorkflowEdgeInput = z.infer<typeof CreateWorkflowEdgeSchema>;

export const UpdateWorkflowEdgeSchema = z.object({
  fromNodeId: z.string().min(1).optional(),
  toNodeId: z.string().min(1).optional(),
  action: z.string().min(1).max(64).optional(),
  rework: z.boolean().optional(),
});
export type UpdateWorkflowEdgeInput = z.infer<typeof UpdateWorkflowEdgeSchema>;

export const WorkflowTaskStatusSchema = z.enum([
  'BACKLOG',
  'IN_PROGRESS',
  'REVIEW',
  'REJECTED',
  'REWORK',
  'APPROVED',
  'COMPLETED',
  'CANCELLED',
]);

export const UpdateWorkflowTaskSchema = z.object({
  status: WorkflowTaskStatusSchema.optional(),
  assignedUserId: z.string().min(1).optional().nullable(),
  priority: ContentPrioritySchema.optional(),
  dueAt: z.string().datetime().optional().nullable(),
});
export type UpdateWorkflowTaskInput = z.infer<typeof UpdateWorkflowTaskSchema>;

export const CommentVisibilitySchema = z.enum(['internal', 'client']);
export type CommentVisibility = z.infer<typeof CommentVisibilitySchema>;

export const CreateCommentSchema = z.object({
  entityType: z.enum([
    'content_item',
    'content_version',
    'creative_task',
    'creative_version',
    'workflow_task',
    'workflow_instance',
  ]),
  entityId: z.string().min(1),
  body: z.string().min(1).max(8000),
  visibility: CommentVisibilitySchema.optional().default('internal'),
  parentId: z.string().min(1).optional().nullable(),
  /// Explicit mention user ids (also parsed from @email in body)
  mentionUserIds: z.array(z.string().min(1)).optional().default([]),
});
export type CreateCommentInput = z.output<typeof CreateCommentSchema>;

export const ReviewDecideSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT', 'REQUEST_CHANGES']),
  reason: z.string().max(2000).optional(),
  comment: z.string().max(4000).optional(),
  visibility: CommentVisibilitySchema.optional().default('internal'),
});
export type ReviewDecideInput = z.output<typeof ReviewDecideSchema>;

export const UpsertNotificationTemplateSchema = z.object({
  key: z.string().min(1).max(80),
  name: z.string().min(1).max(160),
  channelInApp: z.boolean().optional().default(true),
  channelEmail: z.boolean().optional().default(true),
  subjectTemplate: z.string().max(300).optional().default(''),
  bodyTemplate: z.string().min(1).max(4000),
  isActive: z.boolean().optional().default(true),
});
export type UpsertNotificationTemplateInput = z.output<
  typeof UpsertNotificationTemplateSchema
>;

export const EmitNotificationSchema = z.object({
  templateKey: z.string().min(1),
  userId: z.string().min(1).optional().nullable(),
  userIds: z.array(z.string().min(1)).optional(),
  vars: z.record(z.string()).optional().default({}),
  entityType: z.string().optional(),
  entityId: z.string().optional(),
  postId: z.string().optional(),
});
export type EmitNotificationInput = z.output<typeof EmitNotificationSchema>;

export const PublishingQueueStatusSchema = z.enum([
  'pending',
  'scheduled',
  'publishing',
  'published',
  'failed',
  'cancelled',
]);
export type PublishingQueueStatus = z.infer<typeof PublishingQueueStatusSchema>;

export const EnqueuePublishingSchema = z.object({
  contentItemId: z.string().min(1),
  socialAccountIds: z.array(z.string().min(1)).min(1).optional(),
  scheduledAt: z.string().datetime().optional().nullable(),
  contentFormat: ContentFormatSchema.optional().default('feed'),
});
export type EnqueuePublishingInput = z.output<typeof EnqueuePublishingSchema>;

export const SchedulePublishingSchema = z.object({
  scheduledAt: z.string().datetime(),
});
export type SchedulePublishingInput = z.output<typeof SchedulePublishingSchema>;

export const AiQaSeveritySchema = z.enum([
  'info',
  'warning',
  'error',
  'critical',
]);
export type AiQaSeverity = z.infer<typeof AiQaSeveritySchema>;

export const AiQaIssueSchema = z.object({
  code: z.string().min(1).max(80),
  severity: AiQaSeveritySchema,
  message: z.string().min(1).max(1000),
  field: z.string().max(80).optional(),
  suggestion: z.string().max(1000).optional(),
});
export type AiQaIssue = z.infer<typeof AiQaIssueSchema>;

export const AiQaResultSchema = z.object({
  score: z.number().min(0).max(100),
  summary: z.string().max(2000),
  passed: z.boolean(),
  issues: z.array(AiQaIssueSchema).default([]),
});
export type AiQaResult = z.output<typeof AiQaResultSchema>;

export const RunAiQaSchema = z
  .object({
    contentItemId: z.string().min(1).optional(),
    contentVersionId: z.string().min(1).optional(),
    creativeVersionId: z.string().min(1).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      !data.contentItemId &&
      !data.contentVersionId &&
      !data.creativeVersionId
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'Provide contentItemId, contentVersionId, or creativeVersionId',
      });
    }
  });
export type RunAiQaInput = z.output<typeof RunAiQaSchema>;
