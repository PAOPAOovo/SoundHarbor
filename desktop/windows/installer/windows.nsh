!macro customInstall
  FileOpen $9 "$INSTDIR\resources\soundharbor-nsis.marker" w
  FileWrite $9 "org.soundharbor.windows"
  FileClose $9
!macroend
