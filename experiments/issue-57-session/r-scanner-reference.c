// Compare opener boundaries with tree-sitter-r without invoking its parser.
// Compile with -I CACHE/r -I experiments/issue-57-session/r-probe.
#include <assert.h>
#include <stdio.h>
#include "scanner.c"

static const char *input;

static void advance(TSLexer *lexer, bool skip) {
  (void) skip;
  assert(*input);
  lexer->lookahead = *++input;
}

static void mark(TSLexer *lexer) {
  assert(lexer->lookahead == 0);
}

static bool probe(unsigned width, char bracket) {
  char opener[260] = {'r', '"'};
  assert(width <= 256);
  memset(opener + 2, '-', width);
  opener[2 + width] = bracket;
  input = opener;
  TSLexer lexer = {.lookahead = *input, .advance = advance, .mark_end = mark};
  RawStringState state;
  bool accepted = scan_raw_string_open(&lexer, &state);
  printf("bracket=%c width=%u accepted=%d\n", bracket, width, accepted);
  return accepted;
}

int main(void) {
  probe(0, '|');
  probe(1, '(');
  probe(255, '(');
  probe(256, '(');
}
