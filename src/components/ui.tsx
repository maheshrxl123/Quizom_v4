import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  IconAlertCircle,
  IconBookmark,
  IconBookmarkFilled,
  IconCheck,
  IconInbox,
  IconRefresh,
  IconWifiOff,
  IconX,
} from '@tabler/icons-react';
import { useI18n } from '@/i18n';

// ---------------------------------------------------------------------------
// Error Boundary (PRD 22.3)
// ---------------------------------------------------------------------------
interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  override componentDidCatch(error: Error) {
    console.error('[Quizom ErrorBoundary]', error);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="qz-auth-shell">
          <div className="qz-auth-main">
            <div className="qz-auth-card qz-stack" style={{ textAlign: 'center', alignItems: 'center' }}>
              <div className="qz-empty-icon" style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}>
                <IconAlertCircle size={24} />
              </div>
              <h2 style={{ margin: 0, fontSize: 20 }}>Something went wrong</h2>
              <p className="qz-muted" style={{ margin: 0 }}>
                {this.state.message}
              </p>
              <button
                type="button"
                className="qz-btn qz-btn-primary"
                onClick={() => window.location.reload()}
              >
                <IconRefresh size={16} /> Reload page
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ---------------------------------------------------------------------------
// Toast notifications
// ---------------------------------------------------------------------------
interface ToastItem {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'error';
}

interface ToastContextValue {
  toast: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

const ToastContext = createContext<ToastContextValue>({ toast: () => {} });

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const toast = useCallback((message: string, tone: 'info' | 'success' | 'error' = 'info') => {
    const id = nextId.current++;
    setItems((prev) => [...prev.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="qz-toast-stack" aria-live="polite" role="status">
        {items.map((item) => (
          <div key={item.id} className={`qz-toast qz-toast-${item.tone}`}>
            {item.tone === 'success' && <IconCheck size={16} />}
            {item.tone === 'error' && <IconAlertCircle size={16} />}
            <span>{item.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

// ---------------------------------------------------------------------------
// Offline & PWA Update Banners
// ---------------------------------------------------------------------------
export function OfflineBanner() {
  const { t } = useI18n();
  const [offline, setOffline] = useState<boolean>(() => (typeof navigator !== 'undefined' ? !navigator.onLine : false));

  useEffect(() => {
    const onOff = () => setOffline(true);
    const onOn = () => setOffline(false);
    window.addEventListener('offline', onOff);
    window.addEventListener('online', onOn);
    return () => {
      window.removeEventListener('offline', onOff);
      window.removeEventListener('online', onOn);
    };
  }, []);

  if (!offline) return null;
  return (
    <div className="qz-banner qz-banner-warning" role="status">
      <span className="qz-row">
        <IconWifiOff size={16} />
        {t('app.offlineBanner')}
      </span>
    </div>
  );
}

export function PwaUpdateBanner() {
  const { t } = useI18n();
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    let active = true;

    const handleReg = (reg: ServiceWorkerRegistration | undefined) => {
      if (!reg || !active) return;
      if (reg.waiting) {
        setWaitingWorker(reg.waiting);
      }
      reg.addEventListener('updatefound', () => {
        const installing = reg.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller && active) {
            setWaitingWorker(reg.waiting ?? installing);
          }
        });
      });
    };

    navigator.serviceWorker.getRegistration().then(handleReg).catch(() => {});

    let refreshing = false;
    const onControllerChange = () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    return () => {
      active = false;
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    };
  }, []);

  if (!waitingWorker) return null;

  return (
    <div className="qz-banner qz-banner-info" role="status">
      <span>{t('app.updateReady')}</span>
      <button
        type="button"
        className="qz-btn qz-btn-primary qz-btn-sm"
        onClick={() => {
          waitingWorker.postMessage({ type: 'SKIP_WAITING' });
        }}
      >
        <IconRefresh size={14} /> {t('app.reload')}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Empty, Error, Loading states
// ---------------------------------------------------------------------------
export function EmptyState({
  title,
  body,
  action,
  icon,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="qz-empty">
      <div className="qz-empty-icon">{icon ?? <IconInbox size={24} />}</div>
      <h3>{title}</h3>
      <p>{body}</p>
      {action && <div style={{ marginTop: 6 }}>{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div className="qz-empty" role="alert">
      <div className="qz-empty-icon" style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}>
        <IconAlertCircle size={24} />
      </div>
      <h3>{message}</h3>
      {onRetry && (
        <button type="button" className="qz-btn qz-btn-secondary" onClick={onRetry}>
          <IconRefresh size={16} />
          {t('app.retry')}
        </button>
      )}
    </div>
  );
}

export function SkeletonList({ rows = 3 }: { rows?: number }) {
  return (
    <div className="qz-stack-sm" aria-busy="true">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="qz-card-tight">
          <div className="qz-skeleton" style={{ height: 18, width: '48%', marginBottom: 10 }} />
          <div className="qz-skeleton" style={{ height: 14, width: '82%' }} />
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Accessible Modal & Confirm Dialog
// ---------------------------------------------------------------------------
export function Modal({
  open,
  title,
  size = 'md',
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  size?: 'md' | 'lg';
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="qz-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`qz-modal ${size === 'lg' ? 'qz-modal--lg' : ''}`}>
        <div className="qz-modal-header">
          <h3>{title}</h3>
          <button
            type="button"
            className="qz-btn qz-btn-ghost qz-btn-icon"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <IconX size={18} />
          </button>
        </div>
        <div className="qz-modal-body">{children}</div>
        {footer && <div className="qz-modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  danger,
  loading,
  children,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
  children?: React.ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();

  return (
    <Modal
      open={open}
      title={title}
      onClose={onCancel}
      footer={
        <>
          <button type="button" className="qz-btn qz-btn-secondary" onClick={onCancel} disabled={loading}>
            {t('app.cancel')}
          </button>
          <button
            type="button"
            className={`qz-btn ${danger ? 'qz-btn-danger' : 'qz-btn-primary'}`}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? t('app.loading') : confirmLabel ?? t('app.confirm')}
          </button>
        </>
      }
    >
      <div className="qz-stack-sm">
        <p className="qz-muted" style={{ margin: 0 }}>
          {body}
        </p>
        {children}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Semantic Status Chip
// ---------------------------------------------------------------------------
export function StatusChip({ status }: { status: string }) {
  const map: Record<string, string> = {
    PUBLISHED: 'qz-chip-success',
    ACTIVE: 'qz-chip-success',
    FINALIZED: 'qz-chip-success',
    MASTERED: 'qz-chip-success',
    PASSED: 'qz-chip-success',
    REVIEW: 'qz-chip-warning',
    IN_PROGRESS: 'qz-chip-primary',
    PENDING: 'qz-chip-warning',
    DRAFT: 'qz-chip',
    ARCHIVED: 'qz-chip',
    SUSPENDED: 'qz-chip-danger',
    EXPIRED_AUTO_SUBMITTED: 'qz-chip-warning',
  };
  return <span className={`qz-chip ${map[status] ?? ''}`}>{status.replace(/_/g, ' ')}</span>;
}

// ---------------------------------------------------------------------------
// Question Card (shared by Practice, CBT, and Solutions Review)
// ---------------------------------------------------------------------------
export interface QuestionOptionView {
  option_index: number;
  label_en: string;
  label_hi?: string | null;
}

export interface QuestionView {
  question_id: string;
  question_type: 'single_mcq' | 'multi_mcq' | 'numeric' | 'statement_mcq';
  difficulty?: string;
  marks?: number;
  negative_marks?: number;
  stem_en: string;
  stem_hi?: string | null;
  statements_en?: string[] | null;
  statements_hi?: string[] | null;
  is_pyq?: boolean;
  pyq_year?: number | null;
  pyq_source?: string | null;
  options: QuestionOptionView[];
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

const QUESTION_TYPE_LABELS: Record<QuestionView['question_type'], string> = {
  single_mcq: 'Single Choice',
  multi_mcq: 'Multi Select',
  numeric: 'Numeric',
  statement_mcq: 'Statement MCQ',
};

export function QuestionCard({
  indexLabel,
  question,
  selectedIndexes,
  numericAnswer,
  onSelectIndex,
  onChangeNumeric,
  disabled,
  correctIndexes,
  correctNumeric,
  bookmarked,
  onToggleBookmark,
}: {
  indexLabel: string;
  question: QuestionView;
  selectedIndexes: number[];
  numericAnswer: string;
  onSelectIndex?: (optionIndex: number) => void;
  onChangeNumeric?: (val: string) => void;
  disabled?: boolean;
  correctIndexes?: number[];
  correctNumeric?: number | null;
  bookmarked?: boolean;
  onToggleBookmark?: () => void;
}) {
  const { pick } = useI18n();
  const stem = pick(question.stem_en, question.stem_hi);
  const statements =
    question.statements_en && question.statements_en.length > 0
      ? question.statements_en.map((st, idx) => pick(st, question.statements_hi?.[idx]))
      : [];

  return (
    <div className="qz-card qz-stack">
      <div className="qz-row-between">
        <div className="qz-meta-row">
          <strong style={{ color: 'var(--primary)', fontWeight: 600 }} className="tabular-nums">
            {indexLabel}
          </strong>
          <span className="qz-meta-sep" aria-hidden="true">·</span>
          <span>{QUESTION_TYPE_LABELS[question.question_type] ?? question.question_type}</span>
          {question.difficulty && (
            <>
              <span className="qz-meta-sep" aria-hidden="true">·</span>
              <span style={{ textTransform: 'capitalize' }}>{question.difficulty}</span>
            </>
          )}
          {typeof question.marks === 'number' && (
            <>
              <span className="qz-meta-sep" aria-hidden="true">·</span>
              <span className="tabular-nums" style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                +{question.marks}
                {typeof question.negative_marks === 'number' && question.negative_marks > 0
                  ? ` / -${question.negative_marks}`
                  : ''}
              </span>
            </>
          )}
          {question.is_pyq && (
            <>
              <span className="qz-meta-sep" aria-hidden="true">·</span>
              <span className="qz-chip qz-chip-primary">
                PYQ{question.pyq_year ? ` ${question.pyq_year}` : ''}
                {question.pyq_source ? ` · ${question.pyq_source}` : ''}
              </span>
            </>
          )}
        </div>
        {onToggleBookmark && (
          <button
            type="button"
            className="qz-btn qz-btn-ghost qz-btn-icon"
            onClick={onToggleBookmark}
            aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark question'}
            aria-pressed={bookmarked}
            title={bookmarked ? 'Remove bookmark' : 'Bookmark question'}
          >
            {bookmarked ? <IconBookmarkFilled size={19} color="var(--primary)" /> : <IconBookmark size={19} />}
          </button>
        )}
      </div>

      <p className="qz-question-stem">{stem}</p>

      {statements.length > 0 && (
        <div className="qz-statements-box">
          {statements.map((line, i) => (
            <div key={i}>
              <strong>{i + 1}.</strong> {line}
            </div>
          ))}
        </div>
      )}

      {question.question_type === 'numeric' ? (
        <div className="qz-field" style={{ maxWidth: 280 }}>
          <label className="qz-label">Numeric Answer</label>
          <input
            type="number"
            step="any"
            className="qz-input tabular-nums"
            value={numericAnswer}
            disabled={disabled}
            onChange={(e) => onChangeNumeric?.(e.target.value)}
            placeholder="Enter number"
          />
          {correctNumeric !== undefined && correctNumeric !== null && (
            <span className="qz-field-hint" style={{ color: 'var(--success-text)', fontWeight: 500 }}>
              Correct value: <strong className="tabular-nums">{correctNumeric}</strong>
            </span>
          )}
        </div>
      ) : (
        <div
          className="qz-stack-sm"
          role={question.question_type === 'multi_mcq' ? 'group' : 'radiogroup'}
          aria-label={indexLabel}
        >
          {question.options.map((opt) => {
            const isSel = selectedIndexes.includes(opt.option_index);
            const isCorrect = correctIndexes?.includes(opt.option_index);
            const isWrongSel = correctIndexes && isSel && !isCorrect;
            const cls = [
              'qz-option',
              isSel ? 'selected' : '',
              isCorrect ? 'correct' : '',
              isWrongSel ? 'wrong' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <button
                key={opt.option_index}
                type="button"
                className={cls}
                disabled={disabled}
                aria-pressed={isSel}
                onClick={() => onSelectIndex?.(opt.option_index)}
              >
                <span className="qz-option-badge">
                  {OPTION_LETTERS[opt.option_index] ?? opt.option_index + 1}
                </span>
                <span style={{ flex: 1, wordBreak: 'break-word' }}>{pick(opt.label_en, opt.label_hi)}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
