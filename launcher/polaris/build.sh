#!/usr/bin/env bash
# Build the Polaris IPK (webOS package) from app/ (and service/ once it exists).
# Output: dist/<id>_<version>_all.ipk
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"

ID=$(python3 -I -c 'import json;print(json.load(open("app/appinfo.json"))["id"])')
VERSION=$(python3 -I -c 'import json;print(json.load(open("app/appinfo.json"))["version"])')
OUT="dist/${ID}_${VERSION}_all.ipk"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

# --- data: app (+ service) + package info --------------------------------------
mkdir -p "$WORK/data/usr/palm/applications/$ID" "$WORK/data/usr/palm/packages/$ID"
cp -r app/. "$WORK/data/usr/palm/applications/$ID/"
SERVICES='[]'
if [ -f service/services.json ]; then
  SID=$(python3 -I -c 'import json;print(json.load(open("service/services.json"))["id"])')
  mkdir -p "$WORK/data/usr/palm/services/$SID"
  cp -r service/. "$WORK/data/usr/palm/services/$SID/"
  SERVICES="[\"$SID\"]"
fi
printf '{"id": "%s", "version": "%s", "app": "%s", "services": %s}\n' "$ID" "$VERSION" "$ID" "$SERVICES" \
  > "$WORK/data/usr/palm/packages/$ID/packageinfo.json"

# --- control -----------------------------------------------------------------
mkdir -p "$WORK/control"
SIZE=$(du -sk "$WORK/data" | cut -f1)
cat > "$WORK/control/control" <<EOF
Package: $ID
Version: $VERSION
Section: misc
Priority: optional
Architecture: all
Installed-Size: $SIZE
Maintainer: Odd Orbit Software
Description: Polaris launcher
webOS-Package-Format-Version: 2
webOS-Packager-Version: x.y.x
EOF

# --- assemble (order matters: debian-binary, control, data) --------------------
TAROPTS=(--owner=0 --group=0 --numeric-owner --sort=name --mtime='@0')
(cd "$WORK/control" && tar "${TAROPTS[@]}" -czf ../control.tar.gz ./)
(cd "$WORK/data" && tar "${TAROPTS[@]}" -czf ../data.tar.gz ./)
echo "2.0" > "$WORK/debian-binary"
mkdir -p dist
rm -f "$OUT"
# webOS's installer rejects GNU ar's "name/" members, so write a plain (BSD-style) ar archive.
python3 -I - "$OUT" "$WORK/debian-binary" "$WORK/control.tar.gz" "$WORK/data.tar.gz" <<'PY'
import os, sys, time
out, members = sys.argv[1], sys.argv[2:]
now = int(time.time())
with open(out, "wb") as f:
    f.write(b"!<arch>\n")
    for path in members:
        data = open(path, "rb").read()
        name = os.path.basename(path)
        header = "%-16s%-12d%-6d%-6d%-8s%-10d`\n" % (name, now, 0, 0, "100644", len(data))
        assert len(header) == 60
        f.write(header.encode("ascii"))
        f.write(data)
        if len(data) % 2:
            f.write(b"\n")
PY
echo "$OUT ($(du -h "$OUT" | cut -f1))"
