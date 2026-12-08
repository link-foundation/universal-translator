package main

import "fmt"

func fibonacci(index int) int {
    if index < 2 {
        return index
    }
    previous := 0
    result := 1
    for remaining := index; remaining > 1; remaining-- {
        term := previous + result
        previous = result
        result = term
    }
    return result
}

func main() {
    fmt.Println(fibonacci(0))
    fmt.Println(fibonacci(1))
    fmt.Println(fibonacci(2))
    fmt.Println(fibonacci(7))
    fmt.Println(fibonacci(12))
    fmt.Println(fibonacci(20))
    fmt.Println(fibonacci(40))
}
