#!/usr/bin/env python3
"""Unit tests for assets/js/text-core.js, run in a real browser engine.

    python3 word-counter/tools/test_core.py

The engine is a UMD file: the page loads it as window.TextCore, and so does this
test. Every case is a plain (name, javascript, expected) tuple, so a failure
names the rule that broke rather than a line number.
"""
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _harness  # noqa: E402

CORE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                    "assets", "js", "text-core.js")

passed = 0
failures = []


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
    with sync_playwright() as p:
        browser = _harness.launch(p)
        page = browser.new_page()
        page.set_content("<!doctype html><meta charset='utf-8'><title>core</title>")
        page.add_script_tag(path=CORE)
        assert page.evaluate("typeof window.TextCore") == "object", "TextCore did not load"

        W = "t => TextCore.countWords(t)"

        # ---- words: the rules the page promises on the guide page ----
        check(page, "words: empty", "TextCore.countWords('')", 0)
        check(page, "words: plain sentence", "TextCore.countWords('Hello, world!')", 2)
        check(page, "words: apostrophe stays one", "TextCore.countWords(\"don't\")", 1)
        check(page, "words: curly apostrophe", "TextCore.countWords('don\\u2019t')", 1)
        check(page, "words: hyphen stays one", "TextCore.countWords('well-known')", 1)
        check(page, "words: three hyphens still one", "TextCore.countWords('state-of-the-art')", 1)
        check(page, "words: code with hyphen", "TextCore.countWords('COVID-19')", 1)
        check(page, "words: spaced hyphen separates", "TextCore.countWords('the plan - which failed')", 4)
        check(page, "words: numbers count", "TextCore.countWords('2026')", 1)
        check(page, "words: grouped number is one", "TextCore.countWords('1,000')", 1)
        check(page, "words: decimal number is one", "TextCore.countWords('3.5')", 1)
        check(page, "words: ordinal is one", "TextCore.countWords('3rd place')", 2)
        check(page, "words: chinese per character", "TextCore.countWords('\\u4f60\\u597d\\u4e16\\u754c')", 4)
        check(page, "words: korean per space", "TextCore.countWords('\\uc548\\ub155\\ud558\\uc138\\uc694 \\uc5ec\\ub7ec\\ubd84')", 2)
        check(page, "words: mixed script token is one", "TextCore.countWords('PDF\\u30d5\\u30a1\\u30a4\\u30eb')", 1)
        check(page, "words: emoji are not words",
              "TextCore.countWords(String.fromCodePoint(0x1F600) + ' ' + String.fromCodePoint(0x1F44D))", 0)
        check(page, "words: newlines separate", "TextCore.countWords('one\\ntwo\\nthree')", 3)
        check(page, "words: em dash separates", "TextCore.countWords('a\\u2014b')", 2)
        check(page, "words: percent sign ignored", "TextCore.countWords('3.5%')", 1)
        check(page, "words: underscore is not a word", "TextCore.countWords('a_b')", 2)

        # ---- characters ----
        check(page, "chars: ascii", "TextCore.countCharacters('abc')", 3)
        check(page, "chars: emoji is one", "TextCore.countCharacters(String.fromCodePoint(0x1F600))", 1)
        check(page, "chars: spaces included", "TextCore.countCharacters('a b')", 3)
        check(page, "chars: spaces excluded", "TextCore.countCharactersNoSpaces('a b')", 2)
        check(page, "chars: newline excluded from no-space count", "TextCore.countCharactersNoSpaces('a\\nb')", 2)
        check(page, "chars: hangul", "TextCore.countCharacters('\\uc548\\ub155')", 2)

        # ---- sentences ----
        check(page, "sentences: three flat", "TextCore.countSentences('One. Two. Three.')", 3)
        check(page, "sentences: title abbreviation", "TextCore.countSentences('Dr. Smith wrote it. It was fine.')", 2)
        check(page, "sentences: e.g. abbreviation", "TextCore.countSentences('Use a tool, e.g. this one.')", 1)
        check(page, "sentences: initials", "TextCore.countSentences('J. K. Rowling wrote it.')", 1)
        check(page, "sentences: decimal point", "TextCore.countSentences('Version 3.5 is out. Done.')", 2)
        check(page, "sentences: no terminal punctuation", "TextCore.countSentences('No punctuation here')", 1)
        check(page, "sentences: ellipsis then question", "TextCore.countSentences('Wait... what?')", 2)
        check(page, "sentences: empty", "TextCore.countSentences('')", 0)
        check(page, "sentences: newline without stop", "TextCore.countSentences('Line one\\nline two')", 1)
        check(page, "sentences: exclamation", "TextCore.countSentences('Stop! Now.')", 2)

        # ---- paragraphs and lines ----
        check(page, "paragraphs: blank line splits", "TextCore.countParagraphs('a\\n\\nb')", 2)
        check(page, "paragraphs: single newline does not", "TextCore.countParagraphs('a\\nb')", 1)
        check(page, "paragraphs: empty", "TextCore.countParagraphs('   ')", 0)
        check(page, "lines: blank lines ignored", "TextCore.countLines('a\\n\\nb\\n')", 2)

        # ---- duration ----
        check(page, "duration: seconds", "TextCore.formatDuration(30)", "30 sec")
        check(page, "duration: one minute", "TextCore.formatDuration(60)", "1 min")
        check(page, "duration: minute and seconds", "TextCore.formatDuration(90)", "1 min 30 sec")
        check(page, "duration: hour", "TextCore.formatDuration(3600)", "1 h")
        check(page, "duration: hour and minutes", "TextCore.formatDuration(3900)", "1 h 5 min")

        # ---- syllables (English heuristic) ----
        check(page, "syllables: cat", "TextCore.syllables('cat')", 1)
        check(page, "syllables: hello", "TextCore.syllables('hello')", 2)
        check(page, "syllables: beautiful (vowel groups)", "TextCore.syllables('beautiful')", 4)
        check(page, "syllables: punctuation ignored", "TextCore.syllables(\"cat's\")", 1)

        # ---- readability ----
        easy = "The cat sat on the mat. " * 10
        check(page, "readability: 60 short words available",
              "TextCore.readability(%r).available" % easy.strip(), True)
        check(page, "readability: short text unavailable",
              "TextCore.readability('Short text.').available", False)
        check(page, "readability: reason is needs",
              "TextCore.readability('Short text.').reason", "needs")
        check(page, "readability: non-English unavailable",
              "TextCore.readability('\\uc548\\ub155\\ud558\\uc138\\uc694 \\uc5ec\\ub7ec\\ubd84').reason", "none")
        check(page, "readability: easy text scores high",
              "TextCore.readability(%r).flesch > 90" % easy.strip(), True)
        check(page, "readability: easy text level",
              "TextCore.readability(%r).level" % easy.strip(), "Very easy")
        check(page, "readability: avg sentence is six",
              "TextCore.readability(%r).avgSentence" % easy.strip(), 6)

        hard = ("Notwithstanding the aforementioned considerations, the implementation of "
                "comprehensive organisational restructuring initiatives necessitates a "
                "multifaceted methodological framework. " * 3)
        check(page, "readability: dense text scores lower",
              "TextCore.readability(%r).flesch < TextCore.readability(%r).flesch" % (hard.strip(), easy.strip()), True)

        # ---- limits ----
        check(page, "limits: fourteen rows", "TextCore.limitRows(0).length", 14)
        check(page, "limits: x post boundary",
              "TextCore.limitRows(280).find(r => r.key === 'x').over", False)
        check(page, "limits: x post over",
              "TextCore.limitRows(281).find(r => r.key === 'x').over", True)
        check(page, "limits: remaining is negative when over",
              "TextCore.limitRows(300).find(r => r.key === 'x').remaining", -20)
        check(page, "limits: meta description limit",
              "TextCore.limitRows(0).find(r => r.key === 'metadesc').limit", 155)

        # ---- word frequency ----
        freq_text = "apple apple apple banana banana cherry"
        check(page, "frequency: top word", "TextCore.wordFrequency(%r).items[0].word" % freq_text, "apple")
        check(page, "frequency: top count", "TextCore.wordFrequency(%r).items[0].count" % freq_text, 3)
        check(page, "frequency: share rounds", "TextCore.wordFrequency(%r).items[0].share" % freq_text, 50)
        check(page, "frequency: stopwords hidden by default",
              "TextCore.wordFrequency('the the the cat').items.some(i => i.word === 'the')", False)
        check(page, "frequency: stopwords can be shown",
              "TextCore.wordFrequency('the the the cat', {includeCommon: true}).items[0].word", "the")

        # ---- issues ----
        check(page, "issues: double space found",
              "TextCore.findIssues('Hello  world.').items.some(i => i.id === 'double-space')", True)
        check(page, "issues: repeated word found",
              "TextCore.findIssues('This is the the plan.').items.find(i => i.id === 'repeated-word').count", 1)
        check(page, "issues: repeated word different forms ignored",
              "TextCore.findIssues('The plan plans nothing.').items.some(i => i.id === 'repeated-word')", False)
        check(page, "issues: filler found",
              "TextCore.findIssues('This is very good.').items.find(i => i.id === 'filler').count", 1)
        check(page, "issues: space before punctuation",
              "TextCore.findIssues('Wait , what?').items.some(i => i.id === 'space-before-punct')", True)
        check(page, "issues: passive found",
              "TextCore.findIssues('The report was written by the team.').items.some(i => i.id === 'passive')", True)
        long_sentence = " ".join(["word"] * 31) + "."
        check(page, "issues: long sentence found",
              "TextCore.findIssues(%r).items.find(i => i.id === 'long-sentence').count" % long_sentence, 1)
        check(page, "issues: clean text has no items",
              "TextCore.findIssues('The cat sat on the mat.').items.length", 0)
        check(page, "issues: minor items sort last",
              "TextCore.findIssues('He said \\\"hello\\\"  twice. The the end.').items.slice(-1)[0].id", "straight-quotes")

        # ---- keyword match ----
        job = ("We are looking for a Python developer with strong SQL experience. "
               "The developer will write Python services, review SQL queries and work with "
               "the data team on reporting. Experience with Python and SQL is essential.")
        resume = "I write Python services and maintain reporting dashboards for a data team."
        check(page, "match: available with a full ad",
              "TextCore.keywordMatch(%r, %r).available" % (resume, job), True)
        check(page, "match: python matched",
              "TextCore.keywordMatch(%r, %r).matched.some(m => m.term === 'python')" % (resume, job), True)
        check(page, "match: sql missing",
              "TextCore.keywordMatch(%r, %r).missing.some(m => m.term === 'sql')" % (resume, job), True)
        check(page, "match: coverage is a percentage",
              "typeof TextCore.keywordMatch(%r, %r).coverage" % (resume, job), "number")
        check(page, "match: short ad refused",
              "TextCore.keywordMatch('Python', 'We need Python.').reason", "short")
        check(page, "match: plural allowed",
              "TextCore.keywordMatch('I reviewed the report.', %r).matched.some(m => m.term === 'reports' || m.term === 'report')" %
              "The reports are due on Friday. The reports must be signed by a manager. Send the reports today please, with the summary attached.", True)
        check(page, "match: empty resume gives nothing matched",
              "TextCore.keywordMatch('', %r).matched.length" % job, 0)

        # ---- analyse: the whole object ----
        sample = ("The plan was written on one page. It named the deliverables, the price and the date. "
                  "Nothing else was needed.")
        check(page, "analyse: has text", "TextCore.analyse(%r).hasText" % sample, True)
        check(page, "analyse: word count matches", "TextCore.analyse(%r).words" % sample,
              page.evaluate("TextCore.countWords(%r)" % sample))
        check(page, "analyse: characters at least words",
              "TextCore.analyse(%r).characters >= TextCore.analyse(%r).words" % (sample, sample), True)
        check(page, "analyse: unique words counted", "TextCore.analyse(%r).uniqueWords > 10" % sample, True)
        check(page, "analyse: reading seconds positive",
              "TextCore.analyse(%r).readingSeconds > 0" % sample, True)
        check(page, "analyse: empty text", "TextCore.analyse('').hasText", False)
        check(page, "analyse: empty has no sentences", "TextCore.analyse('').sentences", 0)
        check(page, "analyse: longest word", "TextCore.analyse('a extraordinary day').longestWord", "extraordinary")

        browser.close()

    print("core: %d passed, %d failed" % (passed, len(failures)))
    for name, expected, got in failures:
        print("  ✗ %s\n      expected %r\n      got      %r" % (name, expected, got))
    if failures:
        sys.exit(1)


if __name__ == "__main__":
    main()
