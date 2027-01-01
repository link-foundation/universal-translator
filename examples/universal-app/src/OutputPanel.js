import { createElement as h, useEffect, useState } from 'react';
import { CodeEditor } from './CodeEditor.js';
import { demoInputForTask } from '../../../js/src/live/demo-input.js';
import {
  afterPaint,
  runExecution,
  sameOutput,
  translationOnly,
} from './execution.js';
import { languageSyntax } from '../../../js/src/formal/languages.js';
import { linoLexicon, sourceLexicon } from './highlight.js';
import { debug } from './debug.js';

const codeLexicons = {
  meta: linoLexicon,
  javascript: sourceLexicon(languageSyntax('javascript')),
  wasm: sourceLexicon(languageSyntax('wat')),
};

// Run both independently. Keep the last complete pair while the next runs,
// so switching views or typing never clears the previous output.
function useExecution(views, mode, timeoutMs, pending, demoInput, preview) {
  const [last, setLast] = useState({});
  const [running, setRunning] = useState(false);
  useEffect(() => {
    if (!views || pending || (preview && !preview.results)) {
      return undefined;
    }
    // A successful draw already ran these exact texts in isolated workers.
    // Reuse it only while the translation and run settings still match.
    if (
      preview &&
      preview.backend === mode &&
      preview.timeoutMs === timeoutMs &&
      views.every(
        ({ source, language }, index) =>
          source === preview.views[index].source &&
          language === preview.views[index].language
      )
    ) {
      setLast({
        views,
        mode,
        timeoutMs,
        demoInput,
        results: preview.results,
        took: preview.took,
      });
      return undefined;
    }
    const results = [];
    const cancels = [];
    const start = globalThis.performance.now();
    function next(index) {
      if (index === views.length) {
        const took = Math.round(globalThis.performance.now() - start);
        debug('execute', mode, took, results);
        setRunning(false);
        setLast({ views, mode, timeoutMs, demoInput, results, took });
        return;
      }
      const { program, source, language } = views[index];
      if (!source.trim()) {
        results.push({ output: '', code: '' });
        next(index + 1);
        return;
      }
      cancels.push(
        runExecution(
          {
            program,
            source,
            language,
            mode,
            timeoutMs,
            demoInput,
            onRunning: () => setRunning(true),
          },
          (result) => {
            results.push(result);
            next(index + 1);
          }
        )
      );
    }
    let active = true;
    afterPaint().then(() => {
      if (active) {
        next(0);
      }
    });
    return () => {
      active = false;
      setRunning(false);
      cancels.forEach((cancel) => cancel());
    };
  }, [views, mode, timeoutMs, pending, demoInput, preview]);
  return {
    ...last,
    running: preview?.running || running,
    busy:
      pending ||
      (views &&
        (last.views !== views ||
          mode !== last.mode ||
          demoInput !== last.demoInput ||
          timeoutMs !== last.timeoutMs)),
  };
}

function rendered(result, key, t, label) {
  return h(
    'div',
    { key, className: 'run-result' },
    label && h('strong', null, label, result.backend && ` · ${result.backend}`),
    result.output && h('pre', null, result.output),
    Object.entries(result.files ?? {}).map(([name, contents]) =>
      h('div', { key: name }, h('strong', null, name), h('pre', null, contents))
    ),
    result.code &&
      !result.error &&
      !result.output &&
      !result.image &&
      !result.files &&
      h('span', { className: 'muted' }, t('text.noOutput')),
    result.image &&
      h('img', { src: result.image, alt: label || result.backend }),
    result.error &&
      h('div', { role: 'status', className: 'run-warning' }, result.error)
  );
}

function backendName(backend, took) {
  return (
    backend &&
    `${backend === 'wasm' ? 'WebAssembly' : 'JavaScript'} · ${took} ms`
  );
}

function inspectedCode(backend, form, side, views, results) {
  if (backend !== 'meta') {
    return results[side]?.code;
  }
  const view = views?.[side];
  return form === 'generalized' ? view?.meta : view?.specializedMeta;
}

export function OutputPanel({ result, editor, state, update, preview, t }) {
  const { views, pending } = result;
  const { backend, timeoutMs } = state;
  const {
    results = [],
    busy,
    running,
    took,
  } = useExecution(
    translationOnly ? undefined : views,
    backend,
    timeoutMs,
    pending,
    demoInputForTask(state.exampleTask),
    state.exampleTask ? preview : undefined
  );
  const [left, right] = results;
  const [side, setSide] = useState(0);
  const [form, setForm] = useState('generalized');
  const choices = ['meta', 'wasm', 'javascript'];
  const labels = [t('text.source'), t('text.translation')];
  const shown = inspectedCode(backend, form, side, views, results);
  const same = left && sameOutput(left, right);
  const hasCode = left?.backend ?? right?.backend;
  return h(
    'div',
    { className: 'code-grid meta' },
    h(
      'div',
      { className: 'field pane' },
      h(
        'div',
        { className: 'run-tools' },
        h(
          'select',
          {
            id: 'backend',
            'aria-label': t('text.meta'),
            value: backend,
            onChange: (event) => update({ backend: event.target.value }),
          },
          choices.map((name, index) =>
            h(
              'option',
              { key: name, value: name },
              [t('text.meta'), 'WebAssembly', 'JavaScript'][index]
            )
          )
        ),
        h(
          'select',
          {
            id: 'inspect-side',
            'aria-label': t('text.source'),
            value: side,
            onChange: (event) => setSide(Number(event.target.value)),
          },
          labels.map((label, index) =>
            h('option', { key: index, value: index }, label)
          )
        ),
        backend === 'meta' &&
          h(
            'select',
            {
              id: 'meta-form',
              'aria-label': t('text.metaForm'),
              value: form,
              onChange: (event) => setForm(event.target.value),
            },
            h('option', { value: 'generalized' }, t('text.generalized')),
            h('option', { value: 'specialized' }, t('text.specialized'))
          )
      ),
      h(CodeEditor, {
        id: 'source-meta',
        label: t('text.meta'),
        readOnly: true,
        engine: editor.engine,
        wrap: editor.wrap,
        value: shown ?? '',
        lexicon: codeLexicons[backend],
      })
    ),
    h(
      'div',
      { className: 'field pane' },
      h(
        'div',
        { className: 'run-tools' },
        h('strong', null, t('text.output')),
        h(
          'span',
          { id: 'run-status', className: 'muted' },
          running ? t('text.running') : busy ? '' : backendName(hasCode, took)
        ),
        h(
          'label',
          null,
          t('text.timeout'),
          ' ',
          h('input', {
            id: 'timeout',
            type: 'number',
            min: 0.1,
            max: 300,
            step: 0.1,
            defaultValue: timeoutMs / 1000,
            onChange: (event) => {
              if (event.target.validity.valid && event.target.value) {
                update({
                  timeoutMs: Math.round(Number(event.target.value) * 1000),
                });
              }
            },
            onBlur: (event) => {
              event.target.value = timeoutMs / 1000;
            },
          })
        )
      ),
      h(
        'div',
        {
          id: 'execution-output',
          'aria-live': 'polite',
          'aria-busy': Boolean(busy),
        },
        same
          ? rendered(left, 0, t)
          : results.map((item, index) =>
              rendered(item, index, t, labels[index])
            )
      )
    )
  );
}
