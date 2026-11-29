import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'node:path';

const ALLOWED_VITE_VARS = new Set(['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY']);
const FORBIDDEN_SECRET_PATTERNS = [
  /SERVICE_ROLE/i,
  /ENCRYPTION_KEY/i,
  /SECRET/i,
  /PASSWORD/i,
  /DB_URL/i,
  /RAZORPAY/i,
  /OPENAI/i,
  /GEMINI/i,
  /ANTHROPIC/i,
  /TELEGRAM/i,
  /BOT_TOKEN/i,
  /SMTP/i,
  /VAPID_PRIVATE/i,
];

// Vercel injects VITE_VERCEL_* variables into process.env at build time.
// These are platform CI/CD metadata, not secrets, and must not be blocked.
const VERCEL_VITE_PREFIX = 'VITE_VERCEL_';

export function validateViteEnv(envObj: Record<string, string | undefined>): void {
  for (const key of Object.keys(envObj)) {
    if (!key.startsWith('VITE_')) continue;
    if (key.startsWith(VERCEL_VITE_PREFIX)) continue;
    if (FORBIDDEN_SECRET_PATTERNS.some((re) => re.test(key))) {
      throw new Error(
        `[Quizom Build Guard] Forbidden secret-like variable "${key}" starts with VITE_. Secrets must never be exposed to the browser.`,
      );
    }
    if (!ALLOWED_VITE_VARS.has(key)) {
      throw new Error(
        `[Quizom Build Guard] Disallowed browser env variable "${key}". Only VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY may start with VITE_.`,
      );
    }
  }
}

function quizomEnvGuardPlugin(mode: string): Plugin {
  return {
    name: 'quizom-env-guard',
    configResolved() {
      const loaded = loadEnv(mode, process.cwd(), 'VITE_');
      validateViteEnv(loaded);
      validateViteEnv(process.env);
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [
    quizomEnvGuardPlugin(mode),
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'icons/icon-192.svg', 'icons/icon-512.svg'],
      manifest: {
        name: 'Quizom — Learn, Practice & CBT',
        short_name: 'Quizom',
        description: 'Free-first competitive exam learning, practice, CBT mock tests and mistake revision.',
        theme_color: '#2563EB',
        background_color: '#F8FAFC',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icons/icon-192.svg', sizes: '192x192', type: 'image/svg+xml' },
          { src: '/icons/icon-512.svg', sizes: '512x512', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/.*\.supabase\.co\/rest\/v1\/(categories|subcategories|exams|modules_state|settings)/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'quizom-public-config',
              expiration: { maxEntries: 30, maxAgeSeconds: 3600 },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@config': path.resolve(__dirname, 'config'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          query: ['@tanstack/react-query', '@tanstack/react-table'],
          charts: ['recharts'],
          supabase: ['@supabase/supabase-js'],
        },
      },
    },
  },
}));
