import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { createClient } from '@supabase/supabase-js';

async function main() {
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Error: VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in your environment or .env');
    process.exit(1);
  }

  const rl = readline.createInterface({ input, output });
  try {
    console.log('=== Quizom First-Run Super Admin Bootstrap ===');
    console.log('Creates the first Super Admin account. Never seeds demo content or users.\n');

    const email = (await rl.question('Super Admin Email: ')).trim().toLowerCase();
    const fullName = (await rl.question('Full Name (optional): ')).trim() || 'Super Admin';
    const handle = (await rl.question('Handle (3-24 chars a-z0-9_, e.g. owner_quizom): ')).trim().toLowerCase();
    const password = await rl.question('Password (min 8 chars): ');

    if (!email || !email.includes('@')) {
      throw new Error('A valid email is required.');
    }
    if (!password || password.length < 8) {
      throw new Error('Password must be at least 8 characters.');
    }
    if (handle && !/^[a-z0-9_]{3,24}$/.test(handle)) {
      throw new Error('Handle must be 3-24 characters using a-z, 0-9, or _.');
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Verify system reference seeds exist
    const { data: roles, error: rolesErr } = await admin.from('roles').select('key');
    if (rolesErr || !roles || roles.length === 0) {
      throw new Error('Reference seeds missing. Run database migrations first (npm run migrate).');
    }

    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });

    if (createErr || !created.user) {
      throw new Error(`Failed to create auth user: ${createErr?.message ?? 'unknown error'}`);
    }

    const { error: profErr } = await admin
      .from('profiles')
      .update({
        role_key: 'super_admin',
        full_name: fullName,
        handle: handle || null,
        onboarding_completed: true,
        status: 'ACTIVE',
      })
      .eq('id', created.user.id);

    if (profErr) {
      throw new Error(`Created auth user but failed to elevate profile: ${profErr.message}`);
    }

    await admin.from('audit_logs').insert({
      actor_id: created.user.id,
      actor_role: 'super_admin',
      action: 'system.bootstrap_super_admin',
      target_type: 'profile',
      target_id: created.user.id,
      source: 'cli',
      metadata: { email },
    });

    console.log(`\nBootstrap complete! Super Admin created for ${email} (id: ${created.user.id}).`);
    console.log('Log in at the web app to open the empty-state onboarding checklist.');
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
