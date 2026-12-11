/**
 * @INFO: Event-driven updates across components on the same page (react-busser source/target hooks).
 *
 * Source hooks FIRE events on the bus; target hooks SUBSCRIBE to them and derive state
 * (`useList`, `useCount`, `useComposite`). Event names live here so sources and targets stay in sync.
 * The thin typed wrappers keep the rest of the app independent of react-busser's exact typings.
 */
import * as busser from 'react-busser';

import type { ComponentType, ReactNode } from 'react';

export const AppEvents = {
  /* toasts */
  TOAST_SHOW: 'toast:show',
  TOAST_DISMISS: 'toast:dismiss',
  /* modals */
  MODAL_OPEN: 'modal:open',
  MODAL_CLOSE: 'modal:close',
  /* posts */
  POST_CREATED: 'post:created',
  /* realtime badge counts (fired by the realtime layer whenever the CRDT values change) */
  BADGES_UPDATED: 'badges:updated',
  /* routing */
  ROUTE_CHANGED: 'route:changed',
} as const;

export type AppEventName = typeof AppEvents[keyof typeof AppEvents];

export type ModalName = 'compose-post' | 'create-community' | 'confirm-logout' | 'new-message';

export type ModalRequest = { name: ModalName; props?: Record<string, unknown> };

export type ToastTone = 'info' | 'success' | 'error';

export type Toast = { id: string; tone: ToastTone; message: string };

export type BadgeCounts = { unreadNotifications: number; unreadMentions: number; unreadMessages: number };

export type EventBus = {
  emit: (eventName: AppEventName, payload?: unknown) => void;
  on: (eventName: AppEventName, listener: (payload: unknown) => void) => void;
  off: (listener: (payload: unknown) => void) => void;
};

type BusserApi = {
  EventBusProvider: ComponentType<{ children?: ReactNode }>;
  useBus: (config: { subscribes?: string[]; fires?: string[] }, name?: string) => [EventBus, ...unknown[]];
  useOn: (eventNames: string | string[], listener: (...args: unknown[]) => void, name?: string) => unknown;
  useList: <T>(
    eventNames: string | string[],
    reducer: (previous: T[], payload: unknown, eventName: string) => T[],
    initial: T[],
    name?: string
  ) => [T[], ...unknown[]];
  useComposite: <T extends Record<string, unknown>>(
    eventNames: string | string[],
    reducer: (previous: T, payload: unknown, eventName: string) => T,
    initial: T,
    name?: string
  ) => [T, ...unknown[]];
  useRoutingChanged: (eventName: string, history: unknown, name?: string) => unknown;
};

const api = busser as unknown as BusserApi;

export const EventBusProvider = api.EventBusProvider;

/** Source hook: a bus that may fire the given events */
export function useAppBus(fires: AppEventName[], name: string): EventBus {
  const [bus] = api.useBus({ fires, subscribes: [] }, name);
  return bus;
}

/** Target hook: run `listener` whenever one of `eventNames` fires */
export function useAppEvent(eventNames: AppEventName | AppEventName[], listener: (payload: unknown) => void, name: string) {
  api.useOn(eventNames, listener as (...args: unknown[]) => void, name);
}

export function useAppEventList<T>(
  eventNames: AppEventName[],
  reducer: (previous: T[], payload: unknown, eventName: string) => T[],
  name: string
): T[] {
  const [list] = api.useList<T>(eventNames, reducer, [], name);
  return list;
}

export function useAppComposite<T extends Record<string, unknown>>(
  eventNames: AppEventName[],
  reducer: (previous: T, payload: unknown, eventName: string) => T,
  initial: T,
  name: string
): T {
  const [composite] = api.useComposite<T>(eventNames, reducer, initial, name);
  return composite;
}

export function useRouteChangeEvents(history: unknown, name: string) {
  api.useRoutingChanged(AppEvents.ROUTE_CHANGED, history, name);
}
