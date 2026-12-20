# Test helper: fills a confirmation template the way a designer or bidder would in Excel (openpyxl rewrites the file
# with shared strings and deflate, like Excel does). Usage: fill_cf.py in.xlsx out.xlsx mode
#   q        every quantity filled with its drawing number
#   q-nodwg  one quantity left without a drawing number
#   p        every price filled, with the quotation details
#   p2       a second quotation at double the price
import json, sys
import openpyxl
src, dst, mode = sys.argv[1:4]
wb = openpyxl.load_workbook(src)
meta = next(ws for ws in wb.worksheets if ws["A1"].value == "FP-CF")
M = json.loads(meta["B1"].value)
ws = wb[M["sheet"]]
C, H = M["cols"], M["head"]
assert ws.protection.sheet, "the template sheet must be protected"
n = 0
for r in range(M["r0"], M["r1"] + 1):
    if not ws[f'{C["key"]}{r}'].value:
        continue
    n += 1
    if mode.startswith("q"):
        ws[f'{C["q"]}{r}'] = 12.5 if n % 2 else 3
        ws[f'{C["dwg"]}{r}'] = None if (mode == "q-nodwg" and n == 2) else f"A-{100 + n}"
        ws[f'{C["rev"]}{r}'] = "R1"
    else:
        ws[f'{C["p"]}{r}'] = 200 if mode == "p2" else 100
        ws[f'{C["brand"]}{r}'] = "Brand X"
if mode.startswith("q"):
    ws[H["by"]] = "مكتب التصميم"
    ws[H["eng"]] = "م. أحمد"
else:
    ws[H["by"]] = "مقاول ب" if mode == "p2" else "مقاول أ"
    ws[H["ref"]] = "Q-2" if mode == "p2" else "Q-1"
    ws[H["at"]] = "2026-12-01"
    ws[H["valid"]] = 90
wb.save(dst)
print(n)
