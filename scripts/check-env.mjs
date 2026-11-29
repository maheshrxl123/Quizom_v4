import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

const ALLOWED_TIER1_ENV = new Set([
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_DB_URL',
  'APP_ENCRYPTION_KEY',
  'APP_ENCRYPTION_KEY_PREVIOUS',
  'PUBLIC_APP_URL',
]);

const FORBIDDEN_INTEGRATION_NAMES = [
  /OPENAI/i,
  /GEMINI/i,
  /ANTHROPIC/i,
  /OPENROUTER/i,
  /TELEGRAM/i,
  /BOT_TOKEN/i,
  /RAZORPAY/i,
  /SMTP/i,
  /VAPID/i,
  /SERVICE_ROLE/i,
  /ENCRYPTION_KEY/i,
  /SECRET/i,
  /PASSWORD/i,
  /DB_URL/i,
];

function checkEnvFile(filePath, strictKeys = false) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  const parsed = dotenv.parse(content);

  for (const key of Object.keys(parsed)) {
    if (key.startsWith('VITE_')) {
      if (FORBIDDEN_INTEGRATION_NAMES.some((re) => re.test(key))) {
        throw new Error(`[check-env] Forbidden secret-like VITE_ variable "${key}" in ${filePath}`);
      }
      if (!ALLOWED_TIER1_ENV.has(key)) {
        throw new Error(`[check-env] Disallowed VITE_ variable "${key}" in ${filePath}`);
      }
    }
    if (strictKeys && !ALLOWED_TIER1_ENV.has(key)) {
      throw new Error(
        `[check-env] Disallowed variable "${key}" in ${filePath}. Only the 7 Tier 1 variables are allowed.`,
      );
    }
  }
}

function scanSourceForDisallowedEnv(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanSourceForDisallowedEnv(full);
    } else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) {
      const text = fs.readFileSync(full, 'utf8');
      const matches = text.matchAll(/import\.meta\.env\.([A-Z0-9_]+)/g);
      for (const m of matches) {
        const key = m[1];
        if (!['MODE', 'DEV', 'PROD', 'SSR', 'BASE_URL'].includes(key) && !ALLOWED_TIER1_ENV.has(key)) {
          throw new Error(`[check-env] Disallowed import.meta.env.${key} in ${full}`);
        }
      }
    }
  }
}

const root = process.cwd();
checkEnvFile(path.join(root, '.env.example'), true);
checkEnvFile(path.join(root, '.env'), true);
checkEnvFile(path.join(root, '.env.local'), true);
scanSourceForDisallowedEnv(path.join(root, 'src'));

// Also check active process.env for any leaked VITE_ secrets.
// Allow Vercel's own VITE_VERCEL_* variables (platform-injected CI/CD metadata, not secrets).
const VERCEL_VITE_PREFIX = 'VITE_VERCEL_';
for (const key of Object.keys(process.env)) {
  if (key.startsWith(VERCEL_VITE_PREFIX)) continue;
  if (key.startsWith('VITE_') && !ALLOWED_TIER1_ENV.has(key)) {
    throw new Error(`[check-env] Disallowed process.env.${key}`);
  }
}

console.log('[check-env] Tier 1 environment guard passed.');
