Module Program
    Sub Main()
        For i As Long = 1 To 10
            Console.Write(i)
            If i Mod 5 = 0 Then
                Console.WriteLine()
                Continue For
            End If
            Console.Write(", ")
        Next
    End Sub
End Module
