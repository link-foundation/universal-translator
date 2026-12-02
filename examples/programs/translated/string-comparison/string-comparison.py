# Compare texts in Unicode scalar order

# Universal Translator Unicode scalar operation: ut_scalar_compare
def ut_scalar_compare(left, right):
    return (left > right) - (left < right)

print(ut_scalar_compare("😀", ""))
print(ut_scalar_compare("cat", "catalog"))
print(ut_scalar_compare("café", "café"))
print(ut_scalar_compare("é", "é"))
