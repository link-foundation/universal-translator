local common_library = {}

function common_library.print_line(text)
  io.write(text, "\n")
end

function common_library.write_text(text)
  io.write(text)
end

function common_library.write_integer(integer)
  io.write(string.format("%d", integer))
end

function common_library.end_line()
  io.write("\n")
end

function common_library.process_arguments(include_program)
  local arguments = {}
  for index = include_program and 0 or 1, #arg do
    arguments[#arguments + 1] = arg[index]
  end
  return arguments
end

-- Read one UTF-8 scalar without consuming any part of the next line.
-- Lua 5.1 has no utf8 library. Validate continuation bytes and exclude
-- overlong encodings, surrogates and values above U+10FFFF.
function common_library.read_character()
  local head, err = io.stdin:read(1)
  if err then error(err) end
  if not head then return "" end
  local lead = head:byte()
  if lead < 128 then return head end
  assert(lead >= 194 and lead <= 244, "Invalid UTF-8 lead byte")
  local count = lead < 224 and 1 or lead < 240 and 2 or 3
  local tail = assert(io.stdin:read(count))
  assert(#tail == count and not tail:find("[^\128-\191]"), "Invalid UTF-8 continuation")
  local second = tail:byte()
  assert(not ((lead == 224 and second < 160) or (lead == 237 and second >= 160)
      or (lead == 240 and second < 144) or (lead == 244 and second >= 144)),
      "Invalid UTF-8 scalar")
  return head .. tail
end

function common_library.read_line()
  local bytes = {}
  -- Read only through the newline, including on an interactive stream.
  -- Lua 5.1's line reader does not preserve embedded NUL bytes.
  while true do
    local byte, err = io.stdin:read(1)
    if err then error(err) end
    if byte == nil then break end
    if byte == "\n" then
      if bytes[#bytes] == "\r" then bytes[#bytes] = nil end
      break
    end
    bytes[#bytes + 1] = byte
  end
  return table.concat(bytes)
end

function common_library.read_file(path)
  local file = assert(io.open(path, "rb"))
  local contents, err = file:read("*a")
  assert(file:close())
  return assert(contents, err)
end

function common_library.read_file_lines(path)
  local contents = common_library.read_file(path)
  local lines = {}
  local start = 1
  while true do
    local newline = contents:find("\n", start, true)
    if not newline then break end
    local last = newline - 1
    if contents:sub(last, last) == "\r" then last = last - 1 end
    lines[#lines + 1] = contents:sub(start, last)
    start = newline + 1
  end
  if start <= #contents then lines[#lines + 1] = contents:sub(start) end
  return lines
end

local function write_contents(path, contents, mode)
  local file = assert(io.open(path, mode))
  local written, write_error = file:write(contents)
  local closed, close_error = file:close()
  assert(written, write_error)
  assert(closed, close_error)
end

function common_library.write_file(path, contents)
  write_contents(path, contents, "wb")
end

function common_library.append_file(path, contents)
  write_contents(path, contents, "ab")
end

function common_library.read_file_bytes(path)
  local contents = common_library.read_file(path)
  local bytes = {}
  for index = 1, #contents do
    bytes[index] = contents:byte(index)
  end
  return bytes
end

function common_library.write_file_bytes(path, bytes)
  local contents = {}
  for index = 1, #bytes do
    local byte = bytes[index]
    if type(byte) ~= "number" or byte < 0 or byte > 255 or byte % 1 ~= 0 then
      error("File byte values must be integers from 0 to 255")
    end
    contents[index] = string.char(byte)
  end
  common_library.write_file(path, table.concat(contents))
end

-- Path, worker and socket operations require the POSIX extension. Ordinary text and
-- byte streams still work with the Lua standard library alone.
for _, name in ipairs({
  "is_file", "is_directory", "is_symlink", "list_directory", "real_path",
  "file_size", "make_directory", "remove_file", "remove_directory",
  "rename_path", "try_truncate_file",
  "thread_start", "thread_join", "tcp_listen", "tcp_local_port", "tcp_accept",
  "tcp_connect", "tcp_send", "tcp_receive", "tcp_close"
}) do
  common_library[name] = function(...)
    return require("ut_filesystem")[name](...)
  end
end

function common_library.map_create() return {} end
function common_library.map_set(map, key, value) map[key] = value end
function common_library.map_has(map, key) return map[key] ~= nil end
function common_library.map_get(map, key)
  assert(map[key] ~= nil, "Missing map key")
  return map[key]
end
function common_library.map_size(map)
  local n = 0
  for _ in pairs(map) do n = n + 1 end
  return n
end

-- Compare UTF-8 bytes without consulting the Lua locale.
local function compare_keys(a, b)
  for i = 1, math.min(#a, #b) do
    local x, y = a:byte(i), b:byte(i)
    if x ~= y then return x < y end
  end
  return #a < #b
end

function common_library.map_keys(map)
  local keys = {}
  for key in pairs(map) do keys[#keys + 1] = key end
  table.sort(keys, compare_keys)
  return keys
end

function common_library.stack_create() return {} end
function common_library.stack_push(stack, value) stack[#stack + 1] = value end
function common_library.stack_size(stack) return #stack end
function common_library.stack_peek(stack)
  assert(#stack > 0, "Empty stack")
  return stack[#stack]
end
function common_library.stack_pop(stack)
  assert(#stack > 0, "Empty stack")
  return table.remove(stack)
end

function common_library.queue_create() return {} end
function common_library.queue_enqueue(queue, value) queue[#queue + 1] = value end
function common_library.queue_size(queue) return #queue end
function common_library.queue_peek(queue)
  assert(#queue > 0, "Empty queue")
  return queue[1]
end
function common_library.queue_dequeue(queue)
  assert(#queue > 0, "Empty queue")
  return table.remove(queue, 1)
end

return common_library
