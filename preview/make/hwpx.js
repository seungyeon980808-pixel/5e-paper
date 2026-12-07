/* 학교 계획안 마크다운 → 한글(hwpx). pkg/gen.py(5E_공문서 양식)를 브라우저용으로 그대로 옮긴 것.
 *   HWPX.build(md)   -> Blob (application/hwp+zip)
 *   HWPX.bytes(md)   -> Uint8Array (zip)
 *   HWPX.xml(md)     -> { header, section }  (대조 검사용)
 *   HWPX.decode(h)   -> 마크다운 (h = "#d=<base64url>" / "d=..." / "<base64url>")
 * 파이썬과 결과가 바이트까지 같도록: 문자열 길이는 코드 포인트로, 공백·숫자는 파이썬 규칙으로,
 * sum()은 파이썬 3.14의 보정 합산(Neumaier)을 그대로 흉내 낸다. 의존성 없음(zip도 직접 씀, 무압축). */
(function (root) {
  "use strict";
  var NS = 'xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" ' +
    'xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head"';
  var FONTS = ["휴먼명조", "HY헤드라인M", "맑은 고딕"];
  var LANGS = ["HANGUL", "LATIN", "HANJA", "JAPANESE", "OTHER", "SYMBOL", "USER"];
  // 테두리·채움: 이름 -> [왼, 오, 위, 아래, 채움색]   선 = [종류, 굵기mm, 색] 또는 null
  var L1 = ["SOLID", "0.12", "#000000"];
  var rep4 = function (v, fill) { return [v, v, v, v, fill]; };
  var BF = [
    ["none", [null, null, null, null, null]],
    ["cell", [L1, L1, L1, L1, null]],
    ["head", [L1, L1, L1, ["DOUBLE_SLIM", "0.5", "#000000"], "#E7EEF8"]],
    ["chno", rep4(["SOLID", "0.12", "#1F6FB2"], "#1F6FB2")],
    ["chnm", rep4(["SOLID", "0.12", "#9DB4D6"], "#EEF3FA")],
    ["scno", rep4(["SOLID", "0.12", "#1F3864"], "#1F3864")],
    ["scnm", [null, null, null, ["SOLID", "0.4", "#1F3864"], null]],
    ["title", [null, null, ["SOLID", "1.0", "#1F6FB2"], ["SOLID", "0.7", "#000000"], null]]];
  // 글자: 이름 -> [크기pt, 글꼴번호, 굵게, 색]
  var CP = [
    ["body", [14, 0, 0, "#000000"]], ["title", [22, 1, 0, "#000000"]], ["org", [13, 0, 0, "#000000"]],
    ["chno", [16, 1, 0, "#FFFFFF"]], ["chnm", [18, 1, 0, "#000000"]], ["scno", [14, 1, 0, "#FFFFFF"]],
    ["scnm", [15, 1, 0, "#000000"]], ["th", [12, 2, 1, "#000000"]], ["td", [12, 2, 0, "#000000"]],
    ["note", [12.5, 2, 0, "#000000"]], ["gap", [6, 0, 0, "#000000"]], ["att", [14, 0, 1, "#000000"]]];
  // 문단: 이름 -> [정렬, 줄간격%, 왼쪽, 들여(음수=내어), 위, 아래, 다음과함께]   단위 HWPUNIT(1pt=100)
  var PP = [
    ["body", ["JUSTIFY", 160, 0, 0, 0, 0, 0]], ["center", ["CENTER", 130, 0, 0, 0, 0, 0]],
    ["right", ["RIGHT", 160, 0, 0, 0, 600, 0]], ["box", ["JUSTIFY", 130, 0, 0, 900, 300, 1]],
    ["big", ["JUSTIFY", 160, 0, -2600, 0, 0, 0]], ["item", ["JUSTIFY", 160, 1400, -1500, 0, 0, 0]],
    ["sub", ["JUSTIFY", 160, 3000, -1300, 0, 0, 0]], ["note", ["JUSTIFY", 150, 2900, -1500, 0, 0, 0]],
    ["cellc", ["CENTER", 130, 0, 0, 0, 0, 0]], ["celll", ["LEFT", 130, 0, 0, 0, 0, 0]],
    ["gap", ["JUSTIFY", 100, 0, 0, 0, 0, 0]], ["tbl", ["CENTER", 100, 0, 0, 200, 300, 0]]];
  var ib = {}, ic = {}, ip = {};
  BF.forEach(function (e, i) { ib[e[0]] = i + 1; });
  CP.forEach(function (e, i) { ic[e[0]] = i; });
  PP.forEach(function (e, i) { ip[e[0]] = i; });
  // 틀(theme)이 쓰는 모양은 build 때마다 여기 덧붙인다(틀 0이면 비어 있어 header가 그대로)
  var XT = { bf: [], cp: [], pp: [], key: {} };
  function resetX() {
    XT.bf.forEach(function (e) { delete ib[e[0]]; }); XT.cp.forEach(function (e) { delete ic[e[0]]; }); XT.pp.forEach(function (e) { delete ip[e[0]]; });
    XT = { bf: [], cp: [], pp: [], key: {} };
  }
  function addBF(v) { var k = "bf" + JSON.stringify(v); if (!XT.key[k]) { XT.key[k] = "x" + k; XT.bf.push([XT.key[k], v]); ib[XT.key[k]] = BF.length + XT.bf.length; } return XT.key[k]; }
  function addCP(v) { var k = "cp" + JSON.stringify(v); if (!XT.key[k]) { XT.key[k] = "x" + k; XT.cp.push([XT.key[k], v]); ic[XT.key[k]] = CP.length + XT.cp.length - 1; } return XT.key[k]; }
  function addPP(v) { var k = "pp" + JSON.stringify(v); if (!XT.key[k]) { XT.key[k] = "x" + k; XT.pp.push([XT.key[k], v]); ip[XT.key[k]] = PP.length + XT.pp.length - 1; } return XT.key[k]; }

  // ── 파이썬 흉내 ─────────────────────────────────────────────
  // str.isspace()와 같은 공백 집합(= 파이썬 re의 \s, str.strip())
  var WSC = "\\t\\n\\x0b\\f\\r \\x1c-\\x1f\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
  var WS = "[" + WSC + "]";
  var isWS = new RegExp("^" + WS + "$", "u");
  function pstrip(s, chars) {   // str.strip([chars])
    var a = Array.from(s), i = 0, j = a.length;
    var hit = chars == null ? function (c) { return isWS.test(c); } : function (c) { return chars.indexOf(c) >= 0; };
    while (i < j && hit(a[i])) i++;
    while (j > i && hit(a[j - 1])) j--;
    return a.slice(i, j).join("");
  }
  function plstrip(s, chars) {
    var a = Array.from(s), i = 0;
    var hit = chars == null ? function (c) { return isWS.test(c); } : function (c) { return chars.indexOf(c) >= 0; };
    while (i < a.length && hit(a[i])) i++;
    return a.slice(i).join("");
  }
  function prstrip(s, chars) {
    var a = Array.from(s), j = a.length;
    while (j > 0 && chars.indexOf(a[j - 1]) >= 0) j--;
    return a.slice(0, j).join("");
  }
  function plen(s) { return Array.from(s).length; }   // len(): 코드 포인트 수
  function R(src, flags) {   // \s, \d, . 를 파이썬 뜻으로 바꿔 만든다(글자 묶음 [...] 안팎 구분)
    var o = "", cls = false;
    for (var k = 0; k < src.length; k++) {
      var c = src[k];
      if (c === "\\") {
        var d = src[k + 1]; k++;
        if (d === "s") o += cls ? WSC : WS;
        else if (d === "d") o += "\\p{Nd}";
        else o += "\\" + d;
      } else if (c === "[" && !cls) { cls = true; o += c; }
      else if (c === "]" && cls) { cls = false; o += c; }
      else if (c === "." && !cls) o += "[^\\n]";
      else o += c;
    }
    return new RegExp(o, (flags || "") + "u");
  }
  // 수: {v, i}  i = 파이썬 int이면 true
  var F = function (v) { return { v: v, i: false }; };
  var I = function (v) { return { v: v, i: true }; };
  function psum(items) {   // 파이썬 3.14 sum(): int 구간 → 첫 float는 그냥 더함 → 이후 Neumaier 보정(정수도)
    var intMode = true, iacc = 0, hi = 0, lo = 0;
    function add(x) { var t = hi + x; if (Math.abs(hi) >= Math.abs(x)) lo += (hi - t) + x; else lo += (x - t) + hi; hi = t; }
    for (var k = 0; k < items.length; k++) {
      var it = items[k];
      if (intMode) { if (it.i) { iacc += it.v; continue; } intMode = false; hi = iacc + it.v; continue; }
      add(it.v);
    }
    if (intMode) return I(iacc);
    if (lo && isFinite(lo)) hi += lo;
    return F(hi);
  }
  function pmax(xs) { var b = xs[0]; for (var k = 1; k < xs.length; k++) if (xs[k].v > b.v) b = xs[k]; return b; }
  function pmin(xs) { var b = xs[0]; for (var k = 1; k < xs.length; k++) if (xs[k].v < b.v) b = xs[k]; return b; }
  function padd(a, b) { return { v: a.v + b.v, i: a.i && b.i }; }
  function pmulF(a, f) { return F(a.v * f); }
  function rpl(s, from, to, all) {   // $ 해석 없는 바꾸기
    if (all) return s.split(from).join(to);
    var k = s.indexOf(from); return k < 0 ? s : s.slice(0, k) + to + s.slice(k + from.length);
  }

  function esc(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

  function header() {
    var fonts = LANGS.map(function (l) {
      return '<hh:fontface lang="' + l + '" fontCnt="' + FONTS.length + '">' + FONTS.map(function (f, i) {
        return '<hh:font id="' + i + '" face="' + f + '" type="TTF" isEmbedded="0"/>'; }).join("") + "</hh:fontface>";
    }).join("");
    function side(n, v) {
      var t = v || ["NONE", "0.1", "#000000"];
      return "<hh:" + n + 'Border type="' + t[0] + '" width="' + t[1] + ' mm" color="' + t[2] + '"/>';
    }
    var bfs = BF.concat(XT.bf).map(function (e) {
      var k = e[0], v = e[1];
      return '<hh:borderFill id="' + ib[k] + '" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0">' +
        '<hh:slash type="NONE" Crooked="0" isCounter="0"/><hh:backSlash type="NONE" Crooked="0" isCounter="0"/>' +
        side("left", v[0]) + side("right", v[1]) + side("top", v[2]) + side("bottom", v[3]) +
        '<hh:diagonal type="SOLID" width="0.1 mm" color="#000000"/>' +
        (v[4] ? '<hc:fillBrush><hc:winBrush faceColor="' + v[4] + '" hatchColor="#000000" alpha="0"/></hc:fillBrush>' : "") +
        "</hh:borderFill>";
    }).join("");
    var seven = function (tag, val) {
      return "<hh:" + tag + " " + LANGS.map(function (l) { return l.toLowerCase() + '="' + val + '"'; }).join(" ") + "/>"; };
    var cps = CP.concat(XT.cp).map(function (e) {
      var k = e[0], sz = e[1][0], f = e[1][1], b = e[1][2], col = e[1][3];
      return '<hh:charPr id="' + ic[k] + '" height="' + Math.trunc(sz * 100) + '" textColor="' + col + '" shadeColor="none" useFontSpace="0" useKerning="0" symMark="NONE" borderFillIDRef="1">' +
        seven("fontRef", f) + seven("ratio", 100) + seven("spacing", 0) + seven("relSz", 100) + seven("offset", 0) +
        (b ? "<hh:bold/>" : "") + '<hh:underline type="NONE" shape="SOLID" color="#000000"/><hh:strikeout shape="NONE" color="#000000"/>' +
        '<hh:outline type="NONE"/><hh:shadow type="NONE" color="#C0C0C0" offsetX="10" offsetY="10"/></hh:charPr>';
    }).join("");
    function mg(l, i, p, n, ls) {
      return '<hh:margin><hc:intent value="' + i + '" unit="HWPUNIT"/><hc:left value="' + l + '" unit="HWPUNIT"/><hc:right value="0" unit="HWPUNIT"/>' +
        '<hc:prev value="' + p + '" unit="HWPUNIT"/><hc:next value="' + n + '" unit="HWPUNIT"/></hh:margin><hh:lineSpacing type="PERCENT" value="' + ls + '" unit="HWPUNIT"/>';
    }
    var pps = PP.concat(XT.pp).map(function (e) {
      var k = e[0], v = e[1];
      return '<hh:paraPr id="' + ip[k] + '" tabPrIDRef="0" condense="0" fontLineHeight="0" snapToGrid="1" suppressLineNumbers="0" checked="0">' +
        '<hh:align horizontal="' + v[0] + '" vertical="BASELINE"/><hh:heading type="NONE" idRef="0" level="0"/>' +
        '<hh:breakSetting breakLatinWord="KEEP_WORD" breakNonLatinWord="KEEP_WORD" widowOrphan="0" keepWithNext="' + v[6] + '" keepLines="0" pageBreakBefore="0" lineWrap="BREAK"/>' +
        '<hh:autoSpacing eAsianEng="0" eAsianNum="0"/>' + mg(v[2], v[3], v[4], v[5], v[1]) +
        '<hh:border borderFillIDRef="1" offsetLeft="0" offsetRight="0" offsetTop="0" offsetBottom="0" connect="0" ignoreMargin="0"/></hh:paraPr>';
    }).join("");
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes" ?><hh:head ' + NS + ' version="1.5" secCnt="1">' +
      '<hh:beginNum page="1" footnote="1" endnote="1" pic="1" tbl="1" equation="1"/><hh:refList>' +
      '<hh:fontfaces itemCnt="7">' + fonts + '</hh:fontfaces><hh:borderFills itemCnt="' + (BF.length + XT.bf.length) + '">' + bfs + "</hh:borderFills>" +
      '<hh:charProperties itemCnt="' + (CP.length + XT.cp.length) + '">' + cps + "</hh:charProperties>" +
      '<hh:tabProperties itemCnt="1"><hh:tabPr id="0" autoTabLeft="0" autoTabRight="0"/></hh:tabProperties>' +
      '<hh:paraProperties itemCnt="' + (PP.length + XT.pp.length) + '">' + pps + "</hh:paraProperties>" +
      '<hh:styles itemCnt="1"><hh:style id="0" type="PARA" name="바탕글" engName="Normal" paraPrIDRef="0" charPrIDRef="0" nextStyleIDRef="0" langID="1042" lockForm="0"/></hh:styles>' +
      '</hh:refList><hh:compatibleDocument targetProgram="HWP201X"><hh:layoutCompatibility/></hh:compatibleDocument>' +
      '<hh:docOption><hh:linkinfo path="" pageInherit="1" footnoteInherit="0"/></hh:docOption></hh:head>';
  }

  var W = 48190;   // 본문 너비(A4, 좌우 여백 20mm)
  var TID = [1000];  // 파이썬은 프로세스 전역. 여기서는 build()마다 1000으로 되돌린다(= gen.py 한 번 실행과 같음)

  function para(pp, cp, text, inner) {
    text = text || ""; inner = inner || "";
    var t = text ? "<hp:t>" + esc(text) + "</hp:t>" : "";
    return '<hp:p id="0" paraPrIDRef="' + ip[pp] + '" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="' + ic[cp] + '">' + inner + t + "</hp:run></hp:p>";
  }

  function table(rows, widths, styles, frame, h, pad) {
    frame = frame || "none"; h = h == null ? 1600 : h; pad = pad == null ? 420 : pad;
    TID[0] += 1;
    var out = "";
    rows.forEach(function (row, r) {
      out += "<hp:tr>";
      row.forEach(function (cell, c) {
        var txt = cell[0], cp = cell[1], pp = cell[2], bf = cell[3];
        var ps = String(txt).split("\n").map(function (ln) { return para(pp, cp, ln); }).join("");
        out += '<hp:tc name="" header="' + (r === 0 && styles === "grid" ? 1 : 0) + '" hasMargin="1" protect="0" editable="0" dirty="0" borderFillIDRef="' + ib[bf] + '">' +
          '<hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">' +
          ps + '</hp:subList><hp:cellAddr colAddr="' + c + '" rowAddr="' + r + '"/><hp:cellSpan colSpan="1" rowSpan="1"/>' +
          '<hp:cellSz width="' + widths[c] + '" height="' + h + '"/><hp:cellMargin left="340" right="340" top="' + pad + '" bottom="' + pad + '"/></hp:tc>';
      });
      out += "</hp:tr>";
    });
    var tw = widths.reduce(function (a, b) { return a + b; }, 0);
    return '<hp:tbl id="' + TID[0] + '" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" ' +
      'repeatHeader="1" rowCnt="' + rows.length + '" colCnt="' + rows[0].length + '" cellSpacing="0" borderFillIDRef="' + ib[frame] + '" noAdjust="0">' +
      '<hp:sz width="' + tw + '" widthRelTo="ABSOLUTE" height="' + (h * rows.length) + '" heightRelTo="ABSOLUTE" protect="0"/>' +
      '<hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="PARA" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>' +
      '<hp:outMargin left="0" right="0" top="0" bottom="0"/><hp:inMargin left="283" right="283" top="200" bottom="200"/>' +
      out + "</hp:tbl>";
  }

  function vis(s) {   // 보이는 폭: 0x2000 아래 0.55, 나머지 1
    return psum(Array.from(s).map(function (ch) { return ch.codePointAt(0) < 0x2000 ? F(0.55) : I(1); }));
  }

  var RX = {
    bold: R("\\*\\*(.+?)\\*\\*", "g"),
    meta: R("^(제목|부서)\\s*[:：]\\s*(.+)$"),
    meta2: R("^(부제|표지슬로건|기관|날짜)\\s*[:：]\\s*(.+)$"),
    att: R("^붙임\\s*[:：]?\\s*(.+)$"),
    attno: R("^\\d{1,2}[.)]\\s*"),
    sep: R("^(?:\\|?[\\s:\\-|]+\\|?)$"),
    money: R("금액|단가|수량"),
    head: R("^(#{1,6})\\s*(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]+\\.?|\\d+\\.)?\\s*(.+)$"),
    bullet: R("^(?:[-*•◦❍○]|\\d+[.)])\\s*(.+)$"),
    purpose: R("목\\s*적|기대\\s*효과|추진\\s*배경|필요성")
  };
  var ROMAN = Array.from("ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ");

  // ── 틀(theme) ────────────────────────────────────────────────
  // 내용·구조는 그대로 두고 제목 칸·장 제목·절 제목·글머리·표 머리만 바꾼다. 틀 0(기본)은 위 코드 그대로.
  function lnv(t, w, c) { return [t, w, c]; }
  function bfv(l, r, t, b, fill) { return addBF([l || null, r || null, t || null, b || null, fill || null]); }
  function cpv(sz, font, bold, col) { return addCP([sz, font, bold ? 1 : 0, col || "#000000"]); }
  function ppv(al, ls, left, ind, prev, next, kw) { return addPP([al, ls, left || 0, ind || 0, prev || 0, next || 0, kw || 0]); }
  function boxv(line, fill) { return bfv(line, line, line, line, fill); }

  function paraR(pp, runs, pb) {
    return '<hp:p id="0" paraPrIDRef="' + ip[pp] + '" styleIDRef="0" pageBreak="' + (pb ? 1 : 0) + '" columnBreak="0" merged="0">' +
      runs.map(function (r) { return '<hp:run charPrIDRef="' + ic[r[0]] + '">' + (r[1] ? "<hp:t>" + esc(r[1]) + "</hp:t>" : "") + "</hp:run>"; }).join("") + "</hp:p>";
  }
  // 합친 칸·줄마다 높이가 다른 표. rows: [{h, cells:[{t|runs, cp, pp, bf, cs, m:[좌,우,위,아래]}]}]
  function tableX(rows, colW) {
    TID[0] += 1;
    var out = "", th = 0, tw = colW.reduce(function (a, b) { return a + b; }, 0);
    rows.forEach(function (row, r) {
      th += row.h; out += "<hp:tr>";
      var c = 0;
      row.cells.forEach(function (cell) {
        var cs = cell.cs || 1, w = 0;
        for (var k = 0; k < cs; k++) w += colW[c + k];
        var mg = cell.m || [340, 340, 0, 0];
        var ps = cell.ps ? cell.ps : cell.runs ? paraR(cell.pp, cell.runs) : String(cell.t || "").split("\n").map(function (ln) { return para(cell.pp, cell.cp, ln); }).join("");
        out += '<hp:tc name="" header="0" hasMargin="1" protect="0" editable="0" dirty="0" borderFillIDRef="' + ib[cell.bf] + '">' +
          '<hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">' +
          ps + '</hp:subList><hp:cellAddr colAddr="' + c + '" rowAddr="' + r + '"/><hp:cellSpan colSpan="' + cs + '" rowSpan="1"/>' +
          '<hp:cellSz width="' + w + '" height="' + row.h + '"/><hp:cellMargin left="' + mg[0] + '" right="' + mg[1] + '" top="' + mg[2] + '" bottom="' + mg[3] + '"/></hp:tc>';
        c += cs;
      });
      out += "</hp:tr>";
    });
    return '<hp:tbl id="' + TID[0] + '" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" ' +
      'repeatHeader="0" rowCnt="' + rows.length + '" colCnt="' + colW.length + '" cellSpacing="0" borderFillIDRef="' + ib.none + '" noAdjust="0">' +
      '<hp:sz width="' + tw + '" widthRelTo="ABSOLUTE" height="' + th + '" heightRelTo="ABSOLUTE" protect="0"/>' +
      '<hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="PARA" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>' +
      '<hp:outMargin left="0" right="0" top="0" bottom="0"/><hp:inMargin left="0" right="0" top="0" bottom="0"/>' + out + "</hp:tbl>";
  }

  // 띠 제목: 위 띠 줄(색칠 칸) + [사이] + 제목 칸(+부제) + [사이] + 아래 띠 줄. 띠는 [끝 비율, 색] 목록
  function titleBand(sp, meta, big) {
    var cuts = {};
    sp.top.concat(sp.bot).forEach(function (s) { cuts[s[0]] = 1; });
    var fr = Object.keys(cuts).map(Number).sort(function (a, b) { return a - b; });
    var colW = [], prev = 0, acc = 0;
    fr.forEach(function (f, k) { var x = k === fr.length - 1 ? W - acc : Math.round(W * f) - acc; colW.push(x); acc += x; prev = f; });
    var tiny = cpv(1, 0, 0), tpp = ppv("CENTER", 100), M0 = [0, 0, 0, 0];
    function band(segs, h) {
      var cells = [], at = 0;
      segs.forEach(function (s) { var e = fr.indexOf(s[0]); cells.push({ t: "", cp: tiny, pp: tpp, bf: bfv(0, 0, 0, 0, s[1]), cs: e - at + 1, m: M0 }); at = e + 1; });
      return { h: h, cells: cells };
    }
    function full(h, cell) { cell.cs = fr.length; return { h: h, cells: [cell] }; }
    var blank = bfv(0, 0, 0, 0, null), fillBF = bfv(0, 0, 0, 0, sp.fill || null);
    var rows = [band(sp.top, sp.bandH)];
    if (sp.gap) rows.push(full(sp.gap, { t: "", cp: tiny, pp: tpp, bf: blank, m: M0 }));
    var title = meta["제목"] != null ? meta["제목"] : "○○ 계획(안)";
    var tcp = cpv(big ? 28 : (sp.size || (vis(title).v > 19 ? 19 : 22)), 1, 0, sp.color), tcpp = ppv("CENTER", 130);
    rows.push(full(big ? sp.titleH * 1.7 | 0 : sp.titleH, { t: title, cp: tcp, pp: tcpp, bf: fillBF, m: [600, 600, big ? 900 : 300, meta["부제"] && sp.sub ? 0 : (big ? 900 : 300)] }));
    if (meta["부제"] && sp.sub) rows.push(full(1500, { t: meta["부제"], cp: cpv(big ? 18 : 15, 1, 0, sp.sub), pp: tcpp, bf: fillBF, m: [600, 600, 0, 300] }));
    if (sp.gap) rows.push(full(sp.gap, { t: "", cp: tiny, pp: tpp, bf: blank, m: M0 }));
    rows.push(band(sp.bot, sp.bandH));
    return tableX(rows, colW);
  }
  // 장·절 제목 상자: [번호 칸, (사이 칸), 이름 칸]
  function headBox(o, label, name) {
    var cells = [{ t: label, cp: o.numCP, pp: "cellc", bf: o.numBF, m: [0, 0, 0, 0] }], colW = [o.numW];
    if (o.gapW) { cells.push({ t: "", cp: "body", pp: "cellc", bf: o.gapBF || bfv(0, 0, 0, 0, null), m: [0, 0, 0, 0] }); colW.push(o.gapW); }
    cells.push({ t: " " + name, cp: o.nameCP, pp: "celll", bf: o.nameBF, m: [340, 340, 0, 0] });
    colW.push(o.nameW || W - colW.reduce(function (a, b) { return a + b; }, 0));
    return para("box", "body", "", tableX([{ h: o.h, cells: cells }], colW));
  }
  // **강조** → 굵게+색 (F틀)
  function emphRuns(txt, cpBody, cpEm) {
    var runs = [], re = /\*\*(.+?)\*\*/g, last = 0, m;
    while ((m = re.exec(txt))) { if (m.index > last) runs.push([cpBody, txt.slice(last, m.index)]); runs.push([cpEm, m[1]]); last = re.lastIndex; }
    if (last < txt.length) runs.push([cpBody, txt.slice(last)]);
    return runs.length ? runs : [[cpBody, txt]];
  }
  // 표: 머리 칸 색·선. open이면 바깥 왼·오른쪽 선 없음
  function tblBF(o, r, c, nr, nc) {
    var inner = o.line || L1, hb = o.headBottom || inner;
    var left = c === 0 ? (o.open ? null : inner) : inner, right = c === nc - 1 ? (o.open ? null : inner) : inner;
    var top = r === 0 ? (o.top || inner) : r === 1 ? hb : inner;
    var bottom = r === 0 ? hb : r === nr - 1 ? (o.bottom || inner) : inner;
    return bfv(left, right, top, bottom, r === 0 ? o.head : null);
  }

  var THEMES = {
    A: { name: "교육청 기본형",
      title: { top: [[0.1417, "#000000"], [1, "#006DDB"]], bot: [[0.1417, "#EA0000"], [1, "#000000"]], bandH: 520, titleH: 3600 },
      chap: function () { return { h: 2900, numW: 3200, gapW: 600, numBF: boxv(L1, "#0077B0"), numCP: "chno", nameBF: boxv(L1, "#ECF5FF"), nameCP: "chnm" }; },
      sect: function () { return { h: 2300, numW: 2600, nameW: 20000, numBF: boxv(lnv("SOLID", "0.12", "#18304B"), "#18304B"), numCP: "scno",
        nameBF: bfv(lnv("SOLID", "0.4", "#333333"), 0, 0, lnv("SOLID", "0.4", "#333333")), nameCP: "scnm" }; },
      bullet: ["❍ ", "❍ ", "- "], tbl: { head: "#DFEAF5", headBottom: lnv("DOUBLE_SLIM", "0.5", "#000000") } },
    B: { name: "청록 띠형",
      title: { top: [[1, "#169C9A"]], bot: [[1, "#169C9A"]], bandH: 760, titleH: 3600, gap: 250, color: "#1F3F8F" },
      chap: function () { var t = lnv("SOLID", "0.4", "#2C7A7F"); return { h: 2700, numW: 3000, gapW: 700, numBF: boxv(t, "#2C7A7F"), numCP: "chno", nameBF: bfv(0, 0, t, t), nameCP: "chnm" }; },
      sect: function () { var t = lnv("SOLID", "0.4", "#2C7A7F"); return { h: 2300, numW: 2600, gapW: 300, nameW: 19700, numBF: boxv(t, "#2C7A7F"), numCP: "scno", nameBF: bfv(0, 0, 0, t), nameCP: "scnm" }; },
      bulletRun: function () { return cpv(11, 0, 0, "#E8AE00"); }, bullet: ["● ", "● ", "- "],
      tbl: { head: "#DDF0EF", top: lnv("SOLID", "0.4", "#2C7A7F"), headBottom: lnv("SOLID", "0.4", "#2C7A7F"), bottom: lnv("SOLID", "0.4", "#2C7A7F") } },
    C: { name: "남색 이중 띠형",
      title: { top: [[0.5, "#203864"], [1, "#BDC7EA"]], bot: [[0.64, "#BDC7EA"], [1, "#203864"]], bandH: 560, titleH: 3400, gap: 300, fill: "#F4F3EE", sub: "#7F6000" },
      chap: function () { return { h: 2700, numW: 2900, gapW: 900, numBF: boxv(lnv("SOLID", "0.12", "#16325C"), "#16325C"), numCP: "chno", nameBF: bfv(0, 0, 0, lnv("SOLID", "0.5", "#2F5597")), nameCP: "chnm" }; },
      sect: function () { return { h: 2300, numW: 2600, gapW: 300, nameW: 19700, numBF: boxv(lnv("SOLID", "0.12", "#16325C"), "#16325C"), numCP: "scno", nameBF: bfv(0, 0, 0, lnv("SOLID", "0.4", "#2F5597")), nameCP: "scnm" }; },
      bullet: ["❍ ", "❍ ", "- "], tbl: { head: "#DCE3F2", headBottom: lnv("DOUBLE_SLIM", "0.5", "#203864") } },
    D: { name: "둥근 탭형",
      title: { top: [[0.19, "#CA56A7"], [1, "#B2B2B2"]], bot: [[0.79, "#B2B2B2"], [1, "#437FC1"]], bandH: 680, titleH: 3800, gap: 700, fill: "#F9F7F1" },
      chap: function () { var b = lnv("SOLID", "0.4", "#3C78C3"); return { h: 2700, numW: 2900, numBF: boxv(b, "#2F6EB5"), numCP: "chno", nameBF: bfv(0, b, b, b), nameCP: "chnm" }; },
      sect: function () { var b = lnv("SOLID", "0.4", "#3C78C3"); return { h: 2300, numW: 2600, gapW: 300, nameW: 19700, numBF: boxv(b, "#3C78C3"), numCP: "scno", nameBF: bfv(0, 0, 0, b), nameCP: "scnm" }; },
      bullet: ["❍ ", "❍ ", "- "],
      tbl: { open: true, head: "#ECF2FA", line: lnv("SOLID", "0.15", "#6182D6"), top: lnv("SOLID", "0.4", "#4279BD"), headBottom: lnv("SOLID", "0.2", "#6182D6"), bottom: lnv("SOLID", "0.4", "#4279BD") } },
    E: { name: "안내문 단정형",
      titleE: true, bullet: ["○ ", "○ ", "- "], tbl: { open: true, head: "#DFE6F7" } },
    F: { name: "보라 강조형", arabic: true, emph: true,
      title: { top: [[0.25, "#FFCC00"], [1, "#BFBFBF"]], bot: [[0.7, "#8C8C8C"], [1, "#9B59B6"]], bandH: 600, titleH: 4000, fill: "#F2F2F2" },
      chap: function () { var g = lnv("SOLID", "0.4", "#808080"); return { h: 2600, numW: 2600, gapW: 500, nameW: 20500, numBF: boxv(lnv("SOLID", "0.12", "#9E5CBF"), "#9E5CBF"), numCP: "chno", nameBF: bfv(g, 0, 0, g), nameCP: "chnm" }; },
      bulletRun: function () { return cpv(12, 0, 0, "#7F3FBF"); }, bullet: ["❖ ", "❖ ", "- "],
      tbl: { head: "#EADCF4", headBottom: lnv("DOUBLE_SLIM", "0.5", "#000000") } }
  };
  THEMES.G = { name: "표지 + 교육청 기본형", base: "A", cover: true };

  function titleBlockT(T, meta, big) {   // 제목 표(부서 줄 빼고)
    if (!T) return table([[[meta["제목"] != null ? meta["제목"] : "○○ 계획(안)", big ? cpv(28, 1, 0) : "title", "cellc", "title"]]], [W], "box", "none", big ? 6000 : 3600, 300);
    if (T.titleE) {
      var bl = lnv("SOLID", "0.5", "#0000FF");
      return tableX([{ h: big ? 5200 : 3000, cells: [{ t: meta["제목"] != null ? meta["제목"] : "○○ 계획(안)", cp: big ? cpv(28, 1, 0) : "title", pp: "cellc", bf: bfv(0, 0, bl, bl), m: [600, 600, 300, 300] }] }], [W]);
    }
    return titleBand(T.title, meta, big);
  }
  function themeHead(T, meta) {
    var org = meta["부서"] != null ? meta["부서"] : "○○중학교 ○○부";
    if (T.titleE) return [para("right", "org", "< " + org + " >"), para("center", "title", "", titleBlockT(T, meta))];
    return [para("center", "title", "", titleBlockT(T, meta)), para("right", "org", org)];
  }
  function themeChap(T, ch, nm) {
    if (T.titleE) return paraR(ppv("JUSTIFY", 160, 0, 0, 900, 300, 1), [[cpv(16, 1, 0), "□ " + nm]]);
    return headBox(T.chap(), T.arabic ? String(ch) : ROMAN[ch - 1], nm);
  }
  function themeSect(T, sc, name) {
    if (T.titleE) return paraR(ppv("JUSTIFY", 160, 600, 0, 400, 100, 1), [["att", sc + ". " + name]]);
    if (!T.sect) return paraR(ppv("JUSTIFY", 160, 600, 0, 500, 100, 1), [[cpv(14, 0, 1, "#7030A0"), "◆ "], ["att", name]]);
    return headBox(T.sect(), String(sc), name);
  }
  function themeItem(T, kind, txt, txtM) {   // kind 0 항목 1 목적류 2 아래 항목
    var pp = ["item", "big", "sub"][kind], mark = T.bullet[kind];
    if (kind === 1) pp = "item";
    var body = T.emph ? emphRuns(txtM, "body", cpv(14, 0, 1, "#7030A0")) : [["body", txt]];
    var lead = T.bulletRun && kind < 2 ? [[T.bulletRun(), mark]] : [["body", mark]];
    return paraR(pp, lead.concat(body));
  }
  function cover(T, meta) {
    var C = function (sz, col) { return cpv(sz, 1, 0, col); };
    return [paraR(ppv("CENTER", 130, 0, 0, 1200, 0, 0), [[C(15, "#595959"), meta["표지슬로건"] || "○○"]]),
      para(ppv("CENTER", 100, 0, 0, 15000, 0, 0), "body", "", titleBlockT(T, meta, true)),
      paraR(ppv("CENTER", 130, 0, 0, 19000, 0, 0), [[C(18), meta["날짜"] || "20○○. ○."]]),
      paraR(ppv("CENTER", 130, 0, 0, 700, 0, 0), [[C(20), meta["기관"] || "○○"]])];
  }

  var LASTMETA = {};
  function body(md, T, wide) {
    var meta = {}, out = [], ch = 0, sc = 0, chname = "", atts = [];
    var lines = pstrip(md).split("\n");
    var i = 0, m;
    while (i < lines.length) {
      var raw = lines[i]; var s = pstrip(raw).replace(RX.bold, "$1"); i += 1;
      if (!s || s.startsWith("```") || s === "---") continue;
      if ((m = RX.meta.exec(s)) || ((T || wide) && (m = RX.meta2.exec(s)))) { meta[m[1]] = m[2]; continue; }
      if ((m = RX.att.exec(s))) {
        m[1].split("<br>").forEach(function (a) {
          a = prstrip(pstrip(a).replace(RX.attno, ""), ". ");
          if (a) atts.push(a);
        });
        continue;
      }
      if (s.startsWith("|")) {
        var rows = [s];
        while (i < lines.length) {
          var k = i;
          while (k < lines.length && !pstrip(lines[k])) k += 1;
          if (k < lines.length && pstrip(lines[k]).startsWith("|")) { rows.push(pstrip(lines[k])); i = k + 1; }
          else break;
        }
        rows = rows.filter(function (r) { return !RX.sep.test(r); }).map(function (r) {
          return pstrip(r, "|").split("|").map(function (c) { return rpl(pstrip(c), "<br>", "\n", true); });
        });
        if (!rows.length) throw new Error("표에 칸 줄이 없습니다(구분선만 있음).");   // 파이썬: max() 빈 목록 오류
        var n = Math.max.apply(null, rows.map(function (r) { return r.length; }));
        rows = rows.map(function (r) { var x = r.slice(); while (x.length < n) x.push(""); return x; });
        var ww = [];
        for (var j = 0; j < n; j++) {
          var vs = [];
          rows.forEach(function (r) { r[j].split("\n").forEach(function (x) { vs.push(vis(x)); }); });
          var mx = pmax(vs);
          ww.push(pmin([pmax([padd(vis(rows[0][j]), F(1.5)), padd(pmin([mx, I(8)]), F(2.5)), pmulF(mx, 0.6)]), I(22)]));
        }
        var tot = psum(ww).v;
        var wid = ww.map(function (w) { return Math.trunc(W * w.v / tot); });
        var money = rows[0].some(function (c) { return RX.money.test(c); });
        var longlast = rows.slice(1).some(function (r) { return plen(r[r.length - 1]) > 18; });
        var cells = [rows[0].map(function (x) { return [x, "th", "cellc", "head"]; })].concat(rows.slice(1).map(function (r) {
          return r.map(function (x, j) { return [x, "td", j === n - 1 && (money || longlast) ? "celll" : "cellc", "cell"]; });
        }));
        if (T) cells.forEach(function (row, r) { row.forEach(function (cell, c) { cell[3] = tblBF(T.tbl, r, c, cells.length, n); }); });
        out.push(para("tbl", "td", "", table(cells, wid, "grid", "none", 2300)));
        continue;
      }
      m = RX.head.exec(s);
      if (m && m[1].length === 1) {
        ch += 1; sc = 0; chname = m[2];
        var nm = plen(chname) <= 3 && chname.indexOf(" ") < 0 ? Array.from(chname).join(" ") : chname;
        if (ch - 1 >= ROMAN.length) throw new Error("큰 제목(#)은 10개까지입니다.");   // 파이썬: IndexError
        if (T) { out.push(themeChap(T, ch, nm)); continue; }
        out.push(para("box", "body", "", table([[[ROMAN[ch - 1], "chno", "cellc", "chno"], [" " + nm, "chnm", "celll", "chnm"]]], [3200, W - 3200], "box", "none", 2900, 200)));
        continue;
      }
      if (m) {
        sc += 1;
        if (T) { out.push(themeSect(T, sc, m[2])); continue; }
        out.push(para("box", "body", "", table([[[String(sc), "scno", "cellc", "scno"], [" " + m[2], "scnm", "celll", "scnm"]]], [2600, 20000], "box", "none", 2300, 150)));
        continue;
      }
      var ind = plen(raw) - plen(plstrip(raw));
      if (s.startsWith("※")) { out.push(para("note", "note", "※ " + pstrip(plstrip(s, "※ ")))); continue; }
      m = RX.bullet.exec(s);
      var txt = m ? m[1] : s;
      if (T) {
        var sm = pstrip(raw), m2 = RX.bullet.exec(sm), txtM = m2 ? m2[1] : sm;
        out.push(themeItem(T, ind >= 2 ? 2 : sc === 0 && RX.purpose.test(chname) ? 1 : 0, txt, txtM));
        continue;
      }
      if (ind >= 2) out.push(para("sub", "body", "- " + txt));
      else if (sc === 0 && RX.purpose.test(chname)) out.push(para("big", "body", "❍ " + txt));
      else out.push(para("item", "body", "◦ " + txt));
    }
    LASTMETA = meta;
    var head = T ? themeHead(T, meta) : [para("center", "title", "", table([[[meta["제목"] != null ? meta["제목"] : "○○ 계획(안)", "title", "cellc", "title"]]], [W], "box", "none", 3600, 300)),
      para("right", "org", meta["부서"] != null ? meta["부서"] : "○○중학교 ○○부")];
    if (atts.length) {
      out.push(para("gap", "gap"));
      if (atts.length === 1) out.push(para("body", "att", "붙임  " + atts[0] + ".  끝."));
      else atts.forEach(function (a, x) {
        var k = x + 1;
        out.push(para("body", "att", (k === 1 ? "붙임  " : "\u3000\u3000  ") + k + ". " + a + "." + (k === atts.length ? "  끝." : "")));
      });
    } else if (out.length) {
      out[out.length - 1] = rpl(out[out.length - 1], "</hp:t></hp:run></hp:p>", "  끝.</hp:t></hp:run></hp:p>", true);
    }
    return head.concat(out);
  }

  var SEC = '<hp:secPr id="" textDirection="HORIZONTAL" spaceColumns="1134" tabStop="8000" tabStopVal="4000" tabStopUnit="HWPUNIT" outlineShapeIDRef="0" memoShapeIDRef="0" textVerticalWidthHead="0" masterPageCnt="0">' +
    '<hp:grid lineGrid="0" charGrid="0" wonggojiFormat="0"/><hp:startNum pageStartsOn="BOTH" page="0" pic="0" tbl="0" equation="0"/>' +
    '<hp:visibility hideFirstHeader="0" hideFirstFooter="0" hideFirstMasterPage="0" border="SHOW_ALL" fill="SHOW_ALL" hideFirstPageNum="0" hideFirstEmptyLine="0" showLineNumber="0"/>' +
    '<hp:lineNumberShape restartType="0" countBy="0" distance="0" startNumber="0"/>' +
    '<hp:pagePr landscape="WIDELY" width="59528" height="84188" gutterType="LEFT_ONLY"><hp:margin header="2835" footer="2835" gutter="0" left="5669" right="5669" top="4252" bottom="4252"/></hp:pagePr>' +
    '</hp:secPr><hp:ctrl><hp:colPr id="" type="NEWSPAPER" layout="LEFT" colCount="1" sameSz="1" sameGap="0"/></hp:ctrl>' +
    '<hp:ctrl><hp:pageNum pos="BOTTOM_CENTER" formatType="DIGIT" sideChar="-"/></hp:ctrl>';
  var X = '<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>';

  // ── 문서 종류(꼴) ─────────────────────────────────────────────
  // 마크다운 맨 위 `종류:` 줄로 고른다. 없거나 「계획안」이면 위 body() 그대로(틀 0 바이트 대조 유지).
  // 가정통신문·공문·보도자료·회의록은 아래 kindBody()가 조판한다. 틀(T)을 주면 제목·표 머리·글머리 색만 바뀐다.
  var KINDS = ["계획안", "가정통신문", "공문", "보도자료", "회의록"];
  var KEYS = {
    가정통신문: ["슬로건", "학교", "부서", "연락처", "제목", "인사말", "날짜", "회신기한", "회신"],
    공문: ["기관", "수신", "경유", "제목"],
    보도자료: ["배포", "보도", "부서", "담당자", "연락처", "제목", "부제"],
    회의록: ["제목", "부서", "회의명", "일시", "장소", "참석자", "불참자", "안건", "결정 사항", "결정사항", "후속 조치", "후속조치", "작성자", "확인자", "날짜"]
  };
  var PRIMARY = { A: "#006DDB", B: "#169C9A", C: "#203864", D: "#3C78C3", E: "#0000FF", F: "#9B59B6" };
  var KIND_RX = R("^\\s*\\**종류\\**\\s*[:：]\\s*\\**([^*\\s]+)\\**\\s*$", "m");
  function kindOf(md) { var m = KIND_RX.exec(md); return m ? m[1] : null; }
  function primaryOf(T) { if (!T) return "#1F3864"; for (var k in THEMES) if (THEMES[k] === T) return PRIMARY[k] || "#1F3864"; return "#1F3864"; }
  var OO = "○○", DATE0 = "20○○. ○. ○.";

  // 줄 → 토막. 값이 빈 「키:」 줄은 다음 키·제목이 나올 때까지 아래 줄을 그 키 값으로 모은다(여러 줄 값).
  function tokens(md, kind) {
    var keys = KEYS[kind], krx = R("^(" + keys.join("|") + ")\\s*[:：]\\s*(.*)$");
    var meta = {}, toks = [], atts = [], open = null;
    var lines = pstrip(md).split("\n"), i = 0, m;
    while (i < lines.length) {
      var raw = lines[i].replace(/\r$/, ""), s0 = pstrip(raw), s = s0.replace(RX.bold, "$1"); i += 1;
      if (!s || s.startsWith("```") || s === "---") continue;
      if (KIND_RX.test(s)) continue;
      if ((m = krx.exec(s))) {
        var k = m[1].replace(" ", ""); k = k === "결정사항" ? "결정 사항" : k === "후속조치" ? "후속 조치" : m[1];
        if (k === "회신") { toks.push({ t: "reply", v: m[2] }); open = null; continue; }
        meta[k] = rpl(m[2], "<br>", "\n", true); open = m[2] ? null : k; continue;
      }
      if ((m = RX.att.exec(s))) {
        m[1].split("<br>").forEach(function (a) { a = prstrip(pstrip(a).replace(RX.attno, ""), ". "); if (a) atts.push(a); });
        continue;
      }
      if (s.startsWith("|")) {
        var rows = [s];
        while (i < lines.length && pstrip(lines[i]).startsWith("|")) { rows.push(pstrip(lines[i])); i += 1; }
        rows = rows.filter(function (r) { return !RX.sep.test(r); }).map(function (r) {
          return pstrip(r, "|").split("|").map(function (c) { return rpl(pstrip(c).replace(RX.bold, "$1"), "<br>", "\n", true); });
        });
        if (rows.length) toks.push({ t: "table", rows: rows });
        open = null; continue;
      }
      var hm = RX.head.exec(s);
      if (hm && /^#/.test(s)) { toks.push({ t: "head", lvl: hm[1].length, txt: pstrip(s.replace(/^#+/, "")) }); open = null; continue; }
      var ind = plen(raw) - plen(plstrip(raw));
      if (open) { meta[open] = (meta[open] ? meta[open] + "\n" : "") + s; continue; }
      if (s.startsWith("※")) { toks.push({ t: "note", txt: "※ " + pstrip(plstrip(s, "※ ")) }); continue; }
      if (s.startsWith(">")) { toks.push({ t: "box", txt: pstrip(plstrip(s, "> ")) }); continue; }
      var bm = /^(?:[-*•◦❍●❖]\s*|○\s+)(.+)$/u.exec(s);
      var bm0 = /^(?:[-*•◦❍●❖]\s*|○\s+)(.+)$/u.exec(s0);
      if (bm) { toks.push({ t: "item", ind: ind, txt: bm[1], txtM: bm0 ? bm0[1] : bm[1], raw: s }); continue; }
      toks.push({ t: "text", ind: ind, txt: s, txtM: s0 });
    }
    return { meta: meta, toks: toks, atts: atts };
  }

  // 칸 높이 어림(rhwp·kordoc은 칸을 늘리지 않으므로 줄 수만큼 잡는다)
  function estH(text, cellW, pt, ls, pad) {
    var usable = Math.max(1000, cellW - 680), n = 0;
    String(text).split("\n").forEach(function (ln) { n += Math.max(1, Math.ceil(vis(ln).v * pt * 100 * 1.04 / usable)); });
    return Math.round(n * pt * ls) + (pad == null ? 700 : pad);
  }
  // 마크다운 표 → 칸 너비 계산은 body()와 같은 방식, 높이는 줄 수로
  function gridTable(rows, T) {
    var n = Math.max.apply(null, rows.map(function (r) { return r.length; }));
    rows = rows.map(function (r) { var x = r.slice(); while (x.length < n) x.push(""); return x; });
    var ww = [];
    for (var j = 0; j < n; j++) {
      var vs = [];
      rows.forEach(function (r) { r[j].split("\n").forEach(function (x) { vs.push(vis(x)); }); });
      var mx = pmax(vs);
      ww.push(pmin([pmax([padd(vis(rows[0][j]), F(1.5)), padd(pmin([mx, I(8)]), F(2.5)), pmulF(mx, 0.6)]), I(22)]).v);
    }
    var tot = ww.reduce(function (a, b) { return a + b; }, 0), wid = ww.map(function (w) { return Math.trunc(W * w / tot); });
    var o = T ? T.tbl : { head: "#E7EEF8", headBottom: lnv("DOUBLE_SLIM", "0.5", "#000000") };
    var tr = rows.map(function (r, ri) {
      var h = 0;
      r.forEach(function (x, j) { h = Math.max(h, estH(x, wid[j], 12, 130, 700)); });
      return { h: Math.max(h, 2000), cells: r.map(function (x, j) {
        return { t: x, cp: ri === 0 ? "th" : "td", pp: ri === 0 || plen(x) <= 18 ? "cellc" : "celll", bf: tblBF(o, ri, j, rows.length, n), m: [340, 340, 200, 200] }; }) };
    });
    return para("tbl", "td", "", tableX(tr, wid));
  }
  function boxPara(txt, T) {
    var f = T ? T.tbl.head : "#F2F2F2";
    return para("tbl", "td", "", tableX([{ h: estH(txt, W, 14, 160, 900), cells: [{ t: txt, cp: cpv(14, 0, 1), pp: "cellc", bf: boxv(L1, f), m: [600, 600, 400, 400] }] }], [W]));
  }
  function plainTitle(title, sz) {
    sz = sz || (vis(title).v > 19 ? 19 : 0);
    return para("center", "title", "", tableX([{ h: estH(title, W, sz || 22, 140, 1200), cells: [{ t: title, cp: sz ? cpv(sz, 1, 0) : "title", pp: "cellc", bf: "title", m: [600, 600, 300, 300] }] }], [W]));
  }
  function spaced(s) { var a = Array.from(s); return a.length === 2 ? a[0] + "　　" + a[1] : a.length === 3 ? a.join(" ") : s; }
  function markRuns(T, mark, txt, sub) {
    var lead = T && T.bulletRun && !sub ? [T.bulletRun(), mark] : ["body", mark];
    return [lead].concat(T && T.emph ? emphRuns(txt, "body", cpv(14, 0, 1, "#7030A0")) : [["body", txt.replace(RX.bold, "$1")]]);
  }
  function attLines(atts, end) {   // 붙임  1. ○○ 1부.\n      2. ○○ 1부.  끝.
    var out = [para("gap", "gap")];
    if (atts.length === 1) out.push(para("body", "att", "붙임  " + atts[0] + "." + (end ? "  끝." : "")));
    else atts.forEach(function (a, x) {
      out.push(para("body", "att", (x === 0 ? "붙임  " : "　　  ") + (x + 1) + ". " + a + "." + (end && x === atts.length - 1 ? "  끝." : "")));
    });
    return out;
  }
  // 공통 본문 토막(가정통신문·보도자료): 제목 #, 항목, 글, 표, 상자, ※
  function flow(toks, T, o) {
    var out = [], sc = 0;
    toks.forEach(function (k) {
      if (k.t === "head") {
        sc += 1;
        if (T) out.push(themeSect(T, sc, k.txt));
        else out.push(paraR(ppv("JUSTIFY", 160, 0, 0, 500, 150, 1), [[cpv(15, 1, 0), o.headMark + k.txt]]));
      } else if (k.t === "table") out.push(gridTable(k.rows, T));
      else if (k.t === "box") out.push(boxPara(k.txt, T));
      else if (k.t === "note") out.push(para("note", "note", k.txt));
      else if (k.t === "item") {
        var sub = k.ind >= 2;
        out.push(paraR(sub ? "sub" : o.itemPP, markRuns(T, sub ? "- " : (T ? T.bullet[0] : o.mark), k.txtM, sub)));
      } else if (k.t === "text") {
        if (o.textAsItem) out.push(paraR(o.itemPP, markRuns(T, T ? T.bullet[0] : o.mark, k.txtM)));
        else out.push(paraR(ppv("JUSTIFY", 170, 0, 1400, 100, 100), T && T.emph ? emphRuns(k.txtM, "body", cpv(14, 0, 1, "#7030A0")) : [["body", k.txt]]));
      }
    });
    return out;
  }

  function kindLetter(P, T) {   // 가정통신문
    var M = P.meta, school = M["학교"] || "○○중학교", out = [];
    var bodyToks = [], reply = null;
    P.toks.forEach(function (k) { if (k.t === "reply") reply = { title: k.v, toks: [] }; else if (reply) reply.toks.push(k); else bodyToks.push(k); });
    out.push(paraR(ppv("CENTER", 130, 0, 0, 0, 300), [[cpv(12, 0, 0, "#595959"), M["슬로건"] || OO]]));
    var f = T ? T.tbl.head : null, line = lnv("SOLID", "0.4", "#000000");
    var hb = bfv(line, line, line, line, f);
    out.push(para("center", "body", "", tableX([{ h: 4200, cells: [
      { t: school, cp: cpv(15, 2, 1, primaryOf(T)), pp: "cellc", bf: bfv(line, L1, line, line), m: [300, 300, 0, 0] },
      { t: "가 정 통 신 문", cp: cpv(26, 1, 0), pp: "cellc", bf: hb, m: [300, 300, 0, 0] },
      { t: "담당 부서: " + (M["부서"] || "○○부") + "\n☎ " + (M["연락처"] || "○○-○○○○-○○○○"), cp: cpv(10.5, 2, 0), pp: "cellc", bf: bfv(L1, line, line, line), m: [300, 300, 0, 0] }] }],
      [12500, W - 12500 - 15500, 15500])));
    var title = M["제목"] || "○○ 안내";
    out.push(T ? para("center", "title", "", titleBlockT(T, { 제목: title })) : paraR(ppv("CENTER", 140, 0, 0, 900, 500), [[cpv(20, 1, 0), title]]));
    out.push(paraR(ppv("JUSTIFY", 170, 0, 1400, 300, 100), [["body", M["인사말"] || "학부모님 안녕하십니까?"]]));
    out = out.concat(flow(bodyToks, T, { mark: "○ ", headMark: "□ ", itemPP: ppv("JUSTIFY", 170, 1400, -1500, 60, 60) }));
    if (P.atts.length) out = out.concat(attLines(P.atts, false));
    out.push(paraR(ppv("CENTER", 130, 0, 0, 1500, 300), [[cpv(15, 0, 0), M["날짜"] || DATE0]]));
    out.push(paraR(ppv("CENTER", 130, 0, 0, 0, 0), [[cpv(22, 1, 0), Array.from(school + "장").join(" ")]]));
    if (reply) {
      // 회신서는 한 칸짜리 표에 담아 쪽 사이에 갈라지지 않게(넘치면 통째로 다음 쪽)
      var rp = [paraR(ppv("CENTER", 130, 0, 0, 0, 500), [[cpv(11, 0, 0, "#7F7F7F"), "- - - - - - - - - - - - - - - - 자 르 는 선 - - - - - - - - - - - - - - - -"]]),
        paraR(ppv("CENTER", 130, 0, 0, 0, 400), [[cpv(18, 1, 0), reply.title || "회신서"]])];
      rp = rp.concat(flow(reply.toks, T, { mark: "○ ", headMark: "□ ", itemPP: ppv("JUSTIFY", 170, 1400, -1500, 60, 60) }));
      rp.push(paraR(ppv("RIGHT", 200, 0, 0, 800, 0), [["body", "(   )학년 (   )반 (   )번 학생 (          )의 학부모        (서명)"]]));
      rp.push(paraR(ppv("CENTER", 160, 0, 0, 300, 0), [["body", "20○○.   .   ."]]));
      rp.push(paraR(ppv("RIGHT", 160, 0, 0, 200, 0), [[cpv(15, 1, 0), school + "장 귀하"]]));
      if (M["회신기한"]) rp.push(para("note", "note", "※ " + M["회신기한"] + "까지 담임 선생님께 제출해 주시기 바랍니다."));
      var rh = 0; rp.forEach(function (x) { rh += x.indexOf("<hp:tbl") >= 0 ? 2200 * ((x.match(/<hp:tr>/g) || []).length) + 600 : 2700; });
      out.push(paraR(ppv("CENTER", 100, 0, 0, 1200, 0), [["body", ""]]));
      out.push(para("tbl", "td", "", tableX([{ h: rh, cells: [{ ps: rp.join(""), cp: "body", pp: "body", bf: "none", m: [0, 0, 0, 0] }] }], [W])));
    }
    return out;
  }

  var GLVL = [R("^\\d+\\.\\s"), R("^[가-힣]\\.\\s"), R("^\\d+\\)\\s"), R("^[가-힣]\\)\\s"), R("^\\(\\d+\\)\\s?"), R("^\\([가-힣]\\)\\s?")];
  function kindGongmun(P, T) {   // 공문(기안문 본문)
    var M = P.meta, out = [], col = T ? primaryOf(T) : "#000000";
    out.push(paraR(ppv("CENTER", 130, 0, 0, 0, 900), [[cpv(20, 1, 0), M["기관"] || OO]]));
    out.push(paraR(ppv("LEFT", 170), [["att", "수신  "], ["body", M["수신"] || "내부결재"]]));
    out.push(paraR(ppv("LEFT", 170), [["att", "(경유)  "], ["body", M["경유"] || ""]]));
    out.push(paraR(ppv("LEFT", 170, 0, 0, 0, 100), [["att", "제목  "], ["body", M["제목"] || "○○○○ 개최"]]));
    out.push(para("gap", "gap", "", tableX([{ h: 150, cells: [{ t: "", cp: cpv(1, 0, 0), pp: "cellc", bf: bfv(0, 0, lnv("SOLID", "0.4", col), 0), m: [0, 0, 0, 0] }] }], [W])));
    var lastLvl = 0;
    P.toks.forEach(function (k) {
      if (k.t === "table") { out.push(gridTable(k.rows, T)); return; }
      if (k.t === "box") { out.push(boxPara(k.txt, T)); return; }
      var txt = k.t === "head" ? k.txt : k.t === "item" ? k.raw : k.txt, lvl = -1;
      if (k.t === "note") { out.push(paraR(ppv("JUSTIFY", 170, (lastLvl + 1) * 1500, 0, 0, 0), [["body", k.txt]])); return; }
      for (var g = 0; g < GLVL.length; g++) if (GLVL[g].test(txt)) { lvl = g; break; }
      if (lvl < 0) lvl = k.t === "item" ? Math.min(lastLvl + 1, 5) : lastLvl;
      else lastLvl = lvl;
      var left = lvl * 1500, hang = k.t === "text" && !GLVL.some(function (r) { return r.test(txt); }) ? 0 : 1500;
      out.push(paraR(ppv("JUSTIFY", 170, left + hang, -hang, 0, 0), [["body", txt]]));
    });
    if (P.atts.length) out = out.concat(attLines(P.atts, true));
    else if (out.length > 5) {
      var j = out.length - 1;
      if (out[j].indexOf("<hp:tbl") >= 0) out.push(para("body", "body", "끝."));
      else out[j] = rpl(out[j], "</hp:t></hp:run></hp:p>", "  끝.</hp:t></hp:run></hp:p>", true);
    }
    return out;
  }

  function kindPress(P, T) {   // 보도자료
    var M = P.meta, out = [], col = T ? primaryOf(T) : "#1F3864";
    var lab = function (t) { return { t: t, cp: cpv(13, 2, 1), pp: "cellc", bf: boxv(L1, "#F2F2F2"), m: [200, 200, 0, 0] }; };
    var val = function (t) { return { t: t, cp: cpv(13, 2, 0), pp: "celll", bf: boxv(L1), m: [400, 300, 0, 0] }; };
    var c1 = 6800, c2 = 15000;
    out.push(para("center", "body", "", tableX([
      { h: 2000, cells: [{ t: "보 도 자 료", cp: cpv(15, 2, 1, "#FFFFFF"), pp: "cellc", bf: boxv(lnv("SOLID", "0.12", col), col), cs: 4, m: [0, 0, 0, 0] }] },
      { h: 2100, cells: [lab("배포 일시"), val(M["배포"] || DATE0 + "(○)"), lab("보도 일시"), val(M["보도"] || "즉시 보도")] },
      { h: 2900, cells: [lab("담당 부서"), val(M["부서"] || "○○중학교 ○○부"), lab("담 당 자"), { t: (M["담당자"] || "○○○ 교사") + "\n☎ " + (M["연락처"] || "○○-○○○○-○○○○"), cp: cpv(12, 2, 0), pp: "celll", bf: boxv(L1), m: [400, 200, 0, 0] }] }],
      [c1, c2, c1, W - 2 * c1 - c2])));
    var title = M["제목"] || "○○중학교, ○○○○ 운영";
    out.push(para("center", "title", "", T ? titleBlockT(T, { 제목: title }) : tableX([{ h: estH(title, W, 22, 140, 1400), cells: [{ t: title, cp: "title", pp: "cellc", bf: "title", m: [600, 600, 300, 300] }] }], [W])));
    if (M["부제"]) out.push(paraR(ppv("CENTER", 150, 0, 0, 200, 500), [[cpv(15, 0, 0, "#333333"), "- " + M["부제"].replace(/^-\s*|\s*-$/g, "") + " -"]]));
    out = out.concat(flow(P.toks, T, { mark: "❍ ", headMark: "■ ", textAsItem: true, itemPP: ppv("JUSTIFY", 170, 1700, -1700, 200, 100) }));
    if (P.atts.length) out = out.concat(attLines(P.atts, false));
    return out;
  }

  function kindMinutes(P, T) {   // 회의록
    var M = P.meta, out = [], o = T ? T.tbl : {}, f = T ? T.tbl.head : "#F2F2F2";
    var title = M["제목"] || "20○○학년도 제○차 ○○위원회 회의록";
    out.push(T ? para("center", "title", "", titleBlockT(T, { 제목: title })) : plainTitle(title));
    out.push(para("right", "org", M["부서"] || "○○중학교 ○○부"));
    // 안건별 협의 내용: # 안건 이름 → [안건 n] 이름, 아래 줄은 - 로
    var ags = [], loose = [];
    P.toks.forEach(function (k) {
      if (k.t === "head") ags.push({ name: k.txt, lines: [] });
      else {
        var t = k.t === "item" ? "- " + k.txt : k.t === "table" ? k.rows.map(function (r) { return r.join(" | "); }).join("\n") : k.txt;
        (ags.length ? ags[ags.length - 1].lines : loose).push(t);
      }
    });
    var agenda = M["안건"] || (ags.length ? ags.map(function (a, x) { return (x + 1) + ". " + a.name; }).join("\n") : "1. ○○○○");
    var talk = loose.concat(ags.map(function (a, x) { return "[안건 " + (x + 1) + "] " + a.name + "\n" + (a.lines.length ? a.lines.join("\n") : "- 논의: ○○○○\n- 결정: ○○○○"); })).join("\n\n")
      || "[안건 1] ○○○○\n- 제안 이유: ○○○○\n- 논의: ○○○○\n- 결정: ○○○○";
    var rows = [["회의명", M["회의명"] || OO], ["일시", M["일시"] || DATE0 + "(○) ○○:○○~○○:○○"], ["장소", M["장소"] || "○○실"],
      ["참석자", M["참석자"] || "○○○, ○○○ (○명)"]];
    if (M["불참자"]) rows.push(["불참자", M["불참자"]]);
    rows.push(["안건", agenda], ["협의 내용", talk], ["결정 사항", M["결정 사항"] || "1. ○○○○"], ["후속 조치", M["후속 조치"] || "- ○○○○(담당: ○○○, 기한: ○. ○.)"]);
    var lw = 8800, edge = lnv("SOLID", "0.4", "#000000");
    out.push(para("tbl", "td", "", tableX(rows.map(function (r, x) {
      var top = x === 0 ? (o.top || edge) : L1, bot = x === rows.length - 1 ? (o.bottom || edge) : L1;
      return { h: Math.max(1900, estH(r[1], W - lw, 13, 150, 800)), cells: [
        { t: spaced(r[0]), cp: cpv(13, 2, 1), pp: "cellc", bf: bfv(o.open ? null : L1, L1, top, bot, f), m: [200, 200, 0, 0] },
        { t: r[1], cp: cpv(13, 2, 0), pp: ppv("LEFT", 150), bf: bfv(L1, o.open ? null : L1, top, bot), m: [500, 400, 300, 300] }] };
    }), [lw, W - lw])));
    if (P.atts.length) out = out.concat(attLines(P.atts, false));
    out.push(paraR(ppv("CENTER", 160, 0, 0, 800, 0), [["body", "위와 같이 회의하였음을 확인합니다."]]));
    out.push(paraR(ppv("CENTER", 160, 0, 0, 500, 0), [["body", M["날짜"] || "20○○.   .   ."]]));
    out.push(paraR(ppv("RIGHT", 180, 0, 0, 600, 0), [["body", "작 성 자:   " + (M["작성자"] || "○○○") + "   (서명)"]]));
    out.push(paraR(ppv("RIGHT", 180, 0, 0, 200, 0), [["body", "확 인 자:   " + (M["확인자"] || "○○○") + "   (서명)"]]));
    return out;
  }

  function kindBody(kind, md, T) {
    var P = tokens(md, kind);
    LASTMETA = P.meta;
    return { 가정통신문: kindLetter, 공문: kindGongmun, 보도자료: kindPress, 회의록: kindMinutes }[kind](P, T);
  }

  function themeOf(opt) {   // {theme: 0|"A".."G", cover: bool} → [틀 객체 또는 null, 표지 여부]
    opt = opt || {};
    var id = opt.theme == null || opt.theme === 0 || opt.theme === "0" ? 0 : String(opt.theme).toUpperCase();
    if (id && !THEMES[id]) throw new Error("없는 틀: " + opt.theme);
    var T = id ? THEMES[id] : null, cov = !!opt.cover;
    if (T && T.base) { cov = true; T = THEMES[T.base]; }
    return [T, cov];
  }
  function xml(md, opt) {
    TID[0] = 1000; resetX();
    var tc = themeOf(opt), T = tc[0], kind = kindOf(String(md));
    if (kind && KINDS.indexOf(kind) < 0) throw new Error("없는 종류: " + kind + " (" + KINDS.join("·") + ")");
    if (kind && kind !== "계획안") {
      var kp = kindBody(kind, String(md), T);
      kp[0] = rpl(kp[0], "<hp:run charPrIDRef", '<hp:run charPrIDRef="0">' + SEC + "</hp:run><hp:run charPrIDRef", false);
      return { header: header(), section: X + "<hs:sec " + NS + ">" + kp.join("") + "</hs:sec>" };
    }
    var ps = body(kind ? String(md).replace(KIND_RX, "") : String(md), T, tc[1]);
    if (tc[1]) {
      ps[0] = rpl(ps[0], 'pageBreak="0"', 'pageBreak="1"', false);
      ps = cover(T, LASTMETA).concat(ps);
    }
    ps[0] = rpl(ps[0], "<hp:run charPrIDRef", '<hp:run charPrIDRef="0">' + SEC + "</hp:run><hp:run charPrIDRef", false);
    return { header: header(), section: X + "<hs:sec " + NS + ">" + ps.join("") + "</hs:sec>" };
  }

  function files(md, opt) {
    var x = xml(md, opt);
    return [["mimetype", "application/hwp+zip"],
      ["version.xml", X + '<hv:HCFVersion xmlns:hv="http://www.hancom.co.kr/hwpml/2011/version" tagetApplication="WORDPROCESSOR" major="5" minor="1" micro="1" buildNumber="0" os="1" xmlVersion="1.5" application="Hancom Office Hangul" appVersion="12, 0, 0, 0"/>'],
      ["Contents/header.xml", x.header], ["Contents/section0.xml", x.section],
      ["Contents/content.hpf", X + '<opf:package xmlns:opf="http://www.idpf.org/2007/opf/" version="" unique-identifier="" id=""><opf:metadata><opf:language>ko</opf:language></opf:metadata><opf:manifest>' +
        '<opf:item id="header" href="Contents/header.xml" media-type="application/xml"/><opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/></opf:manifest>' +
        '<opf:spine><opf:itemref idref="header" linear="yes"/><opf:itemref idref="section0" linear="yes"/></opf:spine></opf:package>'],
      ["META-INF/container.xml", X + '<ocf:container xmlns:ocf="urn:oasis:names:tc:opendocument:xmlns:container"><ocf:rootfiles><ocf:rootfile full-path="Contents/content.hpf" media-type="application/hwpml-package+xml"/></ocf:rootfiles></ocf:container>'],
      ["META-INF/manifest.xml", X + '<odf:manifest xmlns:odf="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"/>']];
  }

  // ── zip(무압축). mimetype이 첫 항목 ────────────────────────
  var CRC = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(entries) {
    var enc = new TextEncoder(), parts = [], cen = [], off = 0;
    var DOSDATE = 33, DOSTIME = 0;   // 1980-01-01 00:00 (파이썬 ZipInfo 기본값)
    function u16(v) { return [v & 0xFF, (v >>> 8) & 0xFF]; }
    function u32(v) { return [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF]; }
    entries.forEach(function (e) {
      var name = enc.encode(e[0]), data = enc.encode(e[1]), crc = crc32(data);
      var lh = [].concat(u32(0x04034b50), u16(20), u16(0), u16(0), u16(DOSTIME), u16(DOSDATE), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0));
      parts.push(new Uint8Array(lh), name, data);
      cen.push(new Uint8Array([].concat(u32(0x02014b50), u16(20), u16(20), u16(0), u16(0), u16(DOSTIME), u16(DOSDATE), u32(crc), u32(data.length), u32(data.length),
        u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(off))), name);
      off += lh.length + name.length + data.length;
    });
    var csz = cen.reduce(function (a, b) { return a + b.length; }, 0);
    var end = new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(entries.length), u16(entries.length), u32(csz), u32(off), u16(0)));
    var all = parts.concat(cen, [end]), size = all.reduce(function (a, b) { return a + b.length; }, 0);
    var res = new Uint8Array(size), p = 0;
    all.forEach(function (b) { res.set(b, p); p += b.length; });
    return res;
  }

  function bytes(md, opt) { return zip(files(md, opt)); }
  function build(md, opt) { return new Blob([bytes(md, opt)], { type: "application/hwp+zip" }); }

  function decode(h) {   // "#d=..." · "?d=..." · "d=..." · 그냥 base64url
    var s = String(h || "").replace(/^[#?]/, ""), d = s;
    if (/(^|&)d=/.test(s)) {
      s.split("&").forEach(function (kv) { if (kv.slice(0, 2) === "d=") d = kv.slice(2); });
    }
    if (d.indexOf("%") >= 0) { try { d = decodeURIComponent(d); } catch (e) { /* 그대로 */ } }
    d = d.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
    while (d.length % 4) d += "=";
    var bin = atob(d), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8").decode(u);
  }
  function encode(md) {   // 반대 방향(미리보기 HTML·시험용)
    var u = new TextEncoder().encode(md), bin = "";
    for (var i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  var LIST = [{ id: 0, name: "기본" }].concat("ABCDEFG".split("").map(function (k) { return { id: k, name: THEMES[k].name }; }));
  root.HWPX = { themes: LIST, kinds: KINDS.slice(), build: build, bytes: bytes, xml: xml, decode: decode, encode: encode, _vis: function (s) { return vis(s).v; } };
})(typeof window !== "undefined" ? window : globalThis);
