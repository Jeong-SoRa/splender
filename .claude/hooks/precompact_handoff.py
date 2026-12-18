#!/usr/bin/env python3
"""PreCompact: 컨텍스트 압축 전에 작업 상태를 .harness/handoff.md에 남긴다."""
import datetime
import os
import subprocess
import sys

for _stream in (sys.stdout, sys.stderr):
    try:
        _stream.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass


def sh(cmd):
    try:
        return subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", timeout=10).stdout.strip()
    except Exception:
        return ""


def main():
    root = os.environ.get("CLAUDE_PROJECT_DIR", ".")
    # .harness가 프로젝트 밖 symlink면 쓰지 않는다 (실경로 검사)
    _dest = os.path.join(root, ".harness/handoff.md")
    _ancestor = _dest
    while not os.path.lexists(_ancestor):
        _parent = os.path.dirname(_ancestor)
        if _parent == _ancestor:
            break
        _ancestor = _parent
    _real_root = os.path.realpath(root)
    _real = os.path.realpath(_ancestor)
    if _real != _real_root and not _real.startswith(_real_root + os.sep):
        print("핸드오프 경로가 프로젝트 밖 symlink라 쓰지 않습니다", file=sys.stderr)
        return 0
    os.makedirs(os.path.join(root, ".harness"), exist_ok=True)
    lines = [
        "# 세션 핸드오프 (PreCompact 자동 기록)",
        f"- 시각: {datetime.datetime.now().isoformat(timespec='seconds')}",
        f"- 브랜치: {sh(['git', '-C', root, 'branch', '--show-current']) or '미확인'}",
        "",
        "## 변경 파일 (git status)",
        "```",
        sh(["git", "-C', root, "status", "--porcelain"]) or "(없음 또는 git 아님)",
        "```",
        "",
        "## 이어서 할 일",
        "- [ ] 위 변경 파일 중 미완성 작업 확인",
        "- [ ] traceability.yaml의 진행 중 REQ 확인",
        "- [ ] harness-seed.yaml open_questions 확인",
        "- [ ] ./verify.sh 통과 확인",
        "",
    ]
    with open(os.path.join(root, ".harness/handoff.md"), "w", encoding="utf-8", newline="
") as f:
        f.write(chr(10).join(lines))
    return 0


if __name__ == "__main__":
    sys.exit(main())
