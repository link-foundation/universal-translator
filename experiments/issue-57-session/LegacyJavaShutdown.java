public final class LegacyJavaShutdown {
    public static void main(String[] args) {
        Runtime.getRuntime().addShutdownHook(new Thread() {
            public void run() {
                System.err.println("shutdown hook");
                Runtime.getRuntime().halt(7);
            }
        });
        if (args.length != 0) {
            System.exit(0);
        }
    }
}
