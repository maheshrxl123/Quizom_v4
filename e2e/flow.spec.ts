import { test, expect } from '@playwright/test';
import { adminClient, provisionContent } from './support/fixtures';

/**
 * P1 acceptance #2 end-to-end loop:
 * Register -> Verify -> Select Exam -> Practice -> CBT -> Submit -> Result -> Mistakes
 *
 * Requires a real (local or dedicated staging) Supabase and a built app.
 * Skips cleanly when the service-role key is not configured, so it never runs
 * against production and never blocks local unit/lint/typecheck runs.
 */

const hasEnv = Boolean(process.env.VITE_SUPABASE_URL && process.env.VITE_SUPABASE_ANON_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY);

test('student can complete the full P1 learning loop', async ({ page }) => {
  test.skip(!hasEnv, 'E2E needs VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY (local/staging only)');

  const admin = adminClient();
  const fixtures = await provisionContent(admin);
  const studentPassword = `Aa1!${Math.random().toString(36).slice(2, 10)}`;
  let studentId: string | undefined;

  try {
    // --- Register (UI) ---
    await page.goto('/register');
    await page.locator('#reg-name').fill('E2E Student');
    await page.locator('#reg-email').fill(fixtures.studentEmail);
    await page.locator('#reg-pass').fill(studentPassword);
    await page.getByRole('button', { name: /^register$/i }).click();

    // --- Verify (simulate the emailed confirmation link via admin API) ---
    await page.waitForURL(/\/(verify|onboarding)/);
    const { data: list } = await admin.auth.admin.listUsers();
    studentId = list.users.find((u) => u.email === fixtures.studentEmail)?.id;
    expect(studentId, 'student auth user was created').toBeTruthy();
    await admin.auth.admin.updateUserById(studentId!, { email_confirm: true });

    // --- Login (UI) ---
    await page.goto('/login');
    await page.locator('#login-email').fill(fixtures.studentEmail);
    await page.locator('#login-password').fill(studentPassword);
    await page.getByRole('button', { name: /^login$/i }).click();

    // --- Select Exam (onboarding) ---
    await page.waitForURL(/\/(onboarding|home)/);
    if (new URL(page.url()).pathname.startsWith('/onboarding')) {
      await page.locator('#ob-handle').fill(`e2e${Math.random().toString(36).slice(2, 6)}`);
      await page.locator('#ob-cat').selectOption({ index: 1 });
      await page.locator('#ob-exam').selectOption({ index: 1 });
      await page.getByRole('button', { name: /finish|save/i }).click();
      await page.waitForURL(/\/home/);
    }
    await expect(page.getByText(/home|होम/i).first()).toBeVisible();

    // --- Practice ---
    await page.goto('/practice');
    await page.locator('#pr-exam').selectOption({ index: 1 });
    await page.getByRole('button', { name: /start/i }).first().click();
    // answer the first question (first option row) and check/save
    await page.locator('.qz-option, [role="radio"], label').first().click();
    await page.getByRole('button', { name: /check answer|save & next|next|submit/i }).first().click();

    // --- CBT: instructions -> runner -> answer -> submit ---
    await page.goto('/test');
    await page.getByText(new RegExp(fixtures.testId ? 'E2E Mock' : 'E2E Mock')).first().click();
    await page.getByRole('button', { name: /start|begin|instructions/i }).first().click();
    await page.waitForURL(/\/cbt\/.+\/run/);
    await page.locator('.qz-option, [role="radio"], label').first().click();
    await page.getByRole('button', { name: /save & next/i }).click();
    await page.getByRole('button', { name: /^submit$/i }).click();
    // confirm dialog
    await page.getByRole('dialog').getByRole('button', { name: /^submit$/i }).click();

    // --- Result (server scored) ---
    await page.waitForURL(/\/results\//);
    await expect(page.getByText(/score|अंक/i).first()).toBeVisible();

    // --- Mistakes ---
    await page.goto('/mistakes');
    await expect(page.getByText(/mistake|गलतियाँ/i).first()).toBeVisible();
  } finally {
    if (studentId) await admin.auth.admin.deleteUser(studentId).catch(() => {});
    await fixtures.cleanup();
  }
});