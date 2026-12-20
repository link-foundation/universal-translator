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

return common_library
