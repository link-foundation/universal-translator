// Print each line of a UTF-8 file.

class Main {
    public static void main(String[] args) {
        String[] lines = CommonLibrary.readFileLines("input.txt");
        for (String line : lines) {
            System.out.println(line);
        }
    }
}
