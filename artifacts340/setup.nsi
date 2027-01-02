Unicode true
Name "PixelForge 3.4.0"
OutFile "Pixelforge.Setup.3.4.0.exe"
InstallDir "$LOCALAPPDATA\Programs\PixelForge-3.4.0"
RequestExecutionLevel user
SetCompressor zlib
Icon "pixelforge-icon.ico"
VIProductVersion 3.4.0.0
VIAddVersionKey "ProductName" "PixelForge"
VIAddVersionKey "FileDescription" "PixelForge 3.4.0 Setup"
VIAddVersionKey "FileVersion" "3.4.0"
VIAddVersionKey "LegalCopyright" "PixelForge"
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles
Section
SetOutPath "$INSTDIR"
File /r "Windows\*.*"
WriteUninstaller "$INSTDIR\Uninstall.exe"
CreateShortcut "$SMPROGRAMS\PixelForge 3.4.0.lnk" "$INSTDIR\Pixelforge.exe"
CreateShortcut "$DESKTOP\PixelForge 3.4.0.lnk" "$INSTDIR\Pixelforge.exe"
WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PixelForge340" "DisplayName" "PixelForge 3.4.0"
WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PixelForge340" "UninstallString" '$\"$INSTDIR\Uninstall.exe$\"'
SectionEnd
Section "Uninstall"
Delete "$SMPROGRAMS\PixelForge 3.4.0.lnk"
Delete "$DESKTOP\PixelForge 3.4.0.lnk"
DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PixelForge340"
!include "remove.nsh"
Delete "$INSTDIR\Uninstall.exe"
RMDir "$INSTDIR"
SectionEnd
