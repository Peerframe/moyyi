#!/bin/sh
# 做出 build/moyyi.app。只用系统自带的工具，不下载任何东西。
set -e
cd "$(dirname "$0")/.."
A=build/moyyi.app; N=build/new.app
rm -rf "$N"; mkdir -p "$N/Contents/MacOS" "$N/Contents/Resources"
swiftc -O -swift-version 5 mac/main.swift -o "$N/Contents/MacOS/moyyi" -framework Cocoa -framework WebKit
cp -R core ui plugins package.json "$N/Contents/Resources/"
# 图标：源文件是 mac/icon/moyyi.icon，用 Icon Composer 改，改完按 README 重新编译
cp mac/icon/Assets.car mac/icon/moyyi.icns "$N/Contents/Resources/"
cat > "$N/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>moyyi</string>
<key>CFBundleExecutable</key><string>moyyi</string>
<key>CFBundleIconFile</key><string>moyyi</string>
<key>CFBundleIconName</key><string>moyyi</string>
<key>CFBundleIdentifier</key><string>local.moyyi.solo</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>0.1.0</string>
<key>CFBundleVersion</key><string>1</string>
<key>CFBundleDevelopmentRegion</key><string>zh_CN</string>
<key>LSMinimumSystemVersion</key><string>14.0</string>
<key>NSHighResolutionCapable</key><true/>
</dict></plist>
P
codesign --force --sign - "$N" 2>/dev/null
rm -rf "$A"; mv "$N" "$A"; echo "做好了：$PWD/$A"
