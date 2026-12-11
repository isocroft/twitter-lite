# Twitter-lite (frontend)

A collaborative Twitter-like client: **React 18.3 · TypeScript · Vite 7 · React Router 5.3 · TanStack Query 5**.

- **Posts**: written over **HTTP** (TanStack Query mutations), read through **live queries** in a **Comlink web worker**
  (Zero sync engine over WebSockets when configured, otherwise a local IndexedDB source).
- **Social signals**: follows, follower counts, mentions, mention counts, reactions, notifications and direct messages
  travel **peer-to-peer** as **Yjs CRDT bytes** (`Uint8Array`) over **RTCPeerConnection / RTCDataChannel**,
  merged and persisted to **IndexedDB** in a second **Comlink web worker**, with **leader election** among peers.
- **Same-page events**: react-busser source/target hooks (toasts, modals, unread badges, route changes).
- No backend needed: with `VITE_DEV_ENV_PATCH=on` an in-browser mock answers every HTTP call.

<img width="4096" height="2943" alt="Twitter-lite frontend architecture - Current frontend" src="https://github.com/user-attachments/assets/21cac719-5cc2-4c02-8d8a-00a4413c4fec" />

<img width="4096" height="3664" alt="Twitter-lite frontend architecture - With Groquel backend" src="https://github.com/user-attachments/assets/e010c2bd-1b82-4d55-89fe-a7908c1a828d" />

## Quick start

```bash
npm install
cp .env.example .env.local      # defaults run fully offline
npm run dev                     # http://localhost:5173
```

Log in with a seeded account, e.g. `tabbi@yahoo.com` / `password123` (also `eze4reel@hotmail.com`,
`destiny.oko@gmail.com`, `akinlwy.s@gmail.com`), or register a new one. Password-reset links are printed in the
browser console in mock mode.

### Seeing peer-to-peer sync

- **Same browser**: open two tabs. Signaling uses `BroadcastChannel`; the tabs elect a leader (the right rail's
  "Live sync" card shows it) and sync over a real `RTCDataChannel`.
- **Two browsers / devices**: run the dev signaling relay and point the app at it:

  ```bash
  npm run signaling                                   # ws://localhost:8787 (dependency-free Node script)
  # .env.local
  VITE_SIGNALING_URL=ws://localhost:8787
  ```

  Log in as different users in each (e.g. Chrome + Firefox), follow / like / mention / message each other.

## Architecture

```
UI thread                                   Workers (Comlink)
─────────────────────────────────────────   ──────────────────────────────────────────────
React pages ─ useLiveQuery() ─────────────▶ live-query worker ─▶ Zero (WebSocket) | IndexedDB
            ─ TanStack mutations ─HTTP─▶ API (or in-browser mock) ─ingest()─▶ live-query worker
            ─ useRealtimeValue() ─────────▶ sync worker: Yjs docs + y-indexeddb, PN-Counter / OR-Set,
                                              signaling (BroadcastChannel | WebSocket), presence,
                                              leader election, mesh policy, leader→backend upstream
PeerMesh (RTCPeerConnection/DataChannel) ◀─ "connect-peer" / "send" bytes / signals ─▶ sync worker
react-busser EventBus: toasts, modals, badges, route changes
```

**Why the WebRTC objects live on the UI thread:** browsers don't expose `RTCPeerConnection` inside Web Workers.
`PeerMesh` is a thin transport (connect, send/receive frames, chunk large messages); everything else - CRDT
merging, persistence, signaling, election, which peers to connect - runs in the sync worker.

### CRDT layer (`src/features/realtime`)

| Data | CRDT | Where |
| --- | --- | --- |
| Follower count, mention count, unread messages, reaction counts | **PN-Counter** (each replica only grows its own `p:`/`n:` keys) | public doc |
| Followers, reactors, notifications, read marks, DM channel index | **OR-Set** (unique tag per add, observed-remove, add-wins) | public doc |
| Direct-message content | append-only `Y.Array` | one doc **per conversation**, synced only with participants' peers |

Peers exchange `[kind][docName][payload]` frames: sync step 1 (state vector) → step 2 (missing update), then
incremental updates, which every peer re-broadcasts (gossip; Yjs ignores updates it already has).

**Leader election:** peer ids are ULIDs (time-sortable). The leader is the **oldest live peer**: every peer derives the
same answer from the presence heartbeats, newcomers never take over, and the next-oldest peer takes over when the
leader stops heartbeating. The leader is the only peer that opens the backend upstream socket
(`VITE_SYNC_UPSTREAM_URL`) and the one everybody keeps a direct connection to. Connections are capped
(6 per peer) and prioritise the leader and DM partners, so the mesh can keep growing.

### Live queries (`src/features/live-queries`)

Reads are plain descriptors (`{ name: 'timeline', limit: 50 }`) answered by a `LiveQuerySource`:
`LocalLiveQuerySource` (IndexedDB + seed data, cross-tab via BroadcastChannel) or `ZeroLiveQuerySource`
(set `VITE_ZERO_CACHE_URL`). Only `mappers.ts`, `zeroSchema.ts` and `zeroSource.ts` know table/column names,
so the UI isn't coupled to the SQL schema.

> **Zero needs Postgres.** zero-cache replicates from Postgres, and ids must be readable as text (expose the
> `BINARY(16)` ULIDs as base64url). Zero's client API changes between releases; `zeroSource.ts` has a small
> compatibility layer, but check it against the version you install.

## Folder layout

```
src/
  app/                 providers, routes, AuthGate (single useAuthCheck), shell, sidebar, modal host
  features/
    auth/              JWT manager + interceptors, AuthProvider, user query, login/register/forgot/reset, logout
    posts/             composer, rich text editor, character counter, post item/list, home + thread pages
    live-queries/      worker, sources (local, Zero), useLiveQuery
    realtime/          sync worker, CRDTs, wire protocol, signaling, leader election, PeerMesh, hooks
    notifications/  messages/  communities/  profile/  explore/  timeline-insights/
  shared/              (by type) api/, config/, hooks/, lib/, styles/, types/, ui/
tools/dev-signaling-server.mjs
```

## UI library note

This app uses **Base UI** (`@base-ui/react`), as allowed.
All of them are wrapped in `src/shared/ui`, so swapping libraries (in the future) touches only that folder.

## Scope and known limits (v1)

- No file uploads. No backend: everything HTTP is mocked when `VITE_DEV_ENV_PATCH=on`.
- Direct messages are CRDT-only: both people's devices must be online at the same time to sync until the
  leader upstream exists server-side. DM content is never gossiped to non-participants.
- Notifications and counters live in the public CRDT doc, which every peer stores (fine for a demo; a backend
  should own and filter them. Therefore, an API enpoint can be called to compute filter result: blocked or muted; from inside a web worker before any peer-data sharing activity is done).
- The pure logic (election, wire format, ids, CRDT counter/set, text parsing) plus the signaling relay were
  tested. Run `npm run typecheck` and `npm run build` after installing to confirm against the real packages.
