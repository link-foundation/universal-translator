# Universal Translator UTF-16 operation: ut_utf16_length
function ut_utf16_length(text)
    return length(transcode(UInt16, text))
end

function main()
    # Find an absolute value and count the elements of an array and a string.
    signed_value = -4
    items = [1, 2, 3]
    text = "a😀"
    println(abs(signed_value))
    println(length(items))
    println(ut_utf16_length(text))
end

main()
