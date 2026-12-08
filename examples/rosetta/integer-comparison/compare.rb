require_relative "common_library"

def decimal(line)
  digits = "0123456789"
  factor = 1
  offset = line.length - 1
  result = 0
  while offset >= 0
    for digit in 0...10
      if line[offset] == digits[digit]
        result = result + factor * digit
      end
    end
    factor = factor * 10
    offset = offset - 1
  end
  if line[0] == "-"
    return -result
  end
  return result
end

x = decimal(read_line())
y = decimal(read_line())
if x > y
  puts "greater"
end
if x == y
  puts "equal"
end
if x < y
  puts "less"
end
