; HFCE installer: show the branded welcome page (sidebar bitmap) before the license page.
!macro customWelcomePage
  !insertmacro MUI_PAGE_WELCOME
!macroend

; refresh Windows' icon cache after install, so the desktop and Start menu shortcuts show the current icon at once
!macro customInstall
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0x0000, p 0, p 0)'
  ExecWait '"$SYSDIR\ie4uinit.exe" -show'
!macroend
