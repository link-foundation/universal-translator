def fibonacci(index)
  if index < 2
    return index
  end
  older = 0
  newer = 1
  while index > 1
    sum = older + newer
    older = newer
    newer = sum
    index = index - 1
  end
  return newer
end

puts fibonacci(0)
puts fibonacci(1)
puts fibonacci(2)
puts fibonacci(7)
puts fibonacci(12)
puts fibonacci(20)
puts fibonacci(40)
