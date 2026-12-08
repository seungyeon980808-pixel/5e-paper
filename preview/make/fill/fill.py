"""처음 보는 hwpx 양식 + 「꼴」 마크다운 → 그 양식 모양 그대로 채운 hwpx.

    python3 fill.py <양식.hwpx> <내용.md> <결과.hwpx> [--report]

AI 없이 규칙만 쓴다(브라우저 Pyodide에서도 그대로 돈다: 표준 라이브러리 + 같은 폴더 py/).
1) analyze(): 양식 본문 블록(바깥 문단)마다 글자 크기·굵기·글꼴·정렬·들여쓰기·앞머리 표시(□ ㅇ ❍ - 1. 가. Ⅰ …)·표 모양을 재고,
   반복 패턴으로 「제목 / 부서 / 장 제목 / 절 제목 / 항목 / ※ / 표 / 붙임 / 표지·앞뒤 부분」 역할을 정한다.
2) plan(): 마크다운의 장·절·항목·표 수에 맞춰 역할별 틀 블록을 복제하는 뼈대를 짠다(간격 줄 박자도 양식대로).
3) 플러그인 arrange 엔진(py/blocks.py)이 뼈대대로 블록을 복제·채우고 표를 양식 표 모양으로 다시 만든다.
규칙 설명은 규칙.md.
"""
import collections
import html
import json
import os
import re
import shutil
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "py"))
sys.path.insert(0, HERE)
import paper as P  # noqa: E402
import blocks as B  # noqa: E402
import hwpx_edit as hx  # noqa: E402

S0, S1 = "\uE000", "\uE001"   # 「앞머리는 양식 것 그대로, 표시만 S0..S1 사이 것으로, 본문은 S1 뒤」 신호
DEL = "\uE0DE"                # 지울 문단 표시(채운 뒤 걷어 냄)

ROMAN = "ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ"
HANGUL = "가나다라마바사아자차카타파하"
BULLET_CH = "□■◆◇○●◎❍◦∘·•‣▪▫▶▷►➢➤✓✔◈◉▣▢▲△▸▹-–"
SPACED_BULLETS = "ㅇo"   # 글자처럼 생긴 글머리는 뒤에 빈칸이 있어야 글머리
NUMS = [   # (종류, 정규식) — 앞쪽이 위 단계
    ("roman", r"([ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ])(\.?)"),
    ("romanA", r"(I{1,3}|IV|VI{0,3}|IX|X)(\.)"),
    ("arabic.", r"(\d{1,2})(\.)(?![\d.])"),
    ("hangul.", r"([가-하])(\.)"),
    ("arabic)", r"(\d{1,2})(\))"),
    ("hangul)", r"([가-하])(\))"),
    ("(arabic)", r"\((\d{1,2})\)"),
    ("(hangul)", r"\(([가-하])\)"),
    ("circled", r"([①-⑳])"),
    ("pua", r"([\U000F0000-\U000FFFFD\uE000-\uF8FF])"),
]
NUM_CHAIN = ["roman", "arabic.", "hangul.", "arabic)", "hangul)", "(arabic)", "(hangul)", "circled"]
BUL_CHAIN = ["□", "○", "-", "·"]
DATE = re.compile(r"^\s*(\d{4}|20○○)\s*\.\s*(\d{1,2}|○{1,2})?\s*\.")
SIGN = re.compile(r"\(서명\)|\(인\)|\(직인\)|확인자|작\s*성\s*자|장\s*$|^\s*(\d{4}|20○○)\s*\.")


# ---------------------------------------------------------------- 작은 도구
DOTS = str.maketrans({c: "·" for c in "・‧∙•ㆍ･"})


def norm(s):
    return re.sub(r"\s+", "", (s or "").translate(DOTS))


def fmt_num(kind, n, sample=""):
    if kind == "roman":
        return (ROMAN[n - 1] if n <= len(ROMAN) else str(n)) + (sample[1:] if len(sample) > 1 else "")
    if kind == "romanA":
        return ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"][min(n, 10) - 1] + "."
    if kind == "arabic.":
        return f"{n}."
    if kind == "hangul.":
        return HANGUL[(n - 1) % 14] + "."
    if kind == "arabic)":
        return f"{n})"
    if kind == "hangul)":
        return HANGUL[(n - 1) % 14] + ")"
    if kind == "(arabic)":
        return f"({n})"
    if kind == "(hangul)":
        return f"({HANGUL[(n - 1) % 14]})"
    if kind == "circled":
        return chr(0x2460 + min(n, 20) - 1)
    if kind == "digit":   # 상자 칸 번호 「1」「01」
        return str(n).zfill(len(sample)) if sample[:1] == "0" else str(n)
    if kind == "hangul":
        return HANGUL[(n - 1) % 14]
    return str(n)


def split_prefix(text):
    """'  ㅇ (연수명) …' → dict(lead, marker, kind, gap, content). 표시가 없으면 marker ''."""
    m = re.match(r"^[\s\u3000]*", text)
    lead = m.group()
    rest = text[len(lead):]
    if re.match(r"^제\s*목(\s+|$)", rest) or re.match(r"^붙\s*임(\s+|$)", rest):
        mm = re.match(r"^(제\s*목|붙\s*임)([\s\u3000]*)", rest)
        return dict(lead=lead, marker=mm.group(1), kind="label:" + norm(mm.group(1)), gap=mm.group(2), content=rest[mm.end():])
    if rest[:1] in "※*":
        mm = re.match(r"^(※|\*{1,3})([\s\u3000]*)", rest)
        return dict(lead=lead, marker=mm.group(1), kind="note", gap=mm.group(2), content=rest[mm.end():])
    for kind, pat in NUMS:
        mm = re.match("^" + pat + r"([\s\u3000]+|$)", rest)
        if mm:
            ws = mm.start(mm.lastindex)
            return dict(lead=lead, marker=rest[:ws], kind=kind, gap=mm.group(mm.lastindex), content=rest[mm.end():])
    if rest[:1] and rest[0] in BULLET_CH:
        mm = re.match(r"^(%s)([\s\u3000]*)" % re.escape(rest[0]), rest)
        return dict(lead=lead, marker=rest[0], kind="b" + rest[0], gap=mm.group(2), content=rest[mm.end():])
    if rest[:1] and rest[0] in SPACED_BULLETS and re.match(r"^.[\s\u3000]+\S", rest):
        mm = re.match(r"^.([\s\u3000]+)", rest)
        return dict(lead=lead, marker=rest[0], kind="b" + rest[0], gap=mm.group(1), content=rest[mm.end():])
    return dict(lead=lead, marker="", kind="none", gap="", content=rest)


def number_kind(token):
    """상자 칸·제목 앞 번호 글자의 종류."""
    t = token.strip()
    if re.fullmatch(r"[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ]\.?", t):
        return "roman"
    if re.fullmatch(r"\d{1,2}\.?", t):
        return "digit" if not t.endswith(".") else "arabic."
    if re.fullmatch(r"[가-하]\.?", t):
        return "hangul" if not t.endswith(".") else "hangul."
    if re.fullmatch(r"[①-⑳]", t):
        return "circled"
    if re.fullmatch(r"[\U000F0000-\U000FFFFD\uE000-\uF8FF]", t):
        return "pua"
    return None


# ---------------------------------------------------------------- 문단 글 바꾸기(앞머리 모양 보존)
ATOM = re.compile(r"<[^>]+>|&[#\w]+;|[^<&]", re.S)
TAG_CH = {"tab": "\t", "fwSpace": "\u3000", "nbSpace": " ", "hyphen": "-"}


def _atoms(raw):
    out = []
    for m in ATOM.finditer(raw):
        g = m.group()
        if g.startswith("<"):
            tm = re.match(r"<hp:(\w+)", g)
            out.append((TAG_CH.get(tm.group(1), "") if tm else "", g))
        elif g.startswith("&"):
            out.append((html.unescape(g), g))
        else:
            out.append((g, g))
    return out


_orig_set = P._set_in_section


def smart_set(t, p, new):
    """paper._set_in_section 대신. new가 S0표시S1본문 꼴이면 양식 문단의 앞머리(들여쓰기·표시·띄움)를 원래 글자 모양 그대로 두고
    표시만 바꾼 뒤 본문을 「본문 조각」(옛 글의 마지막 글자가 있던 글자 모양)에 넣는다. 아니면 글 전체를 본문 조각에."""
    if not p["t"]:
        return _orig_set(t, p, new.replace(S0, "").replace(S1, ""))
    spans = p["t"]
    atoms = []   # (조각 번호, 글자, XML)
    for k, (a, b) in enumerate(spans):
        for ch, x in _atoms(t[a:b]):
            atoms.append((k, ch, x))
    vis = "".join(ch for _, ch, _ in atoms)
    if S0 in new:
        mk, content = new[new.index(S0) + 1:].split(S1, 1)
        sp = split_prefix(vis)
        lead_n = len(sp["lead"])
        mk_end = lead_n + len(sp["marker"])
        pre_end = mk_end + len(sp["gap"])
        if not sp["marker"]:       # 양식 문단에 표시가 없으면: 들여쓰기 + 새 표시 + 빈칸
            pre_end = mk_end = lead_n
            if mk:
                mk = mk + " "
    else:
        mk, content, lead_n, mk_end, pre_end = "", new, 0, 0, 0
    # 글자 순번 → atom 순번
    char_atoms = [i for i, (_, ch, _) in enumerate(atoms) if ch]
    def atom_at(ci):
        return char_atoms[ci] if ci < len(char_atoms) else len(atoms)
    old_body = vis[pre_end:]
    last_ns = max((pre_end + i for i, ch in enumerate(old_body) if not ch.isspace()), default=None)
    if last_ns is not None:   # 본문 조각 = 본문 글자가 가장 많은 조각
        w = collections.Counter(atoms[atom_at(pre_end + i)][0] for i, ch in enumerate(old_body) if not ch.isspace())
        body_k = w.most_common(1)[0][0]
    elif char_atoms:
        body_k = atoms[char_atoms[min(len(char_atoms), max(pre_end, 1)) - 1]][0]
    else:
        body_k = len(spans) - 1
    mk_k = atoms[atom_at(lead_n)][0] if lead_n < len(char_atoms) else body_k
    out = [[] for _ in spans]
    a_lead, a_mk, a_pre = atom_at(lead_n), atom_at(mk_end), atom_at(pre_end)
    for i, (k, ch, x) in enumerate(atoms):
        if i < a_lead or (a_mk <= i < a_pre):
            out[k].append(x)
        elif a_lead <= i < a_mk:
            continue
        elif not ch and i < a_pre:
            out[k].append(x)
    # 새 표시
    if mk:
        ins_k = mk_k
        pos = sum(1 for i, (k, ch, x) in enumerate(atoms) if k == ins_k and i < a_lead)
        out[ins_k].insert(pos, P._esc(mk))
    out[body_k].append(P._esc(content))
    pieces, last = [], p["start"]
    for (a, b), part in zip(spans, out):
        pieces.append(t[last:a])
        pieces.append("".join(part))
        last = b
    seg = "".join(pieces) + t[last:p["end"]]
    seg = re.sub(r'<hp:run charPrIDRef="\d+"><hp:t></hp:t></hp:run>', "", seg)   # 비운 조각 run은 걷는다(굵게 등이 본문 run에 걸리게)
    return t[:p["start"]] + seg + t[p["end"]:]


P._set_in_section = smart_set


# ---------------------------------------------------------------- 마크다운(꼴) 읽기
def cells(line):
    return [c.strip() for c in line.strip().strip("|").split("|")]


def parse_md(md):
    meta, body = {}, []
    lines = md.replace("\r\n", "\n").split("\n")
    i = 0
    while i < len(lines):
        raw = lines[i]
        s = raw.strip()
        i += 1
        if not s or s in ("---", "```", "```text", "```markdown", "```md"):
            continue
        s = re.sub(r"\*\*(.+?)\*\*", r"\1", s)
        m = re.match(r"^(제목|부서|소속|부제|기관|날짜|표지슬로건)\s*[:：]\s*(.+)$", s)
        if m:
            k = {"제목": "title", "부서": "org", "소속": "org", "부제": "sub", "기관": "agency", "날짜": "date",
                 "표지슬로건": "slogan"}[m.group(1)]
            meta[k] = m.group(2).strip()
            continue
        m = re.match(r"^붙임\s*[:：]?\s*(.+)$", s)
        if m:
            for x in re.split(r"<br\s*/?>", m.group(1)):
                x = re.sub(r"^\d+\.\s*", "", re.sub(r"\s*끝\.?$", "", x)).strip()
                if x:
                    meta.setdefault("attach", []).append(x)
            continue
        if s.startswith("|"):
            rows = [cells(s)]
            while i < len(lines) and lines[i].strip().startswith("|"):
                r = lines[i].strip()
                i += 1
                if re.fullmatch(r"\|?[\s:\-|]+\|?", r):
                    continue
                rows.append(cells(r))
            body.append(("table", rows))
            continue
        m = re.match(r"^(#{1,6})\s*(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]+\.?|[IVX]+\.|\d+\.?)?\s*(.+)$", s)
        if m:
            body.append(("chap" if len(m.group(1)) == 1 else "sec", m.group(2).strip()))
            continue
        if s.startswith("※") or s.startswith("*"):
            body.append(("note", s.lstrip("※*").strip()))
            continue
        m = re.match(r"^(?:[-*•◦❍○□ㅇ]|\d+[.)])\s*(.+)$", s)
        indent = len(raw) - len(raw.lstrip(" \t"))
        if m:
            body.append(("sub" if indent >= 2 else "item", m.group(1).strip()))
            continue
        body.append(("item", s))
    return meta, body


# ---------------------------------------------------------------- 양식 읽기
def _header_info(hdr):
    faces = {}
    m = re.search(r'<hh:fontface lang="HANGUL".*?</hh:fontface>', hdr, re.S)
    if m:
        faces = dict(re.findall(r'<hh:font id="(\d+)" face="([^"]+)"', m.group()))
    chars = {}
    for m in re.finditer(r'<hh:charPr id="(\d+)" height="(\d+)"[^>]*?(?:/>|>(.*?)</hh:charPr>)', hdr, re.S):
        body = m.group(3) or ""
        f = re.search(r'<hh:fontRef hangul="(\d+)"', body)
        chars[m.group(1)] = {"pt": int(m.group(2)) / 100, "bold": "<hh:bold" in body, "face": faces.get(f.group(1), "") if f else ""}
    paras = {}
    for m in re.finditer(r'<hh:paraPr id="(\d+)"[^>]*>(.*?)</hh:paraPr>', hdr, re.S):
        b = m.group(2)
        a = re.search(r'<hh:align horizontal="(\w+)"', b)
        lf = re.search(r'<hc:left value="(-?\d+)"', b)
        it = re.search(r'<hc:intent value="(-?\d+)"', b)
        hd = re.search(r'<hh:heading type="(\w+)"', b)
        paras[m.group(1)] = {"align": a.group(1) if a else "JUSTIFY", "left": int(lf.group(1)) if lf else 0,
                             "indent": int(it.group(1)) if it else 0, "head": hd.group(1) if hd else "NONE"}
    return chars, paras


AUTO = "b\u00b6"      # 문단 모양이 다는 글머리·번호(글머리표·문단 번호·개요 번호) — 글자가 아니라 모양이 붙임
PICB = "b\U0001F5BC"  # 줄 맨 앞 작은 그림 글머리
SMALL_PIC = 3000      # 이보다 작은(약 1cm) 그림은 글머리·장식으로 보고 지우지 않음


def _pic_size(pic):
    """그림 크기(curSz가 0이면 sz — 한글이 curSz를 0으로 두는 그림이 있음)."""
    for tag in ("curSz", "sz"):
        m = re.search(r'<hp:%s width="(\d+)"[^>]*?height="(\d+)"' % tag, pic)
        if m and int(m.group(1)) > 0:
            return int(m.group(1)), int(m.group(2))
    return None


def _lead_pic(seg):
    """문단이 작은 그림으로 시작하나(그림 글머리)."""
    m = re.search(r"<hp:pic\b.*?</hp:pic>", seg, re.S)
    if not m:
        return False
    before = "".join(_ttext(x) for x in HT.findall(seg[:m.start()]))
    sz = _pic_size(m.group())
    return not before.strip() and bool(sz) and sz[0] <= SMALL_PIC and sz[1] <= SMALL_PIC


def _run_char(t, pos):
    """pos(글 조각 시작)를 감싼 run의 글자 모양 id."""
    i = t.rfind("<hp:run ", 0, pos)
    m = re.match(r'<hp:run charPrIDRef="(\d+)"', t[i:i + 40]) if i >= 0 else None
    return m.group(1) if m else None


SHAPE_RE = re.compile(r"<hp:(rect|ellipse|arc|polygon|curve|connectLine|pic|ole|container|textart|equation|line)[ >]")


def _para_look(t, p, chars, paras):
    """문단 하나의 글 모양: 본문 조각(마지막 글자) 기준 pt·굵게·글꼴, 정렬·왼쪽 여백."""
    vis_parts = [(a, P._unesc(re.sub(r"<[^>]+>", "", t[a:b]))) for a, b in p["t"]]
    cp = None
    weight = collections.Counter()
    for a, x in vis_parts:   # 바탕 글자 모양 = 글자가 가장 많은 모양(꼬리 ※ 작은 글·굵은 꼬리표 말고)
        if x.strip():
            weight[_run_char(t, a)] += len(x.strip())
    if weight:
        cp = weight.most_common(1)[0][0]
    if cp is None:
        m = re.search(r'charPrIDRef="(\d+)"', t[p["start"]:p["end"]])
        cp = m.group(1) if m else "0"
    c = chars.get(cp, {"pt": 10, "bold": False, "face": ""})
    pa = paras.get(p.get("pp") or "", {"align": "JUSTIFY", "left": 0, "indent": 0})
    return {"cp": cp, "pt": c["pt"], "bold": c["bold"], "face": c["face"], "align": pa["align"], "left": pa["left"],
            "indent": pa["indent"]}


def _top_table(seg):
    i = seg.find("<hp:tbl")
    if i < 0:
        return None
    sp = hx.element_span(seg, i + 9, "tbl")
    return seg[sp[0]:sp[1]] if sp else None


def analyze(path):
    infos, data, paras = P.model(path)
    hdr = data["Contents/header.xml"].decode("utf-8")
    chars, pps = _header_info(hdr)
    sec0 = hx.sections(data)[0]
    t = data[sec0].decode("utf-8")
    members = collections.defaultdict(list)
    for p in paras:
        if p["sec"] == sec0:
            members[p["outer"]].append(p)
    blocks = []
    for p in paras:
        if p["sec"] != sec0 or p["outer"] != p["pid"]:
            continue
        seg = t[p["start"]:p["end"]]
        b = {"pid": p["pid"], "i": len(blocks), "pb": bool(p.get("pb")), "text": p["text"], "pp": p.get("pp")}
        la = seg.rfind("<hp:linesegarray>")
        vm = re.search(r'vertpos="(-?\d+)"', seg[la:la + 300]) if la >= 0 else None
        b["vpos"] = int(vm.group(1)) if vm else None
        b.update(_para_look(t, p, chars, pps))
        inner = []
        # 머리말·꼬리말·바탕쪽 조판 부호 속 문단은 이 블록의 칸이 아니다(채우기 엔진도 빼고 센다)
        ctl = [(m.start() + p["start"], m.end() + p["start"])
               for m in re.finditer(r"<hp:(header|footer|masterPage)\b.*?</hp:\1>", seg, re.S)]
        for q in members[p["pid"]]:
            if q["pid"] == p["pid"] or any(a <= q["start"] < b for a, b in ctl):
                continue
            lk = _para_look(t, q, chars, pps)
            inner.append(dict(pid=q["pid"], text=q["text"], table=q["table"], **lk))
        b["inner"] = inner
        tb = _top_table(seg)
        b["grid"] = _grid(tb, inner) if tb is not None else None
        own = p["text"].strip()
        if tb is not None and not own:
            rc = int((re.search(r'rowCnt="(\d+)"', tb) or [0, 0])[1])
            cc = int((re.search(r'colCnt="(\d+)"', tb) or [0, 0])[1])
            merged = bool(re.search(r'(colSpan|rowSpan)="([2-9]|\d{2,})"', tb))
            filled = [x for x in inner if x["text"].strip()]
            tot = sum(len(norm(x["text"])) for x in filled)
            numcell = [x for x in filled if number_kind(x["text"]) and len(filled) >= 2]
            twm = re.search(r'<hp:sz width="(\d+)"', tb)
            b.update(rows=rc, cols=cc, merged=merged, tw=int(twm.group(1)) if twm else None)
            if rc <= 2 and cc <= 4 and filled and tot <= 40 and (numcell or len(filled) <= 2):
                b["kind"] = "box"
            elif len(filled) <= 3:
                b["kind"] = "frame"
            else:
                b["kind"] = "table"
        elif own:
            b["kind"] = "text"
            sp = split_prefix(p["text"])
            b.update(lead=sp["lead"], marker=sp["marker"], gap=sp["gap"], content=sp["content"], mkind=sp["kind"])
            if sp["kind"] == "none":   # 글자 표시가 없어도 문단 모양 글머리·그림 글머리면 글머리 줄
                if pps.get(p.get("pp") or "", {}).get("head") in ("BULLET", "NUMBER", "OUTLINE"):
                    b["pkind"] = AUTO + (p.get("pp") or "")
                elif _lead_pic(seg):
                    b["pkind"] = PICB
            b["shape"] = bool(SHAPE_RE.search(seg)) or tb is not None
        elif SHAPE_RE.search(seg) or tb is not None:
            b["kind"] = "shape"
            filled = [x for x in inner if x["text"].strip()]
            tot = sum(len(norm(x["text"])) for x in filled)
            if filled and len(filled) <= 3 and tot <= 40 and any(number_kind(x["text"]) for x in filled):
                b.update(kind="box", rows=0, cols=0, merged=False, drawn=True)   # 글상자로 그린 제목 상자
        else:
            b["kind"] = "empty"
        blocks.append(b)
    cut, seen = len(blocks), 0
    for b in blocks:
        if b["i"] > 0 and _attach_page(b, seen):
            cut = b["i"]
            break
        if b["kind"] == "text" and b.get("marker"):
            seen += 1
    prof = {"blocks": blocks[:cut], "notes": []}
    if cut < len(blocks):
        prof["notes"].append(f"양식 뒤쪽 붙임 서식 쪽({blocks[cut]['pid']}부터 {len(blocks) - cut}블록)은 뺌")
    _classify(prof)
    return prof


def _grid(tb, inner):
    """표 칸 목록(행·열·칸 안 문단 pid·글, 칸 안 표의 문단도 그 칸 것으로). 문단 수가 안 맞으면 None."""
    cells = []
    for r0, r1 in B._top_children(tb, "tr"):
        for c in B._cells(tb[r0:r1]):
            cells.append((c["row"], c["col"], len(re.findall(r"<hp:p[\s>]", c["xml"]))))
    if not cells or sum(c[2] for c in cells) != len(inner):
        return None
    out, k = [], 0
    for r, c, n in cells:
        ps = inner[k:k + n]
        k += n
        out.append({"row": r, "col": c, "pids": [q["pid"] for q in ps], "text": "".join(q["text"] for q in ps)})
    return out


# 머리 표(회의록·연수 계획 등)의 꼬리표 칸: 글자 사이 빈칸·끝 쌍점은 무시하고 본다
TITLE_LABELS = ["회의명", "제목", "건명", "과정명", "연수명", "행사명", "사업명", "주제", "안건"]
DATE_LABELS = ["일시", "일자", "날짜", "기간", "회의일시", "연수기간", "시간"]
OTHER_LABELS = ["장소", "회의장소", "참석자", "참석", "참석인원", "대상", "연수대상", "작성자", "부서", "담당", "담당자",
                "기록자", "사회자", "사회", "연락처", "주관", "주최", "강사", "인원", "결재", "불참자", "담당부서", "발행일", "발행처"]
ALL_LABELS = set(TITLE_LABELS + DATE_LABELS + OTHER_LABELS)


def _label(tx):
    n = norm(tx).rstrip(":：")
    n = re.sub(r"^[□■○●◎❍◦·\-]+", "", n)
    return n if n in ALL_LABELS else None


def _is_label(tx):
    return _label(tx) or (re.fullmatch(r"[가-힣]{2,6}", norm(tx).rstrip(":：")) and norm(tx).rstrip(":："))


def _head_pairs(b):
    """머리 표: 꼬리표 칸 → 바로 오른쪽(없으면 바로 아래) 값 칸. 알려진 꼬리표(일시·장소…)가 2개 이상인 표만.
    알려진 꼬리표를 먼저 짝짓고(그 값 칸은 꼬리표로 보지 않음 — 「학생회실」 같은 짧은 값), 그다음 「결정 사항」처럼
    목록에 없는 짧은 꼬리표 칸을 알려진 꼬리표와 같은 열에서만 짝 짓는다."""
    g = b.get("grid")
    if not g or sum(1 for c in g if _label(c["text"])) < 2:
        return None
    at = {(c["row"], c["col"]): c for c in g}
    pairs, used = [], set()

    def nb(c):
        right = sorted((x for x in g if x["row"] == c["row"] and x["col"] > c["col"]), key=lambda x: x["col"])
        return right[0] if right else at.get((c["row"] + 1, c["col"]))
    for c in g:
        lb = _label(c["text"])
        v = nb(c) if lb else None
        if v is not None and not _label(v["text"]):
            pairs.append((lb, c, v))
            used.update((id(c), id(v)))
    cols = {c["col"] for _, c, _ in pairs}
    for c in g:
        if id(c) in used or c["col"] not in cols or _label(c["text"]):
            continue
        lb = _is_label(c["text"])
        v = nb(c) if lb else None
        if v is not None and id(v) not in used and not _is_label(v["text"]):
            pairs.append((lb, c, v))
            used.update((id(c), id(v)))
    pairs.sort(key=lambda p: (p[1]["row"], p[1]["col"]))
    return pairs if len(pairs) >= 2 else None


def _md_value(md, label):
    """마크다운에서 「일시: …」「- 장 소: …」 꼴 줄의 값."""
    names = [label] + ({"일시": ["일자", "날짜", "기간"], "일자": ["일시", "날짜"], "날짜": ["일시", "일자"],
                        "장소": ["회의장소"], "회의장소": ["장소"], "참석자": ["참석", "대상", "참석인원"],
                        "참석": ["참석자"], "대상": ["참석자", "연수대상"]}.get(label, []))
    for nm in names:
        rx = r"^\s*(?:[-*•◦❍○□ㅇ]\s*)?" + r"[\s\u3000]*".join(map(re.escape, nm)) + r"[\s\u3000]*[:：]\s*(.+?)\s*$"
        m = re.search(rx, md, re.M)
        if m:
            return re.sub(r"\*\*", "", m.group(1))
    return None


def _head_values(b, meta, md, title):
    """머리 표 칸에 넣을 값 {pid: 값(DEL=걷어 냄)}와 제목을 표에 넣었는지.
    제목 꼬리표(회의명·제목·건명… 없으면 안건) 옆 칸 = 우리 제목, 일시·장소·참석자 등 = 마크다운 값(없으면 ○○),
    꼬리표 칸·짧은 꼬리표는 그대로, 짝 없는 칸의 원본 글은 걷어 냄."""
    pairs = _head_pairs(b) or []
    labels = [lb for lb, _, _ in pairs]
    tl = next((x for x in TITLE_LABELS[:-2] if x in labels), None)   # 회의명·제목·건명…
    vals, used = {}, set()
    ptof = {x["pid"]: x["pt"] for x in b.get("inner", [])}
    tcell = None
    if tl is None:   # 꼬리표 없는 큰 글 칸(표 맨 위 제목 줄) = 제목 칸
        inpair = {id(c) for p in pairs for c in p[1:]}
        vpt = max([ptof.get(q, 0) for p in pairs for q in p[2]["pids"]] + [0])
        big = [c for c in (b.get("grid") or []) if id(c) not in inpair and c["text"].strip()
               and max(ptof.get(q, 0) for q in c["pids"]) >= vpt + 2]
        if big:
            tcell = max(big, key=lambda c: max(ptof.get(q, 0) for q in c["pids"]))
            vals[tcell["pids"][0]] = title
            for q in tcell["pids"][1:]:
                vals[q] = DEL
            used.add(id(tcell))
        else:
            tl = next((x for x in TITLE_LABELS[-2:] if x in labels), None)   # 그래도 없으면 안건·주제 칸
    for lb, lc, vc in pairs:
        if lb == tl:
            v = title
        elif lb in DATE_LABELS:
            v = _md_value(md, lb) or meta.get("date") or "○○"
        elif lb in ("부서", "담당", "주관", "담당부서"):
            v = meta.get("org") or _md_value(md, lb) or "○○"
        else:
            v = _md_value(md, lb) or "○○"
        if vc["pids"]:
            vals[vc["pids"][0]] = v
            for q in vc["pids"][1:]:
                vals[q] = DEL
        used.update((id(lc), id(vc)))
    for c in b.get("grid") or []:
        if id(c) in used or not c["text"].strip():
            continue
        if _is_label(c["text"]) or (len(norm(c["text"])) <= 6 and not re.search(r"\d", c["text"])):
            continue
        for q in c["pids"]:
            vals[q] = DEL
    return vals, tl is not None or tcell is not None


def _put_text(seg, v):
    """잎 문단 XML의 글을 v로(첫 글 조각에 넣고 나머지는 비움, 글 조각이 없으면 첫 조각에 만듦)."""
    ve = v if v == DEL else html.escape(v, quote=False)
    ts = list(re.finditer(r"<hp:t>.*?</hp:t>|<hp:t/>", seg, re.S))
    if ts:
        out, last = seg[:ts[0].start()] + f"<hp:t>{ve}</hp:t>", ts[0].end()
        for m in ts[1:]:
            out += seg[last:m.start()] + "<hp:t></hp:t>"
            last = m.end()
        return out + seg[last:]
    m = re.search(r'<hp:run charPrIDRef="(\d+)"\s*/>', seg)
    if m:
        return seg[:m.start()] + f'<hp:run charPrIDRef="{m.group(1)}"><hp:t>{ve}</hp:t></hp:run>' + seg[m.end():]
    m = re.search(r'<hp:run charPrIDRef="\d+">', seg)
    if m:
        return seg[:m.end()] + f"<hp:t>{ve}</hp:t>" + seg[m.end():]
    return seg


ATT_HEAD = re.compile(r"^\s*[\[<(【〔]?\s*(붙\s*임|별\s*첨|별\s*지|서\s*식|참\s*고(\s*자\s*료)?|부\s*록)\s*\d")
PAGE_LABEL = re.compile(r"^\s*[\[【〔<]\s*[^\]】〕>]{1,16}[\]】〕>]")


def _attach_page(b, seen=99):
    """붙임 서식 쪽의 머리(「붙임1」 상자, 「[붙임 1] …」 줄, 「[참고자료 2] …」).
    본문이 어느 정도 나온 뒤(seen: 앞서 나온 글머리 줄 수 5 이상) 쪽 첫머리의 [ … ] 꼬리표도 붙임 쪽으로 본다."""
    first = b["text"] if b["kind"] == "text" else next((x["text"] for x in b["inner"] if x["text"].strip()), "")
    if ATT_HEAD.match(first or ""):
        return True
    return bool(b.get("pb") and seen >= 5 and PAGE_LABEL.match(first or ""))


# ---------------------------------------------------------------- 역할 정하기
def _style_key(b):
    return (b["kind"] if b["kind"] in ("note",) else b.get("kind_m") or b.get("kind"), round(b["pt"] * 2) / 2, b["bold"], b["face"])


def _box_info(b):
    filled = [x for x in b["inner"] if x["text"].strip()]
    num = next((x for x in filled if number_kind(x["text"])), None)
    names = [x for x in filled if x is not num]
    name = max(names, key=lambda x: len(x["text"].strip()), default=None)
    return num, name


def _indent(b):
    return b["left"] + max(b["indent"], 0) + len(b.get("lead", "").replace("\u3000", "  ").replace("\t", "    ")) * b["pt"] * 50


def _classify(prof):
    bl = prof["blocks"]
    texts = [b for b in bl if b["kind"] == "text"]
    # 본문 모양 = 글자 수가 가장 많은 (pt, 글꼴, 굵게)
    cnt = collections.Counter()
    for b in texts:
        cnt[(b["pt"], b["face"], b["bold"])] += len(norm(b["text"]))
    body = cnt.most_common(1)[0][0] if cnt else (12, "", False)
    prof["body"] = {"pt": body[0], "face": body[1], "bold": body[2]}
    for b in texts:
        k = b["kind_m"] = b.get("kind_m") or None
        sp = split_prefix(b["text"])
        b["mkind"] = sp["kind"] if sp["kind"] != "none" or not b.get("pkind") else b["pkind"]
    # 붙임 줄
    att = [b for b in texts if b["mkind"] == "label:붙임"]
    prof["attach"] = att[-1]["pid"] if att else None
    # 제목 꼬리표 줄(공문 「제목  …」)
    # --- 글 묶음
    groups = collections.OrderedDict()
    for b in texts:
        if b["mkind"].startswith("label:"):
            continue
        key = (b["mkind"], round(b["pt"] * 2) / 2, b["bold"], b["face"])
        groups.setdefault(key, []).append(b)
    gl = []
    for key, mem in groups.items():
        mk = key[0]
        conts = sorted(len(norm(m["content"])) for m in mem)
        med = conts[len(conts) // 2]
        aligns = collections.Counter(m["align"] for m in mem).most_common(1)[0][0]
        sentence = sum(1 for m in mem if re.search(r"(다|요|음|함|임|됨|함\.|다\.)\s*\.?\s*$", m["content"].strip())) / len(mem)
        distinct = (key[2] and not body[2]) or (key[3] and key[3] != body[1]) or key[1] >= body[0] + 1.5
        g = {"key": key, "kind": mk, "members": [m["pid"] for m in mem], "pt": key[1], "bold": key[2], "face": key[3],
             "first": mem[0]["i"], "n": len(mem), "align": aligns,
             "indent": sorted(_indent(m) for m in mem)[len(mem) // 2],
             "lead": collections.Counter(m["lead"] for m in mem).most_common(1)[0][0],
             "gap": collections.Counter(m["gap"] for m in mem).most_common(1)[0][0]}
        if mk == "note":
            g["role"] = "note"
        elif aligns in ("CENTER", "RIGHT") or (mk == "none" and med > 0 and aligns == "CENTER"):
            g["role"] = "other"
        elif distinct and med <= 24 and sentence < 0.5 and (mk != "none" or key[2]):
            g["role"] = "head"
        elif med <= 2 and mk == "none":
            g["role"] = "other"
        else:
            g["role"] = "bullet"
        gl.append(g)
    # 상자 제목 묶음(같은 칸 구조 반복)
    boxg = collections.OrderedDict()
    for b in bl:
        if b["kind"] != "box":
            continue
        num, name = _box_info(b)
        if not name:
            continue
        # 칸 구조·번호 칸 모양으로 묶는다(이름 칸 글자 모양은 양식마다 조금씩 어긋나 있어 묶는 열쇠로 안 씀)
        key = ("box", b.get("rows"), b.get("cols"), bool(num), number_kind(num["text"]) if num else None,
               round(num["pt"]) if num else round(name["pt"]), bool(b.get("drawn")))
        boxg.setdefault(key, []).append((b, num, name))
    for key, mem in boxg.items():
        if len(mem) < 2 and not mem[0][1]:
            continue
        b0, num0, name0 = mem[0]
        names = [nm["text"].strip() for _, _, nm in mem]
        top_pt = collections.Counter(nm["pt"] for _, _, nm in mem).most_common(1)[0][0]
        name0 = next(nm for _, _, nm in mem if nm["pt"] == top_pt)
        gl.append({"key": key, "kind": "box", "role": "head", "members": [m[0]["pid"] for m in mem], "pt": name0["pt"],
                   "bold": name0["bold"], "face": name0["face"], "first": b0["i"], "n": len(mem), "box": True,
                   "num_pid": num0["pid"] if num0 else None, "name_pid": name0["pid"],
                   "num_kind": number_kind(num0["text"]) if num0 else None,
                   "num_sample": num0["text"].strip() if num0 else "",
                   "spaced": any(re.fullmatch(r"[가-힣]( [가-힣]){1,2}", x) for x in names),
                   "indent": 0, "lead": "", "gap": ""})
    for g in gl:
        g["id"] = "g%d" % gl.index(g)
    prof["groups"] = gl
    by_pid = {b["pid"]: b for b in bl}
    gid_of = {}
    for g in gl:
        for pid in g["members"]:
            gid_of[pid] = g["id"]
    for b in bl:
        b["g"] = gid_of.get(b["pid"])
    G = {g["id"]: g for g in gl}
    # --- 제목 단계 순서: 상자 > 글자 크기 > 굵게 > 먼저 나옴
    heads = [g for g in gl if g["role"] == "head" and (g["n"] >= 2 or g.get("box"))]
    heads.sort(key=lambda g: (-(g["pt"] + (4 if g.get("box") else 0) + (1 if g["bold"] else 0)), g["first"]))
    prof["H"] = [g["id"] for g in heads]
    bullets = [g for g in gl if g["role"] == "bullet"]
    bullets.sort(key=lambda g: (g["indent"], g["kind"] == "none", -g["n"]))
    prof["Bul"] = [g["id"] for g in bullets]
    # --- 앞뒤 경계
    body_ids = set(prof["H"]) | set(prof["Bul"]) | {g["id"] for g in gl if g["role"] == "note"}
    body_idx = [b["i"] for b in bl if b["g"] in body_ids or (b["kind"] == "table" and b.get("rows", 0) >= 2)]
    first_head = next((b["i"] for b in bl if prof["H"] and b["g"] == prof["H"][0]), None)
    # 장 제목 모양이 없으면 가장 바깥 번호 줄 묶음을 장 제목으로 올린다
    prof["chap_num"] = None
    if not prof["H"]:
        prof["chap_num"] = next((g for g in prof["Bul"] if G[g]["kind"] in NUM_CHAIN and G[g]["n"] >= 2), None)
    marked = [g for g in prof["Bul"] if G[g]["kind"] != "none"]
    lead_g = prof["chap_num"] or (marked[0] if marked else None)
    first_bul = next((b["i"] for b in bl if b["g"] == lead_g), None) if lead_g else \
        next((b["i"] for b in bl if b["g"] in prof["Bul"]), None)
    start = first_head if first_head is not None else first_bul
    prof["front_end"] = start if start is not None else _title_end(prof)
    last = max([i for i in body_idx if i >= prof["front_end"]] + [prof["front_end"] - 1])
    prof["back_start"] = last + 1
    # --- 아이 관계(무엇 밑에 무엇이 오나)
    order = {gid: k for k, gid in enumerate(prof["H"])}
    child = collections.defaultdict(collections.Counter)
    seq = [b for b in bl[prof["front_end"]:prof["back_start"]] if b["kind"] != "empty"]
    for k, b in enumerate(seq):
        g = b["g"]
        if g is None or G[g]["role"] == "note":
            continue
        for c in seq[k + 1:]:
            cg = c["g"]
            if cg is None or G[cg]["role"] == "note":
                if c["kind"] in ("table", "frame"):
                    continue
                break
            if g in order:   # 제목 밑: 더 낮은 제목은 건너뛰고 첫 글머리
                if cg in order:
                    if order[cg] <= order[g]:
                        break
                    continue
                child[g][cg] += 1
                break
            # 글머리 밑
            if cg in order or cg == g:
                break
            if G[cg]["indent"] > G[g]["indent"] or (G[cg]["indent"] == G[g]["indent"] and _deeper(G[cg]["kind"], G[g]["kind"])):
                child[g][cg] += 1
            break
    prof["child"] = {g: c.most_common(1)[0][0] for g, c in child.items()}
    # --- 간격 줄 박자
    after, before = collections.defaultdict(list), collections.defaultdict(list)
    tot = collections.Counter()
    for k, b in enumerate(bl[prof["front_end"]:prof["back_start"]], prof["front_end"]):
        role = b["g"] or ("table" if b["kind"] == "table" else None)
        if not role:
            continue
        tot[role] += 1
        if k + 1 < len(bl) and bl[k + 1]["kind"] == "empty":
            after[role].append(bl[k + 1]["pid"])
        if k > 0 and bl[k - 1]["kind"] == "empty":
            before[role].append(bl[k - 1]["pid"])
    def steady(v, r):   # 절반 넘게(한 번뿐이면 안 침) 빈 줄이 붙는 역할만 박자로 본다
        return tot[r] and (len(v) * 2 > tot[r] or (len(v) >= 2 and len(v) * 2 >= tot[r]))
    prof["after"] = {r: collections.Counter(v).most_common(1)[0][0] for r, v in after.items() if steady(v, r)}
    prof["before"] = {r: collections.Counter(v).most_common(1)[0][0] for r, v in before.items() if steady(v, r)}
    # --- 표
    tables = [b for b in bl if b["kind"] == "table" and b.get("rows", 0) >= 2 and b.get("cols", 0) >= 2]
    tables.sort(key=lambda b: (b["merged"], b["i"] < prof["front_end"], abs(b.get("cols", 3) - 4)))
    prof["table"] = tables[0]["pid"] if tables else None
    money = [b for b in tables if not b["merged"] and any(re.search(r"금액|단가|예산|수량", x["text"]) for x in b["inner"][:12])]
    prof["money_table"] = money[0]["pid"] if money else None
    _front_roles(prof)


def _deeper(a, b):
    """표시 a가 b보다 아래 단계인가(같은 들여쓰기일 때)."""
    def rank(k):
        k2 = k[1:] if k.startswith("b") else k
        if k in NUM_CHAIN:
            return NUM_CHAIN.index(k)
        if k2 in BUL_CHAIN:
            return BUL_CHAIN.index(k2) + 1
        return 5
    return rank(a) > rank(b)


def _title_end(prof):
    """본문 역할을 하나도 못 찾은 양식: 제목(가장 큰 글)과 그 뒤 부서 줄까지를 앞부분으로."""
    bl = prof["blocks"]
    best, bi = 0, 0
    for b in bl[:12]:
        pts = [b["pt"]] if b["kind"] == "text" else [x["pt"] for x in b["inner"] if len(norm(x["text"])) >= 4]
        if pts and max(pts) > best:
            best, bi = max(pts), b["i"]
    j = bi + 1
    while j < len(bl) and (bl[j]["kind"] == "empty" or (bl[j]["kind"] == "text" and bl[j]["align"] == "RIGHT")):
        j += 1
    return j


def _front_roles(prof):
    """앞부분(첫 장 제목 전)에서 제목·부서·부제·날짜 문단 찾기."""
    bl = prof["blocks"]
    front = bl[:prof["front_end"]]
    cand = []
    for b in front:
        if b["kind"] == "text":
            cand.append((b, {"pid": b["pid"], "text": b["text"], "pt": b["pt"], "align": b["align"], "top": True}))
        for x in b["inner"]:
            if x["text"].strip():
                cand.append((b, dict(x, top=False)))
    def tscore(c):
        b, x = c
        s = x["pt"]
        tx = x["text"].strip()
        if re.match(r"^제\s*목\s", tx):
            s += 100
        if len(norm(tx)) < 4 or DATE.match(tx) or SIGN.search(tx):
            s -= 50
        return s
    title = max(cand, key=tscore, default=None)
    prof["title"] = None
    if title and tscore(title) > 0:
        tb, tx = title
        lab = re.match(r"^\s*제\s*목\s*", tx["text"])
        whole = norm(tx["text"][lab.end():] if lab else tx["text"])
        # 같은 상자 안에서 이어지는 제목 줄(두 줄 제목)
        lines = [tx]
        if not tx["top"]:
            sib = [x for x in tb["inner"] if x["text"].strip()]
            k = next(i for i, x in enumerate(sib) if x["pid"] == tx["pid"])
            for d in (-1, 1):
                j = k + d
                while 0 <= j < len(sib) and sib[j]["pt"] >= tx["pt"] * 0.6 and len(norm(sib[j]["text"])) >= 4 \
                        and not DATE.match(sib[j]["text"]) and sib[j]["align"] == tx["align"]:
                    lines.append(sib[j])
                    j += d
        whole = "".join(norm(x["text"]) for x in sorted(lines, key=lambda x: int(x["pid"][1:]))) if len(lines) > 1 else whole
        prof["title"] = {"pid": tx["pid"], "block": tb["pid"], "label": bool(lab), "whole": whole}
        # 제목 줄과 같은 글(표지·2쪽 제목 상자 등)을 모두 찾는다
        hits = collections.defaultdict(list)
        for b in bl:
            items = ([{"pid": b["pid"], "text": b["text"], "pt": b["pt"]}] if b["kind"] == "text" else []) + \
                [x for x in b["inner"] if x["text"].strip()]
            for x in items:
                n = norm(re.sub(r"^\s*제\s*목\s*", "", x["text"]))
                if len(n) >= 6 and n in whole:
                    hits[b["pid"]].append(x)
        prof["title"]["hits"] = {k: [{"pid": x["pid"], "pt": x["pt"]} for x in v] for k, v in hits.items()}
    tpid = prof["title"]["pid"] if prof["title"] else None
    tblock = prof["title"]["block"] if prof["title"] else None
    org = sub = date = None
    seen_title = False
    for b in front:
        if b["pid"] == tblock:
            seen_title = True
            continue
        if b["kind"] != "text":
            continue
        tx = b["text"].strip()
        if DATE.match(tx) and not date:
            date = b["pid"]
        elif seen_title and not sub and b["align"] == "CENTER" and (tx.startswith(("-", "－", "–")) or "부제" in tx):
            sub = b["pid"]
        elif not org and b["align"] == "RIGHT" and len(norm(tx)) <= 30 and not SIGN.search(tx):
            org = b["pid"]
    prof["org"], prof["sub"], prof["date"] = org, sub, date


# ---------------------------------------------------------------- 뼈대 짜기
class Style:
    """한 단계(장 제목·절 제목·항목 …)를 어떻게 찍는지."""

    def __init__(self, prof, gid=None, base=None, marker=None, mkind=None, synth=False, bold=None, lead_add=""):
        self.prof, self.gid, self.synth, self.bold = prof, gid, synth, bold
        G = {g["id"]: g for g in prof["groups"]}
        g = G.get(gid) if gid else None
        self.g = g
        self.box = bool(g and g.get("box"))
        if g:
            self.pid = _rep(prof, g)
            self.mkind = g.get("num_kind") if self.box else g["kind"]
            rep = next(b for b in prof["blocks"] if b["pid"] == self.pid)
            self.marker = rep.get("marker", "")
            self.sample = g.get("num_sample", "") if self.box else rep.get("marker", "")
            if self.mkind == "pua":
                cps = [ord(split_prefix(next(b for b in prof["blocks"] if b["pid"] == pid)["text"])["marker"][:1] or "\0")
                       if not self.box else ord(next(x for x in next(b for b in prof["blocks"] if b["pid"] == pid)["inner"]
                                                     if number_kind(x["text"]))["text"].strip()[:1])
                       for pid in g["members"]]
                self.pua_base = cps[0] - 1
                if len(set(cps)) == 1 and not (self.box and len(cps) == 1):   # 같은 글자 반복 = 기호 글꼴 글머리(번호 아님)
                    self.mkind = "b" + chr(cps[0])
                    self.marker = chr(cps[0])
        else:
            self.pid = base
            self.mkind = mkind
            self.marker = marker or ""
            self.sample = marker or ""
        if marker is not None and g is None:
            self.marker = marker
        self.lead_add = lead_add

    def mark(self, n):
        k = self.mkind or "none"
        if k == "pua":
            return chr(self.pua_base + n)
        if k in NUM_CHAIN or k in ("romanA", "digit", "hangul"):
            return fmt_num(k, n, self.sample)
        if k.startswith("b") or k == "note":
            return self.marker
        return ""

    def numbered(self):
        k = self.mkind or "none"
        return k in NUM_CHAIN or k in ("romanA", "digit", "hangul", "pua")

    def entry(self, n, content, keep=False):
        if self.box:
            g = self.g
            name = " ".join(content) if g.get("spaced") and re.fullmatch(r"[가-힣]{2,3}", content) else content
            rep = next(b for b in self.prof["blocks"] if b["pid"] == self.pid)
            num, nm = _box_info(rep)
            texts = {x["pid"]: DEL for x in rep["inner"] if x["text"].strip()}   # 상자 안 다른 글(설명·예시)은 걷어 냄
            texts[nm["pid"]] = name
            if num:
                texts[num["pid"]] = self.mark(n)
            e = {"from": self.pid, "texts": texts}
        elif self.synth:
            rep = next(b for b in self.prof["blocks"] if b["pid"] == self.pid)
            lead = rep.get("lead", "") + self.lead_add
            mk = self.mark(n)
            e = {"from": self.pid, "text": lead + (mk + " " if mk else "") + content}
            if self.bold is not None:
                e["bold"] = self.bold
        else:
            e = {"from": self.pid, "text": S0 + self.mark(n) + S1 + content}
            if self.bold is not None:
                e["bold"] = self.bold
        if keep:
            e["keep"] = True
        return e


def _rep(prof, g):
    """묶음의 대표 블록: 가장 흔한 (문단 모양, 글자 모양), 그 가운데 그림 없는 첫 것."""
    bl = {b["pid"]: b for b in prof["blocks"]}
    mem = [bl[p] for p in g["members"]]
    c = collections.Counter((b["pp"], b["cp"]) for b in mem)
    top = c.most_common(1)[0][0]
    cand = [b for b in mem if (b["pp"], b["cp"]) == top and not b.get("shape")] or [b for b in mem if not b.get("shape")] or mem
    return cand[0]["pid"]


def _next_marker(st):
    """아래 단계 표시를 만들어 낸다(양식에 없을 때)."""
    k = st.mkind or "none"
    if st.numbered() and k in NUM_CHAIN and NUM_CHAIN.index(k) + 1 < len(NUM_CHAIN):
        return None, NUM_CHAIN[NUM_CHAIN.index(k) + 1]
    if k == "roman" or k == "digit":
        return None, "arabic."
    if k.startswith(AUTO) or k == PICB:   # 모양·그림 글머리 밑: 같은 글머리를 더 들여 씀
        return "", k
    ch = st.marker if k.startswith("b") else ""
    if ch in BUL_CHAIN and BUL_CHAIN.index(ch) + 1 < len(BUL_CHAIN):
        return BUL_CHAIN[BUL_CHAIN.index(ch) + 1], "b" + BUL_CHAIN[BUL_CHAIN.index(ch) + 1]
    if ch in ("ㅇ", "o", "❍", "●", "◦", "∘"):
        return "-", "b-"
    return "·", "b·"


def child_style(prof, st, bullet_base):
    """st 밑에 오는 단계. 양식에서 본 아이 관계가 없으면 들여 쓴 새 표시로 만든다."""
    if st.gid and st.gid in prof["child"]:
        return Style(prof, prof["child"][st.gid])
    mk, kind = _next_marker(st)
    base = st.pid if not st.box else bullet_base
    lead = "" if st.box else "  "
    if st.synth:
        lead = st.lead_add + "  "
    if mk is None:
        return Style(prof, base=base, mkind=kind, synth=True, lead_add=lead)
    return Style(prof, base=base, marker=mk, mkind=kind, synth=True, lead_add=lead)


def make_plan(prof, md):
    meta, body = parse_md(md)
    bl = prof["blocks"]
    bmap = {b["pid"]: b for b in bl}
    G = {g["id"]: g for g in prof["groups"]}
    notes = prof["notes"]
    # 본문 바탕 블록(합성할 때 쓰는 문단)
    text_blocks = [b for b in bl if b["kind"] == "text" and b["align"] in ("JUSTIFY", "LEFT") and not b.get("shape")]
    if prof["Bul"]:
        base_pid = Style(prof, prof["Bul"][0]).pid
    elif text_blocks:
        base_pid = collections.Counter(b["pid"] for b in text_blocks if abs(b["pt"] - prof["body"]["pt"]) < 0.6).most_common(1)[0][0] \
            if any(abs(b["pt"] - prof["body"]["pt"]) < 0.6 for b in text_blocks) else text_blocks[0]["pid"]
    else:
        tb = [b for b in bl if b["kind"] == "text"]
        base_pid = tb[-1]["pid"] if tb else None
    if base_pid is None:
        raise ValueError("양식에 글 문단이 하나도 없습니다")
    align_fix = None if bmap[base_pid]["align"] in ("JUSTIFY", "LEFT") else "j"
    # 단계 정하기
    H = prof["H"]
    if H:
        chap = Style(prof, H[0])
    elif prof.get("chap_num"):
        chap = Style(prof, prof["chap_num"])
        notes.append("장 제목 모양이 없어 가장 바깥 번호 줄(%s)을 장 제목으로 씀" % chap.marker)
    else:
        chap = Style(prof, base=base_pid, marker="□", mkind="b□", synth=True, bold=True)
        notes.append("장 제목 모양을 못 찾아 본문 줄을 굵게 한 「□ 장 제목」으로 만듦")
    bullet_base = base_pid
    chap_item = child_style(prof, chap, bullet_base)
    if chap_item.synth and chap.box and prof["Bul"]:   # 장 상자 밑 아이를 못 봤으면 가장 바깥 글머리 줄
        chap_item = Style(prof, prof["Bul"][0])
    # 절 제목: 장 제목과 같은 번호 체계(Ⅰ…)를 쓰는 모양은 절에 쓰지 않는다(위계가 뒤섞임)
    def _gkind(h):
        return G[h].get("num_kind") if G[h].get("box") else G[h]["kind"]
    sec_cands = [h for h in H[1:] if not (chap.numbered() and _gkind(h) == chap.mkind)
                 and not (chap.box and G[h].get("box") and G[h]["pt"] > chap.g["pt"])]
    if len(H) >= 2 and len(sec_cands) < len(H) - 1:
        notes.append("장 제목과 같은 번호 체계의 제목 모양은 절에 쓰지 않음")
    # 절 제목 모양이 따로 없으면: 짧은 번호 줄 묶음(「1. 운영 개요」처럼 제목처럼 짧고 문장이 아닌 것)을 절 제목으로
    numhead = None
    if not sec_cands:
        bm = {b["pid"]: b for b in bl}
        for gid in prof["Bul"]:
            g = G[gid]
            if g["kind"] not in NUM_CHAIN or g["n"] < 2 or gid == chap.gid or gid == chap_item.gid:
                continue
            conts = sorted(len(norm(bm[p]["content"])) for p in g["members"])
            if conts[len(conts) // 2] <= 16 and not any(re.search(r"(다|음|함|임|됨)\.?$", bm[p]["content"].strip()) for p in g["members"]):
                numhead = gid
                break
    if sec_cands:
        sec = Style(prof, sec_cands[0])
    elif numhead:
        sec = Style(prof, numhead)
        notes.append("절 제목 모양이 따로 없어 짧은 번호 줄(%s)을 절 제목으로 씀" % sec.marker)
    else:
        sec = chap_item
        notes.append("절 제목 모양이 없어 장 밑 항목 줄(%s)을 절 제목으로 씀" % (sec.marker or "표시 없음"))
    sec_item = child_style(prof, sec, bullet_base)
    if sec_item.gid == chap_item.gid and sec_item.gid and sec is chap_item:
        sec_item = child_style(prof, chap_item, bullet_base)
    if sec_item.synth and sec is not chap_item and not chap_item.synth and not chap_item.numbered():
        # 절 밑 아이를 못 봤으면 장 밑 항목 모양(번호 줄이면 위계가 뒤섞이므로 새로 만든 아래 단계를 씀)
        sec_item = chap_item
    note_g = [g for g in prof["groups"] if g["role"] == "note"]
    note_g.sort(key=lambda g: (-g["n"],))
    note = Style(prof, note_g[0]["id"]) if note_g else Style(prof, base=base_pid, marker="※", mkind="note", synth=True,
                                                              lead_add="  ")
    if not note_g:
        notes.append("※ 줄 모양이 없어 본문 줄로 만듦")
    after, before = prof["after"], prof["before"]
    out = []

    def gap_pid_for(role, which):
        return (after if which == "after" else before).get(role)

    def emit(e, role=None):
        pre = gap_pid_for(role, "before") if role else None
        if pre and out and not _is_empty(out[-1], bmap):
            out.append(pre)
        if align_fix and isinstance(e, dict) and e.get("from") == base_pid and "align" not in e:
            e["align"] = align_fix
        if prof.get("_break_next") and isinstance(e, dict):
            e["break"] = True
            prof["_break_next"] = False
        out.append(e)
        post = gap_pid_for(role, "after") if role else None
        if post:
            out.append(post)

    # ---- 앞부분
    prof["_md"] = md
    _front(prof, meta, out, bmap)
    if not prof["_title_done"] and not prof.get("_no_title"):   # 양식에 제목 자리가 없으면 본문 줄을 가운데·굵게 해 제목으로
        out.append({"from": base_pid, "text": meta.get("title") or "제목", "align": "c", "bold": True, "_front": True,
                    "pt": round(prof["body"]["pt"] + 4)})
        notes.append("양식에 제목 자리가 없어 본문 줄로 제목을 만듦")
    # ---- 본문
    nc = ns = 0
    cnt = collections.Counter()
    in_sec = False
    last_item_style = chap_item
    for kind, v in body:
        if kind == "chap":
            nc += 1
            ns = 0
            cnt.clear()
            in_sec = False
            emit(chap.entry(nc, v, keep=True), chap.gid)
        elif kind == "sec":
            ns += 1
            for k in ("si", "sis", "cis"):   # 절 밑 번호만 새로(장 밑 번호 ci는 절 제목과 같은 단계라 이어 감)
                cnt[k] = 0
            in_sec = True
            if sec is chap_item:
                cnt["ci"] += 1
                e = sec.entry(cnt["ci"], v, keep=True)
                if not sec.box and sec.bold is None and not sec.numbered():
                    e["bold"] = True
                emit(e, sec.gid)
            else:
                emit(sec.entry(ns, v, keep=True), sec.gid)
            cnt["si"] = 0
        elif kind in ("item", "sub"):
            st = sec_item if in_sec else chap_item
            key = "si" if in_sec else "ci"
            if kind == "sub":
                st = child_style(prof, st, bullet_base)
                key += "s"
            else:
                cnt[key + "s"] = 0
            cnt[key] += 1
            emit(st.entry(cnt[key], v), st.gid)
            last_item_style = st
        elif kind == "note":
            emit(note.entry(1, v), note.gid)
        elif kind == "table":
            emit(_table_entry(prof, v, base_pid), "table")
    # ---- 붙임·끝.
    att = meta.get("attach") or []
    if att:
        apid = prof["attach"]
        if apid and not out[-1:] == [gap_pid_for(chap.gid, "before")] and gap_pid_for(chap.gid, "before"):
            out.append(gap_pid_for(chap.gid, "before"))
        for k, a in enumerate(att):
            a = a.rstrip()
            line = (f"{k + 1}. " if len(att) > 1 else "") + a + ("" if a.endswith(".") else ".")
            if k == len(att) - 1:
                line += "  끝."
            if apid:
                out.append({"from": apid, "text": S0 + ("붙임" if k == 0 else "\u3000\u3000") + S1 + line})
            else:
                ab = chap_item.pid if not chap_item.box else base_pid
                lead = next(b for b in bl if b["pid"] == ab).get("lead", "")
                e = {"from": ab, "text": lead + ("붙임  " if k == 0 else "\u3000\u3000  ") + line}
                if align_fix:
                    e["align"] = align_fix
                out.append(e)
        if not apid:
            notes.append("붙임 줄 모양이 없어 본문 줄로 만듦")
    else:
        for e in reversed(out):
            if isinstance(e, dict) and e.get("from") in bmap and not e.get("table") and "text" in e and e is not out[0]:
                if e.get("_front"):
                    break
                e["text"] = e["text"].rstrip() + "  끝."
                break
            if isinstance(e, dict) and e.get("table"):
                out.append({"from": base_pid, "text": "끝.", "align": "r"})
                break
    # ---- 뒷부분(서명·날짜 줄)
    _back(prof, meta, out, bmap)
    for e in out:
        if isinstance(e, dict):
            e.pop("_front", None)
    plan = {"blocks": out, "drop_other_sections": True}
    return plan


def _is_empty(e, bmap):
    if isinstance(e, dict) and set(e) - {"from", "_front", "break"}:
        return False
    pid = e if isinstance(e, str) else e.get("from")
    return bmap.get(pid, {}).get("kind") == "empty"


ORG_SUF = ("초등학교|중학교|고등학교|학교장|교육장|위원장|학교|교육지원청|교육청|지원청|교육원|연수원|연구원|연구소|센터|위원회|"
           "협의회|재단|도서관|학회|교육부|청|원|부|과|팀|실|학년도|년도")


def _ph(s):
    return re.sub(r"\d", "○", s)


def scrub_line(tx):
    """원본 고유 글을 ○○로: 숫자는 ○, 기관·학교·부서 이름은 「○○학교」「○○과」처럼 꼬리만 남김, 영문 낱말은 ○○."""
    out = []
    for w in re.split(r"(\s+)", tx):
        if not w.strip():
            out.append(w)
            continue
        m = re.match(r"^([\[\(【〔<「『]*)(.*?)([\]\)】〕>」』.,:·]*)$", w)
        pre, core, post = m.groups()
        core = _ph(core)
        m = re.match(r"^(.*?)(%s)$" % ORG_SUF, core)
        if m and re.search(r"[가-힣A-Za-z]", m.group(1)):
            core = "○○" + m.group(2)
        elif re.search(r"[A-Za-z]{2,}", core):
            core = "○○"
        out.append(pre + core + post)
    return "".join(out)


def _wipe_value(x, meta, kind):
    """표지·제목 자리에 남는 원본 글 한 줄을 무엇으로 바꿀지(DEL = 걷어 냄)."""
    tx = x["text"].strip()
    n = norm(tx)
    if DATE.match(tx) and len(n) <= 14:
        return meta.get("date") or _ph(tx)
    if re.match(r"^[-－–‒~∼]\s*.+\s*[-－–‒~∼]$", tx):
        return f"- {meta['sub']} -" if meta.get("sub") else DEL
    if re.fullmatch(r"[\[【〔<(]\s*[^\]】〕>)]{1,16}\s*[\]】〕>)]", tx):
        return ("[%s]" % meta["org"]) if meta.get("org") else DEL
    if len(n) <= 24 and re.search(r"(%s)$" % ORG_SUF, re.split(r"\s+", tx)[-1]):
        v = meta.get("agency") if kind == "agency" else None
        return v or meta.get("agency") or scrub_line(tx)
    return DEL


def _wordy(tx):
    n = norm(tx)
    return len(n) >= 4 or len(re.findall(r"[가-힣A-Za-z]", n)) >= 2   # 「회 의 록」 같은 짧은 문서 이름도 셈


def _maxpt(b):
    if b["kind"] == "text":
        return b["pt"] if _wordy(b["text"]) else 0
    return max([x["pt"] for x in b["inner"] if _wordy(x["text"])] or [0])


def _title_entry(b, meta, prof, title):
    """제목 자리 블록: 가장 큰 글 줄 = 우리 제목, 날짜·기관 줄은 우리 값(없으면 ○○), 나머지 원본 글은 모두 걷어 냄."""
    items = [b] if b["kind"] == "text" else [x for x in b["inner"] if x["text"].strip()]
    big = max(items, key=lambda x: (x["pt"], len(norm(x["text"]))))
    texts = {}
    for x in items:
        tx = x["text"]
        if x is big and title is None:   # 제목은 머리 표 칸에 넣음: 「회 의 록」 같은 짧은 문서 이름은 두고 나머지는 걷어 냄
            if not (len(norm(tx)) <= 6 and not re.search(r"\d", tx)):
                last = tx.split()[-1] if tx.split() else ""
                # 긴 제목 줄 끝의 문서 이름(회의록·협의록 같은 한글 2~5자)만 남겨 띠가 비지 않게
                texts[x["pid"]] = last if re.fullmatch(r"[가-힣]{2,5}", last) and len(tx.split()) > 1 else DEL
        elif x is big:
            lab = re.match(r"^\s*제\s*목\s", tx)
            texts[x["pid"]] = (S0 + "제목" + S1 + title) if lab else title
        elif x["pt"] >= big["pt"] * 0.8 and not (DATE.match(tx.strip()) and len(norm(tx)) <= 14):
            texts[x["pid"]] = DEL   # 두 줄 제목의 다른 줄
        else:
            texts[x["pid"]] = _wipe_value(x, meta, "agency")
    e = {"from": b["pid"], "_front": True}
    if b["kind"] == "text" and b["pid"] in texts:
        e["text"] = texts.pop(b["pid"])
    if texts:
        e["texts"] = texts
    return e


def _front(prof, meta, out, bmap):
    """앞부분은 견본만: 표지(첫 쪽, 쪽 나눔 전)·제목 자리·부서 줄과 그 사이 빈 줄. 목차·예시 상자·인용 상자·그림은 버린다.
    남긴 블록의 원본 글은 우리 제목·부서·날짜로 바꾸고 나머지는 걷어 낸다."""
    bl = prof["blocks"]
    front = bl[:prof["front_end"]]
    title = meta.get("title") or ((prof.get("title") or {}).get("whole")) or "제목"
    prof["_title_done"] = False
    if not front:
        return
    pages = [[]]
    prev = None
    for b in front:   # 쪽 나눔 표시, 또는 줄 위치(vertpos)가 위로 되돌아간 곳 = 새 쪽
        newpage = b["pb"] or (b.get("vpos") is not None and prev is not None and b["vpos"] < prev and b["vpos"] <= 2000)
        if newpage and pages[-1]:
            pages.append([])
        pages[-1].append(b)
        if b.get("vpos") is not None:
            prev = b["vpos"]
    body_pt = prof["body"]["pt"]
    md = prof.get("_md", "")
    heads = {b["pid"]: _head_values(b, meta, md, title) for b in front
             if b["kind"] in ("table", "frame", "box") and _head_pairs(b)}
    in_table = any(v[1] for v in heads.values()) or bool(prof.get("_no_title"))   # 머리 표에 제목 칸이 있으면 표 밖에 제목을 또 넣지 않음

    def head_entry(b):
        vals = dict(heads[b["pid"]][0])
        e = {"from": b["pid"], "_front": True}
        if vals:
            e["texts"] = vals
        return e
    later = [b for pg in pages[1:] for b in pg] if len(pages) > 1 else pages[0]
    cand = [b for b in later if b["kind"] in ("text", "box", "frame", "table") and _maxpt(b) >= body_pt + 2
            and b["pid"] not in heads]
    holder = max(cand, key=lambda b: (_maxpt(b), -b["i"])) if cand else None
    cover = None
    if len(pages) > 1:
        c0 = [b for b in pages[0] if b["kind"] in ("text", "box", "frame", "table") and _maxpt(b) >= max(body_pt + 4, 16)]
        if c0:
            cover = pages[0]
    dropped = []
    if in_table:
        prof["_title_done"] = True
    ttl = None if in_table else title
    if cover:
        cover_big = max((b for b in cover if b["kind"] != "shape"), key=_maxpt)
        for b in cover:
            if b["pid"] in heads:
                out.append(head_entry(b))
            elif b["kind"] == "empty":
                out.append({"from": b["pid"], "_front": True})
            elif b["kind"] == "shape":
                dropped.append("그림")
            elif b is cover_big:
                out.append(_title_entry(b, meta, prof, ttl))
                prof["_title_done"] = True
            else:
                items = [b] if b["kind"] == "text" else [x for x in b["inner"] if x["text"].strip()]
                vals = {x["pid"]: _wipe_value(x, meta, "agency") for x in items}
                if all(v == DEL for v in vals.values()):
                    dropped.append("표지 글")
                    continue
                e = {"from": b["pid"], "_front": True}
                if b["kind"] == "text":
                    e["text"] = vals.pop(b["pid"])
                if vals:
                    e["texts"] = vals
                out.append(e)
        while out and _is_empty(out[-1], bmap):
            out.pop()
    first_later = True
    if holder is not None:
        hi = holder["i"]
        org = next((b for b in later if b["i"] > hi and b["kind"] == "text" and b["align"] == "RIGHT"
                    and len(norm(b["text"])) <= 40 and not SIGN.search(b["text"])), None)
        empties = 0
        for b in later:
            keep = None
            if b["pid"] in heads:
                keep = head_entry(b)
            elif b is holder:
                keep = _title_entry(b, meta, prof, ttl)
                prof["_title_done"] = True
            elif org is not None and b is org:
                keep = {"from": b["pid"], "text": meta.get("org") or scrub_line(b["text"].strip()), "_front": True}
            elif b["kind"] == "empty" and b["i"] > hi:
                empties += 1
                keep = {"from": b["pid"], "_front": True} if empties <= 2 else None
            else:
                if b["kind"] != "empty":
                    dropped.append({"text": "글", "box": "상자", "frame": "틀", "table": "표", "shape": "그림"}[b["kind"]])
                continue
            if b["kind"] != "empty":
                empties = 0
            if keep is None:
                continue
            if cover and first_later:
                keep["break"] = True
            first_later = False
            out.append(keep)
    else:
        for b in later:
            if b["pid"] in heads:
                keep = head_entry(b)
                if cover and first_later:
                    keep["break"] = True
                first_later = False
                out.append(keep)
    prof["_break_next"] = bool(cover) and first_later
    if dropped:
        c = collections.Counter(dropped)
        prof["notes"].append("앞부분은 견본만 남김(버림: " + ", ".join(f"{k} {v}" for k, v in c.items()) + ")")


def _back(prof, meta, out, bmap):
    """뒷부분: 서명·날짜 줄과 빈 줄만(원본 이름·날짜는 ○○로), 쪽 나눔을 만나면 끝."""
    bl = prof["blocks"]
    for b in bl[prof["back_start"]:]:
        if b["pid"] == prof.get("attach"):
            continue
        if b["pb"]:
            break
        if b["kind"] == "empty":
            out.append(b["pid"])
            continue
        if b["kind"] == "text" and b["align"] in ("CENTER", "RIGHT") and SIGN.search(b["text"]):
            tx = b["text"].strip()
            v = (meta.get("date") or _ph(tx)) if DATE.match(tx) and len(norm(tx)) <= 14 else scrub_line(tx)
            out.append({"from": b["pid"], "text": v})
            continue
        if b["kind"] in ("table", "frame", "shape"):
            prof["notes"].append(f"뒷부분 {b['kind']} 뺌({b['pid']})")
    while out and _is_empty(out[-1], bmap):
        out.pop()


def _table_entry(prof, rows, base_pid):
    n = max(len(r) for r in rows)
    rows = [r + [""] * (n - len(r)) for r in rows]
    spec = {"rows": [[c.replace("<br>", "\n").replace("<br/>", "\n") for c in r] for r in rows]}
    money = any(re.search(r"금액|단가|수량|예산", c) for c in rows[0])
    if money and n >= 3:
        spec["align"] = ["c"] + ["r"] * (n - 2) + ["l"]
    src = (prof.get("money_table") if money else None) or prof.get("table") or base_pid
    sb = next((b for b in prof["blocks"] if b["pid"] == src), None)
    # 열 너비(표 글자 크기를 감안): 짧은 열(9자 이하)은 한 줄에 들어갈 만큼 확보하고, 나머지 너비는 긴 열이 글 길이 비율로 나눔
    pts = sorted(x["pt"] for x in (sb or {}).get("inner", []) if x["text"].strip()) if sb and sb["kind"] == "table" else []
    tpt = pts[(len(pts) * 9) // 10] if pts else prof["body"]["pt"]   # 열마다 글자 크기가 다른 표도 있어 큰 쪽으로
    total = (sb or {}).get("tw") or 42000
    if prof.get("_maxw"):   # 틀 표 한 칸 안: 칸 너비를 넘지 않게
        total = min(total, prof["_maxw"])
    vmax = [max([_vis(x) for r in spec["rows"] for x in r[j].split("\n")] + [1]) for j in range(n)]
    lefts = [max(0, x.get("left", 0)) + max(0, x.get("indent", 0)) for x in (sb or {}).get("inner", []) if x["text"].strip()] \
        if sb and sb["kind"] == "table" else []
    pad = min(max(lefts or [0]), 6000)   # 칸 문단에 왼쪽 여백이 든 양식(그만큼 글 자리가 좁다)
    need = [v * tpt * 100 * 1.35 + 1800 + pad for v in vmax]   # 글꼴마다 글자 폭이 달라 넉넉히
    short = [j for j in range(n) if vmax[j] <= 9]
    longc = [j for j in range(n) if j not in short]
    rest = total - sum(need[j] for j in short)
    ws = list(need)
    if longc and rest > 0:
        lw = sum(min(vmax[j], 40) for j in longc)
        for j in longc:
            ws[j] = max(rest * min(vmax[j], 40) / lw, min(need[j], 4 * tpt * 100 + 1500))
    if prof.get("_maxw") and sum(ws) > prof["_maxw"]:
        ws = [w * prof["_maxw"] / sum(ws) for w in ws]
    if prof.get("_maxw"):
        spec["total_width"] = int(min(sum(ws), prof["_maxw"]))
    spec["widths"] = [round(w / 100, 1) for w in ws]
    return {"from": src, "table": spec}


# ---------------------------------------------------------------- 실행
HF_CTRL = re.compile(r"<hp:ctrl>\s*<hp:(header|footer)[ >].*?</hp:\1>\s*</hp:ctrl>", re.S)


def _move_hf(t):
    """머리말·꼬리말 부호가 첫 문단(표를 품은 문단)에 있으면 표 없는 다음 글 문단으로 옮긴다.
    rhwp 미리보기가 표 품은 문단의 머리말 때문에 그 쪽 첫 표를 위로 겹쳐 그리는 것을 피한다(한글에서는 같은 결과)."""
    ps = P.scan(t)
    tops = [p for p in ps if not any(q is not p and q["start"] < p["start"] and q["end"] >= p["end"] for q in ps)]
    if len(tops) < 2:
        return t
    f = tops[0]
    seg = t[f["start"]:f["end"]]
    if "<hp:tbl" not in seg:
        return t
    hf = [m for m in HF_CTRL.finditer(seg) if not hx.element_span(seg, m.start() + 3, "tbl")]
    if not hf:
        return t
    dest = next((p for p in tops[1:6] if not re.search(r"<hp:tbl|<hp:(rect|pic|container|ellipse|line)[ >]", t[p["start"]:p["end"]])), None)
    if dest is None:
        return t
    moved = "".join(m.group() for m in hf)
    for m in reversed(hf):
        seg = seg[:m.start()] + seg[m.end():]
    dseg = t[dest["start"]:dest["end"]]
    cp = re.search(r'charPrIDRef="(\d+)"', dseg)
    h_end = dseg.find(">") + 1
    dseg = dseg[:h_end] + f'<hp:run charPrIDRef="{cp.group(1) if cp else 0}">{moved}</hp:run>' + dseg[h_end:]
    return t[:f["start"]] + seg + t[f["end"]:dest["start"]] + dseg + t[dest["end"]:]


def _cleanup(path):
    """DEL 표시 문단을 걷어 낸다(칸에 문단이 하나뿐이면 비우기만). 머리말 부호 자리 고르기."""
    infos, data = hx.load(path)
    for n in hx.sections(data):
        t = data[n].decode("utf-8")
        if n == hx.sections(data)[0]:
            t = _move_hf(t)
            data[n] = t.encode("utf-8")
        if DEL not in t:
            continue
        for _ in range(50):
            i = t.find(DEL)
            if i < 0:
                break
            ps = P.scan(t)
            p = min((q for q in ps if q["start"] < i < q["end"]), key=lambda q: q["end"] - q["start"])
            seg = t[p["start"]:p["end"]]
            sub = hx.element_span(t, p["start"] + 3, "subList")
            alone = False
            if sub:
                inner = t[sub[0]:sub[1]]
                alone = len(re.findall(r"<hp:p[ >]", inner)) <= 1
            only = norm(P.para_text(t, p).replace(DEL, "")) == "" and not SHAPE_RE.search(seg) and "<hp:tbl" not in seg
            if only and not alone:
                t = t[:p["start"]] + t[p["end"]:]
            else:
                t = t[:i] + t[i + 1:]
        data[n] = t.encode("utf-8")
    hx.save(path, infos, data)


def _arrange(template, prof, plan, tmp):
    shutil.copyfile(template, tmp)
    r = B.cmd_arrange(tmp, plan)
    for _ in range(20):   # 엔진이 받지 않는 안쪽 문단 지정은 그 칸만 빼고 다시(남은 원본 글은 안전망·검사가 처리)
        m = re.match(r"(p\d+): (p\d+)는 p\d+ 블록 안의 문단이 아닙니다", str(r.get("reason", "")))
        if r.get("ok") or not m:
            break
        for e in plan["blocks"]:
            if isinstance(e, dict) and e.get("from") == m.group(1) and m.group(2) in (e.get("texts") or {}):
                e["texts"].pop(m.group(2))
        shutil.copyfile(template, tmp)
        r = B.cmd_arrange(tmp, plan)
    if not r.get("ok") and "표" in str(r.get("reason", "")):
        # 양식 표를 다시 만들지 못하면 기본 표로
        for e in plan["blocks"]:
            if isinstance(e, dict) and e.get("table"):
                e["from"] = make_base(prof)
        shutil.copyfile(template, tmp)
        r = B.cmd_arrange(tmp, plan)
        prof["notes"].append("양식 표를 다시 쓰지 못해 기본 표로 만듦")
    if not r.get("ok"):
        raise RuntimeError(r.get("reason"))
    return r


def find_frame(path):
    """본문이 큰 표 한 칸 안에 든 양식(가정통신문 틀 등): 그 칸의 문단 구간(section 안 절대 위치)."""
    infos, data, paras = P.model(path)
    sec0 = hx.sections(data)[0]
    t = data[sec0].decode("utf-8")
    best = None
    for p in paras:
        if p["sec"] != sec0 or p["outer"] != p["pid"]:
            continue
        seg = t[p["start"]:p["end"]]
        i = seg.find("<hp:tbl")
        if i < 0:
            continue
        sp = hx.element_span(seg, i + 9, "tbl")
        if not sp:
            continue
        tb = seg[sp[0]:sp[1]]
        for r0, r1 in B._top_children(tb, "tr"):
            for c in B._cells(tb[r0:r1]):
                ps = B._cell_paras(c["xml"])
                full = sum(1 for a, b in ps if norm(P._unesc(re.sub(r"<[^>]+>", "", c["xml"][a:b]))))
                if ps and full >= 4 and (best is None or full > best[0]):
                    base = p["start"] + sp[0] + r0 + c["start"]
                    best = (full, p, base + ps[0][0], base + ps[-1][1], sp[0] + p["start"], sp[1] + p["start"])
    return best


def _discard(f):
    """임시 파일 치우기: 맥이면 휴지통으로, 브라우저(가상 파일)면 지움."""
    if not os.path.exists(f):
        return
    trash = os.path.expanduser("~/.Trash")
    if os.path.isdir(trash):
        shutil.move(f, os.path.join(trash, "fill-%d-%s" % (os.getpid(), os.path.basename(f))))
    else:
        os.remove(f)


def fill_frame(template, md, out_path, notes, oprof=None):
    """틀 표 양식: 칸 안 문단만 떼어 낸 임시 문서로 채운 뒤, 결과 문단을 그 칸에 다시 넣는다.
    틀 밖·틀의 다른 칸에 머리 표(회의명·일시·장소…)가 있으면 그 값 칸을 우리 제목·마크다운 값(없으면 ○○)으로 채운다."""
    fr = find_frame(template)
    if not fr:
        return None
    _, top, a, b, ts, te = fr
    meta0, _ = parse_md(md)
    edits, title_in = {}, False
    if oprof:
        pos = {p["pid"]: p for p in P.model(template)[2]}
        for blk in oprof["blocks"]:
            if blk["kind"] in ("table", "frame", "box") and _head_pairs(blk):
                vals, ti = _head_values(blk, meta0, md, meta0.get("title") or "제목")
                title_in |= ti
                for pid, v in vals.items():
                    q = pos.get(pid)
                    if q and not (a <= q["start"] < b):
                        edits[pid] = (q, "" if v == DEL else v)
        # 틀 표 앞의 제목 띠: 머리 표에 제목 칸이 있으면 문서 이름(회의록 등)만, 없으면 우리 제목
        bandc = [blk for blk in oprof["blocks"] if blk["kind"] in ("text", "frame", "box")
                 and (pos.get(blk["pid"]) or {}).get("start", a) < top["start"] and not _head_pairs(blk)
                 and any(x["text"].strip() for x in ([blk] if blk["kind"] == "text" else blk["inner"]))]
        if bandc:
            band = max(bandc, key=_maxpt)
            if _maxpt(band) >= oprof["body"]["pt"] + 2:
                e = _title_entry(band, meta0, oprof, None if title_in else (meta0.get("title") or "제목"))
                vals = dict(e.get("texts", {}))
                if "text" in e:
                    vals[band["pid"]] = e["text"]
                for pid, v in vals.items():
                    q = pos.get(pid)
                    if q and pid not in edits:
                        v = v.replace(S0, "").replace(S1, " ") if isinstance(v, str) else v
                        edits[pid] = (q, "" if v == DEL else v)
        for blk in oprof["blocks"]:   # 틀 앞 오른쪽 짧은 줄 = 부서 줄 → 우리 부서
            q = pos.get(blk["pid"])
            if (blk["kind"] == "text" and q and q["start"] < top["start"] and blk["align"] == "RIGHT"
                    and len(norm(blk["text"])) <= 40 and meta0.get("org") and blk["pid"] not in edits):
                edits[blk["pid"]] = (q, meta0["org"])
    infos, data = hx.load(template)
    sec0 = hx.sections(data)[0]
    t = data[sec0].decode("utf-8")
    holder = t[top["start"]:ts] + t[te:top["end"]]      # 첫 문단에서 틀 표만 뺀 것(구역 설정 보존)
    holder = re.sub(r'<hp:run charPrIDRef="(\d+)"></hp:run>', r'<hp:run charPrIDRef="\1"/>', holder)
    inner = t[a:b]
    tdata = dict(data)
    tdata[sec0] = (t[:top["start"]] + holder + inner + t[top["end"]:]).encode("utf-8")
    tmp_tpl = out_path + ".frame.hwpx"
    hx.save(tmp_tpl, infos, tdata)
    prof = analyze(tmp_tpl)
    prof["_no_title"] = title_in
    cs = re.search(r'<hp:cellSz width="(\d+)"', t[b:])
    cm = re.search(r'<hp:cellMargin left="(\d+)" right="(\d+)"', t[b:])
    if cs:
        prof["_maxw"] = int(cs.group(1)) - (int(cm.group(1)) + int(cm.group(2)) if cm else 1000) - 400
    plan = make_plan(prof, md)
    work = out_path + ".work.hwpx"
    r = _arrange(tmp_tpl, prof, plan, work)
    _cleanup(work)
    i2, d2 = hx.load(work)
    nt = d2[hx.sections(d2)[0]].decode("utf-8")
    ps = P.scan(nt)
    tops = [p for p in ps if not any(q is not p and q["start"] < p["start"] and q["end"] >= p["end"] for q in ps)]
    first = nt[tops[0]["start"]:tops[0]["end"]]   # 첫 문단 = 구역 설정을 든 문단: 글이 있으면 구역 설정만 떼고 살림
    if norm(P.para_text(nt, tops[0])):
        first = re.sub(r"<hp:secPr\b.*?</hp:secPr>", "", first, flags=re.S)
        first = re.sub(r"<hp:ctrl>\s*<hp:(colPr|pageNum|header|footer|pageHiding|newNum)\b.*?</hp:ctrl>", "", first, flags=re.S)
        first = re.sub(r"<hp:ctrl>\s*<hp:colPr[^>]*/>\s*</hp:ctrl>", "", first)
        body = first + "".join(nt[p["start"]:p["end"]] for p in tops[1:])
    else:
        body = "".join(nt[p["start"]:p["end"]] for p in tops[1:])
    pre, post = t[:a], t[b:]
    for pid, (q, v) in sorted(edits.items(), key=lambda kv: -kv[1][0]["start"]):   # 뒤에서부터(앞 위치가 안 밀리게)
        if q["end"] <= a:
            pre = pre[:q["start"]] + _put_text(pre[q["start"]:q["end"]], v) + pre[q["end"]:]
        elif q["start"] >= b:
            s0, e0 = q["start"] - b, q["end"] - b
            post = post[:s0] + _put_text(post[s0:e0], v) + post[e0:]
    if edits:
        notes.append(f"머리 표 칸 {len(edits)}개를 우리 제목·값(없으면 ○○)으로 채움")
    data[sec0] = (pre + body + post).encode("utf-8")
    data["Contents/header.xml"] = d2["Contents/header.xml"]
    P.strip_lineseg(data)
    hx.save(out_path, infos, data)
    for f in (tmp_tpl, work):
        _discard(f)
    notes.append("본문이 큰 틀 표 한 칸 안에 있는 양식이라 그 칸 안을 채움")
    return {"ok": True, "out": out_path, "roles": summary(prof), "notes": notes + prof["notes"] + r.get("notes", []), "_prof": prof}


def _frame_ok(prof, template):
    """틀 표 양식인가: 바깥 글 줄이 거의 없고(2줄 이하) 글 대부분이 표 한 칸 안에 있다.
    또는 본문 칸을 품은 표가 머리 표(회의명·일시·장소… 꼬리표)이기도 하다(회의록 서식)."""
    fr = find_frame(template)
    if not fr:
        return False
    outside = [b for b in prof["blocks"] if b["kind"] == "text"]
    if len(outside) <= 2:
        return True
    top = next((b for b in prof["blocks"] if b["pid"] == fr[1]["pid"]), None)
    return bool(top and _head_pairs(top))


# ---------------------------------------------------------------- 마무리·결과 검사
LEAF = re.compile(r"<hp:p[\s>](?:(?!<hp:p[\s>]).)*?</hp:p>", re.S)
HT = re.compile(r"<hp:t>(.*?)</hp:t>", re.S)
ORG_TOKEN = re.compile(r"[가-힣A-Za-z]{2,}(?:초등학교|중학교|고등학교|학교|교육지원청|교육청|교육원|연수원|연구원|연구소|센터|위원회|협의회|재단)")
DATE_TOKEN = re.compile(r"(?:19|20)\d{2}\s*[.\-/년]\s*\d{1,2}\s*[.\-/월]?(?:\s*\d{1,2}\s*[.일]?)?")
DOCNO_TOKEN = re.compile(r"[가-힣]{2,}-\d{2,}")


def _ttext(x):
    return html.unescape(re.sub(r"<[^>]+>", "", x))


def _leaf_texts(xml):
    return [(m.start(), m.end(), "".join(_ttext(t) for t in HT.findall(m.group()))) for m in LEAF.finditer(xml)]


def _doc_xml(path):
    infos, data = hx.load(path)
    return infos, data, hx.sections(data)


def _orig_texts(template):
    _, data, secs = _doc_xml(template)
    out = []
    for n in secs:
        out += [x[2] for x in _leaf_texts(data[n].decode("utf-8"))]
    return out


def _md_items(md):
    meta, body = parse_md(md)
    items = []
    if meta.get("title"):
        items.append(("제목", meta["title"]))
    for kind, v in body:
        if kind == "table":
            for r in v:
                for c in r:
                    if norm(c):
                        items.append(("표", re.sub(r"<br\s*/?>", "", c)))
        else:
            items.append(({"chap": "장", "sec": "절", "item": "항목", "sub": "항목", "note": "※"}[kind], v))
    for x in meta.get("attach") or []:
        items.append(("붙임", x))
    return items


def _md_norm(md):
    return norm(re.sub(r"<br\s*/?>|\*\*", "", md))


def _ours(tx, mdn):
    """이 글이 우리 마크다운 내용인가(번호·글머리·「붙임」·「끝.」을 떼고 봄). 양식 예시와 우리 내용이 같은 글일 때 지우지 않게."""
    if norm(tx) in mdn:
        return True
    c = split_prefix(tx)["content"]
    c = re.sub(r"^\s*붙\s*임\s*", "", c)
    c = re.sub(r"^\s*\d+\s*\.\s*", "", c)
    c = re.sub(r"\s*끝\s*\.?\s*$", "", c)
    cn = norm(c).rstrip(".")
    return len(cn) >= 2 and cn in mdn


def verify(template, md, out_path, orig=None):
    """내보내기 전 검사: (1) 원본 고유 글이 남았나 (2) 우리 마크다운의 제목·장·절·항목·※·표 칸·붙임이 모두 들어갔나."""
    if orig is None:
        try:
            orig = _orig_texts(template)
        except Exception:   # noqa: BLE001 — 양식 파일이 깨졌으면 원본 글 없음으로 보고 우리 내용만 검사
            orig = []
    mdn = _md_norm(md)
    _, data, secs = _doc_xml(out_path)
    leaves = []
    for n in secs:
        leaves += [x[2] for x in _leaf_texts(data[n].decode("utf-8"))]
    outn = norm("\n".join(leaves))
    out_set = {norm(x) for x in leaves}
    leak = []
    seen = set()
    for o in orig:
        on = norm(o)
        if len(on) < 6 or on in seen or set(on) <= set("○.·-()[]~") or _ours(o, mdn):
            continue
        if "○" in o and len(on) <= 30 and norm(scrub_line(o)) == on:
            continue   # 「○○중학교 ○○부」처럼 이미 자리표시뿐인 양식 글은 고유 글이 아님
        seen.add(on)
        if on in out_set or (len(on) >= 10 and on in outn):
            leak.append(o.strip()[:40])
    otext = "\n".join(orig)
    for rx in (ORG_TOKEN, DATE_TOKEN, DOCNO_TOKEN):
        for m in set(norm(x) for x in rx.findall(otext)):
            if m and m not in mdn and m in outn and not any(m in norm(l) for l in leak):
                leak.append(m)
    miss = []
    for kind, v in _md_items(md):
        vn = norm(v)
        if vn and vn not in outn:
            miss.append(f"{kind}: {v[:30]}")
    return {"leak": leak, "miss": miss}


def _postprocess(path, template, md, prof, orig):
    """결과 문서 다듬기: 머리말·꼬리말의 원본 글 비우기, 그림 빼기, 원본 글이 그대로 남은 문단은 ○○로 바꾸거나 걷어 내기(안전망),
    긴 장·절 이름이 들어간 제목 상자는 이름 칸을 넓히기."""
    infos, data, secs = _doc_xml(path)
    mdn = _md_norm(md)
    oset = {norm(o) for o in orig if len(norm(o)) >= 4}
    hdr = data["Contents/header.xml"].decode("utf-8")
    chars, _ = _header_info(hdr)
    meta, body = parse_md(md)
    names = [v for k, v in body if k in ("chap", "sec")]
    fixed = 0
    for n in secs:
        t = data[n].decode("utf-8")

        def hf(m):
            return re.sub(r"<hp:t>(.*?)</hp:t>", lambda q: "<hp:t></hp:t>" if re.search(r"[가-힣A-Za-z0-9]", _ttext(q.group(1))) else q.group(), m.group(), flags=re.S)
        t = re.sub(r"<hp:(header|footer)\b.*?</hp:\1>", hf, t, flags=re.S)
        # 그림(로고·슬로건)은 뺀다. 묶음 개체(container) 안 그림은 제목 장식(동그라미 번호 등)이라 둔다.
        keep_t, last_i = [], 0
        for m in re.finditer(r"<hp:pic\b.*?</hp:pic>", t, flags=re.S):
            before = t[:m.start()]
            if before.count("<hp:container") > before.count("</hp:container>"):
                continue
            sz = _pic_size(m.group())
            if sz and sz[0] <= SMALL_PIC and sz[1] <= SMALL_PIC:
                continue   # 작은 그림 = 그림 글머리
            keep_t.append(t[last_i:m.start()])
            last_i = m.end()
        t = "".join(keep_t) + t[last_i:]
        # 안전망
        parts, last = [], 0
        for a, b, tx in _leaf_texts(t):
            tn = norm(tx)
            if len(tn) < 4 or tn not in oset or _ours(tx, mdn):
                continue
            s0 = tx.strip()
            if DATE.match(s0) and len(tn) <= 14:
                v = meta.get("date") or _ph(s0)
            elif len(tn) <= 6 and not re.search(r"\d|(%s)$" % ORG_SUF, tn):
                continue   # 「발행일」「담당」 같은 짧은 꼬리표는 둔다
            elif len(tn) <= 24 and re.search(r"(%s)$" % ORG_SUF, re.split(r"\s+", s0)[-1]):
                v = scrub_line(s0)
            else:
                v = DEL
            seg = t[a:b]
            k = [0]

            def put(q):
                k[0] += 1
                return "<hp:t>%s</hp:t>" % (html.escape(v, quote=False) if k[0] == 1 else "")
            seg = re.sub(r"<hp:t>.*?</hp:t>", put, seg, flags=re.S)
            parts.append(t[last:a] + seg)
            last = b
            fixed += 1
        t = "".join(parts) + t[last:]
        if n == secs[0]:
            t = _widen_boxes(t, names, chars)
        data[n] = t.encode("utf-8")
    P.strip_lineseg(data)
    hx.save(path, infos, data)
    if fixed:
        _cleanup(path)
        prof["notes"].append(f"원본 글이 그대로 남은 문단 {fixed}개를 ○○로 바꾸거나 걷어 냄")


def _vis(s):
    return sum(0.35 if c == " " else 0.55 if ord(c) < 0x2000 else 1.0 for c in s)


def _widen_boxes(t, names, chars):
    """장·절 제목 상자(2행·4열 이하 작은 표)의 이름 칸이 새 이름보다 좁으면 그만큼(쪽 너비 안에서) 넓힌다."""
    pg = re.search(r'<hp:pagePr[^>]*width="(\d+)"[^>]*>\s*<hp:margin[^>]*left="(\d+)" right="(\d+)"', t)
    textw = int(pg.group(1)) - int(pg.group(2)) - int(pg.group(3)) if pg else 48000
    want = {norm(x) for x in names} | {norm(" ".join(x)) for x in names}
    out, last = [], 0
    for m in re.finditer(r"<hp:tbl\b", t):
        if m.start() < last:
            continue
        sp = hx.element_span(t, m.start() + 9, "tbl")
        if not sp:
            continue
        tb = t[sp[0]:sp[1]]
        rc = int((re.search(r'rowCnt="(\d+)"', tb) or [0, 9])[1])
        cc = int((re.search(r'colCnt="(\d+)"', tb) or [0, 9])[1])
        if rc > 2 or cc > 4 or tb.count("<hp:tbl") > 1:
            continue
        tcs = list(re.finditer(r"<hp:tc\b.*?</hp:tc>", tb, re.S))
        hit = None
        for c in tcs:
            tx = "".join(_ttext(x) for x in HT.findall(c.group()))
            if norm(tx) in want and norm(tx):
                hit = (c, tx)
        if not hit:
            continue
        c, tx = hit
        cx = c.group()
        cp = re.search(r'charPrIDRef="(\d+)"', cx[cx.find("<hp:t>") - 200 if cx.find("<hp:t>") > 200 else 0:])
        cps = re.findall(r'<hp:run charPrIDRef="(\d+)"><hp:t>', cx)
        pt = chars.get(cps[-1] if cps else (cp.group(1) if cp else ""), {"pt": 12})["pt"]
        cw = int(re.search(r'<hp:cellSz width="(\d+)"', cx).group(1))
        mg = re.search(r'<hp:cellMargin left="(\d+)" right="(\d+)"', cx)
        pad = (int(mg.group(1)) + int(mg.group(2))) if mg else 1020
        need = int(_vis(tx.strip()) * pt * 100 * 1.08) + pad + 200
        tw = int(re.search(r'<hp:sz width="(\d+)"', tb).group(1))
        delta = min(need - cw, textw - tw)
        if delta <= 0:
            continue
        col = re.search(r'<hp:cellAddr colAddr="(\d+)"', cx).group(1)

        def grow(q):
            x = q.group()
            if re.search(r'<hp:cellAddr colAddr="%s"' % col, x) and re.search(r'<hp:cellSpan colSpan="1"', x):
                x = re.sub(r'<hp:cellSz width="(\d+)"', lambda r: '<hp:cellSz width="%d"' % (int(r.group(1)) + delta), x, count=1)
            return x
        tb2 = re.sub(r"<hp:tc\b.*?</hp:tc>", grow, tb, flags=re.S)
        tb2 = re.sub(r'<hp:sz width="(\d+)"', lambda r: '<hp:sz width="%d"' % (int(r.group(1)) + delta), tb2, count=1)
        out.append(t[last:sp[0]] + tb2)
        last = sp[1]
    return "".join(out) + t[last:]


def _kind_word(text):
    """제목 끝말 = 문서 종류(가정통신문·회의록·운영 계획·결과 보고 …). 없으면 빈 글."""
    w = re.sub(r"\s*\([^)]*\)\s*$", "", (text or "").strip())
    w = re.sub(r"(?<![가-힣])((?:[가-힣][ \u3000]+){1,7}[가-힣])(?![가-힣])", lambda m: re.sub(r"[ \u3000]", "", m.group(1)), w)   # 「가 정 통 신 문」
    toks = [x for x in w.split() if re.fullmatch(r"[가-힣]+", x)]
    if not toks or not w.split() or w.split()[-1] != toks[-1]:
        return ""
    last = toks[-1]
    if len(last) <= 2 and len(toks) >= 2 and len(toks[-2]) <= 4 and w.split()[-2] == toks[-2]:
        last = toks[-2] + " " + last
    return last if 2 <= len(last.replace(" ", "")) <= 8 else ""


def _tpl_kind(template):
    """양식 제목 줄(가장 큰 글)의 끝말. 알아내지 못하면 빈 글."""
    try:
        bl = analyze(template)["blocks"]
        items = [x for b in bl[:12] for x in ([b] if b["kind"] == "text" else b.get("inner", [])) if norm(x["text"])]
        big = max(items, key=lambda x: x["pt"])
        return _kind_word(big["text"])
    except Exception:   # noqa: BLE001
        return ""


def _say(kind, ex=None, chk=None, template=None, md=""):
    """대체 이유를 사용자가 읽을 한국어 한 줄로."""
    if kind == "open":
        return "올린 파일이 hwpx로 열리지 않아 기본 틀로 만들었어요"
    if kind == "leak":
        ex1 = chk["leak"][0][:20]
        return f"양식의 원래 글(「{ex1}」)이 결과에 남을 수 있어 기본 틀로 만들었어요"
    if kind == "miss":
        ex1 = chk["miss"][0][:20]
        return f"우리 내용 일부(「{ex1}」)가 들어갈 자리를 양식에서 찾지 못해 기본 틀로 만들었어요"
    tk = _tpl_kind(template)
    mk = _kind_word((parse_md(md)[0] or {}).get("title", ""))
    if tk and mk and tk not in mk and mk not in tk:
        return f"이 양식은 {tk} 모양이라 {mk} 꼴로 채우지 못해 기본 틀로 만들었어요"
    return f"이 양식{('(' + tk + ')') if tk else ''}에서 제목·본문 자리를 알아내지 못해 기본 틀로 만들었어요"


def fill(template, md, out_path):
    """양식으로 채운 뒤 검사한다. 원본 글이 남았거나 우리 내용이 빠졌거나 오류가 나면 그 결과는 내보내지 않고
    기본 틀(gen_basic.py, 웹 기본 틀과 같은 결과)로 대신 만든다: ok=False, fallback=True,
    reason(사용자가 읽을 한국어 한 줄), detail(개발용 자세한 까닭). 「틀렸는데 성공」은 없다."""
    reason, detail, r, chk = None, None, None, None
    try:
        orig = _orig_texts(template)
    except Exception as ex:   # noqa: BLE001  (zip·XML로 못 엶)
        orig, reason, detail = None, _say("open"), f"{type(ex).__name__}: {str(ex)[:100]}"
    if orig is not None:
        try:
            r = _fill(template, md, out_path, orig)
            chk = verify(template, md, out_path, orig)
            if chk["leak"] or chk["miss"]:
                detail = "검사 불통과: " + "; ".join(
                    ([f"원본 글 {len(chk['leak'])}개 남음({', '.join(chk['leak'][:3])})"] if chk["leak"] else []) +
                    ([f"우리 내용 {len(chk['miss'])}개 빠짐({', '.join(chk['miss'][:3])})"] if chk["miss"] else []))
                reason = _say("leak" if chk["leak"] else "miss", chk=chk)
        except Exception as ex:   # noqa: BLE001
            detail = f"양식을 다 알아내지 못함({type(ex).__name__}: {str(ex)[:100]})"
            reason = _say("shape", template=template, md=md)
    if reason is None:
        r.update(ok=True, fallback=False, check={"leak": 0, "miss": 0})
        return r
    import gen_basic
    gen_basic.build(md, out_path)
    fb = verify(template, md, out_path)
    return {"ok": False, "fallback": True, "reason": reason, "detail": detail, "out": out_path,
            "check": {"leak": len(chk["leak"]) if chk else None, "miss": len(chk["miss"]) if chk else None,
                      "leak_list": chk["leak"][:20] if chk else [], "miss_list": chk["miss"][:20] if chk else [],
                      "fallback_leak": len(fb["leak"]), "fallback_miss": len(fb["miss"])},
            "roles": (r or {}).get("roles"), "notes": [reason] + (r or {}).get("notes", [])}


def _trim(template, out_path, notes):
    """붙임 서식·참고자료 쪽을 미리 잘라 낸 양식 사본(긴 양식에서 몇십 배 빨라짐). 자를 곳이 없으면 원래 파일."""
    infos, data = hx.load(template)
    secs = hx.sections(data)
    t = data[secs[0]].decode("utf-8")
    depth, tops, start = 0, [], None
    for m in re.finditer(r"<hp:p[\s>]|</hp:p>", t):
        if m.group().startswith("</"):
            depth -= 1
            if depth == 0:
                tops.append((start, m.end()))
        else:
            if depth == 0:
                start = m.start()
            depth += 1
    seen, cut, sigs, drops = 0, None, set(), []
    for k, (a, b) in enumerate(tops):
        seg = t[a:b]
        leaves = [x[2] for x in _leaf_texts(seg)]
        first = next((x for x in leaves if x.strip()), "")
        if "<hp:tbl" in seg:   # 쪽마다 같은 머리(앞 글 3개가 같은 틀 표)가 되풀이되면 첫 쪽 틀만 견본, 나머지 쪽은 예시 → 뺌
            body_seg = re.sub(r"<hp:(header|footer|masterPage)\b.*?</hp:\1>", "", seg, flags=re.S)   # 머리말·꼬리말 글은 빼고
            sig = tuple(norm(x[2]) for x in _leaf_texts(body_seg) if norm(x[2]))[:3]
            if len(sig) == 3:
                if sig in sigs and k > 0:
                    drops.append(k)
                    continue
                sigs.add(sig)
        blk = {"kind": "text", "text": first, "inner": [], "pb": bool(re.match(r'<hp:p[^>]*pageBreak="1"', seg))}
        if k > 0 and _attach_page(blk, seen):
            cut = k
            break
        if "<hp:p" not in seg[3:] and first.strip() and split_prefix(first)["marker"]:
            seen += 1
    if cut is not None and cut < 3:
        cut = None
    drops = [k for k in drops if cut is None or k < cut]
    if cut is None and not drops:
        return template
    end = cut if cut is not None else len(tops)
    keep = [k for k in range(end) if k not in set(drops)]
    body = "".join(t[tops[k][0]:tops[k][1]] for k in keep)
    data = dict(data)
    data[secs[0]] = (t[:tops[0][0]] + body + t[tops[-1][1]:]).encode("utf-8")
    path = out_path + ".trim.hwpx"
    hx.save(path, infos, data)
    if cut is not None:
        notes.append(f"양식 뒤쪽 붙임 서식·참고자료 쪽(문단 {len(tops) - cut}개)은 뺌")
    if drops:
        notes.append(f"쪽마다 되풀이되는 같은 머리의 틀 표 {len(drops)}개(예시 쪽)는 빼고 첫 쪽 틀만 견본으로 씀")
    return path


def _fill(template, md, out_path, orig):
    pre = []
    tpl = _trim(template, out_path, pre)
    try:
        r = _fill2(tpl, md, out_path, orig)
    finally:
        if tpl != template:
            _discard(tpl)
    r["notes"] = pre + r["notes"]
    return r


def _replace_safe(src, dst, retries=6):
    """Windows Defender/인덱서 일시 잠금(WinError 32) 대응 안전한 파일 교체."""
    last_err = None
    for i in range(retries):
        try:
            os.replace(src, dst)
            return
        except PermissionError as e:
            last_err = e
            time.sleep(0.05 * (i + 1))
    try:
        shutil.copyfile(src, dst)
        try:
            os.remove(src)
        except OSError:
            pass
    except Exception:
        raise last_err


def _fill2(template, md, out_path, orig):
    prof = analyze(template)
    if not prof["H"] and not prof["Bul"] and _frame_ok(prof, template):
        r = fill_frame(template, md, out_path, list(prof["notes"]), prof)
        if r:
            pr = r.pop("_prof")
            n0 = len(pr["notes"])
            _postprocess(out_path, template, md, pr, orig)
            r["notes"] += pr["notes"][n0:]
            return r
    plan = make_plan(prof, md)
    tmp = out_path + ".work.hwpx"
    r = _arrange(template, prof, plan, tmp)
    _cleanup(tmp)
    _postprocess(tmp, template, md, prof, orig)
    _replace_safe(tmp, out_path)
    return {"ok": True, "out": out_path, "roles": summary(prof), "notes": prof["notes"] + r.get("notes", [])}


def make_base(prof):
    tb = [b for b in prof["blocks"] if b["kind"] == "text" and not b.get("shape")]
    return tb[len(tb) // 2]["pid"] if tb else prof["blocks"][0]["pid"]


def summary(prof):
    G = {g["id"]: g for g in prof["groups"]}
    def gd(gid):
        g = G[gid]
        return {"blocks": g["members"][:6], "n": g["n"], "kind": g["kind"], "pt": g["pt"], "bold": g["bold"], "face": g["face"]}
    return {"front_end": prof["front_end"], "back_start": prof["back_start"],
            "title": {k: v for k, v in (prof.get("title") or {}).items() if k != "hits"},
            "org": prof.get("org"), "sub": prof.get("sub"), "date": prof.get("date"),
            "heads": [gd(g) for g in prof["H"]], "bullets": [gd(g) for g in prof["Bul"]],
            "child": prof["child"], "table": prof["table"], "money_table": prof["money_table"], "attach": prof["attach"],
            "gap_after": prof["after"], "gap_before": prof["before"], "body": prof["body"]}


def main(argv):
    if len(argv) < 3:
        print("쓰는 법: fill <양식.hwpx> <내용.md> <결과.hwpx> [--report]")
        return 2
    md = open(argv[1], encoding="utf-8").read()
    r = fill(argv[0], md, argv[2])
    if "--report" in argv:
        print(json.dumps(r, ensure_ascii=False, indent=1))
    else:
        print("만듦:", r["out"])
        for n in r["notes"]:
            print("  -", n)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
