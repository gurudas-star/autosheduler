import {
  PrismaClient,
  AgencyRole,
  DepartmentCode,
  WorkflowNodeType,
  Platform,
  Prisma,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { encryptToken } from '../src/common/encryption';

const prisma = new PrismaClient();

const DEMO_PASSWORD = 'Demo1234!';

async function upsertUser(opts: {
  agencyId: string;
  email: string;
  name: string;
  role: AgencyRole;
  passwordHash: string;
}) {
  const existing = await prisma.user.findFirst({
    where: { agencyId: opts.agencyId, email: opts.email },
  });
  if (existing) {
    return prisma.user.update({
      where: { id: existing.id },
      data: {
        name: opts.name,
        role: opts.role,
        passwordHash: opts.passwordHash,
      },
    });
  }
  return prisma.user.create({
    data: {
      agencyId: opts.agencyId,
      email: opts.email,
      name: opts.name,
      role: opts.role,
      passwordHash: opts.passwordHash,
    },
  });
}

async function ensureDept(
  agencyId: string,
  code: DepartmentCode,
  name: string,
) {
  return prisma.department.upsert({
    where: { agencyId_code: { agencyId, code } },
    create: { agencyId, code, name },
    update: { name },
  });
}

type SeedNode = {
  key: string;
  name: string;
  type: WorkflowNodeType;
  assignedRole?: AgencyRole;
  assignedDepartmentCode?: DepartmentCode;
  slaHours?: number;
  allowClientVisibility?: boolean;
  sortOrder: number;
};

type SeedEdge = {
  from: string;
  to: string;
  action: string;
  rework?: boolean;
};

async function upsertWorkflowTemplate(
  agencyId: string,
  spec: { key: string; name: string; nodes: SeedNode[]; edges: SeedEdge[] },
) {
  const existing = await prisma.workflowDefinition.findFirst({
    where: { agencyId, key: spec.key, version: 1 },
    include: { nodes: true },
  });
  if (existing && existing.nodes.length > 0) return existing;

  if (existing) {
    await prisma.workflowTransition.deleteMany({
      where: { definitionId: existing.id },
    });
    await prisma.workflowNode.deleteMany({
      where: { definitionId: existing.id },
    });
    await prisma.workflowDefinition.delete({ where: { id: existing.id } });
  }

  return prisma.$transaction(async (tx) => {
    const def = await tx.workflowDefinition.create({
      data: {
        agencyId,
        key: spec.key,
        name: spec.name,
        version: 1,
        isActive: true,
      },
    });
    const nodeIds = new Map<string, string>();
    for (const n of spec.nodes) {
      const created = await tx.workflowNode.create({
        data: {
          definitionId: def.id,
          key: n.key,
          name: n.name,
          type: n.type,
          assignedRole: n.assignedRole,
          assignedDepartmentCode: n.assignedDepartmentCode,
          slaHours: n.slaHours,
          allowClientVisibility: n.allowClientVisibility ?? false,
          sortOrder: n.sortOrder,
          configJson: {} as Prisma.InputJsonValue,
        },
      });
      nodeIds.set(n.key, created.id);
    }
    for (const e of spec.edges) {
      await tx.workflowTransition.create({
        data: {
          definitionId: def.id,
          fromNodeId: nodeIds.get(e.from)!,
          toNodeId: nodeIds.get(e.to)!,
          action: e.action,
          rework: e.rework ?? false,
        },
      });
    }
    return def;
  });
}

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const agency = await prisma.agency.upsert({
    where: { slug: 'demo-agency' },
    create: {
      name: 'Demo Agency',
      slug: 'demo-agency',
      brandingJson: {
        logoUrl: null,
        primaryColor: '#0F766E',
        accentColor: '#F59E0B',
      },
      plan: 'pro',
    },
    update: { name: 'Demo Agency' },
  });

  const depts = {
    CONTENT: await ensureDept(agency.id, 'CONTENT', 'Content Team'),
    CREATIVE: await ensureDept(agency.id, 'CREATIVE', 'Creative Team'),
    QA: await ensureDept(agency.id, 'QA', 'QA / Review'),
    ACCOUNTS: await ensureDept(agency.id, 'ACCOUNTS', 'Account Management'),
    PUBLISHING: await ensureDept(agency.id, 'PUBLISHING', 'Publishing'),
  };

  const owner = await upsertUser({
    agencyId: agency.id,
    email: 'owner@demo.agency',
    name: 'Demo Owner',
    role: 'owner',
    passwordHash,
  });
  const am = await upsertUser({
    agencyId: agency.id,
    email: 'am@demo.agency',
    name: 'Alice Manager',
    role: 'account_manager',
    passwordHash,
  });
  const content = await upsertUser({
    agencyId: agency.id,
    email: 'content@demo.agency',
    name: 'Chris Content',
    role: 'content',
    passwordHash,
  });
  const creative = await upsertUser({
    agencyId: agency.id,
    email: 'creative@demo.agency',
    name: 'Casey Creative',
    role: 'creative',
    passwordHash,
  });
  const qa = await upsertUser({
    agencyId: agency.id,
    email: 'qa@demo.agency',
    name: 'Quinn QA',
    role: 'qa',
    passwordHash,
  });
  const publisher = await upsertUser({
    agencyId: agency.id,
    email: 'publisher@demo.agency',
    name: 'Pat Publisher',
    role: 'publisher',
    passwordHash,
  });

  const deptMembers: Array<{ departmentId: string; userId: string }> = [
    { departmentId: depts.ACCOUNTS.id, userId: am.id },
    { departmentId: depts.CONTENT.id, userId: content.id },
    { departmentId: depts.CREATIVE.id, userId: creative.id },
    { departmentId: depts.QA.id, userId: qa.id },
    { departmentId: depts.PUBLISHING.id, userId: publisher.id },
  ];
  for (const m of deptMembers) {
    await prisma.departmentMember.upsert({
      where: {
        departmentId_userId: {
          departmentId: m.departmentId,
          userId: m.userId,
        },
      },
      create: m,
      update: {},
    });
  }

  const templateA = await upsertWorkflowTemplate(agency.id, {
    key: 'template-a-standard',
    name: 'Template A — Standard',
    nodes: [
      { key: 'START', name: 'Start', type: 'START', sortOrder: 0 },
      {
        key: 'CONTENT',
        name: 'Content',
        type: 'TASK',
        assignedRole: 'content',
        assignedDepartmentCode: 'CONTENT',
        slaHours: 24,
        sortOrder: 1,
      },
      {
        key: 'CONTENT_REVIEW',
        name: 'Content Review',
        type: 'APPROVAL',
        assignedRole: 'qa',
        assignedDepartmentCode: 'QA',
        slaHours: 4,
        sortOrder: 2,
      },
      {
        key: 'CREATIVE',
        name: 'Creative',
        type: 'TASK',
        assignedRole: 'creative',
        assignedDepartmentCode: 'CREATIVE',
        slaHours: 48,
        sortOrder: 3,
      },
      {
        key: 'CREATIVE_REVIEW',
        name: 'Creative Review',
        type: 'APPROVAL',
        assignedRole: 'qa',
        assignedDepartmentCode: 'QA',
        slaHours: 4,
        sortOrder: 4,
      },
      {
        key: 'ACCOUNT_MANAGER',
        name: 'Account Manager',
        type: 'APPROVAL',
        assignedRole: 'account_manager',
        assignedDepartmentCode: 'ACCOUNTS',
        slaHours: 12,
        sortOrder: 5,
      },
      {
        key: 'CLIENT_APPROVAL',
        name: 'Client Approval',
        type: 'CLIENT_APPROVAL',
        allowClientVisibility: true,
        slaHours: 24,
        sortOrder: 6,
      },
      {
        key: 'FINAL_QA',
        name: 'Final QA',
        type: 'QA',
        assignedRole: 'qa',
        assignedDepartmentCode: 'QA',
        slaHours: 4,
        sortOrder: 7,
      },
      {
        key: 'PUBLISH',
        name: 'Publish',
        type: 'PUBLISH',
        assignedRole: 'publisher',
        assignedDepartmentCode: 'PUBLISHING',
        sortOrder: 8,
      },
      { key: 'END', name: 'End', type: 'END', sortOrder: 9 },
    ],
    edges: [
      { from: 'START', to: 'CONTENT', action: 'START' },
      { from: 'CONTENT', to: 'CONTENT_REVIEW', action: 'SUBMIT' },
      { from: 'CONTENT_REVIEW', to: 'CREATIVE', action: 'APPROVE' },
      {
        from: 'CONTENT_REVIEW',
        to: 'CONTENT',
        action: 'REQUEST_CHANGES',
        rework: true,
      },
      { from: 'CREATIVE', to: 'CREATIVE_REVIEW', action: 'SUBMIT' },
      { from: 'CREATIVE_REVIEW', to: 'ACCOUNT_MANAGER', action: 'APPROVE' },
      {
        from: 'CREATIVE_REVIEW',
        to: 'CREATIVE',
        action: 'REQUEST_CHANGES',
        rework: true,
      },
      {
        from: 'ACCOUNT_MANAGER',
        to: 'CLIENT_APPROVAL',
        action: 'SEND_TO_CLIENT',
      },
      {
        from: 'ACCOUNT_MANAGER',
        to: 'CREATIVE',
        action: 'REQUEST_CHANGES',
        rework: true,
      },
      { from: 'CLIENT_APPROVAL', to: 'FINAL_QA', action: 'APPROVE' },
      {
        from: 'CLIENT_APPROVAL',
        to: 'CREATIVE',
        action: 'REQUEST_CHANGES',
        rework: true,
      },
      { from: 'FINAL_QA', to: 'PUBLISH', action: 'COMPLETE_QA' },
      {
        from: 'FINAL_QA',
        to: 'CREATIVE',
        action: 'REQUEST_CHANGES',
        rework: true,
      },
      { from: 'PUBLISH', to: 'END', action: 'PUBLISH' },
    ],
  });

  const templateC = await upsertWorkflowTemplate(agency.id, {
    key: 'template-c-lightweight',
    name: 'Template C — Lightweight',
    nodes: [
      { key: 'START', name: 'Start', type: 'START', sortOrder: 0 },
      {
        key: 'CONTENT',
        name: 'Content',
        type: 'TASK',
        assignedRole: 'content',
        assignedDepartmentCode: 'CONTENT',
        slaHours: 24,
        sortOrder: 1,
      },
      {
        key: 'CREATIVE',
        name: 'Creative',
        type: 'TASK',
        assignedRole: 'creative',
        assignedDepartmentCode: 'CREATIVE',
        slaHours: 48,
        sortOrder: 2,
      },
      {
        key: 'ACCOUNT_MANAGER',
        name: 'Account Manager',
        type: 'APPROVAL',
        assignedRole: 'account_manager',
        assignedDepartmentCode: 'ACCOUNTS',
        slaHours: 12,
        sortOrder: 3,
      },
      {
        key: 'CLIENT_APPROVAL',
        name: 'Client Approval',
        type: 'CLIENT_APPROVAL',
        allowClientVisibility: true,
        slaHours: 24,
        sortOrder: 4,
      },
      {
        key: 'PUBLISH',
        name: 'Publish',
        type: 'PUBLISH',
        assignedRole: 'publisher',
        assignedDepartmentCode: 'PUBLISHING',
        sortOrder: 5,
      },
      { key: 'END', name: 'End', type: 'END', sortOrder: 6 },
    ],
    edges: [
      { from: 'START', to: 'CONTENT', action: 'START' },
      { from: 'CONTENT', to: 'CREATIVE', action: 'SUBMIT' },
      { from: 'CREATIVE', to: 'ACCOUNT_MANAGER', action: 'SUBMIT' },
      {
        from: 'ACCOUNT_MANAGER',
        to: 'CLIENT_APPROVAL',
        action: 'SEND_TO_CLIENT',
      },
      { from: 'CLIENT_APPROVAL', to: 'PUBLISH', action: 'APPROVE' },
      {
        from: 'CLIENT_APPROVAL',
        to: 'CREATIVE',
        action: 'REQUEST_CHANGES',
        rework: true,
      },
      { from: 'PUBLISH', to: 'END', action: 'PUBLISH' },
    ],
  });

  let clientA = await prisma.workspace.findFirst({
    where: { agencyId: agency.id, clientName: 'Client A — Standard' },
  });
  if (!clientA) {
    clientA = await prisma.workspace.create({
      data: {
        agencyId: agency.id,
        clientName: 'Client A — Standard',
        industry: 'Retail',
        website: 'https://example-a.com',
        accountManagerUserId: am.id,
        status: 'active',
        workflowDefinitionId: templateA.id,
        members: {
          create: [
            { userId: am.id, role: 'manager' },
            { userId: content.id, role: 'creator' },
            { userId: creative.id, role: 'creator' },
            { userId: qa.id, role: 'creator' },
            { userId: publisher.id, role: 'creator' },
          ],
        },
        contacts: {
          create: [
            {
              name: 'Priya Client',
              email: 'priya@client-a.com',
              title: 'Marketing Lead',
              isPrimary: true,
            },
          ],
        },
      },
    });
  } else {
    clientA = await prisma.workspace.update({
      where: { id: clientA.id },
      data: {
        accountManagerUserId: am.id,
        website: 'https://example-a.com',
        workflowDefinitionId: templateA.id,
        status: 'active',
      },
    });
  }

  let clientC = await prisma.workspace.findFirst({
    where: { agencyId: agency.id, clientName: 'Client C — Lightweight' },
  });
  if (!clientC) {
    clientC = await prisma.workspace.create({
      data: {
        agencyId: agency.id,
        clientName: 'Client C — Lightweight',
        industry: 'SaaS',
        website: 'https://example-c.com',
        accountManagerUserId: am.id,
        status: 'active',
        workflowDefinitionId: templateC.id,
        approvalChainJson: ['creator', 'client'],
        members: {
          create: [
            { userId: am.id, role: 'manager' },
            { userId: content.id, role: 'creator' },
            { userId: creative.id, role: 'creator' },
          ],
        },
        contacts: {
          create: [
            {
              name: 'Sam Sponsor',
              email: 'sam@client-c.com',
              title: 'Founder',
              isPrimary: true,
            },
          ],
        },
      },
    });
  } else {
    clientC = await prisma.workspace.update({
      where: { id: clientC.id },
      data: { workflowDefinitionId: templateC.id },
    });
  }

  await prisma.auditLog.create({
    data: {
      agencyId: agency.id,
      actorUserId: owner.id,
      action: 'seed.phase4',
      entity: 'agency',
      entityId: agency.id,
      afterJson: {
        users: 6,
        departments: 5,
        clients: [clientA.id, clientC.id],
        workflows: [templateA.id, templateC.id],
      },
    },
  });

  async function upsertClientUser(
    workspaceId: string,
    email: string,
    name: string,
  ) {
    const existing = await prisma.clientUser.findUnique({
      where: { workspaceId_email: { workspaceId, email } },
    });
    if (existing) {
      return prisma.clientUser.update({
        where: { id: existing.id },
        data: { name, passwordHash },
      });
    }
    return prisma.clientUser.create({
      data: { workspaceId, email, name, passwordHash },
    });
  }

  await upsertClientUser(clientA.id, 'priya@client-a.com', 'Priya Client');
  await upsertClientUser(clientC.id, 'sam@client-c.com', 'Sam Sponsor');

  async function upsertStubSocial(
    workspaceId: string,
    platform: Platform,
    label: string,
  ) {
    const externalAccountId = `stub_${platform}_${workspaceId.slice(0, 6)}`;
    return prisma.socialAccount.upsert({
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
        displayName: label,
        accessTokenEnc: encryptToken(`stub-token-${platform}`),
        refreshTokenEnc: encryptToken(`stub-refresh-${platform}`),
        tokenExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        status: 'connected',
      },
      update: {
        displayName: label,
        status: 'connected',
      },
    });
  }

  await upsertStubSocial(clientA.id, 'instagram', 'Client A IG');
  await upsertStubSocial(clientA.id, 'linkedin', 'Client A LinkedIn');
  await upsertStubSocial(clientC.id, 'facebook', 'Client C FB');
  await upsertStubSocial(clientC.id, 'linkedin', 'Client C LinkedIn');

  const defaultTemplates: Array<{
    key: string;
    name: string;
    subjectTemplate: string;
    bodyTemplate: string;
    channelEmail: boolean;
  }> = [
    {
      key: 'workflow.transition',
      name: 'Workflow moved',
      subjectTemplate: '[AgencyFlow] {{title}} — {{action}}',
      bodyTemplate: '{{title}}: {{fromNode}} → {{toNode}} ({{action}})',
      channelEmail: false,
    },
    {
      key: 'workflow.rework',
      name: 'Rework requested',
      subjectTemplate: '[AgencyFlow] Rework needed: {{title}}',
      bodyTemplate:
        'Rework required for "{{title}}". Reason: {{reason}}. Destination: {{toNode}}.',
      channelEmail: true,
    },
    {
      key: 'workflow.client_decision',
      name: 'Client decision',
      subjectTemplate: '[AgencyFlow] Client {{decision}}: {{title}}',
      bodyTemplate: 'Client {{decision}} on "{{title}}". {{reason}}',
      channelEmail: true,
    },
    {
      key: 'comment.mention',
      name: 'Mentioned in a comment',
      subjectTemplate: '[AgencyFlow] You were mentioned',
      bodyTemplate: '{{actorName}} mentioned you: {{snippet}}',
      channelEmail: true,
    },
    {
      key: 'content.assigned',
      name: 'Content assigned',
      subjectTemplate: '[AgencyFlow] Assigned: {{title}}',
      bodyTemplate: 'You were assigned content "{{title}}" ({{statusKey}}).',
      channelEmail: true,
    },
    {
      key: 'workflow.sla_breach',
      name: 'SLA breach',
      subjectTemplate: '[AgencyFlow] SLA {{levelLabel}}: {{title}}',
      bodyTemplate:
        'Task for "{{title}}" ({{clientName}}) at {{nodeName}} is {{levelLabel}}. Due {{dueAt}}.',
      channelEmail: true,
    },
  ];

  for (const t of defaultTemplates) {
    await prisma.notificationTemplate.upsert({
      where: { agencyId_key: { agencyId: agency.id, key: t.key } },
      create: {
        agencyId: agency.id,
        key: t.key,
        name: t.name,
        subjectTemplate: t.subjectTemplate,
        bodyTemplate: t.bodyTemplate,
        channelInApp: true,
        channelEmail: t.channelEmail,
      },
      update: {},
    });
  }

  await prisma.auditLog.create({
    data: {
      agencyId: agency.id,
      actorUserId: owner.id,
      action: 'seed.phase6',
      entity: 'agency',
      entityId: agency.id,
      afterJson: {
        notificationTemplates: defaultTemplates.map((t) => t.key),
        stubSocial: ['instagram', 'linkedin', 'facebook'],
      },
    },
  });

  console.log('Phase 6 seed complete');
  console.log('Agency slug: demo-agency');
  console.log('Password for all users:', DEMO_PASSWORD);
  console.log('Workflow templates:', templateA.key, templateC.key);
  console.log('Notification templates:', defaultTemplates.length);
  console.log('Stub social: IG+LinkedIn (A), FB+LinkedIn (C)');
  console.log('Staff users:');
  console.log('  owner@demo.agency (owner)');
  console.log('  am@demo.agency (account_manager)');
  console.log('  content@demo.agency (content)');
  console.log('  creative@demo.agency (creative)');
  console.log('  qa@demo.agency (qa)');
  console.log('  publisher@demo.agency (publisher)');
  console.log('Client portal users:');
  console.log('  priya@client-a.com (Client A)');
  console.log('  sam@client-c.com (Client C)');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
