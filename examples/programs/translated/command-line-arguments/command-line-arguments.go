// Print each command-line argument in order.

package main

import "fmt"
import "os"

func main() {
	argumentsList := os.Args[1:]
	for _, argument := range argumentsList {
		fmt.Println(argument)
	}
}
