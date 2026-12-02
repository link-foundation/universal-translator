# Repeat a text a given number of times
def repeat(text, count)
    result = ""
    for index in 0...count
        result = "#{result}#{text}"
    end
    return result
end

puts repeat("ha", 5)
puts repeat("*", 3)
