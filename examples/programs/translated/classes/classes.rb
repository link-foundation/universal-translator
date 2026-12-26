require_relative "common_library"

def ut_obj_new436f756e746572(value)
    ut_obj_self = map_create()
    map_set(ut_obj_self, "tag", 0)
    map_set(ut_obj_self, ".value", value)
    return ut_obj_self
end

def ut_obj_body0v696e637265617365(ut_obj_self, amount)
    map_set(ut_obj_self, ".value", (map_get(ut_obj_self, ".value") + amount))
    return 0
end

def ut_obj_body0r72656164(ut_obj_self)
    return map_get(ut_obj_self, ".value")
end

def ut_obj_call696e637265617365(ut_obj_self, ut_obj_arg1)
    if map_get(ut_obj_self, "tag") == 0
        return ut_obj_body0v696e637265617365(ut_obj_self, ut_obj_arg1)
    end
    return map_get(ut_obj_self, "missing method")
end

def ut_obj_call72656164(ut_obj_self)
    if map_get(ut_obj_self, "tag") == 0
        return ut_obj_body0r72656164(ut_obj_self)
    end
    return map_get(ut_obj_self, "missing method")
end

first = ut_obj_new436f756e746572(3)
second = ut_obj_new436f756e746572(7)
ut_obj_call696e637265617365(first, 2)
puts ut_obj_call72656164(first)
puts ut_obj_call72656164(second)
