param([switch]$Mobile,[switch]$Capture,[string]$BaseUri='http://127.0.0.1:8787/',[switch]$RequireVersionedAssets)
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$query=@{v=1;region=@{city='3548500';area=$null;bairro=-1};period=@('2025-01','2025-12');crime=@{category=1;nature=-1};ranking=@{level='neighborhoods';city='3548500';year='2025';metric='count';population='0';order='safer';search=''};ui=@{drawer='analysis-panel';tab='ranking'}}
$hash=[uri]::EscapeDataString(($query | ConvertTo-Json -Depth 6 -Compress))
$browserProfile=Join-Path $root ('.browser-test/'+[guid]::NewGuid().ToString('N'))
$label=if($Mobile){'mobile-live'}else{'desktop-live'}
$capturePath=if($Capture){Join-Path $root ('tests/'+$label+'.png')}else{''}
$width=if($Mobile){390}else{1440};$height=if($Mobile){844}else{1100}
& (Join-Path $PSScriptRoot 'browser-check.ps1') -LiveSmoke -RequireVersionedAssets:$RequireVersionedAssets -PageUri ($BaseUri.TrimEnd('/')+'/index.html#q='+$hash) -Profile $browserProfile -ReportPath (Join-Path $root ('tests/'+$label+'-browser.json')) -ScreenshotPath $capturePath -Width $width -Height $height
$report=Get-Content (Join-Path $root ('tests/'+$label+'-browser.json')) -Raw -Encoding UTF8 | ConvertFrom-Json
if($report.status -ne 'passed'){throw 'Live smoke test failed.'}
Write-Output "$label : $($report.checks.Count) live application checks passed."
