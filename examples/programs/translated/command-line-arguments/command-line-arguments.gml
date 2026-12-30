// Print each command-line argument in order.

// Universal Translator I/O operation: ut_process_arguments
function ut_process_arguments(include_program) {
    var first = 1;
    if (include_program) first = 0;
    var count = parameter_count();
    var args = array_create(count - first);
    for (var i = first; i < count; i++) {
        args[i - first] = parameter_string(i);
    }
    return args;
}

var arguments_list = ut_process_arguments(false);
for (var index = 0; index < array_length(arguments_list); index += 1) {
    var argument = arguments_list[index];
    show_debug_message(argument);
}
