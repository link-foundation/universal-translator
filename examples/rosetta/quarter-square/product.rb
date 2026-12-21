def lookup(table, a, b)
  delta = b - a
  if delta < 0
    delta = a - b
  end
  return table[b + a] - table[delta]
end

quarters = Array.new(511, 0)
amount = 0
for n in 1..510
  if n % 2 == 0
    amount += 1
  end
  quarters[n] = amount + quarters[n - 1]
end

for trial in 1..10
  x = rand(256)
  y = rand(256)
  result = lookup(quarters, x, y)
  expected = x * y
  puts "#{x} #{y} #{result} #{expected}"
end
