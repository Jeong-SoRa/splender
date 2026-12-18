#!/usr/bin/env python3
"""PreToolUse: 보호 경로 접근과 위험 Bash를 차단한다 (exit 2).

Claude Code와 Codex 양쪽 입력 형식을 모두 처리한다:
- Claude Code: tool_name Read/Edit/Write/NotebookEdit + tool_input.file_path
  (NotebookEdit은 notebook_path), 셸은 Bash + tool_input.command.
- Codex: 파일 편집은 apply_patch로 들어오고 tool_input.command에 패치 본문이
  들어 있다. 패치 헤더(*** Add File:/Update File:/Delete File:/Move to:)에서
  대상 경로를 추출해 검사한다. 셸은 Claude Code와 같은 Bash 형식이다.

fail-closed: 입력 JSON을 파싱할 수 없으면 통과시키지 않고 차단한다.
.env* 비밀 파일(.env, .env.local, .env.production 등)은 항상 차단하고
.env.example/.env.sample/.env.template만 허용한다. 경로 비교는 대소문자를
구분하지 않고(.ENV, .SSH도 차단), symlink는 실경로(realpath)로 풀어 검사한다.

Bash 검사는 "명령 위치" 기준이다. 따옴표/이스케이프 분할('curl', cu''rl,
c\\url, $'\\x63url'), 서브셸/그룹/함수/케이스, 환경변수 경유(X=curl; $X,
${X}rl, curl${IFS}...), 래퍼(sudo/env/command/exec/eval/timeout/nice/
xargs/find -exec/busybox/setsid 등), bash -c 안쪽, 셸 here-doc/here-string
본문, 프로세스 치환으로 셸에 먹이는 echo 리터럴, 인코딩 파이프
(base64 -d | sh, echo 리터럴 | sh)까지 따라가며 검사한다.
반대로 echo/printf 인자, git commit/tag 메시지, which/command -v 조회,
mycurl 같은 부분 문자열, cat here-doc 본문(문서 데이터)은 오탐이라 통과한다.

한계(명시): 이 훅은 셸 전체를 실행해 보지 않는 정적 검사다.
- 인터프리터 경유 실행(python3 -c, perl -e, node -e, awk system 등)과
  스크립트 파일 내용(bash script.sh, source script.sh, cat script.sh | sh)은
  잡을 수 없다.
- 값을 알 수 없는 변수/명령 치환 결과($UNKNOWN, $(cat file))를 명령 위치에
  쓰는 경우, 파일/네트워크에서 읽은 내용을 실행하는 경우는 잡을 수 없다.
- 변수 조립 중 일부(간접 참조의 동적 이름, 배열 전체 확장, 글로브/틸드
  확장 결과, alias/함수 재정의로 바뀐 의미)는 근사 검사에 그친다.
결정적 차단은 settings.json deny와 샌드박스가 담당하고, 이 훅은 이중 방어다.
"""
import fnmatch
import json
import os
import re
import sys

for _stream in (sys.stdout, sys.stderr):
    try:
        _stream.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
MIN_PYTHON = (3, 8)
if sys.version_info[:2] < MIN_PYTHON:
    print(f"보호 훅 차단: Python 3.8 이상이 필요합니다 "
          f"(현재 {sys.version_info[0]}.{sys.version_info[1]}).", file=sys.stderr)
    raise SystemExit(2)  # fail-closed

DENY_PATHS = ['.env', '.env.*', '~/.ssh/**', '.git/**']
DENY_COMMANDS = ['rm -rf', 'git push --force', 'git push -f']
ENV_EXAMPLES = {".env.example", ".env.sample", ".env.template"}
SHELLS = {"bash", "sh", "zsh", "dash", "ksh", "ash"}
KEYWORDS = {"if", "then", "else", "elif", "fi", "while", "until", "do",
            "done", "case", "esac", "for", "select", "coproc", "!", "in"}
LONG_FLAG_EQUIV = {"--recursive": "r", "--force": "f", "--interactive": "i",
                   "--verbose": "v", "--dir": "d"}
MAX_COMMAND_CHARS = 200000
MAX_DEPTH = 6
PLACEHOLDER_RE = re.compile("\x01([A-Za-z0-9_]+)\x02")


def is_env_secret(path):
    base = os.path.basename(str(path).rstrip("/")).lower()
    if base in ENV_EXAMPLES:
        return False
    return base in (".env", ".envrc") or base.startswith(".env.") \
        or base.startswith(".envrc.")


def _path_blocked_text(target):
    """문자열 경로 자체에 대한 대소문자 비구분 차단 판정."""
    if not target:
        return None
    if is_env_secret(target):
        return ".env* 비밀 파일"
    lowered = str(target).lower()
    for pattern in DENY_PATHS:
        pat = pattern.replace("~/", "").lstrip("/").lower()
        core = pat.replace("/**", "").replace("**/", "")
        if (fnmatch.fnmatch(lowered, pat)
                or fnmatch.fnmatch(lowered, "**/" + pat)
                or (core and ("/" + core + "/") in lowered)
                or (core and lowered.endswith("/" + core))
                or lowered == core):
            return pattern
    return None


def path_blocked(target):
    """차단 사유(패턴) 또는 None. symlink 실경로도 함께 검사한다."""
    hit = _path_blocked_text(target)
    if hit:
        return hit
    if target:
        try:
            ancestor = os.path.abspath(str(target))
            suffix = []
            while not os.path.lexists(ancestor):
                parent = os.path.dirname(ancestor)
                if parent == ancestor:
                    break
                suffix.append(os.path.basename(ancestor))
                ancestor = parent
            real = os.path.realpath(ancestor)
            if suffix:
                real = os.path.join(real, *reversed(suffix))
            if real != os.path.abspath(str(target)):
                return _path_blocked_text(real)
        except Exception:
            pass
    return None


def word_path_blocked(word):
    """명령 인자 단어 하나가 보호 경로를 가리키는지 검사."""
    if not word or PLACEHOLDER_RE.fullmatch(word):
        return None
    candidate = word.strip(",;:)")
    if not candidate or candidate.startswith("-") and "=" not in candidate:
        # -rf 같은 플래그는 경로가 아니다. --file=.env는 아래에서 검사한다.
        if not candidate.startswith("--"):
            return None
    if path_blocked(candidate):
        return candidate
    scrubbed = candidate
    for example in ENV_EXAMPLES:
        scrubbed = re.sub(re.escape(example), " ", scrubbed,
                          flags=re.IGNORECASE)
    if re.search(r"(?<![\w.-])\.env(?:rc)?(?:\.[\w-]+)?(?![\w-])", scrubbed,
                 re.IGNORECASE):
        return ".env*"
    for pattern in DENY_PATHS:
        core = pattern.replace("~/", "").lstrip("/").replace("/**", "")
        if core and core.lower() != ".env" and re.search(
                r"(?<![\w.-])" + re.escape(core) + r"(?![\w-])",
                scrubbed, re.IGNORECASE):
            return core
    # symlink 실경로: cat link.txt(→.env) 차단
    if candidate and not candidate.startswith("-") \
            and os.path.lexists(candidate) and path_blocked(candidate):
        return candidate
    return None


# ---------------------------------------------------------------- 셸 스캐너

def _matching_paren(text, start):
    """text[start]가 '('일 때 짝이 맞는 ')' 인덱스. 없으면 len(text)."""
    depth = 0
    i = start
    in_s = in_d = False
    while i < len(text):
        ch = text[i]
        if in_s:
            if ch == "'":
                in_s = False
            i += 1
            continue
        if in_d:
            if ch == "\\" and i + 1 < len(text):
                i += 2
                continue
            if ch == '"':
                in_d = False
            elif text.startswith("$(", i) or text.startswith("<(", i) \
                    or text.startswith(">(", i):
                depth += 1
                i += 2
                continue
            elif ch == ")" and depth > 0:
                depth -= 1
            i += 1
            continue
        if ch == "\\" and i + 1 < len(text):
            i += 2
            continue
        if ch == "'":
            in_s = True
        elif ch == '"':
            in_d = True
        elif ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
            if depth == 0:
                return i
        i += 1
    return len(text)


def _decode_ansi_c(body):
    """$'...' 본문의 이스케이프를 실제 문자열로 바꾼다."""
    out = []
    i = 0
    simple = {"n": "\n", "t": "\t", "r": "\r", "a": "\a", "b": "\b",
              "f": "\f", "v": "\v", "e": "\x1b", "\\": "\\", "'": "'",
              '"': '"', "?": "?"}
    while i < len(body):
        ch = body[i]
        if ch != "\\" or i + 1 >= len(body):
            out.append(ch)
            i += 1
            continue
        esc = body[i + 1]
        if esc in simple:
            out.append(simple[esc])
            i += 2
        elif esc == "x":
            m = re.match(r"[0-9a-fA-F]{1,2}", body[i + 2:])
            if m:
                out.append(chr(int(m.group(0), 16)))
                i += 2 + len(m.group(0))
            else:
                out.append("x")
                i += 2
        elif esc in "uU":
            width = 4 if esc == "u" else 8
            m = re.match(r"[0-9a-fA-F]{1,%d}" % width, body[i + 2:])
            if m:
                try:
                    out.append(chr(int(m.group(0), 16)))
                except (ValueError, OverflowError):
                    pass
                i += 2 + len(m.group(0))
            else:
                i += 2
        elif esc in "01234567":
            m = re.match(r"[0-7]{1,3}", body[i + 1:])
            out.append(chr(int(m.group(0), 8) & 0xFF))
            i += 1 + len(m.group(0))
        elif esc == "c" and i + 2 < len(body):
            out.append(chr(ord(body[i + 2].upper()) & 0x1F))
            i += 3
        else:
            out.append(esc)
            i += 2
    return "".join(out)


class _Context:
    """재귀 검사 공유 상태: here-doc 본문, 치환 정보, 깊이."""

    def __init__(self):
        self.heredocs = []      # [{body, quoted}]
        self.substs = {}        # placeholder 이름 -> {inner, literal, decoder}
        self.counter = 0

    def next_id(self, prefix):
        self.counter += 1
        return "%s%d" % (prefix, self.counter)


def _extract_heredocs(cmd, ctx):
    """here-doc 본문을 분리한다. (본문이 제거된 명령, 본문 목록) 반환.

    본문은 placeholder 리다이렉션 대상(__HEREDOC_n__)으로 연결되며,
    셸/source가 읽는 경우에만 명령으로 검사한다. cat 등 데이터로 읽는
    본문은 문서 내용이라 검사하지 않는다 (따옴표 없는 구분자면 본문 안
    명령 치환은 실행되므로 따로 검사한다 — bash_blocked에서 처리).
    """
    found = []  # (line_end_index, delimiter, strip_tabs, quoted)
    i = 0
    in_s = in_d = False
    arith = 0
    while i < len(cmd):
        ch = cmd[i]
        if in_s:
            if ch == "'":
                in_s = False
            i += 1
            continue
        if in_d:
            if ch == "\\" and i + 1 < len(cmd):
                i += 2
                continue
            if ch == '"':
                in_d = False
            i += 1
            continue
        if ch == "\\" and i + 1 < len(cmd):
            i += 2
            continue
        if ch == "'":
            in_s = True
            i += 1
            continue
        if ch == '"':
            in_d = True
            i += 1
            continue
        if ch == "#" and (i == 0 or cmd[i - 1] in " \t\n;|&("):
            nl = cmd.find("\n", i)
            i = len(cmd) if nl < 0 else nl
            continue
        if cmd.startswith("$((", i) or cmd.startswith("((", i):
            arith += 1
            i += 3 if cmd.startswith("$((", i) else 2
            continue
        if arith and cmd.startswith("))", i):
            arith -= 1
            i += 2
            continue
        if cmd.startswith("$(", i) or cmd.startswith("<(", i) \
                or cmd.startswith(">(", i):
            # 치환 안 here-doc은 재귀 검사에서 처리한다 (여기서는 건너뜀).
            # 단, 본문 줄이 바깥 줄 구조와 섞이면 근사 처리한다.
            i += 2
            continue
        if not arith and cmd.startswith("<<", i) \
                and not cmd.startswith("<<<", i) \
                and (i == 0 or cmd[i - 1] != "<"):
            m = re.match(r"<<(-)?[ \t]*(['\"\\]?)([A-Za-z0-9_][A-Za-z0-9_.-]*)\2",
                         cmd[i:])
            if m:
                line_end = cmd.find("\n", i)
                if line_end < 0:
                    line_end = len(cmd)
                found.append((i, i + m.end(), line_end, m.group(3),
                              bool(m.group(1)), bool(m.group(2))))
                i += m.end()
                continue
        i += 1
    if not found:
        return cmd, []
    # 줄 단위로 본문을 걷어낸다. 같은 줄의 here-doc은 순서대로 본문이 온다.
    lines = cmd.split("\n")
    # 각 found가 속한 줄 번호 계산
    offsets = []
    pos = 0
    for line in lines:
        offsets.append(pos)
        pos += len(line) + 1

    def line_of(index):
        lo = 0
        for idx, off in enumerate(offsets):
            if off <= index:
                lo = idx
        return lo

    by_line = {}
    for item in found:
        by_line.setdefault(line_of(item[0]), []).append(item)
    out_lines = []
    bodies = []
    idx = 0
    while idx < len(lines):
        line = lines[idx]
        if idx in by_line:
            # 연산자를 placeholder 대상으로 바꾼다 (뒤에서부터 치환)
            items = sorted(by_line[idx], key=lambda x: -x[0])
            new_line = line
            placeholders = {}
            for start, end, _le, delim, strip_tabs, quoted in items:
                rel_start = start - offsets[idx]
                rel_end = end - offsets[idx]
                placeholder = "__HEREDOC_%d__" % (len(ctx.heredocs)
                                                  + len(placeholders))
                placeholders[start] = placeholder
                new_line = (new_line[:rel_start] + "<< " + placeholder
                            + new_line[rel_end:])
            out_lines.append(new_line)
            idx += 1
            for start, _end, _le, delim, strip_tabs, quoted in \
                    sorted(by_line[idx - 1], key=lambda x: x[0]):
                body_lines = []
                while idx < len(lines):
                    candidate = lines[idx].lstrip("\t") if strip_tabs \
                        else lines[idx]
                    if candidate.strip() == delim:
                        idx += 1
                        break
                    body_lines.append(lines[idx])
                    idx += 1
                body = "\n".join(body_lines)
                if body_lines:
                    body += "\n"
                entry = {"body": body, "quoted": quoted,
                         "placeholder": placeholders[start]}
                ctx.heredocs.append(entry)
                bodies.append(entry)
            continue
        out_lines.append(line)
        idx += 1
    return "\n".join(out_lines), bodies


def split_segments(cmd):
    """명령을 세그먼트로 나눈다. [(텍스트, 앞_구분자)] 반환.

    구분자: ; & | || && 개행 ( ) { } ;; 등. 따옴표·명령 치환·프로세스
    치환·${}·산술·[[ ]]·배열 대입 안의 구분자는 나누지 않는다.
    """
    segments = []
    cur = []
    sep_before = None
    i = 0
    in_s = in_d = False
    subst_depth = 0     # $( <( >( ${ 깊이
    arith_depth = 0
    test_depth = 0      # [[ ]]
    array_depth = 0     # name=( ... )
    at_word_start = True

    def flush(sep):
        nonlocal cur, sep_before
        text = "".join(cur).strip()
        if text:
            segments.append((text, sep_before))
        cur = []
        sep_before = sep

    while i < len(cmd):
        ch = cmd[i]
        if in_s:
            cur.append(ch)
            if ch == "'":
                in_s = False
            i += 1
            continue
        if in_d:
            cur.append(ch)
            if ch == "\\" and i + 1 < len(cmd):
                cur.append(cmd[i + 1])
                i += 2
                continue
            if ch == '"':
                in_d = False
            elif cmd.startswith("$(", i) or cmd.startswith("<(", i) \
                    or cmd.startswith(">(", i) or cmd.startswith("${", i):
                subst_depth += 1
                cur.append(cmd[i + 1])
                i += 2
                continue
            elif ch == ")" and subst_depth > 0:
                subst_depth -= 1
            elif ch == "}" and subst_depth > 0:
                subst_depth -= 1
            i += 1
            continue
        if subst_depth > 0 or arith_depth > 0 or array_depth > 0:
            if ch == "\\" and i + 1 < len(cmd):
                cur.append(cmd[i:i + 2])
                i += 2
                continue
            if ch == "'":
                in_s = True
            elif ch == '"':
                in_d = True
            elif cmd.startswith("$(", i) or cmd.startswith("<(", i) \
                    or cmd.startswith(">(", i) or cmd.startswith("${", i):
                subst_depth += 1
                cur.append(cmd[i:i + 2])
                i += 2
                continue
            elif ch == "(" and (arith_depth > 0 or array_depth > 0):
                if arith_depth > 0:
                    arith_depth += 1
                else:
                    array_depth += 1
            elif ch == ")":
                if subst_depth > 0:
                    subst_depth -= 1
                elif arith_depth > 0:
                    arith_depth -= 1
                elif array_depth > 0:
                    array_depth -= 1
            elif ch == "}" and subst_depth > 0:
                subst_depth -= 1
            cur.append(ch)
            i += 1
            continue
        if ch == "\\" and i + 1 < len(cmd):
            if cmd[i + 1] == "\n":
                cur.append(" ")
            else:
                cur.append(cmd[i:i + 2])
            at_word_start = False
            i += 2
            continue
        if ch == "'":
            in_s = True
            cur.append(ch)
            at_word_start = False
            i += 1
            continue
        if ch == '"':
            in_d = True
            cur.append(ch)
            at_word_start = False
            i += 1
            continue
        if ch == "#" and at_word_start:
            nl = cmd.find("\n", i)
            i = len(cmd) if nl < 0 else nl
            continue
        if cmd.startswith("$((", i):
            arith_depth += 1
            cur.append("$((")
            at_word_start = False
            i += 3
            continue
        if cmd.startswith("((", i) and at_word_start:
            arith_depth += 1
            cur.append("((")
            at_word_start = False
            i += 2
            continue
        if cmd.startswith("$(", i) or cmd.startswith("<(", i) \
                or cmd.startswith(">(", i) or cmd.startswith("${", i):
            subst_depth += 1
            cur.append(cmd[i:i + 2])
            at_word_start = False
            i += 2
            continue
        if cmd.startswith("[[", i) and at_word_start:
            test_depth += 1
            cur.append("[[")
            at_word_start = False
            i += 2
            continue
        if test_depth > 0 and cmd.startswith("]]", i):
            test_depth -= 1
            cur.append("]]")
            i += 2
            continue
        if ch == "(" and cur and "".join(cur).rstrip().endswith("="):
            array_depth += 1
            cur.append(ch)
            at_word_start = False
            i += 1
            continue
        if test_depth == 0:
            two = cmd[i:i + 2]
            if two in ("&&", "||", ";;", ";&", "|&"):
                flush(two)
                at_word_start = True
                i += 2
                continue
            if ch in ";\n":
                flush(ch)
                at_word_start = True
                i += 1
                continue
            if ch == "&":
                if cmd.startswith("&>", i) or (cur and cur[-1] in "<>"):
                    cur.append(ch)
                    i += 1
                    continue
                flush("&")
                at_word_start = True
                i += 1
                continue
            if ch == "|":
                flush("|")
                at_word_start = True
                i += 1
                continue
            if ch in "()":
                flush(ch)
                at_word_start = True
                i += 1
                continue
            if ch == "{" and at_word_start and \
                    (i + 1 >= len(cmd) or cmd[i + 1] in " \t\n;"):
                flush("{")
                at_word_start = True
                i += 1
                continue
            if ch == "}" and at_word_start:
                flush("}")
                at_word_start = True
                i += 1
                continue
        cur.append(ch)
        at_word_start = ch in " \t"
        i += 1
    flush(None)
    return segments


class _Segment:
    def __init__(self):
        self.words = []       # 확장된 단어 문자열 목록
        self.redirs = []      # [(연산자, 대상 단어)]
        self.substs = []      # 명령 치환 placeholder 이름 목록
        self.procsubsts = []  # 프로세스 치환 placeholder 이름 목록


def _expand_var(name, env, ctx):
    """변수 이름 → 값 또는 placeholder."""
    if name == "IFS":
        return env.get("IFS", " \t\n")
    if name in env:
        return env[name]
    return "\x01%s\x02" % name


def _expand_braced(body, env, ctx):
    """${...} 본문 확장 (기본값/대체/부분문자열 등 흔한 형태)."""
    if body.startswith("#") and re.fullmatch(r"#[A-Za-z_][A-Za-z0-9_]*", body):
        return "\x01LEN\x02"
    indirect = body.startswith("!")
    if indirect:
        body = body[1:]
    m = re.match(r"^([A-Za-z_][A-Za-z0-9_]*)(\[([^\]]+)\])?(.*)$", body, re.S)
    if not m:
        if re.fullmatch(r"[0-9@*#?$!_-]", body or ""):
            return "\x01SPECIAL\x02"
        return "\x01BRACED\x02"
    name, _bracket, index, rest = m.groups()
    key = "%s[%s]" % (name, index) if index is not None else name
    value = env.get(key)
    if value is None and index is not None and index in ("@", "*"):
        value = env.get(name)
    if indirect and value is not None:
        value = env.get(value)
        key = value if value is not None else key
    if not rest:
        if value is not None:
            return value
        return _expand_var(key, env, ctx)
    for op in (":-", ":=", ":+", ":?", "-", "=", "+", "?"):
        if rest.startswith(op):
            arg = rest[len(op):]
            arg_value = _expand_fragment(arg, env, ctx)
            empty = value is None or (op.startswith(":") and value == "")
            if op.endswith("-"):
                return arg_value if empty else value
            if op.endswith("="):
                if empty:
                    env[key] = arg_value
                    return arg_value
                return value
            if op.endswith("+"):
                return arg_value if not empty else ""
            return value if not empty else "\x01UNSET\x02"
    if rest.startswith(":") and re.match(r"^:\s*-?\d+", rest):
        # 부분 문자열 ${VAR:offset[:length]}
        if value is None:
            return _expand_var(key, env, ctx)
        parts = rest[1:].split(":")
        try:
            offset = int(parts[0].strip())
            start = offset if offset >= 0 else max(0, len(value) + offset)
            if len(parts) > 1 and parts[1].strip():
                return value[start:start + int(parts[1].strip())]
            return value[start:]
        except ValueError:
            return value
    if rest in ("^^", ",,"):
        if value is None:
            return _expand_var(key, env, ctx)
        return value.upper() if rest == "^^" else value.lower()
    if rest.startswith(("#", "%")):
        return value if value is not None else _expand_var(key, env, ctx)
    if rest.startswith("/"):
        return value if value is not None else _expand_var(key, env, ctx)
    return value if value is not None else _expand_var(key, env, ctx)


def _expand_fragment(text, env, ctx):
    """${VAR:-기본값} 안쪽 같은 짧은 조각의 변수 확장."""
    out = []
    i = 0
    while i < len(text):
        if text.startswith("${", i):
            end = text.find("}", i)
            if end < 0:
                out.append(text[i:])
                break
            out.append(_expand_braced(text[i + 2:end], env, ctx))
            i = end + 1
            continue
        m = re.match(r"\$([A-Za-z_][A-Za-z0-9_]*)", text[i:])
        if m:
            out.append(_expand_var(m.group(1), env, ctx))
            i += m.end()
            continue
        if text[i] not in "\"'":
            out.append(text[i])
        i += 1
    return "".join(out)


def _printf_literal(words):
    """printf 인자 → 리터럴 출력 근사. 알 수 없으면 None."""
    if not words:
        return None
    fmt = words[0]
    args = list(words[1:])
    if PLACEHOLDER_RE.search(fmt):
        return None
    out = []
    i = 0
    arg_index = 0
    while i < len(fmt):
        ch = fmt[i]
        if ch == "\\" and i + 1 < len(fmt):
            esc = fmt[i + 1]
            if esc == "x":
                m = re.match(r"[0-9a-fA-F]{1,2}", fmt[i + 2:])
                if m:
                    out.append(chr(int(m.group(0), 16)))
                    i += 2 + len(m.group(0))
                    continue
            if esc in "01234567":
                m = re.match(r"[0-7]{1,3}", fmt[i + 1:])
                out.append(chr(int(m.group(0), 8) & 0xFF))
                i += 1 + len(m.group(0))
                continue
            out.append(_decode_ansi_c(fmt[i:i + 2]))
            i += 2
            continue
        if ch == "%" and i + 1 < len(fmt):
            spec = fmt[i + 1]
            if spec == "%":
                out.append("%")
            elif spec in "sdq":
                if arg_index < len(args):
                    if PLACEHOLDER_RE.search(args[arg_index]):
                        return None
                    out.append(args[arg_index])
                    arg_index += 1
            else:
                out.append("%" + spec)
            i += 2
            continue
        out.append(ch)
        i += 1
    return "".join(out)


def _echo_literal(words):
    """echo 인자 → 리터럴 출력 근사. 알 수 없으면 None."""
    args = list(words)
    interpret = False
    while args and re.fullmatch(r"-[neE]+", args[0]):
        if "e" in args[0]:
            interpret = True
        args = args[1:]
    if any(PLACEHOLDER_RE.search(a) for a in args):
        return None
    text = " ".join(args)
    if interpret:
        text = _decode_ansi_c(text)
    return text


def _is_decoder(words):
    """base64 -d / xxd -r / openssl enc -d 같은 디코더 명령인지."""
    if not words:
        return False
    head = os.path.basename(words[0]).lower()
    args = words[1:]
    if head in ("base64", "base32", "basenc"):
        return any(a in ("-d", "--decode") or
                   (a.startswith("-") and not a.startswith("--")
                    and "d" in a[1:]) for a in args)
    if head == "xxd":
        return any(a.startswith("-") and "r" in a[1:] for a in args
                   if not a.startswith("--"))
    if head == "openssl":
        return "enc" in args and "-d" in args or \
            ("base64" in args and "-d" in args)
    if head in ("gzip", "gunzip", "zcat", "xz", "bzip2", "unzip"):
        return True
    if head == "rev":
        return True
    return False


def _decode_literal(text, words):
    """디코더 명령으로 리터럴을 디코딩한 결과. 실패하면 None."""
    import base64 as _b64
    head = os.path.basename(words[0]).lower() if words else ""
    compact = re.sub(r"\s+", "", text)
    try:
        if head in ("base64", "openssl"):
            return _b64.b64decode(compact, validate=False).decode(
                "utf-8", "replace")
        if head == "base32":
            return _b64.b32decode(compact).decode("utf-8", "replace")
        if head == "xxd":
            return bytes.fromhex(compact).decode("utf-8", "replace")
        if head == "rev":
            return text[::-1]
    except Exception:
        return None
    return None


def _pipeline_literal(cmd, env, ctx, depth):
    """명령 치환/프로세스 치환 안쪽이 리터럴 출력이면 그 문자열.

    echo/printf 리터럴, which/command -v 조회, 디코더 파이프
    (echo <b64> | base64 -d)를 따라간다. 알 수 없으면 None.
    """
    segments = split_segments(cmd)
    if not segments:
        return None
    literal = None
    for index, (text, sep) in enumerate(segments):
        seg = tokenize(text, dict(env), ctx, depth)
        words = seg.words
        if not words:
            return None
        head = os.path.basename(words[0]).lower()
        if index == 0:
            if head == "echo":
                literal = _echo_literal(words[1:])
            elif head == "printf":
                literal = _printf_literal(words[1:])
            elif head in ("which", "type") and len(words) >= 2:
                literal = words[-1]
            elif head == "command" and len(words) >= 3 \
                    and words[1] in ("-v", "-V"):
                literal = words[2]
            else:
                return None
            if literal is None:
                return None
        else:
            if sep != "|":
                return None
            if _is_decoder(words):
                literal = _decode_literal(literal, words)
                if literal is None:
                    return None
            elif head in ("cat", "tee"):
                pass
            elif head == "tr" and len(words) >= 3:
                literal = literal.translate(str.maketrans(
                    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ",
                    "nopqrstuvwxyzabcdefghijklmNOPQRSTUVWXYZABCDEFGHIJKLM")) \
                    if "a-z" in words[1] else None
                if literal is None:
                    return None
            else:
                return None
    return literal


def _pipeline_is_decoder(cmd, env, ctx, depth):
    segments = split_segments(cmd)
    if not segments:
        return False
    text = segments[-1][0]
    seg = tokenize(text, dict(env), ctx, depth)
    return _is_decoder(seg.words)


def tokenize(text, env, ctx, depth=0):
    """세그먼트 텍스트 → _Segment (단어 확장·리다이렉션·치환 수집)."""
    seg = _Segment()
    words = []
    cur = []
    cur_active = False
    pending_redir = None
    i = 0

    def flush_word():
        nonlocal cur, cur_active, pending_redir
        if not cur_active:
            return
        word = "".join(cur)
        cur = []
        cur_active = False
        if pending_redir is not None:
            seg.redirs.append((pending_redir, word))
            pending_redir = None
        else:
            words.append(word)

    def append_text(value, split=False):
        nonlocal cur, cur_active
        cur_active = True
        if not split:
            cur.append(value)
            return
        # 따옴표 없는 확장 결과는 단어 분리된다 ($X, ${IFS} 등)
        parts = re.split(r"[ \t\n]+", value)
        for index, part in enumerate(parts):
            if index > 0:
                flush_word()
                cur_active = True
            if part:
                cur.append(part)
        if value and value[-1] in " \t\n":
            flush_word()

    def read_dollar(pos, quoted):
        """$ 확장 하나를 읽어 (값, 다음 위치, 분리 여부) 반환."""
        rest = text[pos:]
        if rest.startswith("$'"):
            end = pos + 2
            while end < len(text):
                if text[end] == "\\":
                    end += 2
                    continue
                if text[end] == "'":
                    break
                end += 1
            return _decode_ansi_c(text[pos + 2:end]), min(end + 1, len(text)), False
        if rest.startswith('$"'):
            return None, pos + 1, False  # $"..."는 큰따옴표로 이어서 처리
        if rest.startswith("$(("):
            end = text.find("))", pos)
            end = len(text) if end < 0 else end + 2
            return "\x01ARITH\x02", end, False
        if rest.startswith("$("):
            close = _matching_paren(text, pos + 1)
            inner = text[pos + 2:close]
            name = ctx.next_id("SUBST")
            literal = _pipeline_literal(inner, env, ctx, depth)
            ctx.substs[name] = {
                "inner": inner, "literal": literal,
                "decoder": _pipeline_is_decoder(inner, env, ctx, depth)}
            seg.substs.append(name)
            value = literal if literal is not None else "\x01%s\x02" % name
            return value, min(close + 1, len(text)), not quoted
        if rest.startswith("${"):
            end = pos + 2
            nest = 1
            while end < len(text) and nest:
                if text.startswith("${", end):
                    nest += 1
                    end += 2
                    continue
                if text[end] == "}":
                    nest -= 1
                    if nest == 0:
                        break
                end += 1
            value = _expand_braced(text[pos + 2:end], env, ctx)
            return value, min(end + 1, len(text)), not quoted
        m = re.match(r"\$([A-Za-z_][A-Za-z0-9_]*)", rest)
        if m:
            return _expand_var(m.group(1), env, ctx), pos + m.end(), not quoted
        if len(rest) >= 2 and rest[1] in "0123456789@*#?$!_-":
            return "\x01SPECIAL\x02", pos + 2, False
        return "$", pos + 1, False

    while i < len(text):
        ch = text[i]
        if ch in " \t":
            flush_word()
            i += 1
            continue
        if ch == "#" and not cur_active:
            break
        if ch == "'":
            end = text.find("'", i + 1)
            if end < 0:
                end = len(text)
            append_text(text[i + 1:end])
            i = min(end + 1, len(text))
            continue
        if ch == '"':
            i += 1
            cur_active = True
            while i < len(text) and text[i] != '"':
                if text[i] == "\\" and i + 1 < len(text) \
                        and text[i + 1] in '$`"\\\n':
                    if text[i + 1] != "\n":
                        cur.append(text[i + 1])
                    i += 2
                    continue
                if text[i] == "$":
                    value, i, _split = read_dollar(i, quoted=True)
                    if value is not None:
                        cur.append(value)
                    continue
                if text[i] == "`":
                    end = text.find("`", i + 1)
                    if end < 0:
                        end = len(text)
                    inner = text[i + 1:end]
                    name = ctx.next_id("SUBST")
                    literal = _pipeline_literal(inner, env, ctx, depth)
                    ctx.substs[name] = {
                        "inner": inner, "literal": literal,
                        "decoder": _pipeline_is_decoder(inner, env, ctx, depth)}
                    seg.substs.append(name)
                    cur.append(literal if literal is not None
                               else "\x01%s\x02" % name)
                    i = min(end + 1, len(text))
                    continue
                cur.append(text[i])
                i += 1
            i = min(i + 1, len(text))
            continue
        if ch == "`":
            end = text.find("`", i + 1)
            if end < 0:
                end = len(text)
            inner = text[i + 1:end]
            name = ctx.next_id("SUBST")
            literal = _pipeline_literal(inner, env, ctx, depth)
            ctx.substs[name] = {
                "inner": inner, "literal": literal,
                "decoder": _pipeline_is_decoder(inner, env, ctx, depth)}
            seg.substs.append(name)
            append_text(literal if literal is not None
                        else "\x01%s\x02" % name, split=True)
            i = min(end + 1, len(text))
            continue
        if text.startswith("<(", i) or text.startswith(">(", i):
            close = _matching_paren(text, i + 1)
            inner = text[i + 2:close]
            name = ctx.next_id("PROCSUBST")
            literal = _pipeline_literal(inner, env, ctx, depth)
            ctx.substs[name] = {
                "inner": inner, "literal": literal,
                "decoder": _pipeline_is_decoder(inner, env, ctx, depth)}
            seg.procsubsts.append(name)
            append_text("\x01%s\x02" % name)
            i = min(close + 1, len(text))
            continue
        if ch == "$":
            value, i, split = read_dollar(i, quoted=False)
            if value is None:
                continue  # $"..." — 다음 큰따옴표 처리로
            append_text(value, split=split)
            continue
        if ch == "\\" and i + 1 < len(text):
            if text[i + 1] != "\n":
                append_text(text[i + 1])
            i += 2
            continue
        # 리다이렉션: [fd]> >> < <<< << >& <& >| <> &> &>>
        redir = None
        redir_len = 0
        if not cur_active or re.fullmatch(r"\d+", "".join(cur)):
            m = re.match(r"(\d*)(<<<|<<|>>|>&|<&|>\||<>|>|<)", text[i:])
            if m and (not cur_active or m.group(1)):
                redir = m.group(2)
                redir_len = m.end()
            elif text.startswith("&>>", i) or text.startswith("&>", i):
                redir = "&>>" if text.startswith("&>>", i) else "&>"
                redir_len = len(redir)
        if redir is not None:
            cur = []
            cur_active = False
            pending_redir = redir
            i += redir_len
            # >&2 같은 fd 복제는 대상이 숫자/-
            m = re.match(r"[0-9-]+", text[i:])
            if redir in (">&", "<&") and m:
                seg.redirs.append((redir, m.group(0)))
                pending_redir = None
                i += m.end()
            continue
        append_text(ch)
        i += 1
    flush_word()
    seg.words = words
    return seg


def _flag_letters(tokens):
    letters = set()
    for token in tokens:
        if token == "--":
            break
        if token.startswith("--"):
            name = token.split("=", 1)[0].lower()
            if name in LONG_FLAG_EQUIV:
                letters.add(LONG_FLAG_EQUIV[name])
        elif token.startswith("-") and len(token) > 1:
            # rm -R은 -r의 동의어다 (BSD/GNU 모두 재귀)
            letters.update("r" if c == "R" else c for c in token[1:])
    return letters


ASSIGN_RE = re.compile(r"^([A-Za-z_][A-Za-z0-9_]*)(\[([^\]]+)\])?(\+?=)(.*)$",
                       re.S)


def _apply_assignment(word, env):
    m = ASSIGN_RE.match(word)
    if not m:
        return False
    name, _b, index, op, value = m.groups()
    key = "%s[%s]" % (name, index) if index is not None else name
    if op == "+=":
        env[key] = env.get(key, "") + value
    else:
        env[key] = value
    return True


def _skip_flags(words, i, with_arg=(), long_with_arg=()):
    """래퍼 플래그를 건너뛴 인덱스 반환. -- 뒤는 명령이다."""
    while i < len(words):
        token = words[i]
        if token == "--":
            return i + 1
        if token.startswith("--"):
            name = token.split("=", 1)[0]
            if name in long_with_arg and "=" not in token:
                i += 2
            else:
                i += 1
            continue
        if token.startswith("-") and token != "-":
            # -u root 처럼 인자를 받는 짧은 플래그가 끝에 있으면 다음도 건너뜀
            consumed_next = False
            for flag in with_arg:
                if token == "-" + flag:
                    consumed_next = True
                elif re.match(r"^-[A-Za-z]*%s$" % flag, token):
                    consumed_next = True
            i += 2 if consumed_next else 1
            continue
        break
    return i


def _deny_hit(words):
    """명령 위치 단어들이 deny 명령과 일치하면 차단 사유."""
    if not words:
        return None
    head = os.path.basename(words[0]).lower()
    if head.endswith(".exe"):
        head = head[:-4]
    normalized = [head] + list(words[1:])
    for bad in DENY_COMMANDS:
        # 명령명 대소문자 변형(CURL, RM)은 Windows/macOS에서 실제 실행된다
        bad_tokens = bad.lower().split()
        if not bad_tokens:
            continue
        if [w.lower() for w in normalized[:len(bad_tokens)]] == bad_tokens:
            return "위험 명령 차단: " + bad + " (명령 위치에서 실행)"
        if len(bad_tokens) >= 2 and head == bad_tokens[0] \
                and all(t.startswith("-") for t in bad_tokens[1:]):
            needed = _flag_letters(bad_tokens[1:])
            if needed and needed <= _flag_letters(normalized[1:]):
                return "위험 명령 차단: " + bad + " (플래그 변형)"
    return None


def _check_substs(seg, env, ctx, depth):
    """명령/프로세스 치환 안쪽 명령을 재귀 검사한다."""
    for name in seg.substs + seg.procsubsts:
        info = ctx.substs.get(name) or {}
        inner = info.get("inner")
        if inner:
            hit = bash_blocked(inner, dict(env), ctx, depth + 1)
            if hit:
                return hit
    return None


def _segment_literal(words):
    if not words:
        return None
    head = os.path.basename(words[0]).lower()
    if head == "echo":
        return _echo_literal(words[1:])
    if head == "printf":
        return _printf_literal(words[1:])
    return None


def bash_blocked(cmd, env=None, ctx=None, depth=0):
    if depth > MAX_DEPTH:
        return "위험 명령 차단: 셸 중첩이 너무 깊습니다 (재귀 검사 한계)"
    if env is None:
        env = {}
    if ctx is None:
        ctx = _Context()
    if cmd is None:
        return None
    cmd = str(cmd)
    if len(cmd) > MAX_COMMAND_CHARS:
        return "위험 명령 차단: 명령이 너무 길어 정적 검사를 할 수 없습니다"
    cmd, bodies = _extract_heredocs(cmd, ctx)
    heredoc_by_placeholder = {b["placeholder"]: b for b in bodies}
    # 따옴표 없는 here-doc 본문의 명령 치환은 데이터로 읽혀도 실행된다.
    for body in bodies:
        if not body["quoted"]:
            for m in re.finditer(r"\$\(", body["body"]):
                close = _matching_paren(body["body"], m.start() + 1)
                hit = bash_blocked(body["body"][m.start() + 2:close],
                                   dict(env), ctx, depth + 1)
                if hit:
                    return hit
    segments = split_segments(cmd)
    prev = None  # {literal, decoder, words}
    in_case = False
    expect_pattern = False
    for index, (text, sep) in enumerate(segments):
        next_sep = segments[index + 1][1] if index + 1 < len(segments) \
            else None
        seg = tokenize(text, env, ctx, depth)
        hit = _check_substs(seg, env, ctx, depth)
        if hit:
            return hit
        words = list(seg.words)
        # 리다이렉션 대상 검사 (<<< 문자열과 fd 복제 제외)
        for op, target in seg.redirs:
            if op == "<<<":
                continue
            if op == "<<" and target in heredoc_by_placeholder:
                continue  # 본문은 명령 종류에 따라 아래에서 검사
            if target in ("-",) or re.fullmatch(r"\d+", target or ""):
                continue
            if word_path_blocked(target):
                return "보호 경로 셸 리다이렉션 차단: " + target
        if not words:
            prev = None
            continue
        # case 패턴 위치는 명령이 아니다
        if expect_pattern and next_sep == ")":
            expect_pattern = False
            prev = None
            continue
        # 키워드 제거
        while words and words[0] in KEYWORDS:
            keyword = words.pop(0)
            if keyword == "case":
                in_case = True
                expect_pattern = True
                words = []
                break
            if keyword == "esac":
                in_case = False
                expect_pattern = False
            if keyword in ("for", "select"):
                # for f in ... — 경로 언급만 검사하고 명령으로 보지 않는다
                for word in words:
                    if word_path_blocked(word):
                        return "보호 경로 셸 접근 차단: " + word
                words = []
                break
        if sep == ";;" and in_case:
            expect_pattern = True
        if not words:
            prev = None
            continue
        if words[0] == "function":
            prev = None
            continue
        if len(words) == 1 and next_sep == "(":
            prev = None  # 함수 정의 이름
            continue
        # 배열 대입 name=(a b c)
        array_match = re.match(
            r"^([A-Za-z_][A-Za-z0-9_]*)=\((.*)\)$", text.strip(), re.S)
        if array_match:
            inner = tokenize(array_match.group(2), env, ctx, depth)
            hit = _check_substs(inner, env, ctx, depth)
            if hit:
                return hit
            for pos, value in enumerate(inner.words):
                env["%s[%d]" % (array_match.group(1), pos)] = value
            if inner.words:
                env[array_match.group(1)] = inner.words[0]
            prev = None
            continue
        # 앞쪽 대입: 환경에 기록하고, 명령이 이어지면 그 환경으로 검사한다
        prefix_env = {}
        while words and ASSIGN_RE.match(words[0]):
            _apply_assignment(words[0], env)
            _apply_assignment(words[0], prefix_env)
            words = words[1:]
        if not words:
            prev = None
            continue
        hit = _analyze_command(words, seg, env, prefix_env, ctx, depth,
                               prev if sep == "|" else None,
                               heredoc_by_placeholder)
        if hit:
            return hit
        # 다음 파이프 세그먼트용 정보
        effective = _effective_words(words, env)
        literal = _segment_literal(effective)
        if literal is None and effective and os.path.basename(
                effective[0]) in ("cat", "tee"):
            for op, target in seg.redirs:
                if op == "<<" and target in heredoc_by_placeholder:
                    literal = heredoc_by_placeholder[target]["body"]
                if op == "<<<":
                    literal = target
        prev = {"literal": literal,
                "decoder": _is_decoder(effective),
                "words": effective}
    return None


def _effective_words(words, env):
    """래퍼를 벗긴 명령 단어들 (파이프 정보·리터럴 판정용 근사)."""
    words = list(words)
    while words and ASSIGN_RE.match(words[0]):
        words = words[1:]
    return words


def _analyze_command(words, seg, env, prefix_env, ctx, depth, pipe_prev,
                     heredoc_by_placeholder):
    """세그먼트 하나를 검사한다. 차단 사유 또는 None."""
    i = 0
    extra_env = dict(prefix_env)
    # 래퍼 벗기기
    while i < len(words):
        head = os.path.basename(words[i]).lower()
        if head.endswith(".exe"):
            head = head[:-4]
        rest = words[i + 1:]
        if head in ("export", "declare", "local", "readonly", "typeset"):
            for word in rest:
                if ASSIGN_RE.match(word):
                    _apply_assignment(word, env)
            return None
        if head == "read":
            names = [w for w in rest if re.fullmatch(
                r"[A-Za-z_][A-Za-z0-9_]*", w)]
            herestring = [t for op, t in seg.redirs if op == "<<<"]
            if names and herestring:
                env[names[0]] = herestring[0]
            return None
        if head in ("sudo", "doas"):
            i = _skip_flags(words, i + 1, with_arg="ughpCTtrU",
                            long_with_arg=("--user", "--group", "--host",
                                           "--prompt", "--chdir"))
            continue
        if head == "env":
            j = i + 1
            while j < len(words):
                token = words[j]
                if token == "--":
                    j += 1
                    break
                if token in ("-S", "--split-string") and j + 1 < len(words):
                    return bash_blocked(words[j + 1],
                                        {**env, **extra_env}, ctx, depth + 1)
                if token.startswith("--split-string="):
                    return bash_blocked(token.split("=", 1)[1],
                                        {**env, **extra_env}, ctx, depth + 1)
                if token in ("-u", "--unset", "-C", "--chdir"):
                    j += 2
                    continue
                if token.startswith("-"):
                    j += 1
                    continue
                if ASSIGN_RE.match(token):
                    _apply_assignment(token, extra_env)
                    j += 1
                    continue
                break
            i = j
            continue
        if head in ("command", "builtin"):
            if rest and rest[0] in ("-v", "-V"):
                return None  # 조회만 한다 (which와 같음)
            i = _skip_flags(words, i + 1)
            continue
        if head == "exec":
            j = i + 1
            while j < len(words):
                if words[j] == "-a" and j + 1 < len(words):
                    j += 2
                elif words[j].startswith("-"):
                    j += 1
                else:
                    break
            if j >= len(words):
                return None  # 리다이렉션만 바꾸는 exec
            i = j
            continue
        if head == "eval":
            if not rest:
                return None
            joined = " ".join(rest)
            for name in PLACEHOLDER_RE.findall(joined):
                info = ctx.substs.get(name) or {}
                if info.get("decoder"):
                    return ("위험 명령 차단: eval로 디코딩 결과를 "
                            "실행합니다 (인코딩 우회)")
            return bash_blocked(joined, {**env, **extra_env}, ctx, depth + 1)
        if head == "timeout":
            j = _skip_flags(words, i + 1, with_arg="ks",
                            long_with_arg=("--kill-after", "--signal"))
            if j < len(words):
                j += 1  # duration
            i = j
            continue
        if head == "nice":
            j = i + 1
            while j < len(words) and words[j].startswith("-"):
                if words[j] in ("-n", "--adjustment"):
                    j += 2
                else:
                    j += 1
            i = j
            continue
        if head in ("nohup", "setsid", "stdbuf", "ionice", "chrt",
                    "taskset", "prlimit", "unshare", "nsenter"):
            j = _skip_flags(words, i + 1, with_arg="ioe cpt".replace(" ", ""),
                            long_with_arg=("--input", "--output", "--error"))
            if head in ("chrt", "taskset") and j < len(words) \
                    and re.fullmatch(r"[0-9a-fA-Fx,.-]+", words[j]):
                j += 1  # 우선순위/마스크
            i = j
            continue
        if head == "time":
            i = _skip_flags(words, i + 1)
            continue
        if head == "xargs":
            j = i + 1
            while j < len(words):
                token = words[j]
                if token == "--":
                    j += 1
                    break
                if token in ("-a", "--arg-file", "-I", "-i", "-n", "-P",
                             "-d", "--delimiter", "-E", "-s", "-L",
                             "--max-args", "--max-procs", "--replace",
                             "--max-chars", "--max-lines"):
                    j += 2
                    continue
                if token.startswith("-"):
                    j += 1
                    continue
                break
            if j >= len(words):
                return None  # 기본 명령은 echo
            i = j
            continue
        if head in ("busybox", "toybox"):
            if not rest:
                return None
            i += 1
            continue
        if head == "flock":
            j = _skip_flags(words, i + 1, with_arg="wE",
                            long_with_arg=("--timeout", "--conflict-exit-code"))
            if j < len(words) and words[j] in ("-c", "--command") \
                    and j + 1 < len(words):
                return bash_blocked(words[j + 1], {**env, **extra_env},
                                    ctx, depth + 1)
            if j < len(words):
                j += 1  # 잠금 파일/디렉터리
            i = j
            continue
        if head == "watch":
            i = _skip_flags(words, i + 1, with_arg="n",
                            long_with_arg=("--interval",))
            continue
        if head in ("docker", "podman"):
            j = i + 1
            if j < len(words) and words[j] == "compose":
                j += 1
            if j < len(words) and words[j] in ("run", "exec", "create"):
                sub = words[j]
                j += 1
                entrypoint = None
                while j < len(words):
                    token = words[j]
                    if token == "--":
                        j += 1
                        break
                    if token.startswith("--entrypoint="):
                        entrypoint = token.split("=", 1)[1]
                        j += 1
                        continue
                    if token == "--entrypoint" and j + 1 < len(words):
                        entrypoint = words[j + 1]
                        j += 2
                        continue
                    if token in ("-e", "--env", "-v", "--volume", "-p",
                                 "--publish", "--name", "--network", "-w",
                                 "--workdir", "-u", "--user", "--platform",
                                 "--label", "-l", "--mount", "--add-host",
                                 "--dns", "--hostname", "-h", "--memory",
                                 "--cpus", "--restart", "--env-file",
                                 "--cidfile", "--log-driver", "--pull"):
                        j += 2
                        continue
                    if token.startswith("-"):
                        j += 1
                        continue
                    break
                if j < len(words):
                    j += 1  # 이미지/컨테이너/서비스 이름
                if entrypoint:
                    return _analyze_command(
                        [entrypoint] + words[j:], seg, env, extra_env,
                        ctx, depth + 1, None, heredoc_by_placeholder)
                if j < len(words):
                    return _analyze_command(
                        words[j:], seg, env, extra_env, ctx, depth + 1,
                        None, heredoc_by_placeholder)
                return None
            return None
        if head == "kubectl":
            j = i + 1
            if j < len(words) and words[j] in ("exec", "run", "debug"):
                j += 1
                while j < len(words) and words[j] != "--":
                    j += 1
                if j + 1 < len(words):
                    return _analyze_command(
                        words[j + 1:], seg, env, extra_env, ctx, depth + 1,
                        None, heredoc_by_placeholder)
                return None
            return None
        if head == "ssh":
            j = _skip_flags(words, i + 1, with_arg="bcDEeFIiJLlmOopQRSWw",
                            long_with_arg=())
            if j < len(words):
                j += 1  # 호스트
            if j < len(words):
                return bash_blocked(" ".join(words[j:]),
                                    {**env, **extra_env}, ctx, depth + 1)
            return None
        break
    if i >= len(words):
        return None
    effective = words[i:]
    head = os.path.basename(effective[0]).lower()
    if head.endswith(".exe"):
        head = head[:-4]
    # find -exec/-execdir/-ok/-okdir 안쪽 명령
    if head == "find":
        j = 1
        while j < len(effective):
            if effective[j] in ("-exec", "-execdir", "-ok", "-okdir"):
                sub = []
                j += 1
                while j < len(effective) and effective[j] not in (";", "+"):
                    sub.append(effective[j])
                    j += 1
                if sub:
                    hit = _analyze_command(sub, seg, env, extra_env, ctx,
                                           depth + 1, None,
                                           heredoc_by_placeholder)
                    if hit:
                        return hit
            j += 1
    # 셸 인터프리터
    if head in SHELLS or head in ("source", "."):
        return _analyze_shell(effective, seg, env, extra_env, ctx, depth,
                              pipe_prev, heredoc_by_placeholder)
    # 오탐 제외: echo/printf 인자, 조회 명령, git 메시지
    if head in ("echo", "printf"):
        if head == "printf" and len(effective) >= 3 \
                and effective[1] == "-v" and re.fullmatch(
                    r"[A-Za-z_][A-Za-z0-9_]*", effective[2]):
            literal = _printf_literal(effective[3:])
            if literal is not None:
                env[effective[2]] = literal
        return None
    if head in ("which", "type", "hash", "man", "info", "alias",
                "unalias", "declare", "export"):
        return None
    if head == "git" and len(effective) > 1 \
            and effective[1] in ("commit", "tag"):
        return None
    # 명령 위치 deny 검사
    hit = _deny_hit(effective)
    if hit:
        return hit
    for name in PLACEHOLDER_RE.findall(effective[0]):
        info = ctx.substs.get(name) or {}
        if info.get("decoder"):
            return ("위험 명령 차단: 디코딩 결과를 명령으로 실행합니다 "
                    "(인코딩 우회)")
    # 경로 언급 검사 (명령 이름 자체와 인자)
    for word in effective:
        blocked = word_path_blocked(word)
        if blocked:
            return "보호 경로 셸 접근 차단: " + blocked
    return None


def _analyze_shell(words, seg, env, extra_env, ctx, depth, pipe_prev,
                   heredoc_by_placeholder):
    """bash/sh/source 세그먼트 검사."""
    head = os.path.basename(words[0]).lower()
    args = words[1:]
    merged_env = {**env, **extra_env}
    # 프로세스 치환을 셸/source가 실행하는 경우
    for name in seg.procsubsts:
        info = ctx.substs.get(name) or {}
        if info.get("decoder"):
            return ("위험 명령 차단: 디코딩 결과를 셸로 실행합니다 "
                    "(인코딩 우회)")
        if info.get("literal") is not None:
            hit = bash_blocked(info["literal"], dict(merged_env), ctx,
                               depth + 1)
            if hit:
                return hit
    # here-doc 본문을 셸/source가 읽으면 명령으로 검사
    for op, target in seg.redirs:
        if op == "<<" and target in heredoc_by_placeholder:
            hit = bash_blocked(heredoc_by_placeholder[target]["body"],
                               dict(merged_env), ctx, depth + 1)
            if hit:
                return hit
        if op == "<<<":
            if PLACEHOLDER_RE.search(target):
                for name in PLACEHOLDER_RE.findall(target):
                    info = ctx.substs.get(name) or {}
                    if info.get("decoder"):
                        return ("위험 명령 차단: 디코딩 결과를 셸로 "
                                "실행합니다 (인코딩 우회)")
                continue
            hit = bash_blocked(target, dict(merged_env), ctx, depth + 1)
            if hit:
                return hit
    if head in ("source", "."):
        for word in args:
            if word.startswith("-"):
                continue
            if word in ("/dev/stdin", "/dev/fd/0", "-"):
                return _stdin_shell_hit(pipe_prev, merged_env, ctx, depth)
            blocked = word_path_blocked(word)
            if blocked:
                return "보호 경로 셸 접근 차단: " + blocked
            break
        return None
    # bash -c '...' / bash -lc '...'
    for index, token in enumerate(args):
        if token == "-c" or (token.startswith("-")
                             and not token.startswith("--")
                             and "c" in token[1:]):
            if index + 1 < len(args):
                script = args[index + 1]
                for name in PLACEHOLDER_RE.findall(script):
                    info = ctx.substs.get(name) or {}
                    if info.get("decoder"):
                        return ("위험 명령 차단: 디코딩 결과를 셸로 "
                                "실행합니다 (인코딩 우회)")
                return bash_blocked(script, dict(merged_env), ctx, depth + 1)
            return None
        if token == "--":
            args = args[index + 1:]
            break
        if not token.startswith("-"):
            break
    else:
        args = []
    # 스크립트 파일 인자: 보호 경로만 검사 (내용은 한계로 문서화)
    script_args = [a for a in args if not a.startswith("-")]
    if script_args:
        script = script_args[0]
        if script in ("/dev/stdin", "/dev/fd/0", "-"):
            return _stdin_shell_hit(pipe_prev, merged_env, ctx, depth)
        blocked = word_path_blocked(script)
        if blocked:
            return "보호 경로 셸 접근 차단: " + blocked
        return None
    # 인자 없이 stdin을 읽는 셸: 파이프 앞단 검사
    return _stdin_shell_hit(pipe_prev, merged_env, ctx, depth)


def _stdin_shell_hit(pipe_prev, env, ctx, depth):
    if not pipe_prev:
        return None
    if pipe_prev.get("decoder"):
        return ("위험 명령 차단: 디코딩 출력을 셸로 파이프합니다 "
                "(인코딩 우회)")
    literal = pipe_prev.get("literal")
    if literal is not None:
        return bash_blocked(literal, dict(env), ctx, depth + 1)
    return None


def _search_root_has_secret(root):
    """재귀 검색 루트 안에 보호 파일이 실제로 있는지 (깊이·개수 상한)."""
    count = 0
    for base, dirs, files in os.walk(root):
        dirs[:] = [d for d in dirs if d not in (".git", "node_modules")]
        depth = os.path.relpath(base, root).count(os.sep)
        if depth > 6:
            dirs[:] = []
            continue
        for name in files:
            count += 1
            if count > 20000:
                return True  # 너무 넓으면 fail-closed
            if path_blocked(os.path.join(base, name)):
                return True
    return False


def main():
    try:
        payload = json.load(sys.stdin)
        if not isinstance(payload, dict):
            raise ValueError("payload가 객체가 아님")
    except Exception:
        print("보호 훅 입력 파싱 실패 — fail-closed로 차단", file=sys.stderr)
        return 2
    tool = payload.get("tool_name", "")
    args = payload.get("tool_input", {})
    if not isinstance(tool, str) or not isinstance(args, dict):
        # 형식이 깨진 입력은 통과시키지 않는다 (fail-closed)
        print("보호 훅 입력 형식 오류 — fail-closed로 차단", file=sys.stderr)
        return 2
    if tool in ("Read", "Edit", "Write", "NotebookEdit", "MultiEdit"):
        targets = [args.get("file_path") or args.get("notebook_path") or ""]
        edits = args.get("edits")
        if isinstance(edits, list):
            targets += [e.get("file_path", "") for e in edits
                        if isinstance(e, dict)]
        for target in targets:
            if not isinstance(target, str):
                print("보호 훅 입력 형식 오류 — fail-closed로 차단",
                      file=sys.stderr)
                return 2
            hit = path_blocked(target)
            if hit:
                print("보호 경로 차단: " + str(target) + " (패턴 " + hit + ")",
                      file=sys.stderr)
                return 2
    if tool == "Grep":
        search_path = args.get("path") or "."
        if not isinstance(search_path, str):
            print("보호 훅 입력 형식 오류 — fail-closed로 차단", file=sys.stderr)
            return 2
        hit = path_blocked(search_path)
        if hit:
            print("보호 경로 차단: " + search_path + " (패턴 " + hit + ")",
                  file=sys.stderr)
            return 2
        # 경로 없는/루트 재귀 검색은 .env 내용까지 읽어 온다.
        # 검색 범위 안에 보호 파일이 실제로 있으면 차단한다.
        if os.path.isdir(search_path) and _search_root_has_secret(search_path):
            print("보호 경로 차단: 재귀 검색 범위(" + search_path
                  + ") 안에 보호 파일이 있습니다. 검색 경로를 좁히세요.",
                  file=sys.stderr)
            return 2
    if tool == "Glob":
        pattern = args.get("pattern") or ""
        if not isinstance(pattern, str):
            print("보호 훅 입력 형식 오류 — fail-closed로 차단", file=sys.stderr)
            return 2
        for segment in pattern.replace(chr(92), "/").split("/"):
            probe = segment.replace("*", "x").replace("?", "x")
            if segment and path_blocked(probe):
                print("보호 경로 차단: Glob 패턴 " + pattern, file=sys.stderr)
                return 2
            if segment.lower().startswith(".env") and \
                    segment.lower() not in ENV_EXAMPLES:
                print("보호 경로 차단: Glob 패턴 " + pattern, file=sys.stderr)
                return 2
    if tool == "apply_patch":
        patch = args.get("command", "")
        if not isinstance(patch, str):
            print("보호 훅 입력 형식 오류 — fail-closed로 차단", file=sys.stderr)
            return 2
        for match in re.finditer(
                r"^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+)$",
                patch, re.M):
            target = match.group(1).strip()
            hit = path_blocked(target)
            if hit:
                print("보호 경로 차단: " + target + " (패턴 " + hit + ")",
                      file=sys.stderr)
                return 2
    if tool == "Bash":
        command = args.get("command", "")
        if not isinstance(command, str):
            print("보호 훅 입력 형식 오류 — fail-closed로 차단", file=sys.stderr)
            return 2
        hit = bash_blocked(command)
        if hit:
            print(hit, file=sys.stderr)
            return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
