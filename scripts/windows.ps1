# BARBERSHOP - diagnóstico do Windows e emulador Android.
#   npm run doctor     verifica o computador e mostra o que falta
#   npm run emulator   cria (se preciso) e inicia o celular virtual
param([ValidateSet('check', 'emulator')][string]$Action = 'check')
$ErrorActionPreference = 'Stop'
$AvdName = 'Barbershop'
$script:Missing = 0

function Ok($text) { Write-Host "  [ok]    $text" -ForegroundColor Green }
function Warn($text) { Write-Host "  [aviso] $text" -ForegroundColor Yellow }
function Bad($text, $fix) { $script:Missing++; Write-Host "  [falta] $text" -ForegroundColor Red; Write-Host "          $fix" }

function Find-Sdk {
  $candidates = @($env:ANDROID_HOME, [Environment]::GetEnvironmentVariable('ANDROID_HOME', 'User'), $env:ANDROID_SDK_ROOT, "$env:LOCALAPPDATA\Android\Sdk")
  foreach ($path in $candidates) { if ($path -and (Test-Path (Join-Path $path 'platform-tools\adb.exe'))) { return $path } }
  return $null
}
function Find-Tool($sdk, $name) {
  $found = Get-ChildItem -Path (Join-Path $sdk 'cmdline-tools') -Filter "$name.bat" -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($found) { return $found.FullName }
  return $null
}
function Set-JavaHome {
  if ($env:JAVA_HOME -and (Test-Path (Join-Path $env:JAVA_HOME 'bin\java.exe'))) { return $true }
  $jbr = Join-Path $env:ProgramFiles 'Android\Android Studio\jbr'
  if (Test-Path (Join-Path $jbr 'bin\java.exe')) { $env:JAVA_HOME = $jbr; return $true }
  return $false
}
# Grava ANDROID_HOME e PATH só para o usuário atual. Não exige administrador.
function Set-AndroidEnvironment($sdk) {
  $env:ANDROID_HOME = $sdk
  if ([Environment]::GetEnvironmentVariable('ANDROID_HOME', 'User') -ne $sdk) {
    [Environment]::SetEnvironmentVariable('ANDROID_HOME', $sdk, 'User')
    Warn 'ANDROID_HOME configurado. Feche e abra o VS Code para valer nos outros terminais.'
  }
  $userPath = [string][Environment]::GetEnvironmentVariable('Path', 'User')
  foreach ($folder in @((Join-Path $sdk 'platform-tools'), (Join-Path $sdk 'emulator'))) {
    if (($userPath -split ';') -notcontains $folder) { $userPath = $userPath.TrimEnd(';') + ';' + $folder; [Environment]::SetEnvironmentVariable('Path', $userPath, 'User') }
    if (($env:Path -split ';') -notcontains $folder) { $env:Path = $env:Path + ';' + $folder }
  }
}
function Get-Avds($sdk) {
  $emulator = Join-Path $sdk 'emulator\emulator.exe'
  if (-not (Test-Path $emulator)) { return @() }
  return @(& $emulator -list-avds | Where-Object { $_ -match '^[A-Za-z0-9._-]+$' })
}

function Test-Machine {
  Write-Host "`nFerramentas"
  foreach ($tool in @(@('node', 'https://nodejs.org (versão 22.13 ou mais nova)'), @('npm', 'Instalado junto com o Node'), @('git', 'https://git-scm.com'), @('code', 'No VS Code: Ctrl+Shift+P, "Install code command in PATH"'))) {
    $command = Get-Command $tool[0] -ErrorAction SilentlyContinue
    if ($command) { Ok ("{0} {1}" -f $tool[0], ((& $tool[0] --version) | Select-Object -First 1)) } else { Bad $tool[0] $tool[1] }
  }
  if (Get-Command docker -ErrorAction SilentlyContinue) {
    $ErrorActionPreference = 'Continue'
    docker info *> $null
    if ($LASTEXITCODE -eq 0) { Ok 'Docker em execução' } else { Bad 'Docker parado' 'Abra o Docker Desktop e espere "Engine running".' }
    $ErrorActionPreference = 'Stop'
  } else { Bad 'Docker Desktop' 'https://www.docker.com/products/docker-desktop' }

  Write-Host "`nComputador"
  $system = Get-CimInstance Win32_ComputerSystem
  $ram = [math]::Round($system.TotalPhysicalMemory / 1GB)
  if ($ram -ge 16) { Ok "$ram GB de memória" } else { Warn "$ram GB de memória: feche outros programas ao usar o emulador" }
  $firmware = (Get-CimInstance Win32_Processor | Select-Object -First 1).VirtualizationFirmwareEnabled
  if ($system.HypervisorPresent -or $firmware) { Ok 'Virtualização de hardware ativa' } else { Bad 'Virtualização desligada' 'Ative Intel VT-x ou AMD-V na BIOS (exige reiniciar).' }

  Write-Host "`nAndroid"
  $sdk = Find-Sdk
  if (-not $sdk) { Bad 'Android SDK' 'Abra o Android Studio uma vez e conclua o assistente inicial.'; return }
  Set-AndroidEnvironment $sdk
  Ok "SDK em $sdk"
  if (Test-Path (Join-Path $sdk 'emulator\emulator.exe')) { Ok 'Android Emulator' } else { Bad 'Android Emulator' 'Android Studio > Settings > Android SDK > SDK Tools > Android Emulator.' }
  if (Set-JavaHome) { Ok "Java em $env:JAVA_HOME" } else { Warn 'Java não encontrado: só é necessário para criar o celular virtual por aqui' }
  $avds = Get-Avds $sdk
  if ($avds.Count -gt 0) { Ok ("Celulares virtuais: " + ($avds -join ', ')) } else { Warn 'Nenhum celular virtual ainda: npm run emulator cria um' }
}

function New-Phone($sdk) {
  $avdmanager = Find-Tool $sdk 'avdmanager'
  if (-not $avdmanager -or -not (Set-JavaHome)) {
    throw "Crie o celular pelo Android Studio: More Actions > Virtual Device Manager > Create, modelo Pixel, nome $AvdName. Ou instale 'Android SDK Command-line Tools' em SDK Tools e rode de novo."
  }
  $images = @(Get-ChildItem -Path (Join-Path $sdk 'system-images') -Directory -ErrorAction SilentlyContinue | ForEach-Object { Get-ChildItem $_.FullName -Directory } | ForEach-Object { Get-ChildItem $_.FullName -Directory -Filter 'x86_64' })
  if ($images.Count -eq 0) {
    $sdkmanager = Find-Tool $sdk 'sdkmanager'
    Write-Host 'Baixando a imagem do Android 16 (cerca de 2 GB). Leia e aceite a licença quando for pedida.'
    & $sdkmanager 'system-images;android-36;google_apis_playstore;x86_64'
    $package = 'system-images;android-36;google_apis_playstore;x86_64'
  } else {
    $image = $images | Sort-Object { $level = 0; if ($_.Parent.Parent.Name -match 'android-(\d+)') { $level = [int]$Matches[1] }; $level } | Select-Object -Last 1
    $package = "system-images;$($image.Parent.Parent.Name);$($image.Parent.Name);x86_64"
  }
  Write-Host "Criando o celular virtual com $package"
  'no' | & $avdmanager create avd --name $AvdName --package $package --device 'pixel_7'
  if ($LASTEXITCODE -ne 0) { throw 'Não foi possível criar o celular virtual.' }
  $ram = [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB)
  $memory = if ($ram -ge 16) { 4096 } else { 2048 }
  $config = Join-Path $env:USERPROFILE ".android\avd\$AvdName.avd\config.ini"
  $lines = @(Get-Content $config | Where-Object { $_ -notmatch '^(hw\.ramSize|hw\.keyboard|hw\.gpu\.enabled|hw\.gpu\.mode)\s*=' })
  $lines += @("hw.ramSize=$memory", 'hw.keyboard=yes', 'hw.gpu.enabled=yes', 'hw.gpu.mode=auto')
  [IO.File]::WriteAllLines($config, [string[]]$lines)
}

function Start-Phone {
  $sdk = Find-Sdk
  if (-not $sdk) { throw 'Android SDK não encontrado. Rode npm run doctor.' }
  Set-AndroidEnvironment $sdk
  $adb = Join-Path $sdk 'platform-tools\adb.exe'
  if (-not ((& $adb devices) -match '^emulator-\d+\s+device')) {
    $avds = Get-Avds $sdk
    if ($avds.Count -eq 0) { New-Phone $sdk; $avds = @($AvdName) }
    $name = if ($avds -contains $AvdName) { $AvdName } else { $avds[0] }
    Write-Host "Iniciando $name"
    Start-Process -FilePath (Join-Path $sdk 'emulator\emulator.exe') -ArgumentList @('-avd', $name)
  }
  $deadline = (Get-Date).AddMinutes(4)
  $ErrorActionPreference = 'Continue'
  do {
    if ((Get-Date) -gt $deadline) { throw 'O emulador não terminou de iniciar em 4 minutos. Abra-o pelo Android Studio para ver o erro.' }
    Start-Sleep -Seconds 2
    $booted = (& $adb -e shell getprop sys.boot_completed 2>$null | Out-String).Trim()
  } while ($booted -ne '1')
  Write-Host 'Emulador pronto.' -ForegroundColor Green
}

try {
  if ($Action -eq 'emulator') { Start-Phone; exit 0 }
  Test-Machine
  if ($script:Missing -gt 0) { Write-Host "`n$($script:Missing) item(ns) para resolver.`n" -ForegroundColor Yellow; exit 1 }
  Write-Host "`nTudo pronto. Próximo passo: npm run setup`n" -ForegroundColor Green
} catch {
  Write-Host "`n$($_.Exception.Message)`n" -ForegroundColor Red
  exit 1
}
