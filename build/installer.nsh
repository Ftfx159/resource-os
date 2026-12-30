; Says it clearly on an older Windows, instead of installing an app that cannot start there
!include "WinVer.nsh"
!macro customInit
  ${IfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONINFORMATION "Resource OS needs Windows 10 or Windows 11.$\r$\n$\r$\nOn this PC you can use the store in your browser:$\r$\nftfxtechsolutions.com/resource-os"
    SetErrorLevel 1
    Quit
  ${EndIf}
!macroend
; Quiet watch may have asked Windows to start the app at sign-in. That goes away with the app, but not during an update.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Resource OS"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "Resource OS"
  ${endIf}
!macroend
