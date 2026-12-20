param([switch]$Refresh)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$dataRoot = Join-Path $projectRoot 'data'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$sources = [ordered]@{
    'indicadores-raw.json' = 'https://servicodados.ibge.gov.br/api/v3/agregados/4714/periodos/2022/variaveis/93%7C614%7C6318?localidades=N6[N3[35]]'
    'municipios.geojson' = 'https://servicodados.ibge.gov.br/api/v3/malhas/estados/35?formato=application/vnd.geo%2Bjson&intrarregiao=municipio&qualidade=minima'
}
if ($Refresh) {
    # Download to staging and validate before replacing the local snapshot.
    $stage = Join-Path $dataRoot 'staging'
    New-Item -ItemType Directory -Force $stage | Out-Null
    foreach ($name in $sources.Keys) {
        Invoke-WebRequest -Uri $sources[$name] -UseBasicParsing -OutFile (Join-Path $stage $name)
    }
    $inputRoot = $stage
} else { $inputRoot = $dataRoot }
$raw = Get-Content (Join-Path $inputRoot 'indicadores-raw.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$geo = Get-Content (Join-Path $inputRoot 'municipios.geojson') -Raw -Encoding UTF8 | ConvertFrom-Json
$rows = @{}
$fields = @{ '93' = 'population'; '614' = 'density'; '6318' = 'area' }
$seenVariables = @{}
foreach ($variable in $raw) {
    $field = $fields[[string]$variable.id]
    if (-not $field) { throw "Unexpected variable: $($variable.id)" }
    if ($seenVariables.ContainsKey([string]$variable.id)) { throw "Duplicate variable: $($variable.id)" }
    $seenVariables[[string]$variable.id] = $true
    $seenCities = @{}
    foreach ($series in $variable.resultados[0].series) {
        $id = [string]$series.localidade.id
        if ($id -notmatch '^35\d{5}$' -or $seenCities.ContainsKey($id)) { throw "Invalid or duplicate municipality: $id" }
        $seenCities[$id] = $true
        if (-not $rows.ContainsKey($id)) {
            $rows[$id] = [ordered]@{ id = $id; name = ($series.localidade.nome -replace ' - SP$', '') }
        }
        $value = 0.0
        $valid = [double]::TryParse([string]$series.serie.'2022', [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$value)
        if ($valid) { $rows[$id][$field] = $value } else { $rows[$id][$field] = $null }
    }
    if ($seenCities.Count -ne 645) { throw "Incomplete variable: $($variable.id)" }
}
if ($seenVariables.Count -ne 3) { throw 'Expected three indicator variables.' }
if ($rows.Count -ne 645 -or $geo.features.Count -ne 645) { throw 'Expected 645 municipalities and geometries.' }
$geoIds = @{}
foreach ($feature in $geo.features) {
    $id = [string]$feature.properties.codarea
    if (-not $rows.ContainsKey($id) -or $geoIds.ContainsKey($id)) { throw "Unmatched or duplicate geometry: $id" }
    $geoIds[$id] = $true
}
foreach ($row in $rows.Values) {
    foreach ($field in $fields.Values) {
        if (-not $row.Contains($field) -or $null -eq $row[$field] -or $row[$field] -le 0) { throw "Missing/invalid $field for $($row.id)" }
    }
    if ([math]::Abs(($row.population / $row.area) - $row.density) -gt 0.02) { throw "Inconsistent density for $($row.id)" }
}
if ($Refresh) {
    foreach ($name in $sources.Keys) { Copy-Item -LiteralPath (Join-Path $inputRoot $name) -Destination (Join-Path $dataRoot $name) -Force }
}
$files = foreach ($name in $sources.Keys) {
    $path = Join-Path $dataRoot $name
    [ordered]@{ file = $name; url = $sources[$name]; sha256 = (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash; retrievedAt = (Get-Item -LiteralPath $path).LastWriteTimeUtc.ToString('o') }
}
$manifest = [ordered]@{
    producer = 'IBGE'; table = '4714'; period = '2022'; territory = 'Municípios de São Paulo'; count = 645
    geometry = 'API de Malhas v3; qualidade mínima; versão territorial não informada na resposta. Snapshot pela data e SHA-256.'
    producerUrl = 'https://www.ibge.gov.br/acesso-informacao/institucional/o-ibge.html'; files = @($files)
}
$bundle = [ordered]@{ municipalities = @($rows.Values | Sort-Object { $_.name }); geo = $geo; metadata = $manifest }
[IO.File]::WriteAllText((Join-Path $dataRoot 'manifest.json'), ($manifest | ConvertTo-Json -Depth 10), $utf8)
[IO.File]::WriteAllText((Join-Path $dataRoot 'bundle.js'), ('window.SP_DATA = ' + ($bundle | ConvertTo-Json -Depth 40 -Compress) + ';'), $utf8)
Write-Output 'Validated and built: 645 municipalities, 3 indicators, 645 matched geometries.'
