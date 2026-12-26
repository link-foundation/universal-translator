include("common_library.jl")

function main()
    stack = stack_create()
    stack_push(stack, 1)
    stack_push(stack, 2)
    println(stack_peek(stack))
    println(stack_pop(stack))
    println(stack_pop(stack))
    println(stack_size(stack))
end

main()
