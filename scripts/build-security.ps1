param([int[]]$Years = @(2024, 2025), [switch]$FunctionsOnly)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$root = Join-Path $projectRoot 'data/security'
$utf8 = New-Object Text.UTF8Encoding($false)
$months = @('janeiro','fevereiro','marco','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro')
$definitions = @(
    @{ key = 'homicideCases'; id = 38; name = 'Homicídios dolosos'; unit = 'ocorrências'; note = 'Inclui homicídio doloso por acidente de trânsito. Não somar com vítimas.' },
    @{ key = 'homicideVictims'; id = 41; name = 'Homicídios dolosos · vítimas'; unit = 'vítimas'; note = 'Inclui vítimas de homicídio doloso por acidente de trânsito. Não equivale ao número de ocorrências.' },
    @{ key = 'robberyOther'; id = 30; name = 'Roubos · exceto veículos'; unit = 'ocorrências'; note = 'TOTAL DE ROUBO - OUTROS: inclui roubo de carga e a banco; exclui roubo de veículo.' },
    @{ key = 'robberyVehicle'; id = 37; name = 'Roubos de veículos'; unit = 'ocorrências'; note = 'Contagem da natureza ROUBO DE VEÍCULO.' },
    @{ key = 'theftOther'; id = 21; name = 'Furtos · exceto veículos'; unit = 'ocorrências'; note = 'Contagem da natureza FURTO - OUTROS. Exclui furto de veículo.' },
    @{ key = 'theftVehicle'; id = 22; name = 'Furtos de veículos'; unit = 'ocorrências'; note = 'Contagem da natureza FURTO DE VEÍCULO.' },
    @{ key = 'rapeCases'; id = 36; name = 'Estupros · total'; unit = 'ocorrências'; note = 'TOTAL DE ESTUPRO: inclui estupro e estupro de vulnerável; não somar novamente essas partes.' },
    @{ key = 'robberyDeath'; id = 52; name = 'Latrocínios'; unit = 'ocorrências'; note = 'Ocorrências de roubo seguido de morte. Não equivale ao número de vítimas.' }
)
function Normalize-Name([string]$Name) {
    $decomposed = $Name.Normalize([Text.NormalizationForm]::FormD)
    return [regex]::Replace([regex]::Replace($decomposed,'\p{Mn}','').ToLowerInvariant(),'[^a-z0-9]','')
}
function Read-GzipJson([string]$Path) {
    $stream = [IO.File]::OpenRead($Path)
    try {
        $gzip = New-Object IO.Compression.GZipStream($stream, [IO.Compression.CompressionMode]::Decompress)
        try {
            $reader = New-Object IO.StreamReader($gzip, [Text.Encoding]::UTF8)
            try { return ($reader.ReadToEnd() | ConvertFrom-Json) } finally { $reader.Dispose() }
        } finally { $gzip.Dispose() }
    } finally { $stream.Dispose() }
}
function File-Provenance([string]$Path, [string]$Url) {
    return [ordered]@{ file = $Path.Substring($root.Length + 1).Replace('\','/'); url = $Url; sha256 = (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash; retrievedAt = (Get-Item -LiteralPath $Path).LastWriteTimeUtc.ToString('o') }
}
function Normalize-Series($Row, [int]$Year) {
    if ($null -eq $Row) { return @{ months = @($null) * 12; count = $null; publishedMonths = 0 } }
    if ($Row.ano -ne $Year) { throw "Wrong year in nature $($Row.idDelito)" }
    $published = [int]$Row.publicado
    if ($published -lt 0 -or $published -gt 12) { throw 'Invalid published-month count.' }
    $values = @()
    for ($i = 0; $i -lt 12; $i++) {
        $value = $Row.($months[$i])
        if ($i -ge $published -or $null -eq $value) { $values += $null; continue }
        $number = 0.0
        if (-not [double]::TryParse([string]$value,[Globalization.NumberStyles]::Float,[Globalization.CultureInfo]::InvariantCulture,[ref]$number) -or $number -lt 0 -or [math]::Truncate($number) -ne $number) { throw 'Invalid monthly count.' }
        $values += [int]$number
    }
    $complete = $published -eq 12 -and @($values | Where-Object { $null -eq $_ }).Count -eq 0
    $total = $null
    if ($complete) {
        $total = [int](($values | Measure-Object -Sum).Sum)
        if ($null -eq $Row.total -or $total -ne $Row.total) { throw "Monthly sum differs from source total, year $Year nature $($Row.idDelito)" }
    }
    return @{ months = $values; count = $total; publishedMonths = $published }
}
if ($FunctionsOnly) { return }
$populationPath = Join-Path $root 'populacao-estimada-raw.json'
$popRaw = Get-Content -LiteralPath $populationPath -Raw -Encoding UTF8 | ConvertFrom-Json
if ($popRaw.Count -ne 1 -or $popRaw[0].id -ne '9324') { throw 'Unexpected population variable.' }
$population = @{}
foreach ($series in $popRaw[0].resultados[0].series) {
    $id = [string]$series.localidade.id
    if ($population.ContainsKey($id)) { throw "Duplicate population $id" }
    $population[$id] = @{}
    foreach ($year in $Years) {
        $value = 0L
        if (-not [long]::TryParse([string]$series.serie.([string]$year),[ref]$value) -or $value -le 0) { throw "Missing population $id $year" }
        $population[$id][[string]$year] = $value
    }
}
if ($population.Count -ne 645) { throw 'Incomplete population denominator.' }
$ibge = (Get-Content (Join-Path $projectRoot 'data/indicadores-raw.json') -Raw -Encoding UTF8 | ConvertFrom-Json)[0].resultados[0].series.localidade
$nameLookup = @{}
foreach ($city in $ibge) {
    $name = Normalize-Name ($city.nome -replace ' - SP$','')
    if ($nameLookup.ContainsKey($name)) { throw "Ambiguous municipality $name" }
    $nameLookup[$name] = $city
}
# Explicit reviewed spelling variants; no fuzzy matching or inferred geographic codes.
$aliases = @{ 'florinia' = 'florinea'; 'santarosadoviterbo' = 'santarosadeviterbo'; 'saoluisdoparaitinga' = 'saoluizdoparaitinga' }
$catalogPath = Join-Path $root 'municipios-ssp.json'
$catalog = Get-Content -LiteralPath $catalogPath -Raw -Encoding UTF8 | ConvertFrom-Json
if (-not $catalog.success -or $catalog.data.Count -ne 645) { throw 'Invalid SSP municipality catalog.' }
$records = @{}
$crosswalk = @()
$files = @()
$rawNames = @{}
$processed = 0
foreach ($city in $catalog.data) {
    $name = Normalize-Name $city.nome
    $method = 'normalized-exact-name'
    if ($aliases.ContainsKey($name)) { $name = $aliases[$name]; $method = 'reviewed-alias' }
    $match = $nameLookup[$name]
    if ($null -eq $match) { throw "Unmatched SSP municipality: $($city.nome)" }
    $id = [string]$match.id
    if ($records.ContainsKey($id) -or -not $population.ContainsKey($id)) { throw "Duplicate or unmatched IBGE code $id" }
    $crosswalk += [ordered]@{ sspId = $city.codMunicipio; sspName = $city.nome; ibgeId = $id; ibgeName = ($match.nome -replace ' - SP$',''); method = $method }
    $path = Join-Path $root ('raw/' + $city.codMunicipio + '.json.gz')
    $raw = Read-GzipJson $path
    if (-not $raw.success -or $raw.data.Count -eq 0) { throw "Invalid response: $path" }
    if (@($raw.data.ano | Sort-Object -Unique).Count -ne $raw.data.Count) { throw "Duplicate year: $path" }
    $records[$id] = @{}
    foreach ($year in $Years) {
        $annual = @($raw.data | Where-Object { $_.ano -eq $year })
        $rows = @{}
        if ($annual.Count -eq 1) {
            foreach ($row in $annual[0].listaDados) {
                if ($rows.ContainsKey([int]$row.idDelito) -or $row.delito.idDelito -ne $row.idDelito -or $row.delito.idGrupoDelito -ne 6) { throw 'Duplicate/inconsistent nature.' }
                $rows[[int]$row.idDelito] = $row
                $rawNames[[int]$row.idDelito] = $row.delito.delito
            }
        }
        $indicators = @{}
        foreach ($definition in $definitions) {
            $series = Normalize-Series $rows[[int]$definition.id] $year
            $indicators[$definition.key] = $series
        }
        $records[$id][[string]$year] = @{ population = $population[$id][[string]$year]; indicators = $indicators }
        # Totals already contain these parts: validate without adding them twice.
        foreach ($parts in @(@(30,133,49,46), @(36,132,131))) {
            $normal = @($parts | ForEach-Object { Normalize-Series $rows[[int]$_] $year })
            if (@($normal | Where-Object { $null -eq $_.count }).Count -eq 0) {
                for ($month = 0; $month -lt 12; $month++) {
                    $sum = 0
                    for ($j = 1; $j -lt $normal.Count; $j++) { $sum += $normal[$j].months[$month] }
                    if ($sum -ne $normal[0].months[$month]) { throw "Inconsistent composite $id $year $($parts[0]) month $month" }
                }
            }
        }
    }
    $files += File-Provenance $path ('https://www.ssp.sp.gov.br/v1/OcorrenciasMensais/RecuperaDadosMensaisAgrupados?ano=0&grupoDelito=6&tipoGrupo=MUNIC%C3%8DPIO&idGrupo=' + $city.codMunicipio)
    $processed++
    if (($processed % 100) -eq 0) { Write-Output "Validating SSP: $processed / 645" }
}
if ($records.Count -ne 645) { throw 'Incomplete municipality coverage.' }
$statePath = Join-Path $root 'estado-ssp.json'
$stateRaw = Get-Content -LiteralPath $statePath -Raw -Encoding UTF8 | ConvertFrom-Json
if (-not $stateRaw.success) { throw 'Invalid state totals.' }
$reconciliations = @()
foreach ($year in $Years) {
    $stateYear = @($stateRaw.data | Where-Object { $_.ano -eq $year })
    foreach ($definition in $definitions) {
        $stateRow = @($stateYear[0].listaDados | Where-Object { $_.idDelito -eq $definition.id })
        $expected = Normalize-Series $stateRow[0] $year
        $values = @($records.Values | ForEach-Object { $_[[string]$year].indicators[$definition.key].count })
        $available = @($values | Where-Object { $null -ne $_ }).Count
        $sum = ($values | Measure-Object -Sum).Sum
        $status = 'incomplete'
        if ($available -eq 645 -and $null -ne $expected.count) {
            if ($sum -ne $expected.count) { throw "State reconciliation failed $year $($definition.key): $sum vs $($expected.count)" }
            $status = 'matched'
        }
        $reconciliations += [ordered]@{ year = $year; indicator = $definition.key; municipalities = $available; municipalSum = $sum; stateTotal = $expected.count; status = $status }
    }
}
foreach ($definition in $definitions) { $definition['sourceLabel'] = $rawNames[[int]$definition.id] }
$files += File-Provenance $catalogPath 'https://www.ssp.sp.gov.br/v1/Municipios/RecuperaMunicipios'
$files += File-Provenance $statePath 'https://www.ssp.sp.gov.br/v1/OcorrenciasMensais/RecuperaDadosMensaisAgrupados?ano=0&grupoDelito=6&tipoGrupo=ESTADO&idGrupo=0'
$files += File-Provenance $populationPath 'https://servicodados.ibge.gov.br/api/v3/agregados/6579/periodos/2024%7C2025/variaveis/9324?localidades=N6[N3[35]]'
$manifest = [ordered]@{
    producer = 'SSP-SP'; page = 'https://www.ssp.sp.gov.br/estatistica/dados-mensais'; years = $Years; count = 645; indicators = $definitions
    denominator = 'IBGE, estimativas municipais, tabela 6579, variável 9324, mesmo ano do numerador. Não são as taxas oficiais da SSP/Seade.'
    formula = 'count / population(year) * 100000; sem arredondar antes da apresentação'
    geography = 'Município do local da ocorrência segundo o portal da SSP; não é residência da vítima nem limite de bairro.'
    coverageRule = 'Total anual somente com 12 meses publicados e valores mensais disponíveis. Zero é observado; ausente é null. Anos parciais não são publicados no app.'
    caveats = 'Registros policiais sujeitos a subnotificação e revisão. Taxas instáveis em pequenas populações; população residente não mede circulação ou turismo. Não representam probabilidade individual nem índice geral de segurança.'
    stateReconciliation = $reconciliations; files = $files
}
$output = [ordered]@{ years = $Years; indicators = $definitions; municipalities = $records; metadata = $manifest; crosswalk = $crosswalk }
# Publish only after every validation has passed.
[IO.File]::WriteAllText((Join-Path $root 'crosswalk.json'), ($crosswalk | ConvertTo-Json -Depth 8), $utf8)
[IO.File]::WriteAllText((Join-Path $root 'manifest.json'), ($manifest | ConvertTo-Json -Depth 12), $utf8)
[IO.File]::WriteAllText((Join-Path $root 'bundle.js'), ('window.SP_SECURITY = ' + ($output | ConvertTo-Json -Depth 18 -Compress) + ';'), $utf8)
Write-Output "Security validated: $($records.Count) municipalities, $($Years -join ','), $($definitions.Count) indicators."
$reconciliations | ForEach-Object { [pscustomobject]$_ } | Format-Table -AutoSize
