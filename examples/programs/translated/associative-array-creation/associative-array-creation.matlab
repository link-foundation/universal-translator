1;
source(fullfile(fileparts(mfilename('fullpath')),'common_library.m'));

colors = map_create();
map_set(colors, 'blue', 2);
map_set(colors, 'red', 1);
map_set(colors, 'blue', 3);
fprintf('%d\n', map_size(colors));
fprintf('%d\n', map_get(colors, 'blue'));
