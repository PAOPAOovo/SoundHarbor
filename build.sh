#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
app="build/声屿.app/Contents"
runtime="../runtime/node_modules/node-bin-darwin-arm64"
mkdir -p "$app/MacOS" "$app/Resources"
# Built-in arm64 Huawei music source (SoundHarbor custom build, 32 MiB response limit).
vendor=Vendor/Tinglan
huawei_bin=Vendor/HuaweiSource/huawei-source
printf '%s  %s\n' 71b80eb640c102019d3a905bd4a845fbdd85f4b5a70af3a186f20a64d98be90b "$huawei_bin" | shasum -a 256 -c -
install -m 755 "$huawei_bin" "$app/MacOS/huawei-source"
codesign --verify --strict "$app/MacOS/huawei-source"
mkdir -p "$app/Resources/Tinglan"
cp "$vendor"/{LICENSE,NOTICE,DISCLAIMER.md} "$app/Resources/Tinglan/"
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
