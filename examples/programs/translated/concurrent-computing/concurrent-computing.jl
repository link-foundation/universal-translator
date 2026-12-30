include("common_library.jl")

function count()
    return 6 * 7
end

function double()
    return 2 * 11
end

function start_count()
    return thread_start(count)
end

function collect(worker)
    return thread_join(worker)
end

function main()
    first = start_count()
    second = thread_start(double)
    println(collect(first))
    println(thread_join(second))
end

main()
