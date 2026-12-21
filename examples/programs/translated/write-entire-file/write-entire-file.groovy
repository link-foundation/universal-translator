// Copy the entire input file to a new file without changing its bytes.

String contents = CommonLibrary.readFile("input.txt")
CommonLibrary.writeFile("output.txt", contents)
