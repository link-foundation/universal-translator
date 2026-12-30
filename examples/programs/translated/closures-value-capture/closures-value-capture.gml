function ut_fn_apply(ut_fn_env, ut_fn_arg) {
    if (ut_map_get(ut_fn_env, "tag") == 0) {
        return ut_fn_eval0(ut_fn_env, ut_fn_arg);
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

function ut_fn_eval0(ut_fn_env, value) {
    return value + ut_map_get(ut_fn_env, "0") * ut_map_get(ut_fn_env, "1");
}

function make_adder(offset) {
    var scale = 2;
    var add = ut_fn_make0(offset, scale);
    return add;
}

var add_six = make_adder(3);
var add_ten = make_adder(5);
show_debug_message(ut_fn_apply(add_six, 10));
show_debug_message(ut_fn_apply(add_ten, 10));
show_debug_message(ut_fn_apply(add_six, 20));
