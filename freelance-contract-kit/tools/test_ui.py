"""Headless smoke test for the contract generator.

Runs the real index.html against the real assets/js/contract.js (no browser in
this environment), types like a user, and asserts that the document, the fee
strip, the warnings, persistence and the controls react correctly.
"""
import _domshim

ctx = _domshim.load_page("index.html")
_domshim.run_script(ctx, "assets/js/contract.js")

results = {}


def check(name, expr):
    try:
        ok = ctx.eval("(function(){ return (%s); })()" % expr)
    except Exception as e:
        ok = "ERROR: %s" % str(e)[:200]
    results[name] = ok


def run(js):
    ctx.eval(js)


# ---------------------------------------------------------------- initial state
check("init ran", "!!window.CCTContract.getState()")
check("starts on the services agreement", "window.CCTContract.getState().doc === 'contract'")
check("contract tab is active", "document.querySelectorAll('[data-doc]')[0].className.indexOf('is-active') > -1")
check("NDA fields are hidden at start", "document.querySelectorAll('[data-when]')[1].hidden === true")
check("sheet shows the label", "document.getElementById('sheetLabel').textContent === 'FREELANCE SERVICES AGREEMENT'")
check("sheet renders fourteen clauses", "document.getElementById('sheetBody').childNodes.length === 14")
check("first clause is Parties", "document.getElementById('sheetBody').childNodes[0].textContent.indexOf('Parties') > -1")
check("signature block has two cards", "document.getElementById('sheetSign').childNodes[0].childNodes.length === 2")
check("fee strip shows the default fee", "document.getElementById('feeTotal').textContent === '$12,000.00'")
check("fee strip shows the deposit", "document.getElementById('feeDeposit').textContent === '$6,000.00'")
check("warnings list the missing parties", "document.getElementById('warnList').childNodes.length >= 3")

# ---------------------------------------------------------------- typing reaches the document
run("""
var n = document.getElementById('pName'); n.value = 'Alex Morgan'; n.dispatch('input');
var b = document.getElementById('pBusiness'); b.value = 'Studio Nova'; b.dispatch('input');
var c = document.getElementById('cCompany'); c.value = 'Northwind Digital Ltd.'; c.dispatch('input');
var cc = document.getElementById('cContact'); cc.value = 'Priya Raman'; cc.dispatch('input');
""")
check("provider reaches the parties clause",
      "document.getElementById('sheetBody').childNodes[0].textContent.indexOf('Studio Nova') > -1")
check("client reaches the parties clause",
      "document.getElementById('sheetBody').childNodes[0].textContent.indexOf('Northwind Digital Ltd.') > -1")
check("contact name reaches the parties clause",
      "document.getElementById('sheetBody').childNodes[0].textContent.indexOf('Priya Raman') > -1")
check("signature names the business",
      "document.getElementById('sheetSign').childNodes[0].childNodes[0].textContent.indexOf('Studio Nova') > -1")

run("""
var t = document.getElementById('jTitle'); t.value = 'Website redesign'; t.dispatch('input');
var s = document.getElementById('jSummary'); s.value = 'Six templates with a CMS the client can update.'; s.dispatch('input');
""")
check("project title reaches the services clause",
      "document.getElementById('sheetBody').childNodes[1].textContent.indexOf('Website redesign') > -1")
check("summary reaches the services clause",
      "document.getElementById('sheetBody').childNodes[1].textContent.indexOf('Six templates') > -1")

# ---------------------------------------------------------------- money
run("var f = document.getElementById('jFee'); f.value = '8400'; f.dispatch('input');")
check("fee strip follows the fee", "document.getElementById('feeTotal').textContent === '$8,400.00'")
check("deposit is half by default", "document.getElementById('feeDeposit').textContent === '$4,200.00'")
check("balance is the other half", "document.getElementById('feeBalance').textContent === '$4,200.00'")
check("fee reaches the fee clause", "document.getElementById('sheetBody').childNodes[3].textContent.indexOf('$8,400.00') > -1")

run("var d = document.getElementById('jDeposit'); d.value = '30'; d.dispatch('input');")
check("deposit percent change moves the deposit", "document.getElementById('feeDeposit').textContent === '$2,520.00'")
check("balance takes the rest", "document.getElementById('feeBalance').textContent === '$5,880.00'")
check("deposit percent reaches the clause", "document.getElementById('sheetBody').childNodes[3].textContent.indexOf('Thirty percent') > -1 || document.getElementById('sheetBody').childNodes[3].textContent.indexOf('30 %') > -1")

run("var days = document.getElementById('jDays'); days.value = '30'; days.dispatch('input');")
check("payment days reach the clause", "document.getElementById('sheetBody').childNodes[3].textContent.indexOf('within 30 days') > -1")

run("var rev = document.getElementById('jRevisions'); rev.value = '3'; rev.dispatch('input');")
check("revision rounds reach the clause", "document.getElementById('sheetBody').childNodes[5].textContent.indexOf('Three rounds') > -1")

run("var rate = document.getElementById('jRate'); rate.value = '120'; rate.dispatch('input');")
check("extra round rate is formatted", "document.getElementById('sheetBody').childNodes[5].textContent.indexOf('$120.00') > -1")

run("var cur = document.getElementById('jCurrency'); cur.value = 'EUR'; cur.dispatch('change');")
check("currency switch reformats the strip", "document.getElementById('feeTotal').textContent === '€8,400.00'")
check("currency switch reformats the clause", "document.getElementById('sheetBody').childNodes[3].textContent.indexOf('€8,400.00') > -1")
run("var cur2 = document.getElementById('jCurrency'); cur2.value = 'USD'; cur2.dispatch('change');")

# ---------------------------------------------------------------- IP + termination
run("var ip = document.getElementById('jIp'); ip.value = 'licence'; ip.dispatch('change');")
check("licence mode reaches the IP clause",
      "document.getElementById('sheetBody').childNodes[6].textContent.indexOf('keeps ownership') > -1")
run("var ip2 = document.getElementById('jIp'); ip2.value = 'transfer'; ip2.dispatch('change');")
check("transfer mode is restored",
      "document.getElementById('sheetBody').childNodes[6].textContent.indexOf('paid in full') > -1")

run("var law = document.getElementById('jLaw'); law.value = 'England and Wales'; law.dispatch('input');")
check("governing law reaches the disputes clause",
      "document.getElementById('sheetBody').childNodes[12].textContent.indexOf('England and Wales') > -1")
check("warnings clear once the law and parties are set",
      "document.getElementById('warnList').childNodes[0].className.indexOf('warn-ok') > -1")

run("var term = document.getElementById('jTerm'); term.value = '30'; term.dispatch('input');")
check("notice period reaches the termination clause",
      "document.getElementById('sheetBody').childNodes[9].textContent.indexOf('30 days') > -1")

# ---------------------------------------------------------------- autosave
_domshim.flush(ctx)
check("draft is written to localStorage",
      "JSON.parse(window.localStorage.getItem('cct.draft.v1')).client.company === 'Northwind Digital Ltd.'")
check("status line reports the save",
      "document.getElementById('saveState').textContent.indexOf('Saved') > -1")

# ---------------------------------------------------------------- NDA tab
run("document.querySelectorAll('[data-doc]')[1].dispatch('click');")
check("NDA tab switches the document", "window.CCTContract.getState().doc === 'nda'")
check("NDA label is on the sheet",
      "document.getElementById('sheetLabel').textContent === 'MUTUAL NON-DISCLOSURE AGREEMENT'")
check("NDA has twelve clauses", "document.getElementById('sheetBody').childNodes.length === 12")
check("NDA parties are filled", "document.getElementById('sheetBody').childNodes[0].textContent.indexOf('Northwind Digital Ltd.') > -1")
check("NDA hides the fee strip", "document.getElementById('feeStrip').hidden === true")
check("contract fields are hidden", "document.querySelectorAll('[data-when]')[0].hidden === true")
check("NDA fields are visible", "document.querySelectorAll('[data-when]')[1].hidden === false")

run("""
var p = document.getElementById('nPurpose'); p.value = 'evaluating the redesign and the client roadmap'; p.dispatch('input');
""")
check("NDA purpose reaches the purpose clause",
      "document.getElementById('sheetBody').childNodes[1].textContent.indexOf('client roadmap') > -1")

run("var dir = document.getElementById('nDirection'); dir.value = 'provider-receives'; dir.dispatch('change');")
check("one-way NDA changes the receiving party",
      "document.getElementById('sheetBody').childNodes[0].childNodes[4].textContent.indexOf('Provider is the') > -1")
check("one-way NDA relabels the sheet",
      "document.getElementById('sheetLabel').textContent === 'NON-DISCLOSURE AGREEMENT'")

run("var yrs = document.getElementById('nTerm'); yrs.value = '5'; yrs.dispatch('input');")
check("NDA term follows the input", "document.getElementById('sheetBody').childNodes[6].textContent.indexOf('5 years') > -1")

# ---------------------------------------------------------------- paper + controls
run("document.querySelectorAll('[data-paper]')[1].dispatch('click');")
check("Letter paper reclassifies the sheet", "document.getElementById('sheetDoc').className.indexOf('paper-letter') > -1")
check("Letter paper sets the print rule", "document.getElementById('pageRule').textContent.indexOf('letter') > -1")
run("document.querySelectorAll('[data-paper]')[0].dispatch('click');")
check("A4 restores the print rule", "document.getElementById('pageRule').textContent.indexOf('A4') > -1")

run("document.querySelectorAll('[data-doc]')[0].dispatch('click');")
check("back to the agreement", "window.CCTContract.getState().doc === 'contract'")

check("print button wired", "!!document.getElementById('printBtn')")
check("copy button wired", "!!document.getElementById('copyBtn')")
check("download button wired", "!!document.getElementById('downloadBtn')")

run("document.getElementById('resetBtn').dispatch('click');")
_domshim.flush(ctx)
check("reset clears the form", "window.CCTContract.getState().client.company === ''")
check("reset restores the default fee", "window.CCTContract.getState().project.fee === 12000")
check("reset keeps the document tab", "window.CCTContract.getState().doc === 'contract'")

# ---------------------------------------------------------------- report
failed = 0
for name, value in results.items():
    if value is not True:
        failed += 1
        print("  x %s -> %r" % (name, value))
print("%d UI checks, %d failed" % (len(results), failed))
raise SystemExit(1 if failed else 0)
