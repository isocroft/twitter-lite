import { forwardRef, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef } from 'react';

import { EMPTY_EDITOR_HTML, attachRichTextEditor, getEditorText } from './richTextEditorUtils';
import './rich-text-editor.css';

import type { RichTextEditorHandle } from './richTextEditorUtils';

export type RichTextEditorRef = {
  focus: () => void;
  reset: () => void;
  getText: () => string;
};

type RichTextEditorProps = {
  /** Visible hint and accessible name (kept identical so voice-control users can say what they see) */
  placeholder: string;
  /** Hard stop for typing/pasting (the counter shows the real limit; this allows a little overflow) */
  maxInputLength: number;
  onTextChange: (text: string) => void;
  autoFocus?: boolean;
};

/**
 * @INFO: React wrapper around the contenteditable rich text editor.
 * React renders the frame once; the editable DOM inside is owned by `attachRichTextEditor()`.
 */
export const RichTextEditor = forwardRef<RichTextEditorRef, RichTextEditorProps>(function RichTextEditor(
  { placeholder, maxInputLength, onTextChange, autoFocus = false },
  ref
) {
  const editorKey = useId();
  const editorRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<RichTextEditorHandle | null>(null);
  const onTextChangeRef = useRef(onTextChange);
  onTextChangeRef.current = onTextChange;

  useLayoutEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.innerHTML = EMPTY_EDITOR_HTML;

    const handle = attachRichTextEditor(editor, editorKey);
    handleRef.current = handle;

    const notify = () => onTextChangeRef.current(getEditorText(editor));

    /* @INFO: stop inserts past the hard cap (deletions, navigation and shortcuts are never blocked) */
    const limitInput = (event: InputEvent) => {
      if (!event.inputType.startsWith('insert')) return;
      const inserted = event.data ?? event.dataTransfer?.getData('text/plain') ?? '';
      const selected = window.getSelection()?.toString().length ?? 0;
      if (getEditorText(editor).length - selected + Math.max(inserted.length, 1) > maxInputLength) {
        event.preventDefault();
      }
    };

    editor.addEventListener('input', notify);
    editor.addEventListener('beforeinput', limitInput);

    if (autoFocus) {
      editor.focus();
    }

    return () => {
      editor.removeEventListener('input', notify);
      editor.removeEventListener('beforeinput', limitInput);
      handle.detach();
      handleRef.current = null;
    };
  /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [editorKey, maxInputLength]);

  useEffect(() => {
    /* @INFO: pasted rich content would bring foreign markup - paste plain text only */
    const editor = editorRef.current;
    if (!editor) return;
    const onPaste = (event: ClipboardEvent) => {
      event.preventDefault();
      const text = event.clipboardData?.getData('text/plain') ?? '';
      document.execCommand('insertText', false, text);
    };
    editor.addEventListener('paste', onPaste);
    return () => editor.removeEventListener('paste', onPaste);
  }, []);

  useImperativeHandle(ref, () => ({
    focus: () => editorRef.current?.focus(),
    reset: () => {
      handleRef.current?.reset();
      onTextChangeRef.current('');
    },
    getText: () => (editorRef.current ? getEditorText(editorRef.current) : ''),
  }), []);

  return (
    <div className="modalEditor box_Size richTextInput-root" data-testid="post_RichTextInputContainer" role="group" aria-label="Post composer">
      <div className="Editor-root">
        <div className="public-EditorPlaceholder-root">
          <div className="public-EditorPlaceholder-inner" aria-hidden="true">{placeholder}</div>
        </div>
        <div className="Editor-editorContainer">
          <div
            ref={editorRef}
            data-text-count="0"
            aria-label={placeholder}
            aria-multiline="true"
            className="notranslate public-Editor-content"
            contentEditable
            suppressContentEditableWarning
            data-testid="post_Textarea"
            role="textbox"
            spellCheck
          />
        </div>
      </div>
    </div>
  );
});
