# Compila la APK sin Gradle: aapt2 -> javac -> d8 -> zipalign -> apksigner
# Requisitos: JDK 17 y Android SDK (platforms;android-34, build-tools;34.0.0)
# en $env:USERPROFILE\android-build (o define TOOLS_DIR).
$ErrorActionPreference = 'Stop'
$here  = $PSScriptRoot
$tools = if ($env:TOOLS_DIR) { $env:TOOLS_DIR } else { "$env:USERPROFILE\android-build" }
$jdk   = (Get-ChildItem "$tools\jdk" -Directory)[0].FullName
$env:JAVA_HOME = $jdk; $env:Path = "$jdk\bin;$env:Path"
$sdk   = "$tools\sdk"
$bt    = "$sdk\build-tools\34.0.0"
$jar   = "$sdk\platforms\android-34\android.jar"
$out   = "$here\build"

function Run($exe) {
  $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  & $exe @args 2>&1 | ForEach-Object { "$_" }
  $code = $LASTEXITCODE; $ErrorActionPreference = $prev
  if ($code -ne 0) { throw "Falló: $exe" }
}

if (Test-Path $out) { Remove-Item -Recurse -Force $out }
New-Item -ItemType Directory -Force "$out\gen","$out\classes","$out\dex" | Out-Null

Write-Host "1/6 Recursos"
Run "$bt\aapt2.exe" compile --dir "$here\res" -o "$out\res.zip"
Run "$bt\aapt2.exe" link -o "$out\base.apk" -I $jar --manifest "$here\AndroidManifest.xml" -A "$here\assets" `
    --java "$out\gen" --min-sdk-version 24 --target-sdk-version 34 --version-code 10 --version-name 1.7.2 "$out\res.zip"

Write-Host "2/6 Java"
$srcs = @(Get-ChildItem "$here\src","$out\gen" -Recurse -Filter *.java | ForEach-Object FullName)
Run "$jdk\bin\javac.exe" -nowarn -encoding UTF-8 -source 11 -target 11 -classpath $jar -d "$out\classes" @srcs

Write-Host "3/6 DEX"
$classes = @(Get-ChildItem "$out\classes" -Recurse -Filter *.class | ForEach-Object FullName)
Run "$bt\d8.bat" --release --min-api 24 --lib $jar --output "$out\dex" @classes

Write-Host "4/6 Empaquetar"
# Se reconstruye el zip: en Windows aapt2 guarda las subcarpetas de assets con "\",
# y Android solo entiende "/". Se respeta qué entradas iban sin comprimir.
$py = @'
import sys, zipfile
src, dst, dex = sys.argv[1:4]
with zipfile.ZipFile(src) as zi, zipfile.ZipFile(dst, 'w') as zo:
    for info in zi.infolist():
        data = zi.read(info)
        name = info.filename.replace('\\', '/')
        stored = info.compress_type == zipfile.ZIP_STORED or name == 'resources.arsc' or name.endswith(('.webp', '.png', '.jpg'))
        zo.writestr(zipfile.ZipInfo(name, info.date_time), data, zipfile.ZIP_STORED if stored else zipfile.ZIP_DEFLATED)
    zo.write(dex, 'classes.dex', zipfile.ZIP_DEFLATED)
'@
Set-Content -Path "$out\repack.py" -Value $py -Encoding ascii
Run python -I "$out\repack.py" "$out\base.apk" "$out\unsigned.apk" "$out\dex\classes.dex"

Write-Host "5/6 Alinear"
Run "$bt\zipalign.exe" -p -f 4 "$out\unsigned.apk" "$out\aligned.apk"

Write-Host "6/6 Firmar"
$ks = "$here\ceporro.keystore"
# La contraseña de la firma no va en el repositorio: defínela antes de compilar con
#   $env:CEPORRO_KS_PASS = "tu-contraseña"
if (-not $env:CEPORRO_KS_PASS) { throw "Falta la contraseña de la firma: define `$env:CEPORRO_KS_PASS" }
if (-not (Test-Path $ks)) {
  Run "$jdk\bin\keytool.exe" -genkeypair -keystore $ks -storepass:env CEPORRO_KS_PASS -keypass:env CEPORRO_KS_PASS -alias ceporro `
      -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Eres mu Ceporro, O=La Mancha, C=ES"
}
Run "$bt\apksigner.bat" sign --ks $ks --ks-pass env:CEPORRO_KS_PASS --key-pass env:CEPORRO_KS_PASS --out "$here\EresMuCeporro.apk" "$out\aligned.apk"
Run "$bt\apksigner.bat" verify "$here\EresMuCeporro.apk"
Write-Host "OK -> $here\EresMuCeporro.apk"

