#!/usr/bin/env bash
# Stop 훅: 변경이 있을 때만 verify.sh를 실행한다. 세션 종료를 막지 않는다 (항상 exit 0).
# 변경 서명은 staged(git diff --cached)+unstaged diff+untracked 파일 내용 해시를 포함한다.
# 서명은 verify 성공 시에만 저장한다 — 실패하면 다음 Stop에서 다시 검증한다.
# GNU timeout이 없는 macOS에서도 동작하도록 python3로 timeout을 건다.
set -u
cd "$(dirname "$0")/../.." || exit 0
# reports/로그/서명 파일이 프로젝트 밖 symlink면 쓰지 않고 종료 (실경로 검사)
python3 - <<'PYEOF' || exit 0
import os, sys
root = os.path.realpath(".")
for rel in ("reports", "reports/hook-last.log", "reports/.verify-signature"):
    dest = os.path.join(root, rel)
    ancestor = dest
    while not os.path.lexists(ancestor):
        parent = os.path.dirname(ancestor)
        if parent == ancestor:
            break
        ancestor = parent
    real = os.path.realpath(ancestor)
    if not (real == root or real.startswith(root + os.sep)):
        sys.exit(1)
sys.exit(0)
PYEOF
mkdir -p reports

SIG=$(python3 - <<'PYEOF'
import hashlib, os, subprocess
h = hashlib.sha256()
EXCLUDE = ("reports/", ".harness-backup/", ".harness/handoff.md")
def excluded(path):
    return any(path == e.rstrip("/") or path.startswith(e) for e in EXCLUDE)
try:
    status = subprocess.run(["git", "status", "--porcelain"], capture_output=True, text=True, encoding="utf-8", timeout=10)
    if status.returncode == 0:
        for line in status.stdout.splitlines():
            path = line[3:].strip().strip('"')
            if " -> " in path:
                path = path.split(" -> ")[-1]
            if excluded(path):
                continue
            h.update(line.encode())
            if line.startswith("??") and os.path.isfile(path):
                try:
                    if os.path.getsize(path) <= 5 * 1024 * 1024:
                        with open(path, "rb") as f:
                            h.update(f.read())
                    else:
                        st = os.stat(path)
                        h.update("{}:{}".format(st.st_size, int(st.st_mtime)).encode())
                except OSError:
                    pass
        for args in (["git", "diff"], ["git", "diff", "--cached"],
                     ["git", "rev-parse", "HEAD"]):
            out = subprocess.run(args, capture_output=True, text=True, encoding="utf-8", timeout=10)
            h.update(out.stdout.encode())
        print(h.hexdigest())
        raise SystemExit
except SystemExit:
    raise
except Exception:
    pass
for root, dirs, files in os.walk("."):
    dirs[:] = [d for d in dirs if d not in (".git", "reports", "node_modules", ".harness-backup")]
    for name in sorted(files):
        path = os.path.join(root, name)
        try:
            st = os.stat(path)
            h.update("{}:{}:{}".format(path, st.st_size, int(st.st_mtime)).encode())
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

python3 - "$@" <<'PYEOF' > reports/hook-last.log 2>&1
import os, shutil, subprocess, sys

def _is_wsl_bash(path):
    if not path:
        return False
    norm = path.replace("/", chr(92)).lower()
    return norm.endswith(chr(92) + "system32" + chr(92) + "bash.exe") or         norm.endswith(chr(92) + "syswow64" + chr(92) + "bash.exe") or         (chr(92) + "windowsapps" + chr(92) + "bash.exe") in norm

def resolve_verify_shell():
    # ralph_loop.resolve_verify_shell과 같은 순서:
    # HARNESS_VERIFY_SHELL > Git Bash > PATH bash(WSL 제외) > sh
    override = os.environ.get("HARNESS_VERIFY_SHELL")
    if override:
        if os.path.exists(override):
            return override
        found = shutil.which(override)
        return found if found and not _is_wsl_bash(found) else None
    if os.name == "nt":
        roots = [os.environ.get("ProgramFiles"),
                 os.environ.get("ProgramFiles(x86)")]
        local = os.environ.get("LOCALAPPDATA")
        if local:
            roots.append(os.path.join(local, "Programs"))
        for root in roots:
            if not root:
                continue
            for rel in ("Git/bin/bash.exe", "Git/usr/bin/bash.exe"):
                candidate = os.path.join(root, rel)
                if os.path.exists(candidate):
                    return candidate
    for name in ("bash", "sh"):
        found = shutil.which(name)
        if found and not _is_wsl_bash(found):
            return found
    return None

shell = resolve_verify_shell()
if shell is None:
    print("[verify] 적합한 셸 없음 — Git Bash를 설치하거나 "
          "HARNESS_VERIFY_SHELL에 셸 경로를 지정하세요 "
          "(WSL bash는 Windows 경로 스크립트를 실행하지 못해 제외). "
          "verify를 건너뛰지 않습니다.")
    sys.exit(2)
try:
    r = subprocess.run([shell, "./verify.sh"], timeout=120)
    sys.exit(r.returncode)
except subprocess.TimeoutExpired:
    print("[verify] TIMEOUT (120s)")
    sys.exit(124)
PYEOF
CODE=$?
if [ "$CODE" = "0" ]; then
  echo "$SIG" > "$SIG_FILE"
  echo "verify: OK (reports/hook-last.log)"
elif [ "$CODE" = "124" ]; then
  echo "verify: TIMEOUT (reports/hook-last.log) — 서명을 저장하지 않아 다음 Stop에서 재검증합니다"
else
  echo "verify: exit=$CODE (reports/hook-last.log) — 서명을 저장하지 않아 다음 Stop에서 재검증합니다"
fi
exit 0
