#!/usr/bin/env python3
"""PreToolUse: 보호 경로 Edit/Write와 위험 Bash를 차단한다 (exit 2)."""
import fnmatch
import json
import sys

DENY_PATHS = ['.env', '.env.*', '~/.ssh/**', '.git/**']
DENY_COMMANDS = ['rm -rf', 'git push --force', 'git push -f']


def main():
    try:
        payload = json.load(sys.stdin)
    except Exception:
        return 0
    tool = payload.get("tool_name", "")
    args = payload.get("tool_input", {}) or {}
    if tool in ("Edit", "Write"):
        target = args.get("file_path", "")
        for pattern in DENY_PATHS:
            pat = pattern.replace("~/", "").lstrip("/")
            core = pat.replace("/**", "").replace("**/", "")
            if (fnmatch.fnmatch(target, pat) or fnmatch.fnmatch(target, f"**/{pat}")
                    or f"/{core}/" in target or target.endswith(f"/{core}")
                    or target == core):
                print(f"보호 경로 차단: {target} (패턴 {pattern})", file=sys.stderr)
                return 2
    if tool == "Bash":
        cmd = args.get("command", "")
        for bad in DENY_COMMANDS:
            if bad in cmd:
                print(f"위험 명령 차단: {bad}", file=sys.stderr)
                return 2
        # cat .env / echo > .env 같은 셸 우회 차단 (예시 파일은 허용)
        scrubbed = cmd.replace(".env.example", "").replace(".env.sample", "")
        for pattern in DENY_PATHS:
            core = pattern.replace("~/", "").lstrip("/").replace("/**", "")
            if core and core in scrubbed:
                print(f"보호 경로 셸 접근 차단: {core}", file=sys.stderr)
                return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
