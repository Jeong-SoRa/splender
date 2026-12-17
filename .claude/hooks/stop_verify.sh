#!/usr/bin/env bash
# Stop 훅: 변경이 있을 때만 verify.sh를 실행한다. 세션 종료를 막지 않는다 (항상 exit 0).
# GNU timeout이 없는 macOS에서도 동작하도록 python3로 timeout을 건다.
set -u
cd "$(dirname "$0")/../.." || exit 0
mkdir -p reports

# 변경 서명: git 상태 해시 (git이 없으면 주요 파일 mtime 해시)
SIG=$(python3 - <<'PYEOF'
import hashlib, os, subprocess
h = hashlib.sha256()
try:
    out = subprocess.run(["git", "status", "--porcelain"], capture_output=True, text=True, timeout=10)
    diff = subprocess.run(["git", "diff"], capture_output=True, text=True, timeout=10)
    if out.returncode == 0:
        h.update(out.stdout.encode()); h.update(diff.stdout.encode())
        print(h.hexdigest()); raise SystemExit
except Exception:
    pass
for root, dirs, files in os.walk("."):
    dirs[:] = [d for d in dirs if d not in (".git", "reports", "node_modules")]
    for name in sorted(files):
        path = os.path.join(root, name)
        try:
            st = os.stat(path)
            h.update(f"{path}:{st.st_size}:{int(st.st_mtime)}".encode())
        except OSError:
            pass
print(h.hexdigest())
PYEOF
)
SIG_FILE="reports/.verify-signature"
if [ -f "$SIG_FILE" ] && [ "$(cat "$SIG_FILE")" = "$SIG" ]; then
  echo "verify: 변경 없음 — 건너뜀"
  exit 0
fi
echo "$SIG" > "$SIG_FILE"

python3 - "$@" <<'PYEOF' > reports/hook-last.log 2>&1
import subprocess, sys
try:
    r = subprocess.run(["bash", "./verify.sh"], timeout=120)
    sys.exit(r.returncode)
except subprocess.TimeoutExpired:
    print("[verify] TIMEOUT (120s)")
    sys.exit(124)
PYEOF
CODE=$?
if [ "$CODE" = "124" ]; then
  echo "verify: TIMEOUT (reports/hook-last.log)"
else
  echo "verify: exit=$CODE (reports/hook-last.log)"
fi
exit 0
