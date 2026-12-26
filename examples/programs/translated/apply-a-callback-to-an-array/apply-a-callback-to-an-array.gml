function ut_fn_apply(ut_fn_env, ut_fn_arg) {
    if (ut_map_get(ut_fn_env, "tag") == 0) {
        return ut_fn_eval0(ut_fn_env, ut_fn_arg);
    }
    return 0;
}

function ut_fn_make0() {
    var ut_fn_env = ut_map_create();
    ut_map_set(ut_fn_env, "tag", 0);
    return ut_fn_env;
}

function ut_fn_eval0(ut_fn_env, value) {
    return value * 3;
}

function apply_to_each(callback) {
    var values = [1, 2, 3];
    for (var index = 0; index < array_length(values); index += 1) {
        var value = values[index];
        show_debug_message(ut_fn_apply(callback, value));
    }
}

apply_to_each(ut_fn_make0());
