# Mengompilasi peluncur 1-klik → "Finance.exe" di folder project.
# Pakai compiler C# bawaan Windows (.NET Framework 4), tanpa install apa pun.
# Jalankan:  powershell -ExecutionPolicy Bypass -File tools/launcher/build.ps1
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Resolve-Path (Join-Path $here "..\..")
$csc = Join-Path $env:WINDIR "Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) { $csc = Join-Path $env:WINDIR "Microsoft.NET\Framework\v4.0.30319\csc.exe" }
$out = Join-Path $root "Finance.exe"
$icon = Join-Path $root "public\favicon.ico"

& $csc /nologo /target:winexe /optimize+ "/out:$out" "/win32icon:$icon" `
  /reference:System.Windows.Forms.dll /reference:System.Management.dll `
  (Join-Path $here "Launcher.cs")
if ($LASTEXITCODE -ne 0) { throw "Kompilasi gagal." }
Write-Output "OK: $out"
