# Standard streams, arguments and files for Julia.

print_line(text) = print(text, "\n")

write_text(text) = print(text)

write_integer(integer) = print(integer)

end_line() = print("\n")

# Julia's String and Char can hold invalid UTF-8. Reject it at text boundaries.
function checked_text(value)
    isvalid(value) || throw(ArgumentError("Invalid UTF-8"))
    return value
end

read_character() = eof(stdin) ? "" : string(checked_text(read(stdin, Char)))
read_line() = checked_text(readline(stdin))
read_file(path) = checked_text(read(path, String))
read_file_lines(path) = checked_text.(readlines(path))

function write_file(path, contents)
    write(path, contents)
    return nothing
end

function append_file(path, contents)
    open(path, "a") do io
        write(io, contents)
    end
    return nothing
end

process_arguments(include_program) = include_program ? [PROGRAM_FILE; ARGS] : copy(ARGS)

is_file(path) = isfile(path)
is_directory(path) = isdir(path)
is_symlink(path) = islink(path)
real_path(path) = checked_text(realpath(path))
list_directory(path) = checked_text.(readdir(path))
function file_size(path)
    info = stat(path)
    ispath(info) || throw(ArgumentError("Missing file"))
    return filesize(info)
end

function make_directory(path)
    try
        mkdir(path)
    catch e
        e isa Base.IOError && e.code == Base.UV_EEXIST && isdir(path) || rethrow()
    end
    return nothing
end

# Keep unlink and rmdir distinct. Avoid rename's copy-and-delete fallback.
remove_file(path) = Base.Filesystem.unlink(path)
function remove_directory(path)
    if Sys.isunix()
        Base.systemerror("rmdir", ccall(:rmdir, Cint, (Cstring,), path) != 0)
    else
        isdir(path) && !islink(path) || throw(ArgumentError("Expected a directory"))
        rm(path)
    end
    return nothing
end

function rename_path(path, destination)
    code = ccall(:jl_fs_rename, Int32, (Cstring, Cstring), path, destination)
    code < 0 && Base.uv_error("rename", code)
    return nothing
end

function try_truncate_file(path, size)
    size isa Integer && 0 <= size <= 9007199254740991 || return false
    fs = Base.Filesystem
    try
        file = fs.open(path, fs.JL_O_WRONLY | fs.JL_O_NONBLOCK)
        try
            info = stat(file)
            isfile(info) && size < filesize(info) || return false
            fs.truncate(file, size)
            return true
        finally
            close(file)
        end
    catch e
        e isa Base.IOError || e isa SystemError || rethrow()
        return false
    end
end

read_file_bytes(path) = Int.(read(path))

function write_file_bytes(path, contents)
    bytes = UInt8[UInt8(value) for value in contents]
    write(path, bytes)
    return nothing
end

map_create() = Dict{String,Any}()
map_set(map, key, value) = (map[key] = value; nothing)
map_has(map, key) = haskey(map, key)
map_get(map, key) = map[key]
map_size(map) = length(map)
map_keys(map) = sort!(collect(keys(map)))

stack_create() = Any[]
stack_push(stack, value) = (push!(stack, value); nothing)
stack_pop(stack) = pop!(stack)
stack_peek(stack) = last(stack)
stack_size(stack) = length(stack)

queue_create() = Any[]
queue_enqueue(queue, value) = (push!(queue, value); nothing)
queue_dequeue(queue) = popfirst!(queue)
queue_peek(queue) = first(queue)
queue_size(queue) = length(queue)

import Sockets

thread_start(worker) = Threads.@spawn worker()
thread_join(handle) = fetch(handle)
tcp_listen(host, port) = Sockets.listen(Sockets.getaddrinfo(host), port)
tcp_local_port(listener) = Int(last(Sockets.getsockname(listener)))
tcp_connect(host, port) = Sockets.connect(host, port)
tcp_accept(listener) = Sockets.accept(listener)
tcp_close(handle) = close(handle)

function tcp_send(stream, text)
    write(stream, text) == sizeof(text) || error("Short TCP write")
    flush(stream)
end

function tcp_receive(stream, count)
    count >= 0 || error("Negative TCP byte count")
    bytes = read(stream, count)
    length(bytes) == count || throw(EOFError())
    checked_text(String(bytes))
end
