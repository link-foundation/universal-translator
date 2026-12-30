// A standalone script has no game event loop to collect expired local arrays.
function replace_items(count) {
    var saved = [11, 31];
    var current = [0];
    for (var i = 1; i <= count; i += 1) {
        current = [i, saved[0]];
    }
    show_debug_message(ogm_garbage_collector_count() < 8195);
    return current[0] + current[1] + saved[1];
}
show_debug_message(replace_items(20000));
