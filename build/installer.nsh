; Electron 45는 설치 폴더 권한에 앱 컨테이너 항목만 있고 "ALL APPLICATION PACKAGES"가
; 없으면 시작하자마자 죽는다. 예전 Electron(31)이 그 항목을 남겨 둔 폴더에 덮어 설치하면
; 딱 그 상태가 되므로, 설치할 때마다 권한을 채워 넣는다.
!macro customInstall
  nsExec::Exec '"$SYSDIR\icacls.exe" "$INSTDIR" /grant *S-1-15-2-1:(OI)(CI)(RX)'
  Pop $0
!macroend
