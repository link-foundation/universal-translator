import std/strformat

# Repeat a text a given number of times
proc repeat(text: string, count: int): string =
    var resultValue = ""
    for index in 0 ..< count:
        resultValue = fmt"{resultValue}{text}"
    return resultValue

echo repeat("ha", 5)
echo repeat("*", 3)
