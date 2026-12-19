package main

import "fmt"

func matches(label string, value bool) bool {
	fmt.Println(label)
	return value
}

func main() {
	switch {
	default:
		fmt.Println("unreachable default")
	case matches("first", false),
		matches("second", true), matches("third", true):
		fmt.Println("first case")
	case matches("later case", true):
		fmt.Println("unreachable later case")
	}
	switch {
	default:
		fmt.Println("fallback")
	case matches("no match", false):
		fmt.Println("unreachable false case")
	}
	switch {
	default:
		fmt.Println("only default")
	}
	switch {
	}
}
