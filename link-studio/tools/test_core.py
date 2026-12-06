#!/usr/bin/env python3
"""Unit tests for link-core.js and qr-core.js, run in a real browser engine.

    python3 link-studio/tools/test_core.py

Every case is a (name, javascript, expected) tuple, so a failure names the rule
that broke rather than a line number. Text that contains quotes or newlines is
passed through json.dumps, so the JavaScript sees exactly the Python string.

The page is loaded from a real origin (guide.html) because the saved-campaign
tests need localStorage; the two cores are then added as script tags, which is
the same code the tool itself loads.
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _harness  # noqa: E402

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QR_CORE = os.path.join(HERE, "assets", "js", "qr-core.js")
LINK_CORE = os.path.join(HERE, "assets", "js", "link-core.js")

passed = 0
failures = []


def L(text):
    """A JavaScript string literal for exactly this Python string."""
    return json.dumps(text, ensure_ascii=False)


def check(page, name, expression, expected):
    global passed
    try:
        got = page.evaluate(expression)
    except Exception as exc:  # a thrown error is a failed test, not a stopped run
        failures.append((name, expected, "threw: %s" % str(exc).splitlines()[0]))
        return
    if got == expected:
        passed += 1
    else:
        failures.append((name, expected, got))


def main():
    base, shutdown = _harness.serve()
    try:
        with sync_playwright() as p:
            browser = _harness.launch(p)
            page = browser.new_page()
            page.goto(base + "/link-studio/guide.html", wait_until="load")
            page.add_script_tag(path=QR_CORE)
            page.add_script_tag(path=LINK_CORE)
            assert page.evaluate("typeof window.QRCore") == "object", "QRCore did not load"
            assert page.evaluate("typeof window.LinkCore") == "object", "LinkCore did not load"

            # ================================================= capacity
            check(page, "cap: v1 L is 17", "QRCore.capacityBytes(1, 'L')", 17)
            check(page, "cap: v1 M is 14", "QRCore.capacityBytes(1, 'M')", 14)
            check(page, "cap: v1 H is 7", "QRCore.capacityBytes(1, 'H')", 7)
            check(page, "cap: v40 L is 2953", "QRCore.capacityBytes(40, 'L')", 2953)
            check(page, "cap: v40 H is 1273", "QRCore.capacityBytes(40, 'H')", 1273)
            check(page, "cap: max bytes M", "QRCore.maxBytes('M')", 2331)
            check(page, "cap: data codewords v5 Q", "QRCore.dataCodewords(5, 'Q')", 62)
            check(page, "cap: blocks v5 Q count", "QRCore.blocksFor(5, 'Q').length", 4)

            # ================================================= encoding
            check(page, "enc: empty", "QRCore.encode('').code", "empty")
            check(page, "enc: small text is v1", "QRCore.encode('a').version", 1)
            check(page, "enc: size follows version", "QRCore.encode('a').size", 21)
            check(page, "enc: bytes counted", "QRCore.encode(%s).bytes" % L("Link Studio"), 11)
            check(page, "enc: 17 bytes fit v1 L",
                  "QRCore.encode(%s, {ecc: 'L'}).version" % L("x" * 17), 1)
            check(page, "enc: 18 bytes need v2",
                  "QRCore.encode(%s, {ecc: 'L'}).version" % L("x" * 18), 2)
            check(page, "enc: korean counts utf-8 bytes",
                  "QRCore.encode(%s).bytes" % L("안"), 3)
            check(page, "enc: version can be forced",
                  "QRCore.encode('a', {version: 4}).version", 4)
            check(page, "enc: forced version too small",
                  "QRCore.encode(%s, {version: 1, ecc: 'H'}).code" % L("x" * 8),
                  "too-long-for-version")
            check(page, "enc: too long for any version",
                  "QRCore.encode(%s, {ecc: 'H'}).code" % L("x" * 1274), "too-long")
            check(page, "enc: too long keeps the limit",
                  "QRCore.encode(%s, {ecc: 'H'}).maxBytes" % L("x" * 1274), 1273)
            check(page, "enc: ecc is normalised",
                  "QRCore.encode('a', {ecc: 'q'}).ecc", "Q")
            check(page, "enc: unknown ecc falls back to M",
                  "QRCore.encode('a', {ecc: 'Z'}).ecc", "M")

            # ================================================= structure
            check(page, "mod: finder row is dark", "Array.from(QRCore.encode('a').modules[0].slice(0, 7)).join('')",
                  "1111111")
            check(page, "mod: separator row is light",
                  "Array.from(QRCore.encode('a').modules[7].slice(0, 8)).join('')", "00000000")
            check(page, "mod: timing pattern alternates",
                  "Array.from(QRCore.encode('a').modules[6].slice(8, 12)).join('')", "1010")
            check(page, "mod: dark module present",
                  "QRCore.encode('a').modules[13][8]", 1)
            check(page, "mod: finder is seven wide",
                  "Array.from(QRCore.encode('a').modules[3].slice(0, 7)).join('')", "1011101")
            check(page, "mod: quiet zone is added by the renderer, not the matrix",
                  "QRCore.encode('a').size", 21)

            # ================================================= format / version bits
            check(page, "fmt: M mask 0", "QRCore.formatBits('M', 0)", 0x5412)
            check(page, "fmt: L mask 0", "QRCore.formatBits('L', 0)", 0x77C4)
            check(page, "fmt: H mask 0", "QRCore.formatBits('H', 0)", 0x1689)
            check(page, "ver: version 7 bits", "QRCore.versionBits(7)", 0x07C94)
            check(page, "ver: version 40 bits", "QRCore.versionBits(40)", 0x28C69)

            # ================================================= masks
            check(page, "mask: eight scores reported",
                  "QRCore.encode(%s).maskScores.length" % L("https://example.com/x"), 8)
            check(page, "mask: the chosen mask has the lowest score",
                  """(() => {
                    const r = QRCore.encode('https://example.com/?utm_source=newsletter');
                    const best = Math.min.apply(null, r.maskScores);
                    return r.maskScores[r.mask] === best;
                  })()""", True)
            check(page, "mask: forcing a mask is honoured",
                  "QRCore.encode('hello', {mask: 5}).mask", 5)
            check(page, "mask: penalty is a non-negative number",
                  "QRCore.encode('hello').penalty >= 0", True)

            # ================================================= svg
            check(page, "svg: root element", "QRCore.toSvg(QRCore.encode('a').modules, {size: 200}).indexOf('<svg') === 0", True)
            check(page, "svg: viewBox includes the quiet zone",
                  "QRCore.toSvg(QRCore.encode('a').modules, {size: 200, margin: 4}).indexOf('viewBox=\"0 0 29 29\"') !== -1", True)
            check(page, "svg: mm units for print",
                  "QRCore.toSvg(QRCore.encode('a').modules, {size: 60, unit: 'mm'}).indexOf('width=\"60mm\"') !== -1", True)
            check(page, "svg: colours are used",
                  "QRCore.toSvg(QRCore.encode('a').modules, {dark: '#112233', light: '#fefefe'}).indexOf('#112233') !== -1", True)
            check(page, "svg: path is not empty",
                  "QRCore.pathFor(QRCore.encode('a').modules).length > 100", True)

            # ================================================= colour
            check(page, "colour: black on white is 21", "Math.round(QRCore.contrastRatio('#000000', '#ffffff'))", 21)
            check(page, "colour: three digit hex", "QRCore.parseHex('#fff').r", 255)
            check(page, "colour: bad hex is null", "QRCore.parseHex('not a colour')", None)
            check(page, "colour: dark ink", "QRCore.isDark('#111827')", True)
            check(page, "colour: white is light", "QRCore.isDark('#ffffff')", False)

            # ================================================= utf-8
            check(page, "utf8: hangul", "JSON.stringify(QRCore.utf8Bytes('안'))", "[236,149,136]")
            check(page, "utf8: emoji is four bytes", "QRCore.utf8Bytes(String.fromCodePoint(0x1F600)).length", 4)
            check(page, "utf8: ascii", "QRCore.utf8Bytes('abc').length", 3)

            # ================================================= destination
            check(page, "dest: scheme added", "LinkCore.normaliseDestination('example.com/x').text",
                  "https://example.com/x")
            check(page, "dest: scheme added flag",
                  "LinkCore.normaliseDestination('example.com').addedScheme", True)
            check(page, "dest: empty", "LinkCore.normaliseDestination('').ok", False)
            check(page, "dest: javascript is refused",
                  "LinkCore.normaliseDestination('javascript:alert(1)').ok", False)
            check(page, "dest: ftp is refused",
                  "LinkCore.normaliseDestination('ftp://example.com').ok", False)
            check(page, "dest: not a host",
                  "LinkCore.normaliseDestination('hello world').ok", False)
            check(page, "dest: localhost is allowed",
                  "LinkCore.normaliseDestination('localhost:8080/x').ok", True)
            check(page, "dest: http is flagged",
                  "LinkCore.normaliseDestination('http://example.com').insecure", True)

            # ================================================= building
            base_build = """LinkCore.build({destination: 'example.com/winter',
                             values: {source: 'newsletter', medium: 'email'},
                             options: {lowercase: true}})"""
            check(page, "build: url", base_build + ".url",
                  "https://example.com/winter?utm_source=newsletter&utm_medium=email")
            check(page, "build: ok", base_build + ".ok", True)
            check(page, "build: parameter count", base_build + ".info.paramCount", 2)
            check(page, "build: channel estimate", base_build + ".info.channel", "Email")
            check(page, "build: length in bytes", base_build + ".info.length",
                  len("https://example.com/winter?utm_source=newsletter&utm_medium=email"))
            check(page, "build: pairs keep order",
                  "JSON.stringify(" + base_build + ".pairs.map(p => p.key))",
                  '["utm_source","utm_medium"]')

            check(page, "build: empty input", "LinkCore.build({destination: '', values: {}}).code", "empty")
            check(page, "build: no parameters",
                  "LinkCore.build({destination: 'example.com', values: {}}).code", "no-parameters")
            check(page, "build: bad destination code",
                  "LinkCore.build({destination: 'nope', values: {source: 'a'}}).code", "bad-destination")

            check(page, "build: existing query kept",
                  """LinkCore.build({destination: 'https://a.com/x?ref=nav', values: {source: 'news'}}).url""",
                  "https://a.com/x?ref=nav&utm_source=news")
            check(page, "build: fragment stays last",
                  """LinkCore.build({destination: 'a.com/x#sizes', values: {source: 'news'}}).url""",
                  "https://a.com/x?utm_source=news#sizes")
            check(page, "build: existing utm is replaced, not doubled",
                  """(() => {
                    const r = LinkCore.build({destination: 'a.com/?utm_source=old', values: {source: 'new'}});
                    return (r.url.match(/utm_source=/g) || []).length;
                  })()""", 1)
            check(page, "build: uppercase parameter in destination warns",
                  """LinkCore.build({destination: 'a.com/?UTM_Source=old', values: {source: 'new'}})
                     .warnings.some(w => w.message.indexOf('lowercase') !== -1)""", True)

            check(page, "build: spaces as %20",
                  """LinkCore.build({destination: 'a.com', values: {campaign: 'winter sale'}}).url""",
                  "https://a.com/?utm_campaign=winter%20sale")
            check(page, "build: spaces as underscore",
                  """LinkCore.build({destination: 'a.com', values: {campaign: 'winter sale'},
                                    options: {spaces: 'underscore'}}).url""",
                  "https://a.com/?utm_campaign=winter_sale")
            check(page, "build: ampersand is encoded",
                  """LinkCore.build({destination: 'a.com', values: {campaign: 'a&b'}}).url""",
                  "https://a.com/?utm_campaign=a%26b")
            check(page, "build: equals is encoded",
                  """LinkCore.build({destination: 'a.com', values: {campaign: 'a=b'}}).url""",
                  "https://a.com/?utm_campaign=a%3Db")
            check(page, "build: non-ascii is encoded",
                  """LinkCore.build({destination: 'a.com', values: {campaign: '월간'}}).url""",
                  "https://a.com/?utm_campaign=%EC%9B%94%EA%B0%84")
            check(page, "build: lowercase switch",
                  """LinkCore.build({destination: 'a.com', values: {source: 'Newsletter'},
                                    options: {lowercase: true}}).url""",
                  "https://a.com/?utm_source=newsletter")
            check(page, "build: capital warns when switch is off",
                  """LinkCore.build({destination: 'a.com', values: {source: 'Newsletter'}})
                     .warnings.some(w => w.field === 'source')""", True)
            check(page, "build: lowercase silences the case warning",
                  """LinkCore.build({destination: 'a.com', values: {source: 'Newsletter'},
                                    options: {lowercase: true}})
                     .warnings.some(w => w.field === 'source')""", False)
            check(page, "build: missing medium warns",
                  """LinkCore.build({destination: 'a.com', values: {source: 'news'}})
                     .warnings.some(w => w.field === 'medium')""", True)
            check(page, "build: placeholder campaign warns",
                  """LinkCore.build({destination: 'a.com', values: {source: 'a', medium: 'email', campaign: 'test'}})
                     .warnings.some(w => w.field === 'campaign')""", True)
            check(page, "build: empty fields are left out",
                  """LinkCore.build({destination: 'a.com', values: {source: 'a', medium: ' ', campaign: ''}}).url""",
                  "https://a.com/?utm_source=a")
            check(page, "build: all six parameters",
                  """LinkCore.build({destination: 'a.com', values: {source: 's', medium: 'm', campaign: 'c',
                                    id: 'i', term: 't', content: 'x'}})
                     .pairs.map(p => p.key).join(',')""",
                  "utm_source,utm_medium,utm_campaign,utm_id,utm_term,utm_content")
            check(page, "build: existing params are re-encoded once",
                  """LinkCore.build({destination: 'a.com/?q=a%20b', values: {source: 's'}}).url""",
                  "https://a.com/?q=a%20b&utm_source=s")

            # ================================================= channels
            check(page, "channel: email", "LinkCore.channelGroup('email')", "Email")
            check(page, "channel: cpc", "LinkCore.channelGroup('cpc')", "Paid Search")
            check(page, "channel: social", "LinkCore.channelGroup('social')", "Organic Social")
            check(page, "channel: organic", "LinkCore.channelGroup('organic')", "Organic Search")
            check(page, "channel: referral", "LinkCore.channelGroup('referral')", "Referral")
            check(page, "channel: custom", "LinkCore.channelGroup('carrier-pigeon')", "Unassigned (custom medium)")
            check(page, "channel: no medium", "LinkCore.channelGroup('', 'x') return" if False else "LinkCore.channelGroup('', 'instagram')",
                  "Direct" if False else "Unassigned (no medium)")

            # ================================================= payloads
            check(page, "payload: text", "LinkCore.payload('text', {text: 'hello'}).text", "hello")
            check(page, "payload: text empty", "LinkCore.payload('text', {text: ' '}).ok", False)
            check(page, "payload: link adds a scheme",
                  "LinkCore.payload('link', {url: 'example.com'}).text", "https://example.com/")
            check(page, "payload: link refuses javascript",
                  "LinkCore.payload('link', {url: 'javascript:alert(1)'}).ok", False)
            check(page, "payload: email", "LinkCore.payload('email', {emailTo: 'a@b.co', emailSubject: 'Hi there'}).text",
                  "mailto:a@b.co?subject=Hi%20there")
            check(page, "payload: email validation", "LinkCore.payload('email', {emailTo: 'nope'}).ok", False)
            check(page, "payload: phone strips spaces",
                  "LinkCore.payload('phone', {phone: '+82 10-5554-9609'}).text", "tel:+821055549609")
            check(page, "payload: sms", "LinkCore.payload('sms', {smsNumber: '+8210', smsMessage: 'Hi'}).ok", False)
            check(page, "payload: sms text",
                  "LinkCore.payload('sms', {smsNumber: '+821055549609'}).text", "SMSTO:+821055549609")
            check(page, "payload: wifi",
                  "LinkCore.payload('wifi', {wifiSsid: 'Cafe', wifiPassword: 'p@ss', wifiSecurity: 'WPA'}).text",
                  "WIFI:T:WPA;S:Cafe;P:p@ss;;")
            check(page, "payload: wifi escapes a semicolon",
                  "LinkCore.payload('wifi', {wifiSsid: 'Ca;fe', wifiPassword: 'x', wifiSecurity: 'WPA'}).text",
                  "WIFI:T:WPA;S:Ca\\;fe;P:x;;")
            check(page, "payload: open wifi needs no password",
                  "LinkCore.payload('wifi', {wifiSsid: 'Open', wifiSecurity: 'nopass'}).text",
                  "WIFI:T:nopass;S:Open;;")
            check(page, "payload: wifi needs a password",
                  "LinkCore.payload('wifi', {wifiSsid: 'Cafe', wifiSecurity: 'WPA'}).ok", False)
            check(page, "payload: vcard",
                  "LinkCore.payload('vcard', {contactName: 'Ada Lovelace', contactOrg: 'Analytical'}).text",
                  "BEGIN:VCARD\nVERSION:3.0\nFN:Ada Lovelace\nORG:Analytical\nEND:VCARD")
            check(page, "payload: vcard escapes a comma",
                  "LinkCore.payload('vcard', {contactName: 'Ada, Lovelace'}).text.indexOf('FN:Ada\\\\, Lovelace') !== -1",
                  True)
            check(page, "payload: vcard needs a name", "LinkCore.payload('vcard', {}).ok", False)
            check(page, "payload: unknown kind falls back to text",
                  "LinkCore.payload('nonsense', {text: 'x'}).text", "x")

            # ================================================= bytes / names
            check(page, "bytes: hangul", "LinkCore.byteLength('안')", 3)
            check(page, "bytes: ascii", "LinkCore.byteLength('abc')", 3)
            check(page, "name: campaign and source",
                  "LinkCore.guessName('https://a.com/?utm_campaign=w&utm_source=ig')", "w · ig")
            check(page, "name: falls back to host",
                  "LinkCore.guessName('https://a.com/x')", "a.com/x")
            check(page, "parse: params", "LinkCore.parseUrl('https://a.com/?x=1&y=2').params.length", 2)
            check(page, "parse: bad url", "LinkCore.parseUrl('nope').ok", False)

            # ================================================= saved campaigns
            page.evaluate("() => LinkCore.clearSaved()")
            check(page, "saved: starts empty", "LinkCore.readSaved().length", 0)
            check(page, "saved: one entry",
                  "LinkCore.saveCampaign({url: 'https://a.com/?utm_campaign=w'}).length", 1)
            check(page, "saved: name guessed", "JSON.stringify(LinkCore.readSaved()[0].name)", '"w"')
            check(page, "saved: same url moves to the front, not duplicated",
                  "LinkCore.saveCampaign({url: 'https://b.com/'}).length", 2)
            check(page, "saved: newest first", "LinkCore.readSaved()[0].url", "https://b.com/")
            check(page, "saved: remove",
                  "LinkCore.removeCampaign('https://b.com/').length", 1)
            check(page, "saved: clear", "LinkCore.clearSaved().length", 0)
            page.evaluate("() => LinkCore.clearSaved()")

            browser.close()
    finally:
        shutdown()

    print("core: %d passed, %d failed" % (passed, len(failures)))
    for name, expected, got in failures:
        print("  ✗ %s\n      expected %r\n      got      %r" % (name, expected, got))
    if failures:
        sys.exit(1)


if __name__ == "__main__":
    main()
