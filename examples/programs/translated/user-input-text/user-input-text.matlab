% Read and print one line supplied on standard input.

1;
source(fullfile(fileparts(mfilename('fullpath')),'common_library.m'));

line = read_line();
fprintf('%s\n', line);
