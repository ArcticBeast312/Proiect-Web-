# Stops Node servers and .NET EventsApi processes on common ports
# Usage: powershell -ExecutionPolicy Bypass -File scripts/stop-all.ps1

Write-Output "Stopping Node (portable) on known ports and process names..."
try {
  # Kill portable node.exe we started
  Get-Process -Name node -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "*node-v20*" } | ForEach-Object { 
    Write-Output "Stopping node PID $($_.Id) at $($_.Path)"; 
    try { Stop-Process -Id $_.Id -Force -ErrorAction Stop } catch {}
  }
} catch {}

Write-Output "Stopping EventsApi if running..."
try {
  Get-Process -Name EventsApi -ErrorAction SilentlyContinue | ForEach-Object {
    Write-Output "Stopping EventsApi PID $($_.Id)";
    try { Stop-Process -Id $_.Id -Force -ErrorAction Stop } catch {}
  }
} catch {}

# Free common ports (5000, 8080)
$ports = 5000,8080
foreach($p in $ports){
  try {
    $lines = (netstat -ano | Select-String ":$p ")
    foreach($line in $lines){
      $parts = -split ($line.ToString().Trim())
      $pid = $parts[$parts.Length - 1]
      if($pid -match '^[0-9]+$'){
        Write-Output "Killing PID $pid on port $p"
        try { Stop-Process -Id [int]$pid -Force -ErrorAction Stop } catch {}
      }
    }
  } catch {}
}

Write-Output "Done."