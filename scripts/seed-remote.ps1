# Siembra los datos de demostración en una base remota (Neon) sin dejar la URL ni la contraseña
# en el historial. Uso: powershell -ExecutionPolicy Bypass -File scripts\seed-remote.ps1
$ErrorActionPreference = 'Stop'
$strUrl = (Read-Host 'Pega la DATABASE_URL de Neon (empieza con postgresql://)').Trim().Trim('"').Trim("'")
if ($strUrl -notmatch '^postgres(ql)?://') { Write-Host 'Eso no parece una URL de Postgres. No se hizo nada.' -ForegroundColor Red; exit 1 }
$objSecure = Read-Host 'Nueva contraseña para coach y alumno demo (10+ caracteres, letras y numeros)' -AsSecureString
$strPassword = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($objSecure))
if ($strPassword.Length -lt 10) { Write-Host 'La contraseña debe tener al menos 10 caracteres. No se hizo nada.' -ForegroundColor Red; exit 1 }
try {
  $env:DATABASE_URL = $strUrl
  $env:SEED_PASSWORD = $strPassword
  & npm.cmd run db:seed
} finally {
  Remove-Item Env:DATABASE_URL, Env:SEED_PASSWORD -ErrorAction SilentlyContinue
}
