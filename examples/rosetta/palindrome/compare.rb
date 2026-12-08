require_relative "common_library"

def palindrome(text)
  length = text.length
  result = "yes"
  for offset in 0...length
    first = text[offset]
    last = text[length - offset - 1]
    if first != last
      result = "no"
    end
  end
  result
end

puts palindrome(read_line())
