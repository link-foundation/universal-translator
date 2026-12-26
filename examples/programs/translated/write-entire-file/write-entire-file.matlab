% Copy the entire input file to a new file without changing its bytes.

1;
source(fullfile(fileparts(mfilename('fullpath')),'common_library.m'));

contents = read_file('input.txt');
write_file('output.txt', contents);
