import { useCallback, useMemo } from 'react';

import { AppEvents, useAppBus, useAppComposite } from '../lib/bus';

import type { ModalName, ModalRequest } from '../lib/bus';

/** Source hook: open/close app modals from anywhere (fires bus events; `<ModalHost />` renders them) */
export function useModals() {
  const bus = useAppBus([AppEvents.MODAL_OPEN, AppEvents.MODAL_CLOSE], 'useModals');

  const openModal = useCallback((name: ModalName, props?: Record<string, unknown>) => {
    bus.emit(AppEvents.MODAL_OPEN, { name, props } satisfies ModalRequest);
  }, [bus]);

  const closeModal = useCallback(() => {
    bus.emit(AppEvents.MODAL_CLOSE);
  }, [bus]);

  return useMemo(() => ({ openModal, closeModal }), [openModal, closeModal]);
}

type ActiveModalState = { active: ModalRequest | null };

/** Target hook: the modal currently requested (route changes close it too) */
export function useActiveModal(): ModalRequest | null {
  const state = useAppComposite<ActiveModalState>(
    [AppEvents.MODAL_OPEN, AppEvents.MODAL_CLOSE, AppEvents.ROUTE_CHANGED],
    (_previous, payload, eventName) => (
      eventName === AppEvents.MODAL_OPEN ? { active: payload as ModalRequest } : { active: null }
    ),
    { active: null },
    'ModalHost'
  );
  return state.active;
}
