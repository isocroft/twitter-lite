import { useEffect } from 'react';
import * as Comlink from 'comlink';

import { realtimeStore, realtimeWorker } from './client';
import { PeerMesh } from './transport/PeerMesh';
import { useRealtimeValue } from './hooks/useRealtimeValue';
import { AppEvents, useAppBus } from '@/shared/lib/bus';
import { ICE_SERVERS, SIGNALING_URL, SYNC_UPSTREAM_URL } from '@/shared/config/constants';
import { newId } from '@/shared/lib/ulid';

import type { ReactNode } from 'react';
import type { UserSummary } from '@/shared/types/domain';
import type { WorkerToMainEvent } from './types';

const DEVICE_ID_KEY = 'twitter-lite:device-id';

function deviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing) return existing;
    const created = newId();
    localStorage.setItem(DEVICE_ID_KEY, created);
    return created;
  } catch {
    return newId();
  }
}

/**
 * @INFO: Source hook - turns the CRDT badge counters into bus events, so any component on the page
 * (sidebar badges, document title, ...) can react to them with react-busser target hooks.
 */
function useBadgeEvents() {
  const badges = useRealtimeValue({ type: 'badges' });
  const bus = useAppBus([AppEvents.BADGES_UPDATED], 'RealtimeProvider.badges');

  useEffect(() => {
    if (badges) {
      bus.emit(AppEvents.BADGES_UPDATED, badges);
    }
  }, [badges, bus]);
}

/**
 * Starts the realtime layer for the signed-in user: the sync worker (CRDT docs, signaling, leader election)
 * and the UI-thread WebRTC transport, wired together. Everything is torn down on logout/user change.
 */
export function RealtimeProvider({ user, children }: { user: UserSummary | null; children: ReactNode }) {
  const userKey = user ? `${user.id}|${user.handle}|${user.displayName}|${user.avatarUrl ?? ''}` : '';

  useEffect(() => {
    if (!user) return;

    const api = realtimeWorker();
    const mesh = new PeerMesh({
      iceServers: ICE_SERVERS,
      sendSignal: (to, payload) => {
        void api.sendRtcSignal(to, payload);
      },
      onOpen: (peerId) => {
        void api.onPeerChannelOpen(peerId);
      },
      onClose: (peerId) => {
        void api.onPeerChannelClosed(peerId);
      },
      onData: (peerId, bytes) => {
        void api.onPeerData(peerId, Comlink.transfer(bytes, [bytes.buffer as ArrayBuffer]));
      },
    });

    const onWorkerEvent = (event: WorkerToMainEvent) => {
      switch (event.type) {
      case 'connect-peer':
        mesh.connect(event.peerId, event.initiator);
        break;
      case 'disconnect-peer':
        mesh.disconnect(event.peerId);
        break;
      case 'rtc-signal':
        mesh.handleSignal(event.from, event.payload).catch((error) => {
          console.warn('WebRTC signaling failed', error);
        });
        break;
      case 'send':
        mesh.send(event.peerId, event.bytes);
        break;
      }
    };

    api.init(
      { user, deviceId: deviceId(), signalingUrl: SIGNALING_URL, upstreamUrl: SYNC_UPSTREAM_URL },
      Comlink.proxy(onWorkerEvent)
    ).catch((error) => {
      console.error('Realtime layer failed to start', error);
    });

    return () => {
      mesh.disconnectAll();
      realtimeStore.reset();
      void api.shutdown();
    };
  /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [userKey]);

  return (
    <>
      {user ? <BadgeEventSource /> : null}
      {children}
    </>
  );
}

function BadgeEventSource() {
  useBadgeEvents();
  return null;
}
