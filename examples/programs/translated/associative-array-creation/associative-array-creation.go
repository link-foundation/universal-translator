package main

import "fmt"

func main() {
	colors := utMapCreate()
	utMapSet(colors, "blue", 2)
	utMapSet(colors, "red", 1)
	utMapSet(colors, "blue", 3)
	fmt.Println(utMapSize(colors))
	fmt.Println(utMapGet(colors, "blue"))
}
