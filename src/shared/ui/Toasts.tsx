import { useCallback, useEffect } from 'react';

import { AppEvents, useAppBus, useAppEventList } from '../lib/bus';

import type { Toast, ToastTone } from '../lib/bus';

const TOAST_DURATION_MS = 4_000;

/** Source hook: any component can raise a toast by firing an event on the bus */
export function useToast() {
  const bus = useAppBus([AppEvents.TOAST_SHOW], 'useToast');
  return useCallback((message: string, tone: ToastTone = 'info') => {
    const toast: Toast = { id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, tone, message };
    bus.emit(AppEvents.TOAST_SHOW, toast);
  }, [bus]);
}

/** Target component: keeps the toast list from bus events and announces new toasts politely */
export function ToastRegion() {
  const bus = useAppBus([AppEvents.TOAST_DISMISS], 'ToastRegion');
  const toasts = useAppEventList<Toast>(
    [AppEvents.TOAST_SHOW, AppEvents.TOAST_DISMISS],
    (previous, payload, eventName) => {
      if (eventName === AppEvents.TOAST_SHOW) {
        return [...previous, payload as Toast].slice(-4);
      }
      return previous.filter((toast) => toast.id !== payload);
    },
    'ToastRegion'
  );

  useEffect(() => {
    const timers = toasts.map((toast) => window.setTimeout(() => bus.emit(AppEvents.TOAST_DISMISS, toast.id), TOAST_DURATION_MS));
    return () => timers.forEach(clearTimeout);
  }, [toasts, bus]);

  return (
    <div className="toast-region" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className="toast" data-tone={toast.tone}>
          <span>{toast.message}</span>
          <button type="button" className="icon-button" aria-label="Dismiss notification" onClick={() => bus.emit(AppEvents.TOAST_DISMISS, toast.id)}>
            <span aria-hidden="true">&times;</span>
          </button>
        </div>
      ))}
    </div>
  );
}
