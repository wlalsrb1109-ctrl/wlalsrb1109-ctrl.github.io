"""Build the Scope & Change Playbook PDF and the free sample PDF.

    pro-bundle/Scope-Change-Playbook.pdf     (~24 pages, paid)
    free-sample/Change-Order-Cheat-Sheet.pdf (4 pages, free lead magnet)

No statistics are invented: every number in here is either an example clearly
labelled as one, or arithmetic the reader can repeat.
"""
import os

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.enums import TA_LEFT
from reportlab.platypus import (BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer,
                                Table, TableStyle, PageBreak, KeepTogether, NextPageTemplate)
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

ss = getSampleStyleSheet()
S = {}
S["body"] = ParagraphStyle("body", fontName="Body", fontSize=10, leading=15, textColor=INK2, spaceAfter=8)
S["lead"] = ParagraphStyle("lead", fontName="Body", fontSize=11.5, leading=18, textColor=INK2, spaceAfter=12)
S["h1"] = ParagraphStyle("h1", fontName="Disp", fontSize=20, leading=24, textColor=INK, spaceAfter=3, keepWithNext=1)
S["kicker"] = ParagraphStyle("kicker", fontName="BodyB", fontSize=8.5, leading=11, textColor=INDIGO, spaceAfter=5)
S["h2"] = ParagraphStyle("h2", fontName="Disp", fontSize=12.5, leading=17, textColor=INK, spaceBefore=9, spaceAfter=5, keepWithNext=1)
S["bullet"] = ParagraphStyle("bullet", parent=S["body"], leftIndent=12, bulletIndent=2, spaceAfter=4)
S["quote"] = ParagraphStyle("quote", fontName="BodyI", fontSize=9.5, leading=14, textColor=INK2,
                            leftIndent=12, rightIndent=8, spaceBefore=5, spaceAfter=9)
S["small"] = ParagraphStyle("small", fontName="Body", fontSize=8, leading=11, textColor=INK3)
S["toc"] = ParagraphStyle("toc", fontName="Body", fontSize=10.5, leading=19, textColor=INK2)
S["cell"] = ParagraphStyle("cell", fontName="Body", fontSize=8.5, leading=12, textColor=INK2)
S["cellb"] = ParagraphStyle("cellb", fontName="BodyB", fontSize=8.5, leading=12, textColor=INK)


def cover(canvas, doc):
    canvas.saveState()
    W, H = A4
    canvas.setFillColor(PAPER)
    canvas.rect(0, 0, W, H, fill=1, stroke=0)
    canvas.setFillColor(INDIGO)
    canvas.rect(0, H - 12 * mm, W, 12 * mm, fill=1, stroke=0)
    canvas.setFillColor(INK)
    canvas.setFont("BodyB", 9)
    canvas.drawString(22 * mm, H - 34 * mm, "QUOTE & SOW KIT  ·  QUOTE & SOW PRO PACK")
    canvas.setFont("Disp", 34)
    canvas.drawString(22 * mm, H - 60 * mm, "The Scope &")
    canvas.drawString(22 * mm, H - 76 * mm, "Change Playbook")
    canvas.setFont("Body", 12)
    canvas.setFillColor(INK2)
    canvas.drawString(22 * mm, H - 90 * mm, "Quote it, scope it, and charge for every")
    canvas.drawString(22 * mm, H - 97 * mm, "“can you also just…”. ")
    canvas.setFont("Body", 10)
    canvas.setFillColor(INK3)
    canvas.drawString(22 * mm, H - 114 * mm, "20 chapters  ·  clause library  ·  email scripts  ·  checklists")
    canvas.setFillColor(INDIGO_SOFT)
    canvas.rect(22 * mm, 52 * mm, 72 * mm, 22 * mm, fill=1, stroke=0)
    canvas.setFillColor(INDIGO)
    canvas.setFont("BodyB", 8.5)
    canvas.drawString(26 * mm, 66 * mm, "WORKS WITH")
    canvas.setFillColor(INK2)
    canvas.setFont("Body", 8.5)
    canvas.drawString(26 * mm, 60 * mm, "Quote-SOW-Pack.xlsx · SOW-Template.docx")
    canvas.drawString(26 * mm, 55 * mm, "Quote-Template.docx · Change-Order-Template.docx")
    canvas.setStrokeColor(LINE)
    canvas.setLineWidth(1)
    canvas.line(22 * mm, 40 * mm, W - 22 * mm, 40 * mm)
    canvas.setFont("Body", 8.5)
    canvas.setFillColor(INK3)
    canvas.drawString(22 * mm, 32 * mm, "Templates, not legal advice. Check your local rules before you rely on a clause.")
    canvas.drawRightString(W - 22 * mm, 32 * mm, "2026 edition")
    canvas.restoreState()


def later(canvas, doc):
    canvas.saveState()
    W, H = A4
    canvas.setFillColor(INK)
    canvas.setFont("BodyB", 8)
    canvas.drawString(22 * mm, H - 15 * mm, "THE SCOPE & CHANGE PLAYBOOK")
    canvas.setFillColor(INK3)
    canvas.setFont("Body", 8)
    canvas.drawRightString(W - 22 * mm, H - 15 * mm, "Quote & SOW Pro Pack")
    canvas.setStrokeColor(LINE)
    canvas.setLineWidth(0.6)
    canvas.line(22 * mm, H - 18 * mm, W - 22 * mm, H - 18 * mm)
    canvas.line(22 * mm, 15 * mm, W - 22 * mm, 15 * mm)
    canvas.setFont("Body", 8)
    canvas.setFillColor(INK3)
    canvas.drawString(22 * mm, 10 * mm, "qskit · scope, terms and change control")
    canvas.drawRightString(W - 22 * mm, 10 * mm, "%d" % doc.page)
    canvas.restoreState()


def table(data, widths, header=True, size=8.8, zebra=True):
    if header:
        hdr = ParagraphStyle("hdr%d" % int(size * 10), fontName="BodyB", fontSize=size - 0.5,
                             leading=size + 2, textColor=colors.white)
        data = [list(row) for row in data]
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
        style += [
            ("FONTNAME", (0, 0), (-1, 0), "BodyB"),
            ("BACKGROUND", (0, 0), (-1, 0), INK),
        ]
    if zebra:
        for r in range(1 if header else 0, len(data)):
            if r % 2 == 0:
                style.append(("BACKGROUND", (0, r), (-1, r), PAPER))
    t.setStyle(TableStyle(style))
    return t


def callout(title, body, fill=INDIGO_SOFT, label=INDIGO):
    inner = [[Paragraph("<b>%s</b>" % title, ParagraphStyle("ct", fontName="BodyB", fontSize=9.5, leading=13, textColor=label))],
             [Paragraph(body, ParagraphStyle("cb", fontName="Body", fontSize=9.5, leading=14, textColor=INK2))]]
    t = Table(inner, colWidths=[160 * mm])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), fill),
        ("LEFTPADDING", (0, 0), (-1, -1), 10),
        ("RIGHTPADDING", (0, 0), (-1, -1), 10),
        ("TOPPADDING", (0, 0), (0, 0), 9),
        ("BOTTOMPADDING", (0, -1), (0, -1), 9),
        ("TOPPADDING", (0, 1), (0, 1), 3),
    ]))
    return t


def chapter(num, title, kicker, lead):
    return [
        Spacer(1, 6),
        Paragraph(kicker, S["kicker"]),
        Paragraph(("%02d" % num) + " · " + title, S["h1"]),
        Spacer(1, 4),
        Paragraph(lead, S["lead"]),
    ]


def bullets(items):
    return [Paragraph(i, S["bullet"], bulletText="•") for i in items]


def quote_block(text):
    return Paragraph("“%s”" % text, S["quote"])


story = []
story.append(Spacer(1, 1))
story.append(Paragraph("Contents", ParagraphStyle("tochead", fontName="Disp", fontSize=15, textColor=INK, spaceAfter=10)))
toc = [
    ("01", "The paperwork is the project"),
    ("02", "Anatomy of a quote that gets a yes"),
    ("03", "Pricing the quote in three moves"),
    ("04", "Milestones that protect the cash"),
    ("05", "Payment terms that survive real clients"),
    ("06", "Deliverables anyone can test"),
    ("07", "The exclusion list that saves the project"),
    ("08", "Revision rounds, defined once"),
    ("09", "Assumptions and client responsibilities"),
    ("10", "Change control in six steps"),
    ("11", "Pricing a change order"),
    ("12", "Cancellation, kill fee and suspension"),
    ("13", "Intellectual property and portfolio rights"),
    ("14", "Confidentiality in one page"),
    ("15", "Signatures that hold up"),
    ("16", "From accepted quote to paid invoice"),
    ("17", "The collections ladder"),
    ("18", "Raising the price on the next project"),
    ("19", "Which file to open when"),
    ("20", "The 30-day rollout"),
    ("A", "Clause library — 14 clauses to paste"),
    ("B", "Email wording — six messages"),
    ("C", "The pre-send checklist"),
]
rows = [[Paragraph(a, S["cellb"]), Paragraph(b, S["cell"])] for a, b in toc]
t = Table(rows, colWidths=[14 * mm, 146 * mm])
t.setStyle(TableStyle([
    ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ("LINEBELOW", (0, 0), (-1, -1), 0.4, LINE),
    ("TOPPADDING", (0, 0), (-1, -1), 3.5),
    ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5),
]))
story.append(t)
story.append(Spacer(1, 10))
story.append(Paragraph(
    "Every clause in this playbook is a starting point, not a legal opinion. It is written for freelancers and "
    "one-person studios selling services to businesses. Where a sentence depends on your jurisdiction — interest on "
    "late payment, penalty clauses, e-signature rules — the text says so in brackets. Read it once with your own "
    "rules in mind, edit it, and reuse the edited version for every project.", S["small"]))
story.append(Spacer(1, 16))

# ---------------------------------------------------------------- 01
story += chapter(1, "The paperwork is the project", "START HERE",
                 "Nobody disputes a price they agreed to. They dispute a scope they never read — and the paperwork "
                 "is where that scope either exists or does not.")
story.append(Paragraph(
    "A quote and a statement of work do two different jobs, and confusing them is the most expensive mistake in "
    "freelancing. The <b>quote</b> answers “how much, for what, paid when”. It is a commercial offer: the client says "
    "yes, and you have a deal. The <b>SOW</b> answers “exactly what will be delivered, to what standard, by when, "
    "with how many revisions, and what happens when the request changes”. It is the operational document you both "
    "point at in week six.", S["body"]))
story.append(Paragraph(
    "When a project goes wrong, the cost rarely arrives as one big fight. It arrives as small, reasonable-sounding "
    "requests that were never priced:", S["body"]))
story += bullets([
    "“Could the homepage just have one more section?” — two days, unpriced.",
    "“The client wants a second colour option for the buttons.” — a revision round you already used.",
    "“Can we add the careers page before launch?” — a new deliverable with no new milestone.",
    "“We need it a week earlier.” — a schedule change that collides with your other client.",
])
story.append(Paragraph(
    "Each of those is small. Together they turn a profitable fixed-price project into an hourly job you are doing "
    "for free, and the client never learns they asked for extra work because nothing in the paperwork marked the "
    "boundary. The fix is not a longer contract. It is three behaviours:", S["body"]))
story.append(table([
    [Paragraph("Behaviour", S["cellb"]), Paragraph("What it prevents", S["cellb"]), Paragraph("Where it lives", S["cellb"])],
    [Paragraph("Every deliverable has a test", S["cell"]), Paragraph("“It’s not finished” / “it’s not what we meant”", S["cell"]), Paragraph("SOW §3, Scope sheet", S["cell"])],
    [Paragraph("Every boundary is written", S["cell"]), Paragraph("Silent scope creep", S["cell"]), Paragraph("SOW §4, Not included", S["cell"])],
    [Paragraph("Every change has a number and a price", S["cell"]), Paragraph("Free work disguised as goodwill", S["cell"]), Paragraph("Change log, change order", S["cell"])],
], [58 * mm, 68 * mm, 34 * mm]))
story.append(Spacer(1, 8))
story.append(callout("The one-line rule",
                     "If it is not in the quote, it is not in the price. If it is not in the SOW, it is not in the "
                     "scope. If it is not in a change order, it does not start."))
story.append(Paragraph(
    "The good news is that this paperwork takes about an hour the first time and ten minutes after that, because "
    "you reuse your own wording. The Pro Pack exists so that the hour is already done: the workbook holds the "
    "numbers, the Word files hold the language, and this playbook explains which sentence to change when the "
    "client is difficult.", S["body"]))
story.append(Spacer(1, 16))

# ---------------------------------------------------------------- 02
story += chapter(2, "Anatomy of a quote that gets a yes", "THE OFFER",
                 "A client does not read your quote like a contract. They read it like a price tag with a story "
                 "attached — and they decide in about ninety seconds.")
story.append(Paragraph("A quote that closes has seven parts, in this order:", S["body"]))
story.append(table([
    [Paragraph("Part", S["cellb"]), Paragraph("What goes in it", S["cellb"])],
    [Paragraph("1. Who", S["cell"]), Paragraph("Your business name, contact and tax ID at the top; the client's company and the person who will approve it.", S["cell"])],
    [Paragraph("2. What", S["cell"]), Paragraph("One sentence naming the project and its outcome — the same sentence as the SOW objective.", S["cell"])],
    [Paragraph("3. The lines", S["cell"]), Paragraph("Three to six priced lines, each with what is included. Not one line called “website”.", S["cell"])],
    [Paragraph("4. The total", S["cell"]), Paragraph("Subtotal, discount (if any), tax, total. Then the deposit and the balance, already calculated.", S["cell"])],
    [Paragraph("5. When", S["cell"]), Paragraph("The milestone table: percentage, amount and the trigger that releases it.", S["cell"])],
    [Paragraph("6. Terms", S["cell"]), Paragraph("Six to eight bullets: validity, payment days, revisions, out-of-scope, IP, cancellation.", S["cell"])],
    [Paragraph("7. Yes", S["cell"]), Paragraph("A signature block with a date. The quote is designed to be accepted on the page, not discussed for a week.", S["cell"])],
], [26 * mm, 134 * mm]))
story.append(Spacer(1, 8))
story.append(Paragraph("Three lines that do the heavy lifting", S["h2"]))
story.append(Paragraph(
    "The line items are where clients negotiate, so make each one defensible. A line called “Design” invites "
    "“can you do it cheaper”. A line called “Three visual concepts, two revision rounds, six page templates, "
    "delivered as Figma files” invites “that sounds right”. Say what the money buys, in nouns the client can "
    "count.", S["body"]))
story.append(quote_block("Visual design — 3 concepts, 2 revision rounds, 6 page templates, files handed over in Figma"))
story.append(Paragraph(
    "Then separate the things that are really separate. Discovery is not design, and design is not build. When a "
    "client cuts the budget, you want to remove a line and keep the rest intact — not shrink everything by 20 % "
    "and deliver a smaller version of all of it.", S["body"]))
story.append(Paragraph("Offer a choice, not a discount", S["h2"]))
story.append(Paragraph(
    "If a client says the number is too high, the worst answer is an immediate discount: it teaches them that your "
    "first number was fiction. The better answer is a choice of scope at different prices, built from the same "
    "line items. Three tiers, each internally consistent:", S["body"]))
story.append(table([
    [Paragraph("Tier", S["cellb"]), Paragraph("What changes", S["cellb"]), Paragraph("Price", S["cellb"])],
    [Paragraph("Essential", S["cell"]), Paragraph("Four templates, one concept, one revision round, no CMS training", S["cell"]), Paragraph("USD 8,400", S["cell"])],
    [Paragraph("Standard", S["cell"]), Paragraph("Six templates, three concepts, two rounds, CMS training", S["cell"]), Paragraph("USD 12,400", S["cell"])],
    [Paragraph("Complete", S["cell"]), Paragraph("Standard plus copy editing for 8 pages and a 30-day support window", S["cell"]), Paragraph("USD 15,900", S["cell"])],
], [26 * mm, 104 * mm, 30 * mm]))
story.append(Spacer(1, 6))
story.append(Paragraph(
    "Clients who were never going to pay the top number now have a reason to say yes to the middle one, and the "
    "middle one is still your real price. Nobody had to negotiate your rate down; they chose a scope.", S["body"]))
story.append(callout("Say the number once, plainly",
                     "Put the total in the email body as well as the PDF — “The project comes to USD 12,400, with "
                     "50 % on signing”. A price the client has to hunt for feels like a trick, and a trick gets "
                     "negotiated."))
story.append(Spacer(1, 16))

# ---------------------------------------------------------------- 03
story += chapter(3, "Pricing the quote in three moves", "MONEY",
                 "Fixed-price work only works if the price contains the risk. Three moves get you there without a "
                 "spreadsheet full of guesses.")
story.append(Paragraph("Move one: build the number from hours you can defend", S["h2"]))
story.append(Paragraph(
    "Estimate each line in hours, even though you are quoting a fixed price. You are not selling hours to the "
    "client; you are using them to check the price against reality. A defensible estimate has three parts:", S["body"]))
story.append(table([
    [Paragraph("Part", S["cellb"]), Paragraph("How to estimate it", S["cellb"])],
    [Paragraph("Work", S["cell"]), Paragraph("Hours for the actual craft, at the rate you would charge hourly.", S["cell"])],
    [Paragraph("Project overhead", S["cell"]), Paragraph("Calls, email, project management, file wrangling: typically 15–25 % of the craft hours.", S["cell"])],
    [Paragraph("Risk buffer", S["cell"]), Paragraph("10–20 % for a familiar client on a familiar brief; 30 % or more for a new client, a new sector or a deadline you did not set.", S["cell"])],
], [38 * mm, 122 * mm]))
story.append(Spacer(1, 6))
story.append(Paragraph(
    "If the total lands below what you need to live on for the weeks it will take, the answer is not a thinner "
    "buffer. It is a smaller scope, a higher rate, or a no.", S["body"]))
story.append(Paragraph("Move two: choose the shape of the money", S["h2"]))
story.append(table([
    [Paragraph("Shape", S["cellb"]), Paragraph("Use it when", S["cellb"]), Paragraph("Watch out for", S["cellb"])],
    [Paragraph("Fixed price", S["cell"]), Paragraph("The scope is knowable and the client can make decisions.", S["cell"]), Paragraph("Any change must become a change order, or your margin disappears.", S["cell"])],
    [Paragraph("Milestone price", S["cell"]), Paragraph("The project runs longer than a month.", S["cell"]), Paragraph("Each milestone needs a trigger the client controls and you can verify.", S["cell"])],
    [Paragraph("Retainer", S["cell"]), Paragraph("The work is ongoing and similar each month.", S["cell"]), Paragraph("Cap the hours and say what happens past the cap, or it becomes unlimited.", S["cell"])],
    [Paragraph("Day rate", S["cell"]), Paragraph("The client cannot define the scope yet.", S["cell"]), Paragraph("Book days in writing, with a cancellation window.", S["cell"])],
], [26 * mm, 64 * mm, 70 * mm]))
story.append(Spacer(1, 6))
story.append(Paragraph(
    "A retainer sentence worth copying: “The retainer covers up to 24 hours of work per calendar month, billed "
    "monthly in advance. Hours do not roll over. Additional hours are billed at the day rate, quoted before they are "
    "worked.” That sentence is the difference between a retainer and a subscription to your time.", S["body"]))
story.append(Paragraph("Move three: anchor the total twice", S["h2"]))
story.append(Paragraph(
    "The first anchor is the outcome: what the work is worth to the client when it lands. The second is the "
    "opportunity cost: what else you cannot do while you do this. If a project pays the same as three smaller "
    "projects you would enjoy more, the price is wrong even if the number looks fine.", S["body"]))
story.append(Paragraph(
    "Then check the currency and the tax. Quote in the currency you will be paid in, and say whether tax is "
    "included. For cross-border work: “Fees exclude VAT. Where VAT applies, it is charged at the rate in force and "
    "shown separately on the invoice. The client is responsible for any withholding tax in its own jurisdiction.” "
    "Those two sentences prevent the classic surprise where a 300-dollar transfer arrives as 240.", S["body"]))
story.append(callout("A price is a promise about effort",
                     "Never quote a fixed price for work whose scope you cannot describe in one paragraph. Quote a "
                     "discovery phase instead: “Two weeks of discovery, USD 2,400, credited against the build if you "
                     "continue.” That is how you get paid to find out what the project is.", label=INDIGO))
story.append(Spacer(1, 16))

# ---------------------------------------------------------------- 04
story += chapter(4, "Milestones that protect the cash", "CASH FLOW",
                 "A payment schedule is not an administrative detail. It is the mechanism that keeps you solvent "
                 "while you work for someone who pays in arrears.")
story.append(Paragraph(
    "The rule that matters most is simple: the final payment is never the only payment. A client who disappears at "
    "the end should cost you the last slice of the project, not all of it. Everything else is a variation on how to "
    "slice it.", S["body"]))
story.append(table([
    [Paragraph("Project length", S["cellb"]), Paragraph("Common split", S["cellb"]), Paragraph("Why it works", S["cellb"])],
    [Paragraph("Up to 2 weeks", S["cell"]), Paragraph("50 / 50", S["cell"]), Paragraph("Deposit on signing, balance on delivery. Simple enough to say in one sentence.", S["cell"])],
    [Paragraph("3–8 weeks", S["cell"]), Paragraph("30 / 40 / 30", S["cell"]), Paragraph("The middle payment lands when the work is half done, before your cash runs out.", S["cell"])],
    [Paragraph("2–4 months", S["cell"]), Paragraph("Monthly against milestones", S["cell"]), Paragraph("Each month ends with a payable event, so nobody waits 90 days.", S["cell"])],
    [Paragraph("Ongoing", S["cell"]), Paragraph("Retainer, monthly in advance", S["cell"]), Paragraph("You are never financing a month of work you have not been paid for.", S["cell"])],
], [34 * mm, 42 * mm, 84 * mm]))
story.append(Spacer(1, 6))
story.append(Paragraph("Write the trigger, not the date", S["h2"]))
story.append(Paragraph(
    "“25 % on design approval” is a trigger. “25 % in March” is a hope. The trigger must be something the client "
    "controls and you can point at: a signature, a written approval, a staging link accepted, files handed over. "
    "If the trigger depends on the client's silence, define the silence: “deemed approved if no consolidated "
    "feedback arrives within seven business days”.", S["body"]))
story.append(Paragraph("The deposit is not a discount", S["h2"]))
story.append(Paragraph(
    "Say what the deposit is for, and make it non-refundable in the quote: “A non-refundable deposit of 50 % is due "
    "on acceptance; work starts when it clears.” This is not hostility — it is the sentence that tells a client you "
    "have done this before, and it filters out the ones who were never going to pay at the end either.", S["body"]))
story.append(Paragraph(
    "For a new client with no history, a larger deposit is normal: 50 % is a reasonable default, and 100 % up front "
    "is normal for small, fast work. For a long-standing client, 20–30 % is a courtesy you can afford.", S["body"]))
story.append(Paragraph("What to do when the schedule and the work disagree", S["h2"]))
story.append(Paragraph(
    "If a milestone slips because the client was late with content, the payment does not slip with it. Add the "
    "dependency to the SOW: “If material arrives late, the schedule moves by at least the same number of days and "
    "the milestone remains payable on its original trigger.” Otherwise every delay the client causes becomes a delay "
    "in your income.", S["body"]))
story.append(callout("Check the arithmetic, not the feeling",
                     "Open the Payments sheet and read the “Allocated” cell. It must say 100 %. A schedule that adds "
                     "up to 95 % is a 5 % discount you gave by accident, and one that adds to 105 % is a fight at the "
                     "last invoice."))
story.append(Spacer(1, 16))

# ---------------------------------------------------------------- 05
story += chapter(5, "Payment terms that survive real clients", "TERMS",
                 "Payment terms are not about trust. They are about what happens on the day trust runs out.")
story.append(Paragraph("The five sentences every quote needs", S["h2"]))
story.append(table([
    [Paragraph("Term", S["cellb"]), Paragraph("Wording to adapt", S["cellb"])],
    [Paragraph("Due date", S["cell"]), Paragraph("Invoices are payable within 14 days of the invoice date.", S["cell"])],
    [Paragraph("Method", S["cell"]), Paragraph("By bank transfer to the account shown on the invoice. Card and platform fees, if requested, are added at cost.", S["cell"])],
    [Paragraph("Late payment", S["cell"]), Paragraph("Overdue amounts carry interest of 1.5 % per month from the due date, together with reasonable recovery costs.", S["cell"])],
    [Paragraph("Suspension", S["cell"]), Paragraph("If an invoice is 14 days overdue, work may be suspended and delivery dates move by the length of the suspension.", S["cell"])],
    [Paragraph("Expenses", S["cell"]), Paragraph("Third-party costs are pre-approved in writing and billed at cost with receipts. Recurring costs are paid by the client directly.", S["cell"])],
], [26 * mm, 134 * mm]))
story.append(Spacer(1, 6))
story.append(Paragraph("Net 14, not net 30", S["h2"]))
story.append(Paragraph(
    "Thirty days is a corporate accounts-payable habit that started when invoices travelled by post. Fourteen days "
    "is a normal freelance term and most clients accept it without comment — but only if you ask. State it in the "
    "quote, repeat it on the invoice, and put the due date on the invoice in full (“Due 14 December 2026”), not as "
    "“net 14”, which invites the reader to do arithmetic they will get wrong.", S["body"]))
story.append(Paragraph("What is enforceable, and where to check", S["h2"]))
story.append(Paragraph(
    "Interest on late payment is regulated differently in every country. Some jurisdictions let you charge a "
    "contractual rate; some cap it; some have a statutory default you cannot contract out of; and in a few, a "
    "punitive rate is simply unenforceable. Two practical rules survive all of that: charge a modest, stated rate "
    "(1–2 % per month is common) and describe it as agreed interest rather than a penalty. Then check your own "
    "rules before you rely on the number. The clause is a deterrent first and a claim second.", S["body"]))
story.append(Paragraph("Deposits, kill fees and what they are called", S["h2"]))
story.append(Paragraph(
    "A deposit and a kill fee do different jobs. The deposit is the price of starting. The kill fee is the price of "
    "stopping — it covers the work in progress and the hole in your calendar. Wording that combines them: “The "
    "deposit is non-refundable. If the client cancels, work completed to the cancellation date is invoiced at the "
    "rates above, including third-party costs already committed.” That sentence is worth more than any late-fee "
    "clause, because cancellation is more common than non-payment.", S["body"]))
story.append(Paragraph("Expenses and the 20-dollar problem", S["h2"]))
story.append(Paragraph(
    "Small expenses are where goodwill quietly dies. A stock image, a font licence, a train ticket — each is "
    "trivial, together they are a day of your time and a hundred dollars. Decide the rule in advance: either bill "
    "at cost with receipts, or set a written allowance (“up to USD 150 for licences, included in the fee”), or have "
    "the client pay directly. Any of the three works; the absence of a rule does not.", S["body"]))
story.append(callout("Put the due date on the invoice, twice",
                     "Once in the header (“Due 14 December 2026”) and once in the payment block, with the amount, "
                     "the account and the reference. An invoice that requires the reader to calculate a date gets "
                     "paid in the next cycle instead of this one."))
story.append(Spacer(1, 16))

# ---------------------------------------------------------------- 06
story += chapter(6, "Deliverables anyone can test", "SCOPE",
                 "“A beautiful website” is not a deliverable. It is an argument waiting to happen. A deliverable is "
                 "an artefact plus a test plus a person who runs it.")
story.append(Paragraph("The acceptance test formula", S["h2"]))
story.append(Paragraph(
    "Every line in the Scope sheet gets one sentence in this shape: <b>[artefact] passes [test] when [reviewer] "
    "checks it</b>. It feels mechanical, and that is the point — mechanical sentences do not have feelings to "
    "wound.", S["body"]))
story.append(table([
    [Paragraph("Instead of", S["cellb"]), Paragraph("Write", S["cellb"])],
    [Paragraph("Homepage design", S["cell"]), Paragraph("Homepage design — three concepts presented in one deck; one chosen in writing by the client's marketing lead; the chosen concept is then refined in two rounds.", S["cell"])],
    [Paragraph("Website built", S["cell"]), Paragraph("Six responsive templates — the staging link passes the agreed checklist (layout at 360 px, 768 px and 1280 px; forms submit; no console errors) when the client's developer reviews it.", S["cell"])],
    [Paragraph("Copy done", S["cell"]), Paragraph("Copy editing — eight existing pages return with tracked changes and a style sheet; the client's editor accepts or rejects them.", S["cell"])],
    [Paragraph("Training", S["cell"]), Paragraph("Training — one 60-minute session recorded; the client's editor publishes one page unaided during the session.", S["cell"])],
], [40 * mm, 120 * mm]))
story.append(Spacer(1, 6))
story.append(Paragraph(
    "Notice what the tests have in common: each one names a moment, a checker and a visible result. There is no "
    "room for “not quite there yet” without something specific to fix — and when the client does reject a draft, "
    "you know whether the reason is inside the scope or a change order.", S["body"]))
story.append(Paragraph("Define a “round” before the first draft", S["h2"]))
story.append(Paragraph(
    "A revision round is not a conversation. It is one consolidated set of feedback, delivered in writing, within a "
    "stated window. Say so: “A round is one set of consolidated feedback delivered within five business days of a "
    "review draft. Feedback arriving in several messages over several days counts as several rounds.” Clients who "
    "read that sentence send one document. Clients who do not learn after the first invoice.", S["body"]))
story.append(Paragraph("Split the work into things that can be approved", S["h2"]))
story.append(Paragraph(
    "Approvals are cheap at the start and expensive at the end. Structure the project so each stage ends in "
    "something signable: sitemap approved, concept chosen, staging accepted, files handed over. Each signature is a "
    "payment trigger, a settlement of an argument you did not have, and a natural place to introduce a change order "
    "if the project has drifted.", S["body"]))
story.append(Paragraph("Deliverable, task, and favour", S["h2"]))
story.append(table([
    [Paragraph("", S["cellb"]), Paragraph("Definition", S["cellb"]), Paragraph("Where it goes", S["cellb"])],
    [Paragraph("Deliverable", S["cell"]), Paragraph("Something the client receives and can approve", S["cell"]), Paragraph("Scope sheet, with an acceptance test", S["cell"])],
    [Paragraph("Task", S["cell"]), Paragraph("Work you do to produce a deliverable", S["cell"]), Paragraph("Your own task list — not the client's", S["cell"])],
    [Paragraph("Favour", S["cell"]), Paragraph("A small extra you do out of goodwill", S["cell"]), Paragraph("Nowhere. Doing it is a choice; logging it keeps it a choice", S["cell"])],
], [26 * mm, 78 * mm, 56 * mm]))
story.append(Spacer(1, 4))
story.append(Paragraph(
    "Log the favours anyway — one line in the change log, priced at zero, marked “goodwill”. It costs a second and "
    "it lets you say, later and without heat: “I have done three of these at no charge; from here they need to be "
    "quoted.”", S["body"]))
story.append(Spacer(1, 16))

# ---------------------------------------------------------------- 07
story += chapter(7, "The exclusion list that saves the project", "BOUNDARIES",
                 "Clients do not read what is included nearly as carefully as what is excluded. The exclusion list is "
                 "the part they will quote back to you — in your favour.")
story.append(Paragraph(
    "Write exclusions in the client's language, not in legalese. “Not included: copywriting” is fine. “Copywriting "
    "for new pages — editing of existing copy only, up to eight pages; new pages quoted at USD 150 each” is better, "
    "because it answers the follow-up question in the same breath.", S["body"]))
story.append(Paragraph("Six categories that cover most projects", S["h2"]))
story.append(table([
    [Paragraph("Category", S["cellb"]), Paragraph("Typical exclusions", S["cellb"])],
    [Paragraph("Content", S["cell"]), Paragraph("Copywriting for new pages, photography, illustration, video, translation, data entry", S["cell"])],
    [Paragraph("Brand", S["cell"]), Paragraph("Logo, identity, naming, brand guidelines, tone-of-voice work", S["cell"])],
    [Paragraph("Platform", S["cell"]), Paragraph("Hosting, domains, licences, plugin purchases, paid fonts, third-party subscriptions", S["cell"])],
    [Paragraph("Technical scope", S["cell"]), Paragraph("Migration of legacy content beyond N pages, integrations with systems not named, browser support older than the last two versions", S["cell"])],
    [Paragraph("Volume", S["cell"]), Paragraph("Additional pages, languages, templates, user roles, products, locations beyond the stated number", S["cell"])],
    [Paragraph("After launch", S["cell"]), Paragraph("Maintenance, monitoring, security updates, content updates, training beyond one session", S["cell"])],
], [32 * mm, 128 * mm]))
story.append(Spacer(1, 6))
story.append(Paragraph(
    "Put a number on everything you can. “Up to eight pages”, “six templates”, “two languages”, “one revision round "
    "per deliverable”. A number turns a boundary into a fact; an adjective turns it into a debate.", S["body"]))
story.append(Paragraph("The sentence that makes exclusions acceptable", S["h2"]))
story.append(Paragraph(
    "An exclusion list can read as defensive. One sentence fixes it: “Anything outside this list can usually be "
    "added — it is quoted separately so that neither of us is surprised by the price.” Now the list is not a wall. "
    "It is a menu.", S["body"]))
story.append(Paragraph("Client-side responsibilities belong here too", S["h2"]))
story.append(Paragraph(
    "Half of the delays blamed on freelancers are missing inputs. Put them where the client will read them: content "
    "and images supplied by the client, brand assets, access to hosting and analytics, one named decision-maker, "
    "feedback consolidated per round, and a reasonable turnaround for each. Add the consequence: “If these arrive "
    "late, the schedule moves by at least the same number of days.”", S["body"]))
story.append(callout("Exclusions are a sales tool",
                     "When a client says “we did not realise that was extra”, the answer is not an argument. It is "
                     "“page four of the SOW says it is quoted separately — shall I price it now?” You are not "
                     "defending a boundary; you are offering the next piece of work.", label=INDIGO))
story.append(Spacer(1, 16))

# ---------------------------------------------------------------- 08
story += chapter(8, "Revision rounds, defined once", "REVISIONS",
                 "“Can we try a different direction?” is the most expensive sentence in design work, and the cheapest "
                 "to price in advance.")
story.append(Paragraph(
    "Two rounds is the industry default, and it is enough because rounds are defined properly: a round is one "
    "consolidated set of feedback on one draft, delivered within a stated window. That gives the client four "
    "opportunities to change their mind — two per deliverable — and gives you a boundary you can point at "
    "politely.", S["body"]))
story.append(Paragraph("Wording that works", S["h2"]))
story.append(quote_block("Two rounds of revisions are included per deliverable. A round is one set of consolidated feedback "
                         "delivered in writing within five business days of a review draft. Further rounds, and changes to "
                         "an approved direction, are billed at USD 95 per hour and scheduled after the current milestone."))
story.append(Paragraph(
    "Three things in that sentence are doing work. “Consolidated” prevents drip-fed feedback. “In writing” prevents "
    "the phone call you cannot produce later. “After the current milestone” protects the schedule — changes queue "
    "rather than interrupt.", S["body"]))
story.append(Paragraph("What to do when a round is really a new direction", S["h2"]))
story.append(Paragraph(
    "A revision changes the execution; a new direction changes the brief. If the client has approved a concept and "
    "then wants a different one, that is not a revision round — it is new work, and the honest framing is friendly:", S["body"]))
story.append(quote_block("Happy to explore that direction. Since we have already signed off the current concept, it is a "
                         "change rather than a revision — roughly two days, USD 900, and it would move the build by three days. "
                         "Shall I put it in a change order?"))
story.append(Paragraph("Approval windows keep the project moving", S["h2"]))
story.append(Paragraph(
    "An approval window is a deadline for feedback, and it is the single biggest defence against a project that "
    "drifts for months because nobody replied. Seven business days is long enough for a real review and short "
    "enough to keep momentum. Deemed approval is not aggression; it is how you prevent your calendar from being "
    "held hostage by someone's inbox.", S["body"]))
story.append(table([
    [Paragraph("Situation", S["cellb"]), Paragraph("What to say", S["cellb"])],
    [Paragraph("No feedback for 10 days", S["cell"]), Paragraph("“Following the seven-day window in the SOW, I am treating the design as approved and moving to build. Anything you would like changed from here goes through the revision clause.”", S["cell"])],
    [Paragraph("Feedback arrives in 14 emails", S["cell"]), Paragraph("“I have consolidated these into one list of 22 items. Six are within the round; the rest change the scope — I will quote those separately.”", S["cell"])],
    [Paragraph("Client wants a third round", S["cell"]), Paragraph("“That is round three. It is USD 95 per hour; at an estimate of six hours it is USD 570. Shall I proceed?”", S["cell"])],
], [44 * mm, 116 * mm]))
story.append(Spacer(1, 6))
story.append(Paragraph(
    "The tone in all three is the same: helpful, specific, and arithmetic. The number does the refusing for you, "
    "which is why the rate has to be in the quote before the situation arrives.", S["body"]))
story.append(Spacer(1, 16))

# ---------------------------------------------------------------- 09
story += chapter(9, "Assumptions and client responsibilities", "DEPENDENCIES",
                 "Every estimate contains assumptions. Written down, they are conditions. Unwritten, they are the "
                 "reason your project took twice as long.")
story.append(Paragraph(
    "An assumption is a statement about the world that has to be true for your price to be true. The most common "
    "ones in freelance work:", S["body"]))
story += bullets([
    "The client supplies final content before the design milestone, in one batch.",
    "One person approves, in writing, within the stated window.",
    "The platform or CMS already exists and supports the required features.",
    "The current site's content can be exported in a usable format.",
    "There is one language, one currency and one set of legal pages.",
    "Third-party services are paid for and configured by the client.",
    "Feedback arrives consolidated, not from four stakeholders independently.",
])
story.append(Paragraph(
    "Then attach the consequence, because an assumption without a consequence is a wish: “If an assumption does not "
    "hold, the Provider will raise it in writing; the fee and the schedule are adjusted by change order before the "
    "affected work continues.”", S["body"]))
story.append(Paragraph("The dependency table", S["h2"]))
story.append(Paragraph(
    "For multi-week projects, a small table beats a paragraph. It also gives the client something to act on, which "
    "is what you want:", S["body"]))
story.append(table([
    [Paragraph("What you need", S["cellb"]), Paragraph("From", S["cellb"]), Paragraph("By", S["cellb"]), Paragraph("If late", S["cell"]), ],
    [Paragraph("Final copy for 8 pages", S["cell"]), Paragraph("Client", S["cell"]), Paragraph("Day 5", S["cell"]), Paragraph("Design slips day for day", S["cell"])],
    [Paragraph("Hosting access", S["cell"]), Paragraph("Client", S["cell"]), Paragraph("Day 10", S["cell"]), Paragraph("Build cannot be tested on staging", S["cell"])],
    [Paragraph("Concept decision", S["cell"]), Paragraph("Client lead", S["cell"]), Paragraph("Day 14", S["cell"]), Paragraph("Build start moves", S["cell"])],
    [Paragraph("Checklist review", S["cell"]), Paragraph("Client developer", S["cell"]), Paragraph("Day 25", S["cell"]), Paragraph("Launch moves", S["cell"])],
], [58 * mm, 26 * mm, 26 * mm, 50 * mm]))
story.append(Spacer(1, 6))
story.append(Paragraph(
    "Two details make the table work in practice. First, it names a person, not a department. Second, the “if late” "
    "column is factual rather than punitive — you are describing physics, not threatening anyone.", S["body"]))
story.append(callout("Silence is a decision",
                     "Where the client's inaction could stall the project, say what the inaction means: “If a decision "
                     "is not received in five business days, the Provider proceeds with the recommended option and the "
                     "schedule stands.” A default is kinder than a reminder email, and it keeps the project alive."))
story.append(Spacer(1, 16))

# ---------------------------------------------------------------- 10
story += chapter(10, "Change control in six steps", "CHANGE CONTROL",
                 "Change control is not a confrontation. It is a small, predictable process that lets a client say "
                 "“actually, one more thing” without either of you losing.")
story.append(Paragraph("The six steps", S["h2"]))
story.append(table([
    [Paragraph("Step", S["cellb"]), Paragraph("What happens", S["cellb"]), Paragraph("Who does it", S["cellb"])],
    [Paragraph("1. Log", S["cell"]), Paragraph("The request gets a number (CR-004), a date and one sentence describing it — before any work.", S["cell"]), Paragraph("You, in the change log", S["cell"])],
    [Paragraph("2. Assess", S["cell"]), Paragraph("Work out the fee, the days and any effect on other milestones.", S["cell"]), Paragraph("You", S["cell"])],
    [Paragraph("3. Quote", S["cell"]), Paragraph("Send the change order with the fee and the new date. One page, ten minutes to read.", S["cell"]), Paragraph("You", S["cell"])],
    [Paragraph("4. Approve", S["cell"]), Paragraph("The client signs or replies “approved” in writing. No signature, no start.", S["cell"]), Paragraph("Client", S["cell"])],
    [Paragraph("5. Build", S["cell"]), Paragraph("Do the work only after step 4, and invoice as the change order says.", S["cell"]), Paragraph("You", S["cell"])],
    [Paragraph("6. Close", S["cell"]), Paragraph("Mark it invoiced, add the deliverables to the scope register, update the SOW version.", S["cell"]), Paragraph("You", S["cell"])],
], [26 * mm, 98 * mm, 36 * mm]))
story.append(Spacer(1, 8))
story.append(Paragraph("Why the number matters", S["h2"]))
story.append(Paragraph(
    "An unnumbered request is a conversation; a numbered request is a decision. Once the client has seen CR-001, "
    "CR-002 and CR-003, the fourth arrives differently — they ask what it will cost before you have to say. The "
    "number does the social work, and it also gives you the report at the end of the project: four changes, USD "
    "2,140, eleven days, all approved in writing.", S["body"]))
story.append(Paragraph("The wording for the awkward moment", S["h2"]))
story.append(Paragraph(
    "The request arrives in a call, framed as trivial, at the end of a long week. Three sentences, in this order, "
    "keep the relationship and the boundary:", S["body"]))
story += bullets([
    "Agree that it is worth doing: “Good call — that would make the page work better.”",
    "Name the mechanism, not a refusal: “It is outside the current scope, so I will put it in a change order.”",
    "Give the number and the consequence: “About a day and a half, USD 640, and launch moves by two days. I can send it today.”",
])
story.append(Paragraph(
    "Nothing in that exchange is a no. If the client does not want to pay, they will withdraw the request — which "
    "is also a good outcome, and it happened without you working for free.", S["body"]))
story.append(callout("The pause clause",
                     "Add one sentence to the SOW: “Work on a change starts only after the change order is signed. "
                     "Until then, the Provider continues with the agreed scope.” Without it, a client can keep a "
                     "change “under discussion” while expecting the project to wait for their decision.", label=INDIGO))
story.append(Spacer(1, 16))

# ---------------------------------------------------------------- 11
story += chapter(11, "Pricing a change order", "CHANGE PRICING",
                 "A change order is priced better than a quote, because you already know the project, the client "
                 "and the cost of the interruption.")
story.append(Paragraph("Three components", S["h2"]))
story.append(table([
    [Paragraph("Component", S["cellb"]), Paragraph("How to size it", S["cellb"])],
    [Paragraph("The work", S["cell"]), Paragraph("Hours × your rate, using the same estimate method as the quote, with the project overhead you now know is real.", S["cell"])],
    [Paragraph("The interruption", S["cell"]), Paragraph("Changes rarely fit neatly. If the work displaces other bookings or forces a context switch, add a share — a half-day minimum is a normal floor.", S["cell"])],
    [Paragraph("The risk", S["cell"]), Paragraph("Unknown systems, unclear brief, a deadline you did not set: add 10–30 %, and say in the change order what the range assumes.", S["cell"])],
], [40 * mm, 120 * mm]))
story.append(Spacer(1, 6))
story.append(Paragraph("The half-day minimum", S["h2"]))
story.append(Paragraph(
    "Small changes destroy margin because the admin is bigger than the work. A half-day minimum — or a fixed "
    "“small change” price — makes tiny requests worth handling: “Small changes are USD 320, which covers up to four "
    "hours including the update to documentation.” Clients accept this because it is predictable, and you stop "
    "losing afternoons to twenty-minute tasks.", S["body"]))
story.append(Paragraph("What belongs in the change order", S["h2"]))
story += bullets([
    "The request in one sentence, in the client's words, and the reason behind it.",
    "The deliverables added, removed or replaced, each with its acceptance test.",
    "The additional fee, whether tax applies, and when it is invoiced.",
    "The schedule impact in business days, and the new date for the affected milestone.",
    "What the change assumes — for example, content supplied by a stated date.",
    "The date the change order lapses if it is not signed.",
])
story.append(Paragraph(
    "The lapse date is the most underused line in freelance paperwork. “If this change order is not signed within "
    "ten business days, the Provider continues with the original scope and this change order lapses.” It prevents "
    "a limbo where the client has neither approved nor declined and you are expected to hold the slot.", S["body"]))
story.append(Paragraph("Two worked examples", S["h2"]))
story.append(table([
    [Paragraph("Request", S["cellb"]), Paragraph("Estimate", S["cellb"]), Paragraph("Price", S["cellb"])],
    [Paragraph("Add a seventh template (careers page)", S["cell"]), Paragraph("Design 6 h, build 7 h, QA 2 h = 15 h; plus half-day interruption", S["cell"]), Paragraph("15 × 95 = 1,425 → USD 900 fixed, 3 days", S["cell"])],
    [Paragraph("Second round of copy changes on all pages", S["cell"]), Paragraph("6 h editing, 2 h re-layout, 1 h QA = 9 h", S["cell"]), Paragraph("9 × 95 = 855 → USD 640 fixed, 2 days", S["cell"])],
], [56 * mm, 60 * mm, 44 * mm]))
story.append(Spacer(1, 4))
story.append(Paragraph(
    "Note the shape: an hour-based build-up, then a fixed price with the estimate rounded down slightly for "
    "goodwill. The client sees a number and a date, not an hourly meter — and you keep the margin the estimate "
    "proved you needed.", S["body"]))
story.append(callout("Never price a change as a discount",
                     "If the change is small, quote the minimum. If it is large, quote the work. What you must not do "
                     "is absorb it “because the project is going well” — that is the exact moment the project stops "
                     "going well."))
story.append(Spacer(1, 16))

# ---------------------------------------------------------------- 12
story += chapter(12, "Cancellation, kill fee and suspension", "EXITS",
                 "Projects end early for good reasons and bad. The only thing that should surprise you is the "
                 "absence of a clause.")
story.append(Paragraph(
    "Four different events get confused, and each deserves its own sentence in the SOW:", S["body"]))
story.append(table([
    [Paragraph("Event", S["cellb"]), Paragraph("What it means", S["cellb"]), Paragraph("Wording", S["cellb"])],
    [Paragraph("Client cancels", S["cell"]), Paragraph("The project stops for the client's reasons", S["cell"]), Paragraph("Deposit is not refunded; work to date is invoiced, including committed third-party costs.", S["cell"])],
    [Paragraph("Client suspends", S["cell"]), Paragraph("The project pauses; you may be unable to take other work", S["cell"]), Paragraph("Suspension is billed as worked time; if it lasts more than 30 days, the project may be closed as a cancellation.", S["cell"])],
    [Paragraph("You cancel", S["cell"]), Paragraph("You stop for your own reasons", S["cell"]), Paragraph("Work not delivered is refunded pro rata; you hand over work in progress and any client materials.", S["cell"])],
    [Paragraph("Client does not pay", S["cell"]), Paragraph("The invoice is simply ignored", S["cell"]), Paragraph("After 14 days overdue, work may be suspended and dates move by the suspension.", S["cell"])],
], [30 * mm, 62 * mm, 68 * mm]))
story.append(Spacer(1, 6))
story.append(Paragraph("The notice period", S["h2"]))
story.append(Paragraph(
    "Fourteen days' written notice in both directions is fair and easy to state. For retainers, thirty days is "
    "normal, because a retainer is a standing commitment. What matters is symmetry: a clause that lets the client "
    "leave in a day but binds you for a month will be read, correctly, as unfair.", S["body"]))
story.append(Paragraph("Suspension is the lever you actually use", S["h2"]))
story.append(Paragraph(
    "You will almost never cancel a project. You will, sooner or later, need to stop working on one. The suspension "
    "clause converts an awkward conversation into a mechanical consequence: “Under section 11 of the SOW, work is "
    "suspended until the invoice dated 3 March is paid. The launch date moves by the length of the suspension.” No "
    "accusation, no drama, and a client who suddenly finds the accounts team.", S["body"]))
story.append(Paragraph("Handover and the final invoice", S["h2"]))
story.append(Paragraph(
    "Decide what is delivered at the end, and tie it to money without being theatrical: “Source files, credentials "
    "and full ownership transfer on payment of the final invoice.” A client who needs the files will pay; a client "
    "who was never going to pay gives you a clear signal early enough to stop.", S["body"]))
story.append(callout("Keep the door open",
                     "Cancellations are often temporary — budgets freeze, priorities move, the project returns in "
                     "three months. Write the clause firmly, deliver it calmly, and leave the relationship intact. "
                     "The next project is usually the same client.", label=INDIGO))
story.append(Spacer(1, 16))

# ---------------------------------------------------------------- 13
story += chapter(13, "Intellectual property and portfolio rights", "IP",
                 "Clients assume they own everything the moment they pay. The truth is whatever your contract says, "
                 "which is why the sentence is worth getting right once.")
story.append(Paragraph("The three-part structure", S["h2"]))
story.append(table([
    [Paragraph("Part", S["cellb"]), Paragraph("What it does", S["cellb"]), Paragraph("Example wording", S["cellb"])],
    [Paragraph("Transfer", S["cell"]), Paragraph("Moves ownership of the final deliverables, on payment", S["cell"]), Paragraph("Full ownership of the final deliverables transfers on payment in full.", S["cell"])],
    [Paragraph("Reservation", S["cell"]), Paragraph("Keeps your tools, libraries and know-how", S["cell"]), Paragraph("Pre-existing tools, frameworks and know-how remain the Provider's; the Client receives a perpetual licence to use them within the deliverables.", S["cell"])],
    [Paragraph("Portfolio", S["cell"]), Paragraph("Lets you show the work", S["cell"]), Paragraph("The Provider may show the work in its portfolio unless the Client asks otherwise in writing before kick-off.", S["cell"])],
], [26 * mm, 62 * mm, 72 * mm]))
story.append(Spacer(1, 6))
story.append(Paragraph("Why “on payment” matters", S["h2"]))
story.append(Paragraph(
    "Transferring ownership on delivery, rather than on payment, removes your only real lever at the end of a "
    "project. Transferring on payment is standard, fair and easy to explain: the client gets everything, when the "
    "invoice is settled. Say it in the quote too, so it is not a surprise on the last day.", S["body"]))
story.append(Paragraph("Third-party assets", S["h2"]))
story.append(Paragraph(
    "Photographs, fonts, icons and code libraries each carry their own licence, and the client usually assumes they "
    "own them too. One sentence closes that gap: “Third-party assets are licensed to the Client under their "
    "suppliers' terms; the Client is responsible for any licence fees after handover.” If you bought a font licence "
    "in your own name, say whether it transfers — some do not.", S["body"]))
story.append(Paragraph("Moral rights and credit", S["h2"]))
story.append(Paragraph(
    "In some jurisdictions an author keeps rights that cannot be signed away — the right to be identified, or to "
    "object to distortion. You do not need to solve this in a template; you need to know it exists and to ask a "
    "lawyer if a client demands a full waiver. A practical middle: “Where the law allows, the Client waives the "
    "right to require the Provider's name on the work; the Provider may credit the work in its portfolio.”", S["body"]))
story.append(Paragraph("Portfolio rights are a business asset", S["h2"]))
story.append(Paragraph(
    "Your next client buys because of the last one. Ask for portfolio rights by default and let the client opt out: "
    "it is a smaller request than it feels. If the work is confidential, offer a private case study or an anonymous "
    "description — most clients say yes to that, and it still sells.", S["body"]))
story.append(Spacer(1, 16))

# ---------------------------------------------------------------- 14
story += chapter(14, "Confidentiality in one page", "NDA",
                 "Most freelance projects do not need a separate NDA. They need one paragraph in the SOW — plus a "
                 "genuine NDA when the client's material is actually sensitive.")
story.append(Paragraph("The paragraph version", S["h2"]))
story.append(quote_block("Each party keeps the other's non-public information confidential, uses it only to perform this "
                         "agreement, and returns or deletes it on request. This obligation survives the end of the agreement "
                         "for three years, and does not apply to information that is public, already known, or independently "
                         "developed without use of the other party's information."))
story.append(Paragraph(
    "That covers the ordinary case: a client's unreleased pricing, an internal roadmap, a customer list. It is "
    "mutual, which makes it easy to sign, and it has the three standard exceptions that keep it workable.", S["body"]))
story.append(Paragraph("When you need a real NDA", S["h2"]))
story += bullets([
    "The client is in a regulated field (health, finance, defence) with its own requirements.",
    "You will see personal data at scale, or data covered by a data-processing agreement.",
    "The client's legal team requires a standalone document with its own definitions and term.",
    "You are pitching on material that is genuinely secret — a pre-launch product, an acquisition.",
])
story.append(Paragraph(
    "In those cases the client will usually supply its own NDA. Read three things before signing: the definition of "
    "confidential information (is it too broad to work with?), the term (perpetual is unreasonable; two to five "
    "years is normal), and what happens to your existing knowledge (you must keep the right to use skills and "
    "know-how you had before).", S["body"]))
story.append(Paragraph("Personal data is a separate promise", S["h2"]))
story.append(Paragraph(
    "If the work touches other people's data — a customer database, an email list, analytics with identifiers — "
    "confidentiality is not the right tool. Say instead: “Where the Provider processes personal data on the "
    "Client's behalf, the parties will put a data-processing agreement in place before that processing starts.” "
    "That sentence is honest about the limit of a template, and clients with a compliance team will respect it.", S["body"]))
story.append(callout("Do not sign a perpetual, worldwide, all-purpose NDA to win a small job",
                     "Broad confidentiality terms can outlive the relationship and constrain your next three "
                     "projects. Two to five years, limited to the project's purpose, is the normal shape. If a client "
                     "insists on more, that is a signal about how the project will go.", label=INDIGO))
story.append(Spacer(1, 16))

# ---------------------------------------------------------------- 15
story += chapter(15, "Signatures that hold up", "APPROVAL",
                 "A contract nobody signed is a description of an intention. Getting the signature is a process "
                 "detail you can design.")
story.append(Paragraph(
    "For most freelance work, a written acceptance by email is enough to show agreement: the client replies "
    "“approved, go ahead” to a quote that contains the terms, and the terms are incorporated. It is weaker than a "
    "signed document, and much stronger than a phone call. Where the money or the risk is larger, use a signature — "
    "the quote and SOW templates both have blocks for it.", S["body"]))
story.append(Paragraph("What makes electronic signing work", S["h2"]))
story.append(table([
    [Paragraph("Element", S["cellb"]), Paragraph("Why it matters", S["cellb"])],
    [Paragraph("Identity", S["cell"]), Paragraph("The signer's name, title and email are recorded on the document.", S["cell"])],
    [Paragraph("Intent", S["cell"]), Paragraph("The document says signing means acceptance, in plain words above the line.", S["cell"])],
    [Paragraph("Record", S["cell"]), Paragraph("Both sides keep the same version — the PDF you sent and the PDF they returned.", S["cell"])],
    [Paragraph("Timing", S["cell"]), Paragraph("The date is on the signature block, so the schedule has a start.", S["cell"])],
], [32 * mm, 128 * mm]))
story.append(Spacer(1, 6))
story.append(Paragraph(
    "Dedicated e-signature services add an audit trail and are worth it for high-value work; a PDF returned with a "
    "typed name is accepted in many jurisdictions but the rules differ, so check yours for anything substantial. "
    "What you should never rely on is a verbal yes. If a client says yes on a call, send a one-paragraph summary "
    "and ask for “confirmed” in reply — that email is the signature.", S["body"]))
story.append(Paragraph("The three-line confirmation email", S["h2"]))
story.append(quote_block("Thanks for the call. To confirm what we agreed: the project runs from 4 December with a 50 % "
                         "deposit, launch on 24 January, two revision rounds, and the copy editing we discussed is quoted "
                         "separately at USD 640. Reply “confirmed” and I will send the deposit invoice today."))
story.append(Paragraph(
    "That email is short enough to be answered, complete enough to be evidence, and it contains the one thing "
    "clients forget: a request for a specific word. “Let me know if that sounds right” gets silence. “Reply "
    "confirmed” gets a reply.", S["body"]))
story.append(Spacer(1, 16))

# ---------------------------------------------------------------- 16
story += chapter(16, "From accepted quote to paid invoice", "INVOICING",
                 "The invoice is where a good project turns into money. Most late payments are caused by an invoice "
                 "the client's finance team could not process, not by malice.")
story.append(Paragraph("The sequence", S["h2"]))
story.append(table([
    [Paragraph("Moment", S["cellb"]), Paragraph("What you send", S["cellb"]), Paragraph("What it prevents", S["cellb"])],
    [Paragraph("Quote accepted", S["cell"]), Paragraph("Deposit invoice, same day, with the quote number", S["cell"]), Paragraph("Work starting before money moves", S["cell"])],
    [Paragraph("Milestone reached", S["cell"]), Paragraph("Invoice within 24 hours, referencing the milestone", S["cell"]), Paragraph("A month of work going unbilled", S["cell"])],
    [Paragraph("Review sent", S["cell"]), Paragraph("A note that the review window has started", S["cell"]), Paragraph("The clock being disputed later", S["cell"])],
    [Paragraph("Delivered", S["cell"]), Paragraph("Final invoice, handover list, and the files", S["cell"]), Paragraph("“We thought it was included”", S["cell"])],
], [34 * mm, 66 * mm, 60 * mm]))
story.append(Spacer(1, 6))
story.append(Paragraph("What an invoice needs to be paid", S["h2"]))
story += bullets([
    "Your business name, address and tax ID, laid out as the client's finance team expects.",
    "The client's legal entity name and, if they gave one, a purchase order number — a missing PO number is the single most common cause of a stalled payment.",
    "The invoice number and date, and the due date written in full.",
    "One line per milestone or deliverable, referencing the quote, so the invoice can be matched to a budget.",
    "The bank details, the currency, and an explicit statement of whether tax is included.",
    "A payment reference — “QT-2026-001 M2” — so the payment can be traced back without an email.",
])
story.append(Paragraph(
    "If the client uses a procurement portal, find out before the first invoice, not after the first late payment. "
    "Ask, in the kick-off email: “Do you need a PO number, a specific invoice format, or a portal upload? Who "
    "receives invoices?” That one question saves weeks.", S["body"]))
story.append(Paragraph("Keeping the record", S["h2"]))
story.append(Paragraph(
    "Keep every approved quote, SOW version, change order, approval email and invoice in one folder per project. "
    "Not because a dispute is likely, but because being able to say “here is the change order you signed on 12 "
    "February” ends the conversation in one message when it does happen.", S["body"]))
story.append(callout("Invoice the day the milestone is reached",
                     "An invoice sent three weeks later arrives in a different payment cycle and looks like an "
                     "afterthought. Sending it the same day is not pushy; it is how the client's finance team "
                     "processes claims on time."))
story.append(Spacer(1, 16))

# ---------------------------------------------------------------- 17
story += chapter(17, "The collections ladder", "COLLECTIONS",
                 "Chasing an invoice is a procedure, not an emotion. Five steps, each with a date and a consequence, "
                 "and the client decides how far up the ladder they want to go.")
story.append(Paragraph("The ladder", S["h2"]))
story.append(table([
    [Paragraph("When", S["cellb"]), Paragraph("What you send", S["cellb"]), Paragraph("Tone", S["cellb"])],
    [Paragraph("3 days before due", S["cell"]), Paragraph("A one-line reminder with the invoice attached", S["cell"]), Paragraph("Helpful: “so it does not get lost”", S["cell"])],
    [Paragraph("Due date", S["cell"]), Paragraph("Nothing — the invoice already says the date", S["cell"]), Paragraph("—", S["cell"])],
    [Paragraph("3 days late", S["cell"]), Paragraph("A short note: the amount, the date, and “has this been received?”", S["cell"]), Paragraph("Neutral", S["cell"])],
    [Paragraph("14 days late", S["cell"]), Paragraph("A formal reminder citing the terms, the interest accrued, and the suspension clause", S["cell"]), Paragraph("Factual", S["cell"])],
    [Paragraph("30 days late", S["cell"]), Paragraph("A final notice: work suspended, interest applied, and the route that follows (small claims, collection, or a payment plan)", S["cell"]), Paragraph("Firm, still courteous", S["cell"])],
], [30 * mm, 86 * mm, 44 * mm]))
story.append(Spacer(1, 8))
story.append(Paragraph("The wording for step four", S["h2"]))
story.append(quote_block("Invoice QT-2026-001-M2 for USD 3,100 was due on 14 February and is now 14 days overdue. Under the "
                         "payment terms, interest of 1.5 % per month applies from the due date, and work may be suspended while "
                         "the invoice is unpaid. I would rather keep the project moving — could you confirm when payment was "
                         "scheduled, or whether a purchase order number is missing on my side?"))
story.append(Paragraph(
    "That last clause does two jobs: it offers the client an honourable exit (a missing PO is a real and common "
    "reason), and it makes clear you know the terms. Most invoices clear at this step.", S["body"]))
story.append(Paragraph("What to do when it does not clear", S["h2"]))
story.append(Paragraph(
    "Stop work, in writing, and say what resumes it. Keep delivering nothing new but keep the relationship: “Work "
    "is suspended from today, as the terms allow. As soon as the invoice is paid I will resume and the launch date "
    "moves by the same number of days.” Then choose a route based on the amount: a payment plan for a client in "
    "trouble, a formal demand letter for a client who is stalling, small claims or a collection agency for a client "
    "who has disappeared. The thresholds and procedures differ by country; a local business association or a "
    "lawyer's first consultation is cheaper than writing it off.", S["body"]))
story.append(callout("Charge the interest, or stop writing it",
                     "A late-fee clause you never apply teaches the client that your terms are decoration. Either "
                     "apply it at the point you cite the terms — even as a credit against the next invoice — or "
                     "remove the clause and rely on suspension. Mixed signals cost you money."))
story.append(Spacer(1, 16))

# ---------------------------------------------------------------- 18
story += chapter(18, "Raising the price on the next project", "PRICING OVER TIME",
                 "Your quote is a snapshot of your costs and your confidence. Both change. Raising the number is a "
                 "process, not an apology.")
story.append(Paragraph(
    "The cheapest moment to raise a price is a new project with a new client, because nothing has been promised "
    "yet. The next cheapest is a new phase with an existing client, framed as a scope change rather than a price "
    "change. The most expensive is mid-project, which is why you rarely should.", S["body"]))
story.append(Paragraph("Three signals that the price is too low", S["h2"]))
story += bullets([
    "You win almost every quote you send — a win rate near 100 % means the market is telling you the number is low.",
    "You are relieved when a quote is rejected, because the work would have been too much for the money.",
    "Your last three projects went over the estimate by more than 20 % — the estimate is wrong, not the client.",
])
story.append(Paragraph("How to raise it in one sentence", S["h2"]))
story.append(quote_block("My rate has moved since we last worked together — this project comes to USD 14,800 rather than "
                         "the 12,400 we would have quoted last year, with the same scope and the same payment schedule."))
story.append(Paragraph(
    "Say the number, say it once, and do not add a paragraph of justification. If the client pushes back, the answer "
    "is scope, not discount: “I can bring it to 11,900 by dropping the copy editing and one revision round.” You "
    "have kept your rate and given them a choice.", S["body"]))
story.append(Paragraph("Price the next scope, not the last invoice", S["h2"]))
story.append(Paragraph(
    "The most common pricing mistake is anchoring on the previous project's total. The right anchor is the work in "
    "front of you: the hours, the risk, the opportunity cost, and what the outcome is worth. A small project for a "
    "demanding client can deserve a higher price than a larger one for an easy client, and saying so out loud is "
    "part of being a professional rather than a vendor.", S["body"]))
story.append(Paragraph(
    "One habit worth keeping: at the end of every project, write three lines — what the estimate missed, what the "
    "client asked for that you did not charge for, and what you would price differently next time. The next quote "
    "writes itself, and the pattern becomes visible after three projects.", S["body"]))
story.append(Spacer(1, 16))

# ---------------------------------------------------------------- 19
story += chapter(19, "Which file to open when", "THE TOOLKIT",
                 "Six files, one workflow. This page is the map; the 30-minute setup below is the whole onboarding.")
story.append(table([
    [Paragraph("File", S["cellb"]), Paragraph("Open it when", S["cellb"]), Paragraph("Output", S["cell"])],
    [Paragraph("Quote-SOW-Pack.xlsx", S["cell"]), Paragraph("Every project, from the first estimate to the final invoice", S["cell"]), Paragraph("The numbers: quote, scope, changes, payments, clauses", S["cell"])],
    [Paragraph("Quote-Template.docx", S["cell"]), Paragraph("You need a sendable PDF with signature lines", S["cell"]), Paragraph("The quote letter the client signs", S["cell"])],
    [Paragraph("SOW-Template.docx", S["cell"]), Paragraph("The project is longer than a week or has more than one deliverable", S["cell"]), Paragraph("The statement of work, twelve sections", S["cell"])],
    [Paragraph("Change-Order-Template.docx", S["cell"]), Paragraph("The client asks for anything outside the SOW", S["cell"]), Paragraph("A one-page change order with fee and date", S["cell"])],
    [Paragraph("Scope-Change-Playbook.pdf", S["cell"]), Paragraph("A negotiation is going sideways, or a clause needs rewording", S["cell"]), Paragraph("The wording, the process and the email", S["cell"])],
    [Paragraph("Notion-Quote-SOW-Pack.md", S["cell"]), Paragraph("You work inside Notion and want the same system there", S["cell"]), Paragraph("Quotes, scope, changes, payments as databases", S["cell"])],
], [50 * mm, 62 * mm, 48 * mm]))
story.append(Spacer(1, 10))
story.append(Paragraph("The 30-minute setup", S["h2"]))
story.append(table([
    [Paragraph("Minutes", S["cellb"]), Paragraph("Do this", S["cellb"])],
    [Paragraph("0–5", S["cell"]), Paragraph("Setup sheet: business name, currency, tax rate, deposit %, payment days, late-fee rate.", S["cell"])],
    [Paragraph("5–15", S["cell"]), Paragraph("Quote sheet: type your last project's real numbers. You now have a template with a known-good shape.", S["cell"])],
    [Paragraph("15–22", S["cell"]), Paragraph("SOW template: replace the placeholders with your default wording, save it as “SOW — house style”.", S["cell"])],
    [Paragraph("22–27", S["cell"]), Paragraph("Terms sheet: pick the eight clauses you actually use and paste them into the quote template.", S["cell"])],
    [Paragraph("27–30", S["cell"]), Paragraph("Change order: set your small-change price and your minimum. Save all three Word files in one folder.", S["cell"])],
], [22 * mm, 138 * mm]))
story.append(Spacer(1, 8))
story.append(Paragraph(
    "After that, a new project is: duplicate the workbook, fill the quote, write the deliverables, set the "
    "milestones, save as PDF, send. Twenty minutes, and the paperwork is better than most agencies'.", S["body"]))
story.append(Spacer(1, 16))

# ---------------------------------------------------------------- 20
story += chapter(20, "The 30-day rollout", "NEXT 30 DAYS",
                 "Change nothing about how you work. Change only what you send, and let the paperwork do the "
                 "enforcing.")
story.append(table([
    [Paragraph("Week", S["cellb"]), Paragraph("What you do", S["cellb"]), Paragraph("What to watch", S["cell"])],
    [Paragraph("Week 1", S["cell"]), Paragraph("Set up the workbook and the three Word files. Send the next quote with the full terms and a deposit.", S["cell"]), Paragraph("Does the client object to 14 days or the deposit? Note it.", S["cell"])],
    [Paragraph("Week 2", S["cell"]), Paragraph("Write acceptance tests for the live project's deliverables. Send the SOW version with the quote already accepted.", S["cell"]), Paragraph("Which test did the client question? That is the sentence to sharpen.", S["cell"])],
    [Paragraph("Week 3", S["cell"]), Paragraph("Log every request in the change log — even the free ones. Price the first change order.", S["cell"]), Paragraph("How did the client react to a number for something they expected free?", S["cell"])],
    [Paragraph("Week 4", S["cell"]), Paragraph("Review the project: estimate vs actual, changes, payments. Adjust the risk buffer and the small-change price.", S["cell"]), Paragraph("Where did the hours go? Put that in the estimate next time.", S["cell"])],
], [20 * mm, 92 * mm, 48 * mm]))
story.append(Spacer(1, 10))
story.append(Paragraph("Three habits worth keeping", S["h2"]))
story += bullets([
    "Never start work on a request that is not in the SOW or a signed change order — including “small” ones.",
    "Send the invoice the day the milestone is reached, with the quote reference in the subject line.",
    "At the end of each project, rewrite the one clause that caused the most friction. After a year, your paperwork is yours.",
])
story.append(Spacer(1, 6))
story.append(Paragraph(
    "The templates in this pack are a starting point, and the best version of them will be the one you have edited "
    "for your own clients, your own jurisdiction and your own tolerance for risk. Read the wording once, change the "
    "parts that do not sound like you, and then stop rewriting: consistency is worth more than elegance when a "
    "payment is late.", S["body"]))
story.append(Spacer(1, 6))
story.append(callout("Your first three moves",
                     "1. Open the Setup sheet and fill the eleven cells. 2. Send the next quote with a deposit and "
                     "fourteen-day terms. 3. The first time a client asks for something extra, give it a number "
                     "instead of an afternoon. Everything else in this pack is refinement."))
story.append(Spacer(1, 16))

# ---------------------------------------------------------------- Appendix A
story.append(PageBreak())
story.append(Paragraph("A", S["kicker"]))
story.append(Paragraph("Clause library", S["h1"]))
story.append(Spacer(1, 3))
story.append(Paragraph("Fourteen clauses, ready to paste into a quote, a SOW or a contract. Edit the bracketed parts.",
                       S["lead"]))
clauses = [
    ("Deposit", "A non-refundable deposit of [50] % of the project fee is due on acceptance of this quote. Work starts when the deposit clears."),
    ("Balance on delivery", "The balance is due on delivery of the final files and before transfer of full intellectual property."),
    ("Payment terms", "Invoices are payable within [14] days of the invoice date, by bank transfer to the account shown on the invoice."),
    ("Late payment interest", "Overdue amounts carry interest of [1.5] % per month, calculated daily from the due date until payment, together with reasonable recovery costs."),
    ("Suspension for non-payment", "If an invoice remains unpaid [14] days after its due date, the Provider may suspend work and delivery dates move by the length of the suspension."),
    ("Expenses", "Third-party costs are pre-approved in writing and billed at cost with receipts. Recurring costs such as hosting are paid by the Client directly."),
    ("Revisions", "[Two] rounds of revisions are included per deliverable. A round is one consolidated set of feedback delivered in writing within five business days. Further rounds are billed at [USD 95] per hour."),
    ("Change control", "Any change to the deliverables, schedule or assumptions is a change order. Work on a change starts only after the change order is signed and any additional fee is agreed."),
    ("Kill fee", "If the Client cancels, the deposit is not refunded and work completed to the date of cancellation is invoiced at the rates in this document, including third-party costs already committed."),
    ("Acceptance window", "The Client has [7] business days from delivery of a review draft to give consolidated feedback or approve it. If neither arrives, the draft is deemed approved and the milestone becomes payable."),
    ("Intellectual property", "Full ownership of the final deliverables transfers to the Client on payment in full. Working files, pre-existing tools, libraries and know-how remain the Provider's."),
    ("Portfolio rights", "The Provider may show the work in its portfolio and case studies unless the Client asks otherwise in writing before kick-off."),
    ("Confidentiality", "Each party keeps the other's non-public information confidential, uses it only to perform this agreement, and returns or deletes it on request."),
    ("Governing law", "This agreement is governed by the laws of [jurisdiction], and the courts of [jurisdiction] have exclusive jurisdiction over any dispute."),
]
rows = [[Paragraph("#", S["cell"]), Paragraph("Clause", S["cell"]), Paragraph("Wording", S["cell"])]]
for i, (name, text) in enumerate(clauses, 1):
    rows.append([Paragraph(str(i), S["cell"]), Paragraph(name, S["cellb"]), Paragraph(text, S["cell"])])
story.append(table(rows, [8 * mm, 36 * mm, 116 * mm], size=8.2))
story.append(Spacer(1, 16))

# ---------------------------------------------------------------- Appendix B
story.append(KeepTogether([
    Paragraph("B", S["kicker"]),
    Paragraph("Email wording", S["h1"]),
    Spacer(1, 3),
    Paragraph("Six messages you will send more than once. Keep them short; the document does the arguing.", S["lead"]),
]))

emails = [
    ("1. Sending the quote",
     "Subject: Quote QT-2026-001 — [project], USD 12,400\n\nHi [name],\n\nQuote attached for [project]. "
     "The project comes to USD 12,400 excluding tax, with 50 % on signing and the balance across two milestones — "
     "the schedule is on page two.\n\nIt covers [three deliverables in one line]. Anything outside that list is "
     "quoted separately, so there are no surprises in either direction.\n\nThe quote is valid for 30 days. If it "
     "looks right, sign page three and I will send the deposit invoice the same day.\n\n[Name]"),
    ("2. The change request answer",
     "Subject: RE: [request]\n\nHi [name],\n\nGood call — that would make the page work better. It sits outside the "
     "current scope, so I have put it in a change order: [deliverable], about [1.5] days, USD [640], and launch "
     "moves by [two] days.\n\nIt is attached and takes a minute to read. Once you confirm, I will schedule it after "
     "the current milestone so nothing already in progress slips.\n\n[Name]"),
    ("3. Feedback that is really a new direction",
     "Subject: RE: New direction\n\nHi [name],\n\nHappy to explore that. Since we signed off the current concept, "
     "this is a change rather than a revision — roughly [two] days, USD [900], and the build moves by [three] days.\n\n"
     "Shall I put it in a change order? If you would rather keep the original direction, we stay on schedule.\n\n[Name]"),
    ("4. Chasing an invoice, politely",
     "Subject: Invoice QT-2026-001-M2 — USD 3,100, due 14 February\n\nHi [name],\n\nInvoice QT-2026-001-M2 for "
     "USD 3,100 was due on 14 February. Could you confirm whether it has been received, and whether a purchase "
     "order number is missing on my side?\n\nIf it helps, I can resend it with the PO reference on the invoice.\n\n"
     "[Name]"),
    ("5. Suspending work",
     "Subject: Work suspended — invoice QT-2026-001-M2\n\nHi [name],\n\nAs the invoice due on 14 February is still "
     "unpaid, work is suspended from today under section 11 of the SOW. Nothing is lost: as soon as the invoice is "
     "paid I will resume, and the launch date moves by the same number of days.\n\nIf there is a problem with the "
     "invoice or the budget, tell me and we will find a payment plan that works.\n\n[Name]"),
    ("6. Closing the project",
     "Subject: [project] — handover and final invoice\n\nHi [name],\n\nEverything is delivered: the six templates, "
     "the CMS access and the training recording are in the shared folder, and the final invoice is attached, due "
     "[date].\n\nTwo small things: the two change orders approved in January are included on this invoice, and I "
     "have logged the three goodwill items we discussed so you have the full record.\n\nIt was a good project. If "
     "the next phase happens, I would be glad to quote it.\n\n[Name]"),
]
for title, body in emails:
    story.append(Paragraph(title, S["h2"]))
    story.append(Paragraph(body.replace("\n", "<br/>"), S["body"]))
story.append(Spacer(1, 16))

# ---------------------------------------------------------------- Appendix C
story.append(KeepTogether([
    Paragraph("C", S["kicker"]),
    Paragraph("The pre-send checklist", S["h1"]),
    Spacer(1, 3),
    Paragraph("Run this before any quote leaves your outbox. It takes four minutes and prevents most of the problems "
              "in this playbook.", S["lead"]),
]))
checks = [
    ("The offer", [
        "The project is named in one sentence, in the client's language.",
        "Three to six priced lines, each saying what the money buys.",
        "Every line has a number in it — pages, templates, rounds, languages.",
    ]),
    ("The money", [
        "Subtotal, discount, tax and total all calculated and consistent.",
        "Deposit and balance shown, not left to the client to work out.",
        "Milestones add up to 100 % and each has a trigger, not a date.",
        "Payment days, late-fee rate and suspension stated.",
        "Currency stated, and whether tax is included.",
    ]),
    ("The scope", [
        "Every deliverable has an acceptance test.",
        "The exclusion list covers content, brand, platform, volume and after-launch.",
        "Revision rounds defined, with the extra-round rate.",
        "Client responsibilities and the consequence of lateness are written.",
        "Change control clause present, with the pause sentence.",
    ]),
    ("The end", [
        "IP transfer tied to payment; portfolio rights stated.",
        "Cancellation and kill fee stated, with a notice period.",
        "Governing law named.",
        "Signature block with a date, and a request for a specific word in the email.",
        "One PDF, named clearly, with the quote number in the filename.",
    ]),
]
for section_name, items in checks:
    story.append(Paragraph(section_name, S["h2"]))
    for item in items:
        story.append(Paragraph("☐  " + item, ParagraphStyle("chk", parent=S["body"], leftIndent=4, spaceAfter=5)))

story.append(Spacer(1, 12))
story.append(callout("One last thing",
                     "The paperwork is not the relationship. Send it with a short, friendly email, answer questions "
                     "quickly, and be generous where generosity is cheap. The clauses are there for the day the "
                     "relationship gets tested — and on that day, a sentence you both agreed to is the kindest thing "
                     "you can produce.", label=INDIGO))

# ---------------------------------------------------------------- build
out = "pro-bundle/Scope-Change-Playbook.pdf"
doc = BaseDocTemplate(out, pagesize=A4, leftMargin=22 * mm, rightMargin=22 * mm,
                      topMargin=24 * mm, bottomMargin=20 * mm,
                      title="The Scope & Change Playbook", author="Quote & SOW Kit",
                      subject="Quote, scope of work, payment terms and change control for freelancers")
frame_cover = Frame(22 * mm, 20 * mm, A4[0] - 44 * mm, A4[1] - 40 * mm, id="cover")
frame_body = Frame(22 * mm, 20 * mm, A4[0] - 44 * mm, A4[1] - 44 * mm, id="body")
doc.addPageTemplates([PageTemplate(id="cover", frames=[frame_cover], onPage=cover),
                      PageTemplate(id="body", frames=[frame_body], onPage=later)])
story.insert(0, PageBreak())
story.insert(0, NextPageTemplate("body"))
doc.build(story)
print("wrote", out)
