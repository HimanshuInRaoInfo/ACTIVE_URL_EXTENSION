<#
  Helper to launch Chrome with the unpacked extension loaded for a test session.
  This DOES NOT permanently install the extension into existing user profiles.

  Usage (PowerShell):
    .\install_extension.ps1

  Note: Adjust `$chromePath` if Chrome is installed in a different location.
#>

$extPath = Join-Path -Path (Get-Location) -ChildPath 'browser_extension'

# Location of Chrome on typical Windows systems (adjust if necessary)
$chromeCandidates = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "$env:ProgramFiles(x86)\Google\Chrome\Application\chrome.exe",
  "$env:LocalAppData\Google\Chrome\Application\chrome.exe"
)

$chromePath = $chromeCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $chromePath) {
  Write-Host "Could not find chrome.exe automatically. Please update the script with the correct path." -ForegroundColor Yellow
  exit 1
}

Write-Host "Launching Chrome with extension loaded from: $extPath"

Start-Process -FilePath $chromePath -ArgumentList "--user-data-dir=$env:LOCALAPPDATA\Temp\chrome-with-ext --load-extension=$extPath"
