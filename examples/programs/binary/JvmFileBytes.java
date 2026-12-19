import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

public class JvmFileBytes {
    public static void main(String[] args) throws IOException {
        byte[] original = Files.readAllBytes(Paths.get("input.bin"));
        Path backup = Files.write(Paths.get("stage.bin"), original);
        Files.write(backup, Files.readAllBytes(Paths.get("replacement.bin")));
        Files.write(Paths.get("output.bin"), original);
        Files.write(Paths.get("snapshot.bin"), Files.readAllBytes(backup));
    }
}
