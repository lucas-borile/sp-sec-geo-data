param([int]$RootPort=8787,[int]$PagesPort=8788)
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
$servers=New-Object 'Collections.Generic.List[Diagnostics.Process]'
function Start-TestServer([int]$Port,[string]$SiteRoot,[string]$MountPath='') {
    $label='ci-'+$Port
    $arguments=@('-NoProfile','-ExecutionPolicy','Bypass','-File',('"'+(Join-Path $PSScriptRoot 'serve.ps1')+'"'),'-Port',[string]$Port,'-RootPath',('"'+$SiteRoot+'"'))
    if($MountPath){$arguments+=@('-MountPath',$MountPath)}
    $server=Start-Process powershell.exe -ArgumentList $arguments -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $projectRoot ".server/$label-stdout.log") -RedirectStandardError (Join-Path $projectRoot ".server/$label-stderr.log")
    $servers.Add($server)
    $url='http://127.0.0.1:'+ $Port+'/'+$(if($MountPath){$MountPath.Trim('/')+'/'}else{''})
    for($attempt=0;$attempt -lt 40;$attempt++){
        if($server.HasExited){throw "Test server exited on port $Port; see .server/$label-stderr.log."}
        try{$reply=Invoke-WebRequest -UseBasicParsing -Uri ($url+'index.html') -TimeoutSec 2;if($reply.StatusCode -eq 200 -and $reply.Headers['X-SP-GeoData'] -eq '1'){return $url}}catch{}
        Start-Sleep -Milliseconds 250
    }
    throw "Test server did not become ready on port $Port."
}
New-Item -ItemType Directory -Force (Join-Path $projectRoot '.server') | Out-Null
Push-Location $projectRoot
try {
    # Keep both servers owned by this shell for the entire browser test sequence.
    $rootUri=Start-TestServer $RootPort $projectRoot
    & (Join-Path $PSScriptRoot 'test.ps1') -Http -BaseUri $rootUri
    & (Join-Path $PSScriptRoot 'test.ps1') -Http -Mobile -BaseUri $rootUri
    $output='.pages-site/ci-'+[guid]::NewGuid().ToString('N')+'/sp-sec-geo-data'
    $site=& (Join-Path $PSScriptRoot 'build-pages.ps1') -OutputPath $output
    $pagesUri=Start-TestServer $PagesPort $site.Directory 'sp-sec-geo-data'
    & (Join-Path $PSScriptRoot 'smoke.ps1') -RequireVersionedAssets -BaseUri $pagesUri
    & (Join-Path $PSScriptRoot 'smoke.ps1') -RequireVersionedAssets -Mobile -BaseUri $pagesUri
} finally {
    foreach($server in $servers){if(-not $server.HasExited){$server.Kill();$server.WaitForExit(5000) | Out-Null};$server.Dispose()}
    Pop-Location
}
