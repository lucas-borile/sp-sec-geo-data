$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$serverUrl='http://127.0.0.1:8787/'
function Test-Server {
    try{$reply=Invoke-WebRequest -Uri $serverUrl -UseBasicParsing -TimeoutSec 2;return $reply.Headers['X-SP-GeoData'] -eq '1'}catch{return $false}
}
if(-not(Test-Server)){
    New-Item -ItemType Directory -Force (Join-Path $root '.server') | Out-Null
    $serverPath=Join-Path $PSScriptRoot 'serve.ps1'
    Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File',('"'+$serverPath+'"')) -WindowStyle Hidden -RedirectStandardOutput (Join-Path $root '.server/stdout.log') -RedirectStandardError (Join-Path $root '.server/stderr.log') | Out-Null
    $ready=$false
    for($i=0;$i -lt 20;$i++){if(Test-Server){$ready=$true;break};Start-Sleep -Milliseconds 250}
    if(-not $ready){throw 'Não foi possível iniciar o mapa local. Consulte .server/stderr.log.'}
}
Start-Process ($serverUrl+'index.html')
