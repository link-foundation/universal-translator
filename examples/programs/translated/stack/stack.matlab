1;
source(fullfile(fileparts(mfilename('fullpath')),'common_library.m'));

stack = stack_create();
stack_push(stack, 1);
stack_push(stack, 2);
fprintf('%d\n', stack_peek(stack));
fprintf('%d\n', stack_pop(stack));
fprintf('%d\n', stack_pop(stack));
fprintf('%d\n', stack_size(stack));
