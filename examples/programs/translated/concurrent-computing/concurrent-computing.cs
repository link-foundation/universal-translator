class Program {
    static int Count() {
        return 6 * 7;
    }

    static int Double_() {
        return 2 * 11;
    }

    static UtThreadHandle StartCount() {
        return global::UniversalTranslator.CommonLibrary.Network.ThreadStart(Count);
    }

    static int Collect(UtThreadHandle worker) {
        return global::UniversalTranslator.CommonLibrary.Network.ThreadJoin(worker);
    }

    static void Main() {
        UtThreadHandle first = StartCount();
        UtThreadHandle second = global::UniversalTranslator.CommonLibrary.Network.ThreadStart(Double_);
        System.Console.WriteLine(Collect(first));
        System.Console.WriteLine(global::UniversalTranslator.CommonLibrary.Network.ThreadJoin(second));
    }
}
