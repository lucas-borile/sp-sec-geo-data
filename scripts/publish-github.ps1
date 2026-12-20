param([ValidateSet('public','private')][string]$Visibility='public')
$ErrorActionPreference='Stop'
foreach($command in @('git','gh','rg')){
    if(-not(Get-Command $command -ErrorAction SilentlyContinue)){throw "Required command not found: $command. See docs/publicacao.md."}
}
& gh auth status
if($LASTEXITCODE -ne 0){throw 'Authenticate first with gh auth login.'}
$githubLogin=& gh api user --jq .login
if($LASTEXITCODE -ne 0 -or $githubLogin -ne 'lucas-borile'){throw 'Authenticate as lucas-borile before publishing.'}
& gh auth setup-git
if($LASTEXITCODE -ne 0){throw 'Could not configure GitHub authentication.'}
$export=& (Join-Path $PSScriptRoot 'prepare-repository.ps1')
Push-Location $export.Directory
try {
    & git init --initial-branch=main
    if($LASTEXITCODE -ne 0){throw 'Could not initialize the clean export.'}
    & git config --local user.name 'lucas-borile'
    if($LASTEXITCODE -ne 0){throw 'Could not set local commit author.'}
    & git config --local user.email '67245501+lucas-borile@users.noreply.github.com'
    if($LASTEXITCODE -ne 0){throw 'Could not set local commit email.'}
    & git add --all
    if($LASTEXITCODE -ne 0){throw 'Could not stage export.'}
    & git commit -m 'Initial release: SP Sec Geo Data'
    if($LASTEXITCODE -ne 0){throw 'Could not commit export.'}
    & gh repo create 'lucas-borile/sp-sec-geo-data' "--$Visibility" --description 'Mapa interativo de seguranca publica do estado de Sao Paulo' --source . --remote origin --push
    if($LASTEXITCODE -ne 0){throw 'Repository creation or push failed. The committed export is preserved; inspect it before retrying.'}
    Write-Host 'Published: https://github.com/lucas-borile/sp-sec-geo-data'
} finally {Pop-Location}
