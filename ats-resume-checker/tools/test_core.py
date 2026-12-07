#!/usr/bin/env python3
"""Unit tests for ats-core.js, run in a real browser engine.

    python3 ats-resume-checker/tools/test_core.py

Each case is (name, javascript expression, expected), so a failure names the rule
that broke rather than a line number. Strings that contain quotes or newlines go
through json.dumps so the JavaScript sees exactly the Python string.
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _harness  # noqa: E402

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CORE = os.path.join(HERE, "assets", "js", "ats-core.js")

passed = 0
failures = []


def S(text):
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


JOB = """Senior Marketing Manager — B2B SaaS

About the role
We are looking for a marketing manager to own demand generation for our product.

What you will do
- Plan campaigns across email, paid search and LinkedIn
- Build reports in Google Analytics 4 and HubSpot

Requirements
- 5+ years in B2B marketing
- Hands-on experience with HubSpot
- Strong analytical skills: Excel and basic SQL queries

Preferred qualifications
- Experience with SEO and content marketing
- Experience with Salesforce reporting
"""

RESUME_GOOD = """Jordan Avery
jordan.avery@example.com | (415) 555-0138
linkedin.com/in/jordanavery

SUMMARY
Marketing manager with six years in B2B demand generation.

EXPERIENCE
Marketing Manager - Northwind Data
01/2021 - Present
- Ran 14 campaigns a quarter with a $480k budget and cut cost per lead 38%.
- Built HubSpot workflows that routed 3,000 inbound leads.
- Wrote SQL queries for the weekly pipeline report in Google Analytics.

EDUCATION
B.A. Communications - San Jose State University, 2018

SKILLS
HubSpot, SQL, Excel, Google Analytics, B2B, Email marketing
"""

RESUME_WEAK = """Jordan Avery
jordan.avery@example.com

EXPERIENCE
Marketing Manager - Northwind Data
2021 - Present
- Responsible for all demand generation campaigns for the mid-market segment.
- Worked on email campaigns and helped with landing page copy.
- Helped with the relationship with the sales team.

References available upon request.
"""


def main():
    base, shutdown = _harness.serve()
    try:
        with sync_playwright() as p:
            browser = _harness.launch(p)
            page = browser.new_page()
            page.goto(base + "/ats-resume-checker/about.html", wait_until="load")
            page.add_script_tag(path=CORE)
            assert page.evaluate("typeof window.ATS") == "object", "ATS did not load"

            # ---------------------------------------------------------------- text
            check(page, "flatten lowercases and folds punctuation",
                  "ATS.flatten(%s)" % S("Built Dashboards — Quickly!"),
                  " built dashboards quickly ")

            check(page, "countPhrase does not match inside a word",
                  "ATS.countPhrase(ATS.flatten(%s), 'sql')" % S("MySQL and PostgreSQL, but no SQL yet"),
                  1)

            check(page, "countPhrase matches a plural",
                  "ATS.countPhrase(ATS.flatten(%s), 'campaign')" % S("campaign campaigns"),
                  2)

            check(page, "countPhrase keeps a dotted term whole",
                  "ATS.countPhrase(ATS.flatten(%s), 'node.js')" % S("We use Node.js daily"),
                  1)

            check(page, "stem pairs manage and management",
                  "ATS.stem('management') === ATS.stem('managed')",
                  True)

            check(page, "stem pairs analyze and analyzed",
                  "ATS.stem('analyze') === ATS.stem('analyzed')",
                  True)

            # ------------------------------------------------------------ sections
            check(page, "parseSections finds the standard headings",
                  "ATS.parseSections(%s).map(s => s.id)" % S(RESUME_GOOD),
                  ["header", "summary", "experience", "education", "skills"])

            check(page, "parseSections keeps the header before the first heading",
                  "ATS.parseSections(%s)[0].lines.length" % S(RESUME_GOOD),
                  3)

            # ------------------------------------------------------------- contact
            check(page, "contactInfo reads email, phone and LinkedIn",
                  "(() => { const c = ATS.contactInfo(%s); return [c.email, c.phone.length > 0, c.linkedin]; })()"
                  % S(RESUME_GOOD),
                  ["jordan.avery@example.com", True, True])

            check(page, "contactInfo does not invent an email",
                  "ATS.contactInfo(%s).email" % S("Jordan Avery\nSan Francisco"),
                  "")

            # --------------------------------------------------------------- dates
            check(page, "dateFormats flags two formats in one document",
                  "ATS.dateFormats(%s).mixed" % S("01/2021 - Present\nJun 2018 - Dec 2020"),
                  True)

            check(page, "dateFormats accepts one format",
                  "ATS.dateFormats(%s).mixed" % S("01/2021 - Present\n06/2018 - 12/2020"),
                  False)

            # ---------------------------------------------------------------- title
            check(page, "findJobTitle reads a labelled title",
                  "ATS.findJobTitle(%s)" % S("Job Title: Data Analyst\n\nRequirements\n- SQL"),
                  "Data Analyst")

            check(page, "findJobTitle falls back to the first title-like line",
                  "ATS.findJobTitle(%s)" % S("Senior Marketing Manager - B2B SaaS\n\nAbout the role\nWe are hiring."),
                  "Senior Marketing Manager - B2B SaaS")

            # ---------------------------------------------------------------- modes
            check(page, "lineModes keeps preferred separate from required",
                  "(() => { const m = ATS.lineModes(%s); return [m[9], m[14]]; })()" % S(JOB),
                  ["required", "preferred"])

            # ------------------------------------------------------------- keywords
            check(page, "keywordFromJD brings back the ad's tools",
                  "ATS.keywordFromJD(%s).map(k => k.label).filter(l => ['SQL','HubSpot','Excel','SEO'].includes(l)).sort()"
                  % S(JOB),
                  ["Excel", "HubSpot", "SEO", "SQL"])

            check(page, "keywordFromJD puts SEO under preferred",
                  "ATS.keywordFromJD(%s).find(k => k.label === 'SEO').requirement" % S(JOB),
                  "preferred")

            check(page, "keywordFromJD puts SQL under required",
                  "ATS.keywordFromJD(%s).find(k => k.label === 'SQL').requirement" % S(JOB),
                  "required")

            check(page, "keywordFromJD drops generic business words",
                  "ATS.keywordFromJD(%s).some(k => ['Product','Team','Platform','Reporting'].includes(k.label))" % S(JOB),
                  False)

            check(page, "keywordFromJD caps the list",
                  "ATS.keywordFromJD(%s).length <= 45" % S(JOB),
                  True)

            # -------------------------------------------------------------- report
            check(page, "a matching resume scores in the good band",
                  "(() => { const r = ATS.analyze(%s, %s); return r.score >= 68; })()" % (S(RESUME_GOOD), S(JOB)),
                  True)

            check(page, "a weak resume scores lower than a matching one",
                  "(() => { const a = ATS.analyze(%s, %s).score; const b = ATS.analyze(%s, %s).score; return a > b; })()"
                  % (S(RESUME_GOOD), S(JOB), S(RESUME_WEAK), S(JOB)),
                  True)

            check(page, "the same documents give the same score",
                  "(() => { const a = ATS.analyze(%s, %s).score; const b = ATS.analyze(%s, %s).score; return a === b; })()"
                  % (S(RESUME_GOOD), S(JOB), S(RESUME_GOOD), S(JOB)),
                  True)

            check(page, "a matched term reports the section it was found in",
                  "(() => { const r = ATS.analyze(%s, %s); const k = r.keywords.find(k => k.label === 'HubSpot'); return [k.matched, k.where.indexOf('experience') !== -1]; })()"
                  % (S(RESUME_GOOD), S(JOB)),
                  [True, True])

            check(page, "Google Ads is not found through Google Analytics",
                  "(() => { const r = ATS.analyze(%s, %s); const k = r.keywords.find(k => k.label === 'Google Ads'); return k.matched; })()"
                  % (S("Google Analytics and Excel"), S("Requirements\n- Google Ads experience")),
                  False)

            check(page, "a missing required term lands in the required-missing list",
                  "(() => { const r = ATS.analyze(%s, %s); return r.stats.requiredMissing.indexOf('SQL') !== -1; })()"
                  % (S(RESUME_WEAK), S(JOB)),
                  True)

            check(page, "an empty ad falls back to a format-only report",
                  "(() => { const r = ATS.analyze(%s, ''); return [r.hasJobText, r.keywords.length]; })()" % S(RESUME_GOOD),
                  [False, 0])

            check(page, "the sub-scores are all between 0 and 1",
                  "(() => { const s = ATS.analyze(%s, %s).sub; return Object.values(s).every(v => v >= 0 && v <= 1); })()"
                  % (S(RESUME_WEAK), S(JOB)),
                  True)

            # -------------------------------------------------------------- checks
            def status(resume, check_id, job="''"):
                return ("(() => { const r = ATS.analyze(%s, %s); const c = r.checks.find(c => c.id === %s); return c ? c.status : 'missing'; })()"
                        % (S(resume), job, S(check_id)))

            check(page, "a missing email is a must-fix", status(RESUME_WEAK.replace("jordan.avery@example.com\n", ""), "contact-email"),
                  "fix")
            check(page, "an email is a pass", status(RESUME_GOOD, "contact-email"), "pass")
            check(page, "a table pipe is a warning", status(RESUME_GOOD + "\n| Role | Dates |\n| Manager | 2021 |", "layout-tables"),
                  "warn")
            check(page, "no table is a pass", status(RESUME_GOOD, "layout-tables"), "pass")
            check(page, "mixed dates are a warning", status(RESUME_GOOD + "\nJun 2018 - Dec 2020", "dates"), "warn")
            check(page, "'responsible for' is a warning", status(RESUME_WEAK, "impact-verbs"), "warn")
            check(page, "'references available' is a must-fix", status(RESUME_WEAK, "house-references"), "fix")
            check(page, "no quantified bullets is a must-fix", status(RESUME_WEAK, "impact-numbers"), "fix")
            check(page, "quantified bullets pass", status(RESUME_GOOD, "impact-numbers"), "pass")
            check(page, "missing experience heading is a must-fix", status("Jordan Avery\njordan@example.com\nDid some work.", "section-experience"),
                  "fix")
            check(page, "the fix list starts with must-fix items",
                  "(() => { const r = ATS.analyze(%s, %s); return r.fixes[0].priority; })()" % (S(RESUME_WEAK), S(JOB)),
                  "High")

            check(page, "toText carries the score and the missing list",
                  "(() => { const r = ATS.analyze(%s, %s); const t = ATS.toText(r); return t.indexOf('RESUME LENS') === 0 && t.indexOf('Missing required') !== -1; })()"
                  % (S(RESUME_WEAK), S(JOB)),
                  True)

            # ------------------------------------------------------------ hygiene
            check(page, "the engine never touches the network",
                  "typeof ATS.analyze === 'function' && window.fetch.toString().indexOf('[native code]') !== -1",
                  True)

            browser.close()
    finally:
        shutdown()

    total = passed + len(failures)
    if failures:
        print("FAILED %d of %d" % (len(failures), total))
        for name, expected, got in failures:
            print("  - %s\n      expected: %r\n      got:      %r" % (name, expected, got))
        return 1
    print("PASS %d/%d assertions" % (passed, total))
    return 0


if __name__ == "__main__":
    sys.exit(main())
