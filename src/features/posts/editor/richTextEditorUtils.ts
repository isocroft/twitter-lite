/**
 * @INFO:
 *
 * Rich text editor behaviour for a post composer (`contenteditable`):
 *  - turns typed URLs into links and `#hashtags` into <strong data-trend-tag> elements,
 *  - keeps `data-text-count` (formatted words are not counted) and `data-editor-dirty` up to date,
 *  - keeps the `<span data-cursor-mark>` + trailing `<br data-text="true">` structure intact.
 *
 * Ported from the standalone script to a module: `attachRichTextEditor(element)` instead of a global
 * `#mini-editor` lookup, so several editors (inline composer + modal) can live on one page.
 */

const URL_STORAGE_KEY = 'url-enhancements';
const HASHTAG_STORAGE_KEY = 'hashtag-enhancements';
const FORMATTED_SELECTOR = 'a, [data-trend-tag]';
const CURSOR_MARK_SELECTOR = '[data-cursor-mark]';

const URL_REGEX = /(https?:\/\/[^\s]+)(?=\s+)/i;
const HASHTAG_REGEX = /(#\w+)(?=\s+)/i;

/* @HINT: Same skeleton as the markup, used to rebuild the editor after everything was deleted */
export const EMPTY_EDITOR_HTML = '<div data-contents="true"><div class="" data-block="true"><div class="public-StyleDefault-block public-StyleDefault-ltr"><span data-cursor-mark=""><br data-text="true"></span></div></div></div>';

type StoredMatch = { word: string; startIndex: number; endIndex: number };

/**
 * Every non-empty text node inside `node` (document order).
 */
function getNonEmptyTextNodes (node: Node): Text[] {
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];

  while (walker.nextNode()) {
    if (walker.currentNode.nodeValue !== "") {
      textNodes.push(walker.currentNode as Text);
    }
  }

  return textNodes;
}

function toHref (word: string): string | null {
  const candidate = /^https?:\/\//i.test(word) ? word : `https://${word}`;

  try {
    const { protocol } = new URL(candidate);
    return protocol === 'http:' || protocol === 'https:' ? candidate : null;
  } catch {
    return null;
  }
}

function createTrailingBr () {
  const br = document.createElement('br');
  br.setAttribute('data-text', 'true');
  return br;
}

function getCursorMark (editor: HTMLElement) {
  return editor.querySelector<HTMLElement>(CURSOR_MARK_SELECTOR);
}

/** Plain text of the editor as the user sees it (this is what gets posted and length-checked) */
export function getEditorText (editor: HTMLElement): string {
  return (editor.innerText || editor.textContent || '').replace(/ /g, ' ').replace(/\n+$/, '');
}

/**
 * @INFO:
 *
 * Stored matches (`url-enhancements` / `hashtag-enhancements`) so they
 * can be easily extracted on the server-side for creating a trends table
 * and also to be verified as safe URLs.
 * (Keys are suffixed with the editor's id so two editors on a page don't mix their matches.)
 */

function readMatches (key: string): StoredMatch[] {
  try {
    const parsed = JSON.parse(window.sessionStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeMatches (key: string, matches: StoredMatch[]) {
  try {
    if (matches.length === 0) {
      window.sessionStorage.removeItem(key);
    } else {
      window.sessionStorage.setItem(key, JSON.stringify(matches));
    }
  } catch {
    /* @HINT: storage can be unavailable (private mode, quota, blocked) - formatting still works without it */
  }
}

/**
 * Text range of the LAST not-yet-formatted occurrence of `word` inside `element`, or `null`.
 * Offsets come from the text node itself, so entities (`&nbsp;`, `&amp;`) can never skew them.
 */
function findWordRange (element: HTMLElement, word: string): Range | null {
  const target = word.trim();
  const textNodes = getNonEmptyTextNodes(element);

  for (let index = textNodes.length - 1; index >= 0; index -= 1) {
    const textNode = textNodes[index];
    const formattedAncestor = textNode.parentElement
      ? textNode.parentElement.closest(FORMATTED_SELECTOR)
      : null;

    // @HINT: never format a word that already lives inside a link / hashtag
    if (formattedAncestor && element.contains(formattedAncestor)) {
      continue;
    }

    const startOffset = (textNode.nodeValue ?? '').lastIndexOf(target);

    if (startOffset === -1) {
      continue;
    }

    const range = document.createRange();
    range.setStart(textNode, startOffset);
    range.setEnd(textNode, startOffset + target.length);
    return range;
  }

  return null;
}

/**
 * Selects `word` and swaps it with the element made by `createWrapper()`.
 *
 * @NOTE: Plain DOM manipulation is the main strategy. `document.execCommand` (deprecated) is only tried for
 * `contenteditable="plaintext-only"` editors; when it doesn't apply, the DOM swap runs instead.
 * `execCommand` can fire `input` synchronously, so callers guard against re-entrancy (see `isFormatting`).
 */
function swapWordAsElement (element: HTMLElement, word: string, createWrapper: () => HTMLElement): boolean {
  const range = findWordRange(element, word);

  // @HINT: Exit if the word isn't found
  if (range === null) {
    return false;
  }

  const selection = window.getSelection();
  const activeElement = document.activeElement || element;

  /* @HINT: A cloned range is still a live range - the browser keeps its boundaries valid
     while the word is cut out and replaced below, so the caret stays right after the word. */
  const caret = selection !== null && selection.rangeCount > 0
    ? selection.getRangeAt(0).cloneRange()
    : null;

  const wrapper = createWrapper();
  const isPlainTextEditor = element.getAttribute('contenteditable') === "plaintext-only";
  const canExec = isPlainTextEditor && typeof document.queryCommandSupported === 'function';
  let result = false;

  if (canExec && selection !== null) {
    selection.removeAllRanges();
    selection.addRange(range);

    if (wrapper.nodeName === 'A' && document.queryCommandSupported('createLink')) {
      const href = wrapper.getAttribute('href') ?? '';
      result = document.execCommand('createLink', false, href);
      if (result) {
        /* @INFO: give the link created by the browser the same attributes as the DOM-swap links */
        element.querySelectorAll<HTMLAnchorElement>(`a[href="${CSS.escape(href)}"]`).forEach((link) => {
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
        });
      }
    } else if (wrapper.nodeName === 'STRONG' && document.queryCommandSupported('insertHTML')) {
      const safeWord = word.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
      result = document.execCommand('insertHTML', false, `<strong data-trend-tag>${safeWord}</strong>`);
    }
  }

  /* @HINT: Run the DOM swap only when `execCommand(...)` failed or didn't run at all */
  if (!result) {
    // @HINT: Extract the word and put it inside the new element, at the word's own position
    wrapper.appendChild(range.extractContents());
    range.insertNode(wrapper);
    result = true;
  }

  // @HINT: Refocus the caret/cursor on the cached active element
  if (activeElement instanceof HTMLElement) {
    activeElement.focus();
  }

  // @HINT: Put the caret back where the user was typing (the word itself is no longer selected)
  if (caret && selection) {
    selection.removeAllRanges();
    selection.addRange(caret);
  }

  return result;
}

function formatUrl (element: HTMLElement, word: string): boolean {
  const href = toHref(word.trim());
  if (href === null) {
    return false;
  }

  return swapWordAsElement(element, word, () => {
    const link = document.createElement('a');
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  });
}

function formatHashTag (element: HTMLElement, word: string): boolean {
  return swapWordAsElement(element, word, () => {
    const hashTag = document.createElement('strong');
    hashTag.setAttribute('data-trend-tag', '');
    return hashTag;
  });
}

/**
 * Keeps `<span data-cursor-mark>` and its trailing `<br data-text="true">` in place.
 * The whole skeleton is only rebuilt when the editor is completely empty (never when text would be lost).
 */
function ensureEditorStructure (editor: HTMLElement) {
  let cursorMark = getCursorMark(editor);

  if (cursorMark === null) {
    if ((editor.textContent ?? '').length > 0) {
      return null;
    }

    editor.innerHTML = EMPTY_EDITOR_HTML;
    cursorMark = getCursorMark(editor);

    const selection = window.getSelection();
    if (selection && cursorMark) {
      const range = document.createRange();
      range.setStart(cursorMark, 0);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
    }

    return cursorMark;
  }

  if (cursorMark.querySelector('br[data-text="true"]') === null) {
    cursorMark.appendChild(createTrailingBr());
  }

  return cursorMark;
}

/**
 * Characters that count: formatted words (links, hashtags) are left out.
 */
function countTextFor (editor: HTMLElement) {
  let count = (editor.textContent ?? '').length;

  editor.querySelectorAll(FORMATTED_SELECTOR).forEach((node) => {
    count -= (node.textContent ?? '').length;
  });

  return Math.max(count, 0);
}

/**
 * Finds every not-yet-processed match of `regex`, records it and formats it in the editor.
 */
function processMatches (
  editor: HTMLElement,
  textValue: string,
  regex: RegExp,
  storageKey: string,
  format: (element: HTMLElement, word: string) => boolean
) {
  const matches = readMatches(storageKey);
  let searchFrom = matches.length > 0 ? matches[matches.length - 1].endIndex : 0;
  let changed = false;

  // @HINT: Stored progress can outlive the text it was recorded for (reload, cleared/shortened editor)
  if (!Number.isInteger(searchFrom) || searchFrom < 0 || searchFrom > textValue.length) {
    matches.length = 0;
    searchFrom = 0;
    changed = true;
  }

  let match = textValue.substring(searchFrom).match(regex);

  while (match !== null) {
    const [matchText] = match;
    const startIndex = searchFrom + (match.index ?? 0);
    const endIndex = startIndex + matchText.length;

    if (!matches.some((item) => item.startIndex === startIndex && item.word === matchText)) {
      matches.push({ word: matchText, startIndex, endIndex });
    }

    format(editor, matchText);

    changed = true;
    searchFrom = endIndex;
    match = textValue.substring(searchFrom).match(regex);
  }

  if (changed) {
    writeMatches(storageKey, matches);
  }
}

export type RichTextEditorHandle = {
  /** Empties the editor and its stored matches (after a successful post) */
  reset: () => void;
  detach: () => void;
  storedMatches: () => { urls: StoredMatch[]; hashtags: StoredMatch[] };
};

export function attachRichTextEditor (editor: HTMLElement, editorKey: string): RichTextEditorHandle {
  const urlKey = `${URL_STORAGE_KEY}:${editorKey}`;
  const hashtagKey = `${HASHTAG_STORAGE_KEY}:${editorKey}`;
  /* @INFO: guards against `execCommand` firing `input` synchronously while we are formatting */
  let isFormatting = false;

  /**
   * Keyboard press events
   */
  const handleEditorKeydown = (e: KeyboardEvent) => {
    const textLength = (editor.textContent ?? '').length;
    const cursorMark = getCursorMark(editor);

    if (e.key === 'Backspace' || e.key === 'Delete') {
      const hasBr = cursorMark !== null && cursorMark.querySelector('br[data-text="true"]') !== null;

      // @HINT: Prevent deletion if only the `<br>` is left
      if (textLength === 0 && hasBr) {
        e.preventDefault();
      }

      return;
    }

    // @HINT: Only real typing needs the structure - not Shift, arrows, shortcuts or IME composition
    const isTypingKey = e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing;

    if (!isTypingKey || cursorMark === null) {
      return;
    }

    // @HINT: Restore the trailing `<br>` if the browser dropped it; the key itself is typed normally
    if (cursorMark.querySelector('br[data-text="true"]') === null) {
      cursorMark.appendChild(createTrailingBr());
    }
  };

  /**
   * Keyboard input events
   */
  const handleEditorInput = (e: Event) => {
    // @HINT: Don't touch the DOM while an IME composition is in progress (`compositionend` re-runs this)
    if ((e as InputEvent).isComposing || isFormatting) {
      return;
    }

    const editorRoot = editor.closest('.Editor-root');
    const textValue = editor.textContent ?? '';

    isFormatting = true;
    try {
      ensureEditorStructure(editor);

      if (textValue.length === 0) {
        // @HINT: A cleared editor starts a new post, so earlier matches no longer apply
        writeMatches(urlKey, []);
        writeMatches(hashtagKey, []);
      } else {
        processMatches(editor, textValue, URL_REGEX, urlKey, formatUrl);
        processMatches(editor, textValue, HASHTAG_REGEX, hashtagKey, formatHashTag);
      }
    } finally {
      isFormatting = false;
    }

    // @HINT: The placeholder follows the raw text, not the adjusted count (a URL-only post is still not empty)
    if (editorRoot) {
      if (textValue.length > 0) {
        editorRoot.setAttribute("data-editor-dirty", "true");
      } else {
        editorRoot.removeAttribute("data-editor-dirty");
      }
    }

    editor.setAttribute("data-text-count", String(countTextFor(editor)));
  };

  // @HINT: A fresh, empty editor must not inherit matches stored for an earlier one
  if ((editor.textContent ?? '').length === 0) {
    writeMatches(urlKey, []);
    writeMatches(hashtagKey, []);
  }

  editor.addEventListener('keydown', handleEditorKeydown);
  editor.addEventListener('input', handleEditorInput, false);
  editor.addEventListener('compositionend', handleEditorInput);

  return {
    reset() {
      editor.innerHTML = EMPTY_EDITOR_HTML;
      editor.setAttribute('data-text-count', '0');
      editor.closest('.Editor-root')?.removeAttribute('data-editor-dirty');
      writeMatches(urlKey, []);
      writeMatches(hashtagKey, []);
    },
    detach() {
      editor.removeEventListener('keydown', handleEditorKeydown);
      editor.removeEventListener('input', handleEditorInput, false);
      editor.removeEventListener('compositionend', handleEditorInput);
    },
    storedMatches() {
      return { urls: readMatches(urlKey), hashtags: readMatches(hashtagKey) };
    },
  };
}
