import React, { createContext, useCallback, useContext, useState } from 'react';
import { IconAlertTriangle, IconCheck, IconInbox, IconRefresh } from '@tabler/icons-react';
import { useI18n } from '@/i18n';

interface ToastItem {
  id: number;
  message: string;
  tone: 'default' | 'success' | 'error';
}

const ToastContext = createContext<{ pushToast: (message: string, tone?: ToastItem['tone']) => void } | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const pushToast = useCallback((message: string, tone: ToastItem['tone'] = 'default') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setItems((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, 3800);
  }, []);

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div className="qz-toast-container" aria-live="polite">
        {items.map((item) => (
          <div
            key={item.id}
            className={`qz-toast ${item.tone === 'error' ? 'qz-toast-error' : ''} ${item.tone === 'success' ? 'qz-toast-success' : ''}`}
          >
            {item.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}

export function StatusChip({
  label,
  tone = 'default',
}: {
  label: string;
  tone?: 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'info';
}) {
  const cls = tone === 'default' ? 'qz-chip' : `qz-chip qz-chip-${tone}`;
  return <span className={cls}>{label}</span>;
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="qz-card qz-stack" style={{ alignItems: 'center', textAlign: 'center', padding: '32px 20px' }}>
      <IconInbox size={32} color="var(--muted)" aria-hidden="true" />
      <h3>{title}</h3>
      {description && <p className="qz-muted" style={{ maxWidth: 440 }}>{description}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div className="qz-card qz-stack" role="alert" style={{ borderColor: '#FECACA', background: 'var(--danger-light)' }}>
      <div className="qz-row">
        <IconAlertTriangle size={20} color="var(--danger)" aria-hidden="true" />
        <strong>{message}</strong>
      </div>
      {onRetry && (
        <div>
          <button type="button" className="qz-btn qz-btn-secondary qz-btn-sm" onClick={onRetry}>
            <IconRefresh size={16} aria-hidden="true" />
            {t('app.retry')}
          </button>
        </div>
      )}
    </div>
  );
}

export function SkeletonList({ count = 3 }: { count?: number }) {
  return (
    <div className="qz-stack">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="qz-card qz-stack">
          <div className="qz-skeleton" style={{ width: '55%' }} />
          <div className="qz-skeleton" style={{ width: '85%' }} />
        </div>
      ))}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  if (!open) return null;
  return (
    <div className="qz-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="confirm-dialog-title">
      <div className="qz-modal qz-stack">
        <h3 id="confirm-dialog-title">{title}</h3>
        <p className="qz-muted">{body}</p>
        <div className="qz-row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="qz-btn qz-btn-secondary" onClick={onCancel} disabled={busy}>
            {t('app.cancel')}
          </button>
          <button
            type="button"
            className={`qz-btn ${danger ? 'qz-btn-danger' : 'qz-btn-primary'}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {confirmLabel ?? t('app.confirm')}
          </button>
        </div>
      </div>
    </div>
  );
}

export interface RenderQuestionData {
  question_id: string;
  question_type: string;
  difficulty?: string;
  stem_en: string;
  stem_hi?: string | null;
  statements_en?: string[] | null;
  statements_hi?: string[] | null;
  marks?: number;
  negative_marks?: number;
  options: Array<{ option_index: number; label_en: string; label_hi?: string | null }>;
}

export function QuestionCard({
  question,
  indexLabel,
  selectedIndexes,
  numericValue,
  correctIndexes,
  showFeedback,
  disabled,
  onToggleOption,
  onNumericChange,
  headerExtra,
}: {
  question: RenderQuestionData;
  indexLabel?: string;
  selectedIndexes: number[];
  numericValue: string;
  correctIndexes?: number[];
  showFeedback?: boolean;
  disabled?: boolean;
  onToggleOption: (optIndex: number) => void;
  onNumericChange: (val: string) => void;
  headerExtra?: React.ReactNode;
}) {
  const { pick } = useI18n();
  const isMulti = question.question_type === 'multi_mcq';
  const isNumeric = question.question_type === 'numeric';
  const statements = pick(
    question.statements_en?.join('\n'),
    question.statements_hi?.join('\n'),
  )
    .split('\n')
    .filter((s) => s.trim().length > 0);

  return (
    <div className="qz-card qz-stack">
      <div className="qz-row" style={{ justifyContent: 'space-between' }}>
        <div className="qz-row">
          {indexLabel && <StatusChip label={indexLabel} tone="primary" />}
          {question.difficulty && <StatusChip label={question.difficulty.toUpperCase()} />}
          {question.marks !== undefined && (
            <span className="qz-muted tabular-nums">
              +{question.marks} / -{question.negative_marks ?? 0}
            </span>
          )}
        </div>
        {headerExtra}
      </div>

      <div style={{ fontSize: 'var(--text-base)', fontWeight: 500, whiteSpace: 'pre-wrap' }}>
        {pick(question.stem_en, question.stem_hi)}
      </div>

      {statements.length > 0 && (
        <div className="qz-card" style={{ background: 'var(--neutral-50)', padding: 12 }}>
          <div className="qz-stack" style={{ gap: 6 }}>
            {statements.map((st, idx) => (
              <div key={idx} style={{ fontSize: 'var(--text-sm)' }}>
                {idx + 1}. {st}
              </div>
            ))}
          </div>
        </div>
      )}

      {isNumeric ? (
        <div className="qz-field">
          <label className="qz-label" htmlFor={`num-${question.question_id}`}>
            Numeric Answer
          </label>
          <input
            id={`num-${question.question_id}`}
            type="number"
            step="any"
            className="qz-input tabular-nums"
            value={numericValue}
            disabled={disabled}
            onChange={(e) => onNumericChange(e.target.value)}
            placeholder="Enter numeric value"
          />
        </div>
      ) : (
        <div className="qz-stack" style={{ gap: 10 }}>
          {isMulti && <span className="qz-muted">Select all correct options</span>}
          {question.options.map((opt) => {
            const isSel = selectedIndexes.includes(opt.option_index);
            const isCorr = Boolean(showFeedback && correctIndexes?.includes(opt.option_index));
            const isWrongSel = Boolean(showFeedback && isSel && !isCorr);
            const cls = [
              'qz-option',
              isSel && !showFeedback ? 'selected' : '',
              isCorr ? 'correct' : '',
              isWrongSel ? 'wrong' : '',
            ]
              .filter(Boolean)
              .join(' ');
            const letter = String.fromCharCode(65 + opt.option_index);
            return (
              <button
                key={opt.option_index}
                type="button"
                className={cls}
                disabled={disabled}
                onClick={() => onToggleOption(opt.option_index)}
              >
                <span style={{ fontWeight: 600, minWidth: 24 }}>{letter}.</span>
                <span style={{ flex: 1 }}>{pick(opt.label_en, opt.label_hi)}</span>
                {isCorr && <IconCheck size={18} color="var(--success)" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
