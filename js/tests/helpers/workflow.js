import { expect } from 'test-anywhere';
import { readFileSync, readdirSync } from 'node:fs';

const WORKFLOW_DIRECTORY = '.github/workflows';
export function readWorkflow(filePath) {
  return readFileSync(filePath, 'utf8').replaceAll('\r\n', '\n');
}

export function listWorkflowPaths() {
  return readdirSync(WORKFLOW_DIRECTORY)
    .filter((fileName) => /\.ya?ml$/.test(fileName))
    .map((fileName) => `${WORKFLOW_DIRECTORY}/${fileName}`);
}

export function getJobBlock(workflow, jobName) {
  const lines = workflow.split('\n');
  const jobHeader = `  ${jobName}:`;
  const start = lines.findIndex((line) => line === jobHeader);

  if (start === -1) {
    return '';
  }

  const end = lines.findIndex(
    (line, index) => index > start && /^[ ]{2}[a-zA-Z0-9_-]+:\s*$/.test(line)
  );

  return lines.slice(start, end === -1 ? lines.length : end).join('\n');
}

export function getMultilineIfExpression(jobBlock) {
  const lines = jobBlock.split('\n');
  const start = lines.findIndex((line) => line === '    if: |');

  if (start === -1) {
    return '';
  }

  const expressionLines = [];

  for (const line of lines.slice(start + 1)) {
    if (/^[ ]{4}\S/.test(line)) {
      break;
    }

    expressionLines.push(line.slice(6));
  }

  return expressionLines.join('\n').trim();
}

export function evaluateWorkflowIf(expression, context) {
  const javaScriptExpression = expression
    .replaceAll(
      "contains(needs.*.result, 'failure')",
      "Object.values(context.needs).some((job) => job.result === 'failure')"
    )
    .replaceAll(
      "contains(needs.*.result, 'cancelled')",
      "Object.values(context.needs).some((job) => job.result === 'cancelled')"
    )
    .replaceAll('!cancelled()', '!context.cancelled')
    .replaceAll('matrix.partition', 'context.matrix.partition')
    .replaceAll('github.event_name', 'context.github.event_name')
    .replaceAll('github.event.action', 'context.github.event.action')
    .replace(/github\.ref\b/g, 'context.github.ref')
    .replaceAll('github.ref_name', 'context.github.ref_name')
    .replaceAll('github.ref_type', 'context.github.ref_type')
    .replaceAll('github.event.repository', 'context.github.event.repository')
    .replaceAll(
      'github.event.pull_request',
      'context.github.event.pull_request'
    )
    .replaceAll(
      'github.event.inputs.release_mode',
      'context.github.event.inputs.release_mode'
    )
    .replace(
      /needs\.([a-zA-Z0-9_-]+)\.outputs\.([a-zA-Z0-9_-]+)/g,
      'context.needs["$1"].outputs["$2"]'
    )
    .replace(/(?<![.\w])inputs\.release_mode/g, 'context.inputs.release_mode')
    .replace(/needs\.([a-zA-Z0-9_-]+)\.result/g, 'context.needs["$1"].result');

  return Function(
    'context',
    `"use strict"; return (${javaScriptExpression});`
  )(context);
}

const SUPPORTED_CONCURRENCY_KEYS = new Set([
  'group',
  'cancel-in-progress',
  'queue',
]);

export function getUnsupportedConcurrencyKeys(workflow) {
  const lines = workflow.split('\n');
  const unsupportedKeys = [];

  for (let index = 0; index < lines.length; index += 1) {
    const concurrency = lines[index].match(/^(\s*)concurrency:\s*$/);

    if (!concurrency) {
      continue;
    }

    const keyIndentation = concurrency[1].length + 2;

    for (const line of lines.slice(index + 1)) {
      if (line.trim() === '' || line.trimStart().startsWith('#')) {
        continue;
      }

      const indentation = line.match(/^\s*/)[0].length;

      if (indentation <= concurrency[1].length) {
        break;
      }

      if (indentation !== keyIndentation) {
        continue;
      }

      const key = line.trimStart().match(/^([a-zA-Z0-9_-]+):/)?.[1];

      if (
        key &&
        (!SUPPORTED_CONCURRENCY_KEYS.has(key) ||
          (key === 'queue' && !/^queue: (single|max)$/.test(line.trim())))
      ) {
        unsupportedKeys.push(key);
      }
    }
  }

  return unsupportedKeys;
}

export function expectOrdered(text, markers) {
  let lastIndex = -1;

  for (const marker of markers) {
    const index = text.indexOf(marker, lastIndex + 1);
    expect(index).toBeGreaterThan(lastIndex);
    lastIndex = index;
  }
}
