# Print each line of a UTF-8 file.

include("common_library.jl")

function main()
    lines = read_file_lines("input.txt")
    for line in lines
        println(line)
    end
end

main()
