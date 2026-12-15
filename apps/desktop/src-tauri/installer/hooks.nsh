!define MUI_FINISHPAGE_RUN_NOTCHECKED
!define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED

LangString PDFNekoInvalidInstallDirectory 1033 "Choose a writable folder to install PDFNeko."
LangString PDFNekoInvalidInstallDirectory 1041 "PDFNeko をインストールできる書き込み可能なフォルダーを選択してください。"
LangString PDFNekoInvalidInstallDirectory 1042 "PDFNeko를 설치할 수 있는 쓰기 가능한 폴더를 선택하세요."

!macro NSIS_HOOK_PREINSTALL
  Push $7
  Push $8
  Push $R8
  IfSilent 0 pdfneko_install_destination_probe
  ; NSIS can fall back to the default directory and removes /D= from $CMDLINE.
  System::Call 'kernel32::GetCommandLineW() w .r7'
  ClearErrors
  ${GetOptions} $7 "/D=" $8
  IfErrors pdfneko_install_destination_probe
  GetFullPathName $8 "$8\."
  IfErrors pdfneko_install_destination_unwritable
  GetFullPathName $7 "$INSTDIR\."
  IfErrors pdfneko_install_destination_unwritable
  StrCmp $7 $8 pdfneko_install_destination_probe pdfneko_install_destination_unwritable
pdfneko_install_destination_probe:
  ClearErrors
  GetTempFileName $R8 "$INSTDIR"
  IfErrors pdfneko_install_destination_unwritable
  Delete "$R8"
  IfErrors pdfneko_install_destination_unwritable
  Pop $R8
  Pop $8
  Pop $7
  Goto pdfneko_install_destination_checked
pdfneko_install_destination_unwritable:
  Pop $R8
  Pop $8
  Pop $7
  MessageBox MB_OK|MB_ICONSTOP "$(PDFNekoInvalidInstallDirectory)" /SD IDOK
  SetErrorLevel 2
  Quit
pdfneko_install_destination_checked:
!macroend
