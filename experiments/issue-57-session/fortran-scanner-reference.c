// cc -I CACHE/fortran -I experiments/issue-57-session/r-probe fortran-scanner-reference.c
// Only ASCII spelling and token end offsets are relevant to these probes.
#include <assert.h>
#include <stdio.h>
#define ts_calloc calloc
#include "scanner.c"

static const char *input;
static unsigned cursor, marked;

static void next_character(TSLexer *lexer, bool skip) {
  (void) skip;
  assert(input[cursor]);
  lexer->lookahead = input[++cursor];
}

static void record_end(TSLexer *lexer) {
  (void) lexer;
  marked = cursor;
}

static bool at_end(const TSLexer *lexer) {
  return lexer->lookahead == 0;
}

static void probe(const char *text) {
  input = text;
  cursor = marked = 0;
  TSLexer lexer = {
    .lookahead = input[0], .advance = next_character,
    .mark_end = record_end, .eof = at_end
  };
  bool valid[STRING_LITERAL_END + 1] = {false};
  valid[BOZ_LITERAL] = valid[INTEGER_LITERAL] = valid[FLOAT_LITERAL] = true;
  void *state = tree_sitter_fortran_external_scanner_create();
  bool accepted = tree_sitter_fortran_external_scanner_scan(state, &lexer, valid);
  tree_sitter_fortran_external_scanner_destroy(state);
  printf("%s accepted=%d marked=%u length=%zu\n", text, accepted, marked, strlen(text));
}

int main(void) {
  probe("B'101'");
  probe("B'2'");
  probe("O'8'");
  probe("Z'ff'");
  probe("Z'G'");
  probe("'FF'Z");
  probe("'11'B");
  probe("2e+");
  probe("2e-");
  probe("2e+3");
  probe("2e");
  probe("1.eq.2");
}
