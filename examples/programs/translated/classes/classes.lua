local common_library = require("common_library")

local function ut_obj_new436f756e746572(value)
    local ut_obj_self = common_library.map_create()
    common_library.map_set(ut_obj_self, "tag", 0)
    common_library.map_set(ut_obj_self, ".value", value)
    return ut_obj_self
end

local function ut_obj_body0v696e637265617365(ut_obj_self, amount)
    common_library.map_set(ut_obj_self, ".value", (common_library.map_get(ut_obj_self, ".value") + amount))
    return 0
end

local function ut_obj_body0r72656164(ut_obj_self)
    return common_library.map_get(ut_obj_self, ".value")
end

local function ut_obj_call696e637265617365(ut_obj_self, ut_obj_arg1)
    if common_library.map_get(ut_obj_self, "tag") == 0 then
        return ut_obj_body0v696e637265617365(ut_obj_self, ut_obj_arg1)
    end
    return common_library.map_get(ut_obj_self, "missing method")
end

local function ut_obj_call72656164(ut_obj_self)
    if common_library.map_get(ut_obj_self, "tag") == 0 then
        return ut_obj_body0r72656164(ut_obj_self)
    end
    return common_library.map_get(ut_obj_self, "missing method")
end

local first = ut_obj_new436f756e746572(3)
local second = ut_obj_new436f756e746572(7)
ut_obj_call696e637265617365(first, 2)
print(ut_obj_call72656164(first))
print(ut_obj_call72656164(second))
