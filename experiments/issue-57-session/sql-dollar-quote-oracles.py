"""Compare the fixture contract with the native PostgreSQL and Tree-sitter parsers."""

import json
from importlib.metadata import version
from pathlib import Path

import tree_sitter_sql
from pglast import ast, get_postgresql_version, parse_plpgsql, parse_sql
from pglast.parser import ParseError
from tree_sitter import Language, Parser


def payloads(statements):
    values = []
    for statement in statements:
        stmt = statement.stmt
        if isinstance(stmt, ast.SelectStmt):
            values.extend(
                item.val.val.sval
                for item in stmt.targetList
                if isinstance(item.val, ast.A_Const)
                and isinstance(item.val.val, ast.String)
            )
        elif isinstance(stmt, ast.CreateFunctionStmt):
            values.extend(
                value.sval
                for option in stmt.options or ()
                if option.defname == 'as'
                for value in option.arg
            )
    return values


def main():
    path = Path(__file__).resolve().parents[2] / 'data/grammars/sql/dollar-quote-samples.json'
    fixtures = json.loads(path.read_text(encoding='utf-8'))
    parser = Parser(Language(tree_sitter_sql.language()))
    print(json.dumps({
        'postgresql': get_postgresql_version(),
        'pglast': version('pglast'),
        'tree-sitter': version('tree-sitter'),
        'tree-sitter-sql': version('tree-sitter-sql'),
    }))
    for case in fixtures:
        source = case['source']
        try:
            parsed = parse_sql(source)
            actual = payloads(parsed)
            if case.get('implicitResult'):
                function, = parsed
                assert isinstance(function.stmt, ast.CreateFunctionStmt)
                assert function.stmt.returnType is None
            if case.get('proceduralReturn'):
                function, = parse_plpgsql(source)
                block = function['PLpgSQL_function']['action']['PLpgSQL_stmt_block']
                statement, = block['body']
                returned = statement['PLpgSQL_stmt_return']
                assert ('expr' in returned) == (case['proceduralReturn'] == 'valued')
        except ParseError:
            actual = None
        stock = not parser.parse(source.encode('utf-8')).root_node.has_error
        print(json.dumps({
            'fixture': case['feature'],
            'postgresql': actual is not None,
            'payloads': actual,
            'stock': stock,
        }, ensure_ascii=False))
        assert actual == case['contents'], case['feature']
        assert stock == case.get('stock', actual is not None), case['feature']


if __name__ == '__main__':
    main()
