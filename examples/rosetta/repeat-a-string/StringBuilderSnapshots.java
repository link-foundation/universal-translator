class StringBuilderSnapshots {
    private static String build(String word) {
        StringBuilder builder = new StringBuilder();
        builder.append(word);
        String before = builder.toString();
        builder.append("🌍");
        builder.append(builder.toString());
        System.out.println(before);
        return builder.toString();
    }

    public static void main(String[] args) {
        System.out.println(build("café"));
    }
}
