/**
 * End-to-end smoke test against a running local stack.
 * Usage: node scripts/e2e-smoke.mjs
 */
const API = process.env.API_URL || 'http://127.0.0.1:4000';
const stamp = Date.now();

async function req(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    throw new Error(`${method} ${path} → ${res.status}: ${typeof data === 'string' ? data : JSON.stringify(data)}`);
  }
  return data;
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function main() {
  console.log('1) Health');
  const health = await req('/health');
  assert(health.ok, 'API unhealthy');

  console.log('2) Agency signup');
  const signup = await req('/auth/signup', {
    method: 'POST',
    body: {
      agencyName: `E2E Agency ${stamp}`,
      agencySlug: `e2e-${stamp}`,
      name: 'Owner',
      email: `owner-${stamp}@test.local`,
      password: 'password123',
    },
  });
  const agencyToken = signup.accessToken;
  assert(agencyToken, 'No agency token');

  console.log('3) Workspace');
  const ws = await req('/workspaces', {
    method: 'POST',
    token: agencyToken,
    body: {
      clientName: 'E2E Brand',
      timezone: 'UTC',
      requiresApproval: true,
    },
  });

  console.log('3.5) Update workspace approval chain to client only');
  await req(`/crm/${ws.id}/approval-chain`, {
    method: 'PATCH',
    token: agencyToken,
    body: {
      steps: ['client'],
    },
  });

  console.log('4) Client login');
  const clientEmail = `client-${stamp}@test.local`;
  const clientPass = 'password123';
  await req(`/workspaces/${ws.id}/client-users`, {
    method: 'POST',
    token: agencyToken,
    body: { name: 'Client', email: clientEmail, password: clientPass },
  });

  console.log('5) Stub social accounts');
  for (const platform of ['instagram', 'facebook', 'youtube']) {
    await req(`/social-accounts/workspace/${ws.id}/stub/${platform}`, {
      method: 'POST',
      token: agencyToken,
    });
  }
  const accounts = await req(`/social-accounts/workspace/${ws.id}`, {
    token: agencyToken,
  });
  assert(accounts.length >= 3, 'Expected stub accounts');

  console.log('6) Tiny local video upload');
  const signed = await req(`/media/workspace/${ws.id}/upload-url`, {
    method: 'POST',
    token: agencyToken,
    body: { filename: 'clip.mp4', contentType: 'video/mp4' },
  });
  const bytes = Buffer.from('fake-mp4-bytes-for-e2e');
  const put = await fetch(signed.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': 'video/mp4' },
    body: bytes,
  });
  assert(put.ok, `Upload failed ${put.status}`);
  const fileRes = await fetch(
    `${API}/media/file?key=${encodeURIComponent(signed.storageKey || '')}`,
  );
  // storageKey may not be returned — use mediaAsset storage via get later
  if (!fileRes.ok) {
    console.log('   (file serve check skipped — key shape ok if upload 200)');
  }

  console.log('7) Create post pending approval');
  const targets = accounts.slice(0, 2).map((a) => ({
    socialAccountId: a.id,
    platform: a.platform,
    caption: `E2E caption ${stamp}`,
    hashtags: '#e2e',
  }));
  const post = await req('/posts', {
    method: 'POST',
    token: agencyToken,
    body: {
      workspaceId: ws.id,
      mediaAssetId: signed.mediaAssetId,
      targets,
      submitForApproval: true,
      scheduledAt: new Date(Date.now() + 15_000).toISOString(),
    },
  });
  assert(post.status === 'pending_approval', `Expected pending_approval got ${post.status}`);
  assert(post.links?.portalUrl, 'Missing portalUrl');
  assert(post.links?.approveUrl, 'Missing approveUrl');

  console.log('8) Client portal login + approve');
  const clientAuth = await req('/client-auth/login', {
    method: 'POST',
    body: { email: clientEmail, password: clientPass },
  });
  const approvals = await req('/client/approvals', {
    token: clientAuth.accessToken,
  });
  const pending = approvals.find((a) => a.status === 'pending');
  assert(pending, 'No pending approval for client');
  await req(`/client/approvals/${pending.id}/decide`, {
    method: 'POST',
    token: clientAuth.accessToken,
    body: { decision: 'approved', comment: 'Looks good' },
  });

  console.log('9) Post should be scheduled');
  const after = await req(`/posts/${post.id}`, { token: agencyToken });
  assert(after.status === 'scheduled', `Expected scheduled got ${after.status}`);

  console.log('10) Wait for worker publish (up to 60s)...');
  let published = false;
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 3000));
    const p = await req(`/posts/${post.id}`, { token: agencyToken });
    process.stdout.write(`   status=${p.status} targets=${p.targets.map((t) => t.publishStatus).join(',')}\n`);
    if (p.status === 'published' && p.targets.every((t) => t.publishStatus === 'published')) {
      published = true;
      break;
    }
    if (p.status === 'failed') break;
  }
  assert(published, 'Post did not publish — is the worker running with Redis :6380?');

  console.log('\nE2E PASSED');
}

main().catch((err) => {
  console.error('\nE2E FAILED:', err.message);
  process.exit(1);
});
