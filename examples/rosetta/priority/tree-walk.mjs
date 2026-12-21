import { withText } from './strings.mjs';

const tree = {
  files: {
    'tree/file.txt': '123456789',
    'tree/nested/sub/α.txt': '1234567890',
    'tree/nested/other.go': '💡',
    'tree/.note.txt': '',
    'tree/short': 'text',
    'tree/else.txt/b.txt': '',
    'tree/read.txt.bak': 'a'.repeat(100),
    'tree/ignore.TXT': 'à'.repeat(500),
  },
  symlinks: {
    'tree/alias.txt': 'file.txt',
    'tree/duplicate': 'nested',
    'tree/broken': 'missing',
  },
  directories: ['tree/empty'],
};

function program(pageid, revision, members, parts, runs) {
  const sources = withText(parts);
  const names = members.join(', ');
  const snake = names.replace(
    /[A-Z]/gu,
    (letter) => `_${letter.toLowerCase()}`
  );
  return {
    pageid,
    revision,
    runs,
    source: `import { ${names} } from './common-library.mjs';

${sources.javascript}
`,
    sources: {
      python: `import sys
from common_library import ${snake}

${sources.python}
`,
      go: `package main

import (
    "fmt"
    "os"
)

${sources.go}
`,
      rust: `mod common_library;
use common_library::{${snake}};

${sources.rust}
`,
    },
  };
}

function walk(recursive) {
  // The pattern is a literal suffix, matched on the basename. Both programs
  // skip links. Only the recursive variant descends and prints full paths.
  const calls = ['listDirectory', 'isSymlink', 'isFile'];
  if (recursive) {
    calls.push('isDirectory');
  }
  return program(
    recursive ? 326 : 252,
    recursive ? 416109 : 416108,
    calls,
    {
      javascript: `function walk(folder, suffix) {
  const names = listDirectory(folder);
  const size = ut_scalar_length(suffix);
  for (const name of names) {
    const path = folder + "/" + name;
    if (!isSymlink(path)) {
      ${recursive ? 'if (isDirectory(path)) {\n        walk(path, suffix);\n      }\n      ' : ''}if (isFile(path)) {
        const end = ut_scalar_length(name);
        if (end >= size && ut_scalar_slice(name, end - size, end) === suffix) {
          console.log(${recursive ? 'path' : 'name'});
        }
      }
    }
  }
}

const args = process.argv.slice(2);
walk(args[0], args[1]);`,
      python: `def walk(parent, ending):
    entries = list_directory(parent)
    for entry in entries:
        path = parent + "/" + entry
        if not is_symlink(path):
            ${recursive ? 'if is_directory(path):\n                walk(path, ending)\n            ' : ''}if is_file(path):
                end = ut_scalar_length(entry)
                start = end - ut_scalar_length(ending)
                if start >= 0 and ut_scalar_slice(entry, start, end) == ending:
                    print(${recursive ? 'path' : 'entry'})

params = sys.argv[1:]
walk(params[0], params[1])`,
      go: `func walk(directory string, suffix string) {
    entries := utListDirectory(directory)
    for _, item := range entries {
        child := directory + "/" + item
        if !utIsSymlink(child) {
            ${recursive ? 'if utIsDirectory(child) {\n                walk(child, suffix)\n            }\n            ' : ''}if utIsFile(child) {
                n := ut_scalar_length(item)
                k := ut_scalar_length(suffix)
                if k <= n && ut_scalar_slice(item, n-k, n) == suffix {
                    fmt.Println(${recursive ? 'child' : 'item'})
                }
            }
        }
    }
}

func main() {
    paths := os.Args[1:]
    walk(paths[0], paths[1])
}`,
      rust: `fn walk(folder: &str, suffix: &str) {
    let names = list_directory(folder);
    let count = ut_scalar_length(suffix);
    for name in &names {
        let path = format!("{}/{}", folder, name);
        if !is_symlink(&path) {
            ${recursive ? 'if is_directory(&path) {\n                walk(&path, suffix);\n            }\n            ' : ''}if is_file(&path) {
                let length = ut_scalar_length(name);
                if length >= count && ut_scalar_slice(name, length - count, length) == suffix {
                    println!("{}", ${recursive ? 'path' : 'name'});
                }
            }
        }
    }
}

fn main() {
    let args = std::env::args().skip(1).collect::<Vec<String>>();
    walk(&args[0], &args[1]);
}`,
    },
    [
      {
        ...tree,
        args: ['tree', '.txt'],
        stdout: recursive
          ? 'tree/.note.txt\ntree/else.txt/b.txt\ntree/file.txt\ntree/nested/sub/α.txt\n'
          : '.note.txt\nfile.txt\n',
      },
      {
        ...tree,
        args: ['tree/nested', 'α.txt'],
        stdout: recursive ? 'tree/nested/sub/α.txt\n' : '',
      },
      { ...tree, args: ['tree', 'entirely absent'], stdout: '' },
      { ...tree, args: ['tree/empty', ''], stdout: '' },
      {
        ...tree,
        args: ['tree/nested', ''],
        stdout: recursive
          ? 'tree/nested/other.go\ntree/nested/sub/α.txt\n'
          : 'other.go\n',
      },
    ]
  );
}

// Bucket 0 contains empty files. Otherwise the bucket is the number of
// decimal digits in the byte count, up to 19 for signed 64-bit sizes.
const distribution = program(
  11404,
  417307,
  ['listDirectory', 'isSymlink', 'isDirectory', 'isFile', 'fileSize'],
  {
    javascript: `function sizes(folder) {
  const counts = new Array(20).fill(0);
  const names = listDirectory(folder);
  for (const name of names) {
    const path = folder + "/" + name;
    if (!isSymlink(path)) {
      if (isDirectory(path)) {
        const child = sizes(path);
        for (let i = 0; i < 20; i++) {
          counts[i] += child[i];
        }
      }
      if (isFile(path)) {
        let bytes = fileSize(path);
        let digits = 0;
        while (bytes > 0) {
          digits++;
          bytes = Math.floor(bytes / 10);
        }
        counts[digits]++;
      }
    }
  }
  return counts;
}

const args = process.argv.slice(2);
const totals = sizes(args[0]);
for (let i = 0; i < 20; i++) {
  if (totals[i] > 0) {
    console.log(\`\${i} \${totals[i]}\`);
  }
}`,
    python: `def sizes(parent):
    counts = [0] * 20
    entries = list_directory(parent)
    for entry in entries:
        path = parent + "/" + entry
        if not is_symlink(path):
            if is_file(path):
                remaining = file_size(path)
                bucket = 0
                while remaining > 0:
                    remaining = remaining // 10
                    bucket += 1
                counts[bucket] += 1
            if is_directory(path):
                sub = sizes(path)
                for k in range(20):
                    counts[k] += sub[k]
    return counts

paths = sys.argv[1:]
histogram = sizes(paths[0])
for i in range(20):
    if histogram[i] > 0:
        print(f"{i} {histogram[i]}")`,
    go: `func sizes(parent string) []int {
    counts := make([]int, 20)
    entries := utListDirectory(parent)
    for _, item := range entries {
        path := parent + "/" + item
        if !utIsSymlink(path) {
            if utIsDirectory(path) {
                nested := sizes(path)
                for i := 0; i < 20; i++ {
                    counts[i] += nested[i]
                }
            }
            if utIsFile(path) {
                length := utFileSize(path)
                index := 0
                for length > 0 {
                    index++
                    length = length / 10
                }
                counts[index]++
            }
        }
    }
    return counts
}

func main() {
    paths := os.Args[1:]
    result := sizes(paths[0])
    for i := 0; i < 20; i++ {
        if result[i] > 0 {
            fmt.Println(fmt.Sprintf("%v %v", i, result[i]))
        }
    }
}`,
    rust: `fn sizes(folder: &str) -> Vec<i64> {
    let mut counts = vec![0; 20];
    let entries = list_directory(folder);
    for entry in &entries {
        let file = format!("{}/{}", folder, entry);
        if !is_symlink(&file) {
            if is_file(&file) {
                let mut n = file_size(&file);
                let mut place: i64 = 0;
                while n > 0 {
                    place += 1;
                    n = n / 10;
                }
                counts[place as usize] += 1;
            }
            if is_directory(&file) {
                let lower = sizes(&file);
                for i in 0..20 {
                    counts[i as usize] += lower[i as usize];
                }
            }
        }
    }
    return counts;
}

fn main() {
    let args = std::env::args().skip(1).collect::<Vec<String>>();
    let table = sizes(&args[0]);
    for i in 0..20 {
        if table[i as usize] > 0 {
            println!("{} {}", i, table[i as usize]);
        }
    }
}`,
  },
  [
    { ...tree, args: ['tree'], stdout: '0 2\n1 3\n2 1\n3 1\n4 1\n' },
    { ...tree, args: ['tree/nested'], stdout: '1 1\n2 1\n' },
    { ...tree, args: ['tree/empty'], stdout: '' },
    {
      files: { 'folder/only': '', 'folder/sub/marker': '' },
      args: ['folder'],
      stdout: '0 2\n',
    },
  ]
);

export const walks = [walk(false), walk(true), distribution];
