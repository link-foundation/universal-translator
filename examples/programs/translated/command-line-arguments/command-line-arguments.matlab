% Print each command-line argument in order.

1;
source(fullfile(fileparts(mfilename('fullpath')),'common_library.m'));

arguments_list = process_arguments(false);
for argument = builtin('reshape', arguments_list, 1, [])
    argument = argument{1};
    fprintf('%s\n', argument);
end
