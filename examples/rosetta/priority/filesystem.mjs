import { walks } from './tree-walk.mjs';
import { directoryTasks } from './directories.mjs';
import { withText } from './strings.mjs';

// Pass a root as argument 1 so the programs can run with a real absolute
// path in an isolated test directory. Include the trailing separator.
function withRoot(task) {
  const { names, javascript, python, go, rust } = task;
  const snake = names
    .map((name) => name.replace(/[A-Z]/gu, (c) => `_${c.toLowerCase()}`))
    .join(', ');
  const goImports = go.includes('fmt.')
    ? 'import (\n    "fmt"\n    "os"\n)'
    : 'import "os"';
  return {
    pageid: task.pageid,
    revision: task.revision,
    source: `import { ${names.join(', ')} } from './common-library.mjs';

const args = process.argv.slice(2);
const root = args[0];
${javascript}
`,
    sources: {
      python: `import sys
from common_library import ${snake}

params = sys.argv[1:]
root = params[0]
${python}
`,
      go: `package main

${goImports}

func main() {
    paths := os.Args[1:]
    root := paths[0]
${go}
}
`,
      rust: `mod common_library;
use common_library::{${snake}};

fn main() {
    let args = std::env::args().skip(1).collect::<Vec<String>>();
    let root = args[0].clone();
${rust}
}
`,
    },
    runs: task.runs.map((run) => ({ rootArgument: true, stdout: '', ...run })),
  };
}

const input = 'input.txt';
const unusual = "`Abdu'l-Bahá.txt";
const files = {
  [input]: 'local\n',
  'root/input.txt': 'café 🍏',
};
const directories = ['docs', 'root/docs'];

const exists = withRoot({
  pageid: 475,
  revision: 418046,
  names: ['isFile', 'isDirectory'],
  javascript: `if (isFile("input.txt")) {
  console.log("file");
}
if (isDirectory("docs")) {
  console.log("directory");
}
if (isFile("${unusual}")) {
  console.log("unusual");
}
if (isFile(root + "input.txt")) {
  console.log("root file");
}
if (isDirectory(root + "docs")) {
  console.log("root directory");
}
if (isFile(root + "${unusual}")) {
  console.log("root unusual");
}`,
  python: `if is_file("input.txt"):
    print("file")
if is_directory("docs"):
    print("directory")
if is_file("${unusual}"):
    print("unusual")
other = root + "input.txt"
if is_file(other):
    print("root file")
if is_directory(root + "docs"):
    print("root directory")
if is_file(root + "${unusual}"):
    print("root unusual")`,
  go: `    odd := "${unusual}"
    if utIsFile("input.txt") {
        fmt.Println("file")
    }
    if utIsDirectory("docs") {
        fmt.Println("directory")
    }
    if utIsFile(odd) {
        fmt.Println("unusual")
    }
    if utIsFile(root + "input.txt") {
        fmt.Println("root file")
    }
    if utIsDirectory(root + "docs") {
        fmt.Println("root directory")
    }
    if utIsFile(root + odd) {
        fmt.Println("root unusual")
    }`,
  rust: `    if is_file("input.txt") {
        println!("file");
    }
    if is_directory("docs") {
        println!("directory");
    }
    if is_file("${unusual}") {
        println!("unusual");
    }
    if is_file(&format!("{}input.txt", root)) {
        println!("root file");
    }
    if is_directory(&format!("{}docs", root)) {
        println!("root directory");
    }
    if is_file(&format!("{}${unusual}", root)) {
        println!("root unusual");
    }`,
  runs: [
    {
      directories,
      files: { ...files, [unusual]: '', [`root/${unusual}`]: 'x' },
      stdout:
        'file\ndirectory\nunusual\nroot file\nroot directory\nroot unusual\n',
    },
    {
      directories: ['input.txt', 'root/input.txt', unusual],
      files: { docs: 'x', 'root/docs': '' },
    },
    {
      files: { [input]: '', [`root/${unusual}`]: '' },
      directories: ['root/docs'],
      stdout: 'file\nroot directory\nroot unusual\n',
    },
    {},
  ],
});

const create = withRoot({
  pageid: 476,
  revision: 420003,
  names: ['writeFile', 'makeDirectory'],
  javascript: `writeFile("output.txt", "");
makeDirectory("docs");
writeFile(root + "output.txt", "");
makeDirectory(root + "docs");`,
  python: `make_directory("docs")
make_directory(root + "docs")
write_file("output.txt", "")
write_file(root + "output.txt", "")`,
  go: `    utWriteFile("output.txt", "")
    utWriteFile(root + "output.txt", "")
    utMakeDirectory("docs")
    utMakeDirectory(root + "docs")`,
  rust: `    make_directory("docs");
    write_file("output.txt", "");
    make_directory(&format!("{}docs", root));
    write_file(&format!("{}output.txt", root), "");`,
  runs: [
    {
      written: { 'output.txt': '', 'root/output.txt': '' },
      emptyDirectories: directories,
    },
  ],
});

const measure = withRoot({
  pageid: 477,
  revision: 418193,
  names: ['fileSize'],
  javascript: `console.log(fileSize("input.txt"));
console.log(fileSize(root + "input.txt"));`,
  python: `size = file_size("input.txt")
print(size)
print(file_size(root + "input.txt"))`,
  go: `    path := root + "input.txt"
    fmt.Println(utFileSize("input.txt"))
    fmt.Println(utFileSize(path))`,
  rust: `    let local = file_size("input.txt");
    let other = file_size(&format!("{}input.txt", root));
    println!("{}", local);
    println!("{}", other);`,
  runs: [
    { files, stdout: '6\n10\n' },
    {
      files: { [input]: { base64: '/wAB' }, 'root/input.txt': '' },
      stdout: '3\n0\n',
    },
  ],
});

const remove = withRoot({
  pageid: 478,
  revision: 420007,
  names: ['removeDirectory', 'removeFile'],
  javascript: `removeFile("input.txt");
removeDirectory("docs");
removeFile(root + "input.txt");
removeDirectory(root + "docs");`,
  python: `remove_directory(root + "docs")
remove_file(root + "input.txt")
remove_directory("docs")
remove_file("input.txt")`,
  go: `    utRemoveFile("input.txt")
    utRemoveFile(root + "input.txt")
    utRemoveDirectory("docs")
    utRemoveDirectory(root + "docs")`,
  rust: `    remove_directory("docs");
    remove_file("input.txt");
    remove_directory(&format!("{}docs", root));
    remove_file(&format!("{}input.txt", root));`,
  runs: [
    {
      directories,
      files: { ...files, keep: 'ok' },
      absent: [...directories, ...Object.keys(files)],
      written: { keep: 'ok' },
    },
  ],
});

const rename = withRoot({
  pageid: 479,
  revision: 420053,
  names: ['renamePath'],
  javascript: `renamePath("input.txt", "output.txt");
renamePath("docs", "mydocs");
renamePath(root + "input.txt", root + "output.txt");
renamePath(root + "docs", root + "mydocs");`,
  python: `rename_path("docs", "mydocs")
rename_path(root + "docs", root + "mydocs")
rename_path("input.txt", "output.txt")
rename_path(root + "input.txt", root + "output.txt")`,
  go: `    utRenamePath("input.txt", "output.txt")
    utRenamePath(root + "input.txt", root + "output.txt")
    utRenamePath("docs", "mydocs")
    utRenamePath(root + "docs", root + "mydocs")`,
  rust: `    rename_path(&format!("{}docs", root), &format!("{}mydocs", root));
    rename_path(&format!("{}input.txt", root), &format!("{}output.txt", root));
    rename_path("docs", "mydocs");
    rename_path("input.txt", "output.txt");`,
  runs: [
    {
      files: { ...files, 'docs/content': 'left', 'root/docs/content': 'right' },
      absent: [...directories, ...Object.keys(files)],
      written: {
        'output.txt': files[input],
        'root/output.txt': files['root/input.txt'],
        'mydocs/content': 'left',
        'root/mydocs/content': 'right',
      },
    },
  ],
});

const truncate = {
  pageid: 7456,
  revision: 419970,
  source: `import { tryTruncateFile } from './common-library.mjs';

function shorten(path, size) {
  if (tryTruncateFile(path, size)) {
    return 1;
  }
  return 0;
}

console.log(shorten("data.bin", 3));
console.log(shorten("erase.bin", 0));
console.log(shorten("untouched.bin", -1));
console.log(shorten("missing.bin", 0));
`,
  sources: {
    python: `from common_library import try_truncate_file

def shrink(filename, count):
    if count < 0:
        return 0
    if try_truncate_file(filename, count):
        return 1
    return 0

print(shrink("data.bin", 3))
print(shrink("erase.bin", 0))
print(shrink("untouched.bin", -1))
print(shrink("missing.bin", 0))
`,
    go: `package main

import "fmt"

func reduce(path string, length int) int {
    ok := utTryTruncateFile(path, length)
    if ok {
        return 1
    }
    return 0
}

func main() {
    fmt.Println(reduce("data.bin", 3))
    fmt.Println(reduce("erase.bin", 0))
    fmt.Println(reduce("untouched.bin", -1))
    fmt.Println(reduce("missing.bin", 0))
}
`,
    rust: `mod common_library;
use common_library::try_truncate_file;

fn cut(path: &str, bytes: i64) -> i64 {
    let mut status = 0;
    if try_truncate_file(path, bytes) {
        status = 1;
    }
    status
}

fn main() {
    println!("{}", cut("data.bin", 3));
    println!("{}", cut("erase.bin", 0));
    println!("{}", cut("untouched.bin", -1));
    println!("{}", cut("missing.bin", 0));
}
`,
  },
  runs: [
    [{ base64: '/wABAgM=' }, { base64: '/wAB' }, 1],
    ['café', 'caf', 1],
    ['abc', 'abc', 0],
    ['xy', 'xy', 0],
  ].map(([data, prefix, status]) => ({
    files: { 'data.bin': data, 'erase.bin': 'x', 'untouched.bin': 'same' },
    written: { 'data.bin': prefix, 'erase.bin': '', 'untouched.bin': 'same' },
    absent: ['missing.bin'],
    stdout: `${status}\n1\n0\n0\n`,
  })),
};

const paths = withText({
  javascript: `function mkdirs(path) {
  const size = ut_scalar_length(path);
  for (let i = 1; i < size; i++) {
    if (ut_scalar_at(path, i) === "/") {
      makeDirectory(ut_scalar_slice(path, 0, i));
    }
  }
  makeDirectory(path);
}

mkdirs("./path/to/dir");
mkdirs("./path/to/dir");
mkdirs("path/to/more/café");`,
  python: `def make_path(path):
    part = ""
    for i in range(ut_scalar_length(path)):
        letter = ut_scalar_at(path, i)
        if letter == "/" and part != "":
            make_directory(part)
        part += letter
    make_directory(part)

make_path("./path/to/dir")
make_path("./path/to/dir")
make_path("path/to/more/café")`,
  go: `func parents(path string) {
    n := ut_scalar_length(path)
    for i := 1; i <= n; i++ {
        if i == n || ut_scalar_at(path, i) == "/" {
            prefix := ut_scalar_slice(path, 0, i)
            utMakeDirectory(prefix)
        }
    }
}

func main() {
    parents("./path/to/dir")
    parents("./path/to/dir")
    parents("path/to/more/café")
}`,
  rust: `fn create_path(path: &str) {
    let mut end = 1;
    let size = ut_scalar_length(path);
    while end < size {
        if ut_scalar_at(path, end) == "/" {
            let folder = ut_scalar_slice(path, 0, end);
            make_directory(&folder);
        }
        end += 1;
    }
    make_directory(path);
}

fn main() {
    create_path("./path/to/dir");
    create_path("./path/to/dir");
    create_path("path/to/more/café");
}`,
});

const parents = {
  pageid: 10265,
  revision: 415925,
  source: `import { makeDirectory } from './common-library.mjs';\n\n${paths.javascript}\n`,
  sources: {
    python: `from common_library import make_directory\n\n${paths.python}\n`,
    go: `package main\n\n${paths.go}\n`,
    rust: `mod common_library;\nuse common_library::make_directory;\n\n${paths.rust}\n`,
  },
  runs: [[], ['path/to'], ['path/to/dir']].map((existing) => ({
    directories: existing,
    emptyDirectories: ['path/to/dir', 'path/to/more/café'],
    stdout: '',
  })),
};

export const filesystem = [
  ...walks,
  ...directoryTasks,
  exists,
  create,
  measure,
  remove,
  rename,
  truncate,
  parents,
];
