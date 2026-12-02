Module Program
    Sub Main()
        ' Real array values retain their fractional part when stored and read.
        Dim measurements As Double() = {1.0, 2.5}
        measurements(0) = measurements(0) + 2.75
        measurements(1) = measurements(1) - 43
        Console.WriteLine(measurements.Length)
        Console.WriteLine(measurements(0))
        Console.WriteLine(measurements(1))
    End Sub
End Module
