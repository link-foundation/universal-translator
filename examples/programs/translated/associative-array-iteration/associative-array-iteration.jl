include("common_library.jl")

function main()
    colors = map_create()
    map_set(colors, "red", 3)
    map_set(colors, "blue", 2)
    map_set(colors, "amber", 1)
    keys = map_keys(colors)
    for key in keys
        println("$(key) $(map_get(colors, key))")
    end
end

main()
