function ut_fn_apply(ut_fn_env, ut_fn_arg) {
    if (ut_map_get(ut_fn_env, "tag") == 0) {
        return ut_fn_eval0(ut_fn_env, ut_fn_arg);
    }
    if (ut_map_get(ut_fn_env, "tag") == 1) {
        return square(ut_fn_arg);
    }
    if (ut_map_get(ut_fn_env, "tag") == 2) {
        return add_one(ut_fn_arg);
    }
    return 0;
}

function ut_fn_make0(ut_fn_slot0, ut_fn_slot1) {
    var ut_fn_env = ut_map_create();
    ut_map_set(ut_fn_env, "tag", 0);
    ut_map_set(ut_fn_env, "0", ut_fn_slot0);
    ut_map_set(ut_fn_env, "1", ut_fn_slot1);
    return ut_fn_env;
}

function ut_fn_make1() {
    var ut_fn_env = ut_map_create();
    ut_map_set(ut_fn_env, "tag", 1);
    return ut_fn_env;
}

function ut_fn_make2() {
    var ut_fn_env = ut_map_create();
    ut_map_set(ut_fn_env, "tag", 2);
    return ut_fn_env;
}

function ut_fn_eval0(ut_fn_env, value) {
    return ut_fn_apply(ut_map_get(ut_fn_env, "1"), ut_fn_apply(ut_map_get(ut_fn_env, "0"), value));
}

function square(value) {
    return value * value;
}

function add_one(value) {
    return value + 1;
}

function compose(outer, inner) {
    return ut_fn_make0(inner, outer);
}

var square_after_add = compose(ut_fn_make1(), ut_fn_make2());
var add_after_square = compose(ut_fn_make2(), ut_fn_make1());
show_debug_message(ut_fn_apply(square_after_add, 4));
show_debug_message(ut_fn_apply(add_after_square, 4));
show_debug_message(ut_fn_apply(compose(square_after_add, add_after_square), 2));
