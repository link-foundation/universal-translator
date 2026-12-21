var literal = [];
show_debug_message(array_length_1d(literal));

var default_fill = array_create(0);
show_debug_message(array_length_1d(default_fill));

var sized = array_create(0, 7);
show_debug_message(array_length_1d(sized));

sized[0] = 4;
show_debug_message(array_length_1d(sized));
show_debug_message(sized[0]);
