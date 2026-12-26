1;
source(fullfile(fileparts(mfilename('fullpath')),'common_library.m'));

queue = queue_create();
queue_enqueue(queue, 1);
queue_enqueue(queue, 2);
fprintf('%d\n', queue_peek(queue));
fprintf('%d\n', queue_dequeue(queue));
fprintf('%d\n', queue_dequeue(queue));
fprintf('%d\n', queue_size(queue));
