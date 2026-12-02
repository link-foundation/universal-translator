Module Program
    ' Convert temperatures between Celsius and Fahrenheit
    Function ToFahrenheit(celsius As Double) As Double
        Return (celsius * 9.0) / 5.0 + 32.0
    End Function

    Function ToCelsius(fahrenheit As Double) As Double
        Return ((fahrenheit - 32.0) * 5.0) / 9.0
    End Function

    Sub Main()
        Console.WriteLine(ToFahrenheit(37.5))
        Console.WriteLine(ToFahrenheit(-17.5))
        Console.WriteLine(ToCelsius(99.5))
        Console.WriteLine(ToCelsius(0.5))
    End Sub
End Module
