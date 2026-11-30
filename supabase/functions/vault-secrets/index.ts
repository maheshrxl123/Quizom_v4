import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { decryptSecret, encryptSecret, maskLast4 } from './crypto.ts';

function resolveAllowedOrigin(req: Request): string {
  const reqOrigin = req.headers.get('Origin') ?? '';
  const publicAppUrl = (Deno.env.get('PUBLIC_APP_URL') ?? '').trim().replace(/\/$/, '');
  const allowlist = new Set<string>([
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ]);
  if (publicAppUrl) {
    try {
      allowlist.add(new URL(publicAppUrl).origin);
    } catch {
      // Ignore malformed PUBLIC_APP_URL
    }
  }
  if (reqOrigin && allowlist.has(reqOrigin)) {
    return reqOrigin;
  }
  return publicAppUrl ? new URL(publicAppUrl).origin : 'http://localhost:3000';
}

function buildCorsHeaders(req: Request): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': resolveAllowedOrigin(req),
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

function json(req: Request, data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...buildCorsHeaders(req), 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(req) });
  }

  if (req.method !== 'POST') {
    return json(req, { error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const encryptionKey = Deno.env.get('APP_ENCRYPTION_KEY');
  const previousKey = Deno.env.get('APP_ENCRYPTION_KEY_PREVIOUS');
  const publicAppUrl = (Deno.env.get('PUBLIC_APP_URL') ?? '').trim().replace(/\/$/, '');

  if (!supabaseUrl || !anonKey || !serviceKey) {
    return json(req, { error: 'Server Supabase configuration missing' }, 500);
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return json(req, { error: 'Missing authorization token' }, 401);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const adminClient = createClient(supabaseUrl, serviceKey);

  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData.user) {
    return json(req, { error: 'Unauthorized' }, 401);
  }

  const { data: profile, error: profErr } = await adminClient
    .from('profiles')
    .select('id, role_key, status')
    .eq('id', userData.user.id)
    .single();

  if (profErr || !profile || profile.role_key !== 'super_admin' || profile.status !== 'ACTIVE') {
    return json(req, { error: 'Super Admin privileges required' }, 403);
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return json(req, { error: 'Invalid JSON payload' }, 400);
  }

  const action = String(body.action ?? '');

  // Safe status query (never returns ciphertext or plaintext)
  if (action === 'status') {
    const [{ data: settings, error: sErr }, { data: secrets, error: kErr }, { data: keyVerRow }] = await Promise.all([
      adminClient.from('integration_settings').select('*').order('provider'),
      adminClient.from('integration_secrets').select('provider, key_name, last4, key_version, updated_at'),
      adminClient.from('settings').select('value').eq('key', 'security.encryption_key_version').maybeSingle(),
    ]);

    if (sErr || kErr) {
      return json(req, { error: 'Failed to load integration status' }, 500);
    }

    return json(req, {
      encryption_ready: Boolean(encryptionKey && encryptionKey.trim().length > 0),
      key_version: Number((keyVerRow?.value as { current_version?: number } | null)?.current_version ?? 1),
      public_app_url: publicAppUrl,
      integrations: settings ?? [],
      secrets_meta: secrets ?? [],
    });
  }

  // All mutating actions require Super Admin password re-authentication (PRD 2.4)
  async function verifyReauth(password: unknown): Promise<boolean> {
    if (typeof password !== 'string' || password.length === 0 || !userData.user?.email) {
      return false;
    }
    const verifyClient = createClient(supabaseUrl!, anonKey!);
    const { error } = await verifyClient.auth.signInWithPassword({
      email: userData.user.email,
      password,
    });
    return !error;
  }

  if (action === 'set_secret') {
    if (!encryptionKey) {
      return json(req, { error: 'APP_ENCRYPTION_KEY is not configured in Supabase secrets' }, 500);
    }
    if (!(await verifyReauth(body.reauth_password))) {
      return json(req, { error: 'Re-authentication failed. Please verify your Super Admin password.' }, 403);
    }

    const provider = String(body.provider ?? '').trim();
    const mode = String(body.mode ?? 'configured').trim();

    const entries: Array<{ key_name: string; secret_value: string }> = [];
    if (Array.isArray(body.secrets)) {
      for (const item of body.secrets as Array<Record<string, unknown>>) {
        const k = String(item.key_name ?? '').trim();
        const v = String(item.secret_value ?? '').trim();
        if (k && v) entries.push({ key_name: k, secret_value: v });
      }
    } else {
      const keyName = String(body.key_name ?? '').trim();
      const secretValue = String(body.secret_value ?? '').trim();
      if (keyName && secretValue) {
        entries.push({ key_name: keyName, secret_value: secretValue });
      }
    }

    if (!provider || entries.length === 0) {
      return json(req, { error: 'provider and at least one secret key/value are required' }, 400);
    }

    for (const entry of entries) {
      if (provider === 'payments' && entry.key_name === 'key_id') {
        if (mode === 'test' && !entry.secret_value.startsWith('rzp_test_')) {
          return json(req, { error: 'Test mode requires an rzp_test_ Key ID' }, 400);
        }
        if (mode === 'live' && !entry.secret_value.startsWith('rzp_live_')) {
          return json(req, { error: 'Live mode requires an rzp_live_ Key ID' }, 400);
        }
      }
    }

    const { data: keyVerRow } = await adminClient
      .from('settings')
      .select('value')
      .eq('key', 'security.encryption_key_version')
      .maybeSingle();
    const keyVersion = Number((keyVerRow?.value as { current_version?: number } | null)?.current_version ?? 1);

    const savedMeta: Array<{ key_name: string; last4: string; key_version: number }> = [];

    for (const entry of entries) {
      const { ciphertext, nonce } = await encryptSecret(entry.secret_value, encryptionKey);
      const last4 = maskLast4(entry.secret_value);

      const { error: upErr } = await adminClient
        .from('integration_secrets')
        .upsert(
          {
            provider,
            key_name: entry.key_name,
            ciphertext,
            nonce,
            key_version: keyVersion,
            last4,
            updated_by: profile.id,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'provider,key_name' },
        );

      if (upErr) {
        return json(req, { error: `Failed to store encrypted secret "${entry.key_name}"` }, 500);
      }

      savedMeta.push({ key_name: entry.key_name, last4, key_version: keyVersion });

      await adminClient.from('audit_logs').insert({
        actor_id: profile.id,
        actor_role: profile.role_key,
        action: 'integration_secret.saved',
        target_type: 'integration',
        target_id: `${provider}:${entry.key_name}`,
        source: 'web',
        metadata: { last4, key_version: keyVersion, mode },
      });
    }

    await adminClient
      .from('integration_settings')
      .update({
        mode: ['unconfigured', 'test', 'live', 'configured'].includes(mode) ? mode : 'configured',
        updated_by: profile.id,
        updated_at: new Date().toISOString(),
      })
      .eq('provider', provider);

    return json(req, {
      ok: true,
      provider,
      key_name: savedMeta[0]?.key_name,
      last4: savedMeta[0]?.last4,
      key_version: keyVersion,
      saved: savedMeta,
    });
  }

  if (action === 'remove_secret') {
    if (!(await verifyReauth(body.reauth_password))) {
      return json(req, { error: 'Re-authentication failed. Please verify your Super Admin password.' }, 403);
    }
    const provider = String(body.provider ?? '').trim();
    const keyName = String(body.key_name ?? '').trim();
    const removeAll = Boolean(body.remove_all);

    if (!provider || (!keyName && !removeAll)) {
      return json(req, { error: 'provider and key_name (or remove_all) are required' }, 400);
    }

    if (removeAll) {
      await adminClient.from('integration_secrets').delete().eq('provider', provider);
    } else {
      await adminClient.from('integration_secrets').delete().eq('provider', provider).eq('key_name', keyName);
    }

    const { count } = await adminClient
      .from('integration_secrets')
      .select('id', { count: 'exact', head: true })
      .eq('provider', provider);

    if ((count ?? 0) === 0) {
      await adminClient
        .from('integration_settings')
        .update({
          mode: 'unconfigured',
          is_enabled: false,
          last_test_status: null,
          last_test_message: null,
          updated_by: profile.id,
          updated_at: new Date().toISOString(),
        })
        .eq('provider', provider);
    }

    await adminClient.from('audit_logs').insert({
      actor_id: profile.id,
      actor_role: profile.role_key,
      action: 'integration_secret.removed',
      target_type: 'integration',
      target_id: removeAll ? `${provider}:*` : `${provider}:${keyName}`,
      source: 'web',
      metadata: { remove_all: removeAll },
    });

    return json(req, { ok: true });
  }

  if (action === 'test_connection') {
    if (!encryptionKey) {
      return json(req, { error: 'APP_ENCRYPTION_KEY is not configured' }, 500);
    }
    const provider = String(body.provider ?? '').trim();
    const { data: rows } = await adminClient
      .from('integration_secrets')
      .select('key_name, ciphertext, nonce, last4')
      .eq('provider', provider);

    if (!rows || rows.length === 0) {
      return json(req, { ok: false, message: 'No credentials stored for this integration yet.' }, 400);
    }

    try {
      for (const row of rows) {
        await decryptSecret(row.ciphertext, row.nonce, encryptionKey, previousKey);
      }

      const nowIso = new Date().toISOString();
      await adminClient
        .from('integration_settings')
        .update({
          last_tested_at: nowIso,
          last_test_status: 'ok',
          last_test_message: `Verified ${rows.length} encrypted credential(s) in server memory`,
          updated_by: profile.id,
        })
        .eq('provider', provider);

      await adminClient.from('audit_logs').insert({
        actor_id: profile.id,
        actor_role: profile.role_key,
        action: 'integration_secret.tested',
        target_type: 'integration',
        target_id: provider,
        source: 'web',
        metadata: { status: 'ok', count: rows.length },
      });

      return json(req, { ok: true, message: `Decrypted and verified ${rows.length} credential(s) in server memory.` });
    } catch {
      const nowIso = new Date().toISOString();
      await adminClient
        .from('integration_settings')
        .update({
          last_tested_at: nowIso,
          last_test_status: 'error',
          last_test_message: 'Decryption failed; verify APP_ENCRYPTION_KEY.',
          updated_by: profile.id,
        })
        .eq('provider', provider);
      return json(req, { ok: false, message: 'Decryption failed; verify APP_ENCRYPTION_KEY.' }, 500);
    }
  }

  if (action === 'rotate_keys') {
    if (!encryptionKey) {
      return json(req, { error: 'APP_ENCRYPTION_KEY is not configured' }, 500);
    }
    if (!(await verifyReauth(body.reauth_password))) {
      return json(req, { error: 'Re-authentication failed. Please verify your Super Admin password.' }, 403);
    }

    const { data: keyVerRow } = await adminClient
      .from('settings')
      .select('value')
      .eq('key', 'security.encryption_key_version')
      .maybeSingle();
    const nextVersion = Number((keyVerRow?.value as { current_version?: number } | null)?.current_version ?? 1) + 1;

    const { data: secrets } = await adminClient.from('integration_secrets').select('*');
    let rotated = 0;
    for (const row of secrets ?? []) {
      const plain = await decryptSecret(row.ciphertext, row.nonce, encryptionKey, previousKey);
      const { ciphertext, nonce } = await encryptSecret(plain, encryptionKey);
      await adminClient
        .from('integration_secrets')
        .update({
          ciphertext,
          nonce,
          key_version: nextVersion,
          updated_by: profile.id,
          updated_at: new Date().toISOString(),
        })
        .eq('id', row.id);
      rotated++;
    }

    await adminClient
      .from('settings')
      .upsert(
        {
          key: 'security.encryption_key_version',
          value: { current_version: nextVersion },
          is_public: false,
          updated_by: profile.id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'key' },
      );

    await adminClient.from('audit_logs').insert({
      actor_id: profile.id,
      actor_role: profile.role_key,
      action: 'security.keys_rotated',
      target_type: 'integration_secrets',
      target_id: 'all',
      source: 'web',
      metadata: { rotated_count: rotated, key_version: nextVersion },
    });
    return json(req, { ok: true, rotated, key_version: nextVersion });
  }

  return json(req, { error: `Unsupported action: ${action}` }, 400);
});
