Module Program
    Sub Main()
        Report("møøse")
        Report("𝔘𝔫𝔦𝔠𝔬𝔡𝔢")
        Report("J̲o̲s̲é̲")
        Report("")
    End Sub

    Sub Report(sample As String)
        Console.WriteLine(System.Text.Encoding.UTF32.GetByteCount(sample) \ 4)
        Console.WriteLine(System.Text.Encoding.UTF8.GetByteCount(sample))
    End Sub
End Module
