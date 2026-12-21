// Copy the entire input file to a new file without changing its bytes.

package main

func main() {
	contents := utReadFile("input.txt")
	utWriteFile("output.txt", contents)
}
