public class StringBuilders {
    public static void main(String[] args) {
        StringBuilder text = new StringBuilder();
        StringBuilder other = new StringBuilder();
        StringBuilder alias = text;
        System.out.println(text.toString());
        alias.append("café");
        String snapshot = other.append(text.toString()).toString();
        text.append(alias.append("🌍").toString()).append("!");
        System.out.println(snapshot);
        System.out.println(other.toString());
        System.out.println(alias.toString());
    }
}
