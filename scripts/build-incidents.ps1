param([switch]$Download, [switch]$Refresh)
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
$root=Join-Path $projectRoot 'data/incidents'
$utf8=New-Object Text.UTF8Encoding($false)
New-Item -ItemType Directory -Force (Join-Path $root 'raw'),(Join-Path $root 'points') | Out-Null
$years=@(2022,2023,2024,2025,2026)
$buildId=[datetime]::UtcNow.ToString('yyyyMMddTHHmmssfff')
$pointDirectory=Join-Path $root ('points/'+$buildId)
$sources=@()
foreach($year in $years){
    $path=Join-Path $root "raw/SPDadosCriminais_$year.xlsx"
    $url="https://www.ssp.sp.gov.br/assets/estatistica/transparencia/spDados/SPDadosCriminais_$year.xlsx"
    if($Download -and ($Refresh -or -not(Test-Path -LiteralPath $path))){
        $ProgressPreference='SilentlyContinue'
        Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 300 -OutFile ($path+'.part')
        Move-Item -LiteralPath ($path+'.part') -Destination $path -Force
    }
    if(-not(Test-Path -LiteralPath $path)){throw "Missing source: $path. Use -Download."}
    $sources+=@{file="raw/SPDadosCriminais_$year.xlsx";url=$url;sha256=(Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash;retrievedAt=(Get-Item -LiteralPath $path).LastWriteTimeUtc.ToString('o')}
}
$districtPath=Join-Path $root 'distritos.geojson'
$districtUrl='https://wfs.geosampa.prefeitura.sp.gov.br/geoserver/geoportal/wfs?service=WFS&version=1.0.0&request=GetFeature&typeName=geoportal:distrito_municipal&outputFormat=application/json&srsName=EPSG:4326'
if($Download -and ($Refresh -or -not(Test-Path -LiteralPath $districtPath))){Invoke-WebRequest -Uri $districtUrl -UseBasicParsing -TimeoutSec 60 -OutFile $districtPath}
$mapping=Get-Content (Join-Path $projectRoot 'data/security/crosswalk.json') -Raw -Encoding UTF8 | ConvertFrom-Json
Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.Web.Extensions
Add-Type -Path (Join-Path $PSScriptRoot 'IncidentWorkbook.cs') -ReferencedAssemblies System.IO.Compression,System.IO.Compression.FileSystem,System.Xml,System.Web.Extensions
$paths=[string[]]@($years | ForEach-Object {Join-Path $root "raw/SPDadosCriminais_$_.xlsx"})
$report=[IncidentWorkbook]::Build($paths,[string[]]$mapping.ibgeId,$districtPath,$pointDirectory,($years | Measure-Object -Maximum).Maximum,$true)
$reportJson=$report | ConvertTo-Json -Depth 12
$geo=Get-Content $districtPath -Raw -Encoding UTF8 | ConvertFrom-Json
if($geo.features.Count -ne 96){throw 'Expected 96 districts of São Paulo city.'}
$features=@($geo.features | ForEach-Object {[ordered]@{type='Feature';properties=@{name=$_.properties.nm_distrito_municipal;code=$_.properties.cd_distrito_municipal};geometry=$_.geometry}})
$districts=@{type='FeatureCollection';features=$features}
$sources+=@{file='distritos.geojson';url=$districtUrl;sha256=(Get-FileHash -LiteralPath $districtPath -Algorithm SHA256).Hash;retrievedAt=(Get-Item -LiteralPath $districtPath).LastWriteTimeUtc.ToString('o')}
$cities=@($report.Cities | ForEach-Object {$code=$_;$match=$mapping | Where-Object {$_.ibgeId -eq $code};@{id=$code;name=$match.ibgeName}})
$chunks=@()
for($i=0;$i -lt $report.MonthCount;$i++){
    $month=([datetime]'2022-01-01').AddMonths($i).ToString('yyyy-MM')
    $path=Join-Path $pointDirectory "$month.js"
    if(-not(Test-Path -LiteralPath $path)){throw "Missing point chunk $month"}
    $count=$report.MonthlyPoints[$month]
    $chunks+=@{month=$month;count=$count;file="points/$buildId/$month.js";sha256=(Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash}
}
foreach($source in $sources){
    if($source.file -like 'raw/*.xlsx'){
        $name=[IO.Path]::GetFileName($source.file)
        $observed=@($report.StatisticsMonths[$name] | ForEach-Object {([datetime]'2022-01-01').AddMonths($_).ToString('yyyy-MM')})
        $source.statisticsMonths=$observed
        $source.rows=$report.RowsByArchive[$name]
        $source.partial=$observed.Count -lt 12
    }
}
$latestYear=([datetime]$report.CoverageEnd).Year
$latestSource=$sources | Where-Object {$_.file -eq "raw/SPDadosCriminais_$latestYear.xlsx"}
$manifest=[ordered]@{
    producer='SSP-SP';page='https://www.ssp.sp.gov.br/estatistica/consultas';startDate='2022-01-01';endDate=$report.CoverageEnd;buildId=$buildId
    dateField='DATA_OCORRENCIA_BO';geographyField='CD_IBGE';archives=$years;recordVersion=2
    timeField='HORA_OCORRENCIA_BO';timePolicy='Minuto local publicado, sem conversão de fuso. Período incerto, hora inválida, meia-noite sem período declarado e horários conflitantes do mesmo BO ficam sem horário. Não usamos horário do registro como substituto.'
    latestYear=$latestYear;latestYearPartial=[bool]$latestSource.partial;monthCount=$report.MonthCount
    coverageBasis='Último mês encontrado em MES_ESTATISTICA e ANO_ESTATISTICA, antes dos filtros de localização; não inferido apenas a partir dos pontos. Não certifica a completude da publicação.'
    record='Um BO por cidade/unidade elaboradora/ano/número, com naturezas combinadas em catálogo. Coordenadas e data conflitantes excluem o BO.'
    coverage='Arquivos estatísticos SSP de 2022 a 2026. Inclui registros tardios nos arquivos importados; não inclui arquivos posteriores ou futuras revisões. Não equivale a todos os crimes nem à estatística oficial de ocorrências.'
    location='Somente coordenadas publicadas, não nulas, não zero e dentro da caixa aproximada de SP: lat -25.4..-19.7, lon -53.2..-44.0. Sem geocodificação de coordenadas omitidas.'
    bairro='Nome informado no BO, normalizado por município para filtro textual; não é limite oficial.'
    districts='96 distritos da capital, GeoSampa, limites atuais da coleta; associação espacial retrospectiva. Não são bairros.'
    binary='24 bytes little-endian: int32 latitude*1e6, int32 longitude*1e6, uint16 dias desde 2022-01-01, uint16 município, uint16 conjunto naturezas, uint16 distrito (1-based;0 ausente), uint32 bairro, uint16 máscara arquivos, uint16 minuto local+1 (1..1440;0 ausente/incerto/conflitante). Pacotes antigos usam zero neste campo.'
    sources=$sources;statistics=@{rows=$report.Rows;points=$report.Points;withTime=$report.WithTime;withoutTime=$report.WithoutTime;conflictingTimeBOs=$report.ConflictingTimeBOs;duplicates=$report.Duplicates;conflictingBOs=$report.Conflicts;afterCoverageBOs=$report.AfterCoverageBOs;invalidStatisticsRows=$report.InvalidStatisticsRows;missingIdentity=$report.MissingIdentity;invalidDate=$report.InvalidDate;outsidePeriod=$report.OutsidePeriod;missingLocation=$report.MissingLocation;outsideBounds=$report.OutsideBounds;invalidMunicipality=$report.InvalidMunicipality};chunks=$chunks
}
$bundle=[ordered]@{cities=$cities;natures=$report.Natures;natureSets=$report.NatureSets;bairros=$report.Bairros;districts=$report.Districts;metadata=$manifest}
# Each build has its own point files. Switch the index only after the complete package exists.
if(Test-Path -LiteralPath (Join-Path $root 'manifest.json')){
    $archive=Join-Path $root ('archive/'+$buildId)
    New-Item -ItemType Directory -Force $archive | Out-Null
    foreach($name in @('manifest.json','index.js','report.json')){Copy-Item -LiteralPath (Join-Path $root $name) -Destination (Join-Path $archive $name)}
}
[IO.File]::WriteAllText((Join-Path $pointDirectory 'report.json'),$reportJson,$utf8)
[IO.File]::WriteAllText((Join-Path $root 'report.json'),$reportJson,$utf8)
[IO.File]::WriteAllText((Join-Path $root 'manifest.json'),($manifest | ConvertTo-Json -Depth 12),$utf8)
[IO.File]::WriteAllText((Join-Path $root 'districts.js'),('window.SP_DISTRICTS='+($districts | ConvertTo-Json -Depth 40 -Compress)+';'),$utf8)
[IO.File]::WriteAllText((Join-Path $root 'index.js'),('window.SP_INCIDENTS='+($bundle | ConvertTo-Json -Depth 12 -Compress)+';'),$utf8)
Write-Output "Incidents: $($report.Points) unique located BOs, $($report.MonthCount) monthly chunks through $($report.CoverageEnd), 96 districts."
