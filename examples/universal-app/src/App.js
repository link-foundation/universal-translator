import {
  createElement as h,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createGrammarTranslator as createTranslator } from '../../../js/src/translator.js';
import { PaneSizer } from './PaneSizer.js';
import { OutputPanel } from './OutputPanel.js';
import { SimplifyPanel } from './SimplifyPanel.js';
import { useTranslation } from './use-translation.js';
import { languageSyntax } from '../../../js/src/formal/languages.js';
import {
  isNaturalLanguage,
  naturalLanguage,
} from '../../../js/src/natural/catalog.js';
import {
  formatRules,
  readRules,
} from '../../../js/src/translation/rules-notation.js';
import { catalogText } from './catalog-text.js';
import { createInterfaceText, interfaceLocale } from './i18n.js';
import {
  defaultChoices,
  languageEntries,
  localizedEntries,
  removedChoiceChanges,
} from './languages.js';
import { afterPaint } from './execution.js';
import { exampleKinds, runnableExample } from './examples.js';
import { ImageInput } from './ImageInput.js';
import { LanguagePicker } from './LanguagePicker.js';
import { RulesEditor, ruleCount, toRules, toRows } from './RulesEditor.js';
import { targetPage, targetSample } from './targets.js';
import { Docs } from './Docs.js';
import { AppHeader } from './AppHeader.js';
import { version } from '../../../package.json';
import { StandardsView } from './StandardsView.js';
import { defaultStorage } from './saved-standards.js';
import { applySettings, saveSettings, settingsSchema } from './settings.js';
import { CodeEditor } from './CodeEditor.js';
import {
  Options,
  SideOptions,
  modes,
  languageOptions,
  styleOptions,
  savedStyle,
  saveStyle,
  swappedLanguages,
} from './Options.js';
import { useEditorSync } from './editor-sync.js';
import { debug } from './debug.js';
import { metaWords, sourceLexicon } from './highlight.js';
import { issueReportUrl } from './report-issue.js';

const repositoryUrl =
  import.meta.env.VITE_REPOSITORY_URL ??
  'https://github.com/link-foundation/universal-translator';

// The Rosetta Code tasks random examples are cut from, by task name.
const programs = Object.fromEntries(
  Object.entries(
    import.meta.glob('../../programs/*.js', {
      query: '?raw',
      import: 'default',
      eager: true,
    })
  ).map(([path, source]) => [path.split('/').at(-1).slice(0, -3), source])
);

export const translator = createTranslator();
const storage = defaultStorage();
const browserLanguages = () => globalThis.navigator?.languages ?? [];

// Comment markers and quotes of a language (or of the language a version
// of one's own is based on).
function syntaxOf(language) {
  try {
    return isNaturalLanguage(language)
      ? naturalLanguage(language)
      : languageSyntax(language);
  } catch {
    try {
      return languageSyntax(language.split('@')[0]);
    } catch {
      return {};
    }
  }
}

// The words of the last text of each language that could be read: while a
// text is typed it is often incomplete, and its names keep their colours.
const lastWords = new Map();

// How a text is coloured: the names and functions its meta program keeps
// and the comment markers and quotes of its language (highlight.js).
export function lexiconOf(program, language) {
  if (!language) {
    return undefined;
  }
  if (program) {
    lastWords.set(language, metaWords(program));
  }
  const lexicon = sourceLexicon(
    syntaxOf(language),
    lastWords.get(language) ?? {}
  );
  debug('highlight', language, {
    names: [...lexicon.names],
    functions: [...lexicon.functions],
  });
  return lexicon;
}

// Rules edited in the browser are kept in it, as indented Links Notation
// (rules saved as JSON by earlier versions are still read).
const rulesKey = 'rules';
const storedRules = () => {
  try {
    return toRows(readRules(globalThis.localStorage?.getItem(rulesKey) ?? ''));
  } catch {
    return toRows({});
  }
};

// A random number generator with a seed (mulberry32), so "?seed=7" shows the
// same examples every time; Math.random otherwise.
function seededRandom(search = globalThis.location?.search ?? '') {
  const seed = Number(new URLSearchParams(search).get('seed'));
  if (!Number.isFinite(seed) || seed === 0) {
    return Math.random;
  }
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function TextPane({ id, label, value, onChange, lexicon, editor, onMount }) {
  return h(
    'div',
    { className: 'field pane' },
    h('label', { htmlFor: id, id: `${id}-label` }, label),
    h(CodeEditor, {
      id,
      engine: editor.engine,
      wrap: editor.wrap,
      label,
      value,
      onChange,
      onMount,
      lexicon,
    })
  );
}

// The parts a partial translation could not translate, with their reasons.
function Untranslated({ errors, coverage, t }) {
  return h(
    'div',
    { id: 'untranslated', className: 'untranslated' },
    h(
      'p',
      null,
      t('untranslated.summary', { percent: Math.round(coverage * 100) })
    ),
    h(
      'ul',
      null,
      errors.map(({ line, endLine, message }) =>
        h(
          'li',
          { key: `${line}-${endLine}` },
          h(
            'strong',
            null,
            endLine > line
              ? t('untranslated.lines', { line, endLine })
              : t('untranslated.line', { line })
          ),
          ' ',
          message
        )
      )
    )
  );
}

function Examples({ onExample, onText, state, t }) {
  const random = useRef();
  const active = useRef();
  const [selection, setSelection] = useState();
  const busy = selection?.pending && selection.signal === state.exampleSignal;
  const note = selection?.task
    ? t('examples.note', {
        kind: t(`examples.${selection.kind}`),
        task: selection.task,
      })
    : selection === null
      ? t('examples.none')
      : '';
  // Never let a late example overwrite an edit, another click, or a tab change.
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (active.current?.signal !== state.exampleSignal) {
      active.current?.abort();
    }
  }, [state]);
  const show = async (kind) => {
    active.current?.abort();
    const controller = new globalThis.AbortController();
    active.current = controller;
    random.current ??= seededRandom();
    const { signal } = controller;
    const example = await onExample(kind, random.current, signal, (task) =>
      setSelection({ kind, task, pending: true, signal })
    );
    if (!controller.signal.aborted) {
      setSelection(example ? { kind, task: example.task } : null);
    }
  };
  return h(
    'div',
    {
      className: 'sample-list',
      role: 'group',
      'aria-label': t('examples.label'),
    },
    h('span', { className: 'muted' }, `${t('examples.label')}:`),
    exampleKinds.map((kind) =>
      h(
        'button',
        {
          key: kind,
          type: 'button',
          'data-kind': kind,
          onClick: () => show(kind),
        },
        t(`examples.${kind}`)
      )
    ),
    h(ImageInput, { onText, t }),
    // Always there, on one line: a long task name does not push the
    // pickers down.
    h(
      'span',
      {
        id: 'example-note',
        'aria-live': 'polite',
        'aria-busy': Boolean(busy),
        className: 'muted example-note',
        title: note,
      },
      note
    )
  );
}

function About({ entries, t }) {
  const count = (group) =>
    entries.filter((entry) => entry.group === group).length;
  return h(
    'aside',
    { className: 'about-panel panel', 'aria-labelledby': 'about-title' },
    h('h2', { id: 'about-title' }, t('about.title')),
    h(
      'p',
      null,
      t('about.text', {
        programming: count('programming'),
        natural: count('natural'),
      })
    ),
    h('p', null, t('about.fragments')),
    h(
      'a',
      {
        className: 'download-link',
        href: repositoryUrl,
        target: '_blank',
        rel: 'noreferrer',
      },
      t('about.source')
    )
  );
}

// The rules of the visual editor, kept in the browser, and the languages a
// rule can be limited to.
function useRules(entries) {
  const [ruleRows, setRuleRows] = useState(storedRules);
  const rules = useMemo(() => toRules(ruleRows), [ruleRows]);
  useEffect(() => {
    try {
      globalThis.localStorage?.setItem(rulesKey, formatRules(rules));
    } catch {
      // The rules last for this visit only.
    }
  }, [rules]);
  // Rules that cannot make a translator, with the reason.
  const rulesError = useMemo(() => {
    try {
      translator.withRules(rules);
      return '';
    } catch (error) {
      return error.message;
    }
  }, [rules]);
  const count = ruleCount(ruleRows);
  const ruleLanguages = useMemo(
    () =>
      entries.map(({ id, label, option, group }) => ({
        value: id,
        label: option ?? label,
        ...(group === 'natural' ? { natural: true } : {}),
      })),
    [entries]
  );
  return { ruleRows, setRuleRows, rules, rulesError, count, ruleLanguages };
}

// The rules on the Rules tab apply here: how many, and their problem.
function RulesNote({ count, error, onOpen, t }) {
  return h(
    'p',
    { id: 'rules-note', className: error ? 'rules-note error' : 'rules-note' },
    h(
      'span',
      { role: error ? 'alert' : undefined },
      error ? t('rules.noteError', { error }) : t('rules.note', { count })
    ),
    ' ',
    h(
      'button',
      { type: 'button', className: 'link', onClick: onOpen },
      t('rules.open')
    )
  );
}

// The languages on either side, and the swap button between them; under
// each its comment and identifier languages (`below`).
function Pickers({
  entries,
  from,
  to,
  detected,
  onFrom,
  onSwap,
  locked,
  onTo,
  below,
  t,
}) {
  const detectedLabel =
    entries.find(
      (entry) =>
        entry.id === detected ||
        entry.versions.some((version) => version.id === detected)
    )?.label ?? detected;
  return h(
    'div',
    { className: 'input-grid' },
    h(LanguagePicker, {
      id: 'source',
      label: t('picker.from'),
      value: from,
      entries,
      onChange: onFrom,
      auto:
        from === 'auto' && detected
          ? t('picker.autoDetected', { language: detectedLabel })
          : t('picker.auto'),
      t,
    }),
    locked
      ? h('span', { className: 'side-gap' })
      : h(
          'button',
          {
            type: 'button',
            className: 'swap',
            onClick: onSwap,
            'aria-label': t('picker.swap'),
            title: t('picker.swap'),
          },
          '⇄'
        ),
    h(LanguagePicker, {
      id: 'target',
      locked,
      label: t('picker.to'),
      value: to,
      entries,
      onChange: onTo,
      t,
    }),
    below[0],
    h('span', { className: 'side-gap', 'aria-hidden': true }),
    below[1]
  );
}

// The source and its translation side by side, kept in step when both are
// Monaco editors (editor-sync.js): selection, cursor, scrolling, folding
// and the colours of the lines that match, with a strip between them.
function Editors({ source, result, edit, lexicons, editor, t }) {
  const [sourcePane, setSourcePane] = useState();
  const [targetPane, setTargetPane] = useState();
  const strip = useRef();
  const linked = editor.engine !== 'plain';
  useEditorSync(
    [sourcePane, targetPane],
    strip,
    result.lineMap,
    result.regionMap,
    source,
    result.output
  );
  return h(
    'div',
    { className: linked ? 'code-grid linked' : 'code-grid' },
    h(TextPane, {
      id: 'source-text',
      label: t('text.source'),
      value: source,
      onChange: (text) => edit(text, false),
      onMount: setSourcePane,
      lexicon: lexicons[0],
      editor,
      t,
    }),
    linked
      ? h('svg', {
          ref: strip,
          className: 'map-strip',
          'aria-hidden': true,
          'data-line-map': result.lineMap ? result.lineMap.length : 0,
          'data-region-map': result.regionMap ? result.regionMap.length : 0,
        })
      : null,
    h(TextPane, {
      id: 'target-text',
      label: t('text.translation'),
      value: result.output,
      onChange: (text) => edit(text, true),
      onMount: setTargetPane,
      lexicon: lexicons[1],
      editor,
      t,
    })
  );
}

function useExample({ target, entries, state, update, rules }) {
  const [draw, setDraw] = useState();
  const preview =
    draw?.signal && draw.signal === state.exampleSignal ? draw : undefined;
  const onExample = async (kind, random, signal, announce) => {
    if (rules.rulesError) {
      return undefined;
    }
    const current = rules.count
      ? translator.withRules(rules.rules)
      : translator;
    // Keep the last accepted text through retries and rapid successive draws.
    const { from, to, input, exampleTask, fragment, reverse } = state;
    const before = preview?.before ?? {
      from,
      to,
      input,
      exampleTask,
      fragment,
      reverse,
    };
    const display = (candidate) => {
      setDraw({
        ...candidate,
        before,
        backend: state.backend,
        timeoutMs: state.timeoutMs,
        signal,
      });
      update({
        from: candidate.from,
        to: candidate.to,
        input: candidate.source,
        exampleTask: candidate.task,
        exampleSignal: signal,
        fragment: candidate.fragment,
        reverse: false,
      });
      announce(candidate.task);
    };
    let showing = false;
    const example = await runnableExample(
      current,
      {
        options: {
          mode: state.mode,
          ...languageOptions(state),
          ...styleOptions(state),
        },
        backend: state.backend,
        timeoutMs: state.timeoutMs,
        show(candidate) {
          showing = true;
          display(candidate);
          return afterPaint();
        },
        onRunning() {
          if (!signal.aborted) {
            setDraw((current) => ({ ...current, running: true }));
          }
        },
        programs,
        target: target?.id,
        languages: defaultChoices(entries, browserLanguages()),
        kind,
        random,
      },
      signal
    );
    if (!signal.aborted) {
      if (example && !showing) {
        display(example);
      }
      if (example?.results) {
        setDraw((current) => ({
          ...current,
          ...example,
          before: undefined,
          running: false,
        }));
      } else if (!example) {
        if (showing) {
          update(before, signal);
        }
        setDraw(undefined);
      }
    }
    return example;
  };
  return { onExample, preview };
}

function Translate({
  target,
  entries,
  state,
  update,
  rules,
  result,
  editor,
  onWrap,
  t,
}) {
  const { from, to } = state;
  const { onExample, preview } = useExample({
    target,
    entries,
    state,
    update,
    rules,
  });
  if (result.pending && preview) {
    result = {
      ...result,
      views: preview.views,
      output: preview.views[1].source,
      error: undefined,
      errors: [],
    };
  }
  const { source, output, views } = result;
  const natural = entries.filter((entry) => entry.group === 'natural');
  // The language the text is read in: the one chosen, or the detected one.
  const reading = from === 'auto' ? result.detected : from;
  const sourceLexicon = useMemo(
    () => lexiconOf(views?.[0].program, reading),
    [views, reading]
  );
  const targetLexicon = useMemo(
    () => lexiconOf(views?.[1].program, to),
    [views, to]
  );
  const edit = (input, reverse) =>
    update({ input, reverse, autoLanguage: reading ?? state.autoLanguage });
  // Confirming detection (or correcting a failed reading) keeps the input.
  // Choosing another language translates only that side of a readable pair.
  const changeFrom = (next) => {
    if (
      next === 'auto' ||
      next === reading ||
      !output ||
      result.error ||
      result.coverage === 0
    ) {
      update({ from: next, input: source, reverse: false });
    } else {
      update({ from: next, input: output, reverse: true });
    }
  };
  const swap = () =>
    update({
      from: to,
      to: reading ?? state.autoLanguage,
      ...swappedLanguages(state),
      input: output,
      reverse: false,
    });
  const side = (name) =>
    h(SideOptions, { side: name, state, update, natural, t });

  return h(
    'div',
    { className: 'translator-panel', 'aria-busy': result.pending },
    h(Examples, { state, onExample, onText: (input) => edit(input, false), t }),
    h(Pickers, {
      locked: Boolean(target),
      entries,
      from,
      to,
      detected: result.detected,
      onFrom: changeFrom,
      onSwap: swap,
      onTo: (next) => update({ to: next, input: source, reverse: false }),
      below: [side('source'), side('target')],
      t,
    }),
    rules.count || rules.rulesError
      ? h(RulesNote, {
          count: rules.count,
          error: rules.rulesError,
          onOpen: rules.open,
          t,
        })
      : null,
    h(Editors, {
      source,
      result,
      edit,
      lexicons: [sourceLexicon, targetLexicon],
      editor,
      t,
    }),
    h(PaneSizer, { label: t('docs.resize') }),
    result.error &&
      h(
        'p',
        { id: 'target-text-error', className: 'error', role: 'alert' },
        result.error
      ),
    result.errors?.length
      ? h(Untranslated, { errors: result.errors, coverage: result.coverage, t })
      : null,
    h(OutputPanel, { result, editor, state, update, preview, t }),
    h(Options, { state, update, wrap: editor.wrap, onWrap, t })
  );
}

// The source language is detected by default.
const initialState = {
  from: 'auto',
  to: 'python',
  reverse: false,
  autoLanguage: 'javascript',
  input: 'console.log("Hello World!");\n',
  mode: modes[0],
  fragment: true,
  backend: 'meta',
  timeoutMs: 10000,
  commentFrom: '',
  commentLanguage: '',
  identifierFrom: '',
  identifierLanguage: '',
  allOrNothing: false,
  braces: '',
  indent: '',
  functionNaming: '',
  variableNaming: '',
};

function useTargetState(target) {
  const [state, setState] = useState(() => ({
    ...initialState,
    ...savedStyle(storage),
    ...(target
      ? { to: target.id, input: targetSample, fragment: !target.machine }
      : {}),
  }));
  const { braces, indent, functionNaming, variableNaming } = state;
  useEffect(
    () =>
      saveStyle(storage, { braces, indent, functionNaming, variableNaming }),
    [braces, indent, functionNaming, variableNaming]
  );
  const update = useCallback(
    (changes, expectedSignal) =>
      setState((current) => {
        if (expectedSignal && expectedSignal !== current.exampleSignal) {
          return current;
        }
        return {
          ...current,
          exampleSignal: undefined,
          ...('input' in changes ? { exampleTask: undefined } : {}),
          ...changes,
          ...(target ? { to: target.id } : {}),
        };
      }),
    [target]
  );

  const restoreChoices = (removed) => {
    const changes = removedChoiceChanges(state, removed);
    if (changes) {
      update(changes);
    }
  };
  return { state, update, restoreChoices };
}

export function App({ initialSettings }) {
  const [settings, setSettings] = useState(initialSettings);
  const [tab, setTab] = useState('translate');
  const [revision, setRevision] = useState(0);
  const locale = interfaceLocale(settings.locale, browserLanguages());
  const text = useMemo(
    () => createInterfaceText(catalogText, locale),
    [locale]
  );
  const { t } = text;
  const schema = useMemo(() => settingsSchema(t), [t]);
  // Saved standards are new versions: the pickers list them after saving.
  const languages = useMemo(() => languageEntries(translator), [revision]);
  const entries = useMemo(
    () => localizedEntries(languages, locale),
    [languages, locale]
  );
  const target = useMemo(
    () => targetPage(entries, globalThis.location.pathname),
    [entries]
  );
  const { state, update, restoreChoices } = useTargetState(target);
  const rules = useRules(entries);
  const result = useTranslation(state, rules.rules, revision);
  const reportUrl = useMemo(() => {
    const { input, reverse, autoLanguage, ...options } = state;
    return issueReportUrl(
      repositoryUrl,
      {
        ...options,
        from: reverse && options.from === 'auto' ? autoLanguage : options.from,
        editedSide: reverse ? 'right' : 'left',
        source: reverse ? result.source : input,
        rules: rules.rules,
      },
      result
    );
  }, [state, rules.rules, result]);
  rules.open = () => setTab('rules');
  const editor = {
    engine: settings.editor ?? 'monaco',
    wrap: settings.wrap ?? true,
  };
  useEffect(() => {
    document.documentElement.lang = text.locale;
    document.documentElement.dir = text.direction;
    document.title = target
      ? `${t('docs.target', { language: target.label })} · ${t('app.title')}`
      : t('app.title');
  }, [text, t, target]);

  const changeSettings = (values) => {
    debug('settings', values);
    setSettings(values);
    saveSettings(schema, values, storage);
    applySettings(schema, values).catch((error) => console.warn(error));
  };
  const panels = {
    translate: () =>
      h(
        'section',
        {
          className: 'workspace',
        },
        h(Translate, {
          target,
          entries,
          state,
          update,
          rules,
          result,
          editor,
          onWrap: (wrap) => changeSettings({ ...settings, wrap }),
          t,
        }),
        h(About, { entries, t })
      ),
    simplify: () => h(SimplifyPanel, { t }),
    rules: () =>
      h(
        'section',
        {
          className: 'panel',
        },
        h(RulesEditor, {
          rows: rules.ruleRows,
          onChange: rules.setRuleRows,
          languages: rules.ruleLanguages,
          error: rules.rulesError,
          engine: editor.engine,
          wrap: editor.wrap,
          t,
        })
      ),
    standards: () =>
      h(
        'section',
        null,
        h(StandardsView, {
          entries,
          storage,
          t,
          onSaved: (removed) => {
            restoreChoices(removed);
            setRevision((value) => value + 1);
          },
          onUse: (id) => {
            update({
              from: id,
              input: result.output || result.source,
              reverse: Boolean(result.output),
            });
            setTab('translate');
          },
        })
      ),
    docs: () => h(Docs, { repositoryUrl, entries, target, t }),
  };

  return h(
    'main',
    {
      className: 'app-shell',
      'data-target': target?.id,
      style: target ? { '--brand': target.color } : undefined,
    },
    h(AppHeader, {
      release: { version, url: `${repositoryUrl}/releases/tag/v${version}` },
      target,
      tab,
      setTab,
      schema,
      settings,
      text,
      changeSettings,
    }),
    Object.entries(panels).map(([id, render]) =>
      h(
        'div',
        {
          key: id,
          id: `panel-${id}`,
          role: 'tabpanel',
          'aria-labelledby': `tab-${id}`,
          hidden: id !== tab,
        },
        id === tab ? render() : null
      )
    ),
    h(AppFooter, { t, reportUrl })
  );
}

function AppFooter({ t, reportUrl }) {
  return h(
    'footer',
    { className: 'app-footer' },
    h(
      'a',
      {
        id: 'release-version',
        href: `${repositoryUrl}/releases/tag/v${version}`,
        target: '_blank',
        rel: 'noreferrer',
      },
      `v${version}`
    ),
    h(
      'a',
      {
        id: 'report-issue',
        href: reportUrl,
        target: '_blank',
        rel: 'noreferrer',
      },
      t('footer.reportIssue')
    ),
    h(
      'a',
      { href: repositoryUrl, target: '_blank', rel: 'noreferrer' },
      t('footer.sourceCode')
    )
  );
}
