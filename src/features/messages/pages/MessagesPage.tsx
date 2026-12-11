import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { useRealtimeValue } from '@/features/realtime/hooks/useRealtimeValue';
import { useSocialActions } from '@/features/realtime/hooks/useSocialActions';
import { useCurrentSession } from '@/app/AuthGate';
import { PageHeader } from '@/app/layout/PageHeader';
import { Avatar } from '@/shared/ui/Avatar';
import { Button } from '@/shared/ui/Button';
import { EmptyState, Spinner } from '@/shared/ui/Spinner';
import { useModals } from '@/shared/ui/useModals';
import { useToast } from '@/shared/ui/Toasts';
import { longTimestamp, shortRelativeTime } from '@/shared/lib/time';
import { MAX_DIRECT_MESSAGE_CHARACTERS } from '@/shared/config/constants';

import type { DirectMessageChannel } from '@/shared/types/domain';
import '../styles/messages.css';

/**
 * Direct messages are CRDT-only in this version: each conversation is its own Yjs doc, stored in IndexedDB and
 * synced peer-to-peer ONLY with the participants' peers (both people need to be online at some point together,
 * until the backend/leader upstream exists).
 */
export function MessagesPage() {
  const { channelId: rawChannelId } = useParams<{ channelId?: string }>();
  const channelId = rawChannelId ? decodeURIComponent(rawChannelId) : null;
  const channels = useRealtimeValue({ type: 'dm-channels' });
  const { profile } = useCurrentSession();
  const { openModal } = useModals();

  const active = channels?.find((channel) => channel.id === channelId) ?? null;
  const other = (channel: DirectMessageChannel) => channel.participants.find((person) => person.id !== profile?.id) ?? channel.participants[0];

  return (
    <>
      <PageHeader
        title="Messages"
        actions={<Button size="small" onClick={() => openModal('new-message')}>New message</Button>}
      />
      <div className="messages-layout" data-has-conversation={Boolean(channelId) || undefined}>
        <nav className="conversation-list" aria-label="Conversations">
          {!channels ? <Spinner label="Loading conversations" /> : channels.length === 0 ? (
            <EmptyState title="No messages yet">Start a conversation from someone's profile or with "New message".</EmptyState>
          ) : (
            <ul>
              {channels.map((channel) => {
                const person = other(channel);
                return (
                  <li key={channel.id}>
                    <Link
                      to={`/messages/${encodeURIComponent(channel.id)}`}
                      className="conversation-link"
                      aria-current={channel.id === channelId ? 'page' : undefined}
                    >
                      <Avatar user={person} size={40} />
                      <span>
                        <strong>{person.displayName}</strong>
                        <span className="conversation-handle">@{person.handle}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </nav>
        <section className="conversation-panel" aria-label="Conversation">
          {active ? <Conversation channel={active} otherName={other(active).displayName} /> : channelId && channels ? (
            <EmptyState title="Conversation not found" />
          ) : (
            <EmptyState title="Select a message">Choose a conversation or start a new one.</EmptyState>
          )}
        </section>
      </div>
    </>
  );
}

function Conversation({ channel, otherName }: { channel: DirectMessageChannel; otherName: string }) {
  const messages = useRealtimeValue({ type: 'dm-messages', channelId: channel.id });
  const { profile } = useCurrentSession();
  const social = useSocialActions();
  const toast = useToast();
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLLIElement>(null);
  const count = messages?.length ?? 0;

  useEffect(() => {
    void social.markChannelRead(channel.id);
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [channel.id, count, social]);

  const send = async () => {
    const text = draft.trim();
    if (!text) return;
    const ok = await social.sendDirectMessage(channel.id, text);
    if (ok) {
      setDraft('');
    } else {
      toast('Message could not be sent', 'error');
    }
  };

  return (
    <div className="conversation">
      <h2 className="conversation-title">{otherName}</h2>
      <ol className="message-list" aria-label={`Messages with ${otherName}`} aria-live="polite">
        {!messages ? null : messages.map((message) => {
          const mine = message.authorId === profile?.id;
          return (
            <li key={message.id} className="message" data-mine={mine || undefined}>
              <span className="sr-only">{mine ? 'You' : otherName}:</span>
              <p className="message-bubble">{message.content}</p>
              <time className="message-time" dateTime={message.createdAt} title={longTimestamp(message.createdAt)}>
                {shortRelativeTime(message.createdAt)}
              </time>
            </li>
          );
        })}
        <li ref={endRef} aria-hidden="true" className="message-end" />
      </ol>
      <form
        className="message-composer"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <label htmlFor={`dm-${channel.id}`} className="sr-only">Message {otherName}</label>
        <textarea
          id={`dm-${channel.id}`}
          className="message-input"
          rows={2}
          maxLength={MAX_DIRECT_MESSAGE_CHARACTERS}
          placeholder="Start a new message"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              void send();
            }
          }}
        />
        <Button type="submit" disabled={!draft.trim()}>Send</Button>
      </form>
    </div>
  );
}
