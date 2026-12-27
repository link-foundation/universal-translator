use std::collections::HashSet;

use super::cpp_library::native_import_key;
use super::emitter::Emitter;
use crate::meta::Node;

/// The import lines a used feature needs, before and after the common
/// library imports.
const IMPORTS_BEFORE_LIBRARY: [(&str, &str); 12] = [
    ("System", "using System;"),
    ("System.Linq", "using System.Linq;"),
    ("inspect", "import inspect"),
    ("sys", "import sys"),
    ("typing", "from typing import Annotated"),
    ("strformat", "import std/strformat"),
    ("std/math", "import std/math"),
    ("dart:math", "import 'dart:math';"),
    ("std.conv", "import std.conv;"),
    ("std.math", "import std.math;"),
    ("dart:io", "import 'dart:io';"),
    ("utf8-strings", "{$codepage utf8}"),
];
const IMPORTS_AFTER_LIBRARY: [(&str, &str); 19] = [
    ("common_library.h", "#include \"common_library.h\""),
    ("Darwin", "import Darwin"),
    ("Foundation", "import Foundation"),
    ("objc", super::dialects::OBJC_RUNTIME_HEADER),
    ("stdbool", "#include <stdbool.h>"),
    ("stdio", "#include <stdio.h>"),
    ("math.h", "#include <math.h>"),
    ("stdlib.h", "#include <stdlib.h>"),
    ("string.h", "#include <string.h>"),
    ("iostream", "#include <iostream>"),
    ("charconv", "#include <charconv>"),
    ("cmath", "#include <cmath>"),
    ("string", "#include <string>"),
    ("functional", "#include <functional>"),
    ("fmt", "import \"fmt\""),
    ("math", "import \"math\""),
    ("strconv", "import \"strconv\""),
    ("math/rand", "import \"math/rand\""),
    ("os", "import \"os\""),
];

impl Emitter {
    pub(crate) fn prelude(&mut self, program: &Node) -> Vec<String> {
        let dialect = self.dialect;
        dialect.prelude(self, program)
    }

    pub(crate) fn base_prelude(&mut self, program: &Node) -> Vec<String> {
        let mut lines: Vec<String> = Vec::new();
        if self.id() == "go" {
            lines.push("package main".into());
            lines.push(String::new());
        }
        lines.extend(self.syntax.prelude.iter().map(|line| (*line).to_owned()));
        if self.id() == "perl"
            && (self.uses.contains("perl-utf8")
                || super::names::declared_names(program)
                    .iter()
                    .any(|id| !id.is_ascii()))
        {
            lines.push("use utf8;".into());
            lines.push("use open qw(:std :encoding(UTF-8));".into());
        }
        let used = |headers: &[(&str, &str)]| -> Vec<String> {
            headers
                .iter()
                .filter(|(use_, _)| self.uses.contains(*use_))
                .map(|(_, line)| (*line).to_owned())
                .collect()
        };
        let library = program.texts("libraryImports");
        let imported: HashSet<_> = library.iter().map(|line| native_import_key(line)).collect();
        let after = used(&IMPORTS_AFTER_LIBRARY);
        lines.extend(used(&IMPORTS_BEFORE_LIBRARY));
        lines.extend(library.iter().cloned());
        lines.extend(
            after
                .into_iter()
                .filter(|line| !imported.contains(native_import_key(line))),
        );
        super::text_building::c_prelude(self, &mut lines);
        if lines.last().is_some_and(|line| !line.is_empty()) {
            lines.push(String::new());
        }
        // Objective-C includes each header once with #import.
        if self.syntax.id == "objc" {
            for line in &mut lines {
                if line != "#include <stdarg.h>"
                    && let Some(rest) = line.strip_prefix("#include")
                {
                    *line = format!("#import{rest}");
                }
            }
        }
        self.array_prelude(&mut lines);
        super::objpak_writer::prelude(self, &mut lines);
        super::sql_values::prelude(self, &mut lines);
        super::real_printing::prelude(self, &mut lines);
        lines
    }
}
