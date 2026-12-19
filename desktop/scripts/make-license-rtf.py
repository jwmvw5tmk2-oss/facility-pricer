"""Re-lay out build/license.rtf for the NSIS license page: right to left, coloured
heading with a rule under it, numbered terms with the number in gold and the
term title in green, and wider spacing. The terms text is read from the current
file and kept exactly; only the RTF layout changes.
  python3 desktop/scripts/make-license-rtf.py
"""
import re, pathlib

P = pathlib.Path(__file__).resolve().parents[1] / "build" / "license.rtf"
src = P.read_text(encoding="ascii")
dec = lambda s: re.sub(r"\\u(-?\d+)\?", lambda m: chr(int(m.group(1)) % 65536), s)
enc = lambda s: "".join(c if ord(c) < 128 and c not in "\\{}" else ("\\" + c if c in "\\{}" else f"\\u{ord(c)}?") for c in s)

paras = [p for p in re.split(r"\\par\b", src)]
title, terms = None, []
for p in paras:
    m = re.search(r"\\b (.+?)\\b0\s*$", p.strip())
    t = re.search(r"\s(\d+)\. \\b (.+?)\\b0\s+(.+)$", p.strip(), re.S)
    if t:
        terms.append((t.group(1), dec(t.group(2)), dec(t.group(3)).strip()))
    elif m and title is None and "fs26" in p:
        title = dec(m.group(1))
assert title and len(terms) == 13, (title, len(terms))

hdr = (r"{\rtf1\ansi\ansicpg1256\deff0\deflang1025"
       r"{\fonttbl{\f0\fnil\fcharset178 Tahoma;}}"
       r"{\colortbl;\red27\green70\blue68;\red46\green107\blue104;\red199\green155\blue87;\red51\green51\blue51;\red120\green130\blue125;}"
       r"\viewkind4\uc1" "\n")
out = [hdr]
out.append(r"\pard\rtlpar\qr\sb60\sa60\brdrb\brdrs\brdrw20\brsp80\brdrcf3\rtlch\f0\fs30\cf1\b " + enc(title) + r"\b0\par" "\n")
out.append(r"\pard\rtlpar\qr\sa120\fs8\par" "\n")
for n, head, body in terms:
    out.append(r"\pard\rtlpar\qr\sb80\sa160\sl300\slmult1\rtlch\f0\fs20"
               r"\cf3\b " + n + r".\b0\cf0  \cf2\b " + enc(head) + r"\b0\cf4  " + enc(body) + r"\cf0\par" "\n")
out.append("}\n")
P.write_text("".join(out), encoding="ascii")
print("ok", len(terms))
