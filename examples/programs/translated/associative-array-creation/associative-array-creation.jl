include("common_library.jl")

function main()
    colors = map_create()
    map_set(colors, "blue", 2)
    map_set(colors, "red", 1)
    map_set(colors, "blue", 3)
    println(map_size(colors))
    println(map_get(colors, "blue"))
end

main()
