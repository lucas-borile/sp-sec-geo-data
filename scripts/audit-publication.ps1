param([string]$ReportPath='docs/results/publication-audit.json',[switch]$IncludeHistory)
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$findings=New-Object 'Collections.Generic.List[object]'
$checks=New-Object 'Collections.Generic.List[string]'
$rules=[ordered]@{
    private_key='-----BEGIN (RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----'
    aws_key='\b(?:AKIA|ASIA)[A-Z0-9]{16}\b'
    github_token='\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b'
    slack_token='\bxox[baprs]-[A-Za-z0-9-]{20,}\b'
    api_token='\b(?:sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{24,}|AIza[0-9A-Za-z_-]{35})\b'
    bearer_jwt='(?i)Bearer\s+eyJ[A-Za-z0-9_.-]{30,}'
    assigned_secret='(?i)(?:password|passwd|client_secret|api_key|access_token|refresh_token)[\x22\x27]?\s*[:=]\s*[\x22\x27][^\x22\x27\r\n]{6,}'
    local_user_path='(?i)(?:[A-Z]:[\\/]+Users[\\/]+|/Users/|/home/)[A-Za-z0-9_.-]+'
}
$localAccount=[Environment]::UserName
if($localAccount.Length -ge 4 -and $localAccount -notmatch '^(?i:runneradmin|runner|system|user|root|administrator)$'){$rules['local_account_name']='(?i)(?<![A-Za-z0-9_])'+[regex]::Escape($localAccount)+'(?![A-Za-z0-9_])'}
$extensions=@('.js','.json','.md','.ps1','.cs','.html','.css','.cmd','.txt','.log','.yaml','.yml','.toml','.ini','.config','.svg')
Push-Location $root
try {
    if(-not(Get-Command rg -ErrorAction SilentlyContinue)){throw 'ripgrep (rg) is required.'}
    $files=@(rg --files --hidden --no-require-git -g '!.git/**' | ForEach-Object {$_.Replace('\','/')})
    if($LASTEXITCODE -gt 1){throw 'Could not enumerate publication files.'}
    $trackedIgnored=@()
    $gitExists=Test-Path -LiteralPath '.git'
    if($IncludeHistory -and -not $gitExists){throw 'History review must run inside the Git repository.'}
    if($gitExists){
        if(-not(Get-Command git -ErrorAction SilentlyContinue)){throw 'Git metadata exists but git is unavailable; tracked files must be audited.'}
        $tracked=@(git ls-files --cached)
        if($LASTEXITCODE -ne 0){throw 'Could not inspect tracked files.'}
        $files=@(@($files)+@($tracked) | Sort-Object -Unique)
        $trackedIgnored=@(git ls-files --cached --ignored --exclude-standard)
        foreach($file in $trackedIgnored){$findings.Add(@{file=$file;rule='ignored_but_already_tracked'})}
    }
    $scanned=0;$pointWrappers=0;$embeddedImages=0;$excludedPaths=0
    foreach($file in $files){
        $relative=$file.Replace('\','/')
        if($relative -match '(^|/)(raw|archive|\.browser-test|\.server|\.aws|\.ssh|\.codex|\.claude)/' -or $relative -match '(^|/)\.env($|\.)' -and $relative -notmatch '\.env\.(example|sample)$' -or $relative -match '\.(pem|key|p8|p12|pfx|jks|keystore|har|dmp|sqlite|sqlite3|db|log)$'){
            $findings.Add(@{file=$relative;rule='local_or_private_file_in_publication'});$excludedPaths++;continue
        }
        if([IO.Path]::GetExtension($file).ToLowerInvariant() -notin $extensions){continue}
        if(-not(Test-Path -LiteralPath $file -PathType Leaf)){continue}
        $content=[IO.File]::ReadAllText((Join-Path $root $file));$scanned++
        # Encoded numeric records generate false token matches. Only skip the exact known wrapper.
        if($relative -match '^data/incidents/points/.+\.js$' -and $content -match '^window\.SP_INCIDENT_CHUNKS=window\.SP_INCIDENT_CHUNKS\|\|\{\};window\.SP_INCIDENT_CHUNKS\[''\d{4}-\d{2}''\]=''[A-Za-z0-9+/=]+'';\s*$'){$pointWrappers++;continue}
        # Preserve SVG text/metadata scanning; omit only embedded raster image bytes.
        if($relative.EndsWith('.svg')){$clean=[regex]::Replace($content,'data:image/[^;,\s]+;base64,[A-Za-z0-9+/=\r\n]+','[embedded raster]');if($clean.Length -ne $content.Length){$embeddedImages++};$content=$clean}
        foreach($rule in $rules.Keys){if([regex]::IsMatch($content,$rules[$rule])){$findings.Add(@{file=$relative;rule=$rule})}}
    }
    $checks.Add('Publication inventory respects .gitignore; tracked ignored files are checked when Git exists.')
    $checks.Add('Token/private-key patterns and local user paths scanned without printing matched values.')
    $checks.Add('Encoded point wrappers distinguished from credentials; production binary audit is a separate command.')
    $index=[IO.File]::ReadAllText((Join-Path $root 'data/incidents/index.js'))
    $catalog=$index.Substring($index.IndexOf('{'),$index.LastIndexOf('}')-$index.IndexOf('{')+1) | ConvertFrom-Json
    $catalogRules=[ordered]@{cpf='(?<!\d)(?:\d{3}\.\d{3}\.\d{3}-\d{2}|\d{11})(?!\d)';email='(?i)[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}';phone='(?<!\d)\(?\d{2}\)?[ -]?9?\d{4}-\d{4}(?!\d)'}
    $catalogFindings=@{}
    foreach($rule in $catalogRules.Keys){$count=0;foreach($name in $catalog.bairros){if([regex]::IsMatch($name,$catalogRules[$rule])){$count++}};$catalogFindings[$rule]=$count;if($count){$findings.Add(@{file='data/incidents/index.js';rule='bairro_'+$rule;count=$count})}}
    $residentialLabels=@($catalog.bairros | Where-Object {$_ -match '(?i)\b(resid[e\u00ea]ncia|casa da v[i\u00ed]tima)\b'}).Count
    $checks.Add('Free-text bairro catalog checked for CPF-shaped numbers, email and formatted phone numbers.')
    $historyCommits=0;$historyDiffs=0;$identityReviewCount=0
    if($IncludeHistory){
        $historyCommits=[int](git rev-list --all --count)
        if($LASTEXITCODE -ne 0){throw 'Could not enumerate history.'}
        $patchLines=@(git -c core.quotePath=false log --all --full-history --no-ext-diff --no-textconv --no-renames --format= -p -- . ':(exclude)data/incidents/points/**')
        if($LASTEXITCODE -ne 0){throw 'Could not read history patches.'}
        $patch=[string]::Join("`n",$patchLines)
        foreach($block in [regex]::Split($patch,'(?m)^diff --git ')){
            if(-not $block){continue};$historyDiffs++
            $header=($block -split "`n",2)[0];$path=if($header -match ' b/(.+)$'){$Matches[1].Trim('"')}else{'git-history'}
            $clean=[regex]::Replace($block,'data:image/[^;,\s]+;base64,[A-Za-z0-9+/=\r\n]+','[embedded raster]')
            foreach($rule in $rules.Keys){if([regex]::IsMatch($clean,$rules[$rule])){$findings.Add(@{file=$path;rule='history_'+$rule})}}
        }
        $messages=[string]::Join("`n",@(git log --all --format='%B'))
        if($LASTEXITCODE -ne 0){throw 'Could not review commit messages.'}
        foreach($rule in $rules.Keys){if([regex]::IsMatch($messages,$rules[$rule])){$findings.Add(@{file='git-commit-messages';rule='history_'+$rule})}}
        $identities=@(git log --all --format='%aN|%aE|%cN|%cE')
        if($LASTEXITCODE -ne 0){throw 'Could not review commit identities.'}
        $origin=git remote get-url origin
        $owner=if($origin -match '[:/]([^/:]+)/[^/]+(?:\.git)?$'){$Matches[1]}else{''}
        foreach($identity in $identities){
            $fields=$identity -split '\|';if($fields.Count -ne 4){throw 'Unexpected Git identity format.'}
            $privateEmail=@($fields[1],$fields[3] | Where-Object {$_ -notmatch '@users\.noreply\.github\.com$|^noreply@github\.com$|^noreply@noreply\.github\.com$'})
            $unexpectedName=@($fields[0],$fields[2] | Where-Object {$_ -ne $owner -and $_ -notin @('GitHub','github-actions[bot]')})
            if($privateEmail.Count -or $unexpectedName.Count){$identityReviewCount++}
        }
        if($identityReviewCount){$findings.Add(@{file='git-commit-identities';rule='identity_requires_review';count=$identityReviewCount})}
        $checks.Add('Reachable Git history patches, deleted text, commit messages and author/committer identities reviewed; matched values omitted.')
    }
    $report=[ordered]@{
        status=if($findings.Count){'review_required'}else{'no_credential_or_direct_identifier_pattern_found'}
        executedAt=[datetime]::UtcNow.ToString('o')
        candidateFiles=$files.Count;textFilesScanned=$scanned;pointWrappers=$pointWrappers;svgEmbeddedImages=$embeddedImages
        gitMetadataPresent=$gitExists;gitHistoryReviewed=$IncludeHistory.IsPresent;historyCommitsReviewed=$historyCommits;historyDiffsReviewed=$historyDiffs;gitIdentitiesRequiringReview=$identityReviewCount;trackedIgnoredFiles=$trackedIgnored.Count
        findings=$findings.ToArray();bairroPatternCounts=$catalogFindings;bairrosWithResidentialLabels=$residentialLabels
        checks=$checks.ToArray()
        containsIndividualEventData=$true
        publicationBlockedByTechnicalScan=($findings.Count -gt 0)
        limitations=@('Exact coordinates, occurrence day, usable local clock and crime nature remain public in the visualization package.','Bairro is unstructured source text and may describe a residence; pattern scanning is not anonymization.','No determination of legal confidentiality or permission to republish individual records.',$(if($IncludeHistory){'History review covers commits reachable by local refs; excludes numeric point bundles, binary media, unreachable objects and remote issues or attachments.'}else{'Git history is outside this scan.'}),'No matched credential or personal text is written into the report.')
    }
    $target=Join-Path $root $ReportPath
    [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target)) | Out-Null
    [IO.File]::WriteAllText($target,($report | ConvertTo-Json -Depth 8),[Text.UTF8Encoding]::new($false))
    Write-Output "Publication audit: $($report.status); $($files.Count) files; $($findings.Count) findings. Individual public event data is documented separately."
    if($findings.Count){exit 1}
} finally {Pop-Location}
