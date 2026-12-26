; electron-builder includes this in the Windows installer.
; It would ask PowerShell if the app is running, and PowerShell's first start can take ten minutes on a slow computer.
; This picks the other way that it has, with tasklist.
!include "getProcessInfo.nsh"
Var pid
!macro customCheckAppRunning
  Var /GLOBAL IsPowerShellAvailable
  StrCpy $IsPowerShellAvailable 1
  !insertmacro _CHECK_APP_RUNNING
!macroend
