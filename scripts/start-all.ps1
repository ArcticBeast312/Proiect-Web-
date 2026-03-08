Param(
  [int]$BackendPort = 3000,
  [int]$FrontendPort = 3001
)
Write-Host "Starting CityBeat backend on port $BackendPort and frontend on port $FrontendPort" -ForegroundColor Cyan
# Stop old jobs
Get-Job -Name citybeat-backend -ErrorAction SilentlyContinue | Remove-Job -Force
Get-Job -Name citybeat-frontend -ErrorAction SilentlyContinue | Remove-Job -Force
# Start backend
Start-Job -Name citybeat-backend -ScriptBlock {
  Set-Location "$using:PWD"; & "J:\node-v20\node.exe" server.js --port=$using:BackendPort 2> server_err.log 1> server_out.log
}
Start-Sleep -Seconds 2
# Start frontend
Start-Job -Name citybeat-frontend -ScriptBlock {
  Set-Location "$using:PWD"; & npx http-server -p $using:FrontendPort . 2> frontend_err.log 1> frontend_out.log
}
Start-Sleep -Seconds 2
Write-Host "Backend: http://localhost:$BackendPort" -ForegroundColor Green
Write-Host "Frontend: http://localhost:$FrontendPort" -ForegroundColor Green
Write-Host "Use Get-Job -Name citybeat-backend | Receive-Job -Keep to view output." -ForegroundColor Yellow
