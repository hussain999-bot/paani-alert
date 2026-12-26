#requires -Version 5.1
<#
  Paani Alert - stop the website (port 3000) and the API (port 8000), and close the
  two server windows opened by start-paani.ps1.

  Usage (from the paani-alert folder):
      powershell -ExecutionPolicy Bypass -File .\stop-paani.ps1
#>

$allProcesses = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue

function Get-DescendantIds([int]$rootId) {
    # Returns child/grandchild PIDs of $rootId (deepest last), e.g. uvicorn --reload workers.
    $result = New-Object System.Collections.Generic.List[int]
    $queue = New-Object System.Collections.Generic.Queue[int]
    $queue.Enqueue($rootId)
    while ($queue.Count -gt 0) {
        $current = $queue.Dequeue()
        foreach ($proc in $allProcesses) {
            if ([int]$proc.ParentProcessId -eq $current -and -not $result.Contains([int]$proc.ProcessId) -and [int]$proc.ProcessId -ne $rootId) {
                $result.Add([int]$proc.ProcessId)
                $queue.Enqueue([int]$proc.ProcessId)
            }
        }
    }
    return $result
}

# 1) Stop whatever is listening on the app ports (children first, then the listener).
foreach ($port in 3000, 8000) {
    $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    if (-not $conns) {
        Write-Host "  [--]  Port $port is not in use."
        continue
    }
    $pids = $conns | Select-Object -ExpandProperty OwningProcess -Unique
    foreach ($procId in $pids) {
        $children = @(Get-DescendantIds ([int]$procId))
        [array]::Reverse($children)
        foreach ($childId in $children) {
            $child = Get-Process -Id $childId -ErrorAction SilentlyContinue
            if ($child) {
                try {
                    Stop-Process -Id $childId -Force -ErrorAction Stop
                    Write-Host "  [ok]  Stopped child $($child.ProcessName) (PID $childId) of port $port" -ForegroundColor Green
                } catch { }
            }
        }
        $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue
        if ($proc) {
            try {
                Stop-Process -Id $procId -Force -ErrorAction Stop
                Write-Host "  [ok]  Stopped $($proc.ProcessName) (PID $procId) on port $port" -ForegroundColor Green
            } catch {
                Write-Host "  [!!]  Could not stop PID $procId on port $port : $($_.Exception.Message)" -ForegroundColor Red
            }
        }
    }
}

# 2) Close the two PowerShell windows that start-paani.ps1 opened for the servers.
$self = $PID
$ancestors = @()
$current = Get-CimInstance Win32_Process -Filter "ProcessId=$PID" -ErrorAction SilentlyContinue
while ($current -and $current.ParentProcessId) {
    $ancestors += [int]$current.ParentProcessId
    $current = Get-CimInstance Win32_Process -Filter "ProcessId=$($current.ParentProcessId)" -ErrorAction SilentlyContinue
}
$serverWindows = $allProcesses | Where-Object {
    ($_.Name -eq 'powershell.exe' -or $_.Name -eq 'pwsh.exe') -and
    $_.ProcessId -ne $self -and
    ($ancestors -notcontains [int]$_.ProcessId) -and
    $_.CommandLine -match 'Paani Alert (API|website)'
}
foreach ($window in $serverWindows) {
    try {
        Stop-Process -Id $window.ProcessId -Force -ErrorAction Stop
        Write-Host "  [ok]  Closed Paani Alert server window (PID $($window.ProcessId))" -ForegroundColor Green
    } catch {
        Write-Host "  [--]  Could not close server window PID $($window.ProcessId): $($_.Exception.Message)" -ForegroundColor DarkGray
    }
}

Write-Host "  Done. All Paani Alert servers are stopped."
