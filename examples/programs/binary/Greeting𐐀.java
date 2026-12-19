package samples;

import java.util.function.Supplier;

public final class Greeting𐐀 {
    public static void main(String[] args) {
        Supplier<String> greeting = () -> "native " + args[0];
        System.out.println(greeting.get());
    }
}
