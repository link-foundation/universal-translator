# Repeat a text a given number of times
def repeat(text, count)
    result = ""
    for index in 0...count
        result = "#{result}#{text}"
    end
    return result
end

print(repeat("ha", 5), "\n")
print(repeat("*", 3), "\n")
