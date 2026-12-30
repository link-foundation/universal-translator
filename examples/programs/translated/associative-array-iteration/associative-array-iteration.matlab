1;
source(fullfile(fileparts(mfilename('fullpath')),'common_library.m'));

colors = map_create();
map_set(colors, 'red', 3);
map_set(colors, 'blue', 2);
map_set(colors, 'amber', 1);
keys = map_keys(colors);
for key = builtin('reshape', keys, 1, [])
    key = key{1};
    fprintf('%s %d\n', key, map_get(colors, key));
end
