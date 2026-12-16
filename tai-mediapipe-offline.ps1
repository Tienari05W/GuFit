# Optional: download MediaPipe files into .\mp so the demo works without Internet.
# Only from the official sources (jsDelivr npm mirror and Google model storage).
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$ver = '1.2.3'
$cdn = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@$ver"
New-Item -ItemType Directory -Force (Join-Path $root 'mp\wasm') | Out-Null
$files = @(
  @("$cdn/vision_bundle.mjs", 'mp\vision_bundle.mjs'),
  @("$cdn/wasm/vision_wasm_internal.js", 'mp\wasm\vision_wasm_internal.js'),
  @("$cdn/wasm/vision_wasm_internal.wasm", 'mp\wasm\vision_wasm_internal.wasm'),
  @("$cdn/wasm/vision_wasm_module_internal.js", 'mp\wasm\vision_wasm_module_internal.js'),
  @("$cdn/wasm/vision_wasm_module_internal.wasm", 'mp\wasm\vision_wasm_module_internal.wasm'),
  @('https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task', 'mp\pose_landmarker_full.task'),
  @('https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite', 'mp\selfie_segmenter.tflite')
)
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
foreach ($f in $files) {
  $out = Join-Path $root $f[1]
  Write-Host "Tai $($f[0])"
  Invoke-WebRequest -Uri $f[0] -OutFile $out -UseBasicParsing
}
Write-Host "Xong. Thu muc mp\ da co du file, demo chay duoc khong can mang."
