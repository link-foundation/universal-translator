function ut_fn_apply(ut_fn_env, ut_fn_arg) {
    if (ut_map_get(ut_fn_env, "tag") == 0) {
        return ut_fn_eval0(ut_fn_env, ut_fn_arg);
    }
    if (ut_map_get(ut_fn_env, "tag") == 1) {
        return double(ut_fn_arg);
    }
    return 0;
}

function ut_fn_make0() {
    var ut_fn_env = ut_map_create();
    ut_map_set(ut_fn_env, "tag", 0);
    return ut_fn_env;
}

function ut_fn_make1() {
    var ut_fn_env = ut_map_create();
    ut_map_set(ut_fn_env, "tag", 1);
    return ut_fn_env;
}

function ut_fn_eval0(ut_fn_env, value) {
    return value + 3;
}

function double(value) {
    return value * 2;
}

function apply_twice(callback, value) {
    return ut_fn_apply(callback, ut_fn_apply(callback, value));
}

var operation = ut_fn_make1();
show_debug_message(apply_twice(operation, 7));
show_debug_message(apply_twice(ut_fn_make0(), 7));
