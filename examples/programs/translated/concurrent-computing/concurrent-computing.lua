local common_library = require("common_library")

local function count()
    return 6 * 7
end

local function double()
    return 2 * 11
end

local function start_count()
    return common_library.thread_start(count)
end

local function collect(worker)
    return common_library.thread_join(worker)
end

local first = start_count()
local second = common_library.thread_start(double)
print(collect(first))
print(common_library.thread_join(second))
