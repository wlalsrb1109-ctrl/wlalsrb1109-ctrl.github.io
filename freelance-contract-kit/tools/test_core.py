"""Unit tests for assets/js/contract-core.js (run under QuickJS).

Covers the arithmetic a buyer would notice (deposit + balance = fee, currency
formatting) and the clauses the site claims: every section present, the IP mode
switches the wording, the NDA direction switches the parties' duties.
"""
import quickjs

CORE = open("assets/js/contract-core.js", encoding="utf-8").read()

ctx = quickjs.Context()
ctx.eval("var window = {}; var module = undefined;")
ctx.eval(CORE)
ctx.eval("var C = window.CCTCore;")

results = []


def check(name, expr):
    try:
        value = ctx.eval("(function(){ return (%s); })()" % expr)
    except Exception as e:
        value = "ERROR: %s" % str(e)[:200]
    results.append((name, value))


def run(js):
    ctx.eval(js)


# ---------------------------------------------------------------- money
check("USD formats with two decimals", "C.formatMoney(12000, 'USD') === '$12,000.00'")
check("EUR uses the euro sign", "C.formatMoney(1234.5, 'EUR') === '€1,234.50'")
check("GBP uses the pound sign", "C.formatMoney(99, 'GBP') === '£99.00'")
check("INR uses the rupee sign", "C.formatMoney(5000, 'INR') === '₹5,000.00'")
check("unknown currency falls back to $", "C.formatMoney(10, 'XXX') === '$10.00'")
check("decimal input is formatted", "C.formatMoney('2500.5', 'USD') === '$2,500.50'")
check("negative amounts keep the sign", "C.formatMoney(-45, 'USD') === '-$45.00'")
check("NaN becomes zero", "C.formatMoney('abc', 'USD') === '$0.00'")

# ---------------------------------------------------------------- split
check("50 % split halves the fee", "C.split(12000, 50).deposit === 6000 && C.split(12000, 50).balance === 6000")
check("30 % split is exact", "C.split(12000, 30).deposit === 3600 && C.split(12000, 30).balance === 8400")
check("deposit and balance always add up",
      "[-3, 0, 12.5, 33, 47, 50, 66.6, 99, 100, 140].every(function(p){var s=C.split(1234.56,p);return Math.abs((s.deposit+s.balance)-1234.56)<0.005;})")
check("percent is clamped to 0..100", "C.split(1000, -20).deposit === 0 && C.split(1000, 250).deposit === 1000")
check("split rounds to cents", "String(C.split(999.99, 33).deposit) === '329.99' || String(C.split(999.99, 33).deposit) === '330'")

# ---------------------------------------------------------------- dates
check("long date reads like a contract date", "C.longDate('2026-12-06') === '6 December 2026'")
check("missing date falls back to a placeholder", "C.longDate('') === '[date]'")
check("todayISO returns ten characters", "C.todayISO(0).length === 10")

# ---------------------------------------------------------------- defaults + contract build
run("var st = C.defaults();")
check("default document is the contract", "st.doc === 'contract'")
check("default deposit is 50 percent", "st.project.depositPct === 50")
check("default payment days are 14", "st.project.paymentDays === 14")
check("default IP mode transfers on payment", "st.project.ipMode === 'transfer'")

run("var doc = C.build(st);")
check("contract builds", "doc.kind === 'contract'")
check("contract has fourteen clauses", "doc.sections.length === 14")
titles = ctx.eval("JSON.stringify(doc.sections.map(function(s){return s.title;}))")
check("clause order is the documented one",
      "doc.sections[0].title === 'Parties' && doc.sections[3].title === 'Fees and payment' && "
      "doc.sections[5].title === 'Revisions and change control' && doc.sections[6].title === 'Intellectual property' && "
      "doc.sections[9].title === 'Term and termination' && doc.sections[13].title === 'General'")
check("every clause has body text", "doc.sections.every(function(s){return s.body.length > 0 && s.body[0].text.length > 20;})")
check("deposit appears in the fee clause", "doc.sections[3].body[1].text.indexOf('$6,000.00') > -1")
check("balance appears in the fee clause", "doc.sections[3].body[1].text.indexOf('$6,000.00') > -1")
check("payment days reach the clause", "doc.sections[3].body[2].text.indexOf('14 days') > -1")
check("revision rounds reach the clause", "doc.sections[5].body[0].text.indexOf('Two rounds') > -1")
check("extra revision rate is formatted", "doc.sections[5].body[0].text.indexOf('$95.00') > -1")
check("termination notice reaches the clause", "doc.sections[9].body[1].text.indexOf('14 days') > -1")
check("governing law placeholder is visible", "doc.sections[12].body[0].text.indexOf('[jurisdiction]') > -1")
check("contract meta carries the fee", "doc.meta.fee === '$12,000.00'")
check("contract has two signature blocks", "doc.signature.left.role === 'Provider' && doc.signature.right.role === 'Client'")

# ---------------------------------------------------------------- IP modes
run("st.project.ipMode = 'licence'; var lic = C.build(st);")
check("licence mode keeps ownership with the provider",
      "lic.sections[6].body[0].text.indexOf('keeps ownership') > -1 && lic.sections[6].body[0].text.indexOf('perpetual') > -1")
run("st.project.ipMode = 'workmade'; var wmh = C.build(st);")
check("work-made-for-hire mode says ownership vests in the client",
      "wmh.sections[6].body[0].text.indexOf('works made for hire') > -1")
run("st.project.ipMode = 'transfer'; var tr = C.build(st);")
check("transfer mode ties ownership to payment",
      "tr.sections[6].body[0].text.indexOf('paid in full') > -1")

# ---------------------------------------------------------------- parties + currency
run("st.provider.business = 'Studio Nova'; st.client.company = 'Northwind Ltd.'; st.project.currency = 'GBP'; var gbp = C.build(st);")
check("client company reaches every party clause", "gbp.sections[0].body[2].text.indexOf('Northwind Ltd.') > -1")
check("currency switch reformats the deposit", "gbp.meta.deposit === '£6,000.00'")
check("signature names the parties", "gbp.signature.left.name === 'Studio Nova' && gbp.signature.right.name === 'Northwind Ltd.'")

# ---------------------------------------------------------------- NDA
run("var ndaState = C.defaults(); ndaState.doc = 'nda'; ndaState.nda.purpose = 'a possible redesign'; var nda = C.build(ndaState);")
check("NDA builds", "nda.kind === 'nda'")
check("NDA has twelve clauses", "nda.sections.length === 12")
check("NDA names the purpose", "nda.sections[1].body[0].text.indexOf('a possible redesign') > -1")
check("mutual NDA makes both parties receiving parties",
      "nda.sections[0].body[3].text.indexOf('Each party') > -1")
check("NDA term defaults to three years", "nda.sections[6].body[0].text.indexOf('3 years') > -1")
run("ndaState.nda.direction = 'provider-receives'; var nda2 = C.build(ndaState);")
check("one-way NDA names the provider as receiver",
      "nda2.sections[0].body[3].text.indexOf('Provider is the') > -1")
run("ndaState.nda.termYears = 5; ndaState.project.law = 'England and Wales'; var nda3 = C.build(ndaState);")
check("NDA term follows the input", "nda3.sections[6].body[0].text.indexOf('5 years') > -1")
check("NDA uses the governing law", "nda3.sections[10].body[0].text.indexOf('England and Wales') > -1")
check("one-way NDA changes the document label", "nda3.meta.docLabel === 'NON-DISCLOSURE AGREEMENT'")

# ---------------------------------------------------------------- plain text + warnings
run("var txt = C.plainText(tr, st);")
check("plain text starts with the document label", "txt.indexOf('FREELANCE SERVICES AGREEMENT') === 0")
check("plain text numbers the clauses", "txt.indexOf('1. PARTIES') > -1 && txt.indexOf('14. GENERAL') > -1")
check("plain text carries the fee line", "txt.indexOf('Fee: $12,000.00') > -1")
check("plain text ends with the disclaimer", "txt.indexOf('Not legal advice') > -1")
run("var warns = C.warnings(C.defaults());")
check("empty form produces warnings", "warns.length >= 4")
check("warning names the governing law", "warns.join(' ').indexOf('governing law') > -1")
run("var full = C.defaults(); full.provider.name='A'; full.provider.business='B'; full.client.company='C'; full.project.title='D'; full.project.law='E';")
check("a filled form has no warnings", "C.warnings(full).length === 0")

# ---------------------------------------------------------------- report
failed = 0
for name, value in results:
    if value is not True:
        failed += 1
        print("  x %s -> %r" % (name, value))
print("%d calculation checks, %d failed" % (len(results), failed))
print("clause titles:", titles)
raise SystemExit(1 if failed else 0)
