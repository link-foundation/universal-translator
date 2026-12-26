// Standard-output operations of the common library for GameMaker Language.
// show_debug_message always ends the line, so text waits in a buffer until
// the line ends.
global.common_library_line = "";

function print_line(text) {
  show_debug_message(global.common_library_line + text);
  global.common_library_line = "";
}

function write_text(text) {
  global.common_library_line += text;
}

function write_integer(integer) {
  global.common_library_line += string(integer);
}

function end_line() {
  show_debug_message(global.common_library_line);
  global.common_library_line = "";
}

// Data structure IDs are shared when a receiver is passed to a function.
function ut_map_create() {
  return ds_map_create();
}

function ut_map_set(items, key, value) {
  if (ds_map_exists(items, key)) {
    ds_map_replace(items, key, value);
  } else {
    ds_map_add(items, key, value);
  }
}

function ut_map_get(items, key) {
  if (!ds_map_exists(items, key)) show_error("missing map key", true);
  return ds_map_find_value(items, key);
}

function ut_map_has(items, key) {
  return ds_map_exists(items, key);
}

function ut_map_size(items) {
  return ds_map_size(items);
}

function ut_map_keys(items) {
  var count = ds_map_size(items);
  var names = array_create(count, "");
  if (count == 0) return names;
  var key = ds_map_find_first(items);
  for (var i = 0; i < count; i += 1) {
    var j = i;
    while (j > 0) {
      if (names[j - 1] <= key) break;
      names[j] = names[j - 1];
      j -= 1;
    }
    names[j] = key;
    if (i + 1 < count) key = ds_map_find_next(items, key);
  }
  return names;
}

function ut_stack_create() {
  return ds_stack_create();
}

function ut_stack_size(items) {
  return ds_stack_size(items);
}

function ut_stack_push(items, value) {
  ds_stack_push(items, value);
}

function ut_stack_peek(items) {
  if (ds_stack_empty(items)) show_error("empty stack", true);
  return ds_stack_top(items);
}

function ut_stack_pop(items) {
  if (ds_stack_empty(items)) show_error("empty stack", true);
  return ds_stack_pop(items);
}

function ut_queue_create() {
  return ds_queue_create();
}

function ut_queue_size(items) {
  return ds_queue_size(items);
}

function ut_queue_enqueue(items, value) {
  ds_queue_enqueue(items, value);
}

function ut_queue_peek(items) {
  if (ds_queue_empty(items)) show_error("empty queue", true);
  return ds_queue_head(items);
}

function ut_queue_dequeue(items) {
  if (ds_queue_empty(items)) show_error("empty queue", true);
  return ds_queue_dequeue(items);
}
