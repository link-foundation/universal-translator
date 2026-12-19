def digit_total(n, radix)
  total = 0
  while n > 0
    digit = n % radix
    n = n.div(radix)
    total += digit
  end
  total
end

puts digit_total(1, 10)
puts digit_total(1234, 10)
puts digit_total(254, 16)
puts digit_total(3854, 16)
puts digit_total(0, 7)
puts digit_total(2147483647, 2)
puts digit_total(46655, 36)
