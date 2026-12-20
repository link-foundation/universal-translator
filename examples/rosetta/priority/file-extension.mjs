import { withText } from './strings.mjs';

const paths = [
  'http://example.com/download.tar.gz',
  'CharacterModel.3DS',
  '.desktop',
  'document',
  'document.txt_backup',
  '/etc/pam.d/login',
  '',
  '.',
  '..',
  'test.A1.',
  'test..9',
  'folder\\a.b\\file',
  'file.🍏',
  'file.α2',
  '🍏.txt',
  'picture.png?size=2',
  'text.word\n',
];

export const fileExtension = withText({
  pageid: 10608,
  revision: 420659,
  name: 'extension',
  inputs: paths.map((path) => [path]),
  expected: paths.map((path) => path.match(/\.[a-zA-Z0-9]+$/u)?.[0] ?? ''),
  javascript: `function extension(path) {
  const size = ut_scalar_length(path);
  let i = size - 1;
  while (i >= 0) {
    const ch = ut_scalar_at(path, i);
    if (ch === ".") {
      if (i + 1 === size) return "";
      return ut_scalar_slice(path, i, size);
    }
    const digit = ut_scalar_compare(ch, "0") >= 0 && ut_scalar_compare(ch, "9") <= 0;
    const small = ut_scalar_compare(ch, "a") >= 0 && ut_scalar_compare(ch, "z") <= 0;
    const capital = ut_scalar_compare(ch, "A") >= 0 && ut_scalar_compare(ch, "Z") <= 0;
    if (!digit && !small && !capital) return "";
    i--;
  }
  return "";
}`,
  python: `def extension(filename):
    alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
    suffix = ""
    for i in range(ut_scalar_length(filename)):
        ch = ut_scalar_at(filename, i)
        if ch == ".":
            suffix = "."
        elif suffix != "":
            k = 0
            while k < 62 and ut_scalar_at(alphabet, k) != ch:
                k += 1
            if k == 62:
                suffix = ""
            else:
                suffix += ch
    if suffix == ".":
        return ""
    return suffix`,
  go: `func extension(name string) string {
    dot := -1
    n := ut_scalar_length(name)
    for i := 0; i < n; i++ {
        ch := ut_scalar_at(name, i)
        if ch == "." {
            dot = i
        } else if ut_scalar_compare(ch, "0") < 0 || ut_scalar_compare(ch, "z") > 0 {
            dot = -1
        } else if ut_scalar_compare(ch, "9") > 0 && ut_scalar_compare(ch, "A") < 0 {
            dot = -1
        } else if ut_scalar_compare(ch, "Z") > 0 && ut_scalar_compare(ch, "a") < 0 {
            dot = -1
        }
    }
    if dot < 0 || dot + 1 == n {
        return ""
    }
    return ut_scalar_slice(name, dot, n)
}`,
  rust: `fn extension(path: &str) -> String {
    let n = ut_scalar_length(path);
    let mut start = n;
    while start > 0 {
        let c = ut_scalar_at(path, start - 1);
        if c == "." {
            if start < n {
                return ut_scalar_slice(path, start - 1, n);
            }
            return String::new();
        }
        let mut valid = 0;
        for i in 0..62 {
            if c == ut_scalar_at("0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ", i) {
                valid = 1;
            }
        }
        if valid == 0 {
            return String::new();
        }
        start -= 1;
    }
    String::new()
}`,
});
