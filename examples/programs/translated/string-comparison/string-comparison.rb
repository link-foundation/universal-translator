# Compare texts in Unicode scalar order

# Universal Translator Unicode scalar operation: ut_scalar_compare
def ut_scalar_compare(left, right)
    left <=> right
end

puts ut_scalar_compare("😀", "")
puts ut_scalar_compare("cat", "catalog")
puts ut_scalar_compare("café", "café")
puts ut_scalar_compare("é", "é")
