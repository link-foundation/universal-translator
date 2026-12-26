package main

import "fmt"

func main() {
	queue := utQueueCreate()
	utQueueEnqueue(queue, 1)
	utQueueEnqueue(queue, 2)
	fmt.Println(utQueuePeek(queue))
	fmt.Println(utQueueDequeue(queue))
	fmt.Println(utQueueDequeue(queue))
	fmt.Println(utQueueSize(queue))
}
