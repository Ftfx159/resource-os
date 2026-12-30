; Says it clearly on an older Windows, instead of installing an app that cannot start there
!include "WinVer.nsh"
!macro customInit
  ${IfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONINFORMATION "Resource OS needs Windows 10 or Windows 11.$\r$\n$\r$\nOn this PC you can use the store in your browser:$\r$\nftfxtechsolutions.com/operating-system"
    SetErrorLevel 1
    Quit
  ${EndIf}
!macroend
