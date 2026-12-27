//! Query emitters compose ordinary expressions, keeping deferred evaluation.
use super::emitter::{Emitter, Result, field};
use crate::meta::map_selections::map_projection;
use crate::meta::queries::{captures_range, rewrite_free};
use crate::meta::{GrammarError, Node, name, rewrite, walk};
use std::collections::HashSet;

fn pure(expression: &Node) -> bool {
    let mut result = true;
    walk(expression, |current| {
        if ![
            "Number",
            "Text",
            "Boolean",
            "Name",
            "Index",
            "Binary",
            "Unary",
            "ArrayLiteral",
            "Null",
            "SqlBinary",
            "SqlUnary",
            "SqlTruth",
            "SqlBetween",
            "SqlIn",
        ]
        .contains(&current.kind.as_str())
        {
            result = false;
        }
    });
    result
}

pub(crate) fn merge_pure_queries(program: Node) -> Node {
    rewrite(program, |current| {
        let Some(inner) = current.node("source") else {
            return current;
        };
        if !current.is("Query")
            || !inner.is("Query")
            || inner.flag("eager") != Some(true)
            || current.flag("eager") != Some(true)
            || !current
                .node("condition")
                .is_some_and(|c| c.is("Boolean") && c.flag("value") == Some(true))
            || !inner
                .node("projection")
                .is_some_and(|p| p.is_name(inner.str("variable").unwrap_or_default()))
            || !inner.node("condition").is_some_and(pure)
            || !current.node("projection").is_some_and(pure)
        {
            return current;
        }
        let variable = current.str("variable").unwrap_or_default();
        let range = inner.str("variable").unwrap_or_default().to_owned();
        let (Some(projection), Some(source), Some(condition)) = (
            current.node("projection"),
            inner.node("source"),
            inner.node("condition"),
        ) else {
            return current;
        };
        if captures_range(projection, variable, &range) {
            return current;
        }
        let projection = rewrite_free(projection.clone(), variable, &mut |part| {
            if part.is_name(variable) {
                name(&range)
            } else {
                part
            }
        });
        let source = source.clone();
        let condition = condition.clone();
        current
            .with("source", source)
            .with("variable", range)
            .with("condition", condition)
            .with("projection", projection)
    })
}

// An eager source must materialize before its consumer starts.
fn linq_stages(query: &Node) -> Vec<&Node> {
    let mut stages = vec![query];
    let mut source = query.node("source");
    while let Some(stage) = source.filter(|s| s.is("Query") && s.flag("eager") == Some(false)) {
        stages.push(stage);
        source = stage.node("source");
    }
    stages.reverse();
    stages
}

pub(crate) fn csharp_query_names(program: Node) -> Node {
    let mut used = HashSet::new();
    let mut occupied = HashSet::new();
    let mut has_query = false;
    walk(&program, |current| {
        if let Some(name) = current.str("name") {
            occupied.insert(name.to_owned());
        }
        if current.is("Call") {
            occupied.insert(
                current
                    .str("callee")
                    .unwrap_or_default()
                    .split('.')
                    .next()
                    .unwrap_or_default()
                    .to_owned(),
            );
        }
        if ["Declaration", "Parameter", "Catch"].contains(&current.kind.as_str()) {
            used.insert(current.str("name").unwrap_or_default().to_owned());
        }
        if ["ForEach", "CountingLoop"].contains(&current.kind.as_str()) {
            used.insert(current.str("variable").unwrap_or_default().to_owned());
        }
        if current.is("Query") {
            has_query = true;
            occupied.insert(current.str("variable").unwrap_or_default().to_owned());
        }
        if current.is("Function") {
            for p in current.nodes("parameters") {
                used.insert(p.str("name").unwrap_or_default().to_owned());
            }
        }
    });
    if !has_query {
        return program;
    }
    rewrite(program, |mut current| {
        if !current.is("Query") {
            return current;
        }
        let variable = current.str("variable").unwrap_or_default().to_owned();
        // "into" ends the previous range scope. Earlier ranges have
        // already been checked against surrounding declarations.
        let stages = linq_stages(&current);
        if stages[..stages.len() - 1]
            .iter()
            .any(|s| s.str("variable") == Some(variable.as_str()))
        {
            return current;
        }
        if let Some(source) = current.node("source") {
            walk(source, |item| {
                if item.is_name(&variable) {
                    used.insert(variable.clone());
                }
            });
        }
        let mut fresh = variable.clone();
        let mut suffix = 2;
        while used.contains(&fresh) {
            fresh = format!("{variable}Query{suffix}");
            while occupied.contains(&fresh) {
                fresh.push('_');
            }
            suffix += 1;
        }
        used.insert(fresh.clone());
        occupied.insert(fresh.clone());
        if fresh != variable {
            for key in ["condition", "projection"] {
                if let Some(value) = current.node(key).cloned() {
                    current.set(
                        key,
                        rewrite_free(value, &variable, &mut |item| {
                            if item.is_name(&variable) {
                                name(&fresh)
                            } else if item.is("Call")
                                && item.str("callee").is_some_and(|c| {
                                    c == variable || c.starts_with(&format!("{variable}."))
                                })
                            {
                                let callee = format!(
                                    "{fresh}{}",
                                    &item.str("callee").unwrap_or_default()[variable.len()..]
                                );
                                item.with("callee", callee)
                            } else {
                                item
                            }
                        }),
                    );
                }
            }
            current.set("variable", fresh);
        }
        current
    })
}

pub(crate) fn type_name(e: &mut Emitter, meta: &str) -> Option<String> {
    if !["csharp", "typescript"].contains(&e.id()) {
        return None;
    }
    if meta == "object" {
        return Some(
            if e.id() == "csharp" {
                "object"
            } else {
                "unknown"
            }
            .into(),
        );
    }
    let (container, element) = meta.split_once('<')?;
    if !["array", "sequence"].contains(&container) {
        return None;
    }
    let element = e.type_name(element.strip_suffix('>')?);
    Some(if container == "array" {
        format!("{element}[]")
    } else if e.id() == "csharp" {
        format!("System.Collections.Generic.IEnumerable<{element}>")
    } else {
        format!("Iterable<{element}>")
    })
}

// String keys do not use the numeric array offset. Packed tables retain
// their arity when the final column or an entire result is nil.
fn keyed_projection(e: &mut Emitter, projection: &Node, row: &str) -> Result<String> {
    if projection.is("ArrayLiteral") {
        let parts = projection
            .nodes("elements")
            .into_iter()
            .map(|part| keyed_projection(e, part, row))
            .collect::<Result<Vec<_>>>()?;
        let values = parts.join(", ");
        return Ok(match e.id() {
            "scala" => format!("List({values})"),
            "lua" => format!("{{ n = {}, {values} }}", parts.len()),
            _ => format!("[{values}]"),
        });
    }
    if projection.is("Name") {
        return Ok(row.to_owned());
    }
    let key = e.expression(field(projection, "index")?)?;
    Ok(match e.syntax.id {
        "gml" => format!("struct_get({row}, {key})"),
        "r" => format!("{row}[[{key}]]"),
        "scala" => format!("{row}({key})"),
        "perl" => format!("{row}->{{{key}}}"),
        _ => format!("{row}[{key}]"),
    })
}

fn keyed_map(e: &mut Emitter, expression: &Node, from: &str, row: &str) -> Result<String> {
    let projection = field(expression, "projection")?;
    let condition = field(expression, "condition")?;
    if !field(expression, "source")?.is("Name")
        || !condition.is("Boolean")
        || condition.flag("value") != Some(true)
        || !map_projection(
            projection,
            expression.str("variable").unwrap_or_default(),
            e.syntax.id,
        )
    {
        return Err(GrammarError::new("Expected a direct collection projection"));
    }
    let selected = keyed_projection(e, projection, row)?;
    let lazy = expression.flag("eager") == Some(false);
    match e.syntax.id {
        "gml" if lazy => {
            // Bind a distinct cursor to each method and keep undefined cells.
            let state = format!("{{ _ut_rows: {from}, _ut_index: 0 }}");
            let guard =
                "if (self._ut_index >= array_length(self._ut_rows)) { return [false, undefined]; }";
            let bind = format!("var {row} = self._ut_rows[self._ut_index]; self._ut_index += 1;");
            return Ok(format!(
                "method({state}, function() {{ {guard} {bind} return [true, {selected}]; }})"
            ));
        }
        "gml" => {
            return Ok(format!(
                "array_map({from}, function({row}, _ut_index) {{ return {selected}; }})"
            ));
        }
        "rust" => {
            return Ok(format!(
                "{from}.iter().map(|{row}| {selected}.clone()){}",
                if lazy { "" } else { ".collect::<Vec<_>>()" }
            ));
        }
        "go" if lazy => {
            return Ok(format!(
                "(func() func() (interface{{}}, bool) {{ _rows := {from}; _i := 0; return func() (interface{{}}, bool) {{ if _i >= len(_rows) {{ return nil, false }}; {row} := _rows[_i]; _i++; return {selected}, true }} }})()"
            ));
        }
        "go" => {
            return Ok(format!(
                "(func() []interface{{}} {{ _rows := {from}; _values := make([]interface{{}}, len(_rows)); for _i, {row} := range _rows {{ _values[_i] = {selected} }}; return _values }})()"
            ));
        }
        "julia" => {
            return Ok(format!(
                "Base.{}({row} -> {selected}, {from})",
                if lazy { "Generator" } else { "map" }
            ));
        }
        "r" if lazy => {
            return Ok(format!(
                "local({{ Rows <- {from}; Cursor <- 0; function() {{ if (Cursor >= length(Rows)) return(list(done = TRUE)); Cursor <<- Cursor + 1; {row} <- Rows[[Cursor]]; list(done = FALSE, value = {selected}) }} }})"
            ));
        }
        "r" => return Ok(format!("lapply({from}, function({row}) {selected})")),
        "scala" => {
            return Ok(format!(
                "{from}.iterator.map {{ {row} => {selected} }}{}",
                if lazy { "" } else { ".toList" }
            ));
        }
        "dart" => {
            return Ok(format!(
                "{from}.map(({row}) => {selected}){}",
                if lazy { "" } else { ".toList()" }
            ));
        }
        "groovy" => {
            return Ok(format!(
                "{from}.{} {{ {row} -> {selected} }}",
                if lazy { "stream().map" } else { "collect" }
            ));
        }
        "perl" => {
            return Ok(if lazy {
                format!(
                    "do {{ my $_values = {from}; my $_index = 0; sub {{ return if $_index >= @{{$_values}}; my {row} = $_values->[$_index++]; return ({selected}); }} }}"
                )
            } else {
                format!("[map {{ my {row} = $_; {selected} }} @{{{from}}}]")
            });
        }
        _ => {}
    }
    let bind = format!("local {row} = _values[_index];");
    let body = if lazy {
        format!(
            "local _index = 0; return function() if _index < #_values then _index = _index + 1; {bind} return _index, {selected} end end"
        )
    } else {
        format!(
            "local _result = {{ n = #_values }}; for _index = 1, #_values do {bind} _result[_index] = {selected} end; return _result"
        )
    };
    Ok(format!("(function(_values) {body} end)({from})"))
}

fn linq_query(e: &mut Emitter, expression: &Node) -> Result<String> {
    e.uses.insert("System.Linq");
    let mut body = String::new();
    for stage in linq_stages(expression) {
        let row = e.variable(stage.str("variable").unwrap_or_default());
        if body.is_empty() {
            let source = field(stage, "source")?;
            let from = if !source.is("ArrayLiteral") {
                e.expression(source)?
            } else if source.nodes("elements").is_empty() {
                "new int[0]".into()
            } else {
                format!("new[] {}", e.expression(source)?)
            };
            body = format!("from {row} in {from}");
        } else {
            body.push_str(" into ");
            body.push_str(&row);
        }
        let condition = field(stage, "condition")?;
        if !(condition.is("Boolean") && condition.flag("value") == Some(true)) {
            body.push_str(" where ");
            body.push_str(&e.expression(condition)?);
        }
        let projection = field(stage, "projection")?;
        body.push_str(" select ");
        if projection.is("ArrayLiteral") {
            body.push_str("new object[] ");
        }
        body.push_str(&e.expression(projection)?);
    }
    let method = if expression.flag("eager") == Some(false) {
        "AsEnumerable"
    } else {
        "ToArray"
    };
    Ok(format!("({body}).{method}()"))
}

pub(crate) fn write_query(e: &mut Emitter, expression: &Node) -> Result<String> {
    if e.id() == "csharp" {
        return linq_query(e, expression);
    }
    let row = e.variable(expression.str("variable").unwrap_or_default());
    let source = field(expression, "source")?;
    let from = e.expression(source)?;
    let projection = field(expression, "projection")?;
    if matches!(
        e.syntax.id,
        "gml" | "go" | "rust" | "r" | "julia" | "lua" | "dart" | "scala" | "groovy" | "perl"
    ) {
        return keyed_map(e, expression, &from, &row);
    }
    let selected = e.expression(projection)?;
    let condition = field(expression, "condition")?;
    let filtered = !(condition.is("Boolean") && condition.flag("value") == Some(true));
    let predicate = if filtered {
        e.expression(condition)?
    } else {
        String::new()
    };
    let eager = expression.flag("eager").unwrap_or(true);
    match e.id() {
        "ruby" | "kotlin" | "swift"
            if !filtered
                && source.is("Name")
                && map_projection(
                    projection,
                    expression.str("variable").unwrap_or_default(),
                    e.id(),
                ) =>
        {
            let parameter = match e.id() {
                "ruby" => format!("|{row}|"),
                "kotlin" => format!("{row} ->"),
                _ => format!("{row} in"),
            };
            let receiver = match (e.id(), e.syntax.version) {
                _ if eager => from,
                ("swift", Some("1")) => format!("lazy({from})"),
                ("kotlin", _) => format!("{from}.asSequence()"),
                _ => format!("{from}.lazy"),
            };
            Ok(format!("{receiver}.map {{ {parameter} {selected} }}"))
        }
        "python" => {
            let filter = if filtered {
                format!(" if {predicate}")
            } else {
                String::new()
            };
            let body = format!("{selected} for {row} in {from}{filter}");
            Ok(if eager {
                format!("[{body}]")
            } else {
                format!("({body})")
            })
        }
        "php" | "javascript" | "typescript"
            if e.id() == "php"
                || !eager
                || (e.id() == "javascript" && e.syntax.for_each.is_none()) =>
        {
            if filtered
                || !source.is("Name")
                || !map_projection(
                    projection,
                    expression.str("variable").unwrap_or_default(),
                    e.id(),
                )
            {
                return Err(GrammarError::new("Expected a direct collection projection"));
            }
            if e.id() == "php" {
                if !eager && e.syntax.version == Some("5") {
                    let pull = format!(
                        "function () use ($_values, &$_index) {{ if ($_index >= count($_values)) {{ return array(false); }} {row} = $_values[$_index++]; return array(true, {selected}); }}"
                    );
                    return Ok(format!(
                        "call_user_func(function ($_values) {{ $_index = 0; return {pull}; }}, array_values({from}))"
                    ));
                }
                return Ok(if eager {
                    format!(
                        "array_values(array_map(function ({row}) {{ return {selected}; }}, {from}))"
                    )
                } else {
                    format!(
                        "(function ($_values) {{ foreach ($_values as {row}) {{ yield {selected}; }} }})({from})"
                    )
                });
            }
            if eager {
                return Ok(format!(
                    "({from}).map(function ({row}) {{ return {selected}; }})"
                ));
            }
            if e.syntax.version == Some("es5") {
                let next = format!(
                    "function () {{ if (_index >= _values.length) {{ _values = []; return {{ done: true }}; }} var {row} = _values[_index++]; return {{ done: false, value: {selected} }}; }}"
                );
                return Ok(format!(
                    "(function (_values) {{ var _index = 0; return {{ next: {next} }}; }})({from})"
                ));
            }
            let annotation = if e.id() == "typescript" {
                format!(": typeof {from}")
            } else {
                String::new()
            };
            Ok(format!(
                "(function* (_values{annotation}) {{ for (const {row} of _values) {{ yield {selected}; }} }})({from})"
            ))
        }
        "javascript" | "typescript" => {
            if filtered && (!pure(condition) || !pure(projection)) {
                let callback = format!("{row} => ({predicate}) ? [{selected}] : []");
                return Ok(format!(
                    "({from}).map({callback}).filter(chunk => chunk.length).map(chunk => chunk[0])"
                ));
            }
            let filter = if filtered {
                format!(".filter({row} => {predicate})")
            } else {
                String::new()
            };
            Ok(format!("({from}){filter}.map({row} => {selected})"))
        }
        _ => Err(GrammarError::new(format!(
            "{} has no query emitter",
            e.syntax.label
        ))),
    }
}

pub(crate) fn write_lambda(e: &mut Emitter, expression: &Node) -> Result<String> {
    let parameters = expression
        .texts("parameters")
        .iter()
        .map(|p| e.variable(p))
        .collect::<Vec<_>>()
        .join(", ");
    let prefix = match e.id() {
        "javascript" | "typescript" => format!("({parameters}) =>"),
        "csharp" if parameters.is_empty() => "() =>".into(),
        "python" if parameters.is_empty() => "lambda:".into(),
        _ => {
            return Err(GrammarError::new(format!(
                "{} has no lambda emitter for these parameters",
                e.syntax.label
            )));
        }
    };
    Ok(format!(
        "{prefix} {}",
        e.expression(field(expression, "body")?)?
    ))
}
