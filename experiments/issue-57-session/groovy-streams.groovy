// Run each independent stream-only fixture in its own script and binding,
// sharing just one VM per batch. Do not feed untrusted programs to this probe.
import groovy.json.JsonSlurper

def input = System.in
def output = System.out
int passed = 0
int failed = 0
int observations = 0
input.eachLine('UTF-8') { line ->
    def test = new JsonSlurper().parseText(line)
    def shell = new GroovyShell()
    try {
        Class program = shell.parse(test.source, "Example${test.pageid}.groovy").class
        for (def run : test.runs) {
            def buffer = new ByteArrayOutputStream()
            System.setIn(new ByteArrayInputStream((run.input ?: '').getBytes('UTF-8')))
            System.setOut(new PrintStream(buffer, true, 'UTF-8'))
            program.getDeclaredConstructor().newInstance().run()
            def actual = buffer.toString('UTF-8')
            if (actual != run.stdout) {
                int i = 0
                while (i < Math.min(actual.size(), run.stdout.size()) && actual[i] == run.stdout[i]) i++
                throw new IllegalStateException("offset $i expected ${run.stdout.drop(i).take(64).inspect()} got ${actual.drop(i).take(64).inspect()}")
            }
            observations++
        }
        passed++
    } catch (Exception e) {
        output.println("${test.pageid} ${e.toString().take(350)}")
        failed++
    } finally {
        System.setIn(input)
        System.setOut(output)
        shell.resetLoadedClasses()
        shell.classLoader.close()
    }
}
output.println("passed $passed failed $failed observations $observations")
if (passed == 0 || failed) System.exit(1)
