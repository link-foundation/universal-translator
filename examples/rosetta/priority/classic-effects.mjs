// Standalone effect examples use the same public libraries as other inputs.
// The programs are authored here independently of either translator.
import agda from '../../../data/runtime/agda-equations.json' with { type: 'json' };

function action(body) {
  return `${agda.library.join('\n')}\n\nmain : IO ⊤\nmain = (execute ${body})\n`;
}

export function effectInputs(pageid) {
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
