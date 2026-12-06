"""AI가 쓴 글(정해진 꼴의 마크다운) → 계획안 양식 arrange 뼈대(JSON).

꼴:
    제목: 2027학년도 과학의 날 행사 운영 계획(안)
    부서: ○○중학교 과학부
    # 목적                ← 큰 장(Ⅰ, Ⅱ …)
    - 항목                ← 큰 장 바로 밑 목록(❍)
    ## 운영 개요          ← 작은 절(1, 2 …)
    - 항목                ← 절 밑 목록(◦)
      - 하위 항목         ← 두 칸 이상 들여 쓴 줄
    ※ 참고 사항
    | 구분 | 일정 | 내용 |   ← 표(첫 줄이 머리 줄, |---| 줄은 무시)
    붙임: 홍보 포스터 1부      ← 여러 개면 줄마다
"""
import json
import re
import sys

ROMAN = "ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ"
BIG = re.compile(r"목\s*적|기대\s*효과|추진\s*배경|필요성")   # 양식에서 ❍를 쓰는 장(나머지는 ◦)
# 계획안 양식(templates/계획안.hwpx)의 블록 번호
T = {"title": "p1", "title_in": "p4", "org": "p7", "gap": "p8",
     "chap": "p9", "chap_no": "p10", "chap_name": "p12",
     "big_item": "p13", "sec": "p31", "sec_no": "p32", "sec_name": "p33",
     "item": "p34", "note": "p77", "table": "p43", "money_table": "p142", "attach": "p200"}


def spaced(name):
    """두·세 글자 장 이름은 양식처럼 띄어 쓴다(목적 → 목 적)."""
    n = name.strip()
    return " ".join(n) if 2 <= len(n) <= 3 and " " not in n else n


def cells(line):
    return [c.strip() for c in line.strip().strip("|").split("|")]


def parse(md):
    meta, body = {}, []
    lines = md.replace("\r\n", "\n").split("\n")
    i = 0
    while i < len(lines):
        raw = lines[i]
        s = raw.strip()
        i += 1
        if not s or s in ("---", "```", "```text", "```markdown"):
            continue
        s = re.sub(r"\*\*(.+?)\*\*", r"\1", s)   # 굵게 표시는 걷는다
        m = re.match(r"^(제목|부서|소속)\s*[:：]\s*(.+)$", s)
        if m:
            meta["org" if m.group(1) != "제목" else "title"] = m.group(2).strip()
            continue
        m = re.match(r"^붙임\s*[:：]?\s*(.+)$", s)
        if m:
            meta.setdefault("attach", []).append(re.sub(r"\s*끝\.?$", "", m.group(1)).strip())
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
        m = re.match(r"^(#{1,6})\s*(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩIVX]+\.?|\d+\.?)?\s*(.+)$", s)
        if m:
            body.append(("chap" if len(m.group(1)) == 1 else "sec", m.group(2).strip()))
            continue
        if s.startswith("※"):
            body.append(("note", s.lstrip("※").strip()))
            continue
        m = re.match(r"^(?:[-*•◦❍○□]|\d+[.)])\s*(.+)$", s)
        indent = len(raw) - len(raw.lstrip(" \t"))
        if m:
            body.append(("sub" if indent >= 2 else "item", m.group(1).strip()))
            continue
        body.append(("item", s))
    return meta, body


def plan(md):
    meta, body = parse(md)
    blocks = [{"from": T["title"], "texts": {T["title_in"]: meta.get("title", "○○○○ 계획(안)")}},
              {"from": T["org"], "text": meta.get("org", "○○중학교 ○○부")}]
    ch = sec = 0
    chap_name = ""
    level = "chap"
    for kind, v in body:
        if kind == "chap":
            ch += 1
            sec = 0
            chap_name = v
            level = "chap"
            blocks.append(T["gap"])
            blocks.append({"from": T["chap"], "texts": {T["chap_no"]: ROMAN[ch - 1] if ch <= 10 else str(ch),
                                                         T["chap_name"]: spaced(v)}, "keep": True})
        elif kind == "sec":
            sec += 1
            level = "sec"
            blocks.append({"from": T["sec"], "texts": {T["sec_no"]: str(sec), T["sec_name"]: v}, "keep": True})
        elif kind == "item":
            if level == "chap" and sec == 0 and BIG.search(chap_name):
                blocks.append({"from": T["big_item"], "text": " ❍ " + v})
            else:
                blocks.append({"from": T["item"], "text": "    ◦" + v})
        elif kind == "sub":
            blocks.append({"from": T["item"], "text": "      - " + v})
        elif kind == "note":
            blocks.append({"from": T["note"], "text": "      ※ " + v})
        elif kind == "table":
            rows = v
            n = max(len(r) for r in rows)
            rows = [r + [""] * (n - len(r)) for r in rows]
            money = any(re.search(r"금액|단가|수량", c) for c in rows[0])
            src = T["money_table"] if money else T["table"]
            spec = {"rows": [[c.replace("<br>", "\n") for c in r] for r in rows]}
            # 칸 너비: 칸마다 가장 긴 줄 글자 수(머리 줄은 덜 무겁게), 너무 좁거나 넓지 않게
            def vis(x):   # 보이는 폭: 한글·기호 1, 영문·숫자·문장부호 0.55
                return sum(0.55 if ord(c) < 0x2000 else 1 for c in x)

            def w(j):
                body = max([vis(x) for r in spec["rows"][1:] for x in r[j].split("\n")] or [1])
                head = vis(spec["rows"][0][j])
                return min(max(body, head) + 1.5, 24)
            spec["widths"] = [round(w(j), 1) for j in range(n)]
            if money:
                spec["align"] = ["c"] + ["r"] * (n - 2) + ["l"] if n >= 3 else None
            blocks.append({"from": src, "table": {k: x for k, x in spec.items() if x}})
    if meta.get("attach"):
        blocks.append(T["gap"])
        a = meta["attach"]
        if len(a) == 1:
            txt = f" 붙임  {a[0]}.  끝." if not a[0].endswith(".") else f" 붙임  {a[0]}  끝."
        else:
            txt = " 붙임  " + "\n       ".join(f"{k}. {x}" + ("." if not x.endswith(".") else "") for k, x in enumerate(a, 1)) + "  끝."
        blocks.append({"from": T["attach"], "text": txt})
    else:   # 붙임이 없으면 마지막 글 줄 끝에 「  끝.」
        for b in reversed(blocks):
            if isinstance(b, dict) and "text" in b and b["from"] not in (T["org"],):
                b["text"] = b["text"].rstrip() + "  끝."
                break
    return {"blocks": blocks}


if __name__ == "__main__":
    print(json.dumps(plan(open(sys.argv[1], encoding="utf-8").read()), ensure_ascii=False, indent=1))
