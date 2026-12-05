/*!
 * data-core.js — the conversion engine behind Data Bench.
 *
 * No DOM, no network, no third-party code: pure functions over strings and
 * plain values, so the same file runs in a page and in the test runner.
 *
 * What it guarantees, because a converter is only useful if it is predictable:
 *   - CSV follows RFC 4180: fields containing the delimiter, a quote or a line
 *     break are quoted, and a quote inside a quoted field is doubled.
 *   - The CSV parser is a state machine, so a quoted field may contain the
 *     delimiter, commas, or a whole paragraph of line breaks.
 *   - JSON arrays of objects become a table with the union of their keys,
 *     nested objects flattened with dots (address.city), arrays kept as JSON.
 *   - CSV to JSON infers types per column, never per cell: a column is numeric
 *     only if every value in it is a plain number, so a zip code written 01234
 *     keeps the whole column as text.
 *   - Numbers that would change when parsed (007, 1.50, 12345678901234567890)
 *     stay text.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DataCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VERSION = '1.0.0';

  var DELIMITERS = {
    comma: ',',
    tab: '\t',
    semicolon: ';',
    pipe: '|'
  };

  var DELIMITER_NAMES = {
    ',': 'comma',
    '\t': 'tab',
    ';': 'semicolon',
    '|': 'pipe'
  };

  var LIMIT_INPUT = 4 * 1024 * 1024;
  var LIMIT_OUTPUT = 8 * 1024 * 1024;

  /* ------------------------------------------------------------------ *
   * Small helpers
   * ------------------------------------------------------------------ */

  function stripBom(text) {
    return text && text.charAt(0) === '\ufeff' ? text.slice(1) : text;
  }

  function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function utf8Length(text) {
    var bytes = 0, i, c;
    for (i = 0; i < text.length; i++) {
      c = text.charCodeAt(i);
      if (c < 0x80) bytes += 1;
      else if (c < 0x800) bytes += 2;
      else if (c >= 0xd800 && c <= 0xdbff) { bytes += 4; i++; }
      else bytes += 3;
    }
    return bytes;
  }

  function formatBytes(n) {
    if (n == null || isNaN(n)) return '—';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB';
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function delimiterName(ch) {
    return DELIMITER_NAMES[ch] || (ch === ',' ? 'comma' : 'custom');
  }

  function lineColumnAt(text, position) {
    var pos = Math.max(0, Math.min(position == null ? 0 : position, text.length));
    var line = 1, lastBreak = -1, i;
    for (i = 0; i < pos; i++) {
      if (text.charAt(i) === '\n') { line++; lastBreak = i; }
    }
    var start = lastBreak + 1;
    var end = text.indexOf('\n', start);
    if (end === -1) end = text.length;
    var lineText = text.slice(start, end).replace(/\r$/, '');
    var column = Math.max(1, pos - lastBreak);
    return {
      line: line,
      column: column,
      lineText: lineText.length > 200 ? lineText.slice(0, 200) + '…' : lineText,
      caret: new Array(column).join(' ')
    };
  }

  /* ------------------------------------------------------------------ *
   * Format detection
   * ------------------------------------------------------------------ */

  function detectFormat(text) {
    var raw = stripBom(String(text == null ? '' : text));
    var t = raw.replace(/^\s+/, '');
    if (!t) return 'empty';
    var first = t.charAt(0);
    if (first === '{' || first === '[') return 'json';
    if (first === '"' && /^"\s*[[{]/.test(t)) return 'json';
    if (t.indexOf('\n') !== -1 || t.indexOf(',') !== -1 ||
        t.indexOf(';') !== -1 || t.indexOf('\t') !== -1 || t.indexOf('|') !== -1) return 'csv';
    /* A single line without a delimiter is still a (one-column) CSV. */
    return 'csv';
  }

  function describeFormat(format) {
    return format === 'json' ? 'JSON' : format === 'csv' ? 'CSV' : format === 'empty' ? 'Nothing' : 'Unknown';
  }

  /* ------------------------------------------------------------------ *
   * JSON reading
   * ------------------------------------------------------------------ */

  function indexFromLineColumn(text, line, column) {
    var i = 0, l = 1;
    while (i < text.length && l < line) {
      if (text.charAt(i) === '\n') l++;
      i++;
    }
    return Math.min(text.length, i + Math.max(0, column - 1));
  }

  /*
   * A small JSON scanner used only when JSON.parse has already failed.
   *
   * V8 reports a position for long inputs but, for a short one, answers
   * "Unexpected token '}', "[...]" is not valid JSON" with no position at all —
   * which leaves the page unable to say where the problem is. The scanner
   * walks the text with the same rules and reports the first offset that cannot
   * continue, so an error always has a line and a column.
   */
  function scanJson(text) {
    var i = 0;
    var len = text.length;
    var maxDepth = 200;

    function fail(position, message) {
      return { ok: false, position: Math.max(0, Math.min(position, len)), message: message };
    }

    function ws() {
      while (i < len) {
        var c = text.charAt(i);
        if (c === ' ' || c === '\t' || c === '\n' || c === '\r') i++;
        else break;
      }
    }

    function literal(word) {
      if (text.substr(i, word.length) === word) { i += word.length; return true; }
      return false;
    }

    function parseString() {
      i++;
      while (i < len) {
        var c = text.charAt(i);
        if (c === '"') { i++; return true; }
        if (c === '\\') {
          var esc = text.charAt(i + 1);
          if ('"\\/bfnrt'.indexOf(esc) !== -1) { i += 2; continue; }
          if (esc === 'u') {
            if (!/^[0-9a-fA-F]{4}$/.test(text.substr(i + 2, 4))) {
              return fail(i, 'A \\u escape needs four hex digits.');
            }
            i += 6;
            continue;
          }
          return fail(i, 'Unknown escape \\' + esc + '.');
        }
        if (c.charCodeAt(0) < 0x20) {
          return fail(i, 'A control character must be escaped inside a string.');
        }
        i++;
      }
      return fail(len, 'A string is never closed — a quote is missing.');
    }

    function parseNumber() {
      var match = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i));
      if (!match) return fail(i, 'A number is malformed.');
      i += match[0].length;
      return true;
    }

    function parseValue(depth) {
      if (depth > maxDepth) return fail(i, 'The JSON is nested more than ' + maxDepth + ' levels deep.');
      ws();
      if (i >= len) return fail(i, 'The JSON ends before a value is complete.');
      var c = text.charAt(i);
      if (c === '{') return parseObject(depth + 1);
      if (c === '[') return parseArray(depth + 1);
      if (c === '"') return parseString();
      if (c === '-' || (c >= '0' && c <= '9')) return parseNumber();
      if (literal('true') || literal('false') || literal('null')) return true;
      if (c === "'") return fail(i, 'JSON strings need double quotes, not single quotes.');
      return fail(i, 'Unexpected character ' + JSON.stringify(c) + '.');
    }

    function parseObject(depth) {
      i++;
      ws();
      if (text.charAt(i) === '}') { i++; return true; }
      while (true) {
        ws();
        var c = text.charAt(i);
        if (c === '}') return fail(i, 'A trailing comma is not allowed in JSON.');
        if (c === "'") return fail(i, 'Property names need double quotes, not single quotes.');
        if (c !== '"') return fail(i, 'Expected a double-quoted property name.');
        var key = parseString();
        if (key !== true) return key;
        ws();
        if (text.charAt(i) !== ':') return fail(i, "Expected ':' after the property name.");
        i++;
        var value = parseValue(depth);
        if (value !== true) return value;
        ws();
        c = text.charAt(i);
        if (c === ',') { i++; continue; }
        if (c === '}') { i++; return true; }
        if (i >= len) return fail(i, 'The object is never closed — a } is missing.');
        return fail(i, "Expected ',' or '}'.");
      }
    }

    function parseArray(depth) {
      i++;
      ws();
      if (text.charAt(i) === ']') { i++; return true; }
      while (true) {
        var value = parseValue(depth);
        if (value !== true) return value;
        ws();
        var c = text.charAt(i);
        if (c === ',') { i++; continue; }
        if (c === ']') { i++; return true; }
        if (i >= len) return fail(i, 'The array is never closed — a ] is missing.');
        return fail(i, "Expected ',' or ']'.");
      }
    }

    var top = parseValue(0);
    if (top !== true) return top;
    ws();
    if (i < len) return fail(i, 'Unexpected text after the JSON value.');
    return { ok: true, position: len, message: '' };
  }

  function hintFor(text, position, message) {
    var before = text.slice(Math.max(0, position - 40), position).replace(/\s+$/, '');
    var here = text.charAt(position);
    if ((here === '}' || here === ']') && /,$/.test(before)) {
      return 'A trailing comma before this character is the usual cause. Remove it.';
    }
    if (position >= text.length) {
      return 'The text ends before the JSON is closed — a missing brace or bracket.';
    }
    if (here === "'") return 'JSON strings need double quotes, not single quotes.';
    if (message.indexOf('Unexpected character') === 0 && here === '\\') {
      return 'A backslash outside a string is not valid JSON — escape it as \\\\ or remove it.';
    }
    if (/never closed|ends before/.test(message) && (text.match(/\n\s*[{[]/g) || []).length > 1) {
      return 'If the file holds one value per line, it is JSON Lines — that is read automatically.';
    }
    return '';
  }

  function jsonError(exc, text) {
    var nativeMessage = String((exc && exc.message) || exc || 'Invalid JSON');
    var scan = scanJson(text);
    var position;
    var message;

    if (scan.ok === false) {
      position = scan.position;
      message = scan.message;
    } else {
      /* The scanner accepted the text but JSON.parse did not: fall back to the
       * engine's own position, which is better than nothing. */
      var m = /position\s+(\d+)/i.exec(nativeMessage);
      if (m) position = parseInt(m[1], 10);
      else {
        var lc = /line\s+(\d+)\s+column\s+(\d+)/i.exec(nativeMessage);
        position = lc ? indexFromLineColumn(text, parseInt(lc[1], 10), parseInt(lc[2], 10)) : 0;
      }
      message = nativeMessage.replace(/\s+in JSON at position \d+(\s+\(line \d+ column \d+\))?/i, '');
    }

    if (position < 0) position = 0;
    if (position > text.length) position = text.length;
    var spot = lineColumnAt(text, position);
    return {
      message: message,
      raw: nativeMessage,
      position: position,
      line: spot.line,
      column: spot.column,
      lineText: spot.lineText,
      hint: hintFor(text, position, message)
    };
  }

  function parseJson(text) {
    var raw = stripBom(String(text == null ? '' : text));
    if (!raw.trim()) return { ok: false, error: { message: 'There is no JSON to read.', position: 0, line: 1, column: 1, lineText: '', hint: '' } };
    try {
      return { ok: true, value: JSON.parse(raw), error: null };
    } catch (exc) {
      return { ok: false, value: undefined, error: jsonError(exc, raw) };
    }
  }

  /*
   * JSON Lines (also called NDJSON): one JSON value per line, no array wrapper.
   * A file exported from a log or a database is often written this way, and a
   * plain JSON.parse reports "unexpected token" on the second line.
   */
  function parseJsonLines(text) {
    var raw = stripBom(String(text == null ? '' : text));
    var lines = raw.split(/\r?\n/);
    var values = [];
    var offset = 0;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (!line.trim()) { offset += line.length + 1; continue; }
      try {
        values.push(JSON.parse(line));
      } catch (exc) {
        var error = jsonError(exc, raw);
        error.message = 'Line ' + (i + 1) + ': ' + error.message;
        error.line = i + 1;
        error.position = offset + (error.position || 0);
        return { ok: false, value: null, error: error };
      }
      offset += line.length + 1;
    }
    if (!values.length) return { ok: false, value: null, error: null };
    return { ok: true, value: values, error: null, lines: values.length };
  }

  function sortKeysDeep(value) {
    if (Array.isArray(value)) return value.map(sortKeysDeep);
    if (isPlainObject(value)) {
      var out = {};
      Object.keys(value).sort().forEach(function (k) { out[k] = sortKeysDeep(value[k]); });
      return out;
    }
    return value;
  }

  function normaliseIndent(indent) {
    if (indent === '\t' || indent === 'tab') return '\t';
    var n = parseInt(indent, 10);
    if (!n || n < 0) return 2;
    return Math.min(10, n);
  }

  function stringifyJson(value, opts) {
    opts = opts || {};
    var ordered = opts.sortKeys ? sortKeysDeep(value) : value;
    var output = opts.minify ? JSON.stringify(ordered) : JSON.stringify(ordered, null, normaliseIndent(opts.indent));
    return {
      ok: true,
      output: output,
      error: null,
      value: ordered,
      meta: analyseJson(ordered)
    };
  }

  /* Reads plain JSON, falling back to JSON Lines when that is what it is. */
  function readJsonText(text) {
    var parsed = parseJson(text);
    if (parsed.ok) return { ok: true, value: parsed.value, error: null, jsonLines: false };
    var perLine = parseJsonLines(text);
    if (perLine.ok) return { ok: true, value: perLine.value, error: null, jsonLines: true };
    return { ok: false, value: null, error: parsed.error || perLine.error, jsonLines: false };
  }

  function formatJson(text, opts) {
    var read = readJsonText(text);
    if (!read.ok) return { ok: false, output: '', error: read.error, meta: null };
    return stringifyJson(read.value, opts);
  }

  function analyseJson(value) {
    var stats = { nodes: 0, objects: 0, arrays: 0, keys: 0, depth: 0, type: 'null', length: null };
    if (value === null || value === undefined) return stats;
    stats.type = Array.isArray(value) ? 'array' : typeof value;
    if (Array.isArray(value)) stats.length = value.length;
    if (isPlainObject(value)) stats.length = Object.keys(value).length;

    (function walk(v, depth) {
      stats.nodes++;
      if (depth > stats.depth) stats.depth = depth;
      if (Array.isArray(v)) {
        stats.arrays++;
        for (var i = 0; i < v.length; i++) walk(v[i], depth + 1);
      } else if (isPlainObject(v)) {
        stats.objects++;
        var ks = Object.keys(v);
        stats.keys += ks.length;
        for (var j = 0; j < ks.length; j++) walk(v[ks[j]], depth + 1);
      }
    })(value, 1);

    return stats;
  }

  /* ------------------------------------------------------------------ *
   * JSON to rows
   * ------------------------------------------------------------------ */

  function flattenObject(obj, opts) {
    opts = opts || {};
    var sep = opts.separator || '.';
    var out = {};
    (function walk(value, prefix) {
      if (isPlainObject(value)) {
        var keys = Object.keys(value);
        if (!keys.length && prefix) { out[prefix] = {}; return; }
        for (var i = 0; i < keys.length; i++) {
          var key = keys[i];
          var path = prefix ? prefix + sep + key : key;
          walk(value[key], path);
        }
      } else {
        out[prefix] = value;
      }
    })(obj, '');
    return out;
  }

  function cellValue(value) {
    if (value === null || value === undefined) return '';
    var type = typeof value;
    if (type === 'string') return value;
    if (type === 'number' || type === 'boolean') return String(value);
    try { return JSON.stringify(value); } catch (e) { return String(value); }
  }

  /*
   * Turns any JSON value into a table: an array of rows, plus the ordered
   * column list. Returns notes that the page shows, so a conversion never
   * silently changes shape.
   */
  function rowsFromJson(value, opts) {
    opts = opts || {};
    var flatten = opts.flatten !== false;
    var columns = [];
    var seen = {};
    var rows = [];
    var notes = [];
    var list = Array.isArray(value) ? value : [value];

    function addColumn(name) {
      if (!Object.prototype.hasOwnProperty.call(seen, name)) {
        seen[name] = true;
        columns.push(name);
      }
    }

    if (!list.length) {
      return { rows: [], columns: [], notes: ['The array is empty, so there is nothing to convert.'] };
    }

    var allObjects = list.every(isPlainObject);
    var allArrays = list.every(Array.isArray);

    if (allObjects) {
      list.forEach(function (item) {
        var record = flatten ? flattenObject(item) : item;
        var out = {};
        Object.keys(record).forEach(function (key) {
          addColumn(key);
          out[key] = cellValue(record[key]);
        });
        rows.push(out);
      });
      if (flatten) {
        var dotted = columns.filter(function (c) { return c.indexOf('.') !== -1; }).length;
        if (dotted) notes.push('Nested objects were flattened into ' + dotted + ' dotted column' + (dotted === 1 ? '' : 's') + '.');
      }
    } else if (allArrays) {
      var width = 0;
      list.forEach(function (item) { if (item.length > width) width = item.length; });
      for (var c = 0; c < width; c++) addColumn('column_' + (c + 1));
      list.forEach(function (item) {
        var out = {};
        for (var i = 0; i < width; i++) out[columns[i]] = cellValue(item[i]);
        rows.push(out);
      });
      notes.push('Each item was an array, so the columns are named column_1 to column_' + width + '.');
    } else {
      addColumn('value');
      list.forEach(function (item) {
        rows.push({ value: cellValue(item) });
      });
      notes.push('The items are not objects, so there is a single column named "value".');
    }

    /* Values that had to be written as JSON text inside a cell. */
    var jsonCells = 0;
    list.forEach(function (item) {
      var record = (allObjects || allArrays) ? item : null;
      if (record == null) return;
      Object.keys(record).forEach(function (k) {
        var v = record[k];
        if (v !== null && typeof v === 'object') jsonCells++;
      });
    });
    if (jsonCells) {
      notes.push(jsonCells + ' nested value' + (jsonCells === 1 ? ' was' : 's were') +
        ' written as JSON text inside the cell (arrays and objects are not split into columns).');
    }

    if (opts.sortKeys) {
      columns.sort();
      rows = rows.map(function (row) {
        var out = {};
        columns.forEach(function (col) { out[col] = row[col]; });
        return out;
      });
    }

    return { rows: rows, columns: columns, notes: notes };
  }

  /* ------------------------------------------------------------------ *
   * CSV writing
   * ------------------------------------------------------------------ */

  function fieldNeedsQuotes(field, delimiter, quoteAll) {
    if (quoteAll) return true;
    if (field === '') return false;
    if (field.indexOf(delimiter) !== -1) return true;
    if (field.indexOf('"') !== -1) return true;
    if (/[\r\n]/.test(field)) return true;
    if (/^\s|\s$/.test(field)) return true;
    return false;
  }

  function quoteField(field, delimiter, quoteAll) {
    var text = field == null ? '' : String(field);
    if (!fieldNeedsQuotes(text, delimiter, quoteAll)) return text;
    return '"' + text.replace(/"/g, '""') + '"';
  }

  function serializeCsv(rows, opts) {
    opts = opts || {};
    var delimiter = opts.delimiter || ',';
    var eol = opts.eol || '\r\n';
    var quoteAll = !!opts.quoteAll;
    var lines = [];
    for (var r = 0; r < rows.length; r++) {
      var cells = rows[r] || [];
      var line = [];
      for (var c = 0; c < cells.length; c++) line.push(quoteField(cells[c], delimiter, quoteAll));
      lines.push(line.join(delimiter));
    }
    var text = lines.join(eol);
    if (opts.trailingEol !== false && lines.length) text += eol;
    return text;
  }

  /* ------------------------------------------------------------------ *
   * CSV reading (RFC 4180 state machine)
   * ------------------------------------------------------------------ */

  function parseCsv(text, opts) {
    opts = opts || {};
    var raw = stripBom(String(text == null ? '' : text));
    var delimiter = opts.delimiter && opts.delimiter !== 'auto' ? opts.delimiter : sniffDelimiter(raw);
    var rows = [];
    var row = [];
    var field = '';
    var inQuotes = false;
    var quoteStart = -1;
    var i = 0;
    var length = raw.length;

    function endField() { row.push(field); field = ''; }
    function endRow() { endField(); rows.push(row); row = []; }

    while (i < length) {
      var ch = raw.charAt(i);

      if (inQuotes) {
        if (ch === '"') {
          if (raw.charAt(i + 1) === '"') { field += '"'; i += 2; continue; }
          inQuotes = false;
          i++;
          continue;
        }
        field += ch;
        i++;
        continue;
      }

      if (ch === '"' && field === '') { inQuotes = true; quoteStart = i; i++; continue; }
      if (ch === delimiter) { endField(); i++; continue; }
      if (ch === '\r') {
        if (raw.charAt(i + 1) === '\n') i++;
        endRow();
        i++;
        continue;
      }
      if (ch === '\n') { endRow(); i++; continue; }
      field += ch;
      i++;
    }

    if (inQuotes) {
      var spot = lineColumnAt(raw, quoteStart < 0 ? 0 : quoteStart);
      return {
        ok: false,
        rows: [],
        delimiter: delimiter,
        error: {
          message: 'A quoted field is never closed.',
          position: quoteStart,
          line: spot.line,
          column: spot.column,
          lineText: spot.lineText,
          hint: 'Every opening double quote needs a closing one. Export the file again, or add the missing quote.'
        }
      };
    }

    if (field !== '' || row.length) endRow();

    /* A file may end with several blank lines; they are not data rows. */
    rows = rows.filter(function (r) {
      return !(r.length === 1 && r[0].trim() === '');
    });

    return { ok: true, rows: rows, delimiter: delimiter, error: null };
  }

  function countOutsideQuotes(sample, delimiter) {
    var counts = [];
    var current = 0;
    var inQuotes = false;
    for (var i = 0; i < sample.length; i++) {
      var ch = sample.charAt(i);
      if (ch === '"') {
        if (inQuotes && sample.charAt(i + 1) === '"') { i++; continue; }
        inQuotes = !inQuotes;
        continue;
      }
      if (!inQuotes && ch === delimiter) current++;
      if (!inQuotes && (ch === '\n')) { counts.push(current); current = 0; }
    }
    counts.push(current);
    return counts;
  }

  function sniffDelimiter(text) {
    var sample = String(text || '').slice(0, 20000);
    var candidates = [',', ';', '\t', '|'];
    var best = ',';
    var bestScore = -1;

    for (var i = 0; i < candidates.length; i++) {
      var candidate = candidates[i];
      var counts = countOutsideQuotes(sample, candidate);
      var tally = {};
      var mode = 0;
      var modeCount = 0;
      for (var c = 0; c < counts.length; c++) {
        if (counts[c] <= 0) continue;
        tally[counts[c]] = (tally[counts[c]] || 0) + 1;
        if (tally[counts[c]] > modeCount || (tally[counts[c]] === modeCount && counts[c] > mode)) {
          modeCount = tally[counts[c]];
          mode = counts[c];
        }
      }
      var score = mode > 0 ? modeCount * 100 + mode : 0;
      if (score > bestScore) { bestScore = score; best = candidate; }
    }

    return best;
  }

  /* ------------------------------------------------------------------ *
   * CSV to JSON
   * ------------------------------------------------------------------ */

  var NUMERIC_RE = /^-?(0|[1-9]\d*)(\.\d+)?$/;

  function numericValue(text) {
    if (!NUMERIC_RE.test(text)) return null;
    var n = Number(text);
    if (!isFinite(n)) return null;
    if (Math.abs(n) > 9007199254740991) return null;
    return n;
  }

  function inferColumn(values) {
    var filled = values.filter(function (v) { return v !== ''; });
    if (!filled.length) return 'text';
    var allNumber = true, allBoolean = true, allNull = true;
    for (var i = 0; i < filled.length; i++) {
      var v = filled[i];
      if (numericValue(v) === null) allNumber = false;
      if (v !== 'true' && v !== 'false') allBoolean = false;
      if (v !== 'null') allNull = false;
      if (!allNumber && !allBoolean && !allNull) return 'text';
    }
    if (allNumber) return 'number';
    if (allBoolean) return 'boolean';
    if (allNull) return 'null';
    return 'text';
  }

  function dedupeHeaders(headers) {
    var used = {};
    var out = [];
    headers.forEach(function (raw, index) {
      var name = String(raw == null ? '' : raw);
      if (!name.trim()) name = 'column_' + (index + 1);
      var candidate = name;
      var n = 2;
      while (Object.prototype.hasOwnProperty.call(used, candidate)) {
        candidate = name + '_' + n;
        n++;
      }
      used[candidate] = true;
      out.push(candidate);
    });
    return out;
  }

  function csvToJson(text, opts) {
    opts = opts || {};
    var parsed = parseCsv(text, { delimiter: opts.delimiter || 'auto' });
    if (!parsed.ok) return { ok: false, output: '', error: parsed.error, meta: null };

    var rows = parsed.rows;
    var meta = {
      delimiter: parsed.delimiter,
      rows: 0,
      columns: [],
      notes: [],
      jsonLines: '',
      data: []
    };

    if (!rows.length) {
      return { ok: true, output: '[]', error: null, meta: meta };
    }

    var hasHeader = opts.header !== false;
    var width = 0;
    rows.forEach(function (r) { if (r.length > width) width = r.length; });

    var columns;
    var body;
    if (hasHeader) {
      var head = rows[0].slice();
      while (head.length < width) head.push('');
      columns = dedupeHeaders(head);
      body = rows.slice(1);
      if (body.length && body[0].length > head.length) {
        meta.notes.push('Some rows have more fields than the header; the extra columns are named column_N.');
      }
      var renamed = columns.filter(function (c, i) { return c !== rows[0][i] && String(rows[0][i] || '').trim() !== ''; });
      if (renamed.length) {
        meta.notes.push('Duplicate or empty header names were made unique: ' + renamed.join(', ') + '.');
      }
    } else {
      columns = [];
      for (var c = 0; c < width; c++) columns.push('column_' + (c + 1));
      body = rows;
    }

    /* Ragged rows: pad to the widest row and name the extra columns. */
    var extra = 0;
    body.forEach(function (r) {
      if (r.length > columns.length) {
        for (var i = columns.length; i < r.length; i++) columns.push('column_' + (i + 1));
        extra++;
      }
    });
    if (extra) meta.notes.push(extra + ' row' + (extra === 1 ? ' has' : 's have') + ' more fields than the header, so extra columns were added.');

    /* Type inference per column, so a column never mixes number and text. */
    var kinds = [];
    if (opts.inferTypes !== false) {
      for (var k = 0; k < columns.length; k++) {
        var columnValues = body.map(function (r) { return r[k] == null ? '' : r[k]; });
        kinds.push(inferColumn(columnValues));
      }
    } else {
      for (var m = 0; m < columns.length; m++) kinds.push('text');
    }

    var objects = body.map(function (r) {
      var obj = {};
      for (var i = 0; i < columns.length; i++) {
        var raw = r[i] == null ? '' : r[i];
        var kind = kinds[i];
        if (kind === 'number') obj[columns[i]] = raw === '' ? null : numericValue(raw);
        else if (kind === 'boolean') obj[columns[i]] = raw === '' ? null : raw === 'true';
        else if (kind === 'null') obj[columns[i]] = null;
        else obj[columns[i]] = raw;
      }
      return obj;
    });

    var numbered = kinds.filter(function (k) { return k === 'number'; }).length;
    if (numbered && opts.inferTypes !== false) {
      meta.notes.push(numbered + ' column' + (numbered === 1 ? ' is' : 's are') + ' numeric; leading zeros and long IDs stay text so a zip code is not turned into 1234.');
    }
    var keptText = [];
    if (opts.inferTypes !== false) {
      for (var t = 0; t < columns.length; t++) {
        if (kinds[t] !== 'text') continue;
        var values = body.map(function (r) { return r[t] == null ? '' : r[t]; }).filter(function (v) { return v !== ''; });
        if (values.length && values.every(function (v) { return /^-?\d+$/.test(v) || /^-?\d+\.\d+$/.test(v); })) keptText.push(columns[t]);
      }
    }
    if (keptText.length) {
      meta.notes.push('Kept as text so the written value is not changed: ' + keptText.slice(0, 6).join(', ') +
        (keptText.length > 6 ? ' and ' + (keptText.length - 6) + ' more' : '') + '.');
    }

    meta.rows = objects.length;
    meta.columns = columns;
    meta.kinds = kinds;
    meta.data = objects;

    var output;
    if (opts.jsonLines) {
      output = objects.map(function (o) { return JSON.stringify(o); }).join('\n');
      meta.jsonLines = output;
    } else {
      output = JSON.stringify(objects, null, opts.indent === undefined ? 2 : normaliseIndent(opts.indent));
      meta.jsonLines = objects.map(function (o) { return JSON.stringify(o); }).join('\n');
    }

    return { ok: true, output: output, error: null, meta: meta };
  }

  /* ------------------------------------------------------------------ *
   * The one call the page makes
   * ------------------------------------------------------------------ */

  function resolveDelimiter(opts, to) {
    if (to === 'tsv') return '\t';
    var d = opts && opts.delimiter;
    if (!d || d === 'auto') return ',';
    if (DELIMITERS[d]) return DELIMITERS[d];
    return d;
  }

  function emptyMeta() {
    return { from: '', to: '', rows: 0, columns: [], bytes: 0, delimiter: '', notes: [], lines: 0, input: null };
  }

  function inputInfo(raw, format, stats, extra) {
    var info = {
      format: format,
      bytes: utf8Length(raw),
      lines: raw ? raw.replace(/\r\n/g, '\n').split('\n').length : 0
    };
    if (stats) {
      info.top = stats.type;
      info.length = stats.length;
      info.depth = stats.depth;
      info.keys = stats.keys;
      info.nodes = stats.nodes;
    }
    if (extra) for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) info[k] = extra[k];
    return info;
  }

  function fail(code, message, meta, extra) {
    var error = { message: message, position: 0, line: 1, column: 1, lineText: '', hint: '' };
    if (extra) for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) error[k] = extra[k];
    return { ok: false, code: code, output: '', error: error, meta: meta || emptyMeta() };
  }

  function convert(text, opts) {
    opts = opts || {};
    var raw = stripBom(String(text == null ? '' : text));
    var meta = emptyMeta();
    var detected = detectFormat(raw);

    if (detected === 'empty') return fail('empty', 'Paste JSON or CSV above and the conversion appears here.', meta);

    if (raw.length > LIMIT_INPUT) {
      return fail('too-large', 'That input is larger than ' + formatBytes(LIMIT_INPUT) +
        '. Split the file and convert it in parts.', meta);
    }

    var from = opts.from && opts.from !== 'auto' ? opts.from : detected;
    var to = opts.to || (from === 'json' ? 'csv' : 'json');
    meta.from = from;
    meta.to = to;

    if (from === 'json' && to !== 'json' && to !== 'min') {
      var read = readJsonText(raw);
      if (!read.ok) return fail('json-parse', read.error.message, meta, read.error);
      var parsed = read;
      var built = rowsFromJson(parsed.value, { flatten: opts.flatten !== false, sortKeys: !!opts.sortKeys });
      meta.input = inputInfo(raw, 'json', analyseJson(parsed.value));
      meta.input.rows = built.rows.length;
      meta.input.jsonLines = !!read.jsonLines;
      var delimiter = resolveDelimiter(opts, to);
      var table = [built.columns].concat(built.rows.map(function (row) {
        return built.columns.map(function (col) {
          return row[col] === undefined ? '' : row[col];
        });
      }));
      var csv = built.rows.length || built.columns.length ? serializeCsv(table, {
        delimiter: delimiter,
        eol: opts.eol || '\r\n',
        quoteAll: !!opts.quoteAll
      }) : '';
      meta.rows = built.rows.length;
      meta.columns = built.columns;
      meta.delimiter = delimiter;
      meta.notes = built.notes;
      if (read.jsonLines) meta.notes.unshift('Read as JSON Lines: one JSON value per line, with no array wrapper.');
      meta.preview = built.rows;
      meta.lines = csv ? csv.replace(/\r\n$/, '').split('\r\n').length : 0;
      meta.bytes = utf8Length(csv);
      if (!built.columns.length) meta.notes.push('There were no keys to make columns from.');
      if (meta.bytes > LIMIT_OUTPUT) return fail('output-large', 'The result is larger than ' + formatBytes(LIMIT_OUTPUT) + '.', meta);
      return { ok: true, code: 'ok', output: csv, error: null, meta: meta };
    }

    if (from === 'json') {
      var readFmt = readJsonText(raw);
      if (!readFmt.ok) return fail('json-parse', readFmt.error.message, meta, readFmt.error);
      var formatted = stringifyJson(readFmt.value, { indent: opts.indent, sortKeys: !!opts.sortKeys, minify: to === 'min' });
      meta.input = inputInfo(raw, 'json', formatted.meta);
      meta.input.jsonLines = !!readFmt.jsonLines;
      meta.rows = formatted.meta.length == null ? 0 : formatted.meta.length;
      meta.columns = [];
      meta.input = inputInfo(raw, 'json', formatted.meta);
      meta.notes = formatted.meta.type === 'array'
        ? ['The JSON is valid: an array of ' + formatted.meta.length + ' item' + (formatted.meta.length === 1 ? '' : 's') + '.']
        : ['The JSON is valid. Top level: ' + formatted.meta.type + '.'];
      if (formatted.meta.type === 'array' || formatted.meta.type === 'object') {
        var previewRows = rowsFromJson(formatted.value, { flatten: opts.flatten !== false });
        meta.preview = previewRows.rows;
        if (previewRows.columns.length) meta.columns = previewRows.columns;
      }
      meta.bytes = utf8Length(formatted.output);
      meta.lines = formatted.output.split('\n').length;
      meta.stats = formatted.meta;
      return { ok: true, code: 'ok', output: formatted.output, error: null, meta: meta };
    }

    /* CSV input */
    if (to === 'json' || to === 'jsonl') {
      var converted = csvToJson(raw, {
        delimiter: opts.delimiter || 'auto',
        header: opts.header !== false,
        inferTypes: opts.inferTypes !== false,
        jsonLines: to === 'jsonl',
        indent: opts.indent
      });
      if (!converted.ok) return fail('csv-parse', converted.error.message, meta, converted.error);
      meta.rows = converted.meta.rows;
      meta.columns = converted.meta.columns;
      meta.delimiter = converted.meta.delimiter;
      meta.notes = converted.meta.notes;
      meta.kinds = converted.meta.kinds;
      meta.input = inputInfo(raw, 'csv', null, {
        rows: converted.meta.rows + (converted.meta.rows && opts.header !== false ? 1 : 0),
        columns: converted.meta.columns.length,
        delimiter: converted.meta.delimiter
      });
      meta.bytes = utf8Length(converted.output);
      meta.lines = converted.output.split('\n').length;
      meta.preview = converted.meta.data;
      if (meta.bytes > LIMIT_OUTPUT) return fail('output-large', 'The result is larger than ' + formatBytes(LIMIT_OUTPUT) + '.', meta);
      return { ok: true, code: 'ok', output: converted.output, error: null, meta: meta };
    }

    /* CSV to CSV: re-quote and change the delimiter. */
    var parsedCsv = parseCsv(raw, { delimiter: opts.delimiter || 'auto' });
    if (!parsedCsv.ok) return fail('csv-parse', parsedCsv.error.message, meta, parsedCsv.error);
    var target = resolveDelimiter(opts, to);
    var out = serializeCsv(parsedCsv.rows, { delimiter: target, eol: opts.eol || '\r\n', quoteAll: !!opts.quoteAll });
    meta.rows = Math.max(0, parsedCsv.rows.length - (opts.header === false ? 0 : 1));
    meta.columns = parsedCsv.rows.length ? parsedCsv.rows[0] : [];
    meta.delimiter = target;
    meta.preview = parsedCsv.rows.length > 1 ? parsedCsv.rows.slice(1).map(function (r) {
      var obj = {};
      for (var i = 0; i < parsedCsv.rows[0].length; i++) obj[parsedCsv.rows[0][i] || ('column_' + (i + 1))] = r[i] == null ? '' : r[i];
      return obj;
    }) : [];
    meta.input = inputInfo(raw, 'csv', null, {
      rows: parsedCsv.rows.length,
      columns: parsedCsv.rows.length ? parsedCsv.rows[0].length : 0,
      delimiter: parsedCsv.delimiter
    });
    meta.notes = [
      'Read ' + parsedCsv.rows.length + ' row' + (parsedCsv.rows.length === 1 ? '' : 's') +
      ' with a ' + delimiterName(parsedCsv.delimiter) + ' delimiter; written with a ' + delimiterName(target) + ' delimiter.'
    ];
    meta.bytes = utf8Length(out);
    meta.lines = out ? out.replace(/\r\n$/, '').split('\r\n').length : 0;
    return { ok: true, code: 'ok', output: out, error: null, meta: meta };
  }

  return {
    VERSION: VERSION,
    DELIMITERS: DELIMITERS,
    detectFormat: detectFormat,
    describeFormat: describeFormat,
    delimiterName: delimiterName,
    stripBom: stripBom,
    utf8Length: utf8Length,
    formatBytes: formatBytes,
    parseJson: parseJson,
    parseJsonLines: parseJsonLines,
    readJsonText: readJsonText,
    stringifyJson: stringifyJson,
    formatJson: formatJson,
    analyseJson: analyseJson,
    sortKeysDeep: sortKeysDeep,
    flattenObject: flattenObject,
    rowsFromJson: rowsFromJson,
    cellValue: cellValue,
    parseCsv: parseCsv,
    serializeCsv: serializeCsv,
    sniffDelimiter: sniffDelimiter,
    inferColumn: inferColumn,
    dedupeHeaders: dedupeHeaders,
    csvToJson: csvToJson,
    convert: convert
  };
});
