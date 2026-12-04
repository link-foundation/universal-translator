export const bunRuntime =
  process.env.UT_JS_RUNTIME === 'bun' || Boolean(process.versions.bun);
export const javascriptRuntime =
  bunRuntime && !process.versions.bun ? 'bun' : process.execPath;

export function javascriptStdinArgs(...programArgs) {
  return bunRuntime
    ? ['run', '-', ...programArgs]
    : ['--input-type=module', '-', ...programArgs];
}
