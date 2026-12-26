Module Program
    Function utid_75_74_5f_6f_62_6a_5f_6e_65_77_35_33_37_31_37_35_36_31_37_32_36_35(side As Long) As Object
        Dim utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 As Object = CommonLibrary.MapCreate()
        CommonLibrary.MapSet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, "tag", 0)
        CommonLibrary.MapSet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, ".side", side)
        Return utid_75_74_5f_6f_62_6a_5f_73_65_6c_66
    End Function

    Function utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_30_72_36_31_37_32_36_35_36_31(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 As Object) As Long
        Return CommonLibrary.MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, ".side") * CommonLibrary.MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, ".side")
    End Function

    Function utid_75_74_5f_6f_62_6a_5f_6e_65_77_35_32_36_35_36_33_37_34_36_31_36_65_36_37_36_63_36_35(width As Long, height As Long) As Object
        Dim utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 As Object = CommonLibrary.MapCreate()
        CommonLibrary.MapSet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, "tag", 1)
        CommonLibrary.MapSet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, ".width", width)
        CommonLibrary.MapSet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, ".height", height)
        Return utid_75_74_5f_6f_62_6a_5f_73_65_6c_66
    End Function

    Function utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_31_72_36_31_37_32_36_35_36_31(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 As Object) As Long
        Return CommonLibrary.MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, ".width") * CommonLibrary.MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, ".height")
    End Function

    Function utid_75_74_5f_6f_62_6a_5f_63_61_6c_6c_36_31_37_32_36_35_36_31(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 As Object) As Long
        If CommonLibrary.MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, "tag") = 0 Then
            Return utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_30_72_36_31_37_32_36_35_36_31(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66)
        End If
        If CommonLibrary.MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, "tag") = 1 Then
            Return utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_31_72_36_31_37_32_36_35_36_31(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66)
        End If
        Return CommonLibrary.MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, "missing method")
    End Function

    Sub ShowArea(shape As Object)
        Console.WriteLine(utid_75_74_5f_6f_62_6a_5f_63_61_6c_6c_36_31_37_32_36_35_36_31(shape))
    End Sub

    Sub Main()
        ShowArea(utid_75_74_5f_6f_62_6a_5f_6e_65_77_35_33_37_31_37_35_36_31_37_32_36_35(4))
        ShowArea(utid_75_74_5f_6f_62_6a_5f_6e_65_77_35_32_36_35_36_33_37_34_36_31_36_65_36_37_36_63_36_35(4, 5))
    End Sub
End Module
