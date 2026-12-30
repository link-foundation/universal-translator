// Universal Translator I/O operation: ut_thread_start
global.ut_thread_start_start = external_define("./ut_gml_system.so", "ut_gml_start", dll_cdecl, ty_real, 0);
global.ut_thread_start_finish = external_define("./ut_gml_system.so", "ut_gml_finish", dll_cdecl, ty_real, 1, ty_real);
function ut_thread_start(worker) {
    var child = external_call(global.ut_thread_start_start);
    if (child == 0) {
        external_call(global.ut_thread_start_finish, worker());
    }
    return child;
}

// Universal Translator I/O operation: ut_thread_join
global.ut_thread_join_join = external_define("./ut_gml_system.so", "ut_gml_join", dll_cdecl, ty_real, 1, ty_real);
function ut_thread_join(child) {
    return external_call(global.ut_thread_join_join, child);
}

function count() {
    return 6 * 7;
}

function double() {
    return 2 * 11;
}

function start_count() {
    return ut_thread_start(count);
}

function collect(worker) {
    return ut_thread_join(worker);
}

var first = start_count();
var second = ut_thread_start(double);
show_debug_message(collect(first));
show_debug_message(ut_thread_join(second));
