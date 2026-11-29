import type React from 'react';

export interface HookPayloads {
  beforeAttemptSubmit: { attemptId: string; testId: string | null };
  afterAttemptFinalize: { attemptId: string; score: number; maxScore: number };
  afterRewardGrant: { userId: string; amount: number };
  extendHome: { userId: string };
  extendResult: { attemptId: string };
  extendAdminDashboard: { role: string };
}

type HookName = keyof HookPayloads;
type HookHandler<K extends HookName> = (payload: HookPayloads[K]) => void | React.ReactNode;

const registry: { [K in HookName]: HookHandler<K>[] } = {
  beforeAttemptSubmit: [],
  afterAttemptFinalize: [],
  afterRewardGrant: [],
  extendHome: [],
  extendResult: [],
  extendAdminDashboard: [],
};

export function registerHook<K extends HookName>(name: K, handler: HookHandler<K>): () => void {
  registry[name].push(handler);
  return () => {
    const idx = registry[name].indexOf(handler);
    if (idx >= 0) registry[name].splice(idx, 1);
  };
}

export function runHook<K extends HookName>(name: K, payload: HookPayloads[K]): React.ReactNode[] {
  return registry[name].map((fn) => fn(payload)).filter(Boolean) as React.ReactNode[];
}
