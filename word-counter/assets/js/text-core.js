/*!
 * text-core.js — the counting, readability and matching engine behind Text Studio.
 *
 * No DOM, no network, no third-party code: pure functions over a string, so the
 * same file can be tested outside a page and shipped to the browser as-is.
 *
 * Vocabulary, because "word count" is not one number:
 *   - A word is a run of letters and digits, with an apostrophe or a hyphen
 *     allowed inside it ("don't", "well-known", "COVID-19" are one word each).
 *   - Chinese and Japanese are written without spaces, so a run of Han, Hiragana
 *     or Katakana characters counts one word per character. Korean is written
 *     with spaces, so each space-separated Hangul word counts once.
 *   - A token that mixes scripts ("PDFファイル") counts as one word.
 *   - Characters are counted as Unicode code points, so an emoji is one
 *     character, not two.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TextCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VERSION = '1.0.0';

  /* ------------------------------------------------------------------ *
   * Tokens
   * ------------------------------------------------------------------ */

  var WORD_RE;
  try {
    WORD_RE = new RegExp("\\d+(?:[.,]\\d+)*(?![\\p{L}])|[\\p{L}\\p{N}]+(?:['\u2019][\\p{L}\\p{N}]+)*(?:-[\\p{L}\\p{N}]+)*", 'gu');
  } catch (e) {
    /* Very old browsers without Unicode property escapes. */
    WORD_RE = /[0-9]+(?:[.,][0-9]+)*(?![A-Za-z])|[A-Za-z0-9]+(?:['\u2019][A-Za-z0-9]+)*(?:-[A-Za-z0-9]+)*/g;
  }

  /* Han (all planes), Hiragana and Katakana. Not Hangul: Korean uses spaces. */
  function isWideChar(ch) {
    var c = ch.codePointAt(0);
    return (c >= 0x3040 && c <= 0x30ff) ||
           (c >= 0x3400 && c <= 0x4dbf) ||
           (c >= 0x4e00 && c <= 0x9fff) ||
           (c >= 0xf900 && c <= 0xfaff) ||
           (c >= 0x20000 && c <= 0x2fa1f) ||
           (c >= 0xff66 && c <= 0xff9f);
  }

  function wordsInToken(token) {
    var wide = 0, narrow = 0, i, ch;
    for (i = 0; i < token.length; i++) {
      ch = token.charAt(i);
      if (isWideChar(ch)) wide++;
      else if (ch !== '\u200d' && ch !== '\ufe0f') narrow++;
    }
    if (!wide) return narrow ? 1 : 0;
    return narrow ? 1 : wide;
  }

  function tokenize(text) {
    if (!text) return [];
    return String(text).match(WORD_RE) || [];
  }

  function countWords(text) {
    var tokens = tokenize(text), n = 0, i;
    for (i = 0; i < tokens.length; i++) n += wordsInToken(tokens[i]);
    return n;
  }

  /* Code points, not UTF-16 units: "😀" is one character. */
  function codePointLength(str) {
    var n = 0, i, c;
    for (i = 0; i < str.length; i++) {
      c = str.charCodeAt(i);
      if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
        c = str.charCodeAt(i + 1);
        if (c >= 0xdc00 && c <= 0xdfff) i++;
      }
      n++;
    }
    return n;
  }

  function countCharacters(text) {
    text = String(text == null ? '' : text);
    return codePointLength(text);
  }

  function countCharactersNoSpaces(text) {
    text = String(text == null ? '' : text).replace(/\s+/g, '');
    return codePointLength(text);
  }

  /* ------------------------------------------------------------------ *
   * Sentences and paragraphs
   *
   * Splitting on a full stop is wrong more often than it is right, so a short
   * list of abbreviations and single initials is protected before the split.
   * ------------------------------------------------------------------ */

  var ABBREV_RE = /\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|Mt|vs|etc|e\.g|i\.e|approx|Fig|No|Inc|Ltd|Co|Corp|Dept|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\./gi;

  function splitSentences(text) {
    text = String(text == null ? '' : text);
    if (!text.trim()) return [];
    var protectedText = text
      .replace(ABBREV_RE, function (m) { return m.slice(0, -1) + '\u0001'; })
      .replace(/\b([A-Z])\./g, '$1\u0001');

    var raw = protectedText.split(/[.!?\u2026]+[\"'\u201d\u2019)\]]*(?=\s|$)/);
    var out = [], i, s;
    for (i = 0; i < raw.length; i++) {
      s = raw[i].replace(/\u0001/g, '.').trim();
      if (countWords(s) > 0) out.push(s);
    }
    return out;
  }

  function countSentences(text) {
    return splitSentences(text).length;
  }

  function countParagraphs(text) {
    text = String(text == null ? '' : text);
    if (!text.trim()) return 0;
    var blocks = text.split(/\n[ \t]*\n+/), n = 0, i;
    for (i = 0; i < blocks.length; i++) if (blocks[i].trim()) n++;
    return n;
  }

  function countLines(text) {
    text = String(text == null ? '' : text);
    if (!text.trim()) return 0;
    var lines = text.split(/\r?\n/), n = 0, i;
    for (i = 0; i < lines.length; i++) if (lines[i].trim()) n++;
    return n;
  }

  /* ------------------------------------------------------------------ *
   * Time
   * ------------------------------------------------------------------ */

  var READING_WPM = 225;   // adult silent reading, English prose
  var SPEAKING_WPM = 130;  // a calm presentation pace

  function secondsFor(words, wpm) {
    return Math.round((words / wpm) * 60);
  }

  function formatDuration(seconds) {
    seconds = Math.max(0, Math.round(seconds || 0));
    if (seconds < 60) return seconds + ' sec';
    var m = Math.floor(seconds / 60), s = seconds % 60;
    if (m < 60) return s ? m + ' min ' + s + ' sec' : m + ' min';
    var h = Math.floor(m / 60);
    m = m % 60;
    return m ? h + ' h ' + m + ' min' : h + ' h';
  }

  /* ------------------------------------------------------------------ *
   * Readability (English only — the syllable rules are English rules)
   * ------------------------------------------------------------------ */

  var ENGLISH_WORD_RE = /^[A-Za-z][A-Za-z'\u2019-]*$/;

  function syllables(word) {
    var w = word.toLowerCase().replace(/[^a-z]/g, '');
    if (!w) return 0;
    if (w.length <= 3) return 1;
    w = w
      .replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '')
      .replace(/^y/, '');
    var groups = w.match(/[aeiouy]{1,2}/g);
    return groups ? groups.length : 1;
  }

  function englishStats(tokens) {
    var words = 0, syl = 0, complex = 0, i, t, s;
    for (i = 0; i < tokens.length; i++) {
      t = tokens[i];
      if (!ENGLISH_WORD_RE.test(t)) continue;
      s = syllables(t);
      if (!s) continue;
      words++;
      syl += s;
      if (s >= 3) complex++;
    }
    return { words: words, syllables: syl, complex: complex };
  }

  var LEVELS = [
    { min: 90, name: 'Very easy', grade: '5th grade and below', note: 'Short sentences and plain words. Good for instructions and public notices.' },
    { min: 80, name: 'Easy', grade: 'around 6th grade', note: 'Comfortable for almost any reader. A good target for help pages and newsletters.' },
    { min: 70, name: 'Fairly easy', grade: 'around 7th grade', note: 'Still light. Most web copy lands here or one band up.' },
    { min: 60, name: 'Plain English', grade: '8th to 9th grade', note: 'The usual aim for business writing: clear without sounding childish.' },
    { min: 50, name: 'Fairly difficult', grade: '10th to 12th grade', note: 'Fine for a report or a contract; long sentences are the usual cause.' },
    { min: 30, name: 'Difficult', grade: 'college', note: 'Dense for a general reader. Cut sentence length before cutting vocabulary.' },
    { min: -Infinity, name: 'Very difficult', grade: 'graduate', note: 'Academic density. Worth rewriting for anyone outside the field.' }
  ];

  function levelFor(score) {
    var i;
    for (i = 0; i < LEVELS.length; i++) if (score >= LEVELS[i].min) return LEVELS[i];
    return LEVELS[LEVELS.length - 1];
  }

  function round1(n) { return Math.round(n * 10) / 10; }

  function readability(text, opts) {
    var tokens = tokenize(text);
    var sentences = splitSentences(text);
    var en = englishStats(tokens);
    var minWords = (opts && opts.minWords) || 20;

    if (!sentences.length || en.words < minWords) {
      return {
        available: false,
        reason: en.words ? 'needs' : 'none',
        englishWords: en.words,
        minWords: minWords
      };
    }

    var wps = en.words / sentences.length;
    var spw = en.syllables / en.words;
    var flesch = 206.835 - 1.015 * wps - 84.6 * spw;
    var grade = 0.39 * wps + 11.8 * spw - 15.59;
    var fog = 0.4 * (wps + 100 * (en.complex / en.words));
    var level = levelFor(flesch);

    var longSentences = 0, i;
    for (i = 0; i < sentences.length; i++) {
      if (countWords(sentences[i]) > 30) longSentences++;
    }

    return {
      available: true,
      flesch: round1(Math.max(0, Math.min(121, flesch))),
      grade: round1(Math.max(0, grade)),
      fog: round1(Math.max(0, fog)),
      level: level.name,
      levelGrade: level.grade,
      levelNote: level.note,
      avgSentence: round1(wps),
      longSentenceShare: Math.round((longSentences / sentences.length) * 100),
      longSentences: longSentences,
      englishWords: en.words,
      sentences: sentences.length
    };
  }

  /* ------------------------------------------------------------------ *
   * Most-used words
   * ------------------------------------------------------------------ */

  var STOPWORDS = ('a an the and or but if then than that this these those of to in on at by for with about ' +
    'against between into through during before after above below from up down out off over under again ' +
    'further once here there when where why how all any both each few more most other some such no nor not ' +
    'only own same so too very can will just should now i me my myself we our ours you your yours he him his ' +
    'she her hers it its they them their theirs what which who whom am is are was were be been being have has ' +
    'had having do does did doing would could may might must shall also as because while during without within ' +
    'upon per via s t don doesn didn isn aren wasn weren won wouldn couldn shouldn ll re ve d m')
    .split(' ');

  var STOP_SET = {};
  (function () { for (var i = 0; i < STOPWORDS.length; i++) STOP_SET[STOPWORDS[i]] = true; })();

  function isStopword(word) { return STOP_SET[word] === true; }

  function wordFrequency(text, opts) {
    opts = opts || {};
    var top = opts.top || 12;
    var includeCommon = opts.includeCommon === true;
    var tokens = tokenize(text);
    var total = 0, i, w, key;
    var counts = {};
    for (i = 0; i < tokens.length; i++) {
      w = tokens[i].toLowerCase();
      total++;
      if (!includeCommon && isStopword(w)) continue;
      if (w.length < 2 && w !== 'i') continue;
      counts[w] = (counts[w] || 0) + 1;
    }
    var list = [], k;
    for (k in counts) if (Object.prototype.hasOwnProperty.call(counts, k)) list.push([k, counts[k]]);
    list.sort(function (a, b) { return b[1] - a[1] || a[0].localeCompare(b[0]); });
    var out = [], slice = list.slice(0, top), max = slice.length ? slice[0][1] : 0;
    for (i = 0; i < slice.length; i++) {
      out.push({
        word: slice[i][0],
        count: slice[i][1],
        share: total ? Math.round((slice[i][1] / total) * 1000) / 10 : 0,
        width: max ? Math.round((slice[i][1] / max) * 100) : 0
      });
    }
    return { items: out, total: total, distinct: list.length };
  }

  /* ------------------------------------------------------------------ *
   * Writing issues
   *
   * These are mechanical checks, not a style verdict. Each one returns the
   * count and a few real examples from the text, so the writer can judge.
   * ------------------------------------------------------------------ */

  var FILLERS = ['very', 'really', 'quite', 'just', 'actually', 'basically', 'literally', 'simply',
    'honestly', 'truly', 'definitely', 'absolutely', 'extremely', 'totally', 'somewhat',
    'in order to', 'due to the fact that', 'a lot of', 'at the end of the day'];

  var ADVERB_ALLOW = ('only family reply apply supply early daily weekly monthly yearly hourly friendly ' +
    'lovely lonely silly holy belly jelly rally ally bully fly july italy assembly anomaly monopoly ' +
    'multiply imply comply likely unlikely costly elderly ugly').split(' ');

  var ADVERB_SET = {};
  (function () { for (var i = 0; i < ADVERB_ALLOW.length; i++) ADVERB_SET[ADVERB_ALLOW[i]] = true; })();

  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function countMatches(text, re) {
    var m = text.match(re);
    return m ? m.length : 0;
  }

  function examplesOf(text, re, limit) {
    var out = [], m;
    var rx = new RegExp(re.source, re.flags.replace('g', '') + 'g');
    while ((m = rx.exec(text)) !== null && out.length < (limit || 3)) {
      out.push(m[0].trim());
      if (m.index === rx.lastIndex) rx.lastIndex++;
    }
    return out;
  }

  function findIssues(text, opts) {
    opts = opts || {};
    text = String(text == null ? '' : text);
    var tokens = tokenize(text);
    var sentences = splitSentences(text);
    var items = [];
    var i, m;

    function add(id, label, count, advice, examples, level) {
      if (!count) return;
      items.push({ id: id, label: label, count: count, advice: advice, examples: examples || [], level: level || 'note' });
    }

    /* 1. Double spaces between words */
    var doubleSpaceRe = /[^\s] {2,}[^\s]/g;
    add('double-space', 'Double spaces',
      countMatches(text, doubleSpaceRe),
      'Type one space between words. Two spaces survive into HTML as one, but they break copy-paste and code.',
      examplesOf(text, /[^\s] {2,}[^\s]/).map(function (s) {
        return s.replace(/ {2,}/g, function (m) { return '·'.repeat(m.length); });
      }));

    /* 2. Space before punctuation */
    add('space-before-punct', 'Spaces before punctuation',
      countMatches(text, /[^\s] +[,;:!?]/g),
      'Remove the space before a comma, colon, question mark or exclamation mark.',
      examplesOf(text, /[^\s] +[,;:!?]/));

    /* 3. Missing space after a full stop between sentences */
    add('missing-space', 'Missing space after a full stop',
      countMatches(text, /[a-z][.!?][A-Z]/g),
      'Put a space after the full stop: “Done.Next” should be “Done. Next”.',
      examplesOf(text, /[a-z][.!?][A-Z]/));

    /* 4. A word repeated twice in a row */
    var repeated = /(^|[^\p{L}\p{N}])(\p{L}+)\s+\2(?![\p{L}\p{N}])/giu;
    var repeatedCount = 0, repeatedEx = [];
    var rx = new RegExp(repeated.source, 'giu');
    while ((m = rx.exec(text)) !== null) {
      repeatedCount++;
      if (repeatedEx.length < 3) repeatedEx.push(m[0].trim());
      if (m.index === rx.lastIndex) rx.lastIndex++;
    }
    add('repeated-word', 'A word repeated twice', repeatedCount,
      'Delete the second copy — “the the plan” reads as a typo, and spell-check often misses it.',
      repeatedEx);

    /* 5. Filler words */
    var fillerHits = {};
    var fillerTotal = 0;
    for (i = 0; i < FILLERS.length; i++) {
      var f = FILLERS[i];
      var fre = new RegExp('(^|[^\\p{L}])' + escapeRe(f) + '(?![\\p{L}])', 'giu');
      var n = countMatches(text, fre);
      if (n) { fillerHits[f] = n; fillerTotal += n; }
    }
    var fillerNames = Object.keys(fillerHits).sort(function (a, b) { return fillerHits[b] - fillerHits[a]; });
    add('filler', 'Filler words', fillerTotal,
      'These rarely add meaning. Cut one and read the sentence again — it is usually stronger.',
      fillerNames.slice(0, 4).map(function (w) { return w + ' ×' + fillerHits[w]; }));

    /* 6. Adverbs ending in -ly (a hint, not a rule) */
    var adverbHits = {};
    var adverbTotal = 0;
    for (i = 0; i < tokens.length; i++) {
      var t = tokens[i].toLowerCase();
      if (t.length < 5 || !/ly$/.test(t) || ADVERB_SET[t]) continue;
      adverbHits[t] = (adverbHits[t] || 0) + 1;
      adverbTotal++;
    }
    var adverbNames = Object.keys(adverbHits).sort(function (a, b) { return adverbHits[b] - adverbHits[a]; });
    add('adverbs', 'Possible adverbs (-ly)', adverbTotal,
      'A few are fine. Where an adverb props up a weak verb, the verb usually wants replacing instead.',
      adverbNames.slice(0, 4).map(function (w) { return w + ' ×' + adverbHits[w]; }));

    /* 7. Passive-voice candidates */
    var passiveRe = /\b(?:am|is|are|was|were|be|been|being|get|got|gets|getting)\s+(?:\w+ly\s+)?(\w+(?:ed|en))\b/gi;
    add('passive', 'Passive-voice candidates',
      countMatches(text, passiveRe),
      '“The report was written by me” hides who did it. Name the actor: “I wrote the report”.',
      examplesOf(text, passiveRe).map(function (s) { return '…' + s; }));

    /* 8. Long sentences */
    var longList = [];
    for (i = 0; i < sentences.length; i++) {
      if (countWords(sentences[i]) > 30) longList.push(sentences[i]);
    }
    longList.sort(function (a, b) { return countWords(b) - countWords(a); });
    add('long-sentence', 'Sentences over 30 words', longList.length,
      'Split at the first conjunction that carries a new idea. Thirty words is a rough limit, not a law.',
      longList.slice(0, 2).map(function (s) {
        var w = s.split(/\s+/).slice(0, 9).join(' ');
        return w + ' … (' + countWords(s) + ' words)';
      }));

    /* 9. Very long paragraphs */
    var blocks = String(text).split(/\n[ \t]*\n+/);
    var heavy = 0;
    for (i = 0; i < blocks.length; i++) if (countWords(blocks[i]) > 180) heavy++;
    add('long-paragraph', 'Paragraphs over 180 words', heavy,
      'Break the block at a change of subject. A reader scrolling on a phone loses the place otherwise.',
      []);

    /* 10. Straight quotes around words (typography, minor) */
    var straight = countMatches(text, /(^|[\s(])\u0022[^\u0022\n]{1,80}\u0022/g);
    add('straight-quotes', 'Straight quote marks', straight,
      'Curly quotes (“ ”) look right in prose. Only worth changing if the text is going to a publisher.',
      [], 'minor');

    items.sort(function (a, b) {
      if (a.level === 'minor' && b.level !== 'minor') return 1;
      if (b.level === 'minor' && a.level !== 'minor') return -1;
      return b.count - a.count;
    });

    return { items: items, total: items.length };
  }

  /* ------------------------------------------------------------------ *
   * Resume ↔ job ad keyword match
   *
   * Honest scope: this compares the vocabulary of two texts. It cannot see
   * what an applicant tracking system does with a real file, and no keyword
   * list replaces experience — so the result is shown as coverage, not a score
   * to chase.
   * ------------------------------------------------------------------ */

  var SHORT_TERMS = { ai: 1, ui: 1, ux: 1, qa: 1, hr: 1, pr: 1, bi: 1, ml: 1, ci: 1, cd: 1, crm: 1, erp: 1, sql: 1 };

  function singular(term) {
    if (term.length > 4 && /[^s]s$/.test(term)) return term.slice(0, -1);
    return term;
  }

  function countTerm(text, term) {
    var esc = escapeRe(singular(term));
    var tail = /[a-z]$/.test(term) ? '(?:s|es)?' : '';
    var re = new RegExp('(^|[^\\p{L}\\p{N}])' + esc + tail + '(?![\\p{L}\\p{N}])', 'giu');
    var m = text.match(re);
    return m ? m.length : 0;
  }

  function keywordMatch(text, jobText, opts) {
    opts = opts || {};
    var limit = opts.limit || 25;
    var jobTokens = tokenize(jobText), i, w, counts = {}, order = [];

    if (jobTokens.length < 15) {
      return { available: false, reason: 'short', jobWords: jobTokens.length };
    }

    for (i = 0; i < jobTokens.length; i++) {
      w = singular(jobTokens[i].toLowerCase());
      if (w.length < 3 && !SHORT_TERMS[w]) continue;
      if (isStopword(w)) continue;
      if (!counts[w]) { counts[w] = 0; order.push(w); }
      counts[w]++;
    }

    order.sort(function (a, b) { return counts[b] - counts[a] || b.length - a.length || a.localeCompare(b); });
    var terms = order.slice(0, limit);
    if (!terms.length) return { available: false, reason: 'nothing', jobWords: jobTokens.length };

    var matched = [], missing = [], totalJobHits = 0, coveredJobHits = 0, resumeHits = 0;
    for (i = 0; i < terms.length; i++) {
      w = terms[i];
      var inResume = countTerm(text, w);
      totalJobHits += counts[w];
      if (inResume > 0) {
        matched.push({ term: w, jobCount: counts[w], resumeCount: inResume });
        coveredJobHits += counts[w];
        resumeHits += inResume;
      } else {
        missing.push({ term: w, jobCount: counts[w] });
      }
    }

    var coverage = terms.length ? Math.round((matched.length / terms.length) * 100) : 0;
    var weighted = totalJobHits ? Math.round((coveredJobHits / totalJobHits) * 100) : 0;

    return {
      available: true,
      coverage: coverage,
      weighted: weighted,
      terms: terms.length,
      matched: matched,
      missing: missing,
      jobWords: jobTokens.length,
      resumeHits: resumeHits
    };
  }

  /* ------------------------------------------------------------------ *
   * Character limits that people are actually held to
   * ------------------------------------------------------------------ */

  var LIMITS = [
    {
      group: 'Social',
      items: [
        { key: 'x', name: 'X / Twitter post', limit: 280 },
        { key: 'xbio', name: 'X bio', limit: 160 },
        { key: 'igcap', name: 'Instagram caption', limit: 2200 },
        { key: 'igbio', name: 'Instagram bio', limit: 150 },
        { key: 'lihead', name: 'LinkedIn headline', limit: 220 },
        { key: 'lipost', name: 'LinkedIn post', limit: 3000 },
        { key: 'tiktok', name: 'TikTok caption', limit: 2200 },
        { key: 'ytitle', name: 'YouTube title', limit: 100 }
      ]
    },
    {
      group: 'Search, ads and messages',
      items: [
        { key: 'metatitle', name: 'Web page title (SEO)', limit: 60 },
        { key: 'metadesc', name: 'Meta description', limit: 155 },
        { key: 'ghead', name: 'Google Ads headline', limit: 30 },
        { key: 'gdesc', name: 'Google Ads description', limit: 90 },
        { key: 'subject', name: 'Email subject line', limit: 60 },
        { key: 'sms', name: 'SMS, one segment', limit: 160 }
      ]
    }
  ];

  function limitRows(characters) {
    var rows = [], g, i, it, used, pct;
    for (g = 0; g < LIMITS.length; g++) {
      for (i = 0; i < LIMITS[g].items.length; i++) {
        it = LIMITS[g].items[i];
        used = characters;
        pct = Math.min(100, Math.round((used / it.limit) * 100));
        rows.push({
          key: it.key,
          group: LIMITS[g].group,
          name: it.name,
          limit: it.limit,
          remaining: it.limit - used,
          percent: pct,
          over: used > it.limit
        });
      }
    }
    return rows;
  }

  /* ------------------------------------------------------------------ *
   * One call for the whole page
   * ------------------------------------------------------------------ */

  function analyse(text) {
    text = String(text == null ? '' : text);
    var tokens = tokenize(text);
    var words = 0, i;
    for (i = 0; i < tokens.length; i++) words += wordsInToken(tokens[i]);

    var characters = countCharacters(text);
    var charactersNoSpaces = countCharactersNoSpaces(text);
    var sentences = splitSentences(text);
    var paragraphCount = countParagraphs(text);
    var lineCount = countLines(text);

    var totalLen = 0, longest = '', longWords = 0, seen = {};
    var unique = 0;
    for (i = 0; i < tokens.length; i++) {
      var t = tokens[i];
      totalLen += t.length;
      if (t.length > longest.length) longest = t;
      if (t.length >= 7) longWords++;
      var low = t.toLowerCase();
      if (!seen[low]) { seen[low] = true; unique++; }
    }

    var readingSeconds = secondsFor(words, READING_WPM);
    var speakingSeconds = secondsFor(words, SPEAKING_WPM);

    return {
      hasText: text.trim().length > 0,
      words: words,
      characters: characters,
      charactersNoSpaces: charactersNoSpaces,
      sentences: sentences.length,
      paragraphs: paragraphCount,
      lines: lineCount,
      uniqueWords: unique,
      avgWordLength: words ? Math.round((totalLen / words) * 10) / 10 : 0,
      longestWord: longest,
      longWordShare: words ? Math.round((longWords / words) * 100) : 0,
      readingSeconds: readingSeconds,
      speakingSeconds: speakingSeconds,
      readingLabel: formatDuration(readingSeconds),
      speakingLabel: formatDuration(speakingSeconds),
      readability: readability(text),
      issues: findIssues(text),
      frequency: wordFrequency(text)
    };
  }

  return {
    VERSION: VERSION,
    tokenize: tokenize,
    countWords: countWords,
    countCharacters: countCharacters,
    countCharactersNoSpaces: countCharactersNoSpaces,
    splitSentences: splitSentences,
    countSentences: countSentences,
    countParagraphs: countParagraphs,
    countLines: countLines,
    syllables: syllables,
    readability: readability,
    wordFrequency: wordFrequency,
    findIssues: findIssues,
    keywordMatch: keywordMatch,
    limitRows: limitRows,
    limits: LIMITS,
    isStopword: isStopword,
    formatDuration: formatDuration,
    analyse: analyse,
    READING_WPM: READING_WPM,
    SPEAKING_WPM: SPEAKING_WPM
  };
});
