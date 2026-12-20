param([Parameter(Mandatory=$true)][string]$PreviousBuildId)
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$manifest=Get-Content (Join-Path $root 'data/incidents/manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if($PreviousBuildId -notmatch '^\d{8}T\d+$' -or $PreviousBuildId -eq $manifest.buildId){throw 'Choose the prior, distinct build ID.'}
Add-Type -TypeDefinition @'
using System;
using System.IO;
public static class TimeUpgradeAudit {
    static byte[] Read(string path){string text=File.ReadAllText(path);int start=text.LastIndexOf("='")+2,end=text.LastIndexOf("';");return Convert.FromBase64String(text.Substring(start,end-start));}
    public static int[] Compare(string previous,string current){
        byte[] a=Read(previous),b=Read(current);if(a.Length!=b.Length||b.Length%24!=0)throw new Exception("Record count changed");
        int known=0;for(int offset=0;offset<b.Length;offset+=24){for(int field=0;field<22;field++)if(a[offset+field]!=b[offset+field])throw new Exception("A prior spatial/date/catalog field changed");if(a[offset+22]!=0||a[offset+23]!=0)throw new Exception("Previous build already has clocks");int time=b[offset+22]|(b[offset+23]<<8);if(time>1440)throw new Exception("Invalid clock encoding");if(time>0)known++;}
        return new[]{b.Length/24,known};
    }
}
'@
$records=0;$known=0
foreach($chunk in $manifest.chunks){$previous=Join-Path $root ('data/incidents/points/'+$PreviousBuildId+'/'+$chunk.month+'.js');$current=Join-Path $root ('data/incidents/'+$chunk.file);$counts=[TimeUpgradeAudit]::Compare($previous,$current);$records+=$counts[0];$known+=$counts[1]}
if($records -ne $manifest.statistics.points -or $known -ne $manifest.statistics.withTime){throw 'Time coverage does not match the manifest.'}
$report=[ordered]@{status='passed';executedAt=[datetime]::UtcNow.ToString('o');previousBuild=$PreviousBuildId;currentBuild=$manifest.buildId;records=$records;withTime=$known;withoutTime=$records-$known;first22BytesUnchanged=$true;checks=@('Every record retains its exact previous coordinates, day, municipality, nature set, district, bairro and source archive mask.','Only the former reserved uint16 field is populated with local clock minutes.','Hourly coverage matches the manifest.')}
[IO.File]::WriteAllText((Join-Path $root 'docs/results/incidents-time-upgrade.json'),($report | ConvertTo-Json -Depth 4),[Text.UTF8Encoding]::new($false))
Write-Output "Time upgrade: $records records preserved; $known with usable clocks."
