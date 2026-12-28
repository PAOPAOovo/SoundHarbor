#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
app="build/声屿.app/Contents"
runtime="../runtime/node_modules/node-bin-darwin-arm64"
mkdir -p "$app/MacOS" "$app/Resources"
# Preserve the upstream arm64 executable, including its original Mach-O signature.
vendor=Vendor/Tinglan
archive="$vendor/huawei-1.0.0-darwin-arm64.zip"
printf '%s  %s\n' 62a3e12fda7a8a991ef0de3c0904af8c98c6eb56efd392d5b45cb5718d810d09 "$archive" | shasum -a 256 -c -
unzip -p "$archive" bin/huawei-source > build/bundled-huawei-source
printf '%s  %s\n' b9061b8929beb88a1e2c8782396f01ef6f8fce24facb516465f2dac508e9bdbc build/bundled-huawei-source | shasum -a 256 -c -
install -m 755 build/bundled-huawei-source "$app/MacOS/huawei-source"
codesign --verify --strict "$app/MacOS/huawei-source"
mkdir -p "$app/Resources/Tinglan"
cp "$vendor"/{LICENSE,NOTICE,DISCLAIMER.md,Source.tar.gz} "$app/Resources/Tinglan/"
node Bridge/build.cjs
cp build/catalog.cjs "$app/Resources/"
cp "$runtime/LICENSE" "$app/Resources/Node-LICENSE.txt"
cp ../cocomusic/LICENSE "$app/Resources/GPL-3.txt"
cp NOTICE.txt "$app/Resources/"
cp Info.plist "$app/"
cp "$runtime/bin/node" "$app/MacOS/catalog-host"
codesign --force -s - "$app/MacOS/catalog-host"
swift -module-cache-path ../swiftcache Icon.swift
node Bridge/icon.cjs "$app/Resources/AppIcon.icns"
flags=(-swift-version 5 -target arm64-apple-macosx14.0 -module-cache-path ../swiftcache)
if [[ "${1-}" == "qa" ]]; then flags+=(-DQA Tests/Smoke.swift Tests/HuaweiTests.swift); else flags+=(-O); fi
swiftc "${flags[@]}" Sources/*.swift -o "$app/MacOS/SoundHarbor"
codesign --force --sign - "build/声屿.app"
codesign --verify --deep --strict "build/声屿.app"
