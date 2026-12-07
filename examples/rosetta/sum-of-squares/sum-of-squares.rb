def squared_length(points)
  result = 0.0
  offset = points.length
  while offset > 0
    offset -= 1
    point = points[offset]
    result += point * point
  end
  return result
end

puts squared_length([])
puts squared_length([-2.5])
puts squared_length([-3, 4, -12])
puts squared_length([1.5, -2.25, 4.0])
puts squared_length([-0.5, 0, 3, 2.75, -1.0, 0.125])
