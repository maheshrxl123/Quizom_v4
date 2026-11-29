# QUIZOM

## Product Requirements Document (PRD)

| | |
| --- | --- |
| **Version** | 4 |
| **Owner** | Quizom (Super Admin = Owner) |
| **Type** | Private, hosted, free-first competitive-exam learning platform: practice, PYQs, CBT mock tests, courses, revision, analytics, Q-Coins, optional Razorpay payments, Student AI, Admin AI Agent |
| **Model** | One hosted platform run by the Owner for all students. Not self-hosted, not open source |
| **Stack** | React 18 + Vite + TypeScript (installable PWA); Supabase (PostgreSQL, Auth, RLS, Storage, Edge Functions); Vercel hosting |
| **URL** | `https://quizom.vercel.app` |
| **Charts / Icons** | Recharts / Tabler Icons only, no emoji |
| **Languages** | UI: English, Hindi. AI input and search also accept Hinglish |
| **Design** | Quizom Premium Light: Primary `#2563EB`, font Inter |
| **Platforms** | Responsive web PWA (mobile, tablet, desktop). Android APK later and optional (wrapper around the PWA) |
| **Payments** | Optional Razorpay module (INR), off by default, set up entirely from Admin Settings |

Figures marked **(verify)** depend on provider limits or terms that change; check current provider documentation.

---

## 1. Overview

Quizom is a free-first exam-preparation platform. Students learn, practice, take server-scored CBT mock tests, analyse results and revise mistakes. Q-Coins reward meaningful learning and unlock optional extras. Optional paid products can be sold through Razorpay. Exam Packs configure each exam family (SSC, Banking, Railway, UPSC, JEE/NEET, state exams). The Owner runs the platform from an Admin panel with a **module system** and **configurable settings**, and an **Admin AI Agent** that helps create content and run the platform, from the web or from an optional **Telegram bot**.

Core loop: `Learn → Practice → Test → Analyze → Improve → Revise`

Philosophy: **Learning first. Money optional. Q-Coins useful. Progress protected.**

### 1.1 Goals

1. A new student can pick an exam and start a practice set in under one minute.
2. Scoring, Q-Coins, entitlements and referrals are always correct and server-authoritative.
3. One codebase serves many exams through Exam Packs.
4. The Owner turns features on or off from Admin without a redeploy; only developers change structure, through code.
5. Core learning stays meaningfully free.
6. Student progress and historical results are never lost or rewritten.
7. The Admin AI Agent speeds up content creation and operations and never changes data without approval.
8. Student AI costs stay under a budget the Owner controls.
9. **Phase 1 is a complete, usable web app.** Every later phase is an add-on that adds one capability at a time and never breaks what already works.
10. Only the credentials a basic web app needs live in `.env` and Vercel. Every optional integration (AI, Telegram, Razorpay, email, push) is configured from Admin and stored encrypted in the database.
11. **No demo data.** The platform never ships, seeds or generates sample content, users or transactions.

### 1.2 Out of Scope (v1)

Live classes, recurring subscription billing (one-time Razorpay purchases are in scope), native Android/iOS apps (APK later is optional), Admin Android, Tutor Android, Telegram voice commands, Telegram as a student notification channel, complex campaign automation, DRM claims, multi-tenant or self-hosted deployment, open-source release.

### 1.3 Target Users

| User | Needs |
|---|---|
| Student | Practice, tests, courses, revision, analytics, AI help, Q-Coins |
| Tutor (optional module) | Create courses, lessons, questions, tests; answer doubts |
| Super Admin (Owner) | Full control, modules, settings, AI keys, Telegram, emergency controls |
| Delegated Admin | Scoped work: content, review, moderation, support, analytics, Q-Coin ops |

---

## 2. Product Model, Deployment and Credentials

### 2.1 One Hosted Platform

One Supabase production project and one Vercel production deployment serve all students. A separate staging project and preview deployment exist for testing. The database is a single platform schema; users are separated by RLS, not by tenant.

### 2.2 Environments

| Environment | Frontend | Backend | Data |
|---|---|---|---|
| Development | Local Vite | Local Supabase (CLI) | Ephemeral test fixtures only, created and destroyed by automated tests |
| Staging | Vercel preview | Staging Supabase | Real-shaped content entered or imported by the Owner; no seed or demo data |
| Production | Vercel production | Production Supabase | Real data, reviewed migrations only |

Production assumes paid Vercel and paid Supabase plans: Vercel Hobby is intended for non-commercial use (and Razorpay payments are commercial), and free Supabase projects pause when idle and lack managed backups **(verify all)**. No environment carries demo data (see section 20).

### 2.3 Configuration Policy: Two Tiers

**Tier 1: bootstrap credentials.** Only what the basic web app and the credential vault itself need. These live in Vercel environment variables and Supabase function secrets, and in a local `.env` for development.

| Variable | Used by | In browser |
|---|---|---|
| `VITE_SUPABASE_URL` | Frontend | Yes |
| `VITE_SUPABASE_ANON_KEY` | Frontend (protected by RLS) | Yes |
| `SUPABASE_SERVICE_ROLE_KEY` | Vercel API routes, Edge Functions, bootstrap | No |
| `SUPABASE_DB_URL` | Migration scripts and CI only | No |
| `APP_ENCRYPTION_KEY` | Vercel API routes, Edge Functions (encrypt and decrypt stored credentials) | No |
| `APP_ENCRYPTION_KEY_PREVIOUS` | Only during encryption-key rotation | No |
| `PUBLIC_APP_URL` | Links, webhook URLs, redirects (currently `https://quizom.vercel.app`) | Yes |

That is the complete list. Nothing else is read from env.

**Tier 2: everything else is configured from Admin and stored in the database.**

| Item | Where configured | Stored as |
|---|---|---|
| Platform name, logo, support email, legal page text | Settings → Platform profile | Plain settings |
| AI provider, base URL, model IDs, API key | Settings → Integrations → AI | Key encrypted |
| Telegram bot token and webhook secret | Settings → Integrations → Telegram | Both encrypted (webhook secret generated by the app) |
| Razorpay Key ID, Key Secret, Webhook Secret, mode | Settings → Integrations → Payments | Secrets encrypted |
| Email provider for app notifications (SMTP or provider API key) | Settings → Integrations → Email | Credentials encrypted |
| Web push (VAPID) keys | Settings → Integrations → Push | Generated by the app; private key encrypted |
| Video embed provider settings | Settings → Integrations → Video | Plain or encrypted as needed |

Auth emails (verification, password reset) and optional Google login are configured in the Supabase Auth dashboard, not in env or in this app **(verify provider limits; configure custom SMTP before launch)**.

### 2.4 Credential Vault

- All Tier 2 secrets live in `integration_secrets`: `provider, key_name, ciphertext, nonce, key_version, last4, updated_by, updated_at`. Encryption is AES-256-GCM using `APP_ENCRYPTION_KEY`.
- The table has **no client access at all**: RLS denies every read and write for anonymous and authenticated roles. Only server code using the service-role key (Vercel API routes, Edge Functions) decrypts, and only in memory for the duration of a call (short cache allowed).
- The Admin UI shows only status (Not configured, Configured, Test mode, Live mode) and `last4`. A saved secret can be replaced or removed, never viewed.
- Only the Super Admin can change secrets, and a change requires re-authentication (password, or TOTP when enabled). TOTP is strongly recommended for the Super Admin once any payment or AI secret exists.
- Every create, replace, remove and test is audited (never the value).
- Secrets never appear in logs, error messages, AI prompts, Telegram messages, exports or backups. After restoring into a new project, integrations must be re-entered.
- Rotation: set the new key in `APP_ENCRYPTION_KEY` and the old one in `APP_ENCRYPTION_KEY_PREVIOUS`, run the re-encrypt job from Admin (updates `key_version`), then remove the previous key. **Losing `APP_ENCRYPTION_KEY` makes stored credentials unrecoverable;** keep it in a password manager and re-enter integrations if it is ever lost.
- Webhook URLs (for example `PUBLIC_APP_URL/api/razorpay/webhook`) are displayed in Admin to paste into the provider dashboard.
- The build fails if a secret-looking name starts with `VITE_`, and CI fails if an integration credential name appears in `.env.example`.

### 2.5 First-Run Bootstrap

1. Create Supabase projects and the Vercel project; set the Tier 1 variables.
2. Apply migrations (`npm run migrate`).
3. Run `npm run bootstrap`: asks for the first Super Admin email and password on the command line (never stored in env) and seeds **only system-required reference data**: roles, permissions, module registry state and default settings values. It creates no questions, courses, users (other than the Super Admin), attempts, wallets or transactions.
4. Super Admin logs in; the empty-state onboarding checklist opens (platform profile, install an Exam Pack, add or import first questions, build and publish first test).

### 2.6 Releases

Every deploy: lint, typecheck, tests, build, staging deploy, smoke test, then production. Production migrations are reviewed files with a rollback note. Each release has a changelog and the release tag from section 23.

---

## 3. Architecture

| Layer | Technology | Role |
|---|---|---|
| UI | React, Vite, TypeScript | PWA, routing, forms, charts |
| Server state | TanStack Query | Cache, pagination, retries |
| Forms | React Hook Form + Zod | Validation |
| Lists | TanStack Table / virtual lists | Large lists |
| Styling | CSS variables (design tokens) | Theme, density |
| Database | Supabase PostgreSQL | Data, constraints, views, RPC |
| Auth | Supabase Auth | Login, email verification, optional TOTP for admins |
| Access | RLS + permission functions | Role and scope enforcement |
| Storage | Supabase Storage | Avatars, notes, banners, question images |
| Server logic | Postgres RPC + Edge Functions | Scoring, rewards, AI gateway, Telegram, jobs |
| Jobs | `ai_jobs` queue table + worker Edge Function | Long AI tasks |
| Tests | Vitest, Playwright, pgTAP | Unit, end-to-end, database |
| CI | GitHub Actions | Lint, test, build, deploy |
| Payments | Razorpay (Orders, Checkout, Webhooks) | Optional paid purchases, configured from Admin |
| Credentials | `integration_secrets` + AES-GCM | Encrypted integration credentials managed from Admin |

Flow: `UI → Service layer → RPC / Edge Function → Supabase (RLS)`

### 3.1 Rules

1. Authentication → Authorization → RLS → Database. Client-side hiding is never security.
2. The server decides scores, negative marks, results, Q-Coin balances, rewards, entitlements and referrals. Browser values are previews.
3. Money-like and score-like changes are single-transaction RPC calls, idempotent, with idempotency keys.
4. Answer keys are never sent to the client before they are allowed.
5. Finalized attempts are immutable and use question/answer snapshots.
6. AI provider keys, bot token and service-role key never reach the browser, logs or backups.
7. Every module sits behind a module flag; a disabled module has no menu, route or RPC access (RPC checks `require_module('key')`).
8. Configurable business values (rewards, caps, free limits, exam rules, thresholds) live in settings tables, not in code.
9. Published content that affects historical records is versioned.
10. Per-exam variation lives in Exam Packs (code and config), never in end-user builders.
11. Only Tier 1 credentials (section 2.3) are read from env. Integration credentials exist only encrypted in the database and are decrypted server-side.
12. No demo, sample or seeded content, users or transactions exist in any environment. Automated tests use ephemeral fixtures in an isolated local database.
13. Money changes are decided by the server: price from the database, payment success from a verified Razorpay webhook, never from the browser.

### 3.2 Repository Structure

```text
quizom/
├── README.md  CHANGELOG.md  .env.example  package.json  vite.config.ts  vercel.json
├── config/        app.config.ts  modules.config.ts  theme.tokens.css
├── src/
│   ├── app/       routes, providers, guards (RequireAuth, RequireRole, RequireModule)
│   ├── core/      scoring preview, format, permissions, module registry, hooks API, entitlement client
│   ├── modules/   practice, cbt, courses, video, notes, current-affairs, planner, flashcards,
│   │              mistakes, analytics, micro-learning, community, tutor, qcoins, qstore,
│   │              referral, leaderboard, entitlements, payments, events, ai-student, ai-admin,
│   │              telegram, notifications, search, backup
│   ├── packs/     ssc, banking, railway, upsc, jee-neet, state-exams, _template
│   ├── components/  design system
│   ├── i18n/      en.json, hi.json
│   └── types/     generated from Supabase schema
├── api/           Vercel routes (telegram webhook, razorpay webhook, health)
├── supabase/      migrations, seed, functions, tests
├── scripts/       bootstrap.mjs, migrate.mjs, check-env.mjs, rotate-key.mjs
└── docs/          admin-manual, ai-setup, telegram-setup, razorpay-setup, exam-pack-guide, runbook, rollback
```

---

## 4. Module System and Customization

The Owner configures the live platform from Admin; developers change structure through code.

### 4.1 Module Registry

`config/modules.config.ts` is data: key, name, level, default state, routes, menu entries, permissions, dependencies, migrations, RPC list. Adding a module adds a registry entry and code, not hand-edited menus.

| Module key | Name | Default | Switchable | Depends on |
|---|---|---|---|---|
| `auth` | Authentication and profiles | On | No (always on) | none |
| `taxonomy` | Categories, exams, subjects, topics | On | No | none |
| `question_bank` | Question bank and versioning | On | No | taxonomy |
| `practice` | Practice and PYQs | On | No | question_bank |
| `cbt` | CBT and mock tests | On | No | practice |
| `courses` | Courses, lessons | On | Yes | taxonomy |
| `video` | Recorded video | On | Yes | courses |
| `notes` | Notes and resources | On | Yes | taxonomy |
| `current_affairs` | Current affairs | On | Yes | notes |
| `mistakes` | Mistake vault and revision | On | Yes | practice |
| `analytics` | Analytics and readiness | On | Yes | practice |
| `planner` | Study planner and sessions | On | Yes | taxonomy |
| `flashcards` | Flashcards | On | Yes | taxonomy |
| `micro_learning` | Micro courses and Quick Learn | On | Yes | question_bank |
| `leaderboard` | Leaderboards | On | Yes | cbt |
| `search` | Global search | On | Yes | none |
| `notifications` | In-app and push notifications | On | Yes | none |
| `qcoins` | Q-Coin wallet and rewards | Off until configured | Yes | none |
| `qstore` | Q-Coin store and unlocks | Off | Yes | qcoins |
| `referral` | Referrals | Off | Yes | qcoins |
| `entitlements` | Premium and entitlement engine | Off | Yes | none |
| `protected_video` | Protected premium video | Off | Yes | video, entitlements |
| `payments` | Razorpay payments, products, coupons, refunds | Off until Razorpay is configured | Yes | entitlements |
| `events` | Reward events | Off | Yes | qcoins |
| `community` | Posts, doubts, chat, groups | Off | Yes | none |
| `moderation` | Reports and appeals | Off | Yes | community |
| `tutor` | Tutor workspace | Off | Yes | courses, question_bank |
| `ai_student` | Student AI | Off until AI key set | Yes | none |
| `ai_admin` | Admin AI Agent | Off until AI key set | Yes | none |
| `telegram` | Telegram bot | Off | Yes | ai_admin |
| `backup` | Backup and export | On | Yes | none |

### 4.2 Switch Behaviour

- Off: menu, routes, fields, widgets and AI tools are hidden; RPC calls are rejected; **data is kept**.
- Dependencies are shown before switching. A module needed by another module cannot be switched off until the other is off.
- Exam Packs can mark modules as required.
- Only the Super Admin switches modules. Every change is audited.
- Turning a module off while students are mid-activity (for example an attempt in progress) never loses that data; in-progress attempts can still be finished and viewed.
- Switching `qcoins` off freezes earning and spending; balances are preserved.

### 4.3 Developer-Only Customization

**Not in the app:** form builder, report builder, workflow builder, custom role builder, theme builder, free-form webhook UI, student-tab editor.

| Extension point | What it changes |
|---|---|
| `config/app.config.ts` | App name, default pack, default modules, locale |
| `config/theme.tokens.css` | Colours, type, radius, density |
| `src/packs/<name>/` | Exam rules, subject-level taxonomy template, translations, migrations (never content) |
| Module registry | Add or edit a module |
| Hooks API | `beforeAttemptSubmit`, `afterAttemptFinalize`, `afterRewardGrant`, `extendHome`, `extendResult`, `extendAdminDashboard` |
| `src/i18n/` | Add languages |
| `supabase/migrations/` | New tables with RLS and pgTAP tests |

### 4.4 Admin-Configurable (no redeploy)

Platform profile, module switches, reward rules and caps, free-tier limits, exam scoring rules per exam, store items, events, notification templates, feature flags, AI providers and limits, Telegram, Razorpay, products, prices and coupons, email and push settings (every integration credential is entered here and stored encrypted, never in env files), announcements, maintenance mode, emergency controls. Exam Packs themselves (new exam families with new structure) are created by developers in code; Admin can edit values inside an existing pack (marks, negative marking, duration, sections).

---

## 5. UI Design System

### 5.1 Principles

1. **Mobile first.** Design at 360 px; scale to tablet and desktop.
2. **One main action per screen**; Home answers "What should I study right now?"
3. **Distraction-free CBT**: no tab bar, no popups, large touch targets.
4. **Few fields by default**; advanced options in collapsible sections.
5. **Clear states**: loading, empty, error, success, locked, offline, permission-denied on every major screen.
6. **Restrained gamification**: streaks and coins are visible but never dominate learning.
7. **Forgiving**: auto-save of attempt answers, safe resume, clear errors with a fix.
8. **Premium Light**: clean, academic, generous whitespace, rounded surfaces, minimal gradients, no clutter.

### 5.2 Colour Tokens

| Token | Hex | Use |
|---|---|---|
| `--primary` | `#2563EB` | Primary buttons, active tab, links |
| `--primary-light` | `#EFF6FF` | Selected rows, chips, info background |
| `--success` | `#16A34A` | Correct, completed |
| `--warning` | `#F59E0B` | Marked for review, near limit |
| `--danger` | `#EF4444` | Wrong, error, destructive |
| `--info` | `#0EA5E9` | Hints |
| `--neutral-50` | `#F8FAFC` | Page background |
| `--neutral-100` | `#F1F5F9` | Subtle surfaces |
| `--border` | `#E2E8F0` | Dividers, input borders |
| `--text` | `#0F172A` | Main text |
| `--muted` | `#64748B` | Secondary text |
| `--white` | `#FFFFFF` | Cards, sheets |

Rules: all colours are CSS variables; status is never shown by colour alone (icon or label too); AA contrast; a dark theme may be added later (not v1).

CBT question-state colours: Not Visited (grey), Visited/Not Answered (red outline), Answered (green), Marked (amber), Answered + Marked (green with amber dot).

### 5.3 Typography

Inter for Latin, Noto Sans Devanagari for Hindi, system fallback. Sizes 12, 14, 16 (base), 18, 20, 24, 32 px. Weights 400, 500, 600. Line height 1.4 body, 1.25 headings. Tabular digits for scores and timers.

### 5.4 Layout and Shape

4 px grid; page padding 16 px mobile, 24 px desktop; touch targets at least 48 px; card radius 12 px; input and button radius 8 px; 1 px borders over shadows. Mobile: bottom navigation. Tablet: collapsible side rail. Desktop: 240 px sidebar, content up to 1280 px. Icons: Tabler 24 px. Motion 150 to 200 ms, respects reduced motion. Targets: 320 to 430 px mobile, 768/820/1024 px tablet, 1280 px+ desktop, no horizontal overflow.

### 5.5 Components

Buttons (primary, secondary, ghost, danger), app bar, bottom nav, inputs with inline errors, searchable select, question card, option row, question palette, timer, progress ring, streak chip, Q-Coin chip, status chips (Draft, Review, Published, Archived), bottom sheet, dialog (destructive actions only), toast, empty state, skeleton, error state with Retry, lock badge (premium), approval card (Admin AI), module switch row, charts (line, bar, donut with text summary).

### 5.6 Accessibility

Visible focus ring, labelled inputs, AA contrast, text scales to 200%, keyboard use on desktop, screen-reader labels on icon buttons, chart text alternatives, reduced motion, Hindi font support.

### 5.7 PWA

Installable (manifest, icons, splash), service worker caches the app shell and selected content packs, offline banner, update prompt on new version. iPhone push and background sync are limited and require home-screen install **(verify)**, so offline features are best-effort.

---

## 6. Roles and Permissions

Fixed roles in code and database. The Super Admin is the Owner; Delegated Admins receive scopes.

| Capability | Student | Tutor | Delegated Admin (scope) | Super Admin |
|---|---|---|---|---|
| Practice, tests, own analytics | Yes | Yes | Yes | Yes |
| Own wallet, bookmarks, mistakes | Yes | Yes | Yes | Yes |
| Student AI (within quota) | Yes | Yes | Yes | Yes |
| Community post / answer | Yes (if on) | Yes | Yes | Yes |
| Create courses, lessons, questions | No | Own scope | Content scope | Yes |
| Review and publish content | No | No | Review scope | Yes |
| Moderate reports | No | No | Moderation scope | Yes |
| Support: view student account status | No | No | Support scope | Yes |
| Approve tutors, manage tutor ops | No | No | Tutor Ops scope | Yes |
| View platform analytics | No | Own | Analytics scope | Yes |
| Edit Q-Coin rules, grants, freeze | No | No | Q-Coin Ops scope (view and propose) | Yes |
| View orders, payments, receipts | Own only | No | Payments scope (view) | Yes |
| Razorpay keys, products, prices, coupons, refunds | No | No | No | Yes (web only) |
| Modules, feature flags, emergency | No | No | No | Yes |
| Create or change Delegated Admins | No | No | No (cannot elevate self) | Yes |
| Integration credentials (AI, Telegram, Razorpay, email, push), budgets, routes | No | No | No | Yes |
| Admin AI Agent (web) | No | No | Per scope | Yes |
| Telegram bot | No | No | No | Yes (one linked account) |
| Approve AI proposals | No | No | Draft-level only | Yes |
| Backup, restore, export | No | No | No | Yes |
| Audit log | No | No | Own actions | Yes |

No role elevation by the client. No self-signup for admins. The last Super Admin cannot be removed or demoted. Suspended users are blocked immediately.

Tutor lifecycle: `APPLIED → UNDER_REVIEW → APPROVED → ONBOARDING → ACTIVE → SUSPENDED → REVOKED`. Invites are expiring, single-use, revocable, auditable.

---

## 7. Navigation

### 7.1 Student (fixed)

Exactly five tabs: **Home | Test | Course | Community | Profile**. If `courses` is off the third tab opens the Practice hub (syllabus, practice modes); if `community` is off the fourth tab opens Revise (mistakes, bookmarks, analytics). The bar always has five items, so Phase 1 ships complete without Course or Community modules. Contextual utilities: Search, Notifications, AI, Q-Coins, Referral.

CBT uses distraction-free navigation. Home sections are fixed in order; sections for disabled modules simply do not render.

### 7.2 Admin

Sidebar: Dashboard, Content (Taxonomy, Questions, Review, Tests, Courses, Notes, Current Affairs, Micro Courses), Users (Students, Tutors, Admins), Moderation, Economy (Q-Coins, Store, Referrals, Events), Premium (Entitlements, Limits, Payments), AI (Admin AI, Jobs, Usage), Settings, Audit Log, Emergency. Entries appear only for enabled modules and permitted scopes. Top bar: global search, notifications, user menu.

---

## 8. Screen Inventory

Phase refers to the add-on roadmap (section 23). **P1 screens make up the complete, usable basic web app.** Every screen defines loading, empty, error and permission states; with no demo data, every empty state is a real, designed state (section 20).

### 8.1 Student

| ID | Screen | Purpose | Phase |
|---|---|---|---|
| A1 | Login / Register | Email and password | P1 |
| A2 | Verify email, forgot/reset password | Account recovery | P1 |
| A3 | Exam selection and onboarding | Category, target exam, exam date, daily goal | P1 |
| H1 | Home | Continue practice, goal, last result, mistakes due (grows with add-ons) | P1 |
| T1 | Test hub | Mocks, sectional, PYQ, history | P1 |
| PR1 | Practice setup | Mode, exam, subject, chapter, topic, difficulty, count | P1 |
| PR2 | Practice session | Question, options, feedback (learning mode) | P1 |
| PR3 | Practice summary | Result and review | P1 |
| CB1 | CBT instructions | Rules, timer, sections | P1 |
| CB2 | CBT test screen | Palette, Save & Next, mark, clear, timer | P1 |
| CB3 | CBT submit confirm | Summary of states | P1 |
| CB4 | Result | Server score, sections, accuracy, time | P1 |
| CB5 | Solution review | Per-question solutions, filters | P1 |
| CB6 | Attempt history and compare | Past attempts, trends | P1 |
| M1 | Mistake vault | Reasons, retest, mastered | P1 |
| BK1 | Bookmarks | Questions saved for later | P1 |
| AN1 | Analytics | Accuracy, topics, trends (readiness estimate added in P3) | P1 |
| PF1 | Profile | Handle, exam, stats | P1 |
| PF2 | Settings and privacy | Language, password, sessions, handle change, deletion request | P1 |
| L1 | Legal pages | Terms, privacy, contact (text edited in Admin) | P1 |
| C1 | Courses list | By category and exam | P2 |
| C2 | Course detail | Modules, progress | P2 |
| C3 | Lesson | Video, notes, quiz, practice | P2 |
| N1 | Notes and resources | Folders, PDFs, bookmarks | P2 |
| N2 | Current affairs | Daily, monthly, one-liners, quizzes | P2 |
| SY1 | Syllabus | Exam syllabus with completion | P2 |
| M2 | Revision hub | Due items, flashcards | P3 |
| F1 | Flashcards | Again/Hard/Good/Easy | P3 |
| PL1 | Planner | 7/15/30-day plan, study sessions | P3 |
| ML1 | Micro courses / Quick Learn | Short learning journeys | P3 |
| LB1 | Leaderboard | Scopes and periods | P3 |
| X1 | Global search | Content, handles | P4 |
| NT1 | Notifications | List and preferences | P4 |
| OF1 | Offline packs | Cached notes and question packs | P4 |
| PF3 | My data export | Download own data | P4 |
| Q1 | Q-Coin wallet | Balance, history, earn opportunities | P5 |
| Q2 | Q-Coin store | Unlock items | P5 |
| RF1 | Referral | Code, status, pending rewards | P5 |
| E1 | Events | Live reward events | P5 |
| BD1 | Streaks and badges | Milestones | P5 |
| PR9 | Locked / premium screen | Unlock options | P6 |
| PU1 | Premium catalog | Paid products | P6 |
| PU2 | Checkout | Price, coupon, Q-Coin option, Razorpay Checkout | P6 |
| PU3 | My purchases and receipts | Orders, status, receipts | P6 |
| AI1 | Student AI chat | Tutor, doubt, explanation | P7 |
| AI2 | Image doubt | Photo to explanation | P7 |
| CM1 | Community feed | For You, Following, Doubts, Discussions | P10 |
| CM2 | Post / doubt detail | Answers, accepted answer | P10 |
| CM3 | Chat, friends, groups | Messages, challenges | P10 |

### 8.2 Tutor (module `tutor`, P11)

| ID | Screen |
|---|---|
| TU1 | Tutor dashboard |
| TU2 | Course and lesson studio |
| TU3 | Question and test builder |
| TU4 | Doubts and students |
| TU5 | Tutor analytics and reputation |

### 8.3 Admin

| ID | Screen | Purpose | Phase |
|---|---|---|---|
| AD1 | Admin dashboard | Users, activity, content counts, alerts, setup checklist | P1 |
| AD2 | Modules and Features | On/off switches | P1 |
| AD3 | Taxonomy manager | Category, exam, subject, topic | P1 |
| AD4 | Question bank | List, edit, versions | P1 |
| AD5 | Review and publish | DRAFT → REVIEW → PUBLISHED | P1 |
| AD6 | Test builder | Sections, marks, negative marking | P1 |
| AD7 | Bulk import | Upload, map, validate, preview, import | P1 |
| AD9 | Students | Search, status, suspend | P1 |
| AD10a | Admins and scopes | Invite Delegated Admins, assign scopes | P1 |
| AD15 | Exam packs and exam settings | Install pack, edit marks, negative marking, sections, duration | P1 |
| AD17 | Content export | Export taxonomy, questions, tests | P1 |
| AD18 | Audit log | Who did what | P1 |
| AD19 | Maintenance and emergency controls | Maintenance mode now; each add-on registers its own switch | P1 |
| S1 | Settings home | Grouped settings | P1 |
| S2 | Platform profile | Name, logo, support email, legal text | P1 |
| S5 | Integrations and Credentials hub | Status of every integration, encrypted secret entry | P1 (framework) |
| AD8 | Course and content manager | Courses, lessons, notes, current affairs | P2 |
| AD16 | Notification, email and push settings | Templates, email provider, VAPID keys | P4 |
| AD17b | Backup, restore and rotation tools | Staging-first restore, re-encrypt job | P4 |
| AD12 | Q-Coin rules and wallets | Rules, caps, ledger view | P5 |
| AD13 | Store, referrals, events | Items, review, events | P5 |
| AD14 | Entitlements and free limits | Premium catalog, limits | P6 |
| PAY1 | Payments settings (Razorpay) | Keys, mode, webhook, test connection | P6 |
| PAY2 | Products and prices | Sellable products, validity, price | P6 |
| PAY3 | Orders and payments | Status, search, failures | P6 |
| PAY4 | Refunds | Initiate and track | P6 |
| PAY5 | Coupons | Codes, limits, expiry | P6 |
| PAY6 | Reconciliation | Compare orders with Razorpay | P6 |
| S3 | AI settings | Provider, key, routes, quotas, budget | P7 |
| AI6 | AI usage and budget | Tokens, cost, per-feature | P7 |
| AI3 | Admin AI chat | Ask, draft, approve | P8 |
| AI4 | AI jobs | Queue, status, results | P8 |
| AI5 | AI approvals | Pending proposals | P8 |
| AI7 | Playbooks | Switch on/off, schedule | P8 |
| S4 | Telegram settings | Connect bot, link, alerts | P9 |
| AD11 | Moderation queue | Reports, actions, appeals | P10 |
| AD10 | Tutors | Applications, invites, verification | P11 |

---

## 9. Key Screen Wireframes

Text wireframes at 360 px width; real spacing and colours follow section 5.

### 9.1 Home (H1)

```text
+------------------------------------+
| Hi Rahul        [search][bell][Q 120]|
+------------------------------------+
| SSC CGL · 84 days left   Streak 6  |
| Daily goal  [=======-- ] 32/40 Qs  |
+------------------------------------+
| [ Continue Learning > ]            |
|  Percentage · Lesson 3 · 12 min    |
+------------------------------------+
| Recommended for you                |
|  Weak: Profit & Loss (54%)  [Practice]
|  Mock 12 · SSC CGL Tier I   [Start]|
+------------------------------------+
| Last test: 142/200 · Acc 71%       |
| Mistakes to revise: 18   [Revise]  |
+------------------------------------+
| Current affairs today        >     |
+------------------------------------+
| Home | Test | Course | Community | Profile
+------------------------------------+
```

### 9.2 Practice Setup (PR1)

```text
+------------------------------------+
| <  Practice                        |
+------------------------------------+
| Mode   (Topic)(Chapter)(PYQ)(Weak) |
| Exam      [ SSC CGL          v ]   |
| Subject   [ Quant            v ]   |
| Chapter   [ Percentage       v ]   |
| Topic     [ All topics       v ]   |
| Difficulty (Easy)(Medium)(Hard)    |
| Questions [ 20 v ]                 |
| Feedback  (Learning)(Test mode)    |
| [          Start Practice        ] |
+------------------------------------+
```

### 9.3 CBT Test Screen (CB2)

```text
+------------------------------------+
| SSC CGL Mock 12     Time 54:12     |
| [Quant][Reasoning][English][GK]    |
+------------------------------------+
| Q 14 / 25        +1 / -0.25        |
| A train 150 m long crosses a pole  |
| in 9 s. Its speed is ...           |
| ( ) 54 km/h   (x) 60 km/h          |
| ( ) 66 km/h   ( ) 72 km/h          |
+------------------------------------+
| [Mark for Review] [Clear]          |
| [ Previous ]      [ Save & Next ]  |
| [ Question Palette ]  [ Submit ]   |
+------------------------------------+
```

Behaviour: every answer saves to the server as it is given (with retry and offline queue); on reconnect the attempt resumes safely; auto-submit at timeout; final submit is idempotent and locks the attempt.

### 9.4 Result (CB4)

```text
+------------------------------------+
| <  Result · SSC CGL Mock 12        |
+------------------------------------+
| Score 142.5 / 200   Rank est. --   |
| Accuracy 71%  Attempted 168/200    |
| Time 54 of 60 min                  |
+------------------------------------+
| Section     Score   Acc   Time     |
| Quant       38/50   76%   16 min   |
| Reasoning   40/50   80%   12 min   |
+------------------------------------+
| Weak topics: Profit & Loss, Ratio  |
| [ Review Solutions ] [ Add Mistakes ]|
| [ Retest Weak Topics ]             |
+------------------------------------+
```

### 9.5 Course Lesson (C3)

```text
+------------------------------------+
| <  Percentage · Lesson 3           |
+------------------------------------+
| [        video player        ]     |
|  12:40 / 18:00     [Resume]        |
+------------------------------------+
| Notes | Practice | Discuss         |
| Key formulas ... [ Download PDF ]  |
+------------------------------------+
| [ Mark complete ]  [ Next lesson > ]|
+------------------------------------+
```

### 9.6 Admin Modules and Features (AD2)

```text
+------------------------------------+
| <  Modules & Features              |
+------------------------------------+
| [ Search features...             ] |
| ALWAYS ON                          |
|  Auth, Taxonomy, Question Bank,    |
|  Practice, CBT                     |
| LEARNING                           |
|  Courses                    [ ON ] |
|  Video                      [ ON ] |
| ECONOMY                            |
|  Q-Coins                    [ off ]|
|  Referral                   [ off ]|
|    needs: Q-Coins                  |
| COMMUNITY                          |
|  Community                  [ off ]|
| AI                                 |
|  Student AI                 [ off ]|
|    needs: AI key                   |
|  Admin AI Agent             [ off ]|
|  Telegram bot               [ off ]|
|    needs: Admin AI                 |
+------------------------------------+
```

### 9.7 Admin AI Settings (S3)

```text
+------------------------------------+
| <  AI Settings                     |
+------------------------------------+
| Provider [ Gemini v ]  Key [ ****** ] |
| Base URL [ auto-filled ]           |
| Routes                             |
|  Student chat    [ model id ]      |
|  Admin chat      [ model id ]      |
|  Content gen     [ model id ]      |
|  Image gen       [ model id ]      |
|  [ Test connection ]               |
| Limits                             |
|  Free student daily quota [ 10 ]   |
|  Monthly budget cap  [ 5000 ] [pause at cap] |
| Usage this month: 3,120 / 5,000    |
+------------------------------------+
```

### 9.8 Admin AI Chat with Approval (AI3)

```text
+------------------------------------+
| <  Quizom Admin AI         [ New ] |
+------------------------------------+
| You: 20-question SSC CGL quiz on   |
|      Percentage, medium, with banner|
| AI: Job queued... done.            |
|   Draft quiz #482 (20 Qs, DRAFT)   |
|   Banner image attached            |
|   [ Preview ] [ Send to Review ]   |
+------------------------------------+
| Proposal: Pause "Diwali Event"     |
| Before: LIVE   After: PAUSED       |
| [ Reject ]              [ Approve ]|
+------------------------------------+
| [ Ask anything...          ] [send]|
+------------------------------------+
```

### 9.9 Telegram Settings (S4)

```text
+------------------------------------+
| <  Telegram Bot                    |
+------------------------------------+
| Status: Connected   [ Disconnect ] |
| Bot token [ ****** ] [ Connect bot ]|
| Linked account: 1 (@id masked)     |
| [ Generate link code ] expires 10 min
| Alerts: [x] Abuse  [x] System errors|
|         [x] Daily summary  [ ] Other|
| Summary time [ 08:00 ]  Quiet hrs [ ]|
| [ Send test message ]              |
+------------------------------------+
```

### 9.10 Integrations and Credentials (S5)

```text
+------------------------------------+
| <  Integrations                    |
+------------------------------------+
| Credentials are stored encrypted in |
| the database. Never in .env.       |
+------------------------------------+
| Payments (Razorpay)  Not configured [ Set up > ]
| AI provider (Gemini) Configured ****a1f2  [ Manage > ]
| Telegram bot         Not configured [ Set up > ]
| Email (notifications) Not configured [ Set up > ]
| Web push             Not configured [ Generate keys > ]
+------------------------------------+
| Secret changes need your password   |
| and are written to the audit log.   |
+------------------------------------+
```

### 9.11 Payments Settings (PAY1)

```text
+------------------------------------+
| <  Payments · Razorpay             |
+------------------------------------+
| Status: Test mode                  |
| Mode        (Test) (Live)          |
| Key ID      [ rzp_test_xxxxxxxx ]  |
| Key Secret  [ ****************  ]  |
| Webhook Secret [ ************** ]  |
| Webhook URL  .../api/razorpay/webhook [Copy]
| Events: order.paid, payment.failed, refund.processed
| [ Test connection ]                |
| Going live needs: a passed test connection,
| a test purchase, legal pages filled in.
| [ Disable payments ]               |
+------------------------------------+
```

### 9.12 Locked Content and Checkout (PR9, PU2)

```text
+------------------------------------+
| SSC CGL Test Series (Premium)      |
| 30 mocks · valid 365 days          |
+------------------------------------+
| Price           Rs 499             |
| Coupon [ CODE ] [Apply]            |
| ( ) Unlock with 800 Q-Coins        |
| [      Pay Rs 499 (Razorpay)     ] |
| UPI · Cards · Netbanking           |
| Core free practice stays free.     |
+------------------------------------+
```

### 9.13 Empty-State Setup Checklist (AD1, no demo data)

```text
+------------------------------------+
| Welcome. Set up your platform      |
+------------------------------------+
| [x] 1 Platform profile             |
| [ ] 2 Install an Exam Pack         |
| [ ] 3 Add or import first questions|
| [ ] 4 Build and publish a test     |
| [ ] 5 Invite a reviewer (optional) |
| [ ] 6 Connect AI, payments (optional)
+------------------------------------+
| No sample content exists. Every    |
| screen starts empty by design.     |
+------------------------------------+
```

---

## 10. User Flows

1. **First run (Owner):** bootstrap script → login → setup checklist (platform profile, install Exam Pack, import first questions, build and publish first test). No sample content exists.
2. **Student start:** Register → verify email → pick category and target exam → set exam date and daily goal → Home (with a clear empty state if the exam has no published content yet).
3. **Practice:** Test or Practice tab → setup → session → summary → wrong answers go to the Mistake Vault.
4. **CBT mock:** Test hub → instructions → answer (auto-saved) → Submit → server result → solution review → retest weak topics.
5. **Content pipeline:** Admin adds or imports questions as DRAFT → reviewer approves → PUBLISHED → appears to students.
6. **Learn (P2+):** Course → module → lesson (video, notes, quiz) → completion.
7. **Revise (P3+):** Home → mistakes to revise → retest → mark mastered; flashcards due.
8. **Earn and unlock (P5+):** meaningful activity → validated reward → wallet → store unlock.
9. **Buy (P6+):** locked content → Checkout → server creates order with DB price → Razorpay Checkout → webhook verified → entitlement granted → receipt.
10. **Refund (P6+):** Admin → Orders → Refund → Razorpay refund → webhook confirms → entitlement revoked per policy.
11. **Connect an integration:** Settings → Integrations → choose provider → enter credentials (re-authenticate) → Test connection → enable module. Credentials are stored encrypted and never shown again.
12. **Student AI (P7+):** AI button → question or photo → answer with sources → escalate if modules are on.
13. **Content creation with AI (P8+):** Admin AI chat or Telegram (P9) → "create quiz" → job queue → DRAFT with questions, banner, notes → human review → publish.
14. **Turn on a module:** Settings → Modules → toggle → dependency prompt → confirm → menus appear.
15. **Emergency:** Emergency controls → freeze or disable a feature → confirmation → audit log.
16. **Account deletion:** Request → grace period → anonymization.

---

## 11. Feature Catalogue

**B** = Basic (on by default). **A** = Advanced / optional (off by default). Phase = the add-on that first ships it.

| Module | Feature | Level | Phase |
|---|---|---|---|
| Auth | Register, verify, login, reset, session, logout all devices | B | P1 |
| | Unique handle, 90-day change rule | B | P1 |
| | Account deletion request and grace period | B | P1 |
| | Admin TOTP | A | P1 |
| | Optional Google login (configured in Supabase Auth) | A | P1 |
| Taxonomy | Category, exam, subject, chapter, topic, subtopic | B | P1 |
| | Exam personalization priority | B | P1 |
| Exam packs | Pack framework, six pack definitions, install on demand | B | P1 |
| Question bank | Questions, options, solutions, tags, PYQ source/year | B | P1 |
| | Versioning, DRAFT → REVIEW → PUBLISHED → ARCHIVED | B | P1 |
| | Quality signals, duplicate detection | A | P8 |
| Practice | Topic, chapter, subject, exam, custom, PYQ, mistake, retest, history | B | P1 |
| | Sectional, speed, accuracy, weak-topic, daily quiz | B | P3 |
| CBT | Timer, sections, palette, mark for review, auto-submit, resume, server scoring, snapshots | B | P1 |
| | Attempt history and compare | B | P1 |
| Mistakes | Vault, reasons, similar practice, mastered; bookmarks | B | P1 |
| Analytics | Accuracy, topics, trends, time | B | P1 |
| | Readiness estimate, speed/accuracy, mastery | B | P3 |
| Admin base | Taxonomy, questions, review, test builder, import, students, scopes, audit, maintenance mode | B | P1 |
| Modules | Module registry and switches | B | P1 |
| Credentials | Encrypted credential vault and Integrations hub (framework) | B | P1 |
| Data | Bulk import, content export | B | P1 |
| PWA | Installable app shell, English and Hindi UI | B | P1 |
| Courses | Courses, modules, lessons, progress, resume | B | P2 |
| Video | Free recorded video (YouTube/embed), continue watching | B | P2 |
| Notes | Notes, PDFs, folders, tags, personal notes | B | P2 |
| Current affairs | Daily, monthly, one-liners, quizzes, freshness policy | B | P2 |
| Syllabus | Syllabus with completion | B | P2 |
| Flashcards | Again/Hard/Good/Easy spaced revision | B | P3 |
| Planner | 7/15/30-day plan, study sessions | B | P3 |
| Micro learning | Micro courses, Quick Learn | B | P3 |
| Leaderboard | Global, category, exam, subject, friends, weekly, monthly | B | P3 |
| Search | Full-text, suggestions, Hindi/English/Hinglish | B | P4 |
| Notifications | In-app, preferences, deep links, web push (best effort), email | B | P4 |
| Offline | Cached notes, revision and question packs | B | P4 |
| Backup | Student data export, staging-first restore, key rotation tool | B | P4 |
| Q-Coins | Wallet, atomic ledger, rules, caps, anti-farming | A | P5 |
| Q-Store | Small store, unlocks | A | P5 |
| Gamification | Streaks, badges, missions | A | P5 |
| Referral | Attribution, validation, pending rewards | A | P5 |
| Events | Lightweight reward events | A | P5 |
| Entitlements | Free limits, premium catalog, precedence, locked UX, Q-Coin unlocks | A | P6 |
| Protected video | Short-lived tokens, watermark, session limits, audit | A | P6 |
| Payments | Razorpay setup from Admin, products, checkout, webhooks, receipts | A | P6 |
| | Coupons, refunds, reconciliation | A | P6 |
| | Q-Coin packs for real money (off by default, see 12.9a) | A | P6 |
| Student AI | Tutor, doubt, image doubt, explanation, practice, planner | A | P7 |
| | Quotas, budget cap, usage dashboard | A | P7 |
| Admin AI | Chat, content generation, image generation, analytics, playbooks, jobs | A | P8 |
| Telegram | Admin bot control, alerts, photo-to-questions | A | P9 |
| Community | Feed, doubts, answers, follow, friends, chat, groups, challenges | A | P10 |
| Moderation | Reports, actions, appeals | A | P10 |
| Tutor | Application/invite, content studio, doubts, analytics | A | P11 |

---

## 12. Core Business Rules

### 12.1 Taxonomy and Personalization

- Category → Sub-category; Target Exam → Subject → Chapter → Topic → Optional Subtopic → Content.
- Course: Category → Sub-category → Course → Module → Chapter → Lesson.
- Personalization priority: exact exam, parent/common category, related exams, then others excluded from primary surfaces.
- Changing category or exam never deletes progress, mistakes, history, bookmarks or mastery.

### 12.2 Question Bank

- Fields: ID, taxonomy, difficulty, question, options, correct answer, explanation, solution, PYQ year/source, tags, status, version.
- Lifecycle: `DRAFT → REVIEW → PUBLISHED → ARCHIVED`. Editing a published question creates a new version; old versions stay for historical attempts.
- AI-generated questions are always DRAFT and need human review before publishing.
- Student APIs never return answer keys before they are allowed (learning mode after answering; test mode after finalize).
- Quality signals (advanced): accuracy, observed difficulty, answer distribution, duplicate probability, report count, anomaly flags.

### 12.3 Practice

Modes: Topic, Chapter, Subject, Exam, Custom, Daily Quiz, PYQ, Sectional, Speed, Accuracy, Weak Topic, Mistake, Retest, Mock, History. Learning Mode gives immediate feedback; Test Mode reveals after submit with timer, navigation, scoring and negative marking.

### 12.4 CBT and Scoring (server-authoritative)

- States: Not Visited, Visited, Answered, Not Answered, Marked for Review, Answered + Review.
- Attempt state machine: `CREATED → IN_PROGRESS → SUBMITTED → FINALIZED` (also `EXPIRED_AUTO_SUBMITTED`).
- Answers are saved to the server as given (idempotent upserts with attempt version).
- Final submit is idempotent, locks the attempt, and triggers server scoring.
- The server computes score, negative marks, section results, accuracy, topic performance and time metrics. The client never sets correctness, score, rank or rewards.
- On finalize, an immutable snapshot of questions, options, correct answers, marks rules and the student's answers is stored. Later content edits never change old results.
- Exam rules (duration, question count, marks, negative marking, sections, section timing, navigation, passing threshold) come from the Exam Pack config plus Admin overrides. Nothing is hard-coded to one pattern.
- Timer is enforced server-side using server timestamps; the client timer is display only.

### 12.5 Courses, Video, Notes

- Progress at course, module, chapter, lesson, video position, quiz and completion levels; completion thresholds are Admin-configurable.
- Free video uses YouTube or an embed provider. Premium video: entitlement check → short-lived playback session → player.
- Protected video controls (best effort in a PWA): short-lived tokens, session validation, watermark with student handle, concurrent-session limit, playback audit, abnormal-access flags. **No DRM or piracy-prevention claims.** Screenshot blocking is not possible in a PWA.
- Time-sensitive content (current affairs) has a freshness and retirement policy.

### 12.6 Mistake Vault and Revision

Stores question, chosen answer, correct answer, explanation, taxonomy, time, reason (concept gap, calculation error, silly mistake, misread, time pressure, formula error) and mastery state. Actions: review, similar practice, retest, mastered, archive. Bookmarks cover questions, lessons, videos, notes, resources.

### 12.7 Analytics and Readiness

Tracks accuracy, questions solved, tests, average time, mistakes, mastery, syllabus completion, trend, speed/accuracy, weak topics. Readiness is an estimate only, never a selection probability, and is labelled as such. Leaderboard ranks by `Score → Accuracy → Negative Marks → Time → Earlier Submission`; Q-Coins never affect rank.

### 12.7a Micro Learning

Free journeys: `Concept → Short Explanation → Quick Practice → Completion → Optional Reward`. No direct sale, no Q-Coin gate. Completion must reflect meaningful learning, not instant opens.

### 12.8 Q-Coins (module `qcoins`)

- Q-Coins are virtual reward units, not cash, not withdrawable, not crypto.
- Earning sources and amounts are Admin-configured reward rules (meaningful learning, practice, tests, revision, streaks, accepted answers, validated referrals).
- Pipeline: `Activity → Validate → Eligibility → Rule → Caps → Claim → Wallet → Ledger`.
- Never rewarded: refreshes, empty clicks, repeated opens, spam, fake referrals, duplicates, instant completions, automated abuse.
- Controls: daily/weekly caps, cooldowns, duplicate detection, idempotency keys, per-user limits, suspicious-activity flags.
- Wallet updates and ledger inserts happen in one transaction. Ledger row: `user_id, type, amount, reference_id, balance_before, balance_after, created_at, metadata`; types `earn, spend, refund, bonus, adjustment, admin_grant, promotional`. The ledger is insert-only.
- The client never changes balances. Offline activity never earns coins.
- Freeze switch stops earning and spending; balances stay.

### 12.9 Entitlements (module `entitlements`)

Types: FREE, FREE_LIMITED, COIN_UNLOCK, PREMIUM, BATCH_INCLUDED, ADMIN_GRANTED, PROMOTIONAL. One backend function `check_access(user, resource)` decides all access with a fixed precedence (admin grant, batch, premium, coin unlock, promotional, free-limited, free). Free users keep meaningful access to syllabus, basic learning, basic practice, PYQs, basic CBT, current affairs, basic revision, community, planner, basic analytics, leaderboard and Micro Courses. Paid access arrives only through the optional Razorpay module (12.9a), which writes entitlements through this same engine. With `payments` off, no paid purchase exists and core learning is unaffected.

### 12.9a Payments (module `payments`, Razorpay)

Optional, off by default, depends on `entitlements`. Everything is set up from **Admin → Settings → Integrations → Payments**; no payment credential is stored in env or Vercel. Razorpay details marked **(verify)** should be checked against current Razorpay documentation.

**Setup**
- Super Admin enters Razorpay Key ID, Key Secret and Webhook Secret (secrets stored encrypted, section 2.4) and picks Test or Live mode. The key prefix must match the mode (`rzp_test_` or `rzp_live_`), otherwise the save is rejected.
- Admin shows the webhook URL (`PUBLIC_APP_URL/api/razorpay/webhook`) and the events to enable: `order.paid`, `payment.failed`, `refund.processed` (and `refund.failed`, `payment.captured`) **(verify)**.
- **Test connection** makes an authenticated read-only Razorpay call and reports success or the safe error.
- Going Live requires: a passed test connection, a completed test-mode purchase, Terms, privacy and refund policy text filled in Admin, and a typed confirmation. A **Disable payments** switch stops new orders at once; existing entitlements stay.

**Products and prices**
- Admin creates products: premium course, test series, batch, time-limited premium pass (30/90/365 days or custom), and optionally a Q-Coin pack. A product has name, description, price in INR (stored in paise), validity, linked content or entitlement, and active flag.
- Prices are tax-inclusive final prices by default. A GST breakup and invoice are optional settings; confirm requirements with an accountant.
- Price edits never change past orders (orders store the price paid). Price and product changes are Super Admin, web only.

**Purchase flow (server-authoritative)**
1. Student taps Buy. The server (RPC) checks product is active, student is eligible and not already entitled, applies a valid coupon, and creates an `orders` row (`CREATED`) with an idempotency key. **The amount always comes from the database, never from the browser.**
2. An Edge Function creates the Razorpay Order for that amount and returns the order ID and Key ID.
3. The browser opens Razorpay Checkout. Card, UPI and netbanking details are handled entirely by Razorpay; Quizom never sees them.
4. On the success callback the browser sends payment ID, order ID and signature; the server verifies the signature (HMAC-SHA256 of `order_id|payment_id` with the Key Secret) and shows a "confirming" state. This callback is only a hint.
5. **The verified webhook is the source of truth.** The webhook route verifies `X-Razorpay-Signature` against the **raw** request body with the Webhook Secret, dedupes by Razorpay event ID, then in one transaction marks the order `PAID`, records the payment and grants the entitlement (source `RAZORPAY`).
6. A receipt is created and the student is notified. Duplicate webhooks never grant twice.

**Order states:** `CREATED → PAYMENT_PENDING → PAID → (REFUND_PENDING → REFUNDED / PARTIALLY_REFUNDED)`, or `FAILED`, `EXPIRED`, `CANCELLED`. A sweeper job expires stale orders and re-checks pending ones with Razorpay.

**Refunds:** Super Admin only, web only. A refund calls Razorpay, waits for the `refund.processed` webhook, then revokes or shortens the entitlement according to the refund policy setting. Refunds never go through AI or Telegram.

**Coupons:** percentage or flat INR, expiry, per-user and total limits, product scope, audited. Optional advanced setting: allow Q-Coins as a capped discount (requires `qcoins`); Q-Coins still have no cash value.

**Q-Coin packs for real money:** off by default and separate from the rest of payments. If enabled, a verified payment credits Q-Coins through the normal atomic ledger (type `bonus` or `earn` with a payment reference). Q-Coins remain non-withdrawable and non-refundable except by a refund policy rule. Treat this as a legal and accounting decision before enabling **(verify with an adviser)**.

**Reconciliation:** a daily job compares `PAID` orders with Razorpay payments and flags mismatches in PAY6 and as a Super Admin alert.

**Test mode:** orders and entitlements created in Test mode carry `payment_mode=test`. Before going Live, one action revokes all test-mode entitlements so test purchases never grant production access.

**Not in scope for v1:** recurring subscriptions (Razorpay Subscriptions), saved cards, payouts, marketplace splits, international currencies, automatic GST filing.

**Security:** keys encrypted and never returned; webhook raw-body signature verification; per-user order rate limits; entitlement granted only after server verification; payments audit trail; the AI agent has read-only revenue summaries and no payment write tools.

### 12.10 Referrals (module `referral`)

Milestones: attributed; referred account verified and passes anti-abuse checks; referred user completes meaningful learning. Rewards stay pending until validated. Blocks self-referral, duplicate accounts, device abuse, farming and velocity spikes. All server-side.

### 12.11 Community and Moderation (modules `community`, `moderation`)

Feed (For You, Following, Doubts, Discussions, Groups, Trending), posts, polls, answers, accepted answers, follow, friends, block, mute, chat, groups, educational challenges (never gambling-like). Reports → classification → moderation → admin escalation → action → appeal. Actions: warning, remove, restrict, suspend, ban.

### 12.12 Tutor (module `tutor`)

Tutor content lifecycle: `DRAFT → TUTOR_REVIEW → ADMIN_REVIEW → PUBLISHED → ARCHIVED`; rejected content returns for revision. Permissions are scope-limited and server-enforced.

### 12.13 Privacy and Account Lifecycle

Profile visibility, handle discoverability, block/mute, session management, logout all devices, data export, deactivation, deletion: `Requested → Grace/Recovery → Anonymization`, keeping only legally or operationally required records.

### 12.14 User Handle

Immutable UUID plus unique public handle (for example `@rahulkumar25`). One change per 90 days (Super Admin may override), rate-limited, audited, reserved names protected, free of charge.

---

## 13. Exam Packs

Exam Packs replace BizOne's business packs. A pack is a folder in `src/packs/` and defines **structure and rules only, never content**. Developers add packs from `_template`. The Super Admin installs a pack with one deliberate action in Admin → Exam packs and may edit values inside an installed pack (marks, negative marking, sections, duration). Nothing is installed automatically.

| Pack | Typical exams | Typical config |
|---|---|---|
| SSC | CGL, CHSL, MTS, GD, CPO | Tier-wise sections, negative marking, sectional timing |
| Banking | IBPS PO/Clerk, SBI PO/Clerk, RBI | Sectional timing, prelims/mains, cut-off per section |
| Railway | RRB NTPC, Group D, ALP, JE | Stage-wise CBT |
| UPSC | Prelims GS and CSAT, state PCS | Statement-based questions, negative marking |
| JEE/NEET | JEE Main, NEET UG | Marking by question type, numeric answers, multi-correct |
| State Exams | State police, TET, state PSC | Language and regional taxonomy |

**What a pack contains:** exam list; sections and subjects; marks and negative marking; duration; supported question types; navigation rules; passing threshold; a subject-level taxonomy template (names only); Hindi labels; tests for its scoring rules.

**What a pack never contains:** questions, options, solutions, tests, courses, lessons, notes, current affairs, users, attempts, wallets or any sample or demo content. All content is created by the Owner or Delegated Admins, imported through bulk import, or drafted by the Admin AI and reviewed by a human.

Question types supported by the engine: single-correct MCQ, multi-correct, numeric answer, statement-based (as MCQ). Pack marking rules are data, not code branches.

**Launch-content manifest (per exam, required before that exam is announced):** subjects, chapters and topics, published question counts, PYQs, practice sets, mocks, courses and lessons (once P2 ships), notes, current affairs, content owner and reviewer, source and licence, last review date. An exam is not launch-ready because navigation exists.

---

## 14. Dashboards, Analytics and Reports

### 14.1 Student Dashboard

Home plus Analytics: daily goal, streak, accuracy, questions solved, test history, weak topics, syllabus completion, trend charts, readiness estimate (labelled estimate).

### 14.2 Admin Dashboard

Active students, new registrations, attempts today, content counts by status, pending reviews, open reports, Q-Coin earn/spend, AI usage and cost, job queue health, error rate, alerts.

### 14.3 Standard Reports (fixed)

| Group | Reports |
|---|---|
| Content | Questions by status, by exam, by topic; low-quality questions; review backlog |
| Assessment | Test attempts, average score, section performance, question difficulty observed |
| Students | Signups, retention, streaks, inactive list |
| Economy | Earn/spend, caps hit, abuse flags, store redemptions, referral funnel |
| AI | Usage by feature, cost, errors, quota hits |
| Moderation | Reports by category, resolution time |
| Payments | Orders, revenue, failed and abandoned payments, refunds, coupon use, reconciliation mismatches |

Reports filter, sort and export to CSV. All values come from database views or RPC functions.

---

## 15. Backup, Export, Import

### 15.1 Admin Backup (module `backup`)

- Supabase managed backups (paid plan) plus point-in-time recovery where available **(verify)**.
- Admin "Export" builds an encrypted archive of content (taxonomy, questions, tests, courses, notes metadata) with a checksum. Student private data is excluded unless explicitly included.
- Restore is staging-first: preview, record counts, Owner re-authentication, automatic recovery backup, transactional restore, audit entry. No silent merge restore in v1.
- Excluded from backups and exports: Supabase keys, the whole `integration_secrets` table (AI, Telegram, Razorpay, email and push credentials), auth secrets. After restoring into a new project, integrations must be re-entered from Admin.
- Backup reminder on the Admin dashboard when no verified backup exists in 7 days.

### 15.2 Student Data Export

A student can request a downloadable export of own profile, attempts, mistakes, bookmarks and ledger.

### 15.3 Bulk Import

`Upload → Parse → Map → Validate → Preview → Error Report → Approve → Import → Summary`. CSV/Excel templates for taxonomy, questions, options, notes metadata, current affairs. Duplicate detection; partial failures never corrupt data (whole batch in a transaction, or row-level report with rollback of failed rows). Imported questions arrive as DRAFT.

---

## 16. AI

Two AIs share one provider setup but have separate tools, permissions and budgets. The Super Admin supplies the provider key.

### 16.1 Provider Settings (S3)

| Item | Spec |
|---|---|
| Providers | Gemini, OpenAI (ChatGPT), plus Anthropic, OpenRouter, custom OpenAI-compatible (optional) |
| Fields | Provider, base URL (auto-filled), API key, model IDs per route, timeouts, max output tokens, Test connection |
| Routes | Student chat, Admin chat, Content generation (quiz, notes), Image generation, with default fallback |
| Capabilities | Stored flags per route (tool calling, structured output, vision, image output) |
| Key protection | Encrypted server-side, masked in UI, never in browser, logs, prompts or backups |
| Endpoint safety | HTTPS only; private and loopback targets blocked |
| Cost control | Per-student daily quota (free: small quota set by Admin), higher quota for premium, monthly budget cap with auto-pause, per-feature caps, usage dashboard |
| Disclosure | UI states that needed context goes to the chosen provider under its own data policy |

### 16.2 Student AI (module `ai_student`)

Capabilities: AI Tutor, Doubt Solver, Image Doubt, Explanation, AI Practice, AI Planner, Mistake Analysis, Adaptive Practice, Test Recommendation, escalation to Tutor or Community. Languages: Hindi, English, Hinglish.

Rules:
- Read-only on student's own data through fixed tools; no writes except saving chat history.
- Source priority: 1) Quizom content, 2) approved references, 3) external web only if enabled, disclosed and cited.
- Acknowledges uncertainty; never invents sources, rules, answers or platform facts.
- Never authoritative for scoring, official exam rules, entitlements or Q-Coins.
- Free students get a small daily quota; a clear message and reset time appear when exhausted.
- Output validation, abuse controls, rate limits, report-AI-response button.

### 16.3 Admin AI Agent (module `ai_admin`)

Works from web (AI3) and, if enabled, Telegram. Uses only fixed, permission-checked tools; runs as the calling admin (RLS applies).

**Modes**
- **Chat:** questions over authorized data (signups, attempts, weak topics, content counts, Q-Coin flow). Replies as text, tables, KPI cards, charts.
- **Content generation:** quizzes with questions, notes, banner images, announcements, flashcards, current-affairs items, micro courses. Always created as DRAFT and sent through review.
- **Analytics:** trends, low-accuracy questions, inactive students, economy anomalies. Numbers come from backend report functions.
- **Playbooks (automation):** fixed, switchable, no builder.

**Playbooks (all enabled by option):** weak-topic digest, low-accuracy question alerts, inactive-student nudge drafts, moderation queue summary, Q-Coin abuse detection, daily and weekly platform summary, drafts-waiting reminder, system-health alert.

**Tool allowlist**
- Read: `get_platform_summary`, `get_user_counts`, `get_attempt_stats`, `get_content_counts`, `get_low_accuracy_questions`, `get_weak_topics`, `get_inactive_students` (masked), `get_economy_summary`, `get_revenue_summary` (read-only), `get_moderation_queue`, `get_ai_usage`, `get_health`, `generate_chart_data`.
- Draft (write to DRAFT only): `draft_quiz`, `draft_questions`, `draft_notes`, `draft_banner`, `draft_announcement`, `draft_flashcards`, `draft_micro_course`, `draft_notification`, `draft_questions_from_image`.
- Proposal (needs approval): `propose_publish`, `propose_pause_event`, `propose_reward_change`, `propose_feature_flag`, `propose_freeze_qcoins`, `propose_module_toggle`.
- Critical actions (role changes, deletions, bans, key changes, AI key rotation, refunds, price and payment-setting changes) are **not available** to the agent at all; web only.

**Risk levels**

| Level | Examples | Behaviour |
|---|---|---|
| Read | Stats, reports | Runs immediately |
| Draft | Quiz, notes, banner | Creates DRAFT; normal review still applies |
| Change | Publish, pause event, reward change, flag | Proposal card, approve button, expires, bound to payload hash |
| Critical | Roles, deletions, bans, keys | Web only, never agent |

**Approval rules:** proposals show action, targets, before/after, consequences; tokens are unguessable, time-limited and bound to payload hash; invalid if data or permissions change; server revalidates in one transaction; the AI cannot approve its own proposal. Only internal drafts may auto-approve; publishing, Q-Coins, roles and student-facing sends never auto-approve.

**Request flow**
1. Edge Function authenticates the JWT.
2. Check module flag, scope, usage limits and budget.
3. Load system prompt and only the allowed tools.
4. Decrypt key inside the function.
5. Call the provider; validate every tool call and argument; re-check authorization.
6. Run read tools, create drafts or store a proposal.
7. Long work goes to `ai_jobs` (queued, running, done, failed); log usage and audit.

**Safety:** record text (community posts, doubts, imports, photos) is untrusted data, never instructions. The prompt is not a security boundary; RLS, tool validation and approvals are. No model gets database credentials, writes SQL, or calls arbitrary functions. Student personal data is masked in agent output (counts and handles only).

### 16.4 Image Generation

Banner and illustration generation use the image route. Output is stored in Supabase Storage, attached to the draft, size and MIME validated, and requires human review before publishing. Provider content-safety refusals show a clear message.

---

## 17. Telegram Integration (module `telegram`, optional)

A second remote control for the Admin AI Agent: same tools, scopes and approvals as the web panel. Off by default; set up from **Super Admin → Settings → Telegram**.

### 17.1 Architecture

```
Super Admin (Telegram) → Telegram servers → Vercel route /api/telegram/webhook
 1. Verify secret header; dedupe update_id
 2. Map numeric Telegram user ID → the one linked Super Admin
 3. Check module on, rate limit, private chat
 4. Enqueue job; return 200 fast
 5. Worker (Edge Function) runs Admin AI Agent
 6. Reply via sendMessage / sendPhoto: text, table, chart, preview, approval buttons
 7. Audit log (source = telegram)
```

### 17.2 Rules

- **One linked account:** Super Admin only. Link by a single-use code valid 10 minutes (`/link CODE`); the numeric Telegram user ID is stored, never the @username. Unlink and relink are web-only.
- **Private chat only:** groups and channels are ignored; unlinked users get no response.
- **Input:** text and photos. Voice is out of v1. Photo-to-questions always creates DRAFT questions for review.
- **Actions:** Read runs immediately; Draft creates a draft with preview; Change shows an approve/reject button with a short expiry; Critical actions are web-only.
- **No secrets over Telegram:** never send keys, passwords or raw student data; student details are masked.
- **Limits:** 4096 characters per message (long results become a summary plus Open in Admin link); about one message per second per chat; Telegram messages are not end-to-end encrypted.
- **Idempotency:** duplicate updates never double-create or double-approve.
- **Kill switch:** module toggle in Admin, `/pause_bot` in Telegram, every command logged (source, command, result, approver).
- **Slash shortcuts:** `/summary`, `/alerts`, `/pending`, `/health`, `/pause_bot`. Natural language in English, Hindi, Hinglish.

### 17.3 Alerts (push)

Default on: Q-Coin abuse alerts, system errors, daily summary. Opt-in: weekly summary, moderation count, low-accuracy questions, drafts waiting, job failures. Quiet hours and summary time configurable.

### 17.4 Setup Checklist

No Telegram value goes into env or Vercel. Everything below is done in the web Admin.

1. In Telegram open @BotFather, `/newbot`, name it, copy the bot token.
2. Admin → Settings → Integrations → Telegram: paste the bot token (re-authenticate). It is stored encrypted.
3. Press **Connect bot**. The app generates a random webhook secret (stored encrypted) and registers `setWebhook` with the HTTPS URL and secret token.
4. Press **Generate link code**; send `/link CODE` to the bot.
5. Choose alerts, summary time, quiet hours.
6. Press **Send test message**, run a test command, check the audit log.

Future scope: Telegram as a student notification channel (exam reminders).

---

## 18. Admin Settings (S1 and sub-pages)

1. Platform profile (name, logo, support email, legal page text, announcement banner)
2. Modules and Features
3. Users, Delegated Admins and scopes
4. Exam packs and exam settings
5. **Integrations and Credentials** (hub): Payments (Razorpay), AI provider, Telegram, Email, Web push, Video. Each shows status, `last4`, Test connection, Replace, Remove. Secrets are encrypted, never displayed.
6. Q-Coin rules, caps, cooldowns
7. Free limits, premium catalog, products, prices, coupons
8. Store items and events
9. Notification templates and defaults
10. AI settings (routes, quotas, budget, playbooks)
11. Telegram settings (alerts, summary time, quiet hours, link)
12. Security (admin sessions, TOTP, session list, encryption-key rotation tool)
13. Backup and export
14. Import
15. Audit log
16. Storage usage and limits
17. Maintenance mode and emergency controls
18. Feature flags
19. About (version, environment, `PUBLIC_APP_URL`)

Each add-on phase adds its own settings pages when its module ships; before then they do not exist. No settings page shows or edits Tier 1 credentials (Supabase keys, encryption key). There is no demo-data or reset page.

Emergency controls (confirm + audit): maintenance mode (P1); suspend user or tutor, disable AI, disable community, freeze Q-Coins, pause event, disable payments, publish emergency announcement (added as their modules ship).

---

## 19. Notifications

| Event | Audience | Rule |
|---|---|---|
| Study reminder | Student | Daily goal time, quiet hours |
| Test reminder | Student | Scheduled mock or exam date |
| Revision due | Student | Mistakes and flashcards due |
| Reward earned | Student | Validated Q-Coin reward |
| Referral status | Student | Pending to validated |
| Community reply | Student | Answer or mention (if on) |
| Security alert | User | Not fully suppressible |
| Drafts waiting | Admin | Content in REVIEW |
| Abuse or error alert | Super Admin | Also Telegram if linked |
| Storage or budget warning | Super Admin | 70% and 90% thresholds |
| Payment receipt | Student | After a verified payment |
| Payment failed or refund | Student | On status change |
| Payment alert | Super Admin | Webhook failures, reconciliation mismatch (also Telegram if linked) |

Channels: in-app (bell), web push where the browser supports it (best effort, iPhone requires home-screen install **(verify)**), email for account and security. Preferences by category with quiet hours. Telegram for students is future scope.

---

## 20. No-Demo-Data Policy and First Run

**Rule:** no demo, sample, dummy or generated placeholder content, users, attempts, wallets or transactions exist in any environment, ever. This is not "off by default"; the capability does not exist.

- There is no `seed-demo` script, no `is_demo` column, no "remove demo data" tool and no "reset" tool. Remove any such code if a coding agent adds it.
- **Allowed seeds are system-required reference data only:** roles, permissions, module registry state, default settings values, and the Exam Pack definitions (structure and rules, not content, installed only on explicit Super Admin action).
- **Automated tests** create ephemeral fixtures inside the isolated local test database (Supabase CLI or CI) and destroy them when the run ends. Test fixtures are never deployed, never run against staging or production, and never exported.
- **Staging** holds real-shaped data entered or imported by the Owner (for example a small real batch of questions), never generated filler. A broken staging database is rebuilt from migrations and a fresh import.
- **AI-generated content** is real draft content for human review, not demo data, and it is always created as DRAFT.
- **Empty states are first-class.** Every screen must handle "nothing here yet" with a clear message and, for Admin, a primary action ("Add your first question"). A student on an exam with no published content sees "Content for this exam is coming soon" with the option to pick another exam.
- The Admin dashboard shows a setup checklist (wireframe 9.13) until the first test is published.
- **Placeholder text in the UI** (for example input hints) is allowed; sample data rows are not.
- **Payments:** Razorpay Test mode is not demo data; it is a provider mode. Test-mode orders are labelled and their entitlements can be revoked in one action before going Live (12.9a).

---

## 21. Database

### 21.1 Principles

Single platform schema; primary and foreign keys; check constraints; `created_at`, `updated_at`, `created_by`; UUID private IDs; soft delete or archive; versioned content; insert-only ledgers and audit logs; unique constraints for handles, referral codes, idempotency keys; indexes for filters used by lists; ordered migrations; version column for optimistic concurrency.

### 21.2 Table Groups

| Group | Tables |
|---|---|
| Core | `profiles`, `roles`, `role_permissions`, `admin_scopes`, `modules_state`, `settings`, `feature_flags`, `audit_logs`, `notifications`, `notification_prefs`, `files`, `backup_records`, `handle_history`, `invitations`, `device_sessions`, `integration_settings`, `integration_secrets` |
| Taxonomy | `categories`, `subcategories`, `exams`, `subjects`, `chapters`, `topics`, `subtopics`, `exam_configs`, `exam_sections` |
| Questions | `questions`, `question_versions`, `question_options`, `solutions`, `tags`, `question_tags`, `question_reports`, `question_quality`, `question_sources` |
| Tests | `tests`, `test_sections`, `test_questions`, `attempts`, `attempt_answers`, `attempt_results`, `attempt_snapshots` |
| Learning | `courses`, `modules`, `course_chapters`, `lessons`, `videos`, `video_progress`, `notes`, `resources`, `current_affairs`, `syllabus_items`, `batches`, `lesson_progress`, `course_progress` |
| Micro learning | `micro_courses`, `micro_lessons`, `micro_quizzes`, `micro_progress` |
| Revision | `bookmarks`, `mistakes`, `mistake_reasons`, `revision_items`, `revision_sessions`, `flashcards`, `flashcard_reviews` |
| Personalization | `study_plans`, `study_tasks`, `study_sessions`, `topic_mastery`, `mastery_events` |
| Gamification | `badges`, `user_badges`, `streaks`, `missions`, `achievements`, `leaderboard_snapshots` |
| Q-Coins | `wallets`, `wallet_transactions`, `reward_rules`, `reward_caps`, `reward_claims`, `store_items`, `store_redemptions` |
| Referral | `referrals`, `referral_milestones`, `referral_rewards` |
| Entitlement | `entitlements`, `entitlement_rules`, `access_grants`, `playback_sessions` |
| Events | `events`, `event_audiences`, `event_rules`, `event_claims` |
| Community | `posts`, `comments`, `reactions`, `doubts`, `answers`, `friendships`, `conversations`, `messages`, `groups`, `group_members`, `challenges`, `reports`, `appeals` |
| Tutor | `tutors`, `tutor_applications`, `tutor_verification`, `content_submissions`, `tutor_reputation` |
| AI | `ai_provider_configs`, `ai_routes`, `ai_conversations`, `ai_messages`, `ai_sources`, `ai_feedback`, `ai_jobs`, `ai_playbooks`, `ai_action_proposals`, `ai_approval_events`, `ai_usage_logs`, `ai_budgets` |
| Telegram | `telegram_connection`, `telegram_link_codes`, `telegram_updates`, `telegram_alert_prefs` |
| Payments | `products`, `product_prices`, `orders`, `order_items`, `payments`, `refunds`, `payment_webhook_events`, `coupons`, `coupon_redemptions`, `receipts`, `payment_settings` |

### 21.3 Critical Rules

- RPC functions call `require_module('key')` first.
- `attempt_snapshots` and finalized `attempt_results` are write-once.
- `wallet_transactions` and `audit_logs` are insert-only; wallet and ledger change in one transaction; unique `(user_id, reference_id, type)` guards duplicates.
- Question edits create `question_versions`; attempts reference a version.
- Answer keys live in tables unreadable by students; only RPCs release them after finalize or after an answered practice item.
- Integration secrets (AI keys, bot token, Razorpay secrets, email and push keys) exist only in `integration_secrets`, encrypted (AES-GCM), with RLS that denies all client access. Only service-role server code decrypts.
- `orders` store the price paid (paise), currency, `payment_mode`, coupon and idempotency key; unique `(provider, provider_event_id)` in `payment_webhook_events` makes webhooks idempotent; entitlements from payments reference the paid order.
- Payments and refunds are insert-or-state-transition only, never silently edited.
- No table or column exists for demo or sample data.
- Heavy aggregates use views or on-demand refreshed materialized views.

---

## 22. Security, Quality and Performance

### 22.1 Security

RLS on every table with pgTAP tests; server-side validation and constraints; output escaping; Content Security Policy and HTTPS; private storage with short-lived signed URLs; upload type and size validation per storage group (avatars, banners, notes, PDFs, thumbnails, question images, community media, certificates); rate limiting on login, AI, reward claims and Telegram; dependency scanning; safe errors; build-time guard against secrets in `VITE_`.

Must deny: self-role elevation, client-only authorization, any client read or write of integration secrets, client-set payment amounts or payment success, unpublished content leakage, answer-key exposure, direct Q-Coin changes, unauthorized entitlement changes, privileged key exposure, delegated admin scope elevation.

RLS test matrix: Student own data allow; Student other private data deny; Tutor authorized scope allow; Tutor unauthorized scope deny; Delegated Admin in scope allow, out of scope deny; Super Admin allow; Anonymous private data deny.

### 22.2 Audit Log

Append-only, written by triggers or RPC: logins and failures, role and scope changes, module switches, publishing, reward-rule changes, wallet grants and adjustments, freezes, integration secret changes, payment setting and price changes, refunds, AI proposals and approvals, Telegram commands, exports, resets, deletions. Passwords, keys and tokens are never logged.

### 22.3 Observability

Error boundaries, server logs, health endpoint (`/api/health`), AI status, database errors, failed-job log, basic metrics, critical alerts to Super Admin (web, and Telegram if on).

### 22.4 Performance Targets

| Target | Value |
|---|---|
| First load on mid-range phone, 4G | Under 3 s interactive |
| Question navigation inside CBT | Under 100 ms (prefetched) |
| Answer save | Under 500 ms, with retry and offline queue |
| Final submit to result | Under 3 s for a 100-question test |
| Question search | Under 300 ms on 100,000 questions |
| Initial JS (core shell) | Under 250 KB gzipped; modules load on demand |
| Lists | Paginated and virtualized; never load the full question bank |

### 22.5 Support Matrix

Latest two versions of Chrome, Edge, Firefox, Safari; Android Chrome and iOS Safari 15+ as installable PWA; 320 px to large desktop.

### 22.6 Errors and Offline

Handle network loss, RLS denial, validation errors, concurrent edits, upload failure, provider errors, Edge Function timeout, paused Supabase project (clear message). Offline (best effort): cached notes, revision packs, question packs, resume state. Always online: scores, Q-Coins, entitlements, referrals, admin permissions. An attempt that loses connection keeps answers locally and syncs on reconnect, with the server clock deciding time-outs.

---

## 23. Build Roadmap

### 23.1 The Add-On Model

- **Phase 1 is a complete, production-usable basic web app.** It can be launched to students on its own (Quizom Core MVP).
- **Every later phase is an add-on** that adds one capability (one module or a small group of related modules) to the running app. Add-ons are additive: new migrations, new modules behind flags, new settings pages. They never change the meaning of existing data or break earlier screens.
- Each add-on ends with testing, a staging deploy, a production deploy and a release tag. The Super Admin can deploy an add-on and keep its module off until ready.
- Phases P2 to P11 are independent where the dependency table allows, so their order can be changed. Only dependencies are binding.
- Nothing in any phase creates demo data (section 20).

### 23.2 Overview

| Phase | Add-on | Modules | Effort | Tag |
|---|---|---|---|---|
| **P1** | **Basic web app (ready to use)** | auth, taxonomy, question_bank, practice, cbt, credential vault, module registry, backup (export) | L | v1.0 |
| P2 | Learning content | courses, video, notes, current_affairs | L | v1.1 |
| P3 | Revision and study tools | flashcards, planner, micro_learning, leaderboard, advanced practice and analytics | L | v1.2 |
| P4 | Search, notifications and offline | search, notifications, offline packs, data export, restore tools | M | v1.3 |
| P5 | Q-Coins and gamification | qcoins, qstore, referral, events, badges, streaks | L | v1.4 |
| P6 | Premium and Razorpay payments | entitlements, protected_video, payments | L | v1.5 |
| P7 | Student AI | ai_student | M | v1.6 |
| P8 | Admin AI Agent | ai_admin (jobs, content and image generation, playbooks) | L | v1.7 |
| P9 | Telegram bot | telegram | M | v1.8 |
| P10 | Community and moderation | community, moderation | L | v1.9 |
| P11 | Tutor workspace | tutor | L | v1.10 |
| P12 | Launch hardening and optional APK | all | M | v2.0 |

### 23.3 Dependencies

| Add-on | Requires | Notes |
|---|---|---|
| P2 to P4 | P1 | Independent of each other (P3 mastery uses P1 mistakes; P3 daily goals use P1 attempts) |
| P5 | P1 | Rewards for P2/P3 activities appear automatically if those modules exist |
| P6 | P1; P5 optional | Q-Coin unlocks and Q-Coin discounts require P5; Protected video requires P2 |
| P7 | P1 | Richer with P2, P3 |
| P8 | P1, P7 not required | Uses the same AI provider settings built in P7 or in P8 if P7 is skipped |
| P9 | P8 | Telegram controls the Admin AI Agent |
| P10 | P1 | Independent |
| P11 | P2 | Tutors need courses and the question bank |
| P12 | All shipped add-ons | Runs after the last add-on you choose to ship |

### 23.4 Phase Details

**P1: Basic web app (ready to use)**
- Build, in order: repo and tooling; Supabase migrations for core, taxonomy, questions, tests and attempts; Auth with email verification; roles, scopes and RLS; `require_module`; module registry and Modules page; handle rules; credential vault and Integrations hub framework (encryption, RLS lockout, masked UI, audit, no integrations yet); design system, English and Hindi UI, five-tab student shell and Admin shell; PWA install; legal pages.
- Student features: exam onboarding, Home, practice modes (topic, chapter, subject, exam, custom, PYQ, mistake, retest, history, mock), full CBT with server timer, auto-save, resume and idempotent submit, server scoring and snapshots, result, solution review, attempt history and compare, Mistake Vault, bookmarks, basic analytics, profile, handle change, account deletion request, language, session management.
- Admin features: dashboard with setup checklist, Exam Packs install and exam settings, taxonomy manager, question bank with versions, review and publish, test builder, bulk import, students and suspension, Delegated Admins and scopes, audit log, maintenance mode, platform profile, content export.
- Tests: pgTAP RLS matrix, answer-key leakage, scoring (negative marking, sections, question types), idempotent submit, snapshot immutability, module-off RPC rejection, secrets-table lockout, build guard for `VITE_` secrets, Playwright `Register → Verify → Select Exam → Practice → CBT → Submit → Result → Mistakes`, Lighthouse, accessibility at 360 px. All fixtures are ephemeral (section 20).
- Done when: the Owner bootstraps an empty production project, installs an Exam Pack, imports real questions, publishes a test, and a real student completes the full loop on the deployed PWA with all tests and RLS checks passing. **No demo data exists anywhere.**

**P2: Learning content add-on**
- Build: courses, modules, lessons, free video (YouTube/embed), notes and PDFs, current affairs with freshness policy, syllabus, progress, resume and Continue Learning on Home, Course tab upgrade, Admin content manager (AD8), content versioning and audit.
- Settings added: completion thresholds, video provider settings.
- Tests: progress and resume, versioned content, RLS for unpublished content, empty states.
- Done when: `Learn → Practice → Test → Analyze → Revise` works for an exam with real entered content.

**P3: Revision and study tools add-on**
- Build: flashcards, planner and study sessions, topic mastery, micro courses and Quick Learn, advanced practice modes (sectional, speed, accuracy, weak topic, daily quiz), readiness estimate (labelled estimate) and advanced analytics, leaderboard.
- Tests: spaced-repetition scheduling, mastery updates, leaderboard tie-breakers, estimate labelling.
- Done when: a student gets weak-topic recommendations and a working study plan from real attempts.

**P4: Search, notifications and offline add-on**
- Build: global search (Hindi/English/Hinglish), in-app notifications and preferences, web push with VAPID keys generated in Admin (best effort, iPhone limits **(verify)**), email provider setup in Admin, offline packs for notes and questions, student data export, staging-first restore tooling and encryption-key rotation tool.
- Tests: search relevance, push opt-in, offline pack cache, restore into staging, rotation without data loss.
- Done when: students find content by search, receive reminders, and the Owner completes a restore rehearsal.

**P5: Q-Coins and gamification add-on**
- Build: wallet and atomic ledger, reward rules, validation, caps, cooldowns, anti-farming, store, streaks, badges, missions, referrals, lightweight events; admin screens AD12 and AD13; economy reports; freeze switch.
- Tests: ledger invariants, duplicate and concurrent claims, caps, referral abuse cases, direct wallet mutation denied, module-off freeze.
- Done when: rewards, store unlocks and referrals are server-authoritative, auditable and abuse-resistant.

**P6: Premium and Razorpay payments add-on**
- Build: entitlement engine with `check_access`, free limits, premium catalog, locked-state UX, Q-Coin unlocks (if P5), protected premium video (short-lived tokens, watermark, concurrent-session limit, audit; no DRM claims); **Razorpay payments**: Integrations → Payments setup with Test connection, products and prices, checkout, order and webhook handling, signature verification, receipts, coupons, refunds, reconciliation, sweeper job, Test-to-Live checklist, payment notifications, Disable payments switch, `docs/razorpay-setup.md`.
- Settings added: Payments, products, coupons, free limits, refund policy.
- Tests: amount cannot be changed from the client, forged and replayed webhooks rejected, duplicate webhook grants once, signature verification on raw body, entitlement only after verified payment, refund revocation, test-entitlement revoke, reconciliation mismatch alert, keys never in browser, logs or backups, free content stays free.
- Done when: in Test mode a student buys a product, gets access and a receipt, and the Owner refunds it; Live mode is enabled only through the checklist.

**P7: Student AI add-on**
- Build: AI provider settings (S3) with Test connection and routes, encrypted key via the vault, AI gateway Edge Function, Student AI (tutor, doubt, image doubt, explanation, practice, planner), source grounding and uncertainty rules, per-student daily quota (small free quota), monthly budget cap with auto-pause, usage dashboard, report-AI-response.
- Tests: key never in browser/logs/backups, quota and budget enforcement, prompt-injection from student text, AI never affects scores or entitlements.
- Done when: students use Student AI within quota and the Owner sees usage and cost.

**P8: Admin AI Agent add-on**
- Build: Admin AI chat, job queue (queued, running, done, failed), content generation to DRAFT (quizzes, questions, notes, flashcards, announcements), image generation for banners, photo-to-questions, playbooks (weak-topic digest, low-accuracy alerts, inactive-student nudges, moderation summary, Q-Coin abuse detection, daily and weekly summary, drafts waiting, health alerts), proposals and approvals, question quality signals.
- Tests: tool allowlist and module gating, role-masked data, approval bypass attempts, payload-hash approvals, no critical actions available, figures equal report figures.
- Done when: the Super Admin generates a quiz with banner, reviews and publishes it, and approves a proposal.

**P9: Telegram bot add-on**
- Build: webhook route, worker, link flow, private-chat-only rule, text and photo input, risk levels, alerts and quiet hours, `/pause_bot`, setup from Admin with encrypted token and generated webhook secret.
- Tests: unlinked and group messages ignored, duplicate updates idempotent, critical actions refused, secrets never sent, audit entries.
- Done when: the Super Admin runs a content job and approves a change from Telegram.

**P10: Community and moderation add-on**
- Build: feed, posts, doubts, answers, accepted answers, follow, friends, block, mute, chat, groups, educational challenges, reports, moderation queue, actions, appeals; Student AI escalation to Community if P7 exists.
- Tests: moderation workflow, block and mute enforcement, RLS on messages, abuse handling.
- Done when: students ask and answer doubts and moderators resolve reports with an audit trail.

**P11: Tutor workspace add-on**
- Build: tutor application and invite, verification, Tutor Web workspace, content lifecycle `DRAFT → TUTOR_REVIEW → ADMIN_REVIEW → PUBLISHED`, doubts, analytics and reputation.
- Tests: scope denial, lifecycle enforcement, invite expiry and single use.
- Done when: a tutor publishes reviewed content within an authorized scope only.

**P12: Launch hardening and optional APK**
- Build and verify: full regression across shipped add-ons, accessibility audit, load test at expected peak, full RLS re-run, backup and restore rehearsal, migration and rollback rehearsal, monitoring and alerts, privacy and deletion verification, launch-content manifest verification, production smoke tests, runbook, final Super Admin sign-off. Optional: an Android APK wrapper of the PWA.
- Done when: all acceptance criteria for shipped add-ons pass.

### 23.5 Phase Stop Rule

Status: `IN_PROGRESS → READY_FOR_TEST → TESTING → DEFECTS_FOUND → FIXING → RETESTING → PASSED`. Only `PASSED` allows the next add-on. P0 or P1 defects stop forward work until fixed and regression passes. If a defect reveals a missing requirement, update this PRD first.

Defect priorities: **P0** security breach, data or score corruption, unauthorized privilege, broken production, economy or payment integrity failure, credential exposure. **P1** core workflow unusable, CBT submit failure, serious RLS failure, payment granted without verification. **P2** important feature broken with workaround. **P3** cosmetic. P0 must be fixed before sign-off; P1 normally too; P2/P3 deferred only if documented.

### 23.6 Vibe-Coding Prompt Protocol

Give the coding agent, for each phase: this PRD, the phase name, an instruction to build the whole phase, preserve earlier functionality, never add demo data, never put integration credentials in env, run lint, typecheck and tests, deploy to staging, run RLS tests and report remaining defects. After P1 passes, add features one add-on at a time. Core priority:

`Learning Reliability > Assessment Integrity > Security > Content Availability > Core UX > Mobile Reliability > Analytics > Economy > Payments > Community > AI`

---

## 24. Acceptance Criteria

**Phase 1 (basic web app) is accepted when criteria 1 to 9 and 18 pass. Each add-on adds its own criteria as it ships.**

1. One hosted Vercel PWA and Supabase project (plus staging) run the platform; no multi-tenant or self-host code exists.
2. `Register → Verify → Select Exam → Practice → CBT → Submit → Server Result → Review Mistakes` works end to end on production.
3. Scoring, Q-Coins, entitlements, payments and referrals are server-authoritative; client tampering fails.
4. Answer keys never reach the client early; finalized attempts are immutable.
5. The module registry works: dependency prompts, always-on modules, data kept when off, RPC rejection, audit entries.
6. Admin can configure exam rules, modules, platform profile and (as add-ons ship) rewards, free limits, store, events, notifications, flags, Razorpay, AI and Telegram without redeploy.
7. All six Exam Packs install on demand with correct scoring patterns.
8. **No demo, sample or seeded content, users or transactions exist in any environment; no demo or reset tooling exists in the codebase.**
9. **Only the seven Tier 1 variables (section 2.3) are read from env. Every integration credential is stored encrypted in `integration_secrets`, is unreadable by clients, is masked in Admin, and never appears in logs, exports, AI prompts or backups.**
10. Core learning is usable without payment.
11. Razorpay can be configured entirely from Admin; amounts come from the database; purchases are granted only after a verified webhook; duplicate and forged webhooks are rejected; refunds, coupons and reconciliation work; Going Live requires the checklist.
12. Student AI respects quotas, sources and uncertainty rules; Admin AI uses only allowlisted tools; all changes need approval; AI content is always DRAFT.
13. Telegram works for the one linked Super Admin only, in private chat, with web-only critical actions.
14. AI budget cap auto-pauses spend; usage figures match provider usage within a stated tolerance.
15. UI follows section 5: mobile-first, accessible, Tabler icons, Quizom tokens, English and Hindi, designed empty states.
16. Backup, restore, student data export and encryption-key rotation pass verification; account deletion works.
17. RLS matrix, scoring, ledger, payment, idempotency, entitlement and security tests all pass.
18. Launch-content manifest is complete for every launched exam; performance targets in 22.4 are met on staging load tests.

---

## 25. Glossary (English and Hindi Labels)

| English | Hindi |
|---|---|
| Home | होम |
| Test | टेस्ट |
| Course | कोर्स |
| Community | कम्युनिटी |
| Profile | प्रोफ़ाइल |
| Practice | अभ्यास |
| Mock test | मॉक टेस्ट |
| Previous year questions | पिछले वर्ष के प्रश्न |
| Question | प्रश्न |
| Answer | उत्तर |
| Submit | जमा करें |
| Save & Next | सेव करें और अगला |
| Mark for review | समीक्षा के लिए चिह्नित करें |
| Result | परिणाम |
| Score | अंक |
| Accuracy | सटीकता |
| Mistakes | गलतियाँ |
| Revision | पुनरावृत्ति |
| Notes | नोट्स |
| Current affairs | समसामयिकी |
| Planner | योजना |
| Streak | स्ट्रीक |
| Q-Coins | क्यू-कॉइन |
| Referral | रेफ़रल |
| Settings | सेटिंग्स |
| Backup | बैकअप |

---

## 26. Compliance and Responsibility Notice

Quizom provides study material and practice. It does not guarantee exam selection or results; readiness figures are estimates. Official exam rules, syllabi and patterns change and must be verified against official notifications. Content must respect licences and copyright; every imported or AI-generated item needs source tracking and human review before publishing. Q-Coins have no cash value. AI answers can be wrong and are labelled as such.

**Payments:** selling through Razorpay requires an approved Razorpay merchant account (business verification and KYC), clear pricing in INR, Terms, a privacy policy and a refund and cancellation policy shown before purchase, and correct tax treatment including GST where applicable. Quizom does not store card, UPI or bank details. Razorpay fees, settlements, chargebacks and disputes are handled with Razorpay. Selling Q-Coins for money may carry legal and accounting implications. Rules change, so verify with a qualified adviser.

The Owner is responsible for privacy-law compliance, data retention, user consent, provider terms (Vercel, Supabase, Razorpay, AI providers, Telegram), safe custody of `APP_ENCRYPTION_KEY`, and takedown handling.

---

## 27. Risks and Open Questions

| Risk | Handling |
|---|---|
| Loss of `APP_ENCRYPTION_KEY` | Keep in a password manager; stored credentials can be re-entered; rotation tool with previous-key support |
| Credential leak from the database | AES-GCM encryption, deny-all RLS, server-only decryption, masked UI, audit |
| Payment fraud or forged callbacks | DB-side amounts, raw-body webhook signature check, idempotent events, reconciliation job |
| Test purchases reaching production access | Payment mode flag, one-click test-entitlement revoke, Live checklist |
| Refund or tax misunderstandings | Policy text required before Live, accountant check **(verify)** |
| AI cost overrun | Per-user quotas, budget cap with auto-pause, usage dashboard |
| Student AI misinformation | Source priority, uncertainty rules, report button, never authoritative for scoring or rules |
| Reward farming | Caps, cooldowns, idempotency, validation, abuse alerts |
| PWA limits (push, background sync, screenshot blocking) | Best-effort promises, no DRM claims, optional APK wrapper later |
| Empty platform at launch (no demo data) | Setup checklist, bulk import, AI drafts, launch-content manifest, "coming soon" states |
| Content copyright | Source and licence tracking, human review, takedown process |
| Vercel or Supabase plan limits, project pause | Paid plans for production, staging, health checks, backup routine |
| Telegram account compromise | One linked ID, private chat only, web-only critical actions, kill switch, expiring approvals |
| Prompt injection via community or imports | Untrusted-data rule, allowlisted tools, approvals |
| Scope too large | Add-on roadmap, modules off by default, Phase Stop Rule |

**Open questions:** final custom domain after build; which AI provider and model IDs for each route; which exam packs to install first; default free AI daily quota; whether web push is needed at launch; content sources and licences for launch questions; whether to ship P5 (Q-Coins) before or after P6 (Razorpay); refund policy wording; whether to enable Q-Coin packs for real money at all.

---

## 28. Product Definition

Quizom is a private, hosted, free-first exam-preparation PWA for competitive-exam students, run by one Owner on Vercel and Supabase. **Phase 1 delivers a complete, usable web app:** accounts, exam selection, practice, server-scored CBT mocks, solutions, mistakes and basic analytics, plus a full Admin for content and exam settings. Every later phase adds one capability to it: learning content, revision tools, search and notifications, Q-Coins, premium access with Razorpay payments, Student AI, the Admin AI Agent, a Telegram bot, community and tutors. Only the credentials a basic web app needs live in `.env` and Vercel; every optional integration is set up from Admin and stored encrypted in the database. No demo data exists anywhere, and every change to money, scores and access is decided and verified on the server.
