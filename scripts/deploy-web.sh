#!/bin/sh
# 웹판을 https://cloud-arcade.sch0718.dev 에 올린다: sh scripts/deploy-web.sh
# Worker `cloud-arcade`(정적 파일만, 스크립트 없음). 사용자 도메인이라 DNS 레코드와 인증서는 Cloudflare가 만든다.
# 걷어내기: npx wrangler@4 delete cloud-arcade
# 커밋된 코드만 임시 폴더에 꺼내 빌드한다. 커밋하지 않는 src/data/visit-dates.local.ts(실제 방문 날짜)가 웹판에 들어가지 않게 하려는 것이다.
set -eu
cd "$(dirname "$0")/.."
npx vitest run > /dev/null || { printf '%s\n' '시험이 통과하지 않아 올리지 않습니다(npm test).'; exit 1; }
left=$(git status --porcelain | wc -l | tr -d ' ')
[ "$left" = 0 ] || printf '알림: 커밋하지 않은 변경 %s개는 올라가지 않습니다(커밋된 코드만 올림).\n' "$left"
src=$(mktemp -d /tmp/cloud-arcade-src.XXXXXXXXXX)
cfg=$(mktemp -d /tmp/cloud-arcade-cfg.XXXXXXXXXX)
trap 'rm -rf "$src" "$cfg"' EXIT
git archive HEAD | tar -x -C "$src"
ln -s "$PWD/node_modules" "$src/node_modules"
(cd "$src" && npx vite build --outDir "$src/out" > /dev/null)
[ ! -e "$src/src/data/visit-dates.local.ts" ] || { printf '%s\n' '방문 날짜 파일이 섞였습니다. 올리지 않습니다.'; exit 1; }
printf '올릴 파일 %s개\n' "$(find "$src/out" -type f | wc -l | tr -d ' ')"
cat > "$cfg/wrangler.json" <<JSON
{ "name": "cloud-arcade", "compatibility_date": "2026-12-01", "assets": { "directory": "$src/out" },
  "routes": [{ "pattern": "cloud-arcade.sch0718.dev", "custom_domain": true }], "workers_dev": false }
JSON
npx --yes wrangler@4 deploy --config "$cfg/wrangler.json"
