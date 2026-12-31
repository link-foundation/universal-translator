import java.io.File;

/** Compare the Java 1.4 directory API and the common library on isolated names. */
public final class KaffeDirectory {
    public static void main(String[] paths) throws Exception {
        System.out.println(System.getProperty("java.vm.name"));
        for (int i = 0; i < paths.length; i++) {
            String[] files = new File(paths[i]).list();
            System.out.println(paths[i] + " raw count " + (files == null ? -1 : files.length));
            if (files != null) {
                for (int j = 0; j < files.length; j++) {
                    System.out.println("raw: " + files[j]);
                }
            }
            String[] names = CommonLibrary.listDirectory(paths[i]);
            for (int j = 0; j < names.length; j++) {
                System.out.println("common: " + names[j]);
            }
        }
    }
}
