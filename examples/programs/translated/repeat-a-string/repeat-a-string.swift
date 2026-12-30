// Repeat a text a given number of times
func repeat_(_ text: String, _ count: Int) -> String {
    var result = ""
    for index in ({ (lo: Int, hi: Int) in lo..<Swift.max(lo, hi) })(0, count) {
        result = "\(result)\(text)"
    }
    return result
}

print(repeat_("ha", 5))
print(repeat_("*", 3))
