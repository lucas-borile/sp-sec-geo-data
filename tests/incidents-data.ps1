$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.Web.Extensions
Add-Type -Path (Join-Path $projectRoot 'scripts/IncidentWorkbook.cs') -ReferencedAssemblies System.IO.Compression,System.IO.Compression.FileSystem,System.Xml,System.Web.Extensions
$checks=New-Object 'Collections.Generic.List[string]'
function Check([string]$Name,[bool]$Condition){if(-not $Condition){throw "FAILED: $Name"};$checks.Add($Name)}
$fixture=Join-Path $projectRoot ('.browser-test/incident-fixture-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force $fixture | Out-Null
function Write-Workbook([string]$Path,[string]$CityHeader,[object[]]$Rows,[int]$SchemaYear=2022,[int]$StatisticsMonth=0){
    $baseHeaders=@('NOME_DEPARTAMENTO','NOME_DELEGACIA',$CityHeader,'NUM_BO','ANO_BO','DATA_OCORRENCIA_BO','LATITUDE','LONGITUDE','CD_IBGE','NATUREZA_APURADA','BAIRRO')
    $headers=@($baseHeaders)
    if($SchemaYear -ge 2025){$headers=@($baseHeaders[0..5])+@('DESCR_TIPOLOCAL')+@($baseHeaders[6..10])}
    if($SchemaYear -ge 2026){$headers=@($headers | ForEach-Object {if($_ -eq 'CD_IBGE'){'COD IBGE'}else{$_}})}
    if($StatisticsMonth -gt 0){$headers+=@('MES_ESTATISTICA','ANO_ESTATISTICA')}
    $xml=New-Object Text.StringBuilder
    [void]$xml.Append('<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>')
    $all=@(,$headers)+$Rows
    for($r=0;$r -lt $all.Count;$r++){
        [void]$xml.Append('<row r="'+($r+1)+'">')
        for($c=0;$c -lt $headers.Count;$c++){
            if($r -eq 0){$rawValue=$headers[$c]}
            elseif($headers[$c] -eq 'DESCR_TIPOLOCAL'){$rawValue='Via Pública'}
            elseif($headers[$c] -eq 'MES_ESTATISTICA'){$rawValue=$StatisticsMonth}
            elseif($headers[$c] -eq 'ANO_ESTATISTICA'){$rawValue=$SchemaYear}
            else{$name=if($headers[$c] -eq 'COD IBGE'){'CD_IBGE'}else{$headers[$c]};$rawValue=$Rows[$r-1][$baseHeaders.IndexOf($name)]}
            $value=[Security.SecurityElement]::Escape([string]$rawValue)
            [void]$xml.Append('<c r="'+[char](65+$c)+($r+1)+'" t="inlineStr"><is><t>'+ $value +'</t></is></c>')
        }
        [void]$xml.Append('</row>')
    }
    [void]$xml.Append('</sheetData></worksheet>')
    $zip=[IO.Compression.ZipFile]::Open($Path,[IO.Compression.ZipArchiveMode]::Create)
    try{$entry=$zip.CreateEntry('xl/worksheets/sheet1.xml');$writer=New-Object IO.StreamWriter($entry.Open(),(New-Object Text.UTF8Encoding($false)));try{$writer.Write($xml.ToString())}finally{$writer.Dispose()}}finally{$zip.Dispose()}
}
function Row([string]$Number,[string]$Date='44562',[string]$Lat='-23.55',[string]$Lon='-46.63',[string]$Nature='FURTO',[string]$Year='2022'){
    return ,@('DEP','DP TESTE','S.PAULO',$Number,$Year,$Date,$Lat,$Lon,'3550308',$Nature,'Centro')
}
$rows=@((Row 'A'),(Row 'A' '44562' '-23.55' '-46.63' 'ROUBO'),(Row 'B' '44592'),(Row 'D' '44562' '0' '0'),(Row 'E' '44561'),(Row 'F' 'NULL'),(Row 'G' '44562' '-10' '-46.63'),(Row 'H'),(Row 'H' '44562' '-23.551'),(Row 'I'))
$path2022=Join-Path $fixture '2022.xlsx';$path2023=Join-Path $fixture '2023.xlsx'
Write-Workbook $path2022 'CIDADE' $rows
Write-Workbook $path2023 'NOME_MUNICIPIO' @(,(Row 'C' '2023-07-01' '-23.55' '-46.63' 'FURTO' '2023'))
$districtPath=Join-Path $fixture 'districts.json'
$districtJson='{"features":[{"properties":{"nm_distrito_municipal":"TESTE","cd_distrito_municipal":"1"},"geometry":{"type":"Polygon","coordinates":[[[-47,-24],[-46,-24],[-46,-23],[-47,-23],[-47,-24]]]}}]}'
[IO.File]::WriteAllText($districtPath,$districtJson)
$report=[IncidentWorkbook]::Build([string[]]@($path2022,$path2023),[string[]]@('3550308'),$districtPath,(Join-Path $fixture 'points'))
Check 'Both workbook schemas and Excel/ISO occurrence dates are supported' ($report.Rows -eq 11 -and $report.Points -eq 4)
Check 'Repeated BO natures are combined, not plotted twice' ($report.Duplicates -eq 2 -and @($report.NatureSets | Where-Object {$_.Length -eq 2}).Count -eq 1)
Check 'Distinct BOs at identical coordinates are preserved' ($report.MonthlyPoints['2022-01'] -eq 3)
Check 'Missing and implausible coordinates are excluded' ($report.MissingLocation -eq 1 -and $report.OutsideBounds -eq 1)
Check 'Occurrence dates outside the period are excluded without registration-date fallback' ($report.InvalidDate -eq 1 -and $report.OutsidePeriod -eq 1)
Check 'Conflicting locations exclude the whole BO' ($report.Conflicts -eq 1 -and $report.UniqueCandidates -eq 5)
Check 'Spatial district assignment uses polygon coordinates' ([IncidentWorkbook]::AuditChunk((Join-Path $fixture 'points/2022-01.js'),0,1,$report.NatureSets.Count,$report.Bairros.Count,1) -eq 3)
$path2024=Join-Path $fixture '2024.xlsx';$path2025=Join-Path $fixture '2025.xlsx';$path2026=Join-Path $fixture '2026.xlsx'
Write-Workbook $path2024 'NOME_MUNICIPIO' @(,(Row 'LEAP' '2024-02-29' '-23.55' '-46.63' 'FURTO' '2024')) 2024 12
Write-Workbook $path2025 'NOME_MUNICIPIO' @(,(Row 'END25' '2025-12-31' '-23.55' '-46.63' 'FURTO' '2025')) 2025 12
Write-Workbook $path2026 'NOME_MUNICIPIO' @((Row 'OCT26' '2026-10-31' '-23.55' '-46.63' 'FURTO' '2026'),(Row 'FUTURE26' '2026-11-01' '-23.55' '-46.63' 'FURTO' '2026')) 2026 10
$expanded=[IncidentWorkbook]::Build([string[]]@($path2022,$path2023,$path2024,$path2025,$path2026),[string[]]@('3550308'),$districtPath,(Join-Path $fixture 'expanded'),2026)
Check '2024 leap day and shifted 2025/2026 columns are imported' ($expanded.Points -eq 7 -and $expanded.MonthlyPoints['2024-02'] -eq 1 -and $expanded.MonthlyPoints['2025-12'] -eq 1)
Check '2026 coverage ends at observed statistical month, before coordinate filters' ($expanded.MonthCount -eq 58 -and $expanded.CoverageEnd -eq '2026-10-31' -and $expanded.StatisticsMonths['2026.xlsx'][0] -eq 57)
Check 'Unpublished future months are absent rather than fabricated zeros' ($expanded.AfterCoverageBOs -eq 1 -and -not $expanded.MonthlyPoints.ContainsKey('2026-11') -and -not(Test-Path (Join-Path $fixture 'expanded/2026-11.js')))
Check 'New source archive bits remain traceable in the binary' ([IncidentWorkbook]::AuditChunk((Join-Path $fixture 'expanded/2026-10.js'),57,1,$expanded.NatureSets.Count,$expanded.Bairros.Count,1,31) -eq 1)
$root=Join-Path $projectRoot 'data/incidents'
$manifest=Get-Content (Join-Path $root 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$sourceReport=Get-Content (Join-Path $root 'report.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$sum=0
for($month=0;$month -lt $manifest.chunks.Count;$month++){
    $chunk=$manifest.chunks[$month];$path=Join-Path $root $chunk.file
    $count=[IncidentWorkbook]::AuditChunk($path,$month,645,$sourceReport.NatureSets.Count,$sourceReport.Bairros.Count,96,((1 -shl $manifest.archives.Count)-1))
    if($count -ne $chunk.count -or (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ne $chunk.sha256){throw "Chunk failed: $($chunk.month)"}
    $sum+=$count
}
Check 'All production months have valid dates, coordinates, catalog references and hashes' ($sum -eq $manifest.statistics.points -and $sum -gt 0)
$accounted=$sourceReport.MissingIdentity+$sourceReport.InvalidDate+$sourceReport.OutsidePeriod+$sourceReport.MissingLocation+$sourceReport.OutsideBounds+$sourceReport.InvalidMunicipality+$sourceReport.Duplicates+$sourceReport.UniqueCandidates
Check 'Source rows and unique BO exclusions reconcile' ($accounted -eq $sourceReport.Rows -and $sourceReport.UniqueCandidates-$sourceReport.Conflicts-$sourceReport.AfterCoverageBOs -eq $sourceReport.Points)
$result=@{status='passed';checks=@($checks);points=$sum;executedAt=[datetime]::UtcNow.ToString('o')}
[IO.File]::WriteAllText((Join-Path $PSScriptRoot 'incidents-data-results.json'),($result | ConvertTo-Json -Depth 6),(New-Object Text.UTF8Encoding($false)))
Write-Output "Incidents data: $($checks.Count) checks passed; $sum production points audited."
