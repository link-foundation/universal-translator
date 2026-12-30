class Main {
    public static void main(String[] args) {
        Object colors = CommonLibrary.mapCreate();
        CommonLibrary.mapSet(colors, "red", 3);
        CommonLibrary.mapSet(colors, "blue", 2);
        CommonLibrary.mapSet(colors, "amber", 1);
        String[] keys = CommonLibrary.mapKeys(colors);
        for (String key : keys) {
            System.out.println("" + key + " " + CommonLibrary.mapGet(colors, key));
        }
    }
}
