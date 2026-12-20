// Copy the entire input file to a new file without changing its bytes.

class Main {
    public static void main(String[] args) {
        String contents = CommonLibrary.readFile("input.txt");
        CommonLibrary.writeFile("output.txt", contents);
    }
}
