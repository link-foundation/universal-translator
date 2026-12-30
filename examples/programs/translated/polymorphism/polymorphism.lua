local common_library = require("common_library")

local function ut_obj_new537175617265(side)
    local ut_obj_self = common_library.map_create()
    common_library.map_set(ut_obj_self, "tag", 0)
    common_library.map_set(ut_obj_self, ".side", side)
    return ut_obj_self
end

local function ut_obj_body0r61726561(ut_obj_self)
    return common_library.map_get(ut_obj_self, ".side") * common_library.map_get(ut_obj_self, ".side")
end

local function ut_obj_new52656374616e676c65(width, height)
    local ut_obj_self = common_library.map_create()
    common_library.map_set(ut_obj_self, "tag", 1)
    common_library.map_set(ut_obj_self, ".width", width)
    common_library.map_set(ut_obj_self, ".height", height)
    return ut_obj_self
end

local function ut_obj_body1r61726561(ut_obj_self)
    return common_library.map_get(ut_obj_self, ".width") * common_library.map_get(ut_obj_self, ".height")
end

local function ut_obj_call61726561(ut_obj_self)
    if common_library.map_get(ut_obj_self, "tag") == 0 then
        return ut_obj_body0r61726561(ut_obj_self)
    end
    if common_library.map_get(ut_obj_self, "tag") == 1 then
        return ut_obj_body1r61726561(ut_obj_self)
    end
    return common_library.map_get(ut_obj_self, "missing method")
end

local function show_area(shape)
    print(ut_obj_call61726561(shape))
end

show_area(ut_obj_new537175617265(4))
show_area(ut_obj_new52656374616e676c65(4, 5))
