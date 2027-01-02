#!/bin/sh
# 打包后放到“应用程序”（~/Applications/Moyyi.app）并打开。电脑上只留这一个，build 里不留。
set -e
cd "$(dirname "$0")/.."
D="$HOME/Applications"; T="$D/Moyyi.app"; ID=local.moyyi.solo
[ ! -e "$T" ] || [ "$(defaults read "$T/Contents/Info" CFBundleIdentifier 2>/dev/null)" = $ID ] || { echo "$T 是别的软件，没有替换。先把它移走，再重新运行。" >&2; exit 1; }
[ ! -e "$T" ] || ! pgrep -f "$T/Contents/MacOS/" >/dev/null || { echo "Moyyi 正在运行。先退出，再重新运行。" >&2; exit 1; }
sh mac/build.sh
mkdir -p "$D"; rm -rf "$T"; mv build/Moyyi.app "$T"; rmdir build 2>/dev/null || true
echo "已安装：$T"; [ "$1" = --no-open ] || open "$T"
