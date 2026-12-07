public class Main {
    private static void report(String sample) throws java.io.UnsupportedEncodingException {
        System.out.println(new java.lang.String(sample.getBytes("UTF-8"), "ISO-8859-1").replaceAll("[\\x80-\\xBF]", "").length());
        System.out.println(sample.getBytes("UTF-8").length);
    }

    public static void main(String[] args) throws java.io.UnsupportedEncodingException {
        report("møøse");
        report("𝔘𝔫𝔦𝔠𝔬𝔡𝔢");
        report("J̲o̲s̲é̲");
        report("");
    }
}
