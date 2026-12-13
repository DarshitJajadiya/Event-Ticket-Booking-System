/**
 * App-wide toast notifications for the result of an API action.
 *
 *   const toast = useToast();
 *   toast.success('Booking cancelled');
 *   toast.error(apiError.message);
 *
 * Each toast closes itself after TOAST_DURATION_MS. The timer pauses while the
 * pointer or keyboard focus is on the toast, so there is time to read it, and
 * every toast has a close button. Successes are announced politely (role
 * "status"), errors at once (role "alert").
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

export const TOAST_DURATION_MS = 4000;
// Older toasts make way, so a burst of actions never fills the screen.
const MAX_VISIBLE = 3;

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id) => setToasts((list) => list.filter((toast) => toast.id !== id)), []);

  const show = useCallback((type, message) => {
    const id = ++nextId.current;
    setToasts((list) => [...list.slice(-(MAX_VISIBLE - 1)), { id, type, message }]);
    return id;
  }, []);

  const api = useMemo(
    () => ({
      success: (message) => show('success', message),
      error: (message) => show('error', message),
      dismiss,
    }),
    [show, dismiss],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/* Bottom-right from sm up; bottom and full width on phones, clear of the home bar. The newest toast sits nearest the edge. */}
      <section
        aria-label="Notifications"
        className="pointer-events-none fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-3 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:items-end"
      >
        {toasts.map((toast) => (
          <Toast key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </section>
    </ToastContext.Provider>
  );
}

const STYLES = {
  success: {
    role: 'status',
    live: 'polite',
    bar: 'bg-emerald-500',
    icon: 'text-emerald-600',
    path: 'M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.86-9.81a.75.75 0 0 0-1.22-.88l-3.24 4.5-1.6-1.6a.75.75 0 1 0-1.06 1.06l2.22 2.22a.75.75 0 0 0 1.14-.09l3.76-5.21Z',
  },
  error: {
    role: 'alert',
    live: 'assertive',
    bar: 'bg-accent-500',
    icon: 'text-accent-500',
    path: 'M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-5a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0v-4.5A.75.75 0 0 1 10 5Zm0 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
  },
};

function Toast({ toast, onDismiss }) {
  const [paused, setPaused] = useState(false);
  const remaining = useRef(TOAST_DURATION_MS);
  const style = STYLES[toast.type];

  useEffect(() => {
    if (paused) return undefined;
    const startedAt = Date.now();
    const timer = setTimeout(() => onDismiss(toast.id), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current -= Date.now() - startedAt;
    };
  }, [paused, toast.id, onDismiss]);

  const pause = () => setPaused(true);
  const resume = () => setPaused(false);

  return (
    <div
      role={style.role}
      aria-live={style.live}
      aria-atomic="true"
      onMouseEnter={pause}
      onMouseLeave={resume}
      onFocus={pause}
      onBlur={resume}
      className="pointer-events-auto relative w-full max-w-sm overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg motion-safe:animate-toast-in"
    >
      <div className="flex items-start gap-3 py-3 pr-2 pl-4">
        <svg viewBox="0 0 20 20" fill="currentColor" className={`mt-0.5 size-5 shrink-0 ${style.icon}`} aria-hidden="true">
          <path fillRule="evenodd" clipRule="evenodd" d={style.path} />
        </svg>
        <p className="flex-1 py-0.5 text-sm font-medium text-slate-800">{toast.message}</p>
        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={() => onDismiss(toast.id)}
          className="-my-1 inline-flex size-8 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600"
        >
          <svg viewBox="0 0 20 20" className="size-4" fill="currentColor" aria-hidden="true">
            <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
          </svg>
        </button>
      </div>
      {/* Shows the time left; freezes while the timer is paused. */}
      <span
        aria-hidden="true"
        className={`absolute bottom-0 left-0 h-1 w-full origin-left motion-safe:animate-toast-timer ${style.bar}`}
        style={{ animationDuration: `${TOAST_DURATION_MS}ms`, animationPlayState: paused ? 'paused' : 'running' }}
      />
    </div>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside <ToastProvider>');
  return context;
}
