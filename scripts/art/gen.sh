#!/bin/sh
# 사용: gen.sh <작업폴더> <요청문> [참조그림...]
# Codex로 그림 한 장을 그려 <작업폴더>/out.png로 저장한다. 원본은 저장소 밖 media 폴더에 둔다.
set -e
CODEX=/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex
dir="$1"; prompt="$2"; shift 2
mkdir -p "$dir"; cd "$dir"
refs=""
for r in "$@"; do refs="$refs --image=$r"; done
# shellcheck disable=SC2086
"$CODEX" exec -m gpt-6.2-sol -s workspace-write --skip-git-repo-check "$prompt

그림 생성 도구로 그림 한 장을 만들고 이 폴더에 out.png로 저장하세요. 다른 파일은 만들지 마세요." $refs < /dev/null > log.txt 2>&1 || true
# 저장을 못 했으면 Codex가 만든 원본을 기록에서 찾아 가져온다
if [ ! -f out.png ]; then
  p=$(grep -o "$HOME/.codex/generated_images/[^ )\"]*\.png" log.txt | tail -1)
  [ -n "$p" ] && cp "$p" out.png
fi
test -f out.png && echo "done $dir" || { echo "FAIL $dir"; tail -5 log.txt; }
