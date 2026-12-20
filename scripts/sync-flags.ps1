$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$dest=Join-Path $root 'data/flags'
New-Item -ItemType Directory -Force $dest | Out-Null
$base='https://raw.githubusercontent.com/StrategicProjects/flags-brasil/main/'
$catalog=(Invoke-WebRequest -UseBasicParsing ($base+'dados/bandeiras.json')).Content | ConvertFrom-Json
$items=@($catalog | Where-Object {$_.tipo -eq 'municipio' -and $_.uf -eq 'SP'})
$utf8=[Text.UTF8Encoding]::new($false)
[IO.File]::WriteAllText((Join-Path $dest 'source.json'),(ConvertTo-Json -InputObject $items -Depth 10 -Compress),$utf8)
$license=(Invoke-WebRequest -UseBasicParsing ($base+'LICENSE')).Content
[IO.File]::WriteAllText((Join-Path $dest 'LICENSE.txt'),$license,$utf8)
$entries=@{};$pending=@();$downloaded=0
foreach($item in $items){
    $local=$null
    if($item.arquivo -and $item.fonte.licenca -match '^(Public domain|CC0|CC BY |CC BY-SA )'){
        $local=$item.codigo+[IO.Path]::GetExtension($item.arquivo)
        $client=New-Object Net.WebClient
        $task=$client.DownloadFileTaskAsync([uri]($base+$item.arquivo),(Join-Path $dest $local))
        $pending+=@{client=$client;task=$task;id=$item.codigo}
        if($pending.Count -ge 8){foreach($job in $pending){$job.task.GetAwaiter().GetResult();$job.client.Dispose();$downloaded++};$pending=@()}
    }
    $entries[$item.codigo]=@{name=$item.nome;file=$local;source=$item.fonte}
}
foreach($job in $pending){$job.task.GetAwaiter().GetResult();$job.client.Dispose();$downloaded++}
$manifest=@{source='https://github.com/StrategicProjects/flags-brasil';retrieved=[datetime]::UtcNow.ToString('o');count=$downloaded;municipalities=$entries}
[IO.File]::WriteAllText((Join-Path $dest 'index.js'),('window.SP_FLAGS='+(ConvertTo-Json $manifest -Depth 10 -Compress)+';'),$utf8)
Write-Output "$downloaded bandeiras locais; créditos preservados por arquivo."
