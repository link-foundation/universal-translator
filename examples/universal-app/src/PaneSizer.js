import { createElement as h, useRef } from 'react';

// Drag between the two rows. A single split keeps both columns aligned.
// Keyboard arrows nudge the divider, Home or a double click restores it.
export function PaneSizer({ label }) {
  const drag = useRef();
  const measure = (button) => {
    const panel = button.parentElement;
    const pane = panel.querySelector('#source-text').getBoundingClientRect();
    const row = panel.querySelector('.code-grid').getBoundingClientRect();
    return {
      panel,
      width: row.width,
      left: pane.right - row.left,
      height: pane.height,
    };
  };
  function resize(start, dx, dy) {
    const { panel, width, left, height } = start;
    if (dx && width > 0) {
      const split = (100 * (left + 20 + dx)) / width;
      panel.style.setProperty(
        '--split',
        `${Math.min(70, Math.max(30, split))}%`
      );
    }
    if (dy) {
      panel.style.setProperty(
        '--resized',
        `${Math.max(160, Math.min(1200, height + dy))}px`
      );
    }
  }
  function reset(button) {
    for (const prop of ['--split', '--resized']) {
      button.parentElement.style.removeProperty(prop);
    }
  }
  return h(
    'button',
    {
      className: 'pane-sizer',
      type: 'button',
      title: label,
      'aria-label': label,
      onDoubleClick: (event) => reset(event.currentTarget),
      onKeyDown(event) {
        const delta = {
          ArrowUp: [0, -16],
          ArrowDown: [0, 16],
          ArrowLeft: [-16, 0],
          ArrowRight: [16, 0],
        }[event.key];
        if (event.key === 'Home') {
          event.preventDefault();
          reset(event.currentTarget);
        } else if (delta) {
          event.preventDefault();
          resize(measure(event.currentTarget), ...delta);
        }
      },
      onPointerDown(event) {
        const button = event.currentTarget;
        button.setPointerCapture(event.pointerId);
        drag.current = {
          ...measure(button),
          x: event.clientX,
          y: event.clientY,
        };
      },
      onPointerMove(event) {
        const start = drag.current;
        if (start && event.currentTarget.hasPointerCapture(event.pointerId)) {
          resize(start, event.clientX - start.x, event.clientY - start.y);
        }
      },
      onLostPointerCapture() {
        drag.current = undefined;
      },
    },
    h('ui-icon', { name: 'drag-handle' })
  );
}
