# Standard-output and binary file operations of the common library for Julia.

print_line(text) = print(text, "\n")

write_text(text) = print(text)

write_integer(integer) = print(integer)

end_line() = print("\n")

read_line() = readline(stdin)

read_file_bytes(path) = Int.(read(path))

function write_file_bytes(path, contents)
    bytes = UInt8[UInt8(value) for value in contents]
    write(path, bytes)
    return nothing
end
