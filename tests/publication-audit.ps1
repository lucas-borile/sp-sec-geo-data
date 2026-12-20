$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
$fixture=[IO.Path]::GetFullPath((Join-Path $projectRoot ('.browser-test/privacy-history-'+[guid]::NewGuid().ToString('N'))))
if(-not $fixture.StartsWith($projectRoot+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'Fixture escaped project root.'}
if(-not(Get-Command git -ErrorAction SilentlyContinue)){throw 'Git is required for publication audit tests.'}
[IO.Directory]::CreateDirectory((Join-Path $fixture 'scripts')) | Out-Null
[IO.Directory]::CreateDirectory((Join-Path $fixture 'data/incidents')) | Out-Null
Copy-Item -LiteralPath (Join-Path $projectRoot 'scripts/audit-publication.ps1') -Destination (Join-Path $fixture 'scripts/audit-publication.ps1')
[IO.File]::WriteAllText((Join-Path $fixture 'data/incidents/index.js'),'window.SP_INCIDENTS={"bairros":[]};')
[IO.File]::WriteAllText((Join-Path $fixture '.gitignore'),"audit-*.json`n")
$syntheticToken='gh'+'p_'+('A'*36)
$syntheticPath='C:'+([char]92)+'Us'+'ers'+([char]92)+'fixture-person'+([char]92)+'project'
[IO.File]::WriteAllText((Join-Path $fixture 'private-fixture.txt'),$syntheticToken+"`n"+$syntheticPath)
git -C $fixture init --initial-branch=main -q
if($LASTEXITCODE -ne 0){throw 'Could not initialize fixture repository.'}
git -C $fixture config user.name audit-fixture
git -C $fixture config user.email fixture@example.invalid
git -C $fixture remote add origin https://github.com/audit-fixture/example.git
git -C $fixture add --all
git -C $fixture commit -qm 'Add synthetic fixture'
if($LASTEXITCODE -ne 0){throw 'Could not commit fixture.'}
Remove-Item -LiteralPath (Join-Path $fixture 'private-fixture.txt')
git -C $fixture config user.email 123+audit-fixture@users.noreply.github.com
git -C $fixture add --all
git -C $fixture commit -qm 'Remove synthetic fixture'
if($LASTEXITCODE -ne 0){throw 'Could not update fixture.'}
$audit=Join-Path $fixture 'scripts/audit-publication.ps1'
powershell -NoProfile -ExecutionPolicy Bypass -File $audit -ReportPath audit-current.json
if($LASTEXITCODE -ne 0){throw 'Clean working tree was incorrectly blocked.'}
powershell -NoProfile -ExecutionPolicy Bypass -File $audit -IncludeHistory -ReportPath audit-history.json
if($LASTEXITCODE -ne 1){throw 'Historical synthetic exposures were not blocked.'}
$reportText=[IO.File]::ReadAllText((Join-Path $fixture 'audit-history.json'))
$report=$reportText | ConvertFrom-Json
if(-not($report.findings | Where-Object {$_.rule -eq 'history_github_token'})){throw 'Deleted synthetic token was not detected.'}
if(-not($report.findings | Where-Object {$_.rule -eq 'history_local_user_path'})){throw 'Deleted synthetic local path was not detected.'}
if($report.gitIdentitiesRequiringReview -ne 1){throw 'Historical private email was not detected.'}
if($reportText.Contains($syntheticToken) -or $reportText.Contains('fixture@example.invalid') -or $reportText.Contains('fixture-person')){throw 'Audit report exposed matched values.'}
$result=@{status='passed';executedAt=[datetime]::UtcNow.ToString('o');checks=@('Clean working tree passes while deleted historical token and user path are detected.','Historical commit email is reviewed even after switching to noreply.','Findings contain rules and paths, never matched secret or personal values.')}
[IO.File]::WriteAllText((Join-Path $PSScriptRoot 'publication-audit-results.json'),($result | ConvertTo-Json -Depth 4),[Text.UTF8Encoding]::new($false))
Write-Output 'Publication audit self-test: 3 checks passed.'
$global:LASTEXITCODE=0
