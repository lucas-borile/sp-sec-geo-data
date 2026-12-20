param([switch]$RequireSource)
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
$root=Join-Path $projectRoot 'data/neighborhoods'
Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -Path (Join-Path $projectRoot 'scripts/NeighborhoodShapefile.cs') -ReferencedAssemblies System.Core,System.IO.Compression,System.IO.Compression.FileSystem,System.Web.Extensions
$checks=New-Object 'Collections.Generic.List[string]'
function Check([string]$Name,[bool]$Condition){if(-not $Condition){throw "FAILED: $Name"};$checks.Add($Name)}
$rings=New-Object 'Collections.Generic.List[Collections.Generic.List[double[]]]'
foreach($coordinates in @(@(@(0,0),@(0,4),@(4,4),@(4,0),@(0,0)),@(@(1,1),@(3,1),@(3,3),@(1,3),@(1,1)),@(@(5,0),@(5,2),@(7,2),@(7,0),@(5,0)))){
    $ring=New-Object 'Collections.Generic.List[double[]]';foreach($point in $coordinates){$ring.Add([double[]]$point)};$rings.Add($ring)
}
$converted=[NeighborhoodShapefile]::Geometry($rings)
Check 'Shapefile exteriors, holes and islands remain separate in GeoJSON' ($converted.type -eq 'MultiPolygon' -and $converted.coordinates.Count -eq 2 -and $converted.coordinates[0].Count -eq 2 -and $converted.coordinates[1].Count -eq 1)
$manifest=Get-Content (Join-Path $root 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$sourcePath=Join-Path $root $manifest.sourceFile
$sourceAvailable=Test-Path -LiteralPath $sourcePath -PathType Leaf
if($RequireSource -and -not $sourceAvailable){throw 'Source archive required but absent. Download the IBGE archive before running with -RequireSource.'}
$expected=$null
$skippedChecks=@()
if($sourceAvailable){
    Check 'Source archive SHA-256 matches its provenance' ((Get-FileHash -LiteralPath $sourcePath -Algorithm SHA256).Hash -eq $manifest.sourceSha256)
    $source=[NeighborhoodShapefile]::Read($sourcePath)
    Check 'SHP/DBF pair has 2170 valid coded polygons in the expected source CRS' ($source.features.Count -eq 2170 -and $source.sourceCrs.Contains('SIRGAS_2000'))
    $expected=New-Object 'Collections.Generic.HashSet[string]';foreach($feature in $source.features){[void]$expected.Add($feature.properties.code)}
} else {
    $skippedChecks=@('Original archive hash and SHP/DBF source reconciliation: raw IBGE archive is local and not versioned.')
    Write-Output 'Original IBGE archive absent; validating all published packages against their manifest.'
}
$actual=New-Object 'Collections.Generic.HashSet[string]'
$known=@{};(Get-Content (Join-Path $projectRoot 'data/security/crosswalk.json') -Raw -Encoding UTF8 | ConvertFrom-Json)|ForEach-Object {$known[$_.ibgeId]=$true}
$total=0
foreach($city in $manifest.cities){
    $path=Join-Path $root $city.file
    if(-not $known.ContainsKey($city.id)){throw "Unknown city: $($city.id)"}
    if((Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ne $city.sha256){throw "Hash mismatch: $($city.id)"}
    $text=[IO.File]::ReadAllText($path);$prefix="window.SP_NEIGHBORHOOD_CITIES['"+$city.id+"']=";$start=$text.IndexOf($prefix)
    if($start -lt 0){throw 'Invalid city wrapper.'}
    $geo=$text.Substring($start+$prefix.Length).TrimEnd(';')|ConvertFrom-Json
    if($geo.features.Count -ne $city.count){throw "Coverage mismatch: $($city.id)"}
    foreach($feature in $geo.features){
        if($feature.properties.cityId -ne $city.id -or $feature.properties.reference -ne 2022 -or -not $feature.properties.code -or ($sourceAvailable -and -not $expected.Contains($feature.properties.code)) -or -not $actual.Add($feature.properties.code)){throw 'Invalid or duplicated neighborhood.'}
        if($feature.geometry.type -notin @('Polygon','MultiPolygon') -or $feature.bbox.Count -ne 4){throw 'Invalid geometry.'}
    }
    $total+=$geo.features.Count
}
Check 'All municipal packages match manifest references, unique codes, counts and hashes' ($total -eq 2170 -and $actual.Count -eq $total -and (-not $sourceAvailable -or $actual.SetEquals($expected)))
Check 'Coverage is explicit for 58 of 645 municipalities' ($manifest.municipalityCount -eq 58 -and $manifest.cities.Count -eq 58 -and $manifest.totalMunicipalities -eq 645)
Check 'Santos coverage has 70 neighborhoods and Guarulhos 47' (($manifest.cities|Where-Object {$_.id -eq '3548500'}).count -eq 70 -and ($manifest.cities|Where-Object {$_.id -eq '3518800'}).count -eq 47)
Check 'Capital districts and municipalities without this IBGE coverage are not mislabeled as neighborhoods' ($manifest.cities.id -notcontains '3550308' -and $manifest.cities.id -notcontains '3509502')
$result=@{status='passed';checks=@($checks);skippedChecks=$skippedChecks;sourceArchiveVerified=$sourceAvailable;municipalities=58;neighborhoods=$total;executedAt=[datetime]::UtcNow.ToString('o')}
[IO.File]::WriteAllText((Join-Path $PSScriptRoot 'neighborhoods-data-results.json'),($result|ConvertTo-Json -Depth 6),(New-Object Text.UTF8Encoding($false)))
Write-Output "Neighborhoods data: $($checks.Count) checks passed; $total published polygons audited; source archive verified: $sourceAvailable."
