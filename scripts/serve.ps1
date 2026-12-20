param([ValidateRange(1024,65535)][int]$Port=8787,[string]$RootPath,[string]$MountPath='')
$ErrorActionPreference='Stop'
$projectRoot=[IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
$root=if($RootPath){[IO.Path]::GetFullPath($RootPath)}else{$projectRoot}
if($root -ne $projectRoot -and -not $root.StartsWith($projectRoot+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'Server root must stay inside the project.'}
$mount='/'+$MountPath.Trim('/')
if($mount -eq '/'){$mount=''}
$prefix=$root+[IO.Path]::DirectorySeparatorChar
$listener=New-Object Net.Sockets.TcpListener([Net.IPAddress]::Loopback,$Port)
$types=@{'.html'='text/html; charset=utf-8';'.js'='application/javascript; charset=utf-8';'.css'='text/css; charset=utf-8';'.json'='application/json; charset=utf-8';'.geojson'='application/geo+json; charset=utf-8';'.png'='image/png';'.ico'='image/x-icon';'.svg'='image/svg+xml';'.txt'='text/plain; charset=utf-8'}
$listener.Start()
New-Item -ItemType Directory -Force (Join-Path $projectRoot '.server') | Out-Null
[IO.File]::WriteAllText((Join-Path $projectRoot ".server/pid-$Port.txt"),[string]$PID)
if($Port -eq 8787){[IO.File]::WriteAllText((Join-Path $projectRoot '.server/pid.txt'),[string]$PID)}
Write-Output "SP GeoData: http://127.0.0.1:$Port$mount/index.html"
try {
    while($true){
        $client=$listener.AcceptTcpClient()
        try {
            $client.ReceiveTimeout=10000;$client.SendTimeout=10000
            $stream=$client.GetStream()
            $headerBytes=New-Object 'Collections.Generic.List[byte]'
            while($headerBytes.Count -lt 16384){
                $next=$stream.ReadByte();if($next -lt 0){break};$headerBytes.Add([byte]$next)
                $count=$headerBytes.Count
                if($count -ge 4 -and $headerBytes[$count-4] -eq 13 -and $headerBytes[$count-3] -eq 10 -and $headerBytes[$count-2] -eq 13 -and $headerBytes[$count-1] -eq 10){break}
            }
            $request=[Text.Encoding]::ASCII.GetString($headerBytes.ToArray())
            $first=($request -split "`r`n")[0] -split ' '
            $cacheControl='no-cache';$status='200 OK';$mime='text/plain; charset=utf-8';$body=$null;$file=$null
            if($first.Count -lt 2 -or $first[0] -notin @('GET','HEAD')){$status='405 Method Not Allowed';$body=[Text.Encoding]::UTF8.GetBytes('GET or HEAD only')}
            else {
                $requestPath=[uri]::UnescapeDataString(($first[1] -split '\?')[0])
                $relative=if($mount -and -not $requestPath.StartsWith($mount+'/',[StringComparison]::Ordinal)){'.outside-mount'}elseif($mount){$requestPath.Substring($mount.Length).TrimStart('/')}else{$requestPath.TrimStart('/')}
                if(-not $relative){$relative='index.html'}
                $target=[IO.Path]::GetFullPath((Join-Path $root $relative))
                $extension=[IO.Path]::GetExtension($target).ToLowerInvariant()
                $hidden=@($relative.Replace('\','/').Split('/') | Where-Object { $_.StartsWith('.') -or $_ -eq 'raw' -or $_ -eq 'archive' })
                if(-not $target.StartsWith($prefix,[StringComparison]::OrdinalIgnoreCase) -or $hidden.Count -gt 0 -or -not $types.ContainsKey($extension)){$status='403 Forbidden';$body=[Text.Encoding]::UTF8.GetBytes('Forbidden')}
                elseif(-not [IO.File]::Exists($target)){$status='404 Not Found';$body=[Text.Encoding]::UTF8.GetBytes('Not found')}
                else {$file=[IO.File]::OpenRead($target);$mime=$types[$extension];if($relative -match '^data/(incidents/points|neighborhoods/cities)/[0-9]{8}T[0-9]+/') {$cacheControl='public, max-age=31536000, immutable'}}
            }
            $length=if($file){$file.Length}else{$body.Length}
            $header="HTTP/1.1 $status`r`nContent-Type: $mime`r`nContent-Length: $length`r`nX-SP-GeoData: 1`r`nX-Content-Type-Options: nosniff`r`nReferrer-Policy: strict-origin-when-cross-origin`r`nCache-Control: $cacheControl`r`nConnection: close`r`n`r`n"
            $bytes=[Text.Encoding]::ASCII.GetBytes($header);$stream.Write($bytes,0,$bytes.Length)
            if($first[0] -ne 'HEAD'){if($file){$file.CopyTo($stream)}else{$stream.Write($body,0,$body.Length)}}
            if($file){$file.Dispose();$file=$null}
            $stream.Flush()
        } catch { if($file){$file.Dispose()} } finally {$client.Dispose()}
    }
} finally {$listener.Stop()}
