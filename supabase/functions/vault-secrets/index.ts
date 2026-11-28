import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { decryptSecret, encryptSecret, maskLast4 } from './crypto.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const encryptionKey = Deno.env.get('APP_ENCRYPTION_KEY');
  const previousKey = Deno.env.get('APP_ENCRYPTION_KEY_PREVIOUS');

  if (!supabaseUrl || !anonKey || !serviceKey) {
    return json({ error: 'Server Supabase configuration missing' }, 500);
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return json({ error: 'Missing authorization token' }, 401);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const adminClient = createClient(supabaseUrl, serviceKey);

  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData.user) {
    return json({ error: 'Unauthorized' }, 401);
  }

  const { data: profile, error: profErr } = await adminClient
    .from('profiles')
    .select('id, role_key, status')
    .eq('id', userData.user.id)
    .single();

  if (profErr || !profile || profile.role_key !== 'super_admin' || profile.status !== 'ACTIVE') {
    return json({ error: 'Super Admin privileges required' }, 403);
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return json({ error: 'Invalid JSON payload' }, 400);
  }

  const action = String(body.action ?? '');

  // Safe status query (never returns ciphertext or plaintext)
  if (action === 'status') {
    const [{ data: settings, error: sErr }, { data: secrets, error: kErr }] = await Promise.all([
      adminClient.from('integration_settings').select('*').order('provider'),
      adminClient.from('integration_secrets').select('provider, key_name, last4, key_version, updated_at'),
    ]);

    if (sErr || kErr) {
      return json({ error: 'Failed to load integration status' }, 500);
    }

    return json({
      encryption_ready: Boolean(encryptionKey && encryptionKey.trim().length > 0),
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
      return json({ error: 'APP_ENCRYPTION_KEY is not configured in Supabase secrets' }, 500);
    }
    if (!(await verifyReauth(body.reauth_password))) {
      return json({ error: 'Re-authentication failed. Please verify your Super Admin password.' }, 403);
    }

    const provider = String(body.provider ?? '');
    const keyName = String(body.key_name ?? '');
    const secretValue = String(body.secret_value ?? '').trim();
    const mode = String(body.mode ?? 'configured');

    if (!provider || !keyName || !secretValue) {
      return json({ error: 'provider, key_name, and secret_value are required' }, 400);
    }

    if (provider === 'payments' && keyName === 'key_id') {
      if (mode === 'test' && !secretValue.startsWith('rzp_test_')) {
        return json({ error: 'Test mode requires an rzp_test_ Key ID' }, 400);
      }
      if (mode === 'live' && !secretValue.startsWith('rzp_live_')) {
        return json({ error: 'Live mode requires an rzp_live_ Key ID' }, 400);
      }
    }

    const { data: keyVerRow } = await adminClient
      .from('settings')
      .select('value')
      .eq('key', 'security.encryption_key_version')
      .maybeSingle();
    const keyVersion = Number((keyVerRow?.value as { current_version?: number } | null)?.current_version ?? 1);

    const { ciphertext, nonce } = await encryptSecret(secretValue, encryptionKey);
    const last4 = maskLast4(secretValue);

    const { error: upErr } = await adminClient
      .from('integration_secrets')
      .upsert(
        {
          provider,
          key_name: keyName,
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
      return json({ error: 'Failed to store encrypted secret' }, 500);
    }

    await adminClient
      .from('integration_settings')
      .update({
        mode: ['unconfigured', 'test', 'live', 'configured'].includes(mode) ? mode : 'configured',
        updated_by: profile.id,
        updated_at: new Date().toISOString(),
      })
      .eq('provider', provider);

    await adminClient.from('audit_logs').insert({
      actor_id: profile.id,
      actor_role: profile.role_key,
      action: 'integration_secret.saved',
      target_type: 'integration',
      target_id: `${provider}:${keyName}`,
      source: 'web',
      metadata: { last4, key_version: keyVersion, mode },
    });

    return json({ ok: true, provider, key_name: keyName, last4, key_version: keyVersion });
  }

  if (action === 'remove_secret') {
    if (!(await verifyReauth(body.reauth_password))) {
      return json({ error: 'Re-authentication failed. Please verify your Super Admin password.' }, 403);
    }
    const provider = String(body.provider ?? '');
    const keyName = String(body.key_name ?? '');
    if (!provider || !keyName) {
      return json({ error: 'provider and key_name are required' }, 400);
    }

    await adminClient.from('integration_secrets').delete().eq('provider', provider).eq('key_name', keyName);

    const { count } = await adminClient
      .from('integration_secrets')
      .select('id', { count: 'exact', head: true })
      .eq('provider', provider);

    if ((count ?? 0) === 0) {
      await adminClient
        .from('integration_settings')
        .update({ mode: 'unconfigured', is_enabled: false, updated_by: profile.id, updated_at: new Date().toISOString() })
        .eq('provider', provider);
    }

    await adminClient.from('audit_logs').insert({
      actor_id: profile.id,
      actor_role: profile.role_key,
      action: 'integration_secret.removed',
      target_type: 'integration',
      target_id: `${provider}:${keyName}`,
      source: 'web',
      metadata: {},
    });

    return json({ ok: true });
  }

  if (action === 'test_connection') {
    if (!encryptionKey) {
      return json({ error: 'APP_ENCRYPTION_KEY is not configured' }, 500);
    }
    const provider = String(body.provider ?? '');
    const { data: rows } = await adminClient
      .from('integration_secrets')
      .select('key_name, ciphertext, nonce, last4')
      .eq('provider', provider);

    if (!rows || rows.length === 0) {
      return json({ ok: false, message: 'No credentials stored for this integration yet.' }, 400);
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

      return json({ ok: true, message: `Decrypted and verified ${rows.length} credential(s) in server memory.` });
    } catch {
      return json({ ok: false, message: 'Decryption failed; verify APP_ENCRYPTION_KEY.' }, 500);
    }
  }

  if (action === 'rotate_keys') {
    if (!encryptionKey) {
      return json({ error: 'APP_ENCRYPTION_KEY is not configured' }, 500);
    }
    if (!(await verifyReauth(body.reauth_password))) {
      return json({ error: 'Re-authentication failed' }, 403);
    }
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
          key_version: Number(row.key_version ?? 1) + 1,
          updated_by: profile.id,
          updated_at: new Date().toISOString(),
        })
        .eq('id', row.id);
      rotated++;
    }
    await adminClient.from('audit_logs').insert({
      actor_id: profile.id,
      actor_role: profile.role_key,
      action: 'security.keys_rotated',
      target_type: 'integration_secrets',
      target_id: 'all',
      source: 'web',
      metadata: { rotated_count: rotated },
    });
    return json({ ok: true, rotated });
  }

  return json({ error: `Unsupported action: ${action}` }, 400);
});
