; Desinstalador do Jarvis Script (incluído pelo electron-builder, ver "nsis.include" no package.json).
; Ao desinstalar de verdade (não numa atualização):
;  1. tira o Jarvis da inicialização do Windows (o app grava "Jarvis Script" em HKCU\...\Run);
;  2. apaga a cópia sem acento do conversor de fonemas em %ProgramData%\Jarvis Script (só existe se o
;     Jarvis foi instalado numa pasta com acento; não é dado do usuário);
;  3. apaga a cópia do instalador que o electron-builder guarda para atualizar sozinho (não usamos);
;  4. pergunta se apaga os dados (tarefas, conversas, ajustes, chave da IA) em %APPDATA%\Jarvis Script.
;     Em modo silencioso (/S), mantém os dados.

; O electron-builder copia o instalador inteiro (~300 MB) para %LOCALAPPDATA%\jarvis-script-updater, para
; atualizações automáticas. O Jarvis não se atualiza sozinho: a cópia só ocuparia espaço.
!macro customInstall
  RMDir /r "$LOCALAPPDATA\jarvis-script-updater"
!macroend

!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Jarvis Script"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "Jarvis Script"

    RMDir /r "$LOCALAPPDATA\jarvis-script-updater"

    ReadEnvStr $R7 "ProgramData"
    ${if} $R7 != ""
      RMDir /r "$R7\Jarvis Script"
    ${endif}

    SetShellVarContext current
    ${if} ${FileExists} "$APPDATA\Jarvis Script\*.*"
      MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Apagar também os seus dados do Jarvis?$\r$\n$\r$\nSão as tarefas, as conversas, os ajustes e a chave da IA, guardados em:$\r$\n$APPDATA\Jarvis Script$\r$\n$\r$\nSim: apaga tudo, sem volta.$\r$\nNão: mantém os dados (se instalar de novo, tudo volta como estava)." /SD IDNO IDNO jarvisManterDados
        RMDir /r "$APPDATA\Jarvis Script"
      jarvisManterDados:
    ${endif}
  ${endif}
!macroend
