var colors = ut_map_create();
ut_map_set(colors, "blue", 2);
ut_map_set(colors, "red", 1);
ut_map_set(colors, "blue", 3);
show_debug_message(ut_map_size(colors));
show_debug_message(ut_map_get(colors, "blue"));
