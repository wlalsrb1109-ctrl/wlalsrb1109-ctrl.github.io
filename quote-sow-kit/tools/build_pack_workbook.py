"""Build the Quote & SOW Pro Pack workbook (Quote-SOW-Pack.xlsx).

Seven sheets: Read me, Setup, Quote, Scope, Change log, Payments, Terms.
Every number the client sees is a formula, so editing one line updates the
quote, the milestone schedule and the late-fee maths together.
"""
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule
from datetime import date

INK = "111827"
INDIGO = "3730A3"
INDIGO_SOFT = "EEF2FF"
PAPER = "F7F6F2"
LINE = "E4E0D6"
BAND = "F4F2EC"
RED = "B42318"
AMBER = "FFE9C7"
GREEN_SOFT = "E6F4EC"

thin = Side(style="thin", color=LINE)
BORDER = Border(left=thin, right=thin, top=thin, bottom=thin)

MONEY = '#,##0.00'
MONEY0 = '#,##0'
DATE = 'yyyy-mm-dd'
PCT = '0.0%'

wb = Workbook()

# ---------------------------------------------------------------- helpers


def title(ws, text, sub=None):
    ws["B2"] = text
    ws["B2"].font = Font(name="Calibri", size=18, bold=True, color=INK)
    if sub:
        ws["B3"] = sub
        ws["B3"].font = Font(name="Calibri", size=10, color="6B7280")


def section(ws, cell, text):
    ws[cell] = text
    ws[cell].font = Font(name="Calibri", size=11, bold=True, color=INDIGO)


def header_row(ws, row, labels, start_col=2):
    for i, label in enumerate(labels):
        c = ws.cell(row=row, column=start_col + i, value=label)
        c.font = Font(name="Calibri", size=9, bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor=INDIGO)
        c.alignment = Alignment(vertical="center", wrap_text=True)
        c.border = BORDER
    ws.row_dimensions[row].height = 30


def label(ws, cell, text):
    ws[cell] = text
    ws[cell].font = Font(name="Calibri", size=10, bold=True, color="4B5563")


def money(ws, cell):
    if isinstance(cell, str):
        cell = ws[cell]
    cell.number_format = MONEY


# ---------------------------------------------------------------- Read me
ws = wb.active
ws.title = "Read me"
ws.sheet_view.showGridLines = False
ws.column_dimensions["A"].width = 3
ws.column_dimensions["B"].width = 30
ws.column_dimensions["C"].width = 24
ws.column_dimensions["D"].width = 62

title(ws, "Quote & SOW Pro Pack", "Version 1.0 · one-time licence · works in Excel, Google Sheets, Numbers and LibreOffice")

r = 5
section(ws, f"B{r}", "What this file is")
r += 1
intro = [
    ("Quote", "The priced offer you send. Line items, discount, tax, total, deposit and balance. Formulas only — type the rate, the rest follows."),
    ("Scope", "The scope register that becomes section 2 of your SOW: what is delivered, what “done” means, who owns it, and what is explicitly out."),
    ("Change log", "Every “can you also just…” gets a number here, with its fee and schedule impact. This is the sheet that ends the argument."),
    ("Payments", "The milestone schedule: percent, amount, trigger, invoice date, due date, paid date, days late and the late fee that follows."),
    ("Terms", "Fourteen payment and scope clauses with the wording to paste. Pick the ones that match the project."),
    ("Setup", "Your business details, currency, tax rate, deposit %, payment days and late-fee rate. Every other sheet reads from here."),
]
for name, desc in intro:
    ws.cell(row=r, column=2, value=name).font = Font(name="Calibri", size=10, bold=True, color=INK)
    c = ws.cell(row=r, column=4, value=desc)
    c.font = Font(name="Calibri", size=10, color="374151")
    c.alignment = Alignment(wrap_text=True, vertical="top")
    ws.row_dimensions[r].height = 30
    r += 1

r += 1
section(ws, f"B{r}", "How to use it — ten minutes")
r += 1
steps = [
    "1. Fill Setup once: your business name, currency, tax rate, default deposit and payment days.",
    "2. Quote: type each line (description, quantity, rate). The total, the deposit and the balance calculate themselves.",
    "3. Scope: write the deliverables with an acceptance test each. Anything not on the list is out ofScope — say so in writing.",
    "4. Payments: set the percentages so the column adds up to 100 %. Enter the invoice date; the due date follows your terms.",
    "5. Change log: when the client asks for something new, add a row before you do the work. Quote it, get a yes, then build it.",
    "6. Print the Quote sheet as PDF (or use the Word quote template) and attach it to the email.",
]
for s in steps:
    c = ws.cell(row=r, column=2, value=s)
    c.font = Font(name="Calibri", size=10, color="374151")
    c.alignment = Alignment(wrap_text=True, vertical="top")
    ws.merge_cells(start_row=r, start_column=2, end_row=r, end_column=4)
    ws.row_dimensions[r].height = 26
    r += 1

r += 1
section(ws, f"B{r}", "Companion files")
r += 1
for f, what in [
    ("Quote-Template.docx", "A sendable quote letter with the same totals and milestone table."),
    ("SOW-Template.docx", "The full statement of work, twelve sections, ready to edit."),
    ("Change-Order-Template.docx", "The one-page change order both sides sign before extra work starts."),
    ("Scope-Change-Playbook.pdf", "The method behind the templates: pricing, milestones, terms, change control, collections."),
    ("Notion-Quote-SOW-Pack.md", "The same system as a Notion import: quotes, scope, change log, payment schedule."),
]:
    ws.cell(row=r, column=2, value=f).font = Font(name="Calibri", size=10, bold=True, color=INK)
    c = ws.cell(row=r, column=4, value=what)
    c.font = Font(name="Calibri", size=10, color="374151")
    c.alignment = Alignment(wrap_text=True, vertical="top")
    ws.row_dimensions[r].height = 24
    r += 1

r += 1
section(ws, f"B{r}", "Licence and limits")
r += 1
c = ws.cell(
    row=r,
    column=2,
    value="Personal licence: use it for your own client work, edit it freely, keep the files forever. "
    "Do not resell, redistribute or publish the templates as your own product. Templates, not legal advice — "
    "for unusual or high-value contracts have a lawyer in your jurisdiction read the wording once.",
)
c.font = Font(name="Calibri", size=9, color="6B7280")
c.alignment = Alignment(wrap_text=True, vertical="top")
ws.merge_cells(start_row=r, start_column=2, end_row=r, end_column=4)
ws.row_dimensions[r].height = 48

# ---------------------------------------------------------------- Setup
ws = wb.create_sheet("Setup")
ws.sheet_view.showGridLines = False
ws.column_dimensions["A"].width = 3
ws.column_dimensions["B"].width = 30
ws.column_dimensions["C"].width = 34
ws.column_dimensions["D"].width = 56

title(ws, "Setup", "Fill this once. Every other sheet reads from these cells.")
pairs = [
    ("Business name", "Studio Nova", "Printed at the top of the quote."),
    ("Your name", "Alex Morgan", "The person who signs."),
    ("Email", "hello@studionova.co", "Where the client replies."),
    ("Address", "24 Kingsland Road, London E2 8AA", "Optional, printed under your name."),
    ("Tax / VAT ID", "", "Leave blank if you are not registered."),
    ("Currency code", "USD", "USD, EUR, GBP, AUD, CAD, SGD, JPY, KRW, INR, AED, CHF, SEK."),
    ("Default tax rate %", 0, "0 for most freelancers. Enter 20 for 20 % VAT."),
    ("Default deposit %", 0.5, "Share of the total invoiced on signing."),
    ("Payment days", 14, "Days from invoice date to the due date."),
    ("Late fee % per month", 1.5, "Set your own. Check what your jurisdiction allows."),
    ("Quote prefix", "QT", "Quote numbers look like QT-2026-001."),
]
r = 5
for name, value, note in pairs:
    label(ws, f"B{r}", name)
    c = ws[f"C{r}"]
    c.value = value
    c.font = Font(name="Calibri", size=10, color=INK)
    c.border = BORDER
    if name == "Default deposit %":
        c.number_format = PCT
    if name == "Default tax rate %":
        c.number_format = '0.0'
    n = ws.cell(row=r, column=4, value=note)
    n.font = Font(name="Calibri", size=9, color="6B7280")
    r += 1

currencies = ["USD", "EUR", "GBP", "AUD", "CAD", "SGD", "JPY", "KRW", "INR", "AED", "CHF", "SEK"]
section(ws, "F4", "Currency list")
for i, code in enumerate(currencies):
    ws.cell(row=5 + i, column=6, value=code).font = Font(name="Calibri", size=9, color="6B7280")

dv = DataValidation(type="list", formula1="=$F$5:$F$16", allow_blank=False)
ws.add_data_validation(dv)
dv.add(ws["C10"])

section(ws, "B18", "Quote numbering")
ws["C18"] = "replace the number on the Quote sheet each time you send a new one"
ws["C18"].font = Font(name="Calibri", size=9, color="6B7280")

# ---------------------------------------------------------------- Quote
ws = wb.create_sheet("Quote")
ws.sheet_view.showGridLines = False
widths = {"A": 3, "B": 38, "C": 30, "D": 8, "E": 10, "F": 13, "G": 14}
for k, v in widths.items():
    ws.column_dimensions[k].width = v

ws["B2"] = "=Setup!C5"
ws["B2"].font = Font(name="Calibri", size=16, bold=True, color=INK)
ws["B3"] = "=Setup!C6&\" · \"&Setup!C7"
ws["B3"].font = Font(name="Calibri", size=9, color="6B7280")

ws["B5"] = "QUOTE"
ws["B5"].font = Font(name="Calibri", size=20, bold=True, color=INDIGO)

for cell, text in (("F5", "Quote no."), ("F6", "Issue date"), ("F7", "Valid until")):
    label(ws, cell, text)
    ws[cell].alignment = Alignment(horizontal="right")
ws["G5"] = "QT-2026-001"
ws["G6"] = date.today()
ws["G7"] = "=G6+30"
for c in ("G6", "G7"):
    ws[c].number_format = DATE

label(ws, "B8", "To")
label(ws, "B9", "Client contact")
label(ws, "B10", "Project")
ws["G8"] = "Northwind Digital Ltd."
ws["G9"] = "Accounts payable · accounts@northwind.co"
ws["G10"] = "Website redesign — phase 1"
for c in ("G8", "G9", "G10"):
    ws[c].font = Font(name="Calibri", size=10, color=INK)
    ws[c].border = BORDER
    ws[c].alignment = Alignment(horizontal="left")

header_row(ws, 12, ["Description", "What is included", "Qty", "Unit", "Rate", "Amount"])
items = [
    ("Discovery and information architecture", "Stakeholder interviews, sitemap, wireframes for 6 templates", 1, "project", 2400),
    ("Visual design", "3 concepts, 2 revision rounds, 6 templates", 1, "project", 3600),
    ("Build and launch", "Responsive build, CMS setup, 2 training sessions", 1, "project", 5200),
    ("Copy support", "Editing of existing copy, up to 8 pages", 8, "page", 150),
]
first = 13
for i in range(12):
    r = first + i
    if i < len(items):
        d, detail, qty, unit, rate = items[i]
        ws.cell(row=r, column=2, value=d)
        ws.cell(row=r, column=3, value=detail)
        ws.cell(row=r, column=4, value=qty)
        ws.cell(row=r, column=5, value=unit)
        ws.cell(row=r, column=6, value=rate)
    ws.cell(row=r, column=7, value=f"=IF(D{r}=\"\",\"\",D{r}*F{r})")
    for col in range(2, 8):
        c = ws.cell(row=r, column=col)
        c.border = BORDER
        c.font = Font(name="Calibri", size=10, color=INK)
        if col in (6, 7):
            money(ws, c)
        if col == 3:
            c.alignment = Alignment(wrap_text=True, vertical="top")
last = first + 11

r = last + 1
label(ws, f"F{r}", "Subtotal")
ws[f"G{r}"] = f"=SUM(G{first}:G{last})"
money(ws, f"G{r}")

r += 1
label(ws, f"F{r}", "Discount")
ws[f"G{r}"] = 0
money(ws, f"G{r}")

r += 1
label(ws, f"F{r}", "Tax rate")
ws[f"G{r}"] = "=Setup!C11/100"
ws[f"G{r}"].number_format = PCT

r += 1
label(ws, f"F{r}", "Tax")
ws[f"G{r}"] = f"=(G{last+1}-G{last+2})*G{last+3}"
money(ws, f"G{r}")

r += 1
label(ws, f"F{r}", "Total")
ws[f"G{r}"] = f"=G{last+1}-G{last+2}+G{last+4}"
money(ws, f"G{r}")
ws[f"F{r}"].font = Font(name="Calibri", size=11, bold=True, color=INK)
ws[f"G{r}"].font = Font(name="Calibri", size=12, bold=True, color=INDIGO)
TOTAL_ROW = r

r += 2
label(ws, f"F{r}", "Deposit")
ws[f"G{r}"] = "=Setup!C12"
ws[f"G{r}"].number_format = PCT

r += 1
label(ws, f"F{r}", "Deposit amount")
ws[f"G{r}"] = f"=G{TOTAL_ROW}*G{TOTAL_ROW+2}"
money(ws, f"G{r}")

r += 1
label(ws, f"F{r}", "Balance on delivery")
ws[f"G{r}"] = f"=G{TOTAL_ROW}-G{TOTAL_ROW+3}"
money(ws, f"G{r}")

r += +3
label(ws, f"B{r}", "Terms")
ws[f"B{r}"].alignment = Alignment(vertical="top")
c = ws.cell(
    row=r,
    column=3,
    value="Quote valid 30 days. Deposit invoice on acceptance, balance on delivery. "
    "Payment due within the days set on Setup. Work outside the list above is quoted separately as a change order. "
    "Two revision rounds are included per deliverable.",
)
c.font = Font(name="Calibri", size=9, color="4B5563")
c.alignment = Alignment(wrap_text=True, vertical="top")
ws.merge_cells(start_row=r, start_column=3, end_row=r + 3, end_column=7)

# ---------------------------------------------------------------- Scope
ws = wb.create_sheet("Scope")
ws.sheet_view.showGridLines = False
for k, v in {"A": 3, "B": 6, "C": 34, "D": 44, "E": 12, "F": 12, "G": 12, "H": 12, "I": 30}.items():
    ws.column_dimensions[k].width = v

title(ws, "Scope register", "Section 2 of your SOW. If it is not here, it is not in scope.")
header_row(ws, 5, ["#", "Deliverable", "What “done” looks like (acceptance test)", "In / Out", "Owner", "Due", "Status", "Notes"])
scope_rows = [
    ("Sitemap and six wireframes", "Client signs off the sitemap; each template has a wireframe reviewed in one call", "In", "Provider", None, "Planned", ""),
    ("Visual design — three concepts", "Three concepts presented; one chosen in writing", "In", "Provider", None, "Planned", ""),
    ("Build — six templates", "Staging link passes the agreed checklist on Chrome, Safari and iOS", "In", "Provider", None, "Planned", ""),
    ("CMS setup and training", "Editor can publish a page unaided after one session", "In", "Provider", None, "Planned", ""),
    ("Copywriting for new pages", "Not included — editing existing copy only", "Out", "—", None, "Excluded", "Quoted separately at 150 per page"),
    ("Logo or brand refresh", "Not included", "Out", "—", None, "Excluded", ""),
    ("Hosting and domain costs", "Paid by the client directly", "Out", "Client", None, "Excluded", ""),
    ("Content population beyond 8 pages", "Client supplies content; extra pages are a change order", "Out", "Client", None, "Excluded", ""),
]
for i in range(30):
    r = 6 + i
    ws.cell(row=r, column=2, value=i + 1)
    if i < len(scope_rows):
        d, done, inc, owner, due, status, note = scope_rows[i]
        ws.cell(row=r, column=3, value=d)
        ws.cell(row=r, column=4, value=done)
        ws.cell(row=r, column=5, value=inc)
        ws.cell(row=r, column=6, value=owner)
        if due:
            ws.cell(row=r, column=7, value=due)
        ws.cell(row=r, column=8, value=status)
        ws.cell(row=r, column=9, value=note)
    for col in range(2, 10):
        c = ws.cell(row=r, column=col)
        c.border = BORDER
        c.font = Font(name="Calibri", size=9, color=INK)
        c.alignment = Alignment(wrap_text=True, vertical="top")
    ws.row_dimensions[r].height = 28
    ws.cell(row=r, column=7).number_format = DATE

dv_in = DataValidation(type="list", formula1='"In,Out"', allow_blank=True)
dv_owner = DataValidation(type="list", formula1='"Provider,Client,Shared,—"', allow_blank=True)
dv_status = DataValidation(type="list", formula1='"Planned,In progress,In review,Approved,Excluded"', allow_blank=True)
for dv_ in (dv_in, dv_owner, dv_status):
    ws.add_data_validation(dv_)
dv_in.add(f"E6:E35")
dv_owner.add(f"F6:F35")
dv_status.add(f"H6:H35")

ws.conditional_formatting.add(
    "E6:E35", FormulaRule(formula=['$E6="Out"'], fill=PatternFill("solid", fgColor=AMBER))
)

# ---------------------------------------------------------------- Change log
ws = wb.create_sheet("Change log")
ws.sheet_view.showGridLines = False
for k, v in {"A": 3, "B": 7, "C": 13, "D": 14, "E": 36, "F": 30, "G": 13, "H": 9, "I": 14, "J": 12, "K": 26}.items():
    ws.column_dimensions[k].width = v

title(ws, "Change log", "Every change gets a number, a price and a date before anyone builds it.")
header_row(ws, 5, ["CR #", "Date requested", "Requested by", "What changed", "Why", "Fee impact", "Days impact", "Status", "Approved on", "Notes"])
cr_rows = [
    ("CR-001", None, "Client", "Add a seventh template (careers page)", "New hiring push", 900, 3, "Approved", None, "Added to build, invoice with milestone 2"),
    ("CR-002", None, "Client", "Second round of copy changes on all pages", "Rebrand wording", 640, 2, "Quoted", None, "Quote sent, waiting on yes"),
]
for i in range(25):
    r = 6 + i
    ws.cell(row=r, column=2, value=i + 1)
    if i < len(cr_rows):
        cr, dt, by, what, why, fee, days, status, appr, note = cr_rows[i]
        ws.cell(row=r, column=3, value=dt or date.today())
        ws.cell(row=r, column=4, value=by)
        ws.cell(row=r, column=5, value=what)
        ws.cell(row=r, column=6, value=why)
        ws.cell(row=r, column=7, value=fee)
        ws.cell(row=r, column=8, value=days)
        ws.cell(row=r, column=9, value=status)
        if appr:
            ws.cell(row=r, column=10, value=appr)
        ws.cell(row=r, column=11, value=note)
    for col in range(2, 12):
        c = ws.cell(row=r, column=col)
        c.border = BORDER
        c.font = Font(name="Calibri", size=9, color=INK)
        c.alignment = Alignment(wrap_text=True, vertical="top")
    ws.row_dimensions[r].height = 28
    ws.cell(row=r, column=3).number_format = DATE
    ws.cell(row=r, column=10).number_format = DATE
    money(ws, ws.cell(row=r, column=7))

r = 32
label(ws, "F32", "Approved so far")
ws["G32"] = '=SUMIF($I$6:$I$30,"Approved",$G$6:$G$30)'
ws["G32"].font = Font(name="Calibri", size=11, bold=True, color=INDIGO)
money(ws, "G32")
label(ws, "F33", "Waiting on a yes")
ws["G33"] = '=SUMIF($I$6:$I$30,"Quoted",$G$6:$G$30)'
money(ws, "G33")

dv_cr = DataValidation(type="list", formula1='"Quoted,Approved,Declined,Invoiced,Paid"', allow_blank=True)
ws.add_data_validation(dv_cr)
dv_cr.add("I6:I30")
ws.conditional_formatting.add(
    "I6:I30", FormulaRule(formula=['$I6="Approved"'], fill=PatternFill("solid", fgColor=GREEN_SOFT))
)

# ---------------------------------------------------------------- Payments
ws = wb.create_sheet("Payments")
ws.sheet_view.showGridLines = False
for k, v in {"A": 3, "B": 6, "C": 30, "D": 9, "E": 14, "F": 26, "G": 13, "H": 13, "I": 13, "J": 12, "K": 11, "L": 12}.items():
    ws.column_dimensions[k].width = v

title(ws, "Payment schedule", "Percentages must add up to 100 %. Amounts follow the Quote total.")
header_row(ws, 5, ["#", "Milestone", "%", "Amount", "Trigger", "Invoice date", "Due date", "Paid date", "Status", "Days late", "Late fee"])
milestones = [
    ("Deposit — work starts", 0.5, "Signed quote and deposit received", None),
    ("Design approved", 0.25, "Written approval of the visual concept", None),
    ("Launch and handover", 0.25, "Staging approved, training done, files handed over", None),
]
for i in range(8):
    r = 6 + i
    ws.cell(row=r, column=2, value=i + 1)
    if i < len(milestones):
        name, pct, trigger, inv = milestones[i]
        ws.cell(row=r, column=3, value=name)
        ws.cell(row=r, column=4, value=pct)
        ws.cell(row=r, column=6, value=trigger)
        if inv:
            ws.cell(row=r, column=7, value=inv)
    ws.cell(row=r, column=5, value=f'=IF($D{r}="","",$D{r}*Quote!$G${TOTAL_ROW})')
    ws.cell(row=r, column=8, value=f'=IF($G{r}="","",$G{r}+Setup!$C$13)')
    ws.cell(row=r, column=11, value=f'=IF($E{r}="","",IF($I{r}<>"",0,MAX(0,TODAY()-$H{r})))')
    ws.cell(
        row=r,
        column=12,
        value=f'=IF(OR($E{r}="",$K{r}=""),"",ROUND($E{r}*Setup!$C$14/100/30*$K{r},2))',
    )
    for col in range(2, 13):
        c = ws.cell(row=r, column=col)
        c.border = BORDER
        c.font = Font(name="Calibri", size=9, color=INK)
        c.alignment = Alignment(wrap_text=True, vertical="top")
    ws.row_dimensions[r].height = 30
    ws.cell(row=r, column=4).number_format = PCT
    money(ws, ws.cell(row=r, column=5))
    for col in (7, 8, 9):
        ws.cell(row=r, column=col).number_format = DATE
    money(ws, ws.cell(row=r, column=12))

r = 14
label(ws, "C14", "Allocated")
ws["D14"] = "=SUM(D6:D13)"
ws["D14"].number_format = PCT
ws["D14"].font = Font(name="Calibri", size=11, bold=True, color=INK)
label(ws, "C15", "Scheduled value")
ws["E15"] = "=SUM(E6:E13)"
money(ws, "E15")
ws["E15"].font = Font(name="Calibri", size=11, bold=True, color=INDIGO)
label(ws, "C16", "Quote total")
ws["E16"] = f"=Quote!G{TOTAL_ROW}"
money(ws, "E16")
label(ws, "C17", "Check")
ws["E17"] = '=IF(ROUND(D14,4)=1,"100 % allocated","Fix: the percentages must add up to 100 %")'
ws["E17"].font = Font(name="Calibri", size=10, bold=True, color=RED)
ws.conditional_formatting.add(
    "E17", FormulaRule(formula=['ROUND($D$14,4)<>1'], fill=PatternFill("solid", fgColor=AMBER))
)

# ---------------------------------------------------------------- Terms
ws = wb.create_sheet("Terms")
ws.sheet_view.showGridLines = False
for k, v in {"A": 3, "B": 26, "C": 42, "D": 78}.items():
    ws.column_dimensions[k].width = v

title(ws, "Payment and scope clauses", "Paste the wording into your quote, SOW or contract. Edit to fit your jurisdiction.")
header_row(ws, 5, ["Clause", "Use it when", "Wording"])
clauses = [
    ("Deposit", "Fixed-price work over one week", "A non-refundable deposit of 50 % of the project fee is due on acceptance of this quote. Work starts when the deposit clears."),
    ("Balance on delivery", "Delivery of final files", "The balance is due on delivery of the final files and before transfer of full intellectual property."),
    ("Payment terms", "Every invoice", "Invoices are payable within 14 days of the invoice date, by bank transfer to the account shown on the invoice."),
    ("Late payment interest", "Clients who pay late", "Overdue amounts carry interest of 1.5 % per month, calculated daily from the due date until payment, together with any recovery costs."),
    ("Suspension for non-payment", "Long projects", "If an invoice remains unpaid 14 days after its due date, the provider may suspend work and the delivery dates move by the length of the suspension."),
    ("Expenses", "Travel, licences, stock, hosting", "Third-party costs are billed at cost with receipts, or pre-approved in writing. Recurring costs such as hosting are paid by the client directly."),
    ("Revisions", "Design and content work", "Two rounds of revisions are included per deliverable. Further rounds are billed at the hourly rate in section 4 and scheduled after the current milestone."),
    ("Change control", "Any project with a fixed scope", "Any change to the deliverables, schedule or assumptions in this document is a change order. Work on a change starts only after the change order is signed and any additional fee is agreed."),
    ("Kill fee", "Projects that can be cancelled", "If the client cancels, the deposit is not refunded and work completed to the date of cancellation is invoiced at the rates in this document, including any third-party costs already committed."),
    ("Acceptance window", "Delivery of a review draft", "The client has 7 days from delivery of a review draft to give feedback or approve it. If no feedback arrives in that window, the draft is deemed approved and the milestone is due."),
    ("IP transfer", "Any creative or code deliverable", "Full ownership of the final deliverables transfers to the client on payment in full. Working files, pre-existing tools, libraries and know-how remain the provider's."),
    ("Portfolio rights", "Showing your work", "The provider may show the work in its portfolio and case studies unless the client asks otherwise in writing before the project starts."),
    ("Confidentiality", "Sensitive client data", "Each party keeps the other's non-public information confidential, uses it only to perform this agreement, and returns or deletes it on request."),
    ("Governing law", "Disagreements", "This agreement is governed by the laws of [jurisdiction], and the courts of [jurisdiction] have exclusive jurisdiction over any dispute."),
]
for i, (name, when, wording) in enumerate(clauses):
    r = 6 + i
    ws.cell(row=r, column=2, value=name).font = Font(name="Calibri", size=10, bold=True, color=INK)
    c3 = ws.cell(row=r, column=3, value=when)
    c3.font = Font(name="Calibri", size=9, color="4B5563")
    c4 = ws.cell(row=r, column=4, value=wording)
    c4.font = Font(name="Calibri", size=9, color=INK)
    for col in (2, 3, 4):
        c = ws.cell(row=r, column=col)
        c.border = BORDER
        c.alignment = Alignment(wrap_text=True, vertical="top")
    ws.row_dimensions[r].height = 42

for sheet in wb.worksheets:
    sheet.sheet_properties.tabColor = INDIGO
    sheet.page_setup.orientation = "landscape"
    sheet.print_options.horizontalCentered = True

out = "pro-bundle/Quote-SOW-Pack.xlsx"
wb.save(out)
print("wrote", out, "sheets:", [s.title for s in wb.worksheets])
