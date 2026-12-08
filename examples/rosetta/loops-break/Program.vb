Imports System

Module Program
    ' Universal Translator bounded random operation: ut_random_below2
    Private ut_random_below2_source As New Global.System.Random()
    Private Function ut_random_below2(limit As Long) As Long
        If limit <= 0 Then Throw New Global.System.ArgumentOutOfRangeException("limit")
        Return ut_random_below2_source.Next(Global.System.Convert.ToInt32(limit))
    End Function

    Sub Main()
        While True
            Dim chosen As Long = ut_random_below2(20)
            Console.WriteLine(chosen)
            If chosen = 10 Then
                Exit While
            End If
            Dim second As Long = ut_random_below2(20)
            Console.WriteLine(second)
        End While
    End Sub
End Module
