/** @INFO: Same rules the rich text editor uses to format words while typing */
export const URL_PATTERN = /https?:\/\/[^\s]+/gi;
export const HASHTAG_PATTERN = /#\w+/g;
export const MENTION_PATTERN = /(^|[^\w@])@(\w{1,30})/g;

export function extractMentions(text: string | null | undefined): string[] {
  if (!text) {
    return [];
  }

  const handles = new Set<string>();
  for (const match of text.matchAll(MENTION_PATTERN)) {
    handles.add(match[2].toLowerCase());
  }
  return [...handles];
}

export function extractHashtags(text: string | null | undefined): string[] {
  if (!text) {
    return [];
  }
  return [...new Set(text.match(HASHTAG_PATTERN) ?? [])];
}

export type TextSegment =
  | { kind: 'text'; value: string }
  | { kind: 'url'; value: string }
  | { kind: 'hashtag'; value: string }
  | { kind: 'mention'; value: string; handle: string };

/** Splits post text into segments so links/hashtags/mentions render as elements (never as raw HTML) */
export function segmentText(text: string): TextSegment[] {
  const pattern = /(https?:\/\/[^\s]+)|(#\w+)|(@\w{1,30})/gi;
  const segments: TextSegment[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      segments.push({ kind: 'text', value: text.slice(lastIndex, index) });
    }

    const [value, url, hashtag] = match;
    if (url) {
      segments.push({ kind: 'url', value });
    } else if (hashtag) {
      segments.push({ kind: 'hashtag', value });
    } else {
      segments.push({ kind: 'mention', value, handle: value.slice(1) });
    }
    lastIndex = index + value.length;
  }

  if (lastIndex < text.length) {
    segments.push({ kind: 'text', value: text.slice(lastIndex) });
  }

  return segments;
}
