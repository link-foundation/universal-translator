import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const driver = fileURLToPath(
  new URL('./drivers/ReplayDotNetRandom.cs', import.meta.url)
);

function build(project, output, run) {
  run('dotnet', [
    'build',
    '-o',
    output,
    '--nologo',
    '-v',
    'quiet',
    '--disable-build-servers',
    project,
  ]);
}

let hookBytes;

function sourceRandomHook(framework, run) {
  if (!hookBytes) {
    const project = mkdtempSync(join(tmpdir(), 'dotnet-random-hook-'));
    try {
      writeFileSync(
        join(project, 'RandomHook.csproj'),
        `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>${framework}</TargetFramework><Nullable>enable</Nullable><DefineConstants>UT_REPLAY_SOURCE_RANDOM</DefineConstants></PropertyGroup></Project>`
      );
      copyFileSync(driver, join(project, basename(driver)));
      const output = join(project, 'out');
      build(project, output, run);
      hookBytes = readFileSync(join(output, 'RandomHook.dll'));
    } finally {
      rmSync(project, { recursive: true, force: true });
    }
  }
  return hookBytes;
}

export function runDotNetSource(
  file,
  library,
  execution,
  languageVersion,
  { framework, run, execute, executeWithRandomFixture }
) {
  const project = join(dirname(file), 'project');
  const extension = extname(file);
  mkdirSync(project, { recursive: true });
  const language = languageVersion
    ? `<LangVersion>${languageVersion}</LangVersion>`
    : '';
  writeFileSync(
    join(project, `Program${extension}proj`),
    `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>${framework}</TargetFramework><ImplicitUsings>disable</ImplicitUsings>${language}</PropertyGroup></Project>`
  );
  copyFileSync(file, join(project, `Program${extension}`));
  for (const path of library) {
    copyFileSync(path, join(project, basename(path)));
  }
  if (execution?.onCompiled) {
    const output = join(project, 'out');
    build(project, output, run);
    return execute('dotnet', [join(output, 'Program.dll')], execution);
  }
  if (!execution?.randomDraws) {
    return execute('dotnet', ['run', '--project', project, '--'], execution);
  }

  const hook = join(project, 'RandomHook.dll');
  writeFileSync(hook, sourceRandomHook(framework, run));
  const output = join(project, 'out');
  build(project, output, run);
  // Only the compiled program receives the tracing hook.
  return executeWithRandomFixture(
    'dotnet',
    [join(output, 'Program.dll')],
    execution,
    { DOTNET_STARTUP_HOOKS: hook }
  );
}
