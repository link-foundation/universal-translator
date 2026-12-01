import std/strformat

# Repeat a text a given number of times
proc repeat(text: string, count: int): string =
    var result_ = ""
    for index in 0 ..< count:
        result_ = fmt"{result_}{text}"
    return result_

echo repeat("ha", 5)
echo repeat("*", 3)
