param([switch]$Mobile, [switch]$Capture, [switch]$Incidents, [switch]$Http, [switch]$Analysis,[string]$BaseUri='http://127.0.0.1:8787/')
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
& (Join-Path $PSScriptRoot 'build-data.ps1')
& (Join-Path $projectRoot 'tests/security-data.ps1')
$testRoot = Join-Path $projectRoot 'tests'
$label = if ($Mobile) { 'mobile' } else { 'desktop' }
$dimensions = if ($Mobile) { '390,844' } else { '1440,1100' }
$profile = Join-Path $projectRoot ('.browser-test/' + [guid]::NewGuid().ToString('N'))
$uri = ([uri](Join-Path $projectRoot 'index.html')).AbsoluteUri + '?explorertest=1'
$reportPath = Join-Path $testRoot "$label-browser.json"
$capturePath = if ($Capture) { Join-Path $testRoot "$label.png" } else { '' }
$width = if ($Mobile) { 390 } else { 1440 }
$height = if ($Mobile) { 844 } else { 1100 }
if ($Incidents) {
    $label = 'incidents-' + $label
    $uri = ([uri](Join-Path $projectRoot 'index.html')).AbsoluteUri + '?incidenttest=1'
    $reportPath = Join-Path $testRoot "$label-browser.json"
    $capturePath = if ($Capture) { Join-Path $testRoot "$label.png" } else { '' }
}
if ($Analysis) {
    $label = 'analysis-' + $label
    $uri = ([uri](Join-Path $projectRoot 'index.html')).AbsoluteUri + '?analysistest=1'
    $reportPath = Join-Path $testRoot "$label-browser.json"
    $capturePath = if ($Capture) { Join-Path $testRoot "$label.png" } else { '' }
}
if ($Http -and -not $Incidents) { $uri = $BaseUri.TrimEnd('/')+'/index.html?' + $(if ($Analysis) { 'analysistest=1' } else { 'explorertest=1' }) }
if ($Http -and $Incidents) { $uri = $BaseUri.TrimEnd('/')+'/index.html?incidenttest=1' }
& (Join-Path $PSScriptRoot 'browser-check.ps1') -PageUri $uri -Profile $profile -ReportPath $reportPath -ScreenshotPath $capturePath -Width $width -Height $height
$report = Get-Content -LiteralPath $reportPath -Raw -Encoding UTF8 | ConvertFrom-Json
if ($report.status -ne 'passed') { throw ($report | ConvertTo-Json -Depth 8) }
$result = [ordered]@{ status = $report.status; viewport = $dimensions; browser = 'Microsoft Edge headless'; checks = @($report.checks); executedAt = [datetime]::UtcNow.ToString('o') }
[IO.File]::WriteAllText((Join-Path $testRoot "$label-results.json"), ($result | ConvertTo-Json -Depth 8), (New-Object Text.UTF8Encoding($false)))
Write-Output "$label : $($report.checks.Count) browser checks passed."
