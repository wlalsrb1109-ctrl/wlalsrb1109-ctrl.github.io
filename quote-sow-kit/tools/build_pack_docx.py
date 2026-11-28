"""Build the three Word templates in the Quote & SOW Pro Pack.

    pro-bundle/Quote-Template.docx
    pro-bundle/SOW-Template.docx
    pro-bundle/Change-Order-Template.docx

Each file is a real, editable document: A4, Word styles, tables the buyer can
type into, and bracketed placeholders only where their own details belong.
"""
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.section import WD_ORIENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

INK = RGBColor(0x11, 0x18, 0x27)
GRAY = RGBColor(0x4B, 0x55, 0x63)
LIGHT = RGBColor(0x6B, 0x72, 0x80)
INDIGO = RGBColor(0x37, 0x30, 0xA3)
INDIGO_HEX = "3730A3"
BAND_HEX = "F4F2EC"
LINE_HEX = "E4E0D6"


# ---------------------------------------------------------------- helpers
def shade(cell, hexcolor):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hexcolor)
    tcPr.append(shd)


def borders(table, color=LINE_HEX, sz=4, inside=True):
    tbl = table._tbl
    tblPr = tbl.tblPr
    b = OxmlElement("w:tblBorders")
    edges = ["top", "left", "bottom", "right"]
    if inside:
        edges += ["insideH", "insideV"]
    for edge in edges:
        el = OxmlElement(f"w:{edge}")
        el.set(qn("w:val"), "single")
        el.set(qn("w:sz"), str(sz))
        el.set(qn("w:space"), "0")
        el.set(qn("w:color"), color)
        b.append(el)
    tblPr.append(b)


def cell_text(cell, text, bold=False, size=9.5, color=INK, align=None, italic=False):
    cell.text = ""
    p = cell.paragraphs[0]
    run = p.add_run(text)
    run.bold = bold
    run.italic = italic
    run.font.size = Pt(size)
    run.font.color.rgb = color
    run.font.name = "Calibri"
    if align:
        p.alignment = align
    p.paragraph_format.space_before = Pt(1)
    p.paragraph_format.space_after = Pt(1)


def para(doc, text, size=10, color=GRAY, bold=False, italic=False, space_after=6, align=None, style=None):
    p = doc.add_paragraph(style=style) if style else doc.add_paragraph()
    run = p.add_run(text)
    run.bold = bold
    run.italic = italic
    run.font.size = Pt(size)
    run.font.color.rgb = color
    run.font.name = "Calibri"
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.space_before = Pt(0)
    if align:
        p.alignment = align
    return p


def heading(doc, text, size=13, color=INDIGO, space_before=12, space_after=4, rule=False):
    p = doc.add_paragraph()
    run = p.add_run(text)
    run.bold = True
    run.font.size = Pt(size)
    run.font.color.rgb = color
    run.font.name = "Calibri"
    p.paragraph_format.space_before = Pt(space_before)
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.keep_with_next = True
    if rule:
        pPr = p._p.get_or_add_pPr()
        pbdr = OxmlElement("w:pBdr")
        bottom = OxmlElement("w:bottom")
        bottom.set(qn("w:val"), "single")
        bottom.set(qn("w:sz"), "6")
        bottom.set(qn("w:space"), "2")
        bottom.set(qn("w:color"), INDIGO_HEX)
        pbdr.append(bottom)
        pPr.append(pbdr)
    return p


def setup(doc, margin=2.2):
    sec = doc.sections[0]
    sec.page_width = Cm(21.0)
    sec.page_height = Cm(29.7)
    sec.orientation = WD_ORIENT.PORTRAIT
    sec.top_margin = Cm(margin)
    sec.bottom_margin = Cm(margin)
    sec.left_margin = Cm(margin)
    sec.right_margin = Cm(margin)

    style = doc.styles["Normal"]
    style.font.name = "Calibri"
    style.font.size = Pt(10)
    style.font.color.rgb = GRAY
    style.paragraph_format.space_after = Pt(6)
    style.paragraph_format.line_spacing = 1.12


def footer_note(doc, text):
    footer = doc.sections[0].footer
    p = footer.paragraphs[0]
    p.text = ""
    run = p.add_run(text)
    run.font.size = Pt(7.5)
    run.font.color.rgb = LIGHT
    run.font.name = "Calibri"
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER


def table(doc, rows, cols, widths=None):
    t = doc.add_table(rows=rows, cols=cols)
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    borders(t)
    if widths:
        for row in t.rows:
            for i, w in enumerate(widths):
                row.cells[i].width = Cm(w)
    return t


def kv_block(doc, pairs, widths=(4.2, 12.4)):
    t = table(doc, len(pairs), 2, widths)
    for i, (k, v) in enumerate(pairs):
        cell_text(t.rows[i].cells[0], k, bold=True, size=9, color=GRAY)
        shade(t.rows[i].cells[0], BAND_HEX)
        cell_text(t.rows[i].cells[1], v, size=9.5, color=INK)
    return t


# ================================================================ 1. Quote
def build_quote():
    doc = Document()
    setup(doc)
    footer_note(doc, "Quote · [Business name] · [email] · Page ")

    p = doc.add_paragraph()
    r = p.add_run("[BUSINESS NAME]")
    r.bold = True
    r.font.size = Pt(16)
    r.font.color.rgb = INK
    p.paragraph_format.space_after = Pt(0)
    para(doc, "[Your name] · [street, city, postal code] · [email] · [VAT / tax ID]", size=8.5, color=LIGHT, space_after=14)

    t = table(doc, 1, 2, width_total := (9.0, 7.6))
    cell_text(t.rows[0].cells[0], "QUOTE", bold=True, size=22, color=INDIGO)
    right = t.rows[0].cells[1]
    right.text = ""
    p = right.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    run = p.add_run("Quote no. QT-2026-001\nIssue date: [date]\nValid until: [date + 30 days]")
    run.font.size = Pt(9)
    run.font.color.rgb = GRAY
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        pass
    borders(t, color="FFFFFF", sz=0, inside=False)

    heading(doc, "Prepared for", size=9, color=LIGHT, space_before=10, space_after=2)
    para(doc, "[Client company]\n[Contact name], [role]\n[email] · [address]", size=10, color=INK, space_after=10)
    para(doc, "Project: [project title]", size=10.5, color=INK, bold=True, space_after=10)

    rows = [
        ("Description", "What is included", "Qty", "Unit", "Rate", "Amount"),
        ("Discovery and information architecture", "Interviews, sitemap, wireframes for 6 templates", "1", "project", "2,400.00", "2,400.00"),
        ("Visual design", "3 concepts, 2 revision rounds, 6 templates", "1", "project", "3,600.00", "3,600.00"),
        ("Build and launch", "Responsive build, CMS setup, 2 training sessions", "1", "project", "5,200.00", "5,200.00"),
        ("Copy support", "Editing of existing copy, up to 8 pages", "8", "page", "150.00", "1,200.00"),
        ("", "", "", "", "", ""),
        ("", "", "", "", "", ""),
    ]
    t = table(doc, len(rows), 6, (4.6, 6.0, 1.2, 1.4, 1.6, 1.8))
    for i, row in enumerate(rows):
        for j, val in enumerate(row):
            c = t.rows[i].cells[j]
            if i == 0:
                cell_text(c, val, bold=True, size=8, color=RGBColor(0xFF, 0xFF, 0xFF))
                shade(c, INDIGO_HEX)
            else:
                cell_text(c, val, size=8.5, color=INK,
                          align=WD_ALIGN_PARAGRAPH.RIGHT if j >= 2 else None)
    # totals
    totals = [
        ("Subtotal", "USD 12,400.00"),
        ("Discount", "USD 0.00"),
        ("Tax (0 %)", "USD 0.00"),
        ("Total", "USD 12,400.00"),
        ("Deposit (50 %) due on acceptance", "USD 6,200.00"),
        ("Balance on delivery", "USD 6,200.00"),
    ]
    t = table(doc, len(totals), 2, (12.4, 4.2))
    for i, (k, v) in enumerate(totals):
        last = i >= 3
        cell_text(t.rows[i].cells[0], k, bold=last, size=9, color=INK, align=WD_ALIGN_PARAGRAPH.RIGHT)
        cell_text(t.rows[i].cells[1], v, bold=last, size=9.5 if not last else 10.5,
                  color=INDIGO if i == 3 else INK, align=WD_ALIGN_PARAGRAPH.RIGHT)
        if i == 3:
            shade(t.rows[i].cells[0], BAND_HEX)
            shade(t.rows[i].cells[1], BAND_HEX)

    heading(doc, "Payment schedule", size=11, space_before=14, rule=True)
    ms = [
        ("Milestone", "%", "Amount", "When"),
        ("Deposit — work starts", "50 %", "6,200.00", "On acceptance of this quote"),
        ("Design approved", "25 %", "3,100.00", "Written approval of the visual concept"),
        ("Launch and handover", "25 %", "3,100.00", "Staging approved, files handed over"),
    ]
    t = table(doc, len(ms), 4, (7.0, 2.0, 3.4, 4.2))
    for i, row in enumerate(ms):
        for j, val in enumerate(row):
            c = t.rows[i].cells[j]
            if i == 0:
                cell_text(c, val, bold=True, size=8, color=RGBColor(0xFF, 0xFF, 0xFF))
                shade(c, INDIGO_HEX)
            else:
                cell_text(c, val, size=8.5, color=INK,
                          align=WD_ALIGN_PARAGRAPH.RIGHT if j in (1, 2) else None)

    heading(doc, "Terms", size=11, space_before=14, rule=True)
    terms = [
        "This quote is valid for 30 days from the issue date.",
        "A non-refundable deposit of 50 % is due on acceptance; work starts when it clears.",
        "Invoices are payable within 14 days. Overdue amounts carry interest of 1.5 % per month.",
        "Two rounds of revisions are included per deliverable. Further rounds are billed at USD 95 per hour.",
        "Anything not listed above is out of scope and is quoted separately as a change order before work starts.",
        "Full ownership of the final deliverables transfers on payment in full; working files and pre-existing tools remain the provider's.",
        "If the project is cancelled, work completed to that date is invoiced and the deposit is not refunded.",
    ]
    for term in terms:
        p = doc.add_paragraph(term, style="List Bullet")
        for run in p.runs:
            run.font.size = Pt(9)
            run.font.color.rgb = GRAY
            run.font.name = "Calibri"
        p.paragraph_format.space_after = Pt(2)

    heading(doc, "Acceptance", size=11, space_before=14, rule=True)
    para(doc, "Signing below accepts this quote and the terms above, and authorises the deposit invoice.",
         size=9, color=GRAY, space_after=10)
    t = table(doc, 2, 2, (8.3, 8.3))
    for i, label in enumerate(("For [client company]", "For [business name]")):
        cell_text(t.rows[0].cells[i], label, bold=True, size=8.5, color=GRAY)
        cell_text(t.rows[1].cells[i], "\n\nName:\n\nSignature:\n\nDate:", size=9, color=LIGHT)

    out = "pro-bundle/Quote-Template.docx"
    doc.save(out)
    return out


# ================================================================ 2. SOW
def build_sow():
    doc = Document()
    setup(doc)
    footer_note(doc, "Statement of work · [project title] · Page ")

    p = doc.add_paragraph()
    r = p.add_run("STATEMENT OF WORK")
    r.bold = True
    r.font.size = Pt(20)
    r.font.color.rgb = INDIGO
    p.paragraph_format.space_after = Pt(2)
    para(doc, "[Project title] · SOW-2026-001 · Version 1.0 · [date]", size=9.5, color=LIGHT, space_after=12)

    para(doc, "This statement of work (“SOW”) is entered into between [business name] (“Provider”) and "
              "[client company] (“Client”) and sits alongside the quote QT-2026-001 and the parties' agreement. "
              "Where this SOW and the quote disagree on price, the quote governs; where they disagree on scope, this SOW governs.",
         size=9.5, color=GRAY, space_after=8)

    heading(doc, "1. Parties", rule=True)
    kv_block(doc, [
        ("Provider", "[business name], [address], [email], [VAT / tax ID]") ,
        ("Client", "[client company], [address], [billing email], [VAT / tax ID]"),
        ("Client contact", "[name, role, email] — the only person who can approve deliverables"),
        ("Effective date", "[date]"),
    ])

    heading(doc, "2. Project objective", rule=True)
    para(doc, "In one paragraph: what the Client is buying and what changes for them when it is done. "
              "Example: “Replace the current marketing site with a six-template site the marketing team can update "
              "without a developer, so a new campaign page takes an afternoon instead of a sprint.”")
    para(doc, "Success looks like: [two or three measurable outcomes — traffic to the pricing page, "
              "time to publish a page, pages per session].")

    heading(doc, "3. Deliverables and acceptance criteria", rule=True)
    para(doc, "A deliverable is done when its acceptance test passes, not when it is sent.", size=9, color=GRAY)
    rows = [
        ("#", "Deliverable", "Acceptance test", "Due"),
        ("1", "Sitemap and wireframes for six templates", "Client approves the sitemap in writing after one review call", "[date]"),
        ("2", "Three visual concepts, one chosen", "One concept chosen in writing; feedback consolidated in one document", "[date]"),
        ("3", "Build of six responsive templates", "Staging link passes the checklist on Chrome, Safari and iOS", "[date]"),
        ("4", "CMS setup and training", "Client editor publishes one page unaided after the training session", "[date]"),
        ("5", "Handover", "Repository, design files and credentials delivered; final invoice paid", "[date]"),
    ]
    t = table(doc, len(rows), 4, (1.0, 6.2, 7.4, 2.0))
    for i, row in enumerate(rows):
        for j, val in enumerate(row):
            c = t.rows[i].cells[j]
            if i == 0:
                cell_text(c, val, bold=True, size=8, color=RGBColor(0xFF, 0xFF, 0xFF))
                shade(c, INDIGO_HEX)
            else:
                cell_text(c, val, size=8.5, color=INK)

    heading(doc, "4. What is not included", rule=True)
    para(doc, "This section prevents most disputes. Be specific and unapologetic.", size=9, color=GRAY)
    for item in [
        "Copywriting for new pages (editing of existing copy only, up to eight pages).",
        "Logo, brand identity or illustration work.",
        "Hosting, domain and third-party licence costs — paid by the Client directly.",
        "Content population beyond eight pages; additional pages are a change order.",
        "Ongoing maintenance after handover; available under a separate retainer.",
        "Work on a platform other than [platform], or support for browsers older than the last two versions.",
    ]:
        p = doc.add_paragraph(item, style="List Bullet")
        for run in p.runs:
            run.font.size = Pt(9)
            run.font.color.rgb = GRAY
        p.paragraph_format.space_after = Pt(2)

    heading(doc, "5. Client responsibilities", rule=True)
    para(doc, "Dates in this SOW assume the Client provides the following within [3] business days of being asked: "
              "content and images, brand assets, access to the current site and hosting, one decision-maker for approvals, "
              "and feedback consolidated in a single document per review round. If these arrive late, the schedule moves "
              "by at least the same number of days.")

    heading(doc, "6. Schedule and milestones", rule=True)
    rows = [
        ("Milestone", "Date", "Depends on"),
        ("Kick-off", "[date]", "Signed SOW and deposit received"),
        ("Design approved", "[date]", "Content outline from Client"),
        ("Build complete", "[date]", "Design approval"),
        ("Launch", "[date]", "Staging approval and final content"),
    ]
    t = table(doc, len(rows), 3, (7.2, 4.0, 5.4))
    for i, row in enumerate(rows):
        for j, val in enumerate(row):
            c = t.rows[i].cells[j]
            if i == 0:
                cell_text(c, val, bold=True, size=8, color=RGBColor(0xFF, 0xFF, 0xFF))
                shade(c, INDIGO_HEX)
            else:
                cell_text(c, val, size=8.5, color=INK)

    heading(doc, "7. Fees and payment", rule=True)
    kv_block(doc, [
        ("Project fee", "USD 12,400.00, excluding tax and third-party costs"),
        ("Payment schedule", "50 % deposit on acceptance · 25 % on design approval · 25 % on launch"),
        ("Payment terms", "Net 14 days from the invoice date, by bank transfer"),
        ("Late payment", "1.5 % per month on overdue amounts, plus recovery costs"),
        ("Suspension", "Work may pause if an invoice is 14 days overdue; dates move accordingly"),
        ("Expenses", "Pre-approved in writing, billed at cost with receipts"),
    ])

    heading(doc, "8. Revisions and change control", rule=True)
    para(doc, "Two rounds of revisions are included per deliverable. A round is one consolidated set of feedback delivered "
              "within five business days of a review draft. Additional rounds are billed at USD 95 per hour and scheduled "
              "after the current milestone.")
    para(doc, "Any change to the deliverables, the schedule or the assumptions in this SOW is a change order. A change order "
              "states the scope of the change, its fee and its effect on the schedule. Work on a change starts only after "
              "the change order is signed by both parties. Until then, the Provider continues with the agreed scope.")

    heading(doc, "9. Acceptance", rule=True)
    para(doc, "The Client has seven business days from delivery of a review draft to give consolidated feedback or approve it. "
              "If neither arrives in that window, the draft is deemed approved and the related milestone becomes payable. "
              "Acceptance may not be withheld for changes that fall outside this SOW; those are handled as change orders.")

    heading(doc, "10. Intellectual property", rule=True)
    para(doc, "Full ownership of the final deliverables transfers to the Client when the final invoice is paid in full. "
              "Until then, the Provider retains all rights. Pre-existing tools, libraries, frameworks and know-how remain "
              "the Provider's, and the Client receives a perpetual licence to use them as part of the deliverables. "
              "The Provider may show the work in its portfolio unless the Client asks otherwise in writing before kick-off.")

    heading(doc, "11. Confidentiality, term and termination", rule=True)
    para(doc, "Each party keeps the other's non-public information confidential and uses it only to perform this SOW. "
              "This SOW runs from the effective date until the final deliverable is accepted and paid.")
    para(doc, "Either party may terminate with 14 days' written notice. If the Client terminates, the deposit is not "
              "refunded and work completed to that date is invoiced at the rates in this SOW, including third-party costs "
              "already committed. If the Provider terminates without cause, work not delivered is refunded pro rata.")

    heading(doc, "12. General", rule=True)
    para(doc, "The Provider is an independent contractor, not an employee. Neither party may assign this SOW without the "
              "other's written consent. This SOW, the quote and the parties' agreement form the entire agreement and replace "
              "earlier discussions. Amendments must be in writing and signed by both parties. This SOW is governed by the "
              "laws of [jurisdiction].")

    heading(doc, "Signatures", space_before=16, rule=True)
    t = table(doc, 2, 2, (8.3, 8.3))
    for i, who in enumerate(("[business name] — Provider", "[client company] — Client")):
        cell_text(t.rows[0].cells[i], who, bold=True, size=8.5, color=GRAY)
        cell_text(t.rows[1].cells[i], "\n\nName:\n\nTitle:\n\nSignature:\n\nDate:", size=9, color=LIGHT)

    out = "pro-bundle/SOW-Template.docx"
    doc.save(out)
    return out


# ================================================================ 3. Change order
def build_change_order():
    doc = Document()
    setup(doc)
    footer_note(doc, "Change order · [project title] · Page ")

    p = doc.add_paragraph()
    r = p.add_run("CHANGE ORDER")
    r.bold = True
    r.font.size = Pt(20)
    r.font.color.rgb = INDIGO
    p.paragraph_format.space_after = Pt(2)
    para(doc, "CR-001 · [project title] · [date]", size=9.5, color=LIGHT, space_after=12)
    para(doc, "This change order amends the statement of work dated [date] between [business name] (“Provider”) and "
              "[client company] (“Client”). The change takes effect when both parties sign, and the schedule and fee below "
              "replace the corresponding terms in the SOW.", size=9.5, color=GRAY, space_after=10)

    heading(doc, "1. What is changing", rule=True)
    kv_block(doc, [
        ("Requested by", "[name, client contact]"),
        ("Date requested", "[date]"),
        ("Request", "[one sentence: what the client asked for]"),
        ("Why", "[the business reason — this is what you quote against]"),
        ("Type of change", "☐ Addition  ☐ Removal  ☐ Substitution  ☐ Acceleration"),
    ])

    heading(doc, "2. Scope of the change", rule=True)
    para(doc, "Deliverables added, removed or replaced — written so the same acceptance-test rule applies as in the SOW.")
    rows = [
        ("#", "New or changed deliverable", "Acceptance test", "Due"),
        ("1", "[e.g. Seventh template: careers page]", "[reviewed on staging, matches the other templates]", "[date]"),
        ("2", "", "", ""),
        ("3", "", "", ""),
    ]
    t = table(doc, len(rows), 4, (1.0, 6.2, 7.4, 2.0))
    for i, row in enumerate(rows):
        for j, val in enumerate(row):
            c = t.rows[i].cells[j]
            if i == 0:
                cell_text(c, val, bold=True, size=8, color=RGBColor(0xFF, 0xFF, 0xFF))
                shade(c, INDIGO_HEX)
            else:
                cell_text(c, val, size=8.5, color=INK)

    heading(doc, "3. Impact", rule=True)
    kv_block(doc, [
        ("Additional fee", "USD 900.00"),
        ("Tax", "At the rate on the original quote"),
        ("Invoiced", "With milestone 2, or on approval if later"),
        ("Schedule impact", "+3 business days on build, launch moves to [date]"),
        ("Dependencies", "[client supplies copy by date; no other work pauses]"),
        ("Payment terms", "As in the SOW: net 14 days"),
    ])

    heading(doc, "4. Effect on the agreement", rule=True)
    para(doc, "All other terms of the SOW and the quote stay in force. If this change delays a milestone, the dates in the "
              "SOW move by the schedule impact above and the Client's review windows stay the same. If this change is not "
              "signed within [10] business days, the Provider continues with the original scope and this change order lapses.")

    heading(doc, "Approval", space_before=14, rule=True)
    para(doc, "Signing approves the change, its fee and its effect on the schedule.", size=9, color=GRAY, space_after=10)
    t = table(doc, 2, 2, (8.3, 8.3))
    for i, who in enumerate(("[business name] — Provider", "[client company] — Client")):
        cell_text(t.rows[0].cells[i], who, bold=True, size=8.5, color=GRAY)
        cell_text(t.rows[1].cells[i], "\n\nName:\n\nSignature:\n\nDate:", size=9, color=LIGHT)

    out = "pro-bundle/Change-Order-Template.docx"
    doc.save(out)
    return out


if __name__ == "__main__":
    for f in (build_quote(), build_sow(), build_change_order()):
        print("wrote", f)
