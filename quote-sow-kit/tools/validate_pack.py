"""Validate the Pro Pack files before they are zipped or the site claims anything.

Checks the things a buyer would notice: formulas pointing at the right Setup
cells, a milestone schedule that can add to 100 %, the Word templates actually
containing the sections they promise, PDF page counts, and no placeholder junk.
"""
import os
import re
import sys

from docx import Document
import openpyxl
import fitz

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

problems = []
checks = 0


def ok(cond, message):
    global checks
    checks += 1
    if not cond:
        problems.append(message)


# ---------------------------------------------------------------- workbook
wb = openpyxl.load_workbook("pro-bundle/Quote-SOW-Pack.xlsx")
ok(wb.sheetnames == ["Read me", "Setup", "Quote", "Scope", "Change log", "Payments", "Terms"],
   "workbook sheets changed: %s" % wb.sheetnames)

setup = wb["Setup"]
labels = {r: setup.cell(row=r, column=2).value for r in range(5, 16)}
expected = {
    5: "Business name",
    6: "Your name",
    7: "Email",
    8: "Address",
    9: "Tax / VAT ID",
    10: "Currency code",
    11: "Default tax rate %",
    12: "Default deposit %",
    13: "Payment days",
    14: "Late fee % per month",
    15: "Quote prefix",
}
for row, name in expected.items():
    ok(labels.get(row) == name, "Setup row %d should be %r, is %r" % (row, name, labels.get(row)))
ok(setup["C10"].value in ("USD", "EUR", "GBP"), "Setup currency default missing")
ok(setup["C12"].value in (0.5, 0.3, 0.25), "Setup deposit default should be a fraction")

quote = wb["Quote"]
ok(quote["B2"].value == "=Setup!C5", "Quote business name must read Setup!C5")
ok("Setup!C6" in str(quote["B3"].value) and "Setup!C7" in str(quote["B3"].value),
   "Quote contact line must join Setup!C6 and C7")
ok(quote["G27"].value == "=Setup!C11/100", "Quote tax rate must read Setup!C11 (default tax rate)")
ok(quote["G31"].value == "=Setup!C12", "Quote deposit must read Setup!C12 (default deposit)")
# the total row and the rows that must follow it
totals_rows = {r: quote.cell(row=r, column=6).value for r in range(25, 34)}
ok(totals_rows[25] == "Subtotal" and totals_rows[29] == "Total",
   "quote totals block moved: %s" % totals_rows)
ok(quote["G32"].value == "=G29*G31", "deposit amount must be total x deposit percent, got %r" % quote["G32"].value)
ok(quote["G33"].value == "=G29-G32", "balance must be total - deposit, got %r" % quote["G33"].value)
line_formulas = [quote.cell(row=r, column=7).value for r in range(13, 25)]
ok(all(isinstance(v, str) and v.startswith("=IF(D") for v in line_formulas),
   "every line item must calculate amount from qty x rate")

pay = wb["Payments"]
ok(pay["D6"].value == 0.5 and pay["D7"].value == 0.25, "default milestone split should be 50/25/25")
ok(pay["D14"].value == "=SUM(D6:D13)", "allocated percentage must sum the % column")
ok(pay["E6"].value == "=IF($D6=\"\",\"\",$D6*Quote!$G$29)",
   "milestone amount must follow the quote total, got %r" % pay["E6"].value)
ok(pay["H6"].value == "=IF($G6=\"\",\"\",$G6+Setup!$C$13)",
   "due date must add the payment days in Setup!C13")
ok("Setup!$C$14" in str(pay["L6"].value), "late fee must use the rate in Setup!C14")
ok("100 %" in str(pay["E17"].value), "the schedule check cell is missing")

scope = wb["Scope"]
ok(scope["E6"].value in ("In", "Out"), "scope register needs an In/Out column")
ok(scope.max_row >= 30, "scope register should hold at least 30 rows")

log = wb["Change log"]
ok('SUMIF' in str(log["G32"].value), "change log needs an approved-total formula")
ok(log["I6"].value in ("Approved", "Quoted", "Declined"), "change log status must be a dropdown value")

terms = wb["Terms"]
ok(terms.max_row >= 19, "terms sheet should list 14 clauses")
clause_names = [terms.cell(row=r, column=2).value for r in range(6, 20)]
ok(all(clause_names), "every clause row needs a name")
ok("non-refundable" in str(terms["D6"].value).lower(), "deposit clause wording missing")

# ---------------------------------------------------------------- docx
def doc_text(path):
    doc = Document(path)
    parts = [p.text for p in doc.paragraphs]
    for t in doc.tables:
        for row in t.rows:
            for cell in row.cells:
                parts.append(cell.text)
    return "\n".join(parts)


quote_doc = doc_text("pro-bundle/Quote-Template.docx")
for needle in ("QUOTE", "Prepared for", "Payment schedule", "Terms", "Acceptance", "deposit"):
    ok(needle.lower() in quote_doc.lower(), "Quote-Template.docx is missing %r" % needle)
ok("USD" in quote_doc, "Quote-Template.docx should show a currency")

sow = doc_text("pro-bundle/SOW-Template.docx")
for needle in ("STATEMENT OF WORK", "1. Parties", "3. Deliverables and acceptance criteria",
               "4. What is not included", "7. Fees and payment", "8. Revisions and change control",
               "10. Intellectual property", "11. Confidentiality, term and termination", "12. General",
               "Signatures"):
    ok(needle.lower() in sow.lower(), "SOW-Template.docx is missing %r" % needle)

cr = doc_text("pro-bundle/Change-Order-Template.docx")
for needle in ("CHANGE ORDER", "What is changing", "Scope of the change", "Impact", "Effect on the agreement",
               "Approval"):
    ok(needle.lower() in cr.lower(), "Change-Order-Template.docx is missing %r" % needle)

# ---------------------------------------------------------------- pdfs
book = fitz.open("pro-bundle/Scope-Change-Playbook.pdf")
ok(book.page_count >= 24, "the playbook should be at least 24 pages, is %d" % book.page_count)
book_text = "".join(book[i].get_text() for i in range(book.page_count))
ok("Clause library" in book_text and "Email wording" in book_text and "pre-send checklist" in book_text.lower(),
   "the playbook is missing an appendix")
ok("lorem" not in book_text.lower(), "placeholder text in the playbook")

sample = fitz.open("free-sample/Change-Order-Cheat-Sheet.pdf")
ok(sample.page_count == 4, "the free cheat sheet should be 4 pages, is %d" % sample.page_count)
sample_text = "".join(sample[i].get_text() for i in range(sample.page_count))
ok("Change Order" in sample_text, "the free cheat sheet lost its title")

# ---------------------------------------------------------------- listings
for f in ("pro-bundle/listing/product-cover-1280x720.png", "pro-bundle/listing/product-cover-600x600.png"):
    ok(os.path.exists(f) and os.path.getsize(f) > 20000, "missing or empty cover: %s" % f)

listing = open("pro-bundle/listing/product-description.md", encoding="utf-8").read()
ok("$14" in listing, "the listing must state the price")
ok("14 days" in listing, "the listing must state the refund window")
ok("personal" in listing.lower() and "licence" in listing.lower(), "the listing must state the licence")
ok("legal advice" in listing.lower(), "the listing must say it is not legal advice")

notion = open("pro-bundle/Notion-Quote-SOW-Pack.md", encoding="utf-8").read()
for needle in ("## Quotes", "## Scope items", "## Payments", "## Change log", "## Clause library"):
    ok(needle in notion, "Notion pack is missing %s" % needle)

# ---------------------------------------------------------------- report
total = checks + len(problems)
print("%d checks, %d problems" % (checks, len(problems)))
for p in problems:
    print("  ✗", p)
sys.exit(1 if problems else 0)
