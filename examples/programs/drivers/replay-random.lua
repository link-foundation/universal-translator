local program, bound = arg[1], tonumber(arg[2])
local draws, position = {}, 1
for digits in arg[3]:gmatch("%d+") do
  draws[#draws + 1] = tonumber(digits)
end

math.random = function(first, last)
  local value = draws[position]
  if value == nil then
    error("random draw after fixture exhaustion")
  end
  if first ~= 0 or last ~= bound - 1 then
    error("random draw bound differs from fixture")
  end
  position = position + 1
  return value
end

local programArgs = { [0] = program }
for index = 4, #arg do
  programArgs[index - 3] = arg[index]
end
arg = programArgs
assert(loadfile(program))((table.unpack or unpack)(arg))
if position <= #draws then
  error("program stopped with unused random draws")
end
