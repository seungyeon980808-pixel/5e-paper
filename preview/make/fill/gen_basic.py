"""학교 계획안 → 한글(hwpx). 쓰는 법: python gen.py 내용.md 결과.hwpx
내용.md 꼴은 SKILL.md(또는 지시문)를 본다. 이 파일은 고치지 않는다(5E_공문서 양식)."""
import re, sys, zipfile
NS = ('xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" '
      'xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head"')
FONTS = ["휴먼명조", "HY헤드라인M", "맑은 고딕"]
LANGS = ["HANGUL", "LATIN", "HANJA", "JAPANESE", "OTHER", "SYMBOL", "USER"]
# 테두리·채움: 이름 -> (왼, 오, 위, 아래, 채움색)   선 = (종류, 굵기mm, 색) 또는 None
L1 = ("SOLID", "0.12", "#000000")
BF = {"none": (None, None, None, None, None),
      "cell": (L1, L1, L1, L1, None),
      "head": (L1, L1, L1, ("DOUBLE_SLIM", "0.5", "#000000"), "#E7EEF8"),
      "chno": (("SOLID", "0.12", "#1F6FB2"),) * 4 + ("#1F6FB2",),
      "chnm": (("SOLID", "0.12", "#9DB4D6"),) * 4 + ("#EEF3FA",),
      "scno": (("SOLID", "0.12", "#1F3864"),) * 4 + ("#1F3864",),
      "scnm": (None, None, None, ("SOLID", "0.4", "#1F3864"), None),
      "title": (None, None, ("SOLID", "1.0", "#1F6FB2"), ("SOLID", "0.7", "#000000"), None)}
# 글자: 이름 -> (크기pt, 글꼴번호, 굵게, 색)
CP = {"body": (14, 0, 0, "#000000"), "title": (22, 1, 0, "#000000"), "org": (13, 0, 0, "#000000"),
      "chno": (16, 1, 0, "#FFFFFF"), "chnm": (18, 1, 0, "#000000"), "scno": (14, 1, 0, "#FFFFFF"),
      "scnm": (15, 1, 0, "#000000"), "th": (12, 2, 1, "#000000"), "td": (12, 2, 0, "#000000"),
      "note": (12.5, 2, 0, "#000000"), "gap": (6, 0, 0, "#000000"), "att": (14, 0, 1, "#000000")}
# 문단: 이름 -> (정렬, 줄간격%, 왼쪽, 들여(음수=내어), 위, 아래, 다음과함께)   단위 HWPUNIT(1pt=100)
PP = {"body": ("JUSTIFY", 160, 0, 0, 0, 0, 0), "center": ("CENTER", 130, 0, 0, 0, 0, 0),
      "right": ("RIGHT", 160, 0, 0, 0, 600, 0), "box": ("JUSTIFY", 130, 0, 0, 900, 300, 1),
      "big": ("JUSTIFY", 160, 0, -2600, 0, 0, 0), "item": ("JUSTIFY", 160, 1400, -1500, 0, 0, 0),
      "sub": ("JUSTIFY", 160, 3000, -1300, 0, 0, 0), "note": ("JUSTIFY", 150, 2900, -1500, 0, 0, 0),
      "cellc": ("CENTER", 130, 0, 0, 0, 0, 0), "celll": ("LEFT", 130, 0, 0, 0, 0, 0),
      "gap": ("JUSTIFY", 100, 0, 0, 0, 0, 0), "tbl": ("CENTER", 100, 0, 0, 200, 300, 0)}
ib = {k: i + 1 for i, k in enumerate(BF)}
ic = {k: i for i, k in enumerate(CP)}
ip = {k: i for i, k in enumerate(PP)}


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def header():
    fonts = "".join(f'<hh:fontface lang="{l}" fontCnt="{len(FONTS)}">' + "".join(
        f'<hh:font id="{i}" face="{f}" type="TTF" isEmbedded="0"/>' for i, f in enumerate(FONTS)) + "</hh:fontface>" for l in LANGS)
    def side(n, v):
        t, w, c = v or ("NONE", "0.1", "#000000")
        return f'<hh:{n}Border type="{t}" width="{w} mm" color="{c}"/>'
    bfs = "".join(f'<hh:borderFill id="{ib[k]}" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0">'
                  '<hh:slash type="NONE" Crooked="0" isCounter="0"/><hh:backSlash type="NONE" Crooked="0" isCounter="0"/>'
                  + side("left", v[0]) + side("right", v[1]) + side("top", v[2]) + side("bottom", v[3])
                  + '<hh:diagonal type="SOLID" width="0.1 mm" color="#000000"/>'
                  + (f'<hc:fillBrush><hc:winBrush faceColor="{v[4]}" hatchColor="#000000" alpha="0"/></hc:fillBrush>' if v[4] else "")
                  + "</hh:borderFill>" for k, v in BF.items())
    seven = lambda tag, val: f"<hh:{tag} " + " ".join(f'{l.lower()}="{val}"' for l in LANGS) + "/>"
    cps = "".join(f'<hh:charPr id="{ic[k]}" height="{int(sz * 100)}" textColor="{col}" shadeColor="none" useFontSpace="0" useKerning="0" symMark="NONE" borderFillIDRef="1">'
                  + seven("fontRef", f) + seven("ratio", 100) + seven("spacing", 0) + seven("relSz", 100) + seven("offset", 0)
                  + ("<hh:bold/>" if b else "") + '<hh:underline type="NONE" shape="SOLID" color="#000000"/><hh:strikeout shape="NONE" color="#000000"/>'
                  '<hh:outline type="NONE"/><hh:shadow type="NONE" color="#C0C0C0" offsetX="10" offsetY="10"/></hh:charPr>'
                  for k, (sz, f, b, col) in CP.items())
    def mg(l, i, p, n, ls):
        return (f'<hh:margin><hc:intent value="{i}" unit="HWPUNIT"/><hc:left value="{l}" unit="HWPUNIT"/><hc:right value="0" unit="HWPUNIT"/>'
                f'<hc:prev value="{p}" unit="HWPUNIT"/><hc:next value="{n}" unit="HWPUNIT"/></hh:margin><hh:lineSpacing type="PERCENT" value="{ls}" unit="HWPUNIT"/>')
    pps = "".join(f'<hh:paraPr id="{ip[k]}" tabPrIDRef="0" condense="0" fontLineHeight="0" snapToGrid="1" suppressLineNumbers="0" checked="0">'
                  f'<hh:align horizontal="{a}" vertical="BASELINE"/><hh:heading type="NONE" idRef="0" level="0"/>'
                  f'<hh:breakSetting breakLatinWord="KEEP_WORD" breakNonLatinWord="KEEP_WORD" widowOrphan="0" keepWithNext="{kw}" keepLines="0" pageBreakBefore="0" lineWrap="BREAK"/>'
                  '<hh:autoSpacing eAsianEng="0" eAsianNum="0"/>' + mg(l, i, p, n, ls)
                  + '<hh:border borderFillIDRef="1" offsetLeft="0" offsetRight="0" offsetTop="0" offsetBottom="0" connect="0" ignoreMargin="0"/></hh:paraPr>'
                  for k, (a, ls, l, i, p, n, kw) in PP.items())
    return (f'<?xml version="1.0" encoding="UTF-8" standalone="yes" ?><hh:head {NS} version="1.5" secCnt="1">'
            '<hh:beginNum page="1" footnote="1" endnote="1" pic="1" tbl="1" equation="1"/><hh:refList>'
            f'<hh:fontfaces itemCnt="7">{fonts}</hh:fontfaces><hh:borderFills itemCnt="{len(BF)}">{bfs}</hh:borderFills>'
            f'<hh:charProperties itemCnt="{len(CP)}">{cps}</hh:charProperties>'
            '<hh:tabProperties itemCnt="1"><hh:tabPr id="0" autoTabLeft="0" autoTabRight="0"/></hh:tabProperties>'
            f'<hh:paraProperties itemCnt="{len(PP)}">{pps}</hh:paraProperties>'
            '<hh:styles itemCnt="1"><hh:style id="0" type="PARA" name="바탕글" engName="Normal" paraPrIDRef="0" charPrIDRef="0" nextStyleIDRef="0" langID="1042" lockForm="0"/></hh:styles>'
            '</hh:refList><hh:compatibleDocument targetProgram="HWP201X"><hh:layoutCompatibility/></hh:compatibleDocument>'
            '<hh:docOption><hh:linkinfo path="" pageInherit="1" footnoteInherit="0"/></hh:docOption></hh:head>')


W = 48190   # 본문 너비(A4, 좌우 여백 20mm)
TID = [1000]


def para(pp, cp, text="", inner=""):
    t = f"<hp:t>{esc(text)}</hp:t>" if text else ""
    return f'<hp:p id="0" paraPrIDRef="{ip[pp]}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="{ic[cp]}">{inner}{t}</hp:run></hp:p>'


def table(rows, widths, styles, frame="none", h=1600, pad=420):
    """rows: [[(글, 글자, 문단, 테두리), …], …]  widths: 칸 너비(합 = 표 너비)"""
    TID[0] += 1
    out = ""
    for r, row in enumerate(rows):
        out += "<hp:tr>"
        for c, (txt, cp, pp, bf) in enumerate(row):
            ps = "".join(para(pp, cp, ln) for ln in str(txt).split("\n"))
            out += (f'<hp:tc name="" header="{1 if r == 0 and styles == "grid" else 0}" hasMargin="1" protect="0" editable="0" dirty="0" borderFillIDRef="{ib[bf]}">'
                    '<hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">'
                    f'{ps}</hp:subList><hp:cellAddr colAddr="{c}" rowAddr="{r}"/><hp:cellSpan colSpan="1" rowSpan="1"/>'
                    f'<hp:cellSz width="{widths[c]}" height="{h}"/><hp:cellMargin left="340" right="340" top="{pad}" bottom="{pad}"/></hp:tc>')
        out += "</hp:tr>"
    tw = sum(widths)
    return (f'<hp:tbl id="{TID[0]}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" '
            f'repeatHeader="1" rowCnt="{len(rows)}" colCnt="{len(rows[0])}" cellSpacing="0" borderFillIDRef="{ib[frame]}" noAdjust="0">'
            f'<hp:sz width="{tw}" widthRelTo="ABSOLUTE" height="{h * len(rows)}" heightRelTo="ABSOLUTE" protect="0"/>'
            '<hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="PARA" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>'
            '<hp:outMargin left="0" right="0" top="0" bottom="0"/><hp:inMargin left="283" right="283" top="200" bottom="200"/>'
            f"{out}</hp:tbl>")


def vis(s):
    return sum(0.55 if ord(ch) < 0x2000 else 1 for ch in s)


def body(md):
    meta, out, ch, sc, chname, atts = {}, [], 0, 0, "", []
    lines = md.strip().split("\n")
    i = 0
    while i < len(lines):
        raw = lines[i]; s = re.sub(r"\*\*(.+?)\*\*", r"\1", raw.strip()); i += 1
        if not s or s.startswith("```") or s == "---":
            continue
        m = re.match(r"^(제목|부서)\s*[:：]\s*(.+)$", s)
        if m:
            meta[m.group(1)] = m.group(2); continue
        m = re.match(r"^붙임\s*[:：]?\s*(.+)$", s)
        if m:
            for a in m.group(1).split("<br>"):
                a = re.sub(r"^\d{1,2}[.)]\s*", "", a.strip()).rstrip(". ")
                if a:
                    atts.append(a)
            continue
        if s.startswith("|"):
            rows = [s]
            while i < len(lines):
                k = i
                while k < len(lines) and not lines[k].strip():
                    k += 1
                if k < len(lines) and lines[k].strip().startswith("|"):
                    rows.append(lines[k].strip()); i = k + 1
                else:
                    break
            rows = [[c.strip().replace("<br>", "\n") for c in r.strip("|").split("|")] for r in rows if not re.fullmatch(r"\|?[\s:\-|]+\|?", r)]
            n = max(map(len, rows)); rows = [r + [""] * (n - len(r)) for r in rows]
            ww = [min(max(vis(rows[0][j]) + 1.5, min(max(vis(x) for r in rows for x in r[j].split("\n")), 8) + 2.5, max(vis(x) for r in rows for x in r[j].split("\n")) * 0.6), 22) for j in range(n)]
            wid = [int(W * w / sum(ww)) for w in ww]
            money = any(re.search("금액|단가|수량", c) for c in rows[0])
            longlast = any(len(r[-1]) > 18 for r in rows[1:])
            cells = [[(x, "th", "cellc", "head") for x in rows[0]]] + [
                [(x, "td", "celll" if j == n - 1 and (money or longlast) else "cellc", "cell") for j, x in enumerate(r)] for r in rows[1:]]
            out.append(para("tbl", "td", inner=table(cells, wid, "grid", "none", 2300)))
            continue
        m = re.match(r"^(#{1,6})\s*(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]+\.?|\d+\.)?\s*(.+)$", s)
        if m and len(m.group(1)) == 1:
            ch += 1; sc = 0; chname = m.group(2)
            nm = " ".join(chname) if len(chname) <= 3 and " " not in chname else chname
            out.append(para("box", "body", inner=table([[("ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ"[ch - 1], "chno", "cellc", "chno"), (" " + nm, "chnm", "celll", "chnm")]], [3200, W - 3200], "box", "none", 2900, 200)))
            continue
        if m:
            sc += 1
            out.append(para("box", "body", inner=table([[(str(sc), "scno", "cellc", "scno"), (" " + m.group(2), "scnm", "celll", "scnm")]], [2600, 20000], "box", "none", 2300, 150)))
            continue
        ind = len(raw) - len(raw.lstrip())
        if s.startswith("※"):
            out.append(para("note", "note", "※ " + s.lstrip("※ ").strip())); continue
        m = re.match(r"^(?:[-*•◦❍○]|\d+[.)])\s*(.+)$", s)
        txt = m.group(1) if m else s
        if ind >= 2:
            out.append(para("sub", "body", "- " + txt))
        elif sc == 0 and re.search("목\\s*적|기대\\s*효과|추진\\s*배경|필요성", chname):
            out.append(para("big", "body", "❍ " + txt))
        else:
            out.append(para("item", "body", "◦ " + txt))
    head = [para("center", "title", inner=table([[(meta.get("제목", "○○ 계획(안)"), "title", "cellc", "title")]], [W], "box", "none", 3600, 300)),
            para("right", "org", meta.get("부서", "○○중학교 ○○부"))]
    if atts:
        out.append(para("gap", "gap"))
        if len(atts) == 1:
            out.append(para("body", "att", "붙임  " + atts[0] + ".  끝."))
        for k, a in enumerate(atts if len(atts) > 1 else [], 1):
            out.append(para("body", "att", ("붙임  " if k == 1 else "\u3000\u3000  ") + f"{k}. {a}." + ("  끝." if k == len(atts) else "")))
    elif out:
        out[-1] = out[-1].replace("</hp:t></hp:run></hp:p>", "  끝.</hp:t></hp:run></hp:p>")
    return head + out


SEC = ('<hp:secPr id="" textDirection="HORIZONTAL" spaceColumns="1134" tabStop="8000" tabStopVal="4000" tabStopUnit="HWPUNIT" outlineShapeIDRef="0" memoShapeIDRef="0" textVerticalWidthHead="0" masterPageCnt="0">'
       '<hp:grid lineGrid="0" charGrid="0" wonggojiFormat="0"/><hp:startNum pageStartsOn="BOTH" page="0" pic="0" tbl="0" equation="0"/>'
       '<hp:visibility hideFirstHeader="0" hideFirstFooter="0" hideFirstMasterPage="0" border="SHOW_ALL" fill="SHOW_ALL" hideFirstPageNum="0" hideFirstEmptyLine="0" showLineNumber="0"/>'
       '<hp:lineNumberShape restartType="0" countBy="0" distance="0" startNumber="0"/>'
       '<hp:pagePr landscape="WIDELY" width="59528" height="84188" gutterType="LEFT_ONLY"><hp:margin header="2835" footer="2835" gutter="0" left="5669" right="5669" top="4252" bottom="4252"/></hp:pagePr>'
       '</hp:secPr><hp:ctrl><hp:colPr id="" type="NEWSPAPER" layout="LEFT" colCount="1" sameSz="1" sameGap="0"/></hp:ctrl>'
       '<hp:ctrl><hp:pageNum pos="BOTTOM_CENTER" formatType="DIGIT" sideChar="-"/></hp:ctrl>')


def build(md, out):
    ps = body(md)
    ps[0] = ps[0].replace('<hp:run charPrIDRef', '<hp:run charPrIDRef="0">' + SEC + '</hp:run><hp:run charPrIDRef', 1)
    sec = f'<?xml version="1.0" encoding="UTF-8" standalone="yes" ?><hs:sec {NS}>' + "".join(ps) + "</hs:sec>"
    X = '<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>'
    files = [("mimetype", "application/hwp+zip"),
             ("version.xml", X + '<hv:HCFVersion xmlns:hv="http://www.hancom.co.kr/hwpml/2011/version" tagetApplication="WORDPROCESSOR" major="5" minor="1" micro="1" buildNumber="0" os="1" xmlVersion="1.5" application="Hancom Office Hangul" appVersion="12, 0, 0, 0"/>'),
             ("Contents/header.xml", header()), ("Contents/section0.xml", sec),
             ("Contents/content.hpf", X + '<opf:package xmlns:opf="http://www.idpf.org/2007/opf/" version="" unique-identifier="" id=""><opf:metadata><opf:language>ko</opf:language></opf:metadata><opf:manifest>'
              '<opf:item id="header" href="Contents/header.xml" media-type="application/xml"/><opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/></opf:manifest>'
              '<opf:spine><opf:itemref idref="header" linear="yes"/><opf:itemref idref="section0" linear="yes"/></opf:spine></opf:package>'),
             ("META-INF/container.xml", X + '<ocf:container xmlns:ocf="urn:oasis:names:tc:opendocument:xmlns:container"><ocf:rootfiles><ocf:rootfile full-path="Contents/content.hpf" media-type="application/hwpml-package+xml"/></ocf:rootfiles></ocf:container>'),
             ("META-INF/manifest.xml", X + '<odf:manifest xmlns:odf="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"/>')]
    with zipfile.ZipFile(out, "w") as z:
        for name, data in files:
            z.writestr(zipfile.ZipInfo(name), data, zipfile.ZIP_STORED if name == "mimetype" else zipfile.ZIP_DEFLATED)
    return out


if __name__ == "__main__":
    src, out = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else "계획안.hwpx")
    print("만듦:", build(open(src, encoding="utf-8").read(), out))
