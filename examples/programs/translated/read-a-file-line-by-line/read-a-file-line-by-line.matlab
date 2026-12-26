% Print each line of a UTF-8 file.

1;
source(fullfile(fileparts(mfilename('fullpath')),'common_library.m'));

lines = read_file_lines('input.txt');
for line = builtin('reshape', lines, 1, [])
    line = line{1};
    fprintf('%s\n', line);
end
