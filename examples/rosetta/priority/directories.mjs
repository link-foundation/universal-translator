const listing = {
  pageid: 10192,
  revision: 417707,
  source: `import { listDirectory } from './common-library.mjs';

const names = listDirectory(".");
for (const name of names) {
  console.log(name);
}
`,
  sources: {
    python: `from common_library import list_directory

entries = list_directory(".")
for item in entries:
    print(item)
`,
    go: `package main

import "fmt"

func main() {
    files := utListDirectory(".")
    for _, file := range files {
        fmt.Println(file)
    }
}
`,
    rust: `mod common_library;
use common_library::list_directory;

fn main() {
    let entries = list_directory(".");
    for item in &entries {
        println!("{}", item);
    }
}
`,
  },
  runs: [
    {
      directories: ['bar/a', 'bar/b'],
      files: { 'bar/2': '', 'bar/1': '' },
      stdout: 'bar\n',
    },
    {
      directories: ['b', 'a'],
      files: { 2: '', 1: '' },
      stdout: '1\n2\na\nb\n',
    },
    {
      directories: ['z'],
      symlinks: { broken: 'missing' },
      files: { '𐀀': '', Ａ: '', '.hidden': '', é: '' },
      stdout: '.hidden\nbroken\nz\né\nＡ\n𐀀\n',
    },
    { directories: ['temporary'], stdout: 'temporary\n' },
  ],
};

const empty = {
  pageid: 8307,
  revision: 417267,
  source: `import { listDirectory } from './common-library.mjs';

const args = process.argv.slice(2);
const names = listDirectory(args[0]);
if (names.length === 0) {
  console.log("empty");
} else {
  console.log("not empty");
}
`,
  sources: {
    python: `import sys
from common_library import list_directory

arguments = sys.argv[1:]
entries = list_directory(arguments[0])
if len(entries) > 0:
    print("not empty")
else:
    print("empty")
`,
    go: `package main

import (
    "fmt"
    "os"
)

func main() {
    paths := os.Args[1:]
    names := utListDirectory(paths[0])
    if len(names) == 0 {
        fmt.Println("empty")
    } else {
        fmt.Println("not empty")
    }
}
`,
    rust: `mod common_library;
use common_library::list_directory;

fn main() {
    let args = std::env::args().skip(1).collect::<Vec<String>>();
    let files = list_directory(&args[0]);
    if files.len() == 0 {
        println!("empty");
    } else {
        println!("not empty");
    }
}
`,
  },
  runs: [
    { directories: ['folder'], stdout: 'empty\n' },
    { directories: ['folder/sub'], stdout: 'not empty\n' },
    { files: { 'folder/.hidden': '' }, stdout: 'not empty\n' },
    { symlinks: { 'folder/dangling': 'missing' }, stdout: 'not empty\n' },
  ].map((run) => ({ args: ['folder'], ...run })),
};

const backup = {
  pageid: 8068,
  revision: 420852,
  source: `import { realPath, renamePath, writeFile } from './common-library.mjs';

const target = realPath("original");
renamePath(target, target + ".backup");
writeFile(target, "new text\\n");
`,
  sources: {
    python: `from common_library import real_path, rename_path, write_file

path = real_path("original")
saved = path + ".backup"
rename_path(path, saved)
write_file(path, "new text\\n")
`,
    go: `package main

func main() {
    current := utRealPath("original")
    utRenamePath(current, current + ".backup")
    utWriteFile(current, "new text\\n")
}
`,
    rust: `mod common_library;
use common_library::{real_path, rename_path, write_file};

fn main() {
    let path = real_path("original");
    let backup = format!("{}.backup", path);
    rename_path(&path, &backup);
    write_file(&path, "new text\\n");
}
`,
  },
  runs: [
    ['original', {}, 'старое\n'],
    ['sub/file', { original: 'sub/file' }, { base64: 'AP8BgA==' }],
    ['nested/café', { original: 'alias', alias: 'nested/café' }, ''],
  ].map(([file, symlinks, contents]) => ({
    files: { [file]: contents },
    symlinks,
    written: { [file]: 'new text\n', [`${file}.backup`]: contents },
    absent: Object.keys(symlinks).map((link) => `${link}.backup`),
    stdout: '',
  })),
};

export const directoryTasks = [listing, empty, backup];
