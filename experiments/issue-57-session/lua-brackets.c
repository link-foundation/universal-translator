// Compile against the pinned tree-sitter-lua src/ directory and its headers:
// cc -std=c11 -Ipath/to/tree-sitter-lua/src lua-brackets.c -o lua-brackets
// Exercise the real scanner with a minimal ASCII lexer. No generated parser.
#include <string.h>
#include "scanner.c"

static const char *input;

static void next_character(TSLexer *lexer, bool skip) {
    (void)skip;
    lexer->lookahead = (unsigned char)*++input;
}

static void mark(TSLexer *lexer) {
    (void)lexer;
}

static bool scan(void *state, const char *text, enum TokenType token) {
    bool valid[6] = {false};
    valid[token] = true;
    input = text;
    TSLexer lexer = {
        .lookahead = (unsigned char)*input, .advance = next_character, .mark_end = mark
    };
    return tree_sitter_lua_external_scanner_scan(state, &lexer, valid)
        && lexer.result_symbol == token;
}

int main(void) {
    int errors = 0;
    for (size_t count = 255; count <= 257; ++count) {
        char opener[260] = "[";
        memset(opener + 1, '=', count);
        opener[count + 1] = '[';
        void *state = tree_sitter_lua_external_scanner_create();
        if (!scan(state, opener, BLOCK_STRING_START)) return 2;
        bool accepted = scan(state, "]]", BLOCK_STRING_END);
        printf("%zu equals signs in opening delimiter, 0 in closing delimiter: %s\n",
               count, accepted ? "accepted" : "rejected");
        if (accepted) ++errors;
        tree_sitter_lua_external_scanner_destroy(state);
    }
    return errors != 0;
}
