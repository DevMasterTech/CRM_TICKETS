# ---------------------------------------------------------------------------
# Levanta el CRM completo con un solo comando.
#
#   .\levantar.ps1              Construye y levanta todo
#   .\levantar.ps1 -Reconstruir Fuerza reconstruir las imagenes desde cero
#   .\levantar.ps1 -Detener     Detiene los contenedores (los datos sobreviven)
#   .\levantar.ps1 -Borrar      Detiene y BORRA la base de datos
#
# La primera vez crea el archivo `.env` a partir de `.env.example` y genera un
# secreto JWT aleatorio. El `.env` nunca se versiona: lleva credenciales.
# ---------------------------------------------------------------------------
[CmdletBinding()]
param(
  [switch]$Reconstruir,
  [switch]$Detener,
  [switch]$Borrar
)

$ErrorActionPreference = 'Stop'
Set-Location -Path $PSScriptRoot

function Escribir-Paso($texto) {
  Write-Host ""
  Write-Host "==> $texto" -ForegroundColor Cyan
}

# --- Detener / borrar -------------------------------------------------------

if ($Detener) {
  Escribir-Paso "Deteniendo los contenedores (los datos se conservan)"
  docker compose down
  Write-Host "Listo. Vuelve a levantarlo con .\levantar.ps1" -ForegroundColor Green
  exit 0
}

if ($Borrar) {
  Write-Host ""
  Write-Host "Esto BORRA la base de datos: clientes, tickets y usuarios." -ForegroundColor Yellow
  $respuesta = Read-Host "Escribe BORRAR para confirmar"

  if ($respuesta -ne 'BORRAR') {
    Write-Host "Cancelado. No se toco nada." -ForegroundColor Green
    exit 0
  }

  Escribir-Paso "Deteniendo y borrando los datos"
  docker compose down -v
  Write-Host "Base borrada. Al levantar de nuevo se sembrara desde cero." -ForegroundColor Green
  exit 0
}

# --- Comprobaciones previas -------------------------------------------------

Escribir-Paso "Comprobando Docker"

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Write-Host "No se encontro Docker. Instala Docker Desktop y vuelve a intentarlo." -ForegroundColor Red
  exit 1
}

# `docker info` falla si el motor no esta corriendo, aunque el ejecutable exista.
docker info 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
  Write-Host "Docker esta instalado pero no esta corriendo. Abre Docker Desktop y espera a que arranque." -ForegroundColor Red
  exit 1
}

Write-Host "Docker responde." -ForegroundColor Green

# --- Archivo .env -----------------------------------------------------------

if (-not (Test-Path '.env')) {
  Escribir-Paso "Creando el archivo .env"

  Copy-Item '.env.example' '.env'

  # Secreto JWT criptograficamente aleatorio. Es obligatorio: docker compose se
  # niega a arrancar si queda vacio, y el valor de ejemplo no sirve para nada
  # real porque cualquiera que lea el repositorio podria firmar tokens validos.
  $bytes = New-Object byte[] 48
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $secreto = [Convert]::ToBase64String($bytes)

  $contenido = Get-Content '.env' -Raw
  $contenido = $contenido -replace '(?m)^JWT_SECRETO=.*$', "JWT_SECRETO=$secreto"
  Set-Content '.env' -Value $contenido -Encoding utf8 -NoNewline

  Write-Host "Creado .env con un secreto JWT nuevo." -ForegroundColor Green
  Write-Host ""
  Write-Host "Para que salgan los correos de tickets estancados, edita .env y pon:" -ForegroundColor Yellow
  Write-Host "  CORREO_HABILITADO=true"
  Write-Host "  CORREO_CLAVE=<contrasena de aplicacion de Gmail>"
} else {
  Write-Host ".env ya existe: se respeta tal cual." -ForegroundColor Green
}

# --- Levantar ---------------------------------------------------------------

if ($Reconstruir) {
  Escribir-Paso "Reconstruyendo las imagenes desde cero (sin cache)"
  docker compose build --no-cache
  if ($LASTEXITCODE -ne 0) { Write-Host "Fallo la construccion." -ForegroundColor Red; exit 1 }
}

Escribir-Paso "Construyendo y levantando los servicios"
Write-Host "La primera vez tarda unos minutos: compila la API y la interfaz."

docker compose up -d --build
if ($LASTEXITCODE -ne 0) {
  Write-Host ""
  Write-Host "Fallo al levantar. Revisa el detalle con:  docker compose logs" -ForegroundColor Red
  exit 1
}

# --- Esperar a que este servible -------------------------------------------

Escribir-Paso "Esperando a que la aplicacion responda"

# `docker compose up` vuelve en cuanto los contenedores arrancan, pero la API
# todavia esta aplicando migraciones y sembrando. Se espera al healthcheck.
$limite = 90
$transcurrido = 0
$listo = $false

while ($transcurrido -lt $limite) {
  $estado = docker inspect --format '{{.State.Health.Status}}' crm_tickets_web 2>$null

  if ($estado -eq 'healthy') {
    $listo = $true
    break
  }

  Start-Sleep -Seconds 3
  $transcurrido += 3
  Write-Host "." -NoNewline
}

Write-Host ""

if (-not $listo) {
  Write-Host "La aplicacion tarda mas de lo normal. Revisa:  docker compose logs -f" -ForegroundColor Yellow
  exit 1
}

# --- Resumen ----------------------------------------------------------------

# El puerto puede estar cambiado en el .env, asi que se lee de ahi.
$puerto = '8080'
$linea = Select-String -Path '.env' -Pattern '^PUERTO_WEB=(.+)$' | Select-Object -First 1
if ($null -ne $linea) { $puerto = $linea.Matches[0].Groups[1].Value.Trim() }

Write-Host ""
docker compose ps

Write-Host ""
Write-Host "======================================================" -ForegroundColor Green
Write-Host " CRM levantado" -ForegroundColor Green
Write-Host "======================================================" -ForegroundColor Green
Write-Host ""
Write-Host "  Aplicacion:      http://localhost:$puerto"
Write-Host "  Consulta cliente: http://localhost:$puerto/seguimiento"
Write-Host ""
Write-Host "  Cuentas de acceso:"
Write-Host "    ADM102 / g102hjk   Superadministrador"
Write-Host "    SGN102 / sgn102    Administrador"
Write-Host "    UYA102 / uya102    Soporte"
Write-Host ""
Write-Host "  Registros:  docker compose logs -f backend"
Write-Host "  Detener:    .\levantar.ps1 -Detener"
Write-Host ""
