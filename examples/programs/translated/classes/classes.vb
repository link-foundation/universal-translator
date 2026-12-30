Module Program
    Function utid_75_74_5f_6f_62_6a_5f_6e_65_77_34_33_36_66_37_35_36_65_37_34_36_35_37_32(value As Long) As Object
        Dim utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 As Object = CommonLibrary.MapCreate()
        CommonLibrary.MapSet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, "tag", 0)
        CommonLibrary.MapSet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, ".value", value)
        Return utid_75_74_5f_6f_62_6a_5f_73_65_6c_66
    End Function

    Function utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_30_76_36_39_36_65_36_33_37_32_36_35_36_31_37_33_36_35(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 As Object, amount As Long) As Long
        CommonLibrary.MapSet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, ".value", (CommonLibrary.MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, ".value") + amount))
        Return 0
    End Function

    Function utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_30_72_37_32_36_35_36_31_36_34(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 As Object) As Long
        Return CommonLibrary.MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, ".value")
    End Function

    Function utid_75_74_5f_6f_62_6a_5f_63_61_6c_6c_36_39_36_65_36_33_37_32_36_35_36_31_37_33_36_35(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 As Object, utid_75_74_5f_6f_62_6a_5f_61_72_67_31 As Long) As Long
        If CommonLibrary.MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, "tag") = 0 Then
            Return utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_30_76_36_39_36_65_36_33_37_32_36_35_36_31_37_33_36_35(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, utid_75_74_5f_6f_62_6a_5f_61_72_67_31)
        End If
        Return CommonLibrary.MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, "missing method")
    End Function

    Function utid_75_74_5f_6f_62_6a_5f_63_61_6c_6c_37_32_36_35_36_31_36_34(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 As Object) As Long
        If CommonLibrary.MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, "tag") = 0 Then
            Return utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_30_72_37_32_36_35_36_31_36_34(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66)
        End If
        Return CommonLibrary.MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, "missing method")
    End Function

    Sub Main()
        Dim first As Object = utid_75_74_5f_6f_62_6a_5f_6e_65_77_34_33_36_66_37_35_36_65_37_34_36_35_37_32(3)
        Dim second As Object = utid_75_74_5f_6f_62_6a_5f_6e_65_77_34_33_36_66_37_35_36_65_37_34_36_35_37_32(7)
        utid_75_74_5f_6f_62_6a_5f_63_61_6c_6c_36_39_36_65_36_33_37_32_36_35_36_31_37_33_36_35(first, 2)
        Console.WriteLine(utid_75_74_5f_6f_62_6a_5f_63_61_6c_6c_37_32_36_35_36_31_36_34(first))
        Console.WriteLine(utid_75_74_5f_6f_62_6a_5f_63_61_6c_6c_37_32_36_35_36_31_36_34(second))
    End Sub
End Module
