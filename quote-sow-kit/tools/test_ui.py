"""Headless smoke test for the quote + SOW generator.

Runs the real index.html markup against the real assets/js/quote.js (no browser in
this environment), types like a user, and asserts that the quote, the milestone
schedule, the SOW, persistence and the controls all react correctly.
"""
import sys

import _domshim

ctx = _domshim.load_page("index.html")
_domshim.run_script(ctx, "assets/js/quote.js")

results = {}


def check(name, expr):
    try:
        ok = ctx.eval("(function(){ return (%s); })()" % expr)
    except Exception as e:
        ok = "ERROR: %s" % str(e)[:160]
    results[name] = ok


def run(js):
    ctx.eval(js)


check("init ran (state exists)", "!!window.QCKQuote.getState()")
check("quote number generated", "/^QT-\\d{4}-\\d{3}$/.test(window.QCKQuote.getState().quote.number)")
check("SOW number generated", "/^SOW-\\d{4}-\\d{3}$/.test(window.QCKQuote.getState().sow.number)")
check("one blank line item", "window.QCKQuote.getState().quote.items.length === 1")
check("default schedule is 50/50", "window.QCKQuote.getState().schedule.length === 2 && window.QCKQuote.getState().schedule[0].percent === 50")
check("product starts on the quote", "document.getElementById('sheetQuote').hidden === false && document.getElementById('sheetSow').hidden === true")
check("schedule status starts balanced", "document.getElementById('msStatus').className.indexOf('is-ok') > -1")
check("validity line is filled", "document.getElementById('validNote').textContent.indexOf('Valid until') === 0")

# --- project + client reach both previews
run("""
var t = document.getElementById('projTitle'); t.value = 'Website redesign — Northwind'; t.dispatch('input');
var c = document.getElementById('clientName'); c.value = 'Northwind Digital Ltd.'; c.dispatch('input');
var e = document.getElementById('clientEmail'); e.value = 'accounts@northwind.co'; e.dispatch('input');
var b = document.getElementById('bizName'); b.value = 'Studio Nova'; b.dispatch('input');
""")
check("project title reaches the quote", "document.getElementById('qvProject').textContent === 'Website redesign — Northwind'")
check("client reaches the quote", "document.getElementById('qvClientName').textContent === 'Northwind Digital Ltd.'")
check("SOW title follows the project", "document.getElementById('svTitle').textContent === 'Website redesign — Northwind'")
check("business monogram uses initials", "document.getElementById('qvLogo').textContent === 'SN'")

# --- line items
run("""
var rows = document.querySelectorAll('#itemRows .item-row');
var d = rows[0].querySelector('.i-desc'); d.value = 'Homepage and four inner pages'; d.dispatch('input');
var q = rows[0].querySelector('.i-qty'); q.value = '1'; q.dispatch('input');
var r = rows[0].querySelector('.i-price'); r.value = '4200'; r.dispatch('input');
var det = rows[0].querySelector('.i-detail'); det.value = '3 concepts, 2 revision rounds'; det.dispatch('input');
""")
check("line amount shows in the editor", "document.querySelectorAll('#itemRows .item-row')[0].querySelector('.i-amount').textContent === '$4,200.00'")
check("subtotal reaches the quote", "document.getElementById('qvSubtotal').textContent === '$4,200.00'")
check("total equals subtotal at 0 % tax", "document.getElementById('qvTotal').textContent === '$4,200.00'")
check("detail line is printed under the deliverable",
      "document.querySelectorAll('#qvItems tr')[0].querySelector('.detail').textContent === '3 concepts, 2 revision rounds'")
check("empty discount row is hidden", "document.getElementById('qvDiscountRow').hidden === true")

run("""
document.getElementById('addItem').dispatch('click');
var r2 = document.querySelectorAll('#itemRows .item-row');
r2[1].querySelector('.i-desc').value = 'CMS setup for case studies';
r2[1].querySelector('.i-desc').dispatch('input');
r2[1].querySelector('.i-qty').value = '10';
r2[1].querySelector('.i-qty').dispatch('input');
r2[1].querySelector('.i-price').value = '120';
r2[1].querySelector('.i-price').dispatch('input');
var dt = document.getElementById('discountType'); dt.value = 'percent'; dt.dispatch('change');
var dv = document.getElementById('discountValue'); dv.value = '10'; dv.dispatch('input');
var tr = document.getElementById('taxRate'); tr.value = '20'; tr.dispatch('input');
""")
check("subtotal after two lines = 5,400", "document.getElementById('qvSubtotal').textContent === '$5,400.00'")
check("percent discount shows 540",
      "document.getElementById('qvDiscountRow').hidden === false && document.getElementById('qvDiscount').textContent === '−$540.00'")
check("tax label carries the rate", "document.getElementById('qvTaxLabel').textContent === 'VAT 20%'")
check("tax is charged on the discounted amount", "document.getElementById('qvTax').textContent === '$972.00'")
check("project total = 5,832", "document.getElementById('qvTotal').textContent === '$5,832.00'")
check("schedule follows the total", "window.QCKQuote.schedule().rows[0].amount === 2916")
check("milestone amounts update in the editor",
      "document.querySelectorAll('#msRows .ms-row')[0].querySelector('.ms-amount').textContent === '$2,916.00'")
check("status line shows the split", "document.getElementById('msStatus').textContent.indexOf('$5,832.00 in 2 payments') > -1")

# --- schedule that does not add up
run("""
var pct = document.querySelectorAll('#msRows .ms-row')[0].querySelector('.ms-pct');
pct.value = '40'; pct.dispatch('input');
""")
check("unbalanced schedule warns", "document.getElementById('msStatus').className.indexOf('is-warn') > -1")
check("warning names the unallocated share",
      "document.getElementById('msStatus').textContent.indexOf('10 %') > -1 && document.getElementById('msStatus').textContent.indexOf('$583.20') > -1")

run("document.getElementById('fillBtn').dispatch('click');")
check("balance button closes the gap", "window.QCKQuote.getState().schedule[1].percent === 60 && document.getElementById('msStatus').className.indexOf('is-ok') > -1")

# --- presets
run("document.querySelectorAll('[data-preset]')[1].dispatch('click');")
check("30/40/30 preset builds three milestones",
      "window.QCKQuote.getState().schedule.length === 3 && window.QCKQuote.getState().schedule[1].percent === 40")
check("preset renders three rows", "document.querySelectorAll('#msRows .ms-row').length === 3")
check("preset keeps the schedule balanced", "window.QCKQuote.schedule().balanced === true")
run("document.querySelectorAll('[data-preset]')[0].dispatch('click');")
check("50/50 preset restores two milestones", "window.QCKQuote.getState().schedule.length === 2")

# --- currency + paper + template
run("var cur = document.getElementById('currency'); cur.value = 'EUR'; cur.dispatch('change');")
check("currency switch reformats the total", "document.getElementById('qvTotal').textContent === '€5,832.00'")
run("var cur2 = document.getElementById('currency'); cur2.value = 'USD'; cur2.dispatch('change');")
check("switch back to USD", "document.getElementById('qvTotal').textContent === '$5,832.00'")

run("document.querySelectorAll('[data-paper]')[1].dispatch('click');")
check("Letter paper sets the print rule", "document.getElementById('pageRule').textContent.indexOf('letter') > -1")
run("document.querySelectorAll('[data-template]')[1].dispatch('click');")
check("template switch applies the class", "document.getElementById('sheetQuote').className.indexOf('tpl-ledger') > -1")
check("the SOW gets the same template", "document.getElementById('sheetSow').className.indexOf('tpl-ledger') > -1")

# --- SOW content
run("""
var o = document.getElementById('sowObjective');
o.value = 'Replace the current site with a faster, clearer marketing site that turns demo requests into booked calls.';
o.dispatch('input');
var del = document.getElementById('sowDeliverables');
del.value = 'Discovery workshop\\nHomepage and four inner pages\\nResponsive build with a CMS';
del.dispatch('input');
var exc = document.getElementById('sowExclusions');
exc.value = 'Copywriting beyond light editing\\nPaid ad setup';
exc.dispatch('input');
var resp = document.getElementById('sowResp');
resp.value = 'One decision-maker for feedback\\nBrand assets within 5 working days';
resp.dispatch('input');
var ex = document.getElementById('sowExtraRate'); ex.value = '85'; ex.dispatch('input');
var law = document.getElementById('law'); law.value = 'Portugal — Lisbon courts'; law.dispatch('input');
""")
check("objective appears in the SOW",
      "document.getElementById('svObjective').textContent.indexOf('turns demo requests') > -1")
check("three deliverables become three bullets", "document.getElementById('svDeliverables').childNodes.length === 3")
check("two exclusions", "document.getElementById('svExclusions').childNodes.length === 2")
check("two client responsibilities", "document.getElementById('svResp').childNodes.length === 2")
check("revision clause names the rounds and the extra rate",
      "document.getElementById('svRevisions').textContent.indexOf('2 rounds') > -1 && document.getElementById('svRevisions').textContent.indexOf('$85.00 per hour') > -1")
check("acceptance window is stated", "document.getElementById('svRevisions').textContent.indexOf('5 business days') > -1")
check("milestones are printed in the SOW", "document.getElementById('svMilestones').childNodes.length === 2")
check("SOW total matches the quote", "document.getElementById('svTotal').textContent === '$5,832.00'")
check("deposit is stated in the fee block",
      "document.getElementById('svFeeList').textContent.indexOf('Deposit — $2,916.00') > -1")
check("payment terms follow the select", "document.getElementById('svFeeList').textContent.indexOf('Net 14') > -1")

# --- section numbering reacts to hidden clauses
check("confidentiality is on by default", "document.getElementById('svConfidSection').hidden === false")
run("var cf = document.getElementById('confidential'); cf.checked = false; cf.dispatch('change');")
check("confidentiality clause can be removed", "document.getElementById('svConfidSection').hidden === true")
check("later sections renumber",
      "document.getElementById('svLawSection').querySelector('.num').textContent === '10.'")
run ("var cf2 = document.getElementById('confidential'); cf2.checked = true; cf2.dispatch('change');")
check("numbering returns when the clause is back",
      "document.getElementById('svLawSection').querySelector('.num').textContent === '11.'")

# --- document toggle
run("document.querySelectorAll('[data-doc]')[1].dispatch('click');")
check("SOW view hides the quote", "document.getElementById('sheetSow').hidden === false && document.getElementById('sheetQuote').hidden === true")
check("print button speaks for the SOW",
      "document.getElementById('printBtn').getAttribute('aria-label') === 'Print the scope of work'")
run("document.querySelectorAll('[data-doc]')[0].dispatch('click');")
check("quote view comes back",
      "document.getElementById('sheetQuote').hidden === false && document.getElementById('printBtn').getAttribute('aria-label') === 'Print the quote'")

# --- plain-text export
check("quote text carries the total", "window.QCKQuote.quoteText().indexOf('Project total: $5,832.00') > -1")
check("quote text carries the schedule", "window.QCKQuote.quoteText().indexOf('Payment schedule') > -1")
check("SOW text is a document", "window.QCKQuote.sowText().indexOf('STATEMENT OF WORK') === 0")
check("SOW text lists the exclusions", "window.QCKQuote.sowText().indexOf('Paid ad setup') > -1")

# --- persistence
_domshim.flush(ctx)
check("state written to localStorage",
      "(function(){ var s = JSON.parse(localStorage.getItem('qck.project.v1')); return s.project.title === 'Website redesign — Northwind' && s.quote.items.length === 2 && s.sow.revisions === 2; })()")

# --- new project keeps the business, bumps the numbers
run("document.getElementById('newBtn').dispatch('click');")
check("new project increments the quote number",
      "(function(){ var s = window.QCKQuote.getState(); return s.project.title === '' && s.quote.items.length === 1 && s.biz.name === 'Studio Nova' && /-002$/.test(s.quote.number); })()")
check("new project keeps the chosen template", "document.getElementById('sheetQuote').className.indexOf('tpl-ledger') > -1")

run("document.getElementById('resetBtn').dispatch('click');")
check("reset clears the business too", "window.QCKQuote.getState().biz.name === ''")

failed = 0
for name, ok in results.items():
    if ok is True:
        print("  . %-56s ok" % name)
    else:
        failed += 1
        print("  x %-56s %s" % (name, ok))

print()
print("%d UI checks, %d failed" % (len(results), failed))
sys.exit(1 if failed else 0)
