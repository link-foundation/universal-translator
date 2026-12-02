// Compare texts in Unicode scalar order

package main

import "fmt"

// Universal Translator Unicode scalar operation: ut_scalar_compare
func ut_scalar_compare(left string, right string) int {
    if left < right {
        return -1
    }
    if left > right {
        return 1
    }
    return 0
}

func main() {
	fmt.Println(ut_scalar_compare("😀", ""))
	fmt.Println(ut_scalar_compare("cat", "catalog"))
	fmt.Println(ut_scalar_compare("café", "café"))
	fmt.Println(ut_scalar_compare("é", "é"))
}
