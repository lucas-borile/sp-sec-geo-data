param([string]$OutputPath='.pages-site/site')
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
$stagingRoot=[IO.Path]::GetFullPath((Join-Path $projectRoot '.pages-site'))
$destination=[IO.Path]::GetFullPath((Join-Path $projectRoot $OutputPath))
if(-not $destination.StartsWith($stagingRoot+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'Pages output must stay inside .pages-site.'}
if(Test-Path -LiteralPath $destination){throw 'Output already exists; choose a fresh output directory.'}
Push-Location $projectRoot
try {
    $files=@(rg --files --hidden --no-require-git data vendor)
    if($LASTEXITCODE -ne 0){throw 'Could not enumerate public assets.'}
    $files+=@(Get-ChildItem -LiteralPath $projectRoot -File | Where-Object {$_.Extension -in @('.html','.js','.css')} | Select-Object -ExpandProperty Name)
    $files+=@('LICENSE','THIRD_PARTY_NOTICES.md')
    $files=@($files | Sort-Object -Unique)
    $paths=New-Object 'Collections.Generic.HashSet[string]' ([StringComparer]::Ordinal)
    $bytes=0L
    foreach($relative in $files){
        $normalized=$relative.Replace('\','/')
        if($normalized -match '(^|/)(raw|archive|\.git|tests|scripts)/' -or $normalized -match '\.(xlsx|zip|ps1|cs)$'){throw "Unexpected Pages asset: $normalized"}
        $source=Join-Path $projectRoot $relative
        $target=Join-Path $destination $relative
        [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target)) | Out-Null
        [IO.File]::Copy($source,$target,$false)
        if((Get-FileHash -LiteralPath $source).Hash -ne (Get-FileHash -LiteralPath $target).Hash){throw "Pages copy differs: $normalized"}
        $paths.Add($normalized) | Out-Null
        $bytes+=(Get-Item -LiteralPath $target).Length
    }
    $versionedReferences=0
    foreach($relative in $files | Where-Object {[IO.Path]::GetExtension($_) -eq '.html'}){
        $htmlPath=Join-Path $destination $relative
        $html=[IO.File]::ReadAllText($htmlPath)
        $originalLength=(Get-Item -LiteralPath $htmlPath).Length
        foreach($match in [regex]::Matches($html,'\b(?:src|href)="([^"<>]+\.(?:js|css)(?:\?[^"<>]*)?)"')){
            $url=$match.Groups[1].Value
            if($url -match '^(?:https?:|data:|blob:|//)'){continue}
            $assetPath=($url -split '[?#]')[0]
            $asset=[IO.Path]::GetFullPath((Join-Path ([IO.Path]::GetDirectoryName($htmlPath)) $assetPath))
            if(-not $asset.StartsWith($destination+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw "Asset escapes Pages root: $relative"}
            $canonical=$asset.Substring($destination.Length+1).Replace('\','/')
            if(-not $paths.Contains($canonical)){throw "Missing asset or path case mismatch: $relative -> $canonical"}
            $version=(Get-FileHash -LiteralPath $asset -Algorithm SHA256).Hash.ToLowerInvariant()
            $separator=if($url.Contains('?')){'&'}else{'?'}
            $versionedUrl=$url+$separator+'v='+$version
            $html=$html.Replace($match.Value,$match.Value.Replace($url,$versionedUrl))
            $versionedReferences++
        }
        [IO.File]::WriteAllText($htmlPath,$html,[Text.UTF8Encoding]::new($false))
        $bytes+=(Get-Item -LiteralPath $htmlPath).Length-$originalLength
    }
    if(-not $versionedReferences){throw 'No versioned runtime assets were emitted.'}
    if($bytes -ge 1000000000){throw 'Pages site exceeds 1 GB.'}
    function Read-PublicIndex([string]$RelativePath){
        $text=[IO.File]::ReadAllText((Join-Path $projectRoot $RelativePath))
        return ($text.Substring($text.IndexOf('{'),$text.LastIndexOf('}')-$text.IndexOf('{')+1) | ConvertFrom-Json)
    }
    $incidents=Read-PublicIndex 'data/incidents/index.js'
    $neighborhoods=Read-PublicIndex 'data/neighborhoods/index.js'
    $flags=Read-PublicIndex 'data/flags/index.js'
    $dynamicPaths=@($incidents.metadata.chunks | ForEach-Object {'data/incidents/'+$_.file})
    $dynamicPaths+=@($neighborhoods.cities | ForEach-Object {'data/neighborhoods/'+$_.file})
    $dynamicPaths+=@($flags.municipalities.PSObject.Properties | Where-Object {$_.Value.file} | ForEach-Object {'data/flags/'+$_.Value.file})
    foreach($path in $dynamicPaths){if(-not $paths.Contains($path)){throw "Missing dynamic asset or path case mismatch: $path"}}
    # Windows is case insensitive; GitHub Pages is not. Match exact staged paths.
    $references=0
    foreach($relative in $files | Where-Object {[IO.Path]::GetExtension($_) -in @('.html','.css')}){
        $content=[IO.File]::ReadAllText((Join-Path $destination $relative))
        $patterns=if([IO.Path]::GetExtension($relative) -eq '.html'){@('\b(?:src|href)="([^"<>]+)"')}else{@('url\([\x22\x27]?([^\)\x22\x27]+)[\x22\x27]?\)')}
        foreach($pattern in $patterns){foreach($match in [regex]::Matches($content,$pattern)){
            $url=$match.Groups[1].Value
            if($url -match '^(?:https?:|data:|blob:|mailto:|#)'){continue}
            if($url.StartsWith('/')){throw "Root-relative asset is incompatible with a project site: $relative"}
            $url=($url -split '[?#]')[0]
            if(-not $url){continue}
            $resolved=[IO.Path]::GetFullPath((Join-Path ([IO.Path]::GetDirectoryName((Join-Path $destination $relative))) $url))
            if(-not $resolved.StartsWith($destination+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw "Asset escapes Pages root: $relative"}
            $canonical=$resolved.Substring($destination.Length+1).Replace('\','/')
            if(-not $paths.Contains($canonical)){throw "Missing asset or path case mismatch: $relative -> $canonical"}
            $references++
        }}
    }
    [IO.File]::WriteAllText((Join-Path $destination '.nojekyll'),'',[Text.UTF8Encoding]::new($false))
    $report=[ordered]@{status='passed';executedAt=[datetime]::UtcNow.ToString('o');files=$files.Count+1;bytes=$bytes;localReferences=$references;dynamicReferences=$dynamicPaths.Count;versionedAssetReferences=$versionedReferences;projectPath='/sp-sec-geo-data/';backendRequired=$false;checks=@('Public runtime assets only; no scripts, tests, raw archives or Git metadata.','HTML and CSS local paths resolve with exact case below the project path.','All indexed incident chunks, municipal neighborhood files and flag images exist with exact case.','Runtime code and data preserve source checksums; HTML references scripts and styles by content version.','Published site is below the GitHub Pages 1 GB limit.')}
    [IO.File]::WriteAllText((Join-Path $projectRoot 'docs/results/pages-build.json'),($report | ConvertTo-Json -Depth 4),[Text.UTF8Encoding]::new($false))
    [pscustomobject]@{Directory=$destination;Files=$report.files;MiB=[math]::Round($bytes/1MB,2);References=$references}
} finally {Pop-Location}
