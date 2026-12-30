package main

import "fmt"

func main() {
	colors := utMapCreate()
	utMapSet(colors, "red", 3)
	utMapSet(colors, "blue", 2)
	utMapSet(colors, "amber", 1)
	keys := utMapKeys(colors)
	for _, key := range keys {
		fmt.Printf("%s %d\n", key, utMapGet(colors, key))
	}
}
