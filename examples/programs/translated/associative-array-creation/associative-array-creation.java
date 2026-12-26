class Main {
    public static void main(String[] args) {
        Object colors = CommonLibrary.mapCreate();
        CommonLibrary.mapSet(colors, "blue", 2);
        CommonLibrary.mapSet(colors, "red", 1);
        CommonLibrary.mapSet(colors, "blue", 3);
        System.out.println(CommonLibrary.mapSize(colors));
        System.out.println(CommonLibrary.mapGet(colors, "blue"));
    }
}
