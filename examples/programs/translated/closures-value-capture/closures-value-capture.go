package main

import "fmt"

func makeAdder(offset int) func(int) int {
	scale := 2
	add := func(value int) int {
		return value + offset * scale
	}
	return add
}

func main() {
	addSix := makeAdder(3)
	addTen := makeAdder(5)
	fmt.Println(addSix(10))
	fmt.Println(addTen(10))
	fmt.Println(addSix(20))
}
