param([switch]$Download,[switch]$Refresh)
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
$root=Join-Path $projectRoot 'data/neighborhoods'
$utf8=New-Object Text.UTF8Encoding($false)
New-Item -ItemType Directory -Force (Join-Path $root 'raw') | Out-Null
$path=Join-Path $root 'raw/SP_bairros_CD2022.zip'
$url='https://geoftp.ibge.gov.br/organizacao_do_territorio/malhas_territoriais/malhas_de_setores_censitarios__divisoes_intramunicipais/censo_2022/bairros/shp/UF/SP_bairros_CD2022.zip'
if($Download -and ($Refresh -or -not(Test-Path -LiteralPath $path))){$ProgressPreference='SilentlyContinue';Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 120 -OutFile ($path+'.part');Move-Item -LiteralPath ($path+'.part') -Destination $path -Force}
if(-not(Test-Path -LiteralPath $path)){throw 'Download the IBGE neighborhood archive with -Download.'}
Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -Path (Join-Path $PSScriptRoot 'NeighborhoodShapefile.cs') -ReferencedAssemblies System.Core,System.IO.Compression,System.IO.Compression.FileSystem,System.Web.Extensions
$geo=[NeighborhoodShapefile]::Read($path)
$known=@{};(Get-Content (Join-Path $projectRoot 'data/security/crosswalk.json') -Raw -Encoding UTF8 | ConvertFrom-Json) | ForEach-Object {$known[$_.ibgeId]=$_.ibgeName}
$buildId=[datetime]::UtcNow.ToString('yyyyMMddTHHmmssfff')
$output=Join-Path $root ('cities/'+$buildId)
New-Item -ItemType Directory -Force $output | Out-Null
$groups=@($geo.features | Group-Object { $_.properties.cityId } | Sort-Object Name)
$cities=@()
foreach($group in $groups){
    if(-not $known.ContainsKey($group.Name)){throw "Unknown municipality: $($group.Name)"}
    $collection=@{type='FeatureCollection';features=@($group.Group)}
    $file=Join-Path $output ($group.Name+'.js')
    [IO.File]::WriteAllText($file,('window.SP_NEIGHBORHOOD_CITIES=window.SP_NEIGHBORHOOD_CITIES||{};window.SP_NEIGHBORHOOD_CITIES['''+$group.Name+''']='+($collection | ConvertTo-Json -Depth 30 -Compress)+';'),$utf8)
    $cities+=@{id=$group.Name;name=$known[$group.Name];count=$group.Count;file=('cities/'+$buildId+'/'+$group.Name+'.js');sha256=(Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash}
}
$manifest=[ordered]@{producer='IBGE';product='Arquivo geoespacial de bairros do Censo 2022';reference=2022;sourceUrl=$url;sourceFile='raw/SP_bairros_CD2022.zip';sourceSha256=(Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash;retrievedAt=(Get-Item -LiteralPath $path).LastWriteTimeUtc.ToString('o');sourceCrs='SIRGAS 2000 geográfico, EPSG:4674';display='Coordenadas angulares da fonte, sem simplificação, usadas na visualização geográfica. Não representam limites legais atuais ou históricos de todos os anos.';featureCount=$geo.features.Count;municipalityCount=$cities.Count;totalMunicipalities=645;coverage='Somente bairros cadastrados pelo IBGE no Censo 2022. Ausência nesta base não implica ausência de bairros no município.';spatialFilter='Ponto-em-polígono com múltiplas partes e buracos, aplicado às coordenadas dos BOs; independente do texto BAIRRO do BO.';cities=$cities}
[IO.File]::WriteAllText((Join-Path $root 'manifest.json'),($manifest | ConvertTo-Json -Depth 12),$utf8)
[IO.File]::WriteAllText((Join-Path $root 'index.js'),('window.SP_NEIGHBORHOODS='+($manifest | ConvertTo-Json -Depth 12 -Compress)+';'),$utf8)
Write-Output "IBGE neighborhoods: $($geo.features.Count) polygons in $($cities.Count) municipalities."
$cities | ForEach-Object {[pscustomobject]$_} | Sort-Object count -Descending | Select-Object -First 12 name,count | Format-Table
