// Read one Base64-encoded UTF-8 test case per line. Use errorCount because
// Jasmin CLI can exit successfully after reporting an assembly error.
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import jasmin.ClassFile;

public final class JasminSyntax {
    public static void main(String[] args) throws Exception {
        BufferedReader input = new BufferedReader(
            new InputStreamReader(System.in, StandardCharsets.US_ASCII));
        int index = 0;
        for (String line; (line = input.readLine()) != null; index++) {
            String source = new String(Base64.getDecoder().decode(line), StandardCharsets.UTF_8);
            ClassFile file = new ClassFile();
            boolean ok = false;
            try {
                file.readJasmin(new StringReader(source), "case-" + index, false);
                ok = file.errorCount() == 0;
            } catch (Exception exception) {
                System.err.println("case-" + index + " " + exception);
            }
            System.out.println(ok);
        }
    }
}
