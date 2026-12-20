// Print each line of a UTF-8 file.

package main

import "fmt"

func main() {
	lines := utReadFileLines("input.txt")
	for _, line := range lines {
		fmt.Println(line)
	}
}
