// Compile each batch once. Select a module outside argv so the program
// observes exactly the arguments specified by its pinned contract.
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { run } from '../../examples/programs/native-process.mjs';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
import { checkBatches, native } from './typed-batches.mjs';

const env = {
  ...process.env,
  DOTNET_PROCESSOR_COUNT: '1',
  DOTNET_CLI_TELEMETRY_OPTOUT: '1',
  DOTNET_GCHeapHardLimit: '10000000',
};
const framework = `net${run('dotnet', ['--version'], { env }).split('.')[0]}.0`;
let verified = 0;
checkBatches(['vb'], 50, (batch) => {
  const cwd = mkdtempSync(join(tmpdir(), 'ut-vb-'));
  try {
    copyFileSync(
      'common-library/CommonLibrary.vb',
      join(cwd, 'CommonLibrary.vb')
    );
    writeFileSync(
      join(cwd, 'Batch.vbproj'),
      `<Project Sdk="Microsoft.NET.Sdk">
<PropertyGroup>
<OutputType>Exe</OutputType>
<TargetFramework>${framework}</TargetFramework>
<RootNamespace>Batch</RootNamespace>
<StartupObject>Batch.Driver</StartupObject>
<UseSharedCompilation>false</UseSharedCompilation>
</PropertyGroup>
</Project>`
    );
    const cases = batch.map(({ entry: { pageid }, source }) => {
      writeFileSync(
        join(cwd, `Page${pageid}.vb`),
        `Namespace Page${pageid}\n${source}End Namespace\n`
      );
      return `Case "${pageid}"\nPage${pageid}.Program.Main()`;
    });
    writeFileSync(
      join(cwd, 'Driver.vb'),
      `Module Driver
  Sub Main()
    Select Case Environment.GetEnvironmentVariable("UT_PAGE_ID")
    ${cases.join('\n')}
    Case Else
      Throw New ArgumentException()
    End Select
  End Sub
End Module
`
    );
    run(
      'dotnet',
      [
        'build',
        '-o',
        'out',
        '--nologo',
        '--disable-build-servers',
        '-v',
        'quiet',
        '-warnaserror',
      ],
      { cwd, env }
    );
    for (const {
      entry: { pageid },
      runs,
      source,
    } of batch) {
      const observe = (code, id, fixture) =>
        native(fixture, 'dotnet', [join(cwd, 'out', 'Batch.dll')], {
          ...env,
          UT_PAGE_ID: String(pageid),
        });
      try {
        assertBehavior(observe, source, 'vb', runs);
      } catch (cause) {
        throw new Error(`VB page ${pageid}`, { cause });
      }
      verified++;
    }
    console.log('Verified', verified);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
