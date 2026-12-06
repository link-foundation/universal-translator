import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Paths;

public class Main {
    public static void main(String[] args) throws IOException {
        byte[] contents = Files.readAllBytes(Paths.get("input.txt"));
        Files.write(Paths.get("output.txt"), contents);
    }
}
