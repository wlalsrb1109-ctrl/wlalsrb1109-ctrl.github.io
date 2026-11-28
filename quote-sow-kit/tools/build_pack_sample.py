"""Build the free 4-page Change Order Cheat Sheet (lead magnet).

    free-sample/Change-Order-Cheat-Sheet.pdf

Published on the site at /quote-sow-kit/free-sample/Change-Order-Cheat-Sheet.pdf
and linked from pro.html, so a visitor can check the quality before buying.
"""
import os

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import (BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer,
                                Table, TableStyle, PageBreak, KeepTogether)
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

INK = colors.HexColor("#111827")
INK2 = colors.HexColor("#374151")
INK3 = colors.HexColor("#6B7280")
LINE = colors.HexColor("#E4E0D6")
PAPER = colors.HexColor("#F7F6F2")
INDIGO = colors.HexColor("#3730A3")
INDIGO_SOFT = colors.HexColor("#EEF2FF")

FONT_DIR = "/usr/share/fonts/truetype/liberation"
pdfmetrics.registerFont(TTFont("Disp", os.path.join(FONT_DIR, "LiberationSans-Bold.ttf")))
pdfmetrics.registerFont(TTFont("Body", os.path.join(FONT_DIR, "LiberationSans-Regular.ttf")))
pdfmetrics.registerFont(TTFont("BodyB", os.path.join(FONT_DIR, "LiberationSans-Bold.ttf")))
pdfmetrics.registerFont(TTFont("BodyI", os.path.join(FONT_DIR, "LiberationSans-Italic.ttf")))
pdfmetrics.registerFontFamily("Body", normal="Body", bold="BodyB", italic="BodyI", boldItalic="BodyB")

S = {}
S["body"] = ParagraphStyle("body", fontName="Body", fontSize=9.5, leading=14, textColor=INK2, spaceAfter=7)
S["lead"] = ParagraphStyle("lead", fontName="Body", fontSize=11, leading=16, textColor=INK2, spaceAfter=10)
S["h1"] = ParagraphStyle("h1", fontName="Disp", fontSize=19, leading=23, textColor=INK, spaceAfter=4)
S["kicker"] = ParagraphStyle("kicker", fontName="BodyB", fontSize=8, leading=11, textColor=INDIGO, spaceAfter=4)
S["h2"] = ParagraphStyle("h2", fontName="Disp", fontSize=11.5, leading=15, textColor=INK, spaceBefore=8, spaceAfter=4, keepWithNext=1)
S["cell"] = ParagraphStyle("cell", fontName="Body", fontSize=8.5, leading=12, textColor=INK2)
S["cellb"] = ParagraphStyle("cellb", fontName="BodyB", fontSize=8.5, leading=12, textColor=INK)
S["small"] = ParagraphStyle("small", fontName="Body", fontSize=8, leading=11, textColor=INK3)
S["quote"] = ParagraphStyle("quote", fontName="BodyI", fontSize=9.3, leading=13.5, textColor=INK2,
                            leftIndent=10, rightIndent=6, spaceBefore=4, spaceAfter=8)


def decor(canvas, doc):
    canvas.saveState()
    W, H = A4
    canvas.setFillColor(PAPER)
    canvas.rect(0, 0, W, H, fill=1, stroke=0)
    canvas.setFillColor(INDIGO)
    canvas.rect(0, H - 8 * mm, W, 8 * mm, fill=1, stroke=0)
    canvas.setStrokeColor(LINE)
    canvas.setLineWidth(0.6)
    canvas.line(20 * mm, 14 * mm, W - 20 * mm, 14 * mm)
    canvas.setFillColor(INK3)
    canvas.setFont("Body", 7.5)
    canvas.drawString(20 * mm, 9 * mm, "Change Order Cheat Sheet · free sample from the Quote & SOW Pro Pack")
    canvas.drawRightString(W - 20 * mm, 9 * mm, "page %d of 4" % doc.page)
    canvas.restoreState()


def table(data, widths, header=True, size=8.5):
    if header:
        hdr = ParagraphStyle("hdr", fontName="BodyB", fontSize=size - 0.3, leading=size + 2,
                             textColor=colors.white)
        data = [list(r) for r in data]
        data[0] = [Paragraph(c.text, hdr) if hasattr(c, "text") else Paragraph(str(c), hdr) for c in data[0]]
    t = Table(data, colWidths=widths, hAlign="LEFT", repeatRows=1 if header else 0)
    style = [
        ("FONTNAME", (0, 0), (-1, -1), "Body"),
        ("FONTSIZE", (0, 0), (-1, -1), size),
        ("TEXTCOLOR", (0, 0), (-1, -1), INK2),
        ("LINEBELOW", (0, 0), (-1, -1), 0.5, LINE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]
    if header:
        style.append(("BACKGROUND", (0, 0), (-1, 0), INK))
    for r in range(1, len(data)):
        if r % 2 == 0:
            style.append(("BACKGROUND", (0, r), (-1, r), PAPER))
    t.setStyle(TableStyle(style))
    return t


def callout(title, body):
    inner = [[Paragraph("<b>%s</b>" % title, ParagraphStyle("ct", fontName="BodyB", fontSize=9, leading=12, textColor=INDIGO))],
             [Paragraph(body, ParagraphStyle("cb", fontName="Body", fontSize=9, leading=13, textColor=INK2))]]
    t = Table(inner, colWidths=[170 * mm])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), INDIGO_SOFT),
        ("LEFTPADDING", (0, 0), (-1, -1), 9),
        ("RIGHTPADDING", (0, 0), (-1, -1), 9),
        ("TOPPADDING", (0, 0), (0, 0), 8),
        ("BOTTOMPADDING", (0, -1), (0, -1), 8),
        ("TOPPADDING", (0, 1), (0, 1), 3),
    ]))
    return t


def bullets(items):
    return [Paragraph(i, S["body"], bulletText="•") for i in items]


story = []

# ---------------------------------------------------------------- page 1
story.append(Paragraph("FREE SAMPLE · 4 PAGES", S["kicker"]))
story.append(Paragraph("The Change Order Cheat Sheet", S["h1"]))
story.append(Paragraph("Six steps, one page of wording, and the number to say when a client asks for “one small "
                       "extra”. From the Quote &amp; SOW Pro Pack.", S["lead"]))
story.append(Paragraph("Why a change order, and not an email", S["h2"]))
story.append(Paragraph(
    "An email saying “sure, I can add that” is a free upgrade. A change order is the same yes with a price and a date "
    "on it — and it takes about ten minutes to write once you have a form. The difference over a year of freelancing "
    "is measured in weeks of unpaid work.", S["body"]))
story.append(Paragraph("The six steps", S["h2"]))
story.append(table([
    [Paragraph("Step", S["cellb"]), Paragraph("What happens", S["cellb"]), Paragraph("Who", S["cellb"])],
    [Paragraph("1. Log", S["cell"]), Paragraph("The request gets a number (CR-004), a date and one sentence — before any work.", S["cell"]), Paragraph("You", S["cell"])],
    [Paragraph("2. Assess", S["cell"]), Paragraph("Work out the fee, the days, and the effect on other milestones.", S["cell"]), Paragraph("You", S["cell"])],
    [Paragraph("3. Quote", S["cell"]), Paragraph("Send the one-page change order with fee and new date.", S["cell"]), Paragraph("You", S["cell"])],
    [Paragraph("4. Approve", S["cell"]), Paragraph("The client signs, or replies “approved” in writing.", S["cell"]), Paragraph("Client", S["cell"])],
    [Paragraph("5. Build", S["cell"]), Paragraph("Do the work only after step 4 — never before.", S["cell"]), Paragraph("You", S["cell"])],
    [Paragraph("6. Close", S["cell"]), Paragraph("Mark it invoiced and add it to the scope register.", S["cell"]), Paragraph("You", S["cell"])],
], [24 * mm, 118 * mm, 22 * mm]))
story.append(Spacer(1, 8))
story.append(callout("The sentence that makes it work",
                     "“Work on a change starts only after the change order is signed. Until then, I continue with the "
                     "agreed scope.” Without it, a client can keep a change “under discussion” while expecting the "
                     "project to wait."))
story.append(Spacer(1, 8))
story.append(Paragraph("What a change order is not", S["h2"]))
story += bullets([
    "<b>Not a new quote.</b> A change order amends an existing SOW: same client, same project, one delta.",
    "<b>Not a revision round.</b> A revision changes execution inside the agreed scope; a change adds or removes scope.",
    "<b>Not a favour with paperwork.</b> If you price it at zero, log it at zero and say so once — otherwise it "
    "becomes the baseline.",
])

# ---------------------------------------------------------------- page 2
story.append(PageBreak())
story.append(Paragraph("PAGE 2 · THE FORM", S["kicker"]))
story.append(Paragraph("Change order — fill in the blanks", S["h1"]))
story.append(Paragraph("This is the shape of the Word template in the pack. Copy it into an email if you must; a PDF "
                       "with a signature line is better.", S["body"]))
rows = [
    ("Change order no.", "CR-001"),
    ("Project / SOW", "[project title], SOW dated [date]"),
    ("Requested by", "[client contact], [date]"),
    ("The request", "[one sentence in the client's words]"),
    ("Why", "[the business reason — quote against this]"),
    ("Deliverables added", "[what is new, with its acceptance test]"),
    ("Removed or replaced", "[what stops being delivered, if anything]"),
    ("Additional fee", "USD [900], [tax at the rate on the original quote]"),
    ("Invoiced", "[with milestone 2 / on approval]"),
    ("Schedule impact", "+[3] business days; launch moves to [date]"),
    ("Assumes", "[client supplies X by date  /  access to Y]"),
    ("Lapses", "If not signed within [10] business days"),
]
data = [[Paragraph("Field", S["cellb"]), Paragraph("What to write", S["cellb"])]]
data += [[Paragraph(k, S["cellb"]), Paragraph(v, S["cell"])] for k, v in rows]
story.append(table(data, [40 * mm, 124 * mm]))
story.append(Spacer(1, 8))
story.append(Paragraph("Two lines most freelancers leave out", S["h2"]))
story += bullets([
    "<b>The lapse date.</b> Without it, a change order can sit unsigned for a month while you hold the slot.",
    "<b>What it assumes.</b> A price is only true while its assumptions hold; naming them is what lets you requote "
    "without argument.",
])

# ---------------------------------------------------------------- page 3
story.append(PageBreak())
story.append(Paragraph("PAGE 3 · THE PRICE", S["kicker"]))
story.append(Paragraph("What to charge for a change", S["h1"]))
story.append(Paragraph("Three components, then a fixed number. The client sees a price and a date; you keep the margin "
                       "the estimate proved you needed.", S["body"]))
story.append(table([
    [Paragraph("Component", S["cellb"]), Paragraph("How to size it", S["cellb"])],
    [Paragraph("The work", S["cell"]), Paragraph("Hours × rate, with the project overhead you now know is real (15–25 %).", S["cell"])],
    [Paragraph("The interruption", S["cell"]), Paragraph("A half-day minimum is normal. Context switching costs more than the task.", S["cell"])],
    [Paragraph("The risk", S["cell"]), Paragraph("Unknown system, vague brief, someone else's deadline: 10–30 %, stated.", S["cell"])],
], [32 * mm, 132 * mm]))
story.append(Spacer(1, 6))
story.append(Paragraph("Worked examples", S["h2"]))
story.append(table([
    [Paragraph("Request", S["cellb"]), Paragraph("Build-up", S["cellb"]), Paragraph("Quote", S["cellb"])],
    [Paragraph("Add a seventh template", S["cell"]), Paragraph("Design 6 h + build 7 h + QA 2 h = 15 h; plus half-day", S["cell"]), Paragraph("USD 900 fixed, +3 days", S["cell"])],
    [Paragraph("Extra round of copy changes", S["cell"]), Paragraph("6 h editing + 2 h layout + 1 h QA = 9 h", S["cell"]), Paragraph("USD 640 fixed, +2 days", S["cell"])],
    [Paragraph("“One more concept”", S["cell"]), Paragraph("2 days design + 1 day rework of build", S["cell"]), Paragraph("USD 1,300, +4 days", S["cell"])],
], [46 * mm, 78 * mm, 40 * mm]))
story.append(Spacer(1, 8))
story.append(Paragraph("The three sentences to say out loud", S["h2"]))
story.append(Paragraph("1. “Good call — that would make the page work better.”", S["quote"]))
story.append(Paragraph("2. “It sits outside the current scope, so I will put it in a change order.”", S["quote"]))
story.append(Paragraph("3. “About a day and a half, USD 640, and launch moves by two days. I can send it today.”", S["quote"]))
story.append(Paragraph(
    "Nothing in that exchange is a no. If the client does not want to pay, they withdraw the request — which is also "
    "a good outcome, and it happened without you working for free.", S["body"]))
story.append(Spacer(1, 8))
story.append(Paragraph("When to decline the change instead", S["h2"]))
story += bullets([
    "It moves the launch past a date you already promised another client — say so and offer the next slot.",
    "It depends on a decision nobody has made yet — price a short discovery instead of a guess.",
    "It doubles the project for a tenth of the fee — requote the project, not the change.",
])

# ---------------------------------------------------------------- page 4
story.append(PageBreak())
story.append(Paragraph("PAGE 4 · THE HABIT", S["kicker"]))
story.append(Paragraph("Revision, change, or favour?", S["h1"]))
story.append(table([
    [Paragraph("Request", S["cellb"]), Paragraph("What it is", S["cellb"]), Paragraph("What to do", S["cellb"])],
    [Paragraph("“Move this heading lower”", S["cell"]), Paragraph("Revision", S["cell"]), Paragraph("Do it inside the current round", S["cell"])],
    [Paragraph("“Try a completely different concept”", S["cell"]), Paragraph("Change of direction", S["cell"]), Paragraph("Change order: new work, new days", S["cell"])],
    [Paragraph("“Add a careers page”", S["cell"]), Paragraph("New deliverable", S["cell"]), Paragraph("Change order with its own acceptance test", S["cell"])],
    [Paragraph("“Can you rename the file?”", S["cell"]), Paragraph("Favour", S["cell"]), Paragraph("Do it, log it at zero, mention it once", S["cell"])],
], [50 * mm, 40 * mm, 74 * mm]))
story.append(Spacer(1, 8))
story.append(Paragraph("The weekly habit", S["h2"]))
story += bullets([
    "Every Friday, open the change log and count the requests that were not in the SOW.",
    "Add a price to the ones you did for free this week. That number is what the next project's risk buffer is for.",
    "If the same request has come up twice, put it in the scope of the next quote — priced.",
])
story.append(Spacer(1, 10))
story.append(callout("What is in the full pack",
                     "Quote-SOW-Pack.xlsx (quote, scope register, change log, payment schedule, clause library) · "
                     "Quote-Template.docx · SOW-Template.docx · Change-Order-Template.docx · a 26-page Scope & Change "
                     "Playbook · a Notion import file · a quick-start guide. USD 14, one-time, no subscription."))
story.append(Spacer(1, 6))
story.append(Paragraph("Get it at <b>wlalsrb.gumroad.com</b> — or keep this sheet; it is yours either way.",
                       S["small"]))

out = "free-sample/Change-Order-Cheat-Sheet.pdf"
os.makedirs("free-sample", exist_ok=True)
doc = BaseDocTemplate(out, pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm,
                      topMargin=18 * mm, bottomMargin=18 * mm,
                      title="Change Order Cheat Sheet", author="Quote & SOW Kit",
                      subject="Free sample: change orders for freelancers")
frame = Frame(20 * mm, 18 * mm, A4[0] - 40 * mm, A4[1] - 36 * mm, id="main")
doc.addPageTemplates([PageTemplate(id="main", frames=[frame], onPage=decor)])
doc.build(story)
print("wrote", out)
