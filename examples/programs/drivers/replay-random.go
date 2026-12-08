package main

import (
	"os"
	"strconv"
	"strings"
)

func utLoadRandomReplay() func(int) int {
	bound, err := strconv.Atoi(os.Getenv("UT_NATIVE_RANDOM_BOUND"))
	if err != nil {
		panic(err)
	}
	tape := strings.Split(os.Getenv("UT_NATIVE_RANDOM_VALUES"), ",")
	position := 0
	progress, err := os.OpenFile(os.Getenv("UT_NATIVE_RANDOM_PROGRESS"), os.O_WRONLY|os.O_APPEND, 0600)
	if err != nil {
		panic(err)
	}
	return func(limit int) int {
		if limit != bound {
			panic("random draw bound differs from fixture")
		}
		if position == len(tape) {
			panic("random draw after fixture exhaustion")
		}
		draw, err := strconv.Atoi(tape[position])
		if err != nil {
			panic(err)
		}
		if _, err := progress.WriteString("+"); err != nil {
			panic(err)
		}
		position++
		return draw
	}
}
