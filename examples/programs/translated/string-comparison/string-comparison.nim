# Compare texts in Unicode scalar order

# Universal Translator Unicode scalar operation: ut_scalar_compare
proc ut_scalar_compare(left, right: string): int =
    if left < right: return -1
    if left > right: return 1
    return 0

echo ut_scalar_compare("😀", "")
echo ut_scalar_compare("cat", "catalog")
echo ut_scalar_compare("café", "café")
echo ut_scalar_compare("é", "é")
