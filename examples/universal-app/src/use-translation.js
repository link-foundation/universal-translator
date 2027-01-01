/* global Worker */
import { useEffect, useMemo, useRef, useState } from 'react';
import { styleOptions } from './Options.js';
import { direction } from '../../../js/src/live/direction.js';
import { defaultStorage, standardsKey } from './saved-standards.js';
import { debug } from './debug.js';

// A single editor owns the input for each revision. Never feed an emitted
// value back as an edit. Ignore responses superseded while a worker ran.
export function useTranslation(state, rules, revision) {
  const {
    input,
    reverse,
    from,
    to,
    autoLanguage,
    mode,
    cppMacros,
    fragment,
    allOrNothing,
    commentFrom,
    commentLanguage,
    identifierFrom,
    identifierLanguage,
    braces,
    indent,
    functionNaming,
    variableNaming,
    timeoutMs,
  } = state;
  const request = useMemo(() => {
    const languages = {
      commentFrom,
      commentLanguage,
      identifierFrom,
      identifierLanguage,
    };
    return {
      input,
      reverse,
      ...direction({ from, to, reverse, autoLanguage, ...languages }),
      rules,
      mode,
      cppMacros: !reverse && to === 'cpp' ? cppMacros : undefined,
      fragment,
      allOrNothing,
      ...styleOptions({ braces, indent, functionNaming, variableNaming }),
    };
  }, [
    input,
    reverse,
    from,
    to,
    autoLanguage,
    mode,
    cppMacros,
    fragment,
    allOrNothing,
    commentFrom,
    commentLanguage,
    identifierFrom,
    identifierLanguage,
    braces,
    indent,
    functionNaming,
    variableNaming,
    rules,
  ]);
  const worker = useRef();
  const sequence = useRef(0);
  const [last, setLast] = useState({ source: input, output: '' });
  useEffect(
    () => () => {
      worker.current?.terminate();
      worker.current = undefined;
    },
    [revision]
  );
  useEffect(() => {
    const id = ++sequence.current;
    const start = globalThis.performance.now();
    let timer;
    function finish(result) {
      clearTimeout(timer);
      debug(
        'translate',
        id,
        request.from,
        request.to,
        globalThis.performance.now() - start,
        result
      );
      setLast((previous) => ({
        ...result,
        request,
        revision,
        source: reverse ? (result.text ?? previous.source) : input,
        output: reverse ? input : (result.text ?? previous.output),
        detected: reverse && from === 'auto' ? autoLanguage : result.detected,
      }));
    }
    function failed(message) {
      worker.current?.terminate();
      worker.current = undefined;
      finish({ error: message });
    }
    const debounce = setTimeout(() => {
      try {
        if (!worker.current) {
          worker.current = new Worker(
            new URL('./translate-worker.js', import.meta.url),
            { type: 'module' }
          );
          worker.current.postMessage({
            standards: defaultStorage().getItem(standardsKey),
          });
        }
        worker.current.onmessage = ({ data }) => {
          if (data.id === id) {
            finish(data.result);
          }
        };
        worker.current.onerror = (event) =>
          failed(event.message || 'Translation worker failed');
        timer = setTimeout(
          () => failed(`Translation timed out after ${timeoutMs} ms`),
          timeoutMs
        );
        worker.current.postMessage({ id, request });
      } catch (error) {
        failed(error.message);
      }
    }, 60);
    return () => {
      clearTimeout(debounce);
      clearTimeout(timer);
      if (worker.current) {
        worker.current.onmessage = null;
        worker.current.onerror = null;
      }
    };
  }, [request, revision, timeoutMs]);
  const pending = request !== last.request || revision !== last.revision;
  return {
    ...last,
    lineMap: pending ? undefined : last.lineMap,
    regionMap: pending ? undefined : last.regionMap,
    pending,
    source: reverse ? last.source : input,
    output: reverse ? input : last.output,
  };
}
