# Read and print one line supplied on standard input.

include("common_library.jl")

function main()
    line = read_line()
    println(line)
end

main()
