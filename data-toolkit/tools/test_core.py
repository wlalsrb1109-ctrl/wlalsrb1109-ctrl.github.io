#!/usr/bin/env python3
"""Unit tests for assets/js/data-core.js, run in a real browser engine.

    python3 data-toolkit/tools/test_core.py

Every case is a (name, javascript, expected) tuple, so a failure names the rule
that broke rather than a line number. Text that contains quotes or newlines is
passed through json.dumps, so the JavaScript sees exactly the Python string.
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _harness  # noqa: E402

CORE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                    "assets", "js", "data-core.js")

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
    with sync_playwright() as p:
        browser = _harness.launch(p)
        page = browser.new_page()
        page.set_content("<!doctype html><meta charset='utf-8'><title>core</title>")
        page.add_script_tag(path=CORE)
        assert page.evaluate("typeof window.DataCore") == "object", "DataCore did not load"

        # ------------------------------------------------------------ detection
        check(page, "detect: empty", "DataCore.detectFormat('')", "empty")
        check(page, "detect: whitespace only", "DataCore.detectFormat(%s)" % L("  \n "), "empty")
        check(page, "detect: object", "DataCore.detectFormat(%s)" % L('{"a":1}'), "json")
        check(page, "detect: array", "DataCore.detectFormat('[1,2]')", "json")
        check(page, "detect: leading whitespace", "DataCore.detectFormat('  [1]')", "json")
        check(page, "detect: BOM is ignored", "DataCore.detectFormat(%s)" % L('\ufeff{"a":1}'), "json")
        check(page, "detect: csv with comma", "DataCore.detectFormat(%s)" % L("a,b\n1,2"), "csv")
        check(page, "detect: csv semicolon", "DataCore.detectFormat(%s)" % L("a;b\n1;2"), "csv")
        check(page, "detect: one column, no delimiter", "DataCore.detectFormat(%s)" % L("name\nAda"), "csv")

        # ------------------------------------------------------------ json parse
        check(page, "json: valid", "DataCore.parseJson(%s).ok" % L('{"a":1}'), True)
        check(page, "json: value", "DataCore.parseJson('[1,2,3]').value.length", 3)
        check(page, "json: trailing comma fails", "DataCore.parseJson(%s).ok" % L('{"a":1,}'), False)
        check(page, "json: trailing comma line", "DataCore.parseJson(%s).error.line" % L('{"a":1,}'), 1)
        check(page, "json: trailing comma column", "DataCore.parseJson(%s).error.column" % L('{"a":1,}'), 8)
        check(page, "json: trailing comma hint",
              "DataCore.parseJson(%s).error.hint.indexOf('trailing comma') !== -1" % L('{"a":1,}'), True)
        check(page, "json: error on line two",
              "DataCore.parseJson(%s).error.line" % L('[\n  {"a": }\n]'), 2)
        check(page, "json: single quote hint",
              "DataCore.parseJson(%s).error.hint.indexOf('double quotes') !== -1" % L("{'a':1}"), True)
        check(page, "json: empty input",
              "DataCore.parseJson('').error.message", "There is no JSON to read.")
        check(page, "json: position is numeric",
              "typeof DataCore.parseJson('[1,').error.position", "number")
        check(page, "json: error line text",
              "DataCore.parseJson(%s).error.lineText" % L('{\n  "a": 1,\n}'), "}")
        check(page, "json: trailing comma line three",
              "DataCore.parseJson(%s).error.line" % L('{\n  "a": 1,\n}'), 3)

        # ------------------------------------------------------------ json lines
        lines = '{"a":1}\n{"a":2}\n'
        check(page, "lines: read", "DataCore.readJsonText(%s).jsonLines" % L(lines), True)
        check(page, "lines: count", "DataCore.readJsonText(%s).value.length" % L(lines), 2)
        check(page, "lines: plain json is not lines",
              "DataCore.readJsonText('[1,2]').jsonLines", False)
        check(page, "lines: blank lines skipped",
              "DataCore.readJsonText(%s).value.length" % L('{"a":1}\n\n{"a":2}'), 2)

        # ------------------------------------------------------------ analysis
        check(page, "stats: type array", "DataCore.analyseJson([1,2]).type", "array")
        check(page, "stats: length", "DataCore.analyseJson([1,2,3]).length", 3)
        check(page, "stats: keys counted", "DataCore.analyseJson({a:1,b:{c:2}}).keys", 3)
        check(page, "stats: depth", "DataCore.analyseJson({a:{b:{c:1}}}).depth", 4)
        check(page, "stats: nodes", "DataCore.analyseJson({a:1}).nodes", 2)
        check(page, "stats: object length is key count", "DataCore.analyseJson({a:1,b:2}).length", 2)

        # ------------------------------------------------------------ flatten
        check(page, "flatten: nested",
              "JSON.stringify(DataCore.flattenObject({a:{b:1},c:2}))", '{"a.b":1,"c":2}')
        check(page, "flatten: deep",
              "JSON.stringify(DataCore.flattenObject({a:{b:{c:'x'}}}))", '{"a.b.c":"x"}')
        check(page, "flatten: array stays a value",
              "DataCore.flattenObject({a:[1,2]})['a'].length", 2)
        check(page, "flatten: empty object kept",
              "JSON.stringify(DataCore.flattenObject({a:{}}))", '{"a":{}}')

        # ------------------------------------------------------------ rows from json
        check(page, "rows: union of keys",
              "JSON.stringify(DataCore.rowsFromJson([{a:1},{b:2}]).columns)", '["a","b"]')
        check(page, "rows: missing key is absent",
              "DataCore.rowsFromJson([{a:1},{b:2}]).rows[0].b", None)
        check(page, "rows: first-seen order",
              "JSON.stringify(DataCore.rowsFromJson([{b:1,a:2}]).columns)", '["b","a"]')
        check(page, "rows: sort keys",
              "JSON.stringify(DataCore.rowsFromJson([{b:1,a:2}],{sortKeys:true}).columns)", '["a","b"]')
        check(page, "rows: nested flattened by default",
              "JSON.stringify(DataCore.rowsFromJson([{a:{b:1}}]).columns)", '["a.b"]')
        check(page, "rows: flatten can be turned off",
              "DataCore.rowsFromJson([{a:{b:1}}],{flatten:false}).rows[0].a", '{"b":1}')
        check(page, "rows: null is empty", "DataCore.rowsFromJson([{a:null}]).rows[0].a", "")
        check(page, "rows: number as string", "DataCore.rowsFromJson([{a:1.5}]).rows[0].a", "1.5")
        check(page, "rows: boolean as string", "DataCore.rowsFromJson([{a:true}]).rows[0].a", "true")
        check(page, "rows: array of arrays",
              "JSON.stringify(DataCore.rowsFromJson([[1,2],[3,4]]).columns)", '["column_1","column_2"]')
        check(page, "rows: array of arrays cells",
              "DataCore.rowsFromJson([[1,2]]).rows[0].column_2", "2")
        check(page, "rows: primitives",
              "JSON.stringify(DataCore.rowsFromJson([1,2]).columns)", '["value"]')
        check(page, "rows: single object is one row",
              "DataCore.rowsFromJson({a:1}).rows.length", 1)
        check(page, "rows: empty array note",
              "DataCore.rowsFromJson([]).notes.length", 1)
        check(page, "rows: array note mentions JSON text",
              "DataCore.rowsFromJson([{a:[1]}]).notes.join(' ').indexOf('JSON text') !== -1", True)

        # ------------------------------------------------------------ csv writing
        check(page, "write: plain", "DataCore.serializeCsv([['a','b']],{trailingEol:false})", "a,b")
        check(page, "write: comma is quoted",
              "DataCore.serializeCsv([['Chen, Mira']],{trailingEol:false})", '"Chen, Mira"')
        check(page, "write: quote is doubled",
              "DataCore.serializeCsv([[%s]],{trailingEol:false})" % L('say "hi"'), '"say ""hi"""')
        check(page, "write: newline is quoted",
              "DataCore.serializeCsv([[%s]],{trailingEol:false})" % L("a\nb"), '"a\nb"')
        check(page, "write: leading space is quoted",
              "DataCore.serializeCsv([[' a']],{trailingEol:false})", '" a"')
        check(page, "write: tab delimiter needs quotes",
              "DataCore.serializeCsv([['a,b']],{delimiter:'\\t',trailingEol:false})", "a,b")
        check(page, "write: quote all",
              "DataCore.serializeCsv([['a','b']],{quoteAll:true,trailingEol:false})", '"a","b"')
        check(page, "write: crlf",
              "DataCore.serializeCsv([['a'],['b']],{trailingEol:false})", "a\r\nb")
        check(page, "write: trailing eol by default",
              "DataCore.serializeCsv([['a']])", "a\r\n")
        check(page, "write: null is empty",
              "DataCore.serializeCsv([[null,'x']],{trailingEol:false})", ",x")

        # ------------------------------------------------------------ csv parsing
        check(page, "read: rows", "DataCore.parseCsv(%s).rows.length" % L("a,b\n1,2"), 2)
        check(page, "read: cells",
              "JSON.stringify(DataCore.parseCsv(%s).rows[1])" % L("a,b\n1,2"), '["1","2"]')
        check(page, "read: quoted comma",
              "DataCore.parseCsv(%s).rows[1][0]" % L('a\n"x,y"'), "x,y")
        check(page, "read: doubled quote",
              "DataCore.parseCsv(%s).rows[1][0]" % L('a\n"say ""hi"""'), 'say "hi"')
        check(page, "read: newline inside quotes",
              "DataCore.parseCsv(%s).rows[1][0]" % L('a\n"one\ntwo"'), "one\ntwo")
        check(page, "read: crlf",
              "DataCore.parseCsv(%s).rows.length" % L("a,b\r\n1,2\r\n"), 2)
        check(page, "read: trailing newline ignored",
              "DataCore.parseCsv(%s).rows.length" % L("a\n1\n"), 2)
        check(page, "read: blank lines skipped",
              "DataCore.parseCsv(%s).rows.length" % L("a\n\n1\n\n"), 2)
        check(page, "read: empty cells kept",
              "JSON.stringify(DataCore.parseCsv(%s).rows[1])" % L("a,b,c\n1,,3"), '["1","","3"]')
        check(page, "read: BOM removed",
              "DataCore.parseCsv(%s).rows[0][0]" % L("\ufeffa,b\n1,2"), "a")
        check(page, "read: unterminated quote fails",
              "DataCore.parseCsv(%s).ok" % L('a\n"open'), False)
        check(page, "read: unterminated quote line",
              "DataCore.parseCsv(%s).error.line" % L('a\n"open'), 2)
        check(page, "read: semicolon detected",
              "DataCore.parseCsv(%s).delimiter" % L("a;b\n1;2"), ";")
        check(page, "read: explicit delimiter wins",
              "DataCore.parseCsv(%s,{delimiter:';'}).rows[1][1]" % L("a;b\n1;2"), "2")

        # ------------------------------------------------------------ sniffing
        check(page, "sniff: comma", "DataCore.sniffDelimiter(%s)" % L("a,b\n1,2"), ",")
        check(page, "sniff: semicolon", "DataCore.sniffDelimiter(%s)" % L("a;b;c\n1;2;3"), ";")
        check(page, "sniff: tab", "DataCore.sniffDelimiter(%s)" % L("a\tb\n1\t2"), "\t")
        check(page, "sniff: pipe", "DataCore.sniffDelimiter(%s)" % L("a|b\n1|2"), "|")
        check(page, "sniff: delimiters inside quotes ignored",
              "DataCore.sniffDelimiter(%s)" % L('a;b\n"x;y;z;w";2'), ";")
        check(page, "sniff: single column defaults to comma",
              "DataCore.sniffDelimiter(%s)" % L("name\nAda"), ",")

        # ------------------------------------------------------------ inference
        check(page, "infer: numbers", "DataCore.inferColumn(['1','2.5','-3'])", "number")
        check(page, "infer: leading zero is text", "DataCore.inferColumn(['01234','5678'])", "text")
        check(page, "infer: mixed is text", "DataCore.inferColumn(['1','n/a'])", "text")
        check(page, "infer: boolean", "DataCore.inferColumn(['true','false'])", "boolean")
        check(page, "infer: null", "DataCore.inferColumn(['null'])", "null")
        check(page, "infer: empty is text", "DataCore.inferColumn(['',''])", "text")
        check(page, "infer: long id is text",
              "DataCore.inferColumn(['12345678901234567890'])", "text")
        check(page, "infer: empty values ignored", "DataCore.inferColumn(['1',''])", "number")
        check(page, "infer: only zero", "DataCore.inferColumn(['0'])", "number")

        # ------------------------------------------------------------ csv to json
        csv = "id,name,zip,price,paid\n1,Ada,01234,1.50,true\n2,Bob,98765,2.25,false\n"
        check(page, "c2j: json parses", "JSON.parse(DataCore.csvToJson(%s).output).length" % L(csv), 2)
        check(page, "c2j: number column",
              "JSON.parse(DataCore.csvToJson(%s).output)[0].id" % L(csv), 1)
        check(page, "c2j: zip stays text",
              "JSON.parse(DataCore.csvToJson(%s).output)[0].zip" % L(csv), "01234")
        check(page, "c2j: price is numeric",
              "JSON.parse(DataCore.csvToJson(%s).output)[0].price" % L(csv), 1.5)
        check(page, "c2j: boolean",
              "JSON.parse(DataCore.csvToJson(%s).output)[0].paid" % L(csv), True)
        check(page, "c2j: json lines",
              "DataCore.csvToJson(%s,{jsonLines:true}).output.split('\\n').length" % L(csv), 2)
        check(page, "c2j: inference off keeps strings",
              "JSON.parse(DataCore.csvToJson(%s,{inferTypes:false}).output)[0].id" % L(csv), "1")
        check(page, "c2j: duplicate header made unique",
              "JSON.stringify(Object.keys(JSON.parse(DataCore.csvToJson(%s).output)[0]))" % L("a,a\n1,2"),
              '["a","a_2"]')
        check(page, "c2j: empty header named",
              "Object.keys(JSON.parse(DataCore.csvToJson(%s).output)[0])[1]" % L("a,\n1,2"), "column_2")
        check(page, "c2j: ragged rows padded",
              "JSON.parse(DataCore.csvToJson(%s).output)[1].column_3" % L("a,b\n1,2\n3,4,5"), 5)
        check(page, "c2j: no header uses column names",
              "Object.keys(JSON.parse(DataCore.csvToJson(%s,{header:false}).output)[0])[0]" % L("1,2"),
              "column_1")
        check(page, "c2j: empty cells in a numeric column are null",
              "JSON.parse(DataCore.csvToJson(%s).output)[0].b" % L("a,b\n1,\n2,3"), None)
        check(page, "c2j: empty cells in a text column stay empty",
              "JSON.parse(DataCore.csvToJson(%s).output)[0].b" % L("a,b\nx,\ny,z"), "")
        check(page, "c2j: empty input gives an array", "DataCore.csvToJson('').output", "[]")
        check(page, "c2j: unclosed quote reported", "DataCore.csvToJson(%s).ok" % L('a\n"x'), False)
        check(page, "c2j: quoted header cell",
              "Object.keys(JSON.parse(DataCore.csvToJson(%s).output)[0])[0]" % L('"full name",age\nAda,3'),
              "full name")

        # ------------------------------------------------------------ convert
        json_in = ('[{"id":1,"name":"Ada","address":{"city":"Seoul"}},'
                   '{"id":2,"name":"Chen, Mira","note":"a\\nb"}]')
        expected = ('id,name,address.city,note\r\n'
                    '1,Ada,Seoul,\r\n'
                    '2,"Chen, Mira",,"a\nb"\r\n')
        check(page, "convert: json to csv", "DataCore.convert(%s,{to:'csv'}).output" % L(json_in), expected)
        check(page, "convert: rows", "DataCore.convert(%s,{to:'csv'}).meta.rows" % L(json_in), 2)
        check(page, "convert: columns", "DataCore.convert(%s,{to:'csv'}).meta.columns.length" % L(json_in), 4)
        check(page, "convert: comma delimiter default",
              "DataCore.convert(%s,{to:'csv'}).meta.delimiter" % L(json_in), ",")
        check(page, "convert: tsv delimiter",
              "DataCore.convert(%s,{to:'tsv'}).meta.delimiter" % L(json_in), "\t")
        check(page, "convert: semicolon option",
              "DataCore.convert(%s,{to:'csv',delimiter:';'}).output.split('\\r\\n')[0]" % L(json_in),
              "id;name;address.city;note")
        check(page, "convert: flatten off keeps json text",
              "DataCore.convert(%s,{to:'csv',flatten:false}).output.split('\\r\\n')[0]" % L('[{"a":{"b":1}}]'),
              "a")
        check(page, "convert: quote all",
              "DataCore.convert(%s,{to:'csv',quoteAll:true}).output" % L('[{"a":1}]'),
              '"a"\r\n"1"\r\n')
        check(page, "convert: empty input code", "DataCore.convert('',{to:'csv'}).code", "empty")
        check(page, "convert: json error code", "DataCore.convert(%s,{to:'csv'}).code" % L('{"a":}'),
              "json-parse")
        check(page, "convert: json error line", "DataCore.convert(%s,{to:'csv'}).error.line" % L('{"a":}'), 1)
        check(page, "convert: preview exists",
              "DataCore.convert(%s,{to:'csv'}).meta.preview.length" % L(json_in), 2)
        check(page, "convert: input info rows",
              "DataCore.convert(%s,{to:'csv'}).meta.input.rows" % L(json_in), 2)

        back = page.evaluate("DataCore.convert(%s,{to:'json'}).output" % L(expected))
        check(page, "convert: csv to json names", "JSON.parse(%s)[1].name" % L(back), "Chen, Mira")
        check(page, "convert: csv to json note kept", "JSON.parse(%s)[1].note" % L(back), "a\nb")
        check(page, "convert: round trip id is a number", "JSON.parse(%s)[0].id" % L(back), 1)
        check(page, "convert: round trip address stays a dotted key",
              "JSON.parse(%s)[0]['address.city']" % L(back), "Seoul")

        check(page, "convert: pretty indent two", "DataCore.convert('[1,2]',{to:'json'}).output",
              "[\n  1,\n  2\n]")
        check(page, "convert: minified", "DataCore.convert('[1, 2]',{to:'min'}).output", "[1,2]")
        check(page, "convert: sort keys in json",
              "DataCore.convert(%s,{to:'json',sortKeys:true}).output" % L('{"b":1,"a":2}'),
              '{\n  "a": 2,\n  "b": 1\n}')
        check(page, "convert: tab indent", "DataCore.convert('[1]',{to:'json',indent:'\\t'}).output",
              "[\n\t1\n]")
        check(page, "convert: json lines to csv",
              "DataCore.convert(%s,{to:'csv'}).output.trim().split('\\r\\n').length" % L('{"a":1}\n{"a":2}'), 3)
        check(page, "convert: json lines note",
              "DataCore.convert(%s,{to:'csv'}).meta.notes[0].indexOf('JSON Lines') !== -1"
              % L('{"a":1}\n{"a":2}'), True)
        check(page, "convert: csv to csv changes delimiter",
              "DataCore.convert(%s,{to:'tsv'}).output" % L("a,b\n1,2"), "a\tb\r\n1\t2\r\n")
        check(page, "convert: csv to csv normalises",
              "DataCore.convert(%s,{to:'csv'}).output.split('\\r\\n')[0]" % L("a;b\n1;2"), "a,b")
        check(page, "convert: from override csv",
              "DataCore.convert(%s,{from:'csv',to:'json'}).meta.from" % L('{"a":1}'), "csv")
        check(page, "convert: too large code",
              "DataCore.convert(new Array(4 * 1024 * 1024 + 4).join('x'),{to:'csv'}).code", "too-large")
        check(page, "convert: bytes is utf8",
              "DataCore.convert(%s,{to:'csv'}).meta.bytes" % L('[{"a":"\uc548"}]'), 8)
        check(page, "convert: input info on csv",
              "DataCore.convert(%s,{to:'json'}).meta.input.rows" % L("a,b\n1,2"), 2)
        check(page, "convert: input info on json",
              "DataCore.convert('[1,2]',{to:'json'}).meta.input.top", "array")
        check(page, "convert: array of values uses the value column",
              "DataCore.convert('[1,2]',{to:'csv'}).output", "value\r\n1\r\n2\r\n")

        # ------------------------------------------------------------ helpers
        check(page, "bytes: ascii", "DataCore.utf8Length('abc')", 3)
        check(page, "bytes: hangul", "DataCore.utf8Length(%s)" % L("\uc548"), 3)
        check(page, "bytes: emoji", "DataCore.utf8Length(String.fromCodePoint(0x1F600))", 4)
        check(page, "format: bytes", "DataCore.formatBytes(512)", "512 B")
        check(page, "format: kb", "DataCore.formatBytes(2048)", "2.0 KB")
        check(page, "format: mb", "DataCore.formatBytes(3 * 1024 * 1024)", "3.0 MB")
        check(page, "delimiter name", "DataCore.delimiterName('\\t')", "tab")

        browser.close()

    print("core: %d passed, %d failed" % (passed, len(failures)))
    for name, expected, got in failures:
        print("  ✗ %s\n      expected %r\n      got      %r" % (name, expected, got))
    if failures:
        sys.exit(1)


if __name__ == "__main__":
    main()
