param()
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
Push-Location $projectRoot
try {
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'audit-publication.ps1') | Out-Host
    if($LASTEXITCODE -ne 0){throw 'Publication audit failed; no export created.'}
    $files=@(rg --files --hidden --no-require-git -g '!.git/**' | Sort-Object)
    if($LASTEXITCODE -ne 0 -or -not $files.Count){throw 'Could not enumerate publication files.'}
    $releaseRoot=[IO.Path]::GetFullPath((Join-Path $projectRoot '.release'))
    $releaseName='sp-sec-geo-data-'+[datetime]::UtcNow.ToString('yyyyMMddTHHmmssfffZ')
    $destination=[IO.Path]::GetFullPath((Join-Path $releaseRoot $releaseName))
    if(-not $destination.StartsWith($releaseRoot+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'Export must stay inside .release.'}
    if(Test-Path -LiteralPath $destination){throw 'Export already exists.'}
    [IO.Directory]::CreateDirectory($destination) | Out-Null
    $inventory=New-Object 'Collections.Generic.List[object]'
    foreach($relative in $files){
        $source=Join-Path $projectRoot $relative
        $target=[IO.Path]::GetFullPath((Join-Path $destination $relative))
        if(-not $target.StartsWith($destination+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'Invalid relative publication path.'}
        [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target)) | Out-Null
        [IO.File]::Copy($source,$target,$false)
        $sourceHash=(Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash
        $targetHash=(Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash
        if($sourceHash -ne $targetHash){throw "Export checksum mismatch: $relative"}
        $size=(Get-Item -LiteralPath $target).Length
        if($size -ge 100MB){throw "File exceeds the regular GitHub upload limit: $relative"}
        $inventory.Add([pscustomobject]@{path=$relative.Replace('\','/');bytes=$size;sha256=$targetHash.ToLowerInvariant()})
    }
    $report=[ordered]@{repository='lucas-borile/sp-sec-geo-data';createdAt=[datetime]::UtcNow.ToString('o');files=$inventory.Count;bytes=($inventory | Measure-Object bytes -Sum).Sum;inventory=$inventory.ToArray()}
    $reportPath=Join-Path $releaseRoot ($releaseName+'.inventory.json')
    [IO.File]::WriteAllText($reportPath,($report | ConvertTo-Json -Depth 5),[Text.UTF8Encoding]::new($false))
    [pscustomobject]@{Directory=$destination;Files=$report.files;MiB=[math]::Round($report.bytes/1MB,2);Inventory=$reportPath}
} finally {Pop-Location}
