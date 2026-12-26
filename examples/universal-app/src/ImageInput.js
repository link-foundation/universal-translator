import { createElement as h, useRef, useState } from 'react';
import { readImage } from './recognize-image.js';

// The editable preview lets the user correct punctuation before live
// translation and execution. Image pixels stay in the local OCR worker.
export function ImageInput({ onText, t }) {
  const input = useRef();
  const preview = useRef();
  const [status, setStatus] = useState('');
  const [text, setText] = useState('');
  async function select(event) {
    const file = event.target.files[0];
    if (!file) {
      return;
    }
    event.target.value = '';
    setStatus('recognizing');
    try {
      const { createWorker } = await import('tesseract.js');
      setText(await readImage(file, createWorker));
      setStatus('');
      preview.current.showModal();
    } catch {
      setStatus('image-error');
    }
  }
  const label = t('examples.import-image');
  return h(
    'span',
    null,
    h('input', {
      hidden: true,
      type: 'file',
      accept: 'image/png,image/jpeg,image/webp',
      ref: input,
      onChange: select,
    }),
    h(
      'button',
      {
        type: 'button',
        disabled: status === 'recognizing',
        onClick: () => input.current.click(),
      },
      status === 'recognizing' ? t('examples.recognizing') : label
    ),
    status === 'image-error' &&
      h('span', { role: 'alert' }, t('examples.image-error')),
    h(
      'dialog',
      { ref: preview, 'aria-label': label },
      h('textarea', {
        'aria-label': label,
        rows: 14,
        style: { width: 'min(60ch,70vw)' },
        value: text,
        onChange: (event) => setText(event.target.value),
      }),
      h(
        'div',
        null,
        h(
          'button',
          {
            type: 'button',
            disabled: !text.trim(),
            onClick: () => {
              preview.current.close();
              onText(text);
            },
          },
          label
        ),
        h(
          'button',
          {
            type: 'button',
            'aria-label': t('panel.close'),
            onClick: () => preview.current.close(),
          },
          '×'
        )
      )
    )
  );
}
