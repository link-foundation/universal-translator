public class Main {
    private static void report(String sample) throws java.io.UnsupportedEncodingException {
        int bytes = sample.getBytes("UTF-8").length;
        int points = sample.codePointCount(0, sample.length());
        System.out.println(points);
        System.out.println(bytes);
    }

    public static void main(String[] args) throws java.io.UnsupportedEncodingException {
        report("møøse");
        report("𝔘𝔫𝔦𝔠𝔬𝔡𝔢");
        report("J̲o̲s̲é̲");
        report("");
    }
}
