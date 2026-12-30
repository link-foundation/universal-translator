include("common_library.jl")

function main()
    queue = queue_create()
    queue_enqueue(queue, 1)
    queue_enqueue(queue, 2)
    println(queue_peek(queue))
    println(queue_dequeue(queue))
    println(queue_dequeue(queue))
    println(queue_size(queue))
end

main()
