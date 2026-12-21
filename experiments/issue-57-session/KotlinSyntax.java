import com.intellij.openapi.util.Disposer;
import com.intellij.psi.PsiErrorElement;
import com.intellij.psi.util.PsiTreeUtil;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import org.jetbrains.kotlin.cli.jvm.compiler.EnvironmentConfigFiles;
import org.jetbrains.kotlin.cli.jvm.compiler.KotlinCoreEnvironment;
import org.jetbrains.kotlin.cli.FrontendConfigurationKeysKt;
import org.jetbrains.kotlin.compiler.plugin.CompilerPluginRegistrar;
import org.jetbrains.kotlin.config.CompilerConfiguration;
import org.jetbrains.kotlin.psi.KtPsiFactory;

// Parse each case independently. Never execute the input or resolve dependencies.
class KotlinSyntax {
    public static void main(String[] args) throws Exception {
        var owner = Disposer.newDisposable();
        int mismatches = 0;
        try {
            var config = new CompilerConfiguration();
            FrontendConfigurationKeysKt.setExtensionsStorage(config, new CompilerPluginRegistrar.ExtensionStorage());
            var environment = KotlinCoreEnvironment.createForProduction(
                owner, config, EnvironmentConfigFiles.JVM_CONFIG_FILES);
            var factory = new KtPsiFactory(environment.getProject(), false);
            var reader = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
            for (String line; (line = reader.readLine()) != null;) {
                var fields = line.split("\t", -1);
                var text = new String(Base64.getDecoder().decode(fields[2]), StandardCharsets.UTF_8);
                var file = factory.createFile("Sample.kt", text);
                var error = PsiTreeUtil.findChildOfType(file, PsiErrorElement.class);
                boolean matches = (error == null) == Boolean.parseBoolean(fields[1]);
                if (!matches) mismatches++;
                System.out.println((matches ? "PASS " : "DIFF ") + fields[0] + " "
                    + (error == null ? "accepted" : error.getErrorDescription()));
            }
        } finally {
            Disposer.dispose(owner);
        }
        if (mismatches != 0) throw new AssertionError(mismatches);
    }
}
