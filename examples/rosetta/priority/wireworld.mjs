import { withText } from './strings.mjs';

// Produce a self-contained, looping SVG on stdout. Stack the generations
// vertically and move the viewport one board at a time every 300 ms.
const opening =
  "<svg xmlns='http://www.w3.org/2000/svg' font-family='monospace' font-size='20' xml:space='preserve' overflow='hidden' ";
const animation =
  "<animate attributeName='viewBox' calcMode='discrete' dur='3.6s' repeatCount='indefinite' values='";
const sample = 'tH.........\n.   .\n   ...\n.   .\nHt.. ......\n';

function expected(input) {
  let rows = input.replace(/\r/gu, '').replace(/\n$/u, '').split('\n');
  const w = 12 * Math.max(1, ...rows.map((row) => row.length)) + 16;
  const h = 24 * rows.length + 8;
  const boxes = [];
  let body = '';
  for (let turn = 0; turn < 12; turn++) {
    boxes.push(`0 ${turn * h} ${w} ${h}`);
    const heads = [];
    for (const [y, row] of rows.entries()) {
      body += `<text x='8' y='${turn * h + y * 24 + 22}'>${row}</text>`;
      for (const [x, ch] of [...row].entries()) {
        if (ch === 'H') {
          heads.push([x, y]);
        }
      }
    }
    rows = rows.map((row, y) =>
      row.replace(/[Ht.]/gu, (cell, x) => {
        if (cell !== '.') {
          return cell === 'H' ? 't' : '.';
        }
        const n = heads.filter(
          ([i, j]) => Math.max(Math.abs(x - i), Math.abs(y - j)) === 1
        ).length;
        return n === 1 || n === 2 ? 'H' : '.';
      })
    );
  }
  return `${opening}width='${w}' height='${h}'>${animation}${boxes.join(';')}'/>${body}</svg>`;
}

export const wireworld = withText({
  pageid: 2635,
  revision: 419382,
  name: 'wireworld',
  samples: [
    sample,
    'H..t',
    'H H\r\n .\r\nH H',
    'H\n\n.\n',
    'H.H\n. .\n...',
    '   \n...',
    '',
  ].map((s) => [s, expected(s)]),
  javascript: `function wireworld(text) {
  const size = ut_scalar_length(text);
  const starts = [];
  const widths = [];
  let longest = 1;
  let board = "";
  let offset = 0;
  for (let i = 0; i <= size; i++) {
    let c = "\\n";
    if (i < size) c = ut_scalar_at(text,i);
    if (c === "\\n") {
      const end = ut_scalar_length(board);
      if (end > offset || i < size || size === 0) {
        starts.push(offset);
        widths.push(end - offset);
        if (end - offset > longest) longest = end - offset;
      }
      offset = end;
    } else if (c === "H" || c === "." || c === "t" || c === " ") {
      board += c;
    }
  }
  const height = 24 * starts.length + 8;
  const width = 12 * longest + 16;
  let xml = \`${opening}width='\${width}' height='\${height}'>${animation}\`;
  let frames = "";
  for (let gen = 0; gen < 12; gen++) {
    let after = "";
    const top = gen * height;
    if (gen > 0) xml += ";";
    xml = \`\${xml}0 \${top} \${width} \${height}\`;
    for (let y = 0; y < starts.length; y++) {
      const base = top + y * 24 + 22;
      const line = ut_scalar_slice(board,starts[y],starts[y]+widths[y]);
      frames = \`\${frames}<text x='8' y='\${base}'>\${line}</text>\`;
      for (let x = 0; x < widths[y]; x++) {
        const cell = ut_scalar_at(line,x);
        let write = " ";
        if (cell === "H") write = "t";
        if (cell === "t") write = ".";
        if (cell === ".") {
          let count = 0;
          for (let row = y - 1; row <= y + 1; row++) {
            if (row >= 0 && row < starts.length) {
              for (let col = x - 1; col <= x + 1; col++) {
                if (col >= 0 && col < widths[row] && ut_scalar_at(board,starts[row]+col) === "H") count++;
              }
            }
          }
          write = ".";
          if (count === 1 || count === 2) write = "H";
        }
        after += write;
      }
    }
    board = after;
  }
  return \`\${xml}'/>\${frames}</svg>\`;
}`,
  python: `def wireworld(source):
    n = ut_scalar_length(source)
    lengths = []
    cols = 1
    current = 0
    for i in range(n):
        c = ut_scalar_at(source,i)
        if c == "\\n":
            lengths.append(current)
            current = 0
        elif c == "." or c == "H" or c == "t" or c == " ":
            current += 1
            if current > cols:
                cols = current
    if current > 0 or n == 0:
        lengths.append(current)
    rows = len(lengths)
    stride = cols + 2
    size = stride * (rows + 2)
    cells = [0] * size
    row = 1
    col = 1
    for p in range(n):
        ch = ut_scalar_at(source,p)
        if ch == "\\n":
            row += 1
            col = 1
        elif ch == "." or ch == "H" or ch == "t" or ch == " ":
            at = row * stride + col
            if ch == ".":
                cells[at] = 1
            if ch == "H":
                cells[at] = 2
            if ch == "t":
                cells[at] = 3
            col += 1
    height = 24 * rows + 8
    width = 12 * cols + 16
    svg = f"${opening}width='{width}' height='{height}'>${animation}"
    body = ""
    for tick in range(12):
        top = tick * height
        if tick > 0:
            svg += ";"
        svg = f"{svg}0 {top} {width} {height}"
        counts = [0] * size
        for y in range(rows):
            baseline = top + 24 * y + 22
            body = f"{body}<text x='8' y='{baseline}'>"
            for x in range(lengths[y]):
                idx = (y + 1) * stride + x + 1
                body += ut_scalar_at(" .Ht",cells[idx])
                if cells[idx] == 2:
                    for dy in range(-1,2):
                        for dx in range(-1,2):
                            counts[idx + dy * stride + dx] += 1
            body += "</text>"
        for j in range(size):
            if cells[j] == 1:
                if counts[j] == 1 or counts[j] == 2:
                    cells[j] = 2
            elif cells[j] == 2:
                cells[j] = 3
            elif cells[j] == 3:
                cells[j] = 1
    return f"{svg}'/>{body}</svg>"`,
  go: `func wireworld(s string) string {
    lines := []string{}
    n := ut_scalar_length(s)
    max := 1
    line := ""
    for i := 0; i < n; i++ {
        symbol := ut_scalar_at(s,i)
        if symbol == "\\n" {
            lines = append(lines,line)
            line = ""
        } else if symbol == " " || symbol == "." || symbol == "H" || symbol == "t" {
            line += symbol
            if ut_scalar_length(line) > max {
                max = ut_scalar_length(line)
            }
        }
    }
    if line != "" || n == 0 {
        lines = append(lines,line)
    }
    w := 12 * max + 16
    h := 24 * len(lines) + 8
    head := fmt.Sprintf("${opening}width='%v' height='%v'>${animation}",w,h)
    content := ""
    for frame := 0; frame < 12; frame++ {
        origin := frame * h
        if frame > 0 {
            head += ";"
        }
        head = fmt.Sprintf("%v0 %v %v %v",head,origin,w,h)
        next := make([]string,len(lines))
        for r := 0; r < len(lines); r++ {
            y := origin + 24 * r + 22
            text := lines[r]
            content = fmt.Sprintf("%v<text x='8' y='%v'>%v</text>",content,y,text)
            updated := ""
            for c := 0; c < ut_scalar_length(text); c++ {
                v := ut_scalar_at(text,c)
                if v == "." {
                    total := 0
                    for k := 0; k < 9; k++ {
                        a := r + k / 3 - 1
                        b := c + k % 3 - 1
                        if a >= 0 && a < len(lines) && b >= 0 && b < ut_scalar_length(lines[a]) && ut_scalar_at(lines[a],b) == "H" {
                            total++
                        }
                    }
                    if total == 1 || total == 2 {
                        v = "H"
                    }
                } else if v == "H" {
                    v = "t"
                } else if v == "t" {
                    v = "."
                }
                updated += v
            }
            next[r] = updated
        }
        for j := 0; j < len(lines); j++ {
            lines[j] = next[j]
        }
    }
    return fmt.Sprintf("%v'/>%v</svg>",head,content)
}`,
  rust: `fn wireworld(input: &str) -> String {
    let n = ut_scalar_length(input);
    let mut lengths: Vec<i64> = Vec::new();
    let mut longest = 1;
    let mut len = 0;
    for i in 0..n {
        let c = ut_scalar_at(input,i);
        if c == "\\n" {
            lengths.push(len);
            len = 0;
        } else if c == "." || c == "H" || c == "t" || c == " " {
            len += 1;
            if len > longest {
                longest = len;
            }
        }
    }
    if len > 0 || n == 0 {
        lengths.push(len);
    }
    let stride = longest + 2;
    let rows = lengths.len() as i64;
    let size = (rows + 2) * stride;
    let mut cells = vec![0; size as usize];
    let mut cursor = stride + 1;
    for pos in 0..n {
        let symbol = ut_scalar_at(input,pos);
        if symbol == "\\n" {
            cursor += stride - cursor % stride + 1;
        } else if symbol == "." || symbol == "H" || symbol == "t" || symbol == " " {
            if symbol == "H" {
                cells[cursor as usize] = 1;
            } else if symbol == "t" {
                cells[cursor as usize] = 2;
            } else if symbol == "." {
                cells[cursor as usize] = 3;
            }
            cursor += 1;
        }
    }
    let w = 12 * longest + 16;
    let h = 24 * rows + 8;
    let mut svg = format!("${opening}width='{}' height='{}'>${animation}",w,h);
    let mut body = String::new();
    for frame in 0..12 {
        let start = frame * h;
        if frame > 0 {
            svg.push_str(";");
        }
        svg = format!("{}0 {} {} {}",svg,start,w,h);
        let mut future = vec![0; size as usize];
        for row in 0..rows {
            let y = start + row * 24 + 22;
            body = format!("{}<text x='8' y='{}'>",body,y);
            for x in 0..lengths[row as usize] {
                let j = (row + 1) * stride + x + 1;
                let state = cells[j as usize];
                body += &ut_scalar_at(" Ht.",state);
                if state == 3 {
                    let mut sum = 0;
                    for k in 0..9 {
                        let p = j + (k / 3 - 1) * stride + k % 3 - 1;
                        if cells[p as usize] == 1 {
                            sum += 1;
                        }
                    }
                    future[j as usize] = 3;
                    if sum == 1 || sum == 2 {
                        future[j as usize] = 1;
                    }
                } else if state > 0 {
                    future[j as usize] = state + 1;
                }
            }
            body.push_str("</text>");
        }
        for idx in 0..size {
            cells[idx as usize] = future[idx as usize];
        }
    }
    return format!("{}'/>{}</svg>",svg,body);
}`,
});
