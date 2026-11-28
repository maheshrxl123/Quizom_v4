export const APP_CONFIG = {
  appName: 'Quizom',
  phase: 'P1',
  version: '1.0.0',
  defaultLocale: 'en' as const,
  supportedLocales: ['en', 'hi'] as const,
  publicAppUrl: 'https://quizom.vercel.app',
  defaultDailyGoalQuestions: 20,
} as const;
