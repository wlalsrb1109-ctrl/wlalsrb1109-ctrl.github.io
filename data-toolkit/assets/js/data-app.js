/*!
 * data-app.js — wires the editor to data-core.js and paints the result.
 * Every value that comes from the visitor is written with textContent.
 */
(function () {
  'use strict';

  var Core = window.DataCore;
  var $ = function (id) { return document.getElementById(id); };
  if (!Core) return;

  var STORE_KEY = 'databench.input.v1';
  var MAX_PREVIEW_ROWS = 100;
  var MAX_PREVIEW_COLS = 24;
  var nf = new Intl.NumberFormat('en-US');

  var state = {
    from: 'auto',
    toTouched: false,
    view: 'text',
    baseName: 'data',
    last: null,
    lastDetected: '',
    fileName: ''
  };

  var timer = null;

  var SAMPLE_JSON = [
    {
      order_id: 'A-1042',
      customer: { name: 'Mira Chen', country: 'SG' },
      items: [{ sku: 'NB-14', qty: 2, price: 1290 }, { sku: 'DK-07', qty: 1, price: 89.9 }],
      total: 2669.9,
      paid: true,
      shipped: null,
      note: 'Leave with the concierge, "Unit 12B"'
    },
    {
      order_id: 'A-1043',
      customer: { name: 'Tomas Novak', country: 'CZ' },
      items: [{ sku: 'CH-02', qty: 4, price: 45 }],
      total: 180,
      paid: true,
      shipped: '2026-12-04',
      note: 'Gift wrap'
    },
    {
      order_id: 'A-1044',
      customer: { name: 'Ada Obi', country: 'NG' },
      items: [],
      total: 0,
      paid: false,
      shipped: null,
      note: ''
    }
  ];

  var SAMPLE_CSV = [
    'order_id,customer,city,zip,total,paid,note',
    'A-1042,"Chen, Mira",Singapore,018956,2580.00,true,"Deliver after 6pm"',
    'A-1043,Tomas Novak,Prague,11000,180.00,true,"Two lines:',
    'ring the bell twice"',
    'A-1044,Ada Obi,Lagos,101233,0,false,'
  ].join('\n');

  /* ------------------------------------------------------------------ *
   * Small helpers
   * ------------------------------------------------------------------ */

  function toast(message) {
    if (window.WEBTOOL && window.WEBTOOL.toast) window.WEBTOOL.toast(message);
  }

  function setText(node, value) {
    if (node) node.textContent = value == null ? '' : String(value);
  }

  function clear(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function show(node, visible) {
    if (!node) return;
    if (visible) node.removeAttribute('hidden');
    else node.setAttribute('hidden', '');
  }

  function extensionFor(format) {
    if (format === 'csv') return '.csv';
    if (format === 'tsv') return '.tsv';
    if (format === 'jsonl') return '.jsonl';
    return '.json';
  }

  /* ------------------------------------------------------------------ *
   * Reading the form
   * ------------------------------------------------------------------ */

  function collectOptions() {
    var indent = $('indentSelect').value;
    return {
      from: state.from,
      to: $('toSelect').value,
      delimiter: $('delimiterSelect').value,
      indent: indent === 'tab' ? '\t' : parseInt(indent, 10),
      flatten: $('flattenChk').checked,
      sortKeys: $('sortKeysChk').checked,
      inferTypes: $('inferChk').checked,
      header: $('headerChk').checked,
      quoteAll: $('quoteAllChk').checked
    };
  }

  function updateControls(detected) {
    var isJson = detected === 'json';
    var isCsv = detected === 'csv';

    /* When the kind of input changes (a JSON file replaced by a CSV one), the
       direction follows it; a choice made within the same kind is kept. */
    if (state.lastDetected !== detected) {
      state.toTouched = false;
      state.lastDetected = detected;
    }

    if (!state.toTouched) {
      var want = isJson ? 'csv' : 'json';
      if ($('toSelect').value !== want) $('toSelect').value = want;
    }

    var to = $('toSelect').value;
    var csvOut = to === 'csv' || to === 'tsv';

    show($('delimiterField'), csvOut || isCsv);
    show($('indentField'), !csvOut);
    show($('flattenField'), isJson && csvOut);
    show($('headerField'), isCsv);
    show($('inferField'), isCsv && !csvOut);
    show($('quoteAllField'), csvOut);
    show($('sortKeysField'), true);
  }

  function describeTop(input) {
    if (!input) return '';
    if (input.top === 'array') return 'array' + (input.length != null ? ' of ' + nf.format(input.length) : '');
    if (input.top === 'object') return 'object';
    if (input.top) return input.top;
    return '';
  }

  /* ------------------------------------------------------------------ *
   * Painting
   * ------------------------------------------------------------------ */

  function paint(result, text, detected) {
    state.last = result;
    var meta = result.meta || {};
    var isJson = detected === 'json';
    var isCsv = detected === 'csv';
    setText($('fromName'), isJson ? 'JSON' : isCsv ? 'CSV' : '—');
    setText($('fromKind'), isJson
      ? (meta.input && meta.input.top ? describeTop(meta.input) : 'detected')
      : isCsv ? 'CSV detected' : 'waiting for input');
    document.body.setAttribute('data-direction', isJson ? 'json-csv' : isCsv ? 'csv-json' : 'none');

    paintKpis(result);
    paintReadTable(result, text, detected);
    paintNotes(result);
    paintOutput(result);
    paintIoMeta(result);

    var status = detected === 'empty' ? 'Empty' : 'Ready';
    setText($('sourceStatus'), detected === 'empty'
      ? 'Empty'
      : (detected === 'json' ? 'JSON' : 'CSV') + ' · ' + Core.formatBytes(Core.utf8Length(text)) + ' · ' + status);
    void meta;
  }

  function paintKpis(result) {
    var meta = result.meta || {};
    if (!result.ok && result.code === 'empty') {
      ['kpiRows', 'kpiColumns', 'kpiBytes', 'kpiLines'].forEach(function (id) { setText($(id), '—'); });
      setText($('kpiRowsSub'), 'nothing yet');
      setText($('kpiColumnsSub'), 'nothing yet');
      setText($('kpiBytesSub'), 'nothing yet');
      setText($('kpiLinesSub'), 'nothing yet');
      return;
    }
    setText($('kpiRows'), result.ok ? nf.format(meta.rows || 0) : '—');
    setText($('kpiRowsSub'), result.ok
      ? (meta.rows ? 'data rows, header excluded' : 'no data rows')
      : 'not converted');
    setText($('kpiColumns'), result.ok ? nf.format((meta.columns || []).length) : '—');
    setText($('kpiColumnsSub'), result.ok
      ? (meta.columns && meta.columns.length ? 'columns or keys' : 'not tabular')
      : 'not converted');
    setText($('kpiBytes'), result.ok ? Core.formatBytes(meta.bytes) : '—');
    setText($('kpiBytesSub'), result.ok ? 'UTF-8 output' : 'not converted');
    setText($('kpiLines'), result.ok ? nf.format(meta.lines || 0) : '—');
    setText($('kpiLinesSub'), result.ok ? 'lines in the result' : 'not converted');
  }

  function paintIoMeta(result) {
    var meta = result.meta || {};
    if (!result.ok && result.code === 'empty') {
      setText($('ioMeta'), 'Paste JSON or CSV above — the result appears as you type.');
      return;
    }
    if (!result.ok) {
      setText($('ioMeta'), 'The input could not be read. See the error below the toolbar.');
      return;
    }
    var from = meta.from === 'json' ? 'JSON' : 'CSV';
    var pieces = [];
    if (meta.from === 'json' && meta.to !== 'json' && meta.to !== 'min') {
      pieces.push('array of ' + nf.format(meta.rows) + ' → ' + nf.format(meta.rows) + ' rows × ' + meta.columns.length + ' columns');
      pieces.push(Core.delimiterName(meta.delimiter) + '-separated');
    } else if (meta.from === 'json') {
      pieces.push(meta.to === 'min' ? 'valid JSON, minified' : 'valid JSON, ' + (meta.lines || 1) + ' lines');
      if (meta.stats) pieces.push(meta.stats.type + (meta.stats.length != null ? ' of ' + nf.format(meta.stats.length) : ''));
    } else if (meta.to === 'json' || meta.to === 'jsonl') {
      pieces.push(nf.format(meta.rows) + ' rows × ' + (meta.columns || []).length + ' columns');
      pieces.push(meta.to === 'jsonl' ? 'JSON Lines' : 'JSON array');
      if (meta.delimiter) pieces.push(Core.delimiterName(meta.delimiter) + ' delimiter read');
    } else {
      pieces.push(nf.format(meta.rows) + ' data rows');
      pieces.push('written with a ' + Core.delimiterName(meta.delimiter) + ' delimiter');
    }
    setText($('ioMeta'), from + ' in · ' + pieces.join(' · '));
  }

  function paintReadTable(result, text, detected) {
    var body = $('readTableBody');
    clear(body);
    var meta = result.meta || {};
    var input = meta.input || {};
    var rows = [];

    if (detected === 'empty') {
      rows.push(['Input', 'Nothing yet']);
      rows.push(['Accepted', 'JSON, or CSV with a header row']);
      rows.push(['Limit', Core.formatBytes(4 * 1024 * 1024)]);
    } else {
      rows.push(['Detected', detected === 'json' ? 'JSON' : 'CSV']);
      rows.push(['Input size', Core.formatBytes(Core.utf8Length(text)) + ' · ' + nf.format(text.replace(/\r\n/g, '\n').split('\n').length) + ' lines']);
      if (detected === 'json') {
        if (input.top) rows.push(['Top level', describeTop(input)]);
        if (input.depth != null) rows.push(['Nesting depth', input.depth + (input.depth === 1 ? ' level' : ' levels')]);
        if (input.keys != null) rows.push(['Keys in total', nf.format(input.keys)]);
        if (input.nodes != null) rows.push(['Values walked', nf.format(input.nodes)]);
      } else {
        if (input.delimiter) rows.push(['Delimiter', Core.delimiterName(input.delimiter) + ' (' + (input.delimiter === '\t' ? '\\t' : input.delimiter) + ')']);
        if (input.rows != null) rows.push(['Rows read', nf.format(input.rows)]);
        if (input.columns != null) rows.push(['Fields in the first row', nf.format(input.columns)]);
      }
      if (meta.columns && meta.columns.length) {
        rows.push(['Columns used', meta.columns.length + (meta.columns.length > 6 ? ' (first six: ' + meta.columns.slice(0, 6).join(', ') + '…)' : ': ' + meta.columns.join(', '))]);
      }
    }

    rows.forEach(function (pair) {
      var tr = document.createElement('tr');
      var th = document.createElement('td');
      th.textContent = pair[0];
      var td = document.createElement('td');
      td.textContent = pair[1];
      tr.appendChild(th);
      tr.appendChild(td);
      body.appendChild(tr);
    });
  }

  function paintNotes(result) {
    var list = $('notesList');
    clear(list);
    var meta = result.meta || {};
    var notes = [];

    if (!result.ok) {
      notes.push('The result is not shown because the input could not be read.');
    } else if (result.code === 'empty') {
      notes.push('Nothing is uploaded: the conversion runs in this tab.');
      notes.push('Nested JSON objects become dotted columns; arrays stay as JSON text in one cell.');
    } else {
      notes = (meta.notes || []).slice();
      if (meta.from === 'json' && meta.to !== 'json' && meta.to !== 'min' && meta.rows) {
        notes.unshift('One row per item, one column per key — the union of keys across all items.');
      }
      if (meta.from === 'csv' && (meta.to === 'json' || meta.to === 'jsonl')) {
        notes.unshift('Types are decided per column, so a column never mixes numbers and text.');
      }
      if (!notes.length) notes.push('Nothing needed fixing: every row had the same shape as the first.');
    }

    notes.forEach(function (note) {
      list.appendChild(el('li', null, note));
    });
  }

  function paintOutput(result) {
    var pre = $('outputText');
    var box = $('errorBox');
    var tableWrap = $('outputTableWrap');

    show(box, false);
    show(tableWrap, false);
    show(pre, true);

    if (!result.ok && result.code === 'empty') {
      setText(pre, '');
      pre.setAttribute('data-placeholder', 'The converted data appears here.');
      pre.classList.add('is-empty');
      setText($('outputStatus'), 'Waiting for input');
      setText($('outputNote'), '');
      disableOutput(true);
      resetTableToggle();
      return;
    }

    if (!result.ok) {
      pre.textContent = '';
      pre.classList.add('is-empty');
      var error = result.error || {};
      setText($('errorTitle'), result.code === 'json-parse' ? 'The JSON could not be read' :
        result.code === 'csv-parse' ? 'The CSV could not be read' :
        result.code === 'too-large' || result.code === 'output-large' ? 'The file is too large' : 'Not converted');
      var where = error.line ? 'Line ' + error.line + ', column ' + error.column + '\n' : '';
      var excerpt = error.lineText != null
        ? where + error.lineText + '\n' + new Array(Math.max(1, error.column || 1)).join(' ') + '^'
        : where;
      setText($('errorCode'), excerpt);
      setText($('errorHint'), (error.message || '') + (error.hint ? ' ' + error.hint : ''));
      show(box, true);
      setText($('outputStatus'), 'Not converted');
      setText($('outputNote'), '');
      disableOutput(true);
      resetTableToggle();
      return;
    }

    disableOutput(false);
    pre.classList.remove('is-empty');
    pre.removeAttribute('data-placeholder');
    setText($('outputStatus'), outputLabel(result.meta.to) + ' · ' +
      nf.format(result.meta.rows || 0) + ' rows · ' + (result.meta.columns || []).length + ' columns');
    setText($('outputNote'), Core.formatBytes(result.meta.bytes) + ' · UTF-8 · nothing uploaded');

    if (state.view === 'table' && canTable(result)) paintTable(result);
    else {
      state.view = 'text';
      $('textViewBtn').classList.add('is-on');
      $('tableViewBtn').classList.remove('is-on');
      $('textViewBtn').setAttribute('aria-pressed', 'true');
      $('tableViewBtn').setAttribute('aria-pressed', 'false');
      show(tableWrap, false);
      show(pre, true);
      setText(pre, result.output);
    }
    $('tableViewBtn').disabled = !canTable(result);
  }

  function outputLabel(to) {
    return to === 'csv' ? 'CSV' : to === 'tsv' ? 'TSV' : to === 'jsonl' ? 'JSON Lines' : to === 'min' ? 'Minified JSON' : 'JSON';
  }

  function resetTableToggle() {
    state.view = 'text';
    $('tableViewBtn').disabled = true;
    $('tableViewBtn').classList.remove('is-on');
    $('textViewBtn').classList.add('is-on');
    $('textViewBtn').setAttribute('aria-pressed', 'true');
    $('tableViewBtn').setAttribute('aria-pressed', 'false');
  }

  function canTable(result) {
    if (!result || !result.ok) return false;
    var meta = result.meta || {};
    return !!(meta.preview && meta.preview.length && meta.columns && meta.columns.length);
  }

  function paintTable(result) {
    var wrap = $('outputTableWrap');
    var table = $('outputTable');
    clear(table);
    var columns = (result.meta.columns || []).slice(0, MAX_PREVIEW_COLS);
    var rows = (result.meta.preview || []).slice(0, MAX_PREVIEW_ROWS);

    var thead = document.createElement('thead');
    var htr = document.createElement('tr');
    columns.forEach(function (col) {
      var th = document.createElement('th');
      th.textContent = col;
      htr.appendChild(th);
    });
    thead.appendChild(htr);
    table.appendChild(thead);

    var tbody = document.createElement('tbody');
    rows.forEach(function (row) {
      var tr = document.createElement('tr');
      columns.forEach(function (col) {
        var td = document.createElement('td');
        var value = row[col];
        if (value === null || value === undefined) td.textContent = '';
        else if (typeof value === 'object') td.textContent = JSON.stringify(value);
        else td.textContent = String(value);
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);

    show($('outputText'), false);
    show(wrap, true);
    $('textViewBtn').classList.remove('is-on');
    $('tableViewBtn').classList.add('is-on');
    $('textViewBtn').setAttribute('aria-pressed', 'false');
    $('tableViewBtn').setAttribute('aria-pressed', 'true');

    var more = [];
    if ((result.meta.preview || []).length > MAX_PREVIEW_ROWS) more.push('first ' + MAX_PREVIEW_ROWS + ' rows shown');
    if ((result.meta.columns || []).length > MAX_PREVIEW_COLS) more.push('first ' + MAX_PREVIEW_COLS + ' columns shown');
    setText($('outputNote'), more.length ? 'Preview: ' + more.join(', ') + '. Download for the whole file.'
      : Core.formatBytes(result.meta.bytes) + ' · UTF-8 · nothing uploaded');
  }

  function disableOutput(disabled) {
    $('copyBtn').disabled = disabled;
    $('downloadBtn').disabled = disabled;
  }

  /* ------------------------------------------------------------------ *
   * Running
   * ------------------------------------------------------------------ */

  function syncClear() {
    $('clearBtn').disabled = !$('source').value;
  }

  function run() {
    var text = $('source').value;
    syncClear();
    var detected = Core.detectFormat(text);
    updateControls(detected);
    var opts = collectOptions();
    var result = Core.convert(text, opts);
    paint(result, text, detected);
    if ($('rememberDraft').checked) saveDraft(text);
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(run, 150);
  }

  /* ------------------------------------------------------------------ *
   * Draft
   * ------------------------------------------------------------------ */

  function saveDraft(text) {
    try {
      if (text) localStorage.setItem(STORE_KEY, text);
      else localStorage.removeItem(STORE_KEY);
    } catch (e) { /* private mode */ }
  }

  function loadDraft() {
    try { return localStorage.getItem(STORE_KEY) || ''; } catch (e) { return ''; }
  }

  /* ------------------------------------------------------------------ *
   * Actions
   * ------------------------------------------------------------------ */

  function setSource(text, options) {
    $('source').value = text;
    if (options && options.fromFile) state.baseName = options.fromFile;
    if (!options || !options.keepTo) state.toTouched = false;
    run();
  }

  function swap() {
    var result = state.last;
    if (!result || !result.ok || !result.output) {
      toast('Nothing to swap yet.');
      return;
    }
    var output = result.output;
    var wasTo = $('toSelect').value;
    var nextTo = (wasTo === 'csv' || wasTo === 'tsv') ? 'json' : 'csv';
    $('source').value = output;
    $('toSelect').value = nextTo;
    state.toTouched = true;
    run();
    toast('The result is now the input.');
    $('source').focus();
  }

  function copyOutput() {
    var result = state.last;
    if (!result || !result.ok) return;
    var text = result.output;
    function done() { toast('Copied ' + Core.formatBytes(Core.utf8Length(text)) + ' to the clipboard.'); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else fallback();

    function fallback() {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand('copy');
        done();
      } catch (e) {
        toast('Select the result and copy it with Ctrl+C.');
      }
      document.body.removeChild(area);
    }
  }

  function downloadOutput() {
    var result = state.last;
    if (!result || !result.ok) return;
    var name = (state.baseName || 'data') + '-converted' + extensionFor(result.meta.to);
    var blob = new Blob([result.output], { type: result.meta.to === 'csv' || result.meta.to === 'tsv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    toast('Saved ' + name);
  }

  function readFile(file) {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      toast('That file is over 8 MB. Split it first.');
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      var base = (file.name || 'data').replace(/\.[^.]+$/, '') || 'data';
      setSource(String(reader.result || ''), { fromFile: base });
      toast('Loaded ' + file.name);
    };
    reader.onerror = function () { toast('That file could not be read.'); };
    reader.readAsText(file);
  }

  /* ------------------------------------------------------------------ *
   * Wiring
   * ------------------------------------------------------------------ */

  $('source').addEventListener('input', schedule);

  $('source').addEventListener('dragover', function (event) {
    event.preventDefault();
    $('source').classList.add('is-dragover');
  });
  $('source').addEventListener('dragleave', function () { $('source').classList.remove('is-dragover'); });
  $('source').addEventListener('drop', function (event) {
    $('source').classList.remove('is-dragover');
    var file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    if (file) { event.preventDefault(); readFile(file); }
  });

  $('pasteBtn').addEventListener('click', function () {
    if (navigator.clipboard && navigator.clipboard.readText) {
      navigator.clipboard.readText().then(function (text) {
        if (!text) { toast('The clipboard is empty.'); return; }
        setSource(text);
        toast('Pasted ' + Core.formatBytes(Core.utf8Length(text)) + '.');
      }, function () { toast('Your browser blocked the paste — press Ctrl+V in the box.'); });
    } else {
      toast('Press Ctrl+V in the box to paste.');
    }
  });

  $('sampleJsonBtn').addEventListener('click', function () {
    state.baseName = 'orders';
    setSource(JSON.stringify(SAMPLE_JSON, null, 2));
  });
  $('sampleCsvBtn').addEventListener('click', function () {
    state.baseName = 'orders';
    setSource(SAMPLE_CSV);
  });
  $('fileBtn').addEventListener('click', function () { $('fileInput').click(); });
  $('fileInput').addEventListener('change', function (event) {
    readFile(event.target.files && event.target.files[0]);
    event.target.value = '';
  });

  $('clearBtn').addEventListener('click', function () {
    setSource('');
    state.baseName = 'data';
    saveDraft('');
    $('source').focus();
    toast('Cleared.');
  });

  $('swapBtn').addEventListener('click', swap);
  $('copyBtn').addEventListener('click', copyOutput);
  $('downloadBtn').addEventListener('click', downloadOutput);

  $('toSelect').addEventListener('change', function () {
    state.toTouched = true;
    run();
  });

  ['delimiterSelect', 'indentSelect', 'flattenChk', 'sortKeysChk', 'inferChk', 'headerChk', 'quoteAllChk'].forEach(function (id) {
    $(id).addEventListener('change', run);
  });

  $('textViewBtn').addEventListener('click', function () {
    state.view = 'text';
    if (state.last) paintOutput(state.last);
  });
  $('tableViewBtn').addEventListener('click', function () {
    if (!canTable(state.last)) return;
    state.view = 'table';
    paintOutput(state.last);
  });

  $('rememberDraft').addEventListener('change', function (event) {
    if (event.target.checked) {
      saveDraft($('source').value);
      toast('This draft stays in this browser only.');
    } else {
      saveDraft('');
      toast('Draft removed from this browser.');
    }
  });

  $('source').addEventListener('keydown', function (event) {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      run();
    }
  });

  /* Restore a saved draft, then draw the empty state. */
  var draft = loadDraft();
  if (draft) {
    $('source').value = draft;
    $('rememberDraft').checked = true;
  }
  run();

  window.DATABENCH = {
    state: state,
    run: run,
    setSource: setSource
  };
})();
