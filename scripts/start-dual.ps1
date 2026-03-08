Param(
  [int]$BackendPort = 3000,
  [int]$FrontendPort = 8000
)
Write-Host "Starting backend on $BackendPort and frontend on $FrontendPort" -ForegroundColor Cyan
Get-Job -Name cb-backend -ErrorAction SilentlyContinue | Remove-Job -Force
Get-Job -Name cb-frontend -ErrorAction SilentlyContinue | Remove-Job -Force
# start backend
Start-Job -Name cb-backend -ScriptBlock {
  Set-Location 'J:\Proiect Unihack'; & 'J:\node-v20\node.exe' server.js --port=$using:BackendPort 1> server_out.log 2> server_err.log
}
Start-Sleep -Seconds 1
# start frontend static + proxy
Start-Job -Name cb-frontend -ScriptBlock {
  Set-Location 'J:\Proiect Unihack'; & 'J:\node-v20\node.exe' frontend/server-static.js --port=$using:FrontendPort --backend=$using:BackendPort 1> frontend_out.log 2> frontend_err.log
}
Start-Sleep -Seconds 2
Write-Host "Backend:  http://localhost:$BackendPort" -ForegroundColor Green
Write-Host "Frontend: http://localhost:$FrontendPort" -ForegroundColor Green
Write-Host "Check logs: server_out.log / frontend_out.log" -ForegroundColor Yellow
