import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTranslator } from '../../js/src/index.js';

function ada(eager) {
  const value = eager ? 'Result (1)' : 'Query.Value_At (Result, 1)';
  const empty = eager ? 'Result (2)' : 'Query.Value_At (Result, 2)';
  return `with Selection;
procedure Main is
   type Cell is record
      Present : Boolean;
      Value : Integer;
   end record;
   type Row is record
      Age : Cell;
   end record;
   type Rows is array (Positive range <>) of Row;
   function Lookup (Item : Row; Key : String) return Cell is
      (if Key = "age" then Item.Age else raise Program_Error);
   package Query is new Selection (Row, Cell, Rows, Lookup);
   People : aliased Rows := [(Age => (True, 19)), (Age => (False, 0))];
   Result : constant Query.Projection := Query.Project (People${eager ? '' : "'Access"});
begin
   People (1).Age.Value := 41;
   if People (1).Age.Value /= 41
     or else Result${eager ? '' : '.all'}'Length /= 2
     or else not ${value}.Present
     or else ${value}.Value /= ${eager ? 19 : 41}
     or else ${empty}.Present
   then
      raise Program_Error;
   end if;
end Main;
`;
}

function zig(eager) {
  return `const Row = struct {
    age: ?i64,
    pub fn lookup(self: *const @This(), key: []const u8) ?i64 {
        if (!@import("std").mem.eql(u8, key, "age")) @panic("unexpected key");
        return self.age;
    }
};
const Query = @import("selection.zig").Selection(Row, i64);
export fn main() c_int {
    var rows = [_]Row{ .{ .age = 19 }, .{ .age = null } };
    ${eager ? 'var output: [2]?i64 = undefined;' : ''}
    const result = Query.project(&rows${eager ? ', &output' : ''});
    rows[0].age = 41;
    if (${eager ? 'result.len != 2 or result[0] != 19 or result[1] != null' : 'result.rows.len != 2 or result.valueAt(0) != 41 or result.valueAt(1) != null'}) return 1;
    return 0;
}
`;
}

const translator = createTranslator();
const selected = process.argv.slice(2);
for (const id of ['ada', 'zig']) {
  if (selected.length && !selected.includes(id)) {
    continue;
  }
  for (const [source, from] of [
    ['SELECT age FROM people;', 'sql'],
    ['from person in people select person.age;', 'csharp'],
  ]) {
    const cwd = mkdtempSync(join(tmpdir(), 'selection-'));
    const run = (command, args) =>
      execFileSync(command, args, { cwd, stdio: 'inherit' });
    try {
      const code = translator.translate(source, from, id);
      const eager = from === 'sql';
      if (id === 'ada') {
        writeFileSync(join(cwd, 'selection.ads'), code);
        writeFileSync(join(cwd, 'main.adb'), ada(eager));
        run('gnatmake', ['-q', '-gnat2022', 'main.adb']);
      } else {
        writeFileSync(join(cwd, 'selection.zig'), code);
        writeFileSync(join(cwd, 'main.zig'), zig(eager));
        run(process.env.ZIG ?? 'zig', [
          'build-obj',
          'main.zig',
          '-j1',
          '-O',
          'ReleaseSmall',
          '-fstrip',
          '-fsingle-threaded',
          '-fno-compiler-rt',
          '-fPIC',
          '-fllvm',
          '--global-cache-dir',
          join(tmpdir(), 'ut-zig-selection-cache'),
        ]);
        run('cc', ['main.o', '-o', 'main']);
      }
      run(join(cwd, 'main'), []);
      console.log(`${from} to ${id} passed`);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  }
}
