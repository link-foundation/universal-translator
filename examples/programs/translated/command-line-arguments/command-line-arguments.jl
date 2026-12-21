# Print each command-line argument in order.

include("common_library.jl")

function main()
    arguments_list = process_arguments(false)
    for argument in arguments_list
        println(argument)
    end
end

main()
