# Compare texts in Unicode scalar order

# Universal Translator Unicode scalar operation: ut_scalar_compare
function ut_scalar_compare(left, right)
    return left < right ? -1 : left > right ? 1 : 0
end

function main()
    println(ut_scalar_compare("😀", ""))
    println(ut_scalar_compare("cat", "catalog"))
    println(ut_scalar_compare("café", "café"))
    println(ut_scalar_compare("é", "é"))
end

main()
