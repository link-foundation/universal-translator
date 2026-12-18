"""Compare query forms with SQLite and the upstream parser."""
import sqlite3

import tree_sitter_sql
from tree_sitter import Language, Parser

parser = Parser(Language(tree_sitter_sql.language()))
db = sqlite3.connect(':memory:')
for sql in [
    'VALUES (1), (2);',
    'WITH RECURSIVE n(i) AS (VALUES (1) UNION ALL SELECT i+1 FROM n WHERE i<3) SELECT i FROM n;',
    'SELECT 1 WHERE 1 < 2;',
    'SELECT 1 FROM (SELECT 1) AS t WHERE 1 < 2;',
]:
    tree = parser.parse(sql.encode())
    print(sql, db.execute(sql).fetchall(), tree.root_node.has_error, tree.root_node)
