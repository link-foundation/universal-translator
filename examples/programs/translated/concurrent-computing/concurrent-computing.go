package main

import "fmt"

func count() int {
	return 6 * 7
}

func double() int {
	return 2 * 11
}

func startCount() UtThreadHandle {
	return utThreadStart(count)
}

func collect(worker UtThreadHandle) int {
	return utThreadJoin(worker)
}

func main() {
	first := startCount()
	second := utThreadStart(double)
	fmt.Println(collect(first))
	fmt.Println(utThreadJoin(second))
}
