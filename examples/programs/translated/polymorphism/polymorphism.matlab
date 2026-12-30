1;
source(fullfile(fileparts(mfilename('fullpath')),'common_library.m'));

function result = ut_obj_new537175617265(side)
    ut_obj_self = map_create();
    map_set(ut_obj_self, 'tag', 0);
    map_set(ut_obj_self, '.side', side);
    result = ut_obj_self;
    return;
end

function result = ut_obj_body0r61726561(ut_obj_self)
    result = map_get(ut_obj_self, '.side') * map_get(ut_obj_self, '.side');
    return;
end

function result = ut_obj_new52656374616e676c65(width, height)
    ut_obj_self = map_create();
    map_set(ut_obj_self, 'tag', 1);
    map_set(ut_obj_self, '.width', width);
    map_set(ut_obj_self, '.height', height);
    result = ut_obj_self;
    return;
end

function result = ut_obj_body1r61726561(ut_obj_self)
    result = map_get(ut_obj_self, '.width') * map_get(ut_obj_self, '.height');
    return;
end

function result = ut_obj_call61726561(ut_obj_self)
    if map_get(ut_obj_self, 'tag') == 0
        result = ut_obj_body0r61726561(ut_obj_self);
        return;
    end
    if map_get(ut_obj_self, 'tag') == 1
        result = ut_obj_body1r61726561(ut_obj_self);
        return;
    end
    result = map_get(ut_obj_self, 'missing method');
    return;
end

function show_area(shape)
    fprintf('%d\n', ut_obj_call61726561(shape));
end

show_area(ut_obj_new537175617265(4));
show_area(ut_obj_new52656374616e676c65(4, 5));
