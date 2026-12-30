/* Immutable unary integer closures. */
#include <stdarg.h>
#include <stdint.h>
#include <stdlib.h>

typedef struct ut_fn_node *ut_fn;
typedef int (*ut_fn_eval)(ut_fn, int);
struct ut_fn_node {
  ut_fn next;
  ut_fn_eval eval;
  int (*named)(int);
  int value;
  ut_fn slots[];
};

static ut_fn ut_fn_head;

static void ut_fn_cleanup(void) {
  while (ut_fn_head) {
    ut_fn item = ut_fn_head;
    ut_fn_head = item->next;
    free(item);
  }
}

static ut_fn ut_fn_bind(ut_fn_eval eval, int n, ...) {
  if (n < 0 || (size_t)n > (SIZE_MAX - sizeof(struct ut_fn_node)) / sizeof(ut_fn)) abort();
  ut_fn item = malloc(sizeof(*item) + (size_t)n * sizeof(ut_fn));
  if (!item || (!ut_fn_head && atexit(ut_fn_cleanup))) abort();
  item->next = ut_fn_head;
  ut_fn_head = item;
  item->eval = eval;
  item->named = NULL;
  va_list args;
  va_start(args, n);
  for (int i = 0; i < n; ++i) item->slots[i] = va_arg(args, ut_fn);
  va_end(args);
  return item;
}

#ifdef __GNUC__
__attribute__((unused))
#endif
static inline ut_fn ut_fn_named(int (*fn)(int)) {
  ut_fn item = ut_fn_bind(NULL, 0);
  item->named = fn;
  return item;
}

#ifdef __GNUC__
__attribute__((unused))
#endif
static inline ut_fn ut_fn_box(int value) {
  ut_fn item = ut_fn_bind(NULL, 0);
  item->value = value;
  return item;
}

#ifdef __GNUC__
__attribute__((unused))
#endif
static inline ut_fn ut_fn_at(ut_fn env, int i) { return env->slots[i]; }
#ifdef __GNUC__
__attribute__((unused))
#endif
static inline int ut_fn_value(ut_fn env, int i) { return env->slots[i]->value; }
#ifdef __GNUC__
__attribute__((unused))
#endif
static inline int ut_fn_apply(ut_fn fn, int x) {
  return fn->named ? fn->named(x) : fn->eval(fn, x);
}

#include <stdio.h>

int ut_fn_eval0(ut_fn ut_fn_env, int value) {
    return ut_fn_apply(ut_fn_at(ut_fn_env, 1), ut_fn_apply(ut_fn_at(ut_fn_env, 0), value));
}

int square(int value) {
    return value * value;
}

int add_one(int value) {
    return value + 1;
}

ut_fn compose(ut_fn outer, ut_fn inner) {
    return ut_fn_bind(ut_fn_eval0, 2, inner, outer);
}

int main(void) {
    ut_fn square_after_add = compose(ut_fn_named(square), ut_fn_named(add_one));
    ut_fn add_after_square = compose(ut_fn_named(add_one), ut_fn_named(square));
    printf("%d\n", ut_fn_apply(square_after_add, 4));
    printf("%d\n", ut_fn_apply(add_after_square, 4));
    printf("%d\n", ut_fn_apply(compose(square_after_add, add_after_square), 2));
}
