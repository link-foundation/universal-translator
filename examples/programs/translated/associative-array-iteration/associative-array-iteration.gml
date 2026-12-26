var colors = ut_map_create();
ut_map_set(colors, "red", 3);
ut_map_set(colors, "blue", 2);
ut_map_set(colors, "amber", 1);
var keys = ut_map_keys(colors);
for (var index = 0; index < array_length(keys); index += 1) {
    var key = keys[index];
    show_debug_message(key + " " + string(ut_map_get(colors, key)));
}
