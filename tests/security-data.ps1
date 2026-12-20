$ErrorActionPreference = 'Stop'
. (Join-Path (Split-Path -Parent $PSScriptRoot) 'scripts/build-security.ps1') -FunctionsOnly
$checks = New-Object 'Collections.Generic.List[string]'
function Check([string]$Name, [bool]$Condition) {
    if (-not $Condition) { throw "FAILED: $Name" }
    $checks.Add($Name)
}
function Fixture([int]$Published = 12) {
    $record = @{ ano = 2025; publicado = $Published; total = 0; idDelito = 38 }
    foreach ($month in $months) { $record[$month] = 0 }
    return [pscustomobject]$record
}
$zero = Normalize-Series (Fixture) 2025
Check 'Published zeros remain observed zero' ($zero.count -eq 0 -and $zero.months.Count -eq 12 -and $zero.months[11] -eq 0)
$partial = Normalize-Series (Fixture 10) 2025
Check 'Unpublished zero placeholders become null, with no annual total' ($null -eq $partial.count -and $null -eq $partial.months[10] -and $null -eq $partial.months[11] -and $partial.months[9] -eq 0)
$missing = Fixture
$missing.janeiro = $null
$result = Normalize-Series $missing 2025
Check 'Missing month never becomes zero or a complete annual total' ($null -eq $result.count -and $null -eq $result.months[0])
$absent = Normalize-Series $null 2025
Check 'Absent indicator has twelve null months' ($null -eq $absent.count -and $absent.months.Count -eq 12 -and @($absent.months | Where-Object { $null -ne $_ }).Count -eq 0)
$invalid = Fixture
$invalid.janeiro = 1
$rejected = $false
try { Normalize-Series $invalid 2025 | Out-Null } catch { $rejected = $true }
Check 'Source total inconsistent with monthly sum is rejected' $rejected
$invalid = Fixture
$invalid.janeiro = -1
$rejected = $false
try { Normalize-Series $invalid 2025 | Out-Null } catch { $rejected = $true }
Check 'Negative counts are rejected' $rejected
$invalid = Fixture
$invalid.janeiro = 0.5
$rejected = $false
try { Normalize-Series $invalid 2025 | Out-Null } catch { $rejected = $true }
Check 'Fractional counts are rejected' $rejected
$manifest = Get-Content (Join-Path (Split-Path -Parent $PSScriptRoot) 'data/security/manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
Check 'Sixteen statewide reconciliations match with full municipal coverage' ($manifest.stateReconciliation.Count -eq 16 -and @($manifest.stateReconciliation | Where-Object { $_.status -ne 'matched' -or $_.municipalities -ne 645 }).Count -eq 0)
$mapping = Get-Content (Join-Path (Split-Path -Parent $PSScriptRoot) 'data/security/crosswalk.json') -Raw -Encoding UTF8 | ConvertFrom-Json
Check 'Three explicit aliases and 645 unique municipality links' ($mapping.Count -eq 645 -and @($mapping.ibgeId | Sort-Object -Unique).Count -eq 645 -and @($mapping | Where-Object { $_.method -eq 'reviewed-alias' }).Count -eq 3)
$report = [ordered]@{ status = 'passed'; checks = @($checks); executedAt = [datetime]::UtcNow.ToString('o') }
[IO.File]::WriteAllText((Join-Path $PSScriptRoot 'security-data-results.json'), ($report | ConvertTo-Json -Depth 8), (New-Object Text.UTF8Encoding($false)))
Write-Output "Security data: $($checks.Count) checks passed."
