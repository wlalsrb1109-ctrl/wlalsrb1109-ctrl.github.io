/*!
 * text-app.js — wires the textarea to the engine and paints the results.
 * All text that comes from the visitor is written with textContent.
 */
(function () {
  'use strict';

  var Core = window.TextCore;
  var CFG = window.SITE_CONFIG || {};
  var $ = function (id) { return document.getElementById(id); };

  if (!Core) return;

  var STORE_KEY = 'textstudio.draft.v1';
  var state = { text: '', job: '', freqInclude: false, lastAnalysis: null };
  var timer = null;
  var nf = new Intl.NumberFormat('en-US');

  function toast(msg) {
    if (window.WEBTOOL && window.WEBTOOL.toast) window.WEBTOOL.toast(msg);
  }

  function setText(el, value) {
    if (el) el.textContent = value == null ? '' : String(value);
  }

  function clear(el) {
    while (el && el.firstChild) el.removeChild(el.firstChild);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  /* ------------------------------------------------------------------ *
   * Counts
   * ------------------------------------------------------------------ */

  function paintSummary(a) {
    setText($('kpiWords'), nf.format(a.words));
    setText($('kpiWordsSub'), a.words ? a.readingLabel + ' to read' : 'nothing yet');

    setText($('kpiChars'), nf.format(a.characters));
    setText($('kpiCharsSub'), a.characters ? nf.format(a.charactersNoSpaces) + ' without spaces' : 'nothing yet');

    setText($('kpiSentences'), nf.format(a.sentences));
    setText($('kpiSentencesSub'),
      a.sentences ? (a.paragraphs + (a.paragraphs === 1 ? ' paragraph' : ' paragraphs')) : 'nothing yet');

    var r = a.readability;
    if (r && r.available) {
      setText($('kpiLevel'), r.level);
      setText($('kpiLevelSub'), 'Flesch ' + Math.round(r.flesch) + ' · ' + r.levelGrade);
    } else {
      setText($('kpiLevel'), '—');
      setText($('kpiLevelSub'), a.words ? 'needs 20 English words' : 'nothing yet');
    }
  }

  function paintCounts(a) {
    setText($('cWords'), nf.format(a.words));
    setText($('cChars'), nf.format(a.characters));
    setText($('cCharsNoSpace'), nf.format(a.charactersNoSpaces));
    setText($('cSentences'), nf.format(a.sentences));
    setText($('cParagraphs'), nf.format(a.paragraphs));
    setText($('cLines'), nf.format(a.lines));
    setText($('cUnique'), nf.format(a.uniqueWords));
    setText($('cAvgLen'), a.words ? a.avgWordLength.toFixed(1) + ' chars' : '—');
    setText($('cLongest'), a.longestWord || '—');

    setText($('cReadTime'), a.words ? a.readingLabel : '—');
    setText($('cSpeakTime'), a.words ? a.speakingLabel : '—');
    setText($('cLongWords'), a.words ? a.longWordShare + '%' : '—');
  }

  /* ------------------------------------------------------------------ *
   * Readability
   * ------------------------------------------------------------------ */

  function paintReadability(a) {
    var r = a.readability;
    var gauge = $('easeBar');
    var fill = $('easeFill');

    if (!r || !r.available) {
      setText($('readScore'), '—');
      setText($('readLevel'), r && r.englishWords ? 'Add ' + (r.minWords - r.englishWords) + ' more English words' : 'Waiting for English text');
      setText($('readGrade'), '—');
      setText($('readFog'), '—');
      setText($('readAvg'), '—');
      setText($('readLong'), '—');
      setText($('readNote'), 'The reading level is calculated from English syllables and sentence length, so it needs at least 20 words of English.');
      if (fill) fill.style.width = '0%';
      if (gauge) gauge.setAttribute('aria-valuenow', '0');
      return;
    }

    setText($('readScore'), Math.round(r.flesch));
    setText($('readLevel'), r.level + ' · ' + r.levelGrade);
    setText($('readGrade'), r.grade.toFixed(1));
    setText($('readFog'), r.fog.toFixed(1));
    setText($('readAvg'), r.avgSentence.toFixed(1) + ' words');
    setText($('readLong'), r.longSentences + (r.longSentences === 1 ? ' sentence' : ' sentences') + ' · ' + r.longSentenceShare + '%');
    setText($('readNote'), r.levelNote);

    if (fill) {
      fill.style.width = Math.max(4, Math.min(100, r.flesch)) + '%';
      fill.className = 'ease-fill ' + bandClass(r.flesch);
    }
    if (gauge) {
      gauge.setAttribute('aria-valuenow', String(Math.round(r.flesch)));
      gauge.setAttribute('aria-valuetext', r.level + ', ' + Math.round(r.flesch) + ' out of 100');
    }
  }

  function bandClass(score) {
    if (score >= 80) return 'is-easy';
    if (score >= 60) return 'is-plain';
    if (score >= 50) return 'is-fair';
    return 'is-hard';
  }

  /* ------------------------------------------------------------------ *
   * Character limits
   * ------------------------------------------------------------------ */

  function paintLimits(a) {
    var host = $('limitList');
    if (!host) return;
    clear(host);
    var rows = Core.limitRows(a.characters);
    var currentGroup = null;
    var column = null;

    rows.forEach(function (row) {
      if (row.group !== currentGroup) {
        currentGroup = row.group;
        column = el('div', 'limit-col');
        column.appendChild(el('p', 'limit-group', row.group));
        host.appendChild(column);
      }
      var line = el('div', 'limit-row' + (row.over ? ' is-over' : (row.percent > 85 ? ' is-tight' : '')));

      var head = el('div', 'limit-head');
      head.appendChild(el('span', 'limit-name', row.name));
      head.appendChild(el('span', 'limit-count',
        nf.format(a.characters) + ' / ' + nf.format(row.limit)));
      line.appendChild(head);

      var bar = el('div', 'limit-bar');
      var fill = el('i');
      fill.style.width = Math.max(0, Math.min(100, row.percent)) + '%';
      bar.appendChild(fill);
      line.appendChild(bar);

      line.appendChild(el('span', 'limit-note',
        row.over ? nf.format(-row.remaining) + ' over the limit'
                 : nf.format(row.remaining) + ' left'));

      column.appendChild(line);
    });
  }

  /* ------------------------------------------------------------------ *
   * Most-used words
   * ------------------------------------------------------------------ */

  function paintFrequency(a) {
    var host = $('freqList');
    if (!host) return;
    clear(host);
    var freq = Core.wordFrequency(state.text, { includeCommon: state.freqInclude, top: 12 });

    if (!freq.items.length) {
      host.appendChild(el('p', 'empty-note', 'No words to count yet.'));
      setText($('freqNote'), '');
      return;
    }

    freq.items.forEach(function (item) {
      var row = el('div', 'freq-row');
      row.appendChild(el('span', 'freq-word', item.word));
      var bar = el('span', 'freq-bar');
      var fill = el('i');
      fill.style.width = item.width + '%';
      bar.appendChild(fill);
      row.appendChild(bar);
      row.appendChild(el('span', 'freq-count', nf.format(item.count)));
      host.appendChild(row);
    });

    setText($('freqNote'), freq.distinct + ' different words · ' + freq.total + ' in total' +
      (state.freqInclude ? ' (common words shown)' : ' (common words hidden)'));
  }

  /* ------------------------------------------------------------------ *
   * Writing issues
   * ------------------------------------------------------------------ */

  function paintIssues(a) {
    var host = $('issueList');
    if (!host) return;
    clear(host);
    var issues = a.issues;

    if (!a.hasText) {
      setText($('issueSummary'), 'Paste your text to check it.');
      host.appendChild(el('p', 'empty-note', 'Checks run on double spaces, repeated words, filler, passive voice and sentence length.'));
      return;
    }

    if (!issues.items.length) {
      setText($('issueSummary'), 'Nothing mechanical to fix.');
      host.appendChild(el('p', 'empty-note', 'No double spaces, no repeated words, no sentences over 30 words. Style is still yours to judge.'));
      return;
    }

    setText($('issueSummary'), issues.items.length +
      (issues.items.length === 1 ? ' thing worth a look' : ' things worth a look'));

    issues.items.forEach(function (item) {
      var row = el('div', 'issue-row' + (item.level === 'minor' ? ' is-minor' : ''));
      var head = el('div', 'issue-head');
      head.appendChild(el('span', 'issue-label', item.label));
      head.appendChild(el('span', 'issue-count', '×' + nf.format(item.count)));
      row.appendChild(head);
      row.appendChild(el('p', 'issue-advice', item.advice));
      if (item.examples && item.examples.length) {
        row.appendChild(el('p', 'issue-eg', item.examples.join('   ·   ')));
      }
      host.appendChild(row);
    });
  }

  /* ------------------------------------------------------------------ *
   * Resume and job ad
   * ------------------------------------------------------------------ */

  function paintMatch() {
    var a = state.lastAnalysis;
    var job = state.job;
    var chips = $('matchChips');
    var host = $('matchList');
    if (chips) clear(chips);
    if (host) clear(host);

    if (!job.trim()) {
      setText($('matchScore'), '—');
      setText($('matchScoreSub'), 'paste a job ad to compare');
      var emptyBar = $('matchBarFill');
      if (emptyBar) emptyBar.style.width = '0%';
      setText($('matchWeighted'), '—');
      setText($('matchNote'), 'Paste a job ad on the left. Your text above is compared with it, word by word, in this browser.');
      return;
    }

    var result = Core.keywordMatch(state.text, job, { limit: 25 });

    if (!result.available) {
      setText($('matchScore'), '—');
      setText($('matchScoreSub'), 'paste a job ad to compare');
      var bar = $('matchBarFill');
      if (bar) bar.style.width = '0%';
      if (result.reason === 'short') {
        setText($('matchNote'), 'The job ad is short. Paste the whole posting — 15 words or more — to get a comparison.');
      } else if (result.reason === 'nothing') {
        setText($('matchNote'), 'No keywords could be read from that ad. Try the full posting text.');
      }
      if ($('matchWeighted')) setText($('matchWeighted'), '—');
      return;
    }

    setText($('matchScore'), result.coverage + '%');
    setText($('matchScoreSub'), result.matched.length + ' of ' + result.terms + ' key terms found in your text');
    if ($('matchWeighted')) setText($('matchWeighted'), result.weighted + '%');

    var fill = $('matchBarFill');
    if (fill) {
      fill.style.width = Math.max(2, result.coverage) + '%';
      fill.className = 'match-fill ' + (result.coverage >= 70 ? 'is-good' : result.coverage >= 40 ? 'is-mid' : 'is-low');
    }

    setText($('matchNote'), 'Coverage counts how many of the ad\'s 25 most frequent meaningful terms appear in your text. ' +
      'Weighted gives frequent terms more value. It is a vocabulary check — it cannot see experience, and no real applicant tracking system can be reduced to a number.');

    if (chips) {
      result.matched.forEach(function (m) {
        chips.appendChild(el('span', 'kw is-hit', m.term + ' ×' + m.resumeCount));
      });
      result.missing.forEach(function (m) {
        chips.appendChild(el('span', 'kw is-miss', m.term));
      });
    }

    if (host) {
      result.matched.slice(0, 6).forEach(function (m) {
        var row = el('div', 'match-row');
        row.appendChild(el('span', 'match-term', m.term));
        row.appendChild(el('span', 'match-ok', 'in your text ×' + m.resumeCount));
        host.appendChild(row);
      });
      result.missing.slice(0, 6).forEach(function (m) {
        var row = el('div', 'match-row is-missing');
        row.appendChild(el('span', 'match-term', m.term));
        row.appendChild(el('span', 'match-no', 'not found'));
        host.appendChild(row);
      });
      if (result.matched.length > 6) {
        host.appendChild(el('p', 'match-more', '+' + (result.matched.length - 6) + ' more terms matched, listed above.'));
      }
      if (!result.matched.length) {
        host.appendChild(el('p', 'empty-note', 'None of the ad\'s key terms appear in your text yet. Start with the words the ad repeats.'));
      }
    }

    if (a && !a.hasText) {
      setText($('matchScore'), '—');
      setText($('matchScoreSub'), 'your text is empty');
    }
  }

  /* ------------------------------------------------------------------ *
   * The report (copy)
   * ------------------------------------------------------------------ */

  function buildReport() {
    var a = state.lastAnalysis;
    if (!a || !a.hasText) return '';
    var lines = [];
    lines.push('TEXT STUDIO — ' + new Date().toLocaleDateString());
    lines.push('');
    lines.push('Words: ' + a.words + '   Characters: ' + a.characters + ' (' + a.charactersNoSpaces + ' without spaces)');
    lines.push('Sentences: ' + a.sentences + '   Paragraphs: ' + a.paragraphs + '   Unique words: ' + a.uniqueWords);
    lines.push('Reading time: ' + a.readingLabel + '   Speaking time: ' + a.speakingLabel);
    lines.push('Average word length: ' + a.avgWordLength + ' characters   Words of 7+ letters: ' + a.longWordShare + '%');
    if (a.readability && a.readability.available) {
      var r = a.readability;
      lines.push('');
      lines.push('READABILITY');
      lines.push('Flesch reading ease: ' + Math.round(r.flesch) + ' (' + r.level + ', ' + r.levelGrade + ')');
      lines.push('Flesch-Kincaid grade: ' + r.grade.toFixed(1) + '   Gunning Fog: ' + r.fog.toFixed(1));
      lines.push('Average sentence: ' + r.avgSentence.toFixed(1) + ' words   Over 30 words: ' + r.longSentences);
    }
    if (a.issues.items.length) {
      lines.push('');
      lines.push('ISSUES');
      a.issues.items.forEach(function (i) {
        lines.push('- ' + i.label + ': ' + i.count);
      });
    }
    var freq = Core.wordFrequency(state.text, { includeCommon: state.freqInclude, top: 10 });
    if (freq.items.length) {
      lines.push('');
      lines.push('MOST USED');
      lines.push(freq.items.map(function (f) { return f.word + ' (' + f.count + ')'; }).join(', '));
    }
    if (state.job && state.job.trim()) {
      var match = Core.keywordMatch(state.text, state.job);
      if (match.available) {
        lines.push('');
        lines.push('JOB AD MATCH');
        lines.push('Coverage: ' + match.coverage + '% of ' + match.terms + ' terms (weighted ' + match.weighted + '%)');
        lines.push('Missing: ' + (match.missing.map(function (m) { return m.term; }).join(', ') || 'none'));
      }
    }
    return lines.join('\n');
  }

  /* ------------------------------------------------------------------ *
   * Update loop
   * ------------------------------------------------------------------ */

  function update() {
    var a = Core.analyse(state.text);
    state.lastAnalysis = a;
    paintSummary(a);
    paintCounts(a);
    paintReadability(a);
    paintLimits(a);
    paintFrequency(a);
    paintIssues(a);
    paintMatch();

    var has = a.hasText;
    ['copyBtn', 'downloadBtn', 'reportBtn', 'clearBtn'].forEach(function (id) {
      var b = $(id);
      if (b) b.disabled = !has;
    });
    setText($('textStatus'), has
      ? nf.format(a.words) + ' words · ' + nf.format(a.characters) + ' characters'
      : 'Empty');
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(function () {
      update();
      saveDraft();
    }, 160);
  }

  function saveDraft() {
    var box = $('rememberDraft');
    if (!box || !box.checked) return;
    try {
      localStorage.setItem(STORE_KEY, state.text);
    } catch (e) { /* private mode or full */ }
  }

  function loadDraft() {
    var box = $('rememberDraft');
    if (!box || !box.checked) return;
    try {
      var saved = localStorage.getItem(STORE_KEY);
      if (saved) { state.text = saved; $('text').value = saved; }
    } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------------ *
   * Toolbar
   * ------------------------------------------------------------------ */

  function initToolbar() {
    var area = $('text');

    area.addEventListener('input', function () {
      state.text = area.value;
      schedule();
    });

    $('sampleBtn').addEventListener('click', function () {
      state.text = SAMPLE;
      area.value = SAMPLE;
      update();
      saveDraft();
      area.focus();
    });

    $('clearBtn').addEventListener('click', function () {
      if (!state.text) return;
      if (state.text.length > 400 && !window.confirm('Clear ' + nf.format(Core.countWords(state.text)) + ' words? This cannot be undone from the page.')) return;
      state.text = '';
      area.value = '';
      update();
      saveDraft();
      toast('Cleared');
    });

    $('copyBtn').addEventListener('click', function () {
      copyText(state.text, 'Text copied');
    });

    $('reportBtn').addEventListener('click', function () {
      var report = buildReport();
      if (!report) return;
      copyText(report, 'Report copied');
    });

    $('downloadBtn').addEventListener('click', function () {
      if (!state.text) return;
      var name = fileName();
      var blob = new Blob([state.text], { type: 'text/plain;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      toast('Saved ' + name);
    });

    $('pasteBtn').addEventListener('click', function () {
      if (!navigator.clipboard || !navigator.clipboard.readText) {
        area.focus();
        toast('Press Ctrl+V (⌘V) to paste');
        return;
      }
      navigator.clipboard.readText().then(function (text) {
        if (!text) { toast('The clipboard is empty'); return; }
        insertAtCursor(text);
        toast('Pasted');
      }).catch(function () {
        area.focus();
        toast('The browser blocked clipboard access — press Ctrl+V');
      });
    });

    function insertAtCursor(text) {
      var start = area.selectionStart || 0;
      var end = area.selectionEnd || 0;
      var current = area.value;
      var next = current.slice(0, start) + text + current.slice(end);
      area.value = next;
      state.text = next;
      area.selectionStart = area.selectionEnd = start + text.length;
      update();
      saveDraft();
      area.focus();
    }

    var remember = $('rememberDraft');
    if (remember) {
      remember.addEventListener('change', function () {
        try {
          if (remember.checked) {
            localStorage.setItem(STORE_KEY, state.text);
            toast('Draft will stay in this browser');
          } else {
            localStorage.removeItem(STORE_KEY);
            toast('Draft removed from this browser');
          }
        } catch (e) { toast('This browser will not store a draft'); }
      });
    }

    var include = $('freqCommon');
    if (include) {
      include.addEventListener('change', function () {
        state.freqInclude = include.checked;
        paintFrequency(state.lastAnalysis || Core.analyse(state.text));
      });
    }

    var job = $('jobText');
    if (job) {
      job.addEventListener('input', function () {
        state.job = job.value;
        paintMatch();
      });
    }

    $('clearJobBtn').addEventListener('click', function () {
      state.job = '';
      $('jobText').value = '';
      paintMatch();
    });

    $('matchHelpBtn').addEventListener('click', function () {
      var help = $('matchHelp');
      if (!help) return;
      var open = help.hasAttribute('hidden');
      if (open) help.removeAttribute('hidden'); else help.setAttribute('hidden', '');
      $('matchHelpBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  function fileName() {
    var first = state.text.trim().split(/\r?\n/)[0] || 'text';
    var slug = first.toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    return (slug || 'text') + '.txt';
  }

  function copyText(text, message) {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(message); })
        .catch(function () { legacyCopy(text, message); });
    } else {
      legacyCopy(text, message);
    }
  }

  function legacyCopy(text, message) {
    var temp = document.createElement('textarea');
    temp.value = text;
    temp.setAttribute('readonly', '');
    temp.style.position = 'fixed';
    temp.style.left = '-9999px';
    document.body.appendChild(temp);
    temp.select();
    try { document.execCommand('copy'); toast(message); }
    catch (e) { toast('Copy failed — select the text and copy it'); }
    document.body.removeChild(temp);
  }

  /* ------------------------------------------------------------------ *
   * Sample text
   * ------------------------------------------------------------------ */

  var SAMPLE = [
    'Most freelancers lose money in the same three places, and none of them is the work itself.',
    'The first is scope: a project that was quoted as five pages quietly becomes nine, and the extra four are delivered for free because nobody wrote down where the work ended.',
    'The second is the invoice. It goes out late, it lists hours nobody can check, and it is paid a month after the client said it would be.',
    'The third is the handover: the files arrive in a folder with no names that make sense, so the same questions come back for weeks.',
    '',
    'A quote that names its deliverables, a schedule that ties each payment to one of them, and a short statement of work fix all three at once.',
    'It takes an afternoon. It saves the arguments, and it makes the next project easier to price, because last time is now a document rather than a memory.'
  ].join('\n');

  /* ------------------------------------------------------------------ *
   * Boot
   * ------------------------------------------------------------------ */

  function boot() {
    initToolbar();
    var remember = $('rememberDraft');
    if (remember) {
      try { remember.checked = localStorage.getItem(STORE_KEY) !== null; } catch (e) { /* ignore */ }
    }
    loadDraft();
    update();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
