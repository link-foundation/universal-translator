1;
source(fullfile(fileparts(mfilename('fullpath')),'common_library.m'));

function result = ut_obj_new436f756e746572(value)
    ut_obj_self = map_create();
    map_set(ut_obj_self, 'tag', 0);
    map_set(ut_obj_self, '.value', value);
    result = ut_obj_self;
    return;
end

function result = ut_obj_body0v696e637265617365(ut_obj_self, amount)
    map_set(ut_obj_self, '.value', (map_get(ut_obj_self, '.value') + amount));
    result = 0;
    return;
end

function result = ut_obj_body0r72656164(ut_obj_self)
    result = map_get(ut_obj_self, '.value');
    return;
end

function result = ut_obj_call696e637265617365(ut_obj_self, ut_obj_arg1)
    if map_get(ut_obj_self, 'tag') == 0
        result = ut_obj_body0v696e637265617365(ut_obj_self, ut_obj_arg1);
        return;
    end
    result = map_get(ut_obj_self, 'missing method');
    return;
end

function result = ut_obj_call72656164(ut_obj_self)
    if map_get(ut_obj_self, 'tag') == 0
        result = ut_obj_body0r72656164(ut_obj_self);
        return;
    end
    result = map_get(ut_obj_self, 'missing method');
    return;
end

first = ut_obj_new436f756e746572(3);
second = ut_obj_new436f756e746572(7);
ut_obj_call696e637265617365(first, 2);
fprintf('%d\n', ut_obj_call72656164(first));
fprintf('%d\n', ut_obj_call72656164(second));
