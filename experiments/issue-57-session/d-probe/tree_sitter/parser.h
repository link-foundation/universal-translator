// Minimal test double. Only used when compiling d-scanner-reference.c.
#include <stdbool.h>
typedef struct TSLexer TSLexer;
struct TSLexer {
  int lookahead, result_symbol;
  void (*advance)(TSLexer *, bool);
  void (*mark_end)(TSLexer *);
  unsigned (*get_column)(TSLexer *);
  bool (*eof)(const TSLexer *);
};
