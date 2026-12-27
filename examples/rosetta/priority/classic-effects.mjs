// Standalone effect examples use the same public libraries as other inputs.
// The programs are authored here independently of either translator.
import { assemble } from './classic-text.mjs';
import agda from '../../../data/runtime/agda-equations.json' with { type: 'json' };

function action(body) {
  return `${agda.library.join('\n')}\n\nmain : IO ⊤\nmain = (execute ${body})\n`;
}

function copy() {
  const sources = {
    blood: `namespace copy

pub fn main() fails { std.sys.IoError } {
    provide { std.sys.Host } {
        let buffer = ut_read_file_bytes("input.txt")?
        ut_write_file_bytes("output.txt", buffer)?
    }
}
`,
    kova: `import std
import std::fs

fn main(io: std::Io) !std::IoError {
    let buffer = try ut_read_file_bytes(io, "input.txt")
    try ut_write_file_bytes(io, "output.txt", buffer)
}
`,
    crystal:
      'buffer = ut_read_file_bytes("input.txt")\nut_write_file_bytes("output.txt", buffer)\n',
    elixir:
      'buffer = ut_read_file_bytes("input.txt")\nut_write_file_bytes("output.txt", buffer)\n',
    rattle: `fn main() {
    let buffer = ut_read_file_bytes("input.txt");
    ut_write_file_bytes("output.txt", &buffer);
}
`,
  };
  const result = {
    agda: action(
      '(local Ints (readBytes (string "input.txt")) (λ v-buffer → (next (effect (writeBytes (string "output.txt") (fetch v-buffer))) done)))'
    ),
  };
  for (const [id, source] of Object.entries(sources)) {
    result[id] = assemble(id, source, [], ['ReadFileBytes', 'WriteFileBytes']);
  }
  return result;
}

export function effectInputs(pageid) {
  if (pageid === 16) {
    return copy();
  }
  if (pageid === 1623) {
    return {
      agda: action(
        '(next (errorWrite (asText (string "Goodbye, World!\\n"))) done)'
      ),
      blood: `namespace goodbye

pub fn main() fails { std.sys.IoError } {
    provide { std.sys.Host } {
        std.sys.Stdio.write_err_bytes("Goodbye, World!\\n")?
    }
}
`,
      crystal: 'STDERR.print("Goodbye, World!\\n")\n',
      elixir: 'IO.write(:stderr, "Goodbye, World!\\n")\n',
      kova: `import std
import std::stderr

fn main(io: std::Io) !std::IoError {
    stderr::print("Goodbye, World!\\n", io)
}
`,
      rattle: 'fn main() {\n    eprint!("Goodbye, World!\\n");\n}\n',
    };
  }
  return {};
}
