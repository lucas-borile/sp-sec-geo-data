param([string]$PageUri, [string]$Profile, [string]$ReportPath, [string]$ScreenshotPath, [int]$Width = 1440, [int]$Height = 1100, [switch]$LiveSmoke,[switch]$RequireVersionedAssets,[string]$ScenarioScript)
$ErrorActionPreference = 'Stop'
$edgePath = Join-Path ${env:ProgramFiles(x86)} 'Microsoft/Edge/Application/msedge.exe'
$edgeArguments = @('--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--remote-debugging-port=0', "--user-data-dir=`"$Profile`"", 'about:blank')
$process = Start-Process -FilePath $edgePath -ArgumentList $edgeArguments -WindowStyle Hidden -PassThru
$socket = New-Object Net.WebSockets.ClientWebSocket
$script:messageId = 0
$script:networkFailures=New-Object 'Collections.Generic.List[object]'
$script:networkRequests=@{}
function Invoke-Cdp([string]$Method, [hashtable]$Parameters = @{}, [int]$TimeoutSeconds = 60) {
    $script:messageId++
    $id = $script:messageId
    $payload = @{ id = $id; method = $Method; params = $Parameters } | ConvertTo-Json -Compress -Depth 20
    $bytes = [Text.Encoding]::UTF8.GetBytes($payload)
    $segment = New-Object 'ArraySegment[byte]' -ArgumentList @(,$bytes)
    $timeout = New-Object Threading.CancellationTokenSource($TimeoutSeconds * 1000)
    try {
        $socket.SendAsync($segment, [Net.WebSockets.WebSocketMessageType]::Text, $true, $timeout.Token).GetAwaiter().GetResult() | Out-Null
        do {
            $stream = New-Object IO.MemoryStream
            do {
                $buffer = New-Object byte[] 65536
                $receive = New-Object 'ArraySegment[byte]' -ArgumentList @(,$buffer)
                $received = $socket.ReceiveAsync($receive, $timeout.Token).GetAwaiter().GetResult()
                $stream.Write($buffer, 0, $received.Count)
            } while (-not $received.EndOfMessage)
            $response = [Text.Encoding]::UTF8.GetString($stream.ToArray()) | ConvertFrom-Json
            $stream.Dispose()
            if($response.method -eq 'Network.requestWillBeSent'){$script:networkRequests[$response.params.requestId]=([uri]$response.params.request.url).AbsolutePath}
            if($response.method -eq 'Network.loadingFailed' -and $script:networkFailures.Count -lt 100){$script:networkFailures.Add(@{path=$script:networkRequests[$response.params.requestId];error=$response.params.errorText;canceled=$response.params.canceled})}
            if($response.method -eq 'Network.responseReceived' -and $response.params.response.status -ge 400 -and $script:networkFailures.Count -lt 100){$script:networkFailures.Add(@{path=([uri]$response.params.response.url).AbsolutePath;status=$response.params.response.status})}
        } while ($response.id -ne $id)
        if ($response.error) { throw ($response.error | ConvertTo-Json -Compress) }
        return $response.result
    } finally { $timeout.Dispose() }
}
try {
    $portFile = Join-Path $Profile 'DevToolsActivePort'
    $deadline = [datetime]::UtcNow.AddSeconds(15)
    while (-not (Test-Path -LiteralPath $portFile)) {
        if ([datetime]::UtcNow -gt $deadline) { throw 'Browser debugging endpoint did not start.' }
        Start-Sleep -Milliseconds 100
    }
    $port = (Get-Content -LiteralPath $portFile)[0]
    $tabs = Invoke-RestMethod "http://127.0.0.1:$port/json/list"
    $tab = $tabs | Where-Object { $_.type -eq 'page' } | Select-Object -First 1
    $socket.ConnectAsync([uri]$tab.webSocketDebuggerUrl, [Threading.CancellationToken]::None).GetAwaiter().GetResult() | Out-Null
    Invoke-Cdp 'Page.enable' | Out-Null
    # Exercise local application assets without automated requests to the public tile service.
    Invoke-Cdp 'Network.enable' | Out-Null
    Invoke-Cdp 'Network.setBlockedURLs' @{urls=@('https://tile.openstreetmap.org/*')} | Out-Null
    Invoke-Cdp 'Emulation.setFocusEmulationEnabled' @{enabled=$true} | Out-Null
    Invoke-Cdp 'Page.addScriptToEvaluateOnNewDocument' @{source="window.__smokeErrors=[];window.addEventListener('error',e=>{if(e.message)window.__smokeErrors.push(e.message)});window.addEventListener('unhandledrejection',e=>window.__smokeErrors.push(String(e.reason)));"} | Out-Null
    Invoke-Cdp 'Emulation.setDeviceMetricsOverride' @{ width = $Width; height = $Height; deviceScaleFactor = 1; mobile = ($Width -lt 680) } | Out-Null
    $navigation=Invoke-Cdp 'Page.navigate' @{ url = $PageUri }
    $expression = @'
new Promise((resolve, reject) => {
  let attempts = 0;
  const poll = () => {
    const report = document.getElementById('test-results');
    if (report) resolve(report.textContent);
    else if (window.__smokeErrors?.length) reject(new Error(window.__smokeErrors.join('; ')));
    else if (++attempts > 3600) reject(new Error('No test result after 180 seconds; last progress: '+JSON.stringify(window.__browserTestProgress||null)));
    else setTimeout(poll, 50);
  };
  poll();
})
'@
    if ($LiveSmoke) {
        $expression=@'
(async()=>{
  for(let attempt=0;!window.SPQuery||!window.SPRankingUI;attempt++){
    if(window.__smokeErrors.length)throw new Error(window.__smokeErrors.join('; '));
    if(attempt>500)throw new Error('Live application did not initialize.');
    await new Promise(resolve=>setTimeout(resolve,50));
  }
  const E=SPExplorer;
  await E.settle();
  for(let attempt=0;E.state().city!=='3548500'||E.state().category!==1;attempt++){
    if(attempt>500)throw new Error('Startup query was not restored.');
    await new Promise(resolve=>setTimeout(resolve,50));
  }
  await E.settle();await SPRankingUI.ready();
  if(E.testing||document.querySelector('script[src="tests/explorer-browser.js"]'))throw new Error('Production page loaded the test suite.');
  if(typeof document.getElementById('share-query').onclick!=='function')throw new Error('Share button is not connected.');
  if(E.result().matched!==6420||E.result().categoryCounts[1]!==6420)throw new Error('Startup filters do not reconcile with Santos 2025 property BOs.');
  if(!SPRankingUI.rows().length||!SPRankingUI.rows().every(row=>row.id==='3548500'))throw new Error('Startup ranking was not restored.');
  await new Promise(resolve=>setTimeout(resolve,350));
  const query=SPQuery.decode(location.hash);
  if(query.region.city!=='3548500'||query.crime.category!==1)throw new Error('Live query did not persist.');
  if(window.__smokeErrors.length)throw new Error(window.__smokeErrors.join('; '));
  const failedResources=performance.getEntriesByType('resource').filter(resource=>new URL(resource.name).origin===location.origin&&resource.responseStatus>=400);
  if(failedResources.length)throw new Error('Resource requests failed: '+failedResources.map(resource=>new URL(resource.name).pathname).join(', '));
  const localScripts=[...document.scripts].filter(script=>script.src&&new URL(script.src).origin===location.origin);
  if(!localScripts.every(script=>new URL(script.src).pathname.startsWith(new URL('.',location.href).pathname)))throw new Error('Application resource escaped the project subpath.');
  return JSON.stringify({status:'passed',basePath:new URL('.',location.href).pathname,externalTiles:'disabled-for-automated-tests',checks:['Production page excludes browser test code','Startup query restores city, period, crime and ranking','Santos property BOs reconcile at 6420','Share button connected and URL persists','No uncaught JavaScript errors','No HTTP errors for local application resources','Application scripts stay within the project subpath']});
})()
'@
    }
    if($LiveSmoke -and $RequireVersionedAssets){
        $expression=$expression.Replace("const E=SPExplorer;", "const entryAssets=[...document.querySelectorAll('script[defer][src],link[rel=stylesheet][href]')];if(!entryAssets.length||!entryAssets.every(asset=>/^[a-f0-9]{64}$/.test(new URL(asset.src||asset.href).searchParams.get('v')||'')))throw new Error('Unversioned entry assets can mix cached application versions.');const E=SPExplorer;")
    }
    if($ScenarioScript){$expression=[IO.File]::ReadAllText((Resolve-Path -LiteralPath $ScenarioScript))}
    if($navigation.errorText){$expression='Promise.reject(new Error('+(("Navigation failed: "+$navigation.errorText) | ConvertTo-Json -Compress)+'))'}
    $result = Invoke-Cdp 'Runtime.evaluate' @{ expression = $expression; awaitPromise = $true; returnByValue = $true } -TimeoutSeconds 240
    if ($result.exceptionDetails) {
        $diagnostics=Invoke-Cdp 'Runtime.evaluate' @{expression="JSON.stringify({url:location.href,title:document.title,readyState:document.readyState,appReady:!!window.SPExplorer,testSuiteLoaded:typeof window.SPBrowserTests==='function',progress:window.__browserTestProgress||null,errors:window.__smokeErrors||[],failedLocalResources:performance.getEntriesByType('resource').filter(r=>new URL(r.name).origin===location.origin&&r.responseStatus>=400).map(r=>new URL(r.name).pathname)})";returnByValue=$true}
        $failure=@{status='failed';error=$result.exceptionDetails;diagnostics=($diagnostics.result.value | ConvertFrom-Json);networkFailures=$script:networkFailures.ToArray();executedAt=[datetime]::UtcNow.ToString('o')}
        [IO.File]::WriteAllText($ReportPath,($failure | ConvertTo-Json -Depth 12),[Text.UTF8Encoding]::new($false))
        throw ($failure | ConvertTo-Json -Depth 12)
    }
    $reportContent=$result.result.value
    $parsedReport=$reportContent | ConvertFrom-Json
    if($parsedReport.status -eq 'failed'){$parsedReport | Add-Member -NotePropertyName networkFailures -NotePropertyValue ($script:networkFailures.ToArray()) -Force;$reportContent=$parsedReport | ConvertTo-Json -Depth 14}
    [IO.File]::WriteAllText($ReportPath, $reportContent, (New-Object Text.UTF8Encoding($false)))
    $dimensions = Invoke-Cdp 'Runtime.evaluate' @{ expression = 'JSON.stringify({width:innerWidth,height:innerHeight})'; returnByValue = $true }
    $viewport = $dimensions.result.value | ConvertFrom-Json
    if ($viewport.width -ne $Width -or $viewport.height -ne $Height) { throw 'Emulated viewport dimensions do not match the requested dimensions.' }
    if ($ScreenshotPath) {
        Invoke-Cdp 'Runtime.evaluate' @{ expression = "document.getElementById('test-results').hidden=true;document.activeElement.blur();window.scrollTo(0,0)" } | Out-Null
        # Captures cover local map overlays; public tiles stay blocked in automated runs.
        Invoke-Cdp 'Runtime.evaluate' @{ expression = 'new Promise(resolve => setTimeout(resolve, 450))'; awaitPromise = $true } | Out-Null
        $capture = Invoke-Cdp 'Page.captureScreenshot' @{ format = 'png'; captureBeyondViewport = $false }
        [IO.File]::WriteAllBytes($ScreenshotPath, [Convert]::FromBase64String($capture.data))
        $rankAvailable=Invoke-Cdp 'Runtime.evaluate' @{expression='!!window.SPRankingUI';returnByValue=$true}
        if($rankAvailable.result.value){
            foreach($rankLevel in @('cities','neighborhoods')){
                $rankExpression=@"
(async()=>{const E=SPExplorer;E.setDrawer('analysis-panel');E.setTab('ranking');const level=document.getElementById('ranking-level');level.value='$rankLevel';level.onchange();if('$rankLevel'==='neighborhoods'){const city=document.getElementById('ranking-city');city.value=E.state().city||'';city.onchange();}await SPRankingUI.ready();await new Promise(resolve=>setTimeout(resolve,500));})()
"@
                $rankResult=Invoke-Cdp 'Runtime.evaluate' @{expression=$rankExpression;awaitPromise=$true;returnByValue=$true}
                if($rankResult.exceptionDetails){throw ($rankResult.exceptionDetails | ConvertTo-Json -Depth 8)}
                $rankCapture=Invoke-Cdp 'Page.captureScreenshot' @{format='png';captureBeyondViewport=$false}
                $rankPath=Join-Path ([IO.Path]::GetDirectoryName($ScreenshotPath)) ([IO.Path]::GetFileNameWithoutExtension($ScreenshotPath)+'-ranking-'+$rankLevel+'.png')
                [IO.File]::WriteAllBytes($rankPath,[Convert]::FromBase64String($rankCapture.data))
            }
        }
        if($rankAvailable.result.value){
            foreach($tool in @('profile','comparison','filter')){
                $toolExpression=@"
(async()=>{const E=SPExplorer;if('$tool'==='filter')E.setDrawer('filter-panel');else{E.setTab('$tool');E.setDrawer('analysis-panel');if('$tool'==='profile')await E.profileReady();}await new Promise(resolve=>setTimeout(resolve,250));})()
"@
                $toolResult=Invoke-Cdp 'Runtime.evaluate' @{expression=$toolExpression;awaitPromise=$true;returnByValue=$true}
                if($toolResult.exceptionDetails){throw ($toolResult.exceptionDetails | ConvertTo-Json -Depth 8)}
                $toolCapture=Invoke-Cdp 'Page.captureScreenshot' @{format='png';captureBeyondViewport=$false}
                $toolPath=Join-Path ([IO.Path]::GetDirectoryName($ScreenshotPath)) ([IO.Path]::GetFileNameWithoutExtension($ScreenshotPath)+'-'+$tool+'.png')
                [IO.File]::WriteAllBytes($toolPath,[Convert]::FromBase64String($toolCapture.data))
            }
        }
    }
} finally {
    if ($socket.State -eq [Net.WebSockets.WebSocketState]::Open) {
        try { Invoke-Cdp 'Browser.close' | Out-Null } catch { }
    }
    $socket.Dispose()
    if (-not $process.HasExited) { $process.WaitForExit(5000) | Out-Null }
}
