// Compare lexical boundaries with the pinned external scanner, independently
// of the Links importer. The test only needs ASCII and the public callbacks.
// cc -I CACHE/d -I experiments/issue-57-session/d-probe d-scanner-reference.c
#include "scanner.c"

static const char *input;
static unsigned cursor, marked;

static void advance(TSLexer *lexer, bool skip) {
  (void) skip;
  assert(input[cursor]);
  lexer->lookahead = input[++cursor];
}

static void mark(TSLexer *lexer) {
  (void) lexer;
  marked = cursor;
}

static unsigned column(TSLexer *lexer) {
  (void) lexer;
  return cursor;
}

static bool at_end(const TSLexer *lexer) {
  return lexer->lookahead == 0;
}

static void probe(const char *text, int token) {
  input = text;
  cursor = marked = 0;
  TSLexer lexer = {
    .lookahead = input[0], .advance = advance, .mark_end = mark,
    .get_column = column, .eof = at_end
  };
  bool valid[ERROR + 1] = {false};
  valid[token] = true;
  bool accepted = tree_sitter_d_external_scanner_scan(NULL, &lexer, valid);
  printf("%s accepted=%d marked=%u length=%zu\n", text, accepted, marked, strlen(text));
}

int main(void) {
  probe("0b101", L_INT);
  probe("0b102", L_INT);
  probe("!is", NOT_IS);
  probe("!isfoo", NOT_IS);
  probe("q\"(x)\"", L_STRING);
  probe("q\"()\"", L_STRING);
  probe("q\"/x/\"", L_STRING);
  probe("q\"//\"", L_STRING);
}
