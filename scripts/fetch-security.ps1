param([switch]$Refresh, [ValidateRange(1,4)][int]$Concurrency = 3)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$dataRoot = Join-Path $projectRoot 'data/security'
$rawRoot = Join-Path $dataRoot 'raw'
New-Item -ItemType Directory -Force $rawRoot | Out-Null
$ProgressPreference = 'SilentlyContinue'
$headers = @{ Accept = 'application/json'; 'x-requestid' = [guid]::NewGuid().ToString(); Referer = 'https://www.ssp.sp.gov.br/estatistica/dados-mensais' }
$catalog = Join-Path $dataRoot 'municipios-ssp.json'
if ($Refresh -and (Test-Path -LiteralPath (Join-Path $dataRoot 'manifest.json'))) {
    $archive = Join-Path $dataRoot ('archive/' + [datetime]::UtcNow.ToString('yyyyMMdd-HHmmss-fff'))
    New-Item -ItemType Directory -Force (Join-Path $archive 'raw') | Out-Null
    Get-ChildItem -LiteralPath $rawRoot -Filter '*.json.gz' | Copy-Item -Destination (Join-Path $archive 'raw')
    foreach ($name in @('manifest.json','crosswalk.json','bundle.js','municipios-ssp.json','estado-ssp.json','populacao-estimada-raw.json')) {
        $path = Join-Path $dataRoot $name
        if (Test-Path -LiteralPath $path) { Copy-Item -LiteralPath $path -Destination (Join-Path $archive $name) }
    }
    Write-Output "Previous snapshot archived: $archive"
}
foreach ($source in @(
    @{ file = 'populacao-estimada-raw.json'; url = 'https://servicodados.ibge.gov.br/api/v3/agregados/6579/periodos/2024%7C2025/variaveis/9324?localidades=N6[N3[35]]' },
    @{ file = 'estado-ssp.json'; url = 'https://www.ssp.sp.gov.br/v1/OcorrenciasMensais/RecuperaDadosMensaisAgrupados?ano=0&grupoDelito=6&tipoGrupo=ESTADO&idGrupo=0' }
)) {
    $path = Join-Path $dataRoot $source.file
    if ($Refresh -or -not (Test-Path -LiteralPath $path)) {
        Invoke-WebRequest -Uri $source.url -Headers $headers -UseBasicParsing -TimeoutSec 30 -OutFile ($path + '.part')
        Move-Item -LiteralPath ($path + '.part') -Destination $path -Force
    }
}
if ($Refresh -or -not (Test-Path -LiteralPath $catalog)) {
    Invoke-WebRequest 'https://www.ssp.sp.gov.br/v1/Municipios/RecuperaMunicipios' -Headers $headers -UseBasicParsing -TimeoutSec 30 -OutFile $catalog
}
$municipalities = (Get-Content -LiteralPath $catalog -Raw -Encoding UTF8 | ConvertFrom-Json).data
if ($municipalities.Count -ne 645) { throw 'Expected 645 municipalities in SSP catalog.' }
$worker = {
    param($Cities, $RawRoot, $RefreshData)
    $ErrorActionPreference = 'Stop'
    Add-Type -AssemblyName System.Net.Http
    $client = New-Object Net.Http.HttpClient
    $client.Timeout = [timespan]::FromSeconds(30)
    $client.DefaultRequestHeaders.Accept.ParseAdd('application/json')
    $client.DefaultRequestHeaders.Referrer = [uri]'https://www.ssp.sp.gov.br/estatistica/dados-mensais'
    try {
        foreach ($city in $Cities) {
            $path = Join-Path $RawRoot ($city.codMunicipio.ToString() + '.json.gz')
            if (-not $RefreshData -and (Test-Path -LiteralPath $path)) { continue }
            $url = 'https://www.ssp.sp.gov.br/v1/OcorrenciasMensais/RecuperaDadosMensaisAgrupados?ano=0&grupoDelito=6&tipoGrupo=MUNIC%C3%8DPIO&idGrupo=' + $city.codMunicipio
            $success = $false
            for ($attempt = 1; $attempt -le 3; $attempt++) {
                $request = New-Object Net.Http.HttpRequestMessage([Net.Http.HttpMethod]::Get, $url)
                $request.Headers.Add('x-requestid', [guid]::NewGuid().ToString())
                try {
                    $response = $client.SendAsync($request).GetAwaiter().GetResult()
                    $response.EnsureSuccessStatusCode() | Out-Null
                    $bytes = $response.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult()
                    $parsed = [Text.Encoding]::UTF8.GetString($bytes) | ConvertFrom-Json
                    if (-not $parsed.success -or -not $parsed.data.Count) { throw 'Invalid SSP response.' }
                    $file = [IO.File]::Create($path + '.part')
                    try {
                        $gzip = New-Object IO.Compression.GZipStream($file, [IO.Compression.CompressionMode]::Compress)
                        try { $gzip.Write($bytes, 0, $bytes.Length) } finally { $gzip.Dispose() }
                    } finally { $file.Dispose() }
                    Move-Item -LiteralPath ($path + '.part') -Destination $path -Force
                    $success = $true
                    break
                } catch {
                    if ($attempt -eq 3) { Write-Output "FAILED $($city.codMunicipio): $($_.Exception.Message)" }
                    else { Start-Sleep -Milliseconds (800 * $attempt) }
                } finally { $request.Dispose(); if ($response) { $response.Dispose(); $response = $null } }
            }
            if ($success) { Write-Output "OK $($city.codMunicipio) $($city.nome)" }
            Start-Sleep -Milliseconds 200
        }
    } finally { $client.Dispose() }
}
$pool = [runspacefactory]::CreateRunspacePool(1, $Concurrency)
$pool.Open()
$tasks = @()
try {
    for ($i = 0; $i -lt $Concurrency; $i++) {
        $chunk = @($municipalities | Where-Object { ([int]$_.codMunicipio % $Concurrency) -eq $i })
        $job = [powershell]::Create()
        $job.RunspacePool = $pool
        [void]$job.AddScript($worker).AddArgument($chunk).AddArgument($rawRoot).AddArgument([bool]$Refresh)
        $tasks += @{ Shell = $job; Handle = $job.BeginInvoke() }
    }
    $previous = -1
    do {
        $count = @(Get-ChildItem -LiteralPath $rawRoot -Filter '*.json.gz').Count
        if ($count -ne $previous) { Write-Output "SSP snapshots: $count / 645"; $previous = $count }
        Start-Sleep -Seconds 2
    } while (@($tasks | Where-Object { -not $_.Handle.IsCompleted }).Count -gt 0)
    foreach ($task in $tasks) {
        $messages = @($task.Shell.EndInvoke($task.Handle))
        $messages | Where-Object { $_ -like 'FAILED*' } | Write-Output
        if ($task.Shell.HadErrors) { throw ($task.Shell.Streams.Error | Out-String) }
    }
} finally {
    foreach ($task in $tasks) { $task.Shell.Dispose() }
    $pool.Dispose()
}
$count = @(Get-ChildItem -LiteralPath $rawRoot -Filter '*.json.gz').Count
if ($count -ne 645) { throw "Incomplete download: $count / 645. Rerun to resume." }
Write-Output 'SSP download complete. Run build-security.ps1 to validate and publish.'
