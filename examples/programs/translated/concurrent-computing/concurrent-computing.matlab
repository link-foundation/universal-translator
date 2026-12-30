1;
source(fullfile(fileparts(mfilename('fullpath')),'common_library.m'));

function result = count()
    result = 6 * 7;
    return;
end

function result = double()
    result = 2 * 11;
    return;
end

function result = start_count()
    result = thread_start(@count);
    return;
end

function result = collect(worker)
    result = thread_join(worker);
    return;
end

first = start_count();
second = thread_start(@double);
fprintf('%d\n', collect(first));
fprintf('%d\n', thread_join(second));
