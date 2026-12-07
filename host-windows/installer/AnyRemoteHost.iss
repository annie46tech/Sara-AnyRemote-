; AnyRemote Windows Host Installer Script (Inno Setup 6)
; Compiles self-contained win-x64 release binaries produced by Build-Release.ps1.

#ifndef AppVersion
  #define AppVersion "0.2.0-rc.1"
#endif
#ifndef PublishDir
  #define PublishDir "..\publish\win-x64"
#endif
#ifndef OutputDir
  #define OutputDir "..\dist"
#endif

[Setup]
AppId={{8F9B3C4E-6D2B-4E91-9A4B-7D1F5A88C210}
AppName=AnyRemote Host
AppVersion={#AppVersion}
AppVerName=AnyRemote Host {#AppVersion}
AppPublisher=AnyRemote
AppPublisherURL=https://anyremote.app
AppSupportURL=https://anyremote.app/docs
AppUpdatesURL=https://anyremote.app/downloads
DefaultDirName={autopf}\AnyRemote
DefaultGroupName=AnyRemote
AllowNoIcons=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
MinVersion=10.0.19041
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
DisableProgramGroupPage=yes
OutputDir={#OutputDir}
OutputBaseFilename=AnyRemote-Host-Setup-{#AppVersion}
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
CloseApplications=force
RestartApplications=no
UninstallDisplayIcon={app}\AnyRemote.TrayApp.exe
UninstallDisplayName=AnyRemote Host ({#AppVersion})
SetupIconFile=..\src\AnyRemote.TrayApp\Assets\anyremote.ico
#ifdef SignToolCommand
SignTool=signtool_custom
SignedUninstaller=yes
#endif

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked
Name: "autostart"; Description: "Launch AnyRemote Host when Windows starts"; GroupDescription: "Startup:"

[Files]
Source: "{#PublishDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\AnyRemote Host"; Filename: "{app}\AnyRemote.TrayApp.exe"
Name: "{group}\Uninstall AnyRemote Host"; Filename: "{uninstallexe}"
Name: "{autodesktop}\AnyRemote Host"; Filename: "{app}\AnyRemote.TrayApp.exe"; Tasks: desktopicon

[Registry]
; Clean user startup entry matching StartupRegistrationService ("AnyRemote")
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "AnyRemote"; ValueData: """{app}\AnyRemote.TrayApp.exe"""; Flags: uninsdeletevalue; Tasks: autostart

[Run]
Filename: "{app}\AnyRemote.TrayApp.exe"; Description: "{cm:LaunchProgram,AnyRemote Host}"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
; Remove startup registry entry if enabled manually inside app settings
Type: files; Name: "{app}\*.log"
