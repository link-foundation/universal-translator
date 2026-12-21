"""Extract sentence templates from reviewed Python inputs without running them.

This is a fixture builder. Fail the whole page on an unknown AST shape.
No output of the translator, reference JavaScript or expected run is read.
"""
import ast
import hashlib
import json
import sys
from functools import reduce
from pathlib import Path


OPERATORS = {
    ast.Add: "add", ast.Sub: "subtract", ast.Mult: "multiply",
    ast.Div: "divide", ast.FloorDiv: "integer-divide", ast.Mod: "remainder",
    ast.Eq: "equal", ast.NotEq: "not-equal", ast.Lt: "less",
    ast.LtE: "less-or-equal", ast.Gt: "greater", ast.GtE: "greater-or-equal",
    ast.And: "and", ast.Or: "or",
}
# Require the complete definition before using a built-in scalar operation.
HELPERS = {
    "ut_scalar_length": ("scalar-length", "def ut_scalar_length(text): return len(text)"),
    "ut_scalar_compare": (
        "scalar-compare",
        "def ut_scalar_compare(left, right): return (left > right) - (left < right)",
    ),
    "ut_scalar_characters": ("scalar-characters", "def ut_scalar_characters(text): return list(text)"),
    "ut_scalar_at": (
        "scalar-at",
        "def ut_scalar_at(text, index):\n"
        "    return text[index:index + 1] if index >= 0 else ''",
    ),
    "ut_scalar_slice": (
        "scalar-slice",
        "def ut_scalar_slice(text, start, end):\n"
        "    return text[max(0, start):max(0, end)]",
    ),
}
ROOT = Path(__file__).resolve().parents[2]
RUNTIME = json.loads((ROOT / "data/runtime/runtime-operations.json").read_text())["python"]
for kind, name in (("ParseIntegerRadix", "ut_parse_integer_radix"),
                   ("FormatIntegerRadix", "ut_format_integer_radix")):
    HELPERS[name] = (name[3:].replace("_", "-"), RUNTIME[kind].replace("@NAME@", name))

LIBRARY = {
    "read_line": [], "read_character": [],
    **{op: ["path"] for op in (
        "read_file", "read_file_lines", "read_file_bytes", "file_size",
        "is_file", "is_directory", "is_symlink", "list_directory", "real_path",
        "remove_file", "remove_directory", "make_directory",
    )},
    **{op: ["path", "contents"] for op in (
        "write_file", "append_file", "write_file_bytes",
    )},
    "try_truncate_file": ["path", "size"],
    "rename_path": ["path", "destination"],
}


class Unsupported(ValueError):
    def __init__(self, node):
        super().__init__(f"line {node.lineno} {type(node).__name__} {ast.unparse(node).splitlines()[0][:100]}")


def phrase(key, **slots):
    return [key, slots]


def operation(key, left, right):
    return phrase(key, left=left, right=right)


def binary(node, left, right):
    key = OPERATORS.get(type(node.op))
    if not key:
        raise Unsupported(node)
    return operation(key, left, right)


class ExplicitStorage(ast.NodeTransformer):
    """Expand fixture idioms into ordinary statements before choosing words.

    These patterns target the reviewed closures and rectangular matrix
    examples. Their observable behavior is also checked by the native probes.
    """
    def __init__(self):
        self.streams = {}
        self.captures = set()
        self.lists = {}
        self.matrices = {}
        self.allowed = set()

    def visit_Module(self, node):
        self.module = node
        for f in node.body:
            if not isinstance(f, ast.FunctionDef):
                continue
            if len(f.body) == 3 and isinstance(f.body[1], ast.FunctionDef):
                start, step, end = f.body
                if (not isinstance(start, ast.Assign) or not isinstance(start.targets[0], ast.Name)
                        or not isinstance(step.body[0], ast.Nonlocal) or len(step.body) != 3):
                    raise Unsupported(step)
                state = start.targets[0].id
                update = step.body[1]
                if (not isinstance(update, ast.Assign) or not isinstance(update.value, ast.Call)
                        or not isinstance(update.value.func, ast.Name)):
                    raise Unsupported(update)
                op = update.value.func.id
                params = ", ".join(a.arg for a in step.args.args)
                actual = ", " + params if params else ""
                template = (f"def {step.name}({params}):\n"
                            f"    nonlocal {state}\n"
                            f"    {state} = {op}({state}{actual})\n"
                            f"    return {state}[0]\n"
                            f"return {step.name}")
                if (len(start.targets) != 1 or ast.dump(ast.Module(body=[step, end], type_ignores=[]))
                        != ast.dump(ast.parse(template))):
                    raise Unsupported(step)
                self.streams[f.name] = (op, len(step.args.args))
                f.body = [ast.copy_location(ast.Return(value=start.value), start)]
            elif (len(f.body) == 1 and isinstance(f.body[0], ast.Return)
                  and isinstance(f.body[0].value, ast.Lambda)):
                closure = f.body[0].value
                if (not closure.args.args and len(f.args.args) == 1
                        and isinstance(closure.body, ast.Call) and isinstance(closure.body.func, ast.Name)):
                    expected = f"lambda: {closure.body.func.id}({f.args.args[0].arg})"
                    if ast.dump(closure) == ast.dump(ast.parse(expected, mode="eval").body):
                        self.captures.add(f.name)
                        f.body[0].value = closure.body
        return self.generic_visit(node)

    def visit_FunctionDef(self, node):
        streams = {}
        for stmt in node.body:
            if (isinstance(stmt, ast.Assign) and len(stmt.targets) == 1
                    and isinstance(stmt.targets[0], ast.Name) and isinstance(stmt.value, ast.Call)
                    and isinstance(stmt.value.func, ast.Name) and stmt.value.func.id in self.streams):
                streams[stmt.targets[0].id] = self.streams[stmt.value.func.id]
                self.allowed.add(stmt.targets[0])
        if streams:
            for stmt in list(ast.walk(node)):
                if not isinstance(stmt, (ast.For, ast.While, ast.If, ast.FunctionDef)):
                    continue
                for field in ("body", "orelse"):
                    if not hasattr(stmt, field):
                        continue
                    body = []
                    for line in getattr(stmt, field):
                        call = line.value if isinstance(line, ast.Assign) else None
                        if (isinstance(call, ast.Call) and isinstance(call.func, ast.Name)
                                and call.func.id in streams):
                            name = call.func.id
                            op, count = streams[name]
                            if count != len(call.args) or call.keywords:
                                raise Unsupported(call)
                            update = ast.parse(f"{name} = {op}({name})").body[0]
                            update.value.args.extend(call.args)
                            body.append(update)
                            line.value = ast.parse(f"{name}[0]", mode="eval").body
                            self.allowed.update([update.targets[0], update.value.args[0], line.value.value])
                        body.append(line)
                    setattr(stmt, field, body)
            for ref in ast.walk(node):
                if isinstance(ref, ast.Name) and ref.id in streams and ref not in self.allowed:
                    raise Unsupported(ref)
        return self.generic_visit(node)

    def validate_matrix(self, node, width):
        # Flatten only a module-local rectangular array with a fixed stride.
        # Passing the array or a row to a helper would expose the layout.
        if node not in self.module.body:
            raise Unsupported(node)
        matrix = node.targets[0].id
        if matrix == width:
            raise Unsupported(node)
        start = self.module.body.index(node)
        for statement in self.module.body[start + 1:]:
            nodes = list(ast.walk(statement))
            indexed = {
                ref.value.value for ref in nodes
                if isinstance(ref, ast.Subscript) and isinstance(ref.value, ast.Subscript)
                and isinstance(ref.value.value, ast.Name)
            }
            for ref in nodes:
                if isinstance(ref, ast.Name) and (
                        (ref.id == matrix and ref not in indexed)
                        or (ref.id == width and not isinstance(ref.ctx, ast.Load))):
                    raise Unsupported(ref)

    def visit_Assign(self, node):
        if isinstance(node.value, ast.ListComp) and isinstance(node.targets[0], ast.Name):
            comp = node.value
            gen = comp.generators[0]
            if (not isinstance(comp.elt, ast.BinOp) or not isinstance(comp.elt.right, ast.Name)
                    or not isinstance(gen.iter, ast.Call) or len(gen.iter.args) != 1
                    or not isinstance(gen.iter.args[0], ast.Name)):
                raise Unsupported(node)
            height, width = gen.iter.args[0].id, comp.elt.right.id
            expected = f"[[0] * {width} for _ in range({height})]"
            if len(node.targets) != 1 or ast.dump(comp) != ast.dump(ast.parse(expected, mode="eval").body):
                raise Unsupported(node)
            self.validate_matrix(node, width)
            self.matrices[node.targets[0].id] = width
            node.value = ast.parse(f"[0] * ({height} * {width})", mode="eval").body
            return node
        return self.generic_visit(node)

    def visit_Subscript(self, node):
        row = node.value
        if isinstance(row, ast.Subscript) and isinstance(row.value, ast.Name) and row.value.id in self.matrices:
            width = self.matrices[row.value.id]
            node.value = row.value
            offset = ast.BinOp(left=row.slice, op=ast.Mult(), right=ast.Name(id=width, ctx=ast.Load()))
            node.slice = ast.BinOp(left=offset, op=ast.Add(), right=node.slice)
        return self.generic_visit(node)

    def visit_Call(self, node):
        fn = node.func
        if (isinstance(fn, ast.Attribute) and fn.attr == "append" and isinstance(fn.value, ast.Name)
                and len(node.args) == 1 and isinstance(node.args[0], ast.Call)):
            item = node.args[0]
            if isinstance(item.func, ast.Name) and item.func.id in self.captures:
                if (len(item.args) != 1 or item.keywords
                        or self.lists.setdefault(fn.value.id, item.func.id) != item.func.id):
                    raise Unsupported(node)
                node.args = item.args
        elif (isinstance(fn, ast.Subscript) and isinstance(fn.value, ast.Name)
              and fn.value.id in self.lists and not node.args and not node.keywords):
            node.func = ast.Name(id=self.lists[fn.value.id], ctx=ast.Load())
            node.args = [fn]
        return self.generic_visit(node)


class Sentences:
    def __init__(self):
        self.rows = []
        self.names = {}
        self.literal = set()
        self.functions = {}
        self.parameters = set()
        self.callbacks = set()
        self.variadic = set()
        self.imports = set()
        self.runtime = {"abs": "absolute-value"}

    def name(self, identifier):
        # Preserve Unicode and case distinctions when those are the task.
        if identifier in self.literal:
            return ["literal-name", identifier]
        # Opaque local names cannot collide with vocabulary or built-in calls.
        if identifier not in self.names:
            self.names[identifier] = f"var{len(self.names)}"
        return ["name", self.names[identifier]]

    def call(self, node):
        name = node.func.id if isinstance(node.func, ast.Name) else None
        if name in self.variadic:
            if node.keywords:
                raise Unsupported(node)
            if len(node.args) == 1 and isinstance(node.args[0], ast.Starred):
                args = [self.expression(node.args[0].value)]
            else:
                args = [self.expression(ast.List(elts=node.args, ctx=ast.Load()))]
        elif node.keywords or (name in self.functions and len(node.args) != len(self.functions[name].args)):
            if name not in self.functions:
                raise Unsupported(node)
            signature = self.functions[name]
            order = [arg.arg for arg in signature.args]
            # Reordering a keyword expression with effects is unsafe.
            if len(node.args) > len(order):
                raise Unsupported(node)
            values = dict(zip(order, node.args))
            for kw in node.keywords:
                if kw.arg in values or kw.arg not in order or not isinstance(kw.value, ast.Constant):
                    raise Unsupported(node)
                values[kw.arg] = kw.value
            for key, default in zip(reversed(order), reversed(signature.defaults)):
                values.setdefault(key, default)
            if len(values) != len(order):
                raise Unsupported(node)
            args = [self.expression(values[key]) for key in order]
        else:
            args = list(map(self.expression, node.args))
        if (isinstance(node.func, (ast.Call, ast.Subscript))
                or name in self.parameters or name in self.callbacks):
            target = self.expression(node.func)
            if not args:
                return phrase("invoke-without-arguments", target=target)
            return phrase("invoke", target=target, arguments=["items", args])
        if name == "str" and len(args) == 1:
            return phrase("format-text", value=args[0])
        if name == "len" and len(args) == 1:
            return phrase("length", array=args[0])
        if name in self.imports and name in LIBRARY:
            slots = LIBRARY[name]
            if len(slots) != len(args):
                raise Unsupported(node)
            return phrase(name.replace("_", "-"), **dict(zip(slots, args)))
        if name in self.runtime:
            callee = ["name", self.runtime[name]]
        elif name in self.functions:
            callee = self.name(name)
        else:
            raise Unsupported(node)
        if not args:
            return phrase("call-without-arguments", callee=callee)
        return phrase("call", callee=callee, arguments=["items", args])

    def expression(self, node):
        expr = self.expression
        if isinstance(node, ast.Name):
            if node.id in self.functions:
                return phrase("function-reference", name=self.name(node.id))
            return self.name(node.id)
        if isinstance(node, ast.Lambda):
            names = [arg.arg for arg in node.args.args]
            if (node.args.defaults or node.args.vararg or node.args.kwarg
                    or node.args.kwonlyargs or node.args.posonlyargs):
                raise Unsupported(node)
            if not names:
                return phrase("lambda-without-parameters", body=expr(node.body))
            return phrase("lambda", parameters=["params", list(map(self.name, names))], body=expr(node.body))
        if isinstance(node, ast.Constant):
            value = node.value
            if type(value) in (int, float):
                if type(value) is float and "e" in repr(value):
                    from decimal import Decimal
                    return ["number", format(Decimal(repr(value)), "f")]
                return ["number", repr(value)]
            if type(value) is bool:
                return ["bool", value]
            if isinstance(value, str):
                return ["text", value]
        if isinstance(node, ast.BinOp):
            if (isinstance(node.op, ast.Mult) and isinstance(node.left, ast.List)
                    and len(node.left.elts) == 1 and isinstance(node.left.elts[0], ast.Constant)):
                return phrase("new-array", length=expr(node.right), fill=expr(node.left.elts[0]))
            return binary(node, expr(node.left), expr(node.right))
        if isinstance(node, ast.Compare) and len(node.ops) == 1:
            op = OPERATORS.get(type(node.ops[0]))
            if op:
                return operation(op, expr(node.left), expr(node.comparators[0]))
        if isinstance(node, ast.BoolOp):
            return reduce(lambda a, b: binary(node, a, b), map(expr, node.values))
        if isinstance(node, ast.UnaryOp):
            if isinstance(node.op, ast.USub):
                operand = expr(node.operand)
                if operand[0] == "number" and not operand[1].startswith("-"):
                    return ["number", "-" + operand[1]]
                return phrase("negate", operand=operand)
            if isinstance(node.op, ast.Not):
                return phrase("not", operand=expr(node.operand))
        if isinstance(node, (ast.List, ast.Tuple)):
            if not node.elts:
                return phrase("new-array", length=["number", "0"], fill=["number", "0"])
            return phrase("array", elements=["items", list(map(expr, node.elts))])
        if isinstance(node, ast.Subscript):
            if "sys" in self.imports and ast.unparse(node) == "sys.argv[1:]":
                return phrase("process-arguments", includeProgram=["bool", False])
            return phrase("element", array=expr(node.value), index=expr(node.slice))
        if isinstance(node, ast.Call):
            return self.call(node)
        if isinstance(node, ast.JoinedStr) and node.values:
            if len(node.values) == 1:
                return expr(node.values[0])
            parts = (self.formatted(piece) if isinstance(piece, ast.FormattedValue) else expr(piece)
                     for piece in node.values)
            return reduce(lambda a, b: operation("join", a, b), parts)
        if isinstance(node, ast.FormattedValue):
            return phrase("format-text", value=self.formatted(node))
        raise Unsupported(node)

    def formatted(self, node):
        if node.conversion == -1 and not node.format_spec:
            return self.expression(node.value)
        raise Unsupported(node)

    def evaluate(self, node):
        expr = self.expression
        if isinstance(node, ast.Call):
            if isinstance(node.func, ast.Name) and node.func.id == "print" and len(node.args) == 1:
                if not node.keywords:
                    return phrase("print-line", value=expr(node.args[0]))
                if (len(node.keywords) == 1 and node.keywords[0].arg == "end"
                        and isinstance(node.keywords[0].value, ast.Constant)
                        and node.keywords[0].value.value == ""):
                    return phrase("print", value=expr(node.args[0]))
            if (isinstance(node.func, ast.Attribute) and node.func.attr == "append"
                    and len(node.args) == 1 and not node.keywords):
                return phrase("array-append", array=expr(node.func.value), value=expr(node.args[0]))
            return phrase("evaluate", expression=self.call(node))
        raise Unsupported(node)

    def loop(self, node):
        seq = node.iter
        if isinstance(node.target, ast.Name) and isinstance(seq, ast.Name):
            length = phrase("length", array=self.expression(seq))
            return phrase("for", variable=["name", f"pos{len(self.rows)}"],
                          start=["number", "0"], last=operation("subtract", length, ["number", "1"]))
        if (not isinstance(node.target, ast.Name) or not isinstance(seq, ast.Call)
                or not isinstance(seq.func, ast.Name) or seq.func.id != "range"
                or seq.keywords or not 1 <= len(seq.args) <= 3):
            raise Unsupported(node)
        args = list(map(self.expression, seq.args))
        var = self.name(node.target.id)
        start = args[0] if len(args) > 1 else ["number", "0"]
        if len(args) == 3:
            return phrase("for-stepped", variable=var, start=start, end=args[1], step=args[2])
        last = operation("subtract", args[-1], ["number", "1"])
        return phrase("for", variable=var, start=start, last=last)

    def block(self, body, bound, depth):
        expr = self.expression
        for node in body:
            if isinstance(node, (ast.If, ast.While, ast.For)):
                if isinstance(node, ast.For):
                    if (isinstance(node.iter, ast.Call) and isinstance(node.iter.func, ast.Name)
                            and node.iter.func.id != "range"):
                        temp = f"@sequence{len(self.rows)}"
                        self.rows.append([depth, *phrase("declare", name=self.name(temp), value=expr(node.iter))])
                        node.iter = ast.Name(id=temp, ctx=ast.Load())
                    line = self.loop(node)
                else:
                    key = "if" if isinstance(node, ast.If) else "while"
                    line = phrase(key, condition=expr(node.test))
                self.rows.append([depth, *line])
                inner = bound.copy()
                if isinstance(node, ast.For):
                    if isinstance(node.iter, ast.Name):
                        value = phrase("element", array=expr(node.iter), index=line[1]["variable"])
                        key = "assign" if node.target.id in bound else "declare"
                        self.rows.append([depth + 1, *phrase(key, name=expr(node.target), value=value)])
                    inner.add(node.target.id)
                self.block(node.body, inner, depth + 1)
                if node.orelse:
                    if not isinstance(node, ast.If):
                        raise Unsupported(node)
                    self.rows.append([depth, *phrase("else")])
                    self.block(node.orelse, bound.copy(), depth + 1)
                continue
            if isinstance(node, ast.Return):
                line = phrase("return-value", value=expr(node.value)) if node.value else phrase("return")
            elif isinstance(node, ast.Expr):
                line = self.evaluate(node.value)
            elif isinstance(node, (ast.Break, ast.Continue)):
                line = phrase("break-loop" if isinstance(node, ast.Break) else "continue-loop")
            elif isinstance(node, (ast.Assign, ast.AugAssign)):
                value = expr(node.value)
                if isinstance(node, ast.AugAssign):
                    target = node.target
                    value = binary(node, expr(target), value)
                elif len(node.targets) == 1:
                    target = node.targets[0]
                else:
                    raise Unsupported(node)
                if isinstance(target, ast.Name):
                    if isinstance(node.value, ast.Call) and isinstance(node.value.func, ast.Name):
                        if node.value.func.id in self.factories:
                            self.callbacks.add(target.id)
                    key = "assign" if target.id in bound else "declare"
                    line = phrase(key, name=expr(target), value=value)
                    bound.add(target.id)
                elif isinstance(target, ast.Tuple) and all(isinstance(t, ast.Name) for t in target.elts):
                    pair = self.name(f"@tuple{len(self.rows)}")
                    self.rows.append([depth, *phrase("declare", name=pair, value=value)])
                    for i, member in enumerate(target.elts):
                        key = "assign" if member.id in bound else "declare"
                        entry = phrase("element", array=pair, index=["number", str(i)])
                        self.rows.append([depth, *phrase(key, name=expr(member), value=entry)])
                        bound.add(member.id)
                    continue
                elif isinstance(target, ast.Subscript) and isinstance(target.value, ast.Name):
                    line = phrase("set-element", name=expr(target.value), index=expr(target.slice), value=value)
                else:
                    raise Unsupported(node)
            else:
                raise Unsupported(node)
            self.rows.append([depth, *line])

    def program(self, source):
        statements, functions = [], []
        tree = ast.parse(source)
        identifiers = {n.id for n in ast.walk(tree) if isinstance(n, ast.Name)}
        by_case = {}
        for identifier in identifiers:
            by_case.setdefault(identifier.lower(), set()).add(identifier)
        mixed = {name for name, spellings in by_case.items() if len(spellings) > 1}
        self.literal = {s for s in identifiers if not s.isascii() or s.lower() in mixed}
        if any(isinstance(n, (ast.Lambda, ast.Nonlocal, ast.ListComp)) for n in ast.walk(tree)):
            tree = ast.fix_missing_locations(ExplicitStorage().visit(tree))
        for node in tree.body:
            if isinstance(node, ast.Import) and ast.unparse(node) == "import sys":
                self.imports.add("sys")
            elif isinstance(node, ast.ImportFrom) and not node.level:
                for entry in node.names:
                    if entry.asname:
                        raise Unsupported(node)
                    if node.module == "random" and entry.name == "randrange":
                        self.runtime[entry.name] = "random-below"
                    elif node.module == "common_library" and entry.name in LIBRARY:
                        self.imports.add(entry.name)
                    else:
                        raise Unsupported(node)
            elif isinstance(node, ast.FunctionDef):
                if node.name in HELPERS:
                    operation_name, expected = HELPERS[node.name]
                    if ast.dump(node) != ast.dump(ast.parse(expected).body[0]):
                        raise Unsupported(node)
                    self.runtime[node.name] = operation_name
                    continue
                args = node.args
                if (node.decorator_list or args.posonlyargs or args.kwonlyargs or getattr(node, "type_params", [])
                        or any(not isinstance(d, ast.Constant) for d in args.defaults)
                        or args.kwarg or node.name in self.functions):
                    raise Unsupported(node)
                if args.vararg:
                    if args.args:
                        raise Unsupported(node)
                    self.variadic.add(node.name)
                    args.args.append(args.vararg)
                self.functions[node.name] = args
                functions.append(node)
            else:
                statements.append(node)
        self.factories = {f.name for f in functions if isinstance(f.body[-1], ast.Return)
                          and isinstance(f.body[-1].value, ast.Lambda)}
        for node in functions:
            args = [arg.arg for arg in node.args.args]
            self.parameters = set(args)
            self.callbacks.clear()
            line = phrase("function-without-parameters", name=self.name(node.name))
            if args:
                line = phrase("function", name=self.name(node.name),
                              parameters=["params", list(map(self.name, args))])
            self.rows.append([0, *line])
            self.block(node.body, set(args), 1)
        self.parameters.clear()
        self.callbacks.clear()
        self.block(statements, set(), 0)
        if not self.rows:
            raise ValueError("no statements")
        return self.rows


if __name__ == "__main__":
    directory = ROOT / "examples/rosetta"
    pages = sorted(directory.glob("*.json"), key=lambda path: int(path.stem))
    for file in pages:
        if len(sys.argv) > 1 and file.stem not in sys.argv[1:]:
            continue
        test = json.loads(file.read_text(encoding="utf-8"))
        if test.get("scope") != "priority":
            continue
        source = test["sources"]["python"]
        page = {"pageid": int(file.stem), "revision": test["revision"],
                "pythonSha256": hashlib.sha256(source.encode()).hexdigest()}
        try:
            page["rows"] = Sentences().program(source)
        except Unsupported as exc:
            page["unsupported"] = str(exc)
        print(json.dumps(page, separators=(",", ":"), ensure_ascii=False))
