public class Main {
    private static void classification(int year) {
        if (year % 400 == 0) {
            System.out.println("leap");
            return;
        }
        if (year % 100 == 0) {
            System.out.println("common");
            return;
        }
        if (year % 4 == 0) {
            System.out.println("leap");
            return;
        }
        System.out.println("common");
    }

    public static void main(String[] args) {
        classification(1582);
        classification(1600);
        classification(1700);
        classification(1900);
        classification(1996);
        classification(1999);
        classification(2000);
        classification(2004);
        classification(2024);
        classification(2100);
        classification(2400);
    }
}
