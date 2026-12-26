package main

import "fmt"

func main() {
	stack := utStackCreate()
	utStackPush(stack, 1)
	utStackPush(stack, 2)
	fmt.Println(utStackPeek(stack))
	fmt.Println(utStackPop(stack))
	fmt.Println(utStackPop(stack))
	fmt.Println(utStackSize(stack))
}
