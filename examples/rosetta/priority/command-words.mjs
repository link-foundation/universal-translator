import { withText } from './strings.mjs';

// Tokenize each row of the first five pinned lines at the call site.
// A blank row contributes an empty list and an empty output line.
const weekLines = [
  'Sunday Monday Tuesday Wednesday Thursday Friday Saturday',
  'Sondag Maandag Dinsdag Woensdag Donderdag Vrydag Saterdag',
  'E_djelë E_hënë E_martë E_mërkurë E_enjte E_premte E_shtunë',
  'Ehud Segno Maksegno Erob Hamus Arbe Kedame',
  "Al_Ahad Al_Ithinin Al_Tholatha'a Al_Arbia'a Al_Kamis Al_Gomia'a Al_Sabit",
  '',
  '🌿x   🌿y  🐈x',
];
const rows = weekLines.map((s) => (s ? s.split(/ +/u) : []));
function shortest(row) {
  if (!row.length) {
    return '';
  }
  for (let n = 1; n <= Math.max(...row.map((s) => s.length)); n++) {
    if (
      new Set(row.map((s) => [...s].slice(0, n).join(''))).size === row.length
    ) {
      return String(n);
    }
  }
  throw new Error('Duplicate word');
}
const automatic = withText({
  pageid: 11753,
  revision: 420509,
  name: 'shortest',
  textLists: true,
  inputs: rows.map((r) => [r]),
  expected: rows.map(shortest),
  javascript: `function shortest(words) {
  if (words.length === 0) {
    return "";
  }
  let width = 1;
  for (let i = 0; i < words.length; i++) {
    for (let j = 0; j < i; j++) {
      const a = words[i];
      const b = words[j];
      let k = 0;
      while (k < ut_scalar_length(a) && k < ut_scalar_length(b) && ut_scalar_at(a, k) === ut_scalar_at(b, k)) {
        k++;
      }
      if (width <= k) {
        width = k + 1;
      }
    }
  }
  return \`\${width}\`;
}`,
  python: `def shortest(words):
    n = len(words)
    if n == 0:
        return ""
    size = 1
    for i in range(n):
        for j in range(i + 1, n):
            a = words[i]
            b = words[j]
            while size <= ut_scalar_length(a) and size <= ut_scalar_length(b) and ut_scalar_slice(a, 0, size) == ut_scalar_slice(b, 0, size):
                size += 1
    return f"{size}"`,
  go: `func shortest(words []string) string {
    if len(words) == 0 {
        return ""
    }
    longest := 0
    for i := 1; i < len(words); i++ {
        for j := 0; j < i; j++ {
            p := 0
            for p < ut_scalar_length(words[i]) && p < ut_scalar_length(words[j]) && ut_scalar_at(words[i], p) == ut_scalar_at(words[j], p) {
                p++
            }
            if p > longest {
                longest = p
            }
        }
    }
    width := longest + 1
    return fmt.Sprintf("%v", width)
}`,
  rust: `fn shortest(words: Vec<String>) -> String {
    let n = words.len() as i64;
    if n == 0 {
        return String::new();
    }
    let mut width = 1;
    for i in 0..n {
        for j in 0..i {
            let left = ut_scalar_length(&words[i as usize]);
            let right = ut_scalar_length(&words[j as usize]);
            while width <= left && width <= right && ut_scalar_slice(&words[i as usize], 0, width) == ut_scalar_slice(&words[j as usize], 0, width) {
                width += 1;
            }
        }
    }
    return format!("{}", width);
}`,
});

// Preserve each page's spelling and minimum prefix rules. The simple
// table supplies lengths directly, the easy table encodes them in capitals.
const mixed =
  'Add ALTer BAckup Bottom CAppend Change SCHANGE CInsert CLAst COMPress COpy COUnt COVerlay CURsor DELete CDelete Down DUPlicate Xedit EXPand EXTract Find NFind NFINDUp NFUp CFind FINdup FUp FOrward GET Help HEXType Input POWerinput Join SPlit SPLTJOIN LOAD Locate CLocate LOWercase UPPercase LPrefix MACRO MErge MODify MOve MSG Next Overlay PARSE PREServe PURge PUT PUTD Query QUIT READ RECover REFRESH RENum REPeat Replace CReplace RESet RESTore RGTLEFT RIght LEft SAVE SET SHift SI SORT SOS STAck STATus TOP TRAnsfer Type Up';
const numbered =
  'add 1 alter 3 backup 2 bottom 1 Cappend 2 change 1 Schange Cinsert 2 Clast 3 compress 4 copy 2 count 3 Coverlay 3 cursor 3 delete 3 Cdelete 2 down 1 duplicate 3 xEdit 1 expand 3 extract 3 find 1 Nfind 2 Nfindup 6 NfUP 3 Cfind 2 findUP 3 fUP 2 forward 2 get help 1 hexType 4 input 1 powerInput 3 join 1 split 2 spltJOIN load locate 1 Clocate 2 lowerCase 3 upperCase 3 Lprefix 2 macro merge 2 modify 3 move 2 msg next 1 overlay 1 parse preserve 4 purge 3 put putD query 1 quit read recover 3 refresh renum 3 repeat 3 replace 1 Creplace 2 reset 3 restore 4 rgtLEFT right 2 left 2 save set shift 2 si sort sos stack 3 status 4 top transfer 3 type 1 up 1';
const rowsToCheck = [
  [
    'riG   rePEAT copies  put mo   rest    types   fup.    6       poweRin',
    'RIGHT REPEAT *error* PUT MOVE RESTORE *error* *error* *error* POWERINPUT',
  ],
  [
    'ALT aLt ALTE ALTER AL ALF ALTERS TER',
    'ALTER ALTER ALTER ALTER *error* *error* *error* *error*',
  ],
  [
    ' o  ov oVe over overL overla ',
    'OVERLAY OVERLAY OVERLAY OVERLAY OVERLAY OVERLAY',
  ],
  ['p pu Put PUTD', '*error* *error* PUT PUTD'],
  ['', ''],
  ['   ', ''],
];
function prepareTable(table) {
  const capitals = table[0][1] === undefined;
  const words = table.map(([name]) => JSON.stringify(name)).join(', ');
  const lengths = table.map(([, min]) => min).join(', ');
  const strings = table
    .map(([name]) => `String::from(${JSON.stringify(name)})`)
    .join(', ');
  return {
    javascript: capitals
      ? `  const raw = [${words}];
  const names = new Array(raw.length).fill("");
  const minimum = new Array(raw.length).fill(0);
  for (let r = 0; r < raw.length; r++) {
    let full = "";
    for (let p = 0; p < ut_scalar_length(raw[r]); p++) {
      let letter = ut_scalar_at(raw[r], p);
      if (ut_scalar_compare(letter, "Z") <= 0) {
        minimum[r] += 1;
      } else {
        let q = 0;
        while (ut_scalar_at("abcdefghijklmnopqrstuvwxyz", q) !== letter) {
          q++;
        }
        letter = ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", q);
      }
      full += letter;
    }
    names[r] = full;
  }`
      : `  const names = [${words}];
  const minimum = [${lengths}];`,
    python: capitals
      ? `    raw = [${words}]
    table = [""] * len(raw)
    sizes = [0] * len(raw)
    for r in range(len(raw)):
        full = ""
        for p in range(ut_scalar_length(raw[r])):
            letter = ut_scalar_at(raw[r], p)
            if ut_scalar_compare(letter, "a") < 0:
                sizes[r] += 1
            else:
                q = 0
                while letter != ut_scalar_at("abcdefghijklmnopqrstuvwxyz", q):
                    q += 1
                letter = ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", q)
            full += letter
        table[r] = full`
      : `    table = [${words}]
    sizes = [${lengths}]`,
    go: capitals
      ? `    raw := []string{${words}}
    names := make([]string, len(raw))
    limits := make([]int, len(raw))
    for r := 0; r < len(raw); r++ {
        full := ""
        for p := 0; p < ut_scalar_length(raw[r]); p++ {
            letter := ut_scalar_at(raw[r], p)
            if ut_scalar_compare(letter, "Z") > 0 {
                q := 0
                for ut_scalar_at("abcdefghijklmnopqrstuvwxyz", q) != letter {
                    q++
                }
                letter = ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", q)
            } else {
                limits[r] += 1
            }
            full += letter
        }
        names[r] = full
    }`
      : `    names := []string{${words}}
    limits := []int{${lengths}}`,
    rust: capitals
      ? `    let raw = vec![${strings}];
    let entries = raw.len() as i64;
    let mut names = vec![String::new(); entries as usize];
    let mut limits = vec![0; entries as usize];
    for r in 0..entries {
        let mut full = String::new();
        for p in 0..ut_scalar_length(&raw[r as usize]) {
            let mut letter = ut_scalar_at(&raw[r as usize], p);
            if ut_scalar_compare(&letter, "a") < 0 {
                limits[r as usize] += 1;
            } else {
                let mut q = 0;
                while ut_scalar_at("abcdefghijklmnopqrstuvwxyz", q) != letter {
                    q += 1;
                }
                letter = ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", q);
            }
            full.push_str(&letter);
        }
        names[r as usize] = full;
    }`
      : `    let names = vec![${strings}];
    let limits = vec![${lengths}];`,
  };
}
function commands(pageid, revision, table) {
  const initial = prepareTable(table);
  return withText({
    pageid,
    revision,
    name: 'commands',
    inputs: rowsToCheck.map(([line]) => [line]),
    expected: rowsToCheck.map(([, s]) => s),
    javascript: `function commands(line) {
${initial.javascript}
  const upper = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const lower = "abcdefghijklmnopqrstuvwxyz";
  let out = "";
  let word = "";
  for (let i = 0; i <= ut_scalar_length(line); i++) {
    if (i === ut_scalar_length(line) || ut_scalar_at(line, i) === " ") {
      const size = ut_scalar_length(word);
      if (size > 0) {
        let found = "*error*";
        for (let j = 0; j < names.length; j++) {
          if (found === "*error*" && minimum[j] <= size && size <= ut_scalar_length(names[j])) {
            if (ut_scalar_slice(names[j], 0, size) === word) {
              found = names[j];
            }
          }
        }
        if (out !== "") {
          out += " ";
        }
        out += found;
        word = "";
      }
    } else {
      let c = ut_scalar_at(line, i);
      for (let k = 0; k < 26; k++) {
        if (ut_scalar_at(lower, k) === c) {
          c = ut_scalar_at(upper, k);
        }
      }
      word += c;
    }
  }
  return out;
}`,
    python: `def commands(line):
${initial.python}
    lower = "abcdefghijklmnopqrstuvwxyz"
    upper = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    output = ""
    pos = 0
    n = ut_scalar_length(line)
    while pos < n:
        token = ""
        while pos < n and ut_scalar_at(line, pos) != " ":
            c = ut_scalar_at(line, pos)
            for k in range(26):
                if c == ut_scalar_at(lower, k):
                    c = ut_scalar_at(upper, k)
            token += c
            pos += 1
        length = ut_scalar_length(token)
        if length > 0:
            answer = "*error*"
            j = 0
            while j < len(table) and answer == "*error*":
                if sizes[j] <= length and length <= ut_scalar_length(table[j]) and ut_scalar_slice(table[j], 0, length) == token:
                    answer = table[j]
                j += 1
            if output != "":
                output += " "
            output += answer
        pos += 1
    return output`,
    go: `func commands(line string) string {
${initial.go}
    alphabet := "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
    result := ""
    n := ut_scalar_length(line)
    start := 0
    for pos := 0; pos <= n; pos++ {
        if pos == n || ut_scalar_at(line, pos) == " " {
            width := pos - start
            if width > 0 {
                token := ""
                for i := start; i < pos; i++ {
                    c := ut_scalar_at(line, i)
                    for j := 0; j < 26; j++ {
                        if ut_scalar_at(alphabet, j) == c {
                            c = ut_scalar_at(alphabet, j + 26)
                        }
                    }
                    token += c
                }
                best := "*error*"
                for k := len(names) - 1; k >= 0; k-- {
                    if limits[k] <= width && width <= ut_scalar_length(names[k]) && ut_scalar_slice(names[k], 0, width) == token {
                        best = names[k]
                    }
                }
                if result != "" {
                    result += " "
                }
                result += best
            }
            start = pos + 1
        }
    }
    return result
}`,
    rust: `fn commands(line: &str) -> String {
${initial.rust}
    let count = names.len() as i64;
    let n = ut_scalar_length(line);
    let mut result = String::new();
    let mut pos = 0;
    while pos < n {
        let mut word = String::new();
        while pos < n && ut_scalar_at(line, pos) != " " {
            let mut c = ut_scalar_at(line, pos);
            for k in 0..26 {
                if c == ut_scalar_at("abcdefghijklmnopqrstuvwxyz", k) {
                    c = ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", k);
                }
            }
            word.push_str(&c);
            pos += 1;
        }
        let size = ut_scalar_length(&word);
        if size > 0 {
            let mut hit = -1;
            for j in 0..count {
                if hit < 0 && limits[j as usize] <= size && size <= ut_scalar_length(&names[j as usize]) && ut_scalar_slice(&names[j as usize], 0, size) == word {
                    hit = j;
                }
            }
            if ut_scalar_length(&result) > 0 {
                result.push_str(" ");
            }
            if hit >= 0 {
                result.push_str(&names[hit as usize]);
            } else {
                result.push_str("*error*");
            }
        }
        pos += 1;
    }
    return result;
}`,
  });
}
const easy = commands(
  11752,
  420562,
  mixed.split(' ').map((w) => [w])
);
const simple = commands(
  11751,
  420959,
  [...numbered.matchAll(/([A-Za-z]+)(?: (\d+))?/gu)].map(([, w, n]) => [
    w.toUpperCase(),
    n ? Number(n) : w.length,
  ])
);
export const commandWords = [automatic, easy, simple];
