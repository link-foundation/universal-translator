// Assemble each Jasmin source in a separate class context using one JVM.
// Standard input and output contain one base64 value per source.
import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import jasmin.ClassFile;

final class AssembleClasses {
    public static void main(String[] args) throws Exception {
        BufferedReader lines = new BufferedReader(
            new InputStreamReader(System.in, StandardCharsets.US_ASCII));
        String encoded;
        while ((encoded = lines.readLine()) != null) {
            ClassFile file = new ClassFile();
            file.readJasmin(new ByteArrayInputStream(Base64.getDecoder().decode(encoded)),
                "Program.j", false);
            if (file.errorCount() != 0 || !file.getClassName().equals("Program")) {
                throw new IllegalArgumentException("Invalid Jasmin input");
            }
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            file.write(bytes);
            System.out.println(Base64.getEncoder().encodeToString(bytes.toByteArray()));
        }
    }
}
