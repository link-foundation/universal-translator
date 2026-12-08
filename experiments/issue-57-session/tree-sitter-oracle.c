#include <stdio.h>
#include <tree_sitter/api.h>

#ifndef TREE_SITTER_LANGUAGE
#define TREE_SITTER_LANGUAGE tree_sitter_go
#endif

const TSLanguage *TREE_SITTER_LANGUAGE(void);

int main(void) {
    char source[8193];
    size_t size = fread(source, 1, sizeof source, stdin);
    if (ferror(stdin) || size == sizeof source) return 2;
    TSParser *parser = ts_parser_new();
    if (!ts_parser_set_language(parser, TREE_SITTER_LANGUAGE())) {
        ts_parser_delete(parser);
        return 2;
    }
    TSTree *tree = ts_parser_parse_string(parser, NULL, source, (uint32_t)size);
    int status = tree ? (int)ts_node_has_error(ts_tree_root_node(tree)) : 2;
    if (tree) ts_tree_delete(tree);
    ts_parser_delete(parser);
    return status;
}
