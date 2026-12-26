include("common_library.jl")

function ut_obj_new537175617265(side)
    ut_obj_self = map_create()
    map_set(ut_obj_self, "tag", 0)
    map_set(ut_obj_self, ".side", side)
    return ut_obj_self
end

function ut_obj_body0r61726561(ut_obj_self)
    return map_get(ut_obj_self, ".side") * map_get(ut_obj_self, ".side")
end

function ut_obj_new52656374616e676c65(width, height)
    ut_obj_self = map_create()
    map_set(ut_obj_self, "tag", 1)
    map_set(ut_obj_self, ".width", width)
    map_set(ut_obj_self, ".height", height)
    return ut_obj_self
end

function ut_obj_body1r61726561(ut_obj_self)
    return map_get(ut_obj_self, ".width") * map_get(ut_obj_self, ".height")
end

function ut_obj_call61726561(ut_obj_self)
    if map_get(ut_obj_self, "tag") == 0
        return ut_obj_body0r61726561(ut_obj_self)
    end
    if map_get(ut_obj_self, "tag") == 1
        return ut_obj_body1r61726561(ut_obj_self)
    end
    return map_get(ut_obj_self, "missing method")
end

function show_area(shape)
    println(ut_obj_call61726561(shape))
end

function main()
    show_area(ut_obj_new537175617265(4))
    show_area(ut_obj_new52656374616e676c65(4, 5))
end

main()
