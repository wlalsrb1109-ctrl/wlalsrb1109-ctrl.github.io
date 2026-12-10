/*!
 * ats-app.js — wires the Resume Lens page to ATS.analyze().
 *
 * No storage and no network: the two texts live in the textareas, the report
 * is rebuilt on each run, closing the tab discards everything.
 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var els = {
    resume: $('resumeText'),
    job: $('jobText'),
    resumeCount: $('resumeCount'),
    jobCount: $('jobCount'),
    check: $('checkBtn'),
    sample: $('sampleBtn'),
    clear: $('clearBtn'),
    file: $('resumeFile'),
    loadFile: $('loadFileBtn'),
    formNote: $('formNote'),
    report: $('report'),
    empty: $('reportEmpty'),
    score: $('scoreValue'),
    band: $('scoreBand'),
    note: $('scoreNote'),
    summary: $('summaryLine'),
    meta: $('reportMeta'),
    fixList: $('fixList'),
    kwBody: $('kwBody'),
    kwEmpty: $('kwEmpty'),
    kwCounts: $('kwCounts'),
    kwFilters: $('kwFilters'),
    checks: $('checksBody'),
    checksSummary: $('checksSummary'),
    stuffing: $('stuffingNote'),
    kitNudge: $('kitNudge'),
    print: $('printBtn'),
    copy: $('copyBtn'),
    announcer: $('announcer')
  };

  var report = null;
  var filter = 'all';
  var SAMPLE = {
    job: [
      'Senior Marketing Manager — B2B SaaS',
      '',
      'About the role',
      'We are looking for a Senior Marketing Manager to own demand generation for our mid-market product. You will work with sales and product to build campaigns that fill the pipeline, and you will report on them every week.',
      '',
      'What you will do',
      '- Plan and run campaigns across email, paid search and LinkedIn',
      '- Own the marketing qualified lead target and the cost per lead',
      '- Write and test landing pages, and run A/B testing on subject lines and offers',
      '- Build reports in Google Analytics 4 and HubSpot, and present them to the leadership team',
      '- Work with the content team on case studies and webinars',
      '',
      'Requirements',
      '- 5+ years in B2B marketing, at least 2 of them in SaaS',
      '- Hands-on experience with HubSpot or a comparable CRM and marketing automation platform',
      '- Strong analytical skills: comfortable in Excel and able to write basic SQL queries',
      '- Experience with Google Ads and LinkedIn Ads, and a clear view of what a good cost per acquisition looks like',
      '- Excellent written English and experience writing copy for email and landing pages',
      '- Experience running A/B tests and reading statistical significance',
      '',
      'Preferred qualifications',
      '- Experience with SEO and content marketing',
      '- Experience with Salesforce reporting',
      '- Experience managing a budget above $500k a year',
      '- Familiarity with product-led growth'
    ].join('\n'),
    resume: [
      'Jordan Avery',
      'jordan.avery@example.com | (415) 555-0138 | San Francisco, CA',
      'linkedin.com/in/jordanavery',
      '',
      'SUMMARY',
      'Marketing manager with 6 years of experience in demand generation for technology companies.',
      '',
      'EXPERIENCE',
      'Marketing Manager — Northwind Data, San Francisco, CA',
      '01/2021 - Present',
      '- Responsible for all demand generation campaigns for the mid-market segment.',
      '- Worked on email campaigns, paid search and LinkedIn ads with a $40,000 monthly budget.',
      '- Helped with landing page copy and ran experiments on subject lines.',
      '- Managed the relationship with the sales team and reported on pipeline every week.',
      '',
      'Marketing Specialist — Blue Harbor Software, San Jose, CA',
      'Jun 2018 - Dec 2020',
      '- Ran webinars and wrote case studies with customers in retail and logistics.',
      '- Built reports in Google Analytics and Excel for the leadership team.',
      '- Coordinated trade shows and partner events with a small team.',
      '',
      'EDUCATION',
      'B.A. Communications — San Jose State University, 2018',
      '',
      'SKILLS',
      'Google Analytics · Excel · Email marketing · Copywriting · Campaign planning · LinkedIn Ads'
    ].join('\n')
  };

  function countWords(text) {
    var t = String(text || '').trim();
    if (!t) return 0;
    return t.split(/\s+/).length;
  }

  function updateCounts() {
    if (els.resumeCount) els.resumeCount.textContent = countWords(els.resume.value).toLocaleString('en-US') + ' words';
    if (els.jobCount) els.jobCount.textContent = countWords(els.job.value).toLocaleString('en-US') + ' words';
  }

  function announce(msg) {
    if (!els.announcer) return;
    els.announcer.textContent = '';
    window.setTimeout(function () { els.announcer.textContent = msg; }, 40);
  }

  function note(msg, bad) {
    if (!els.formNote) return;
    els.formNote.textContent = msg || '';
    els.formNote.classList.toggle('is-bad', !!bad);
  }

  function pct(v) { return Math.round(v * 100) + '%'; }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  var SECTION_NAMES = {
    header: 'header', summary: 'summary', experience: 'experience', education: 'education',
    skills: 'skills', projects: 'projects', certifications: 'certifications', awards: 'awards',
    publications: 'publications', volunteer: 'volunteering', languages: 'languages',
    interests: 'interests', references: 'references', other: 'another section'
  };

  function whereLabel(ids) {
    var names = ids.map(function (id) { return SECTION_NAMES[id] || id; });
    if (!names.length) return '—';
    if (names.length === 1) return names[0];
    return names.slice(0, 2).join(' + ');
  }

  function statusClass(status) {
    return status === 'pass' ? 'is-ok' : status === 'warn' ? 'is-warn' : status === 'fix' ? 'is-error' : 'is-note';
  }

  function renderScore(r) {
    els.score.textContent = String(r.score);
    els.band.textContent = r.band.label;
    els.band.className = 'score-band is-' + r.band.id;
    els.note.textContent = r.band.note;
    els.summary.textContent = r.summary;

    var bars = [
      ['keywords', 'Keyword coverage', '55%'],
      ['title', 'Job title match', '10%'],
      ['structure', 'Parsing and layout', '20%'],
      ['impact', 'Recruiter reading', '15%']
    ];
    var wrap = $('scoreBars');
    wrap.textContent = '';
    bars.forEach(function (b) {
      var row = el('div', 'bar-row');
      row.appendChild(el('span', 'bar-label', b[1]));
      var track = el('span', 'bar-track');
      var fill = el('span', 'bar-fill');
      fill.style.width = Math.round(r.sub[b[0]] * 100) + '%';
      track.appendChild(fill);
      row.appendChild(track);
      row.appendChild(el('span', 'bar-value', pct(r.sub[b[0]])));
      wrap.appendChild(row);
    });
    if (!r.hasJobText) {
      els.summary.textContent = 'Format check only. Paste the job description to score the keyword match.';
    }
  }

  function renderKeywords(r) {
    var list = r.keywords.slice();
    var missing = list.filter(function (k) { return !k.matched; });
    var requiredMissing = missing.filter(function (k) { return k.requirement === 'required'; });

    els.kwCounts.textContent = r.shipping.allMatched + ' of ' + r.shipping.allTotal + ' terms found' +
      (r.shipping.requiredTotal ? ' · ' + r.shipping.requiredMatched + '/' + r.shipping.requiredTotal + ' required' : '');

    var counts = { all: list.length, missing: missing.length, required: requiredMissing.length, matched: list.length - missing.length };
    Array.prototype.forEach.call(els.kwFilters.querySelectorAll('button[data-filter]'), function (b) {
      b.textContent = b.getAttribute('data-label') + ' (' + counts[b.getAttribute('data-filter')] + ')';
      b.setAttribute('aria-pressed', String(b.getAttribute('data-filter') === filter));
    });

    var shown = list.filter(function (k) {
      if (filter === 'missing') return !k.matched;
      if (filter === 'matched') return k.matched;
      if (filter === 'required') return !k.matched && k.requirement === 'required';
      return true;
    });

    els.kwBody.textContent = '';
    if (!shown.length) {
      els.kwEmpty.hidden = false;
      els.kwEmpty.textContent = list.length ? 'Nothing in this filter — every term in it is already on the resume.' : 'Paste a job description to see the terms it asks for.';
      return;
    }
    els.kwEmpty.hidden = true;

    shown.forEach(function (k) {
      var tr = document.createElement('tr');
      tr.className = k.matched ? 'kw-row is-found' : 'kw-row is-missing';

      var tdTerm = document.createElement('td');
      tdTerm.className = 'kw-term';
      tdTerm.appendChild(el('span', 'kw-name', k.label));
      if (k.requirement !== 'other') tdTerm.appendChild(el('span', 'kw-tag is-' + k.requirement, k.requirement === 'required' ? 'Required' : 'Preferred'));
      tr.appendChild(tdTerm);

      var tdAd = el('td', 'kw-num', String(k.jdCount));
      tdAd.title = 'Times the term appears in the job ad';
      tdAd.setAttribute('data-label', 'In ad');
      tr.appendChild(tdAd);

      var tdRes = el('td', 'kw-num', k.matched ? String(k.resumeCount) : '0');
      tdRes.setAttribute('data-label', 'In resume');
      tr.appendChild(tdRes);

      var tdWhere = el('td', 'kw-where');
      tdWhere.setAttribute('data-label', 'Where');
      if (k.matched) {
        tdWhere.textContent = whereLabel(k.where);
      } else {
        var btn = el('button', 'kw-add', 'Missing');
        btn.type = 'button';
        btn.title = 'Copy this term';
        btn.addEventListener('click', function () {
          copyText(k.label);
          btn.textContent = 'Copied';
          window.setTimeout(function () { btn.textContent = 'Missing'; }, 1200);
        });
        tdWhere.appendChild(btn);
      }
      tr.appendChild(tdWhere);

      els.kwBody.appendChild(tr);
    });
  }

  function renderFixes(r) {
    els.fixList.textContent = '';
    if (!r.fixes.length) {
      els.fixList.appendChild(el('li', 'fix-item is-done', 'Nothing urgent. Send it.'));
      return;
    }
    r.fixes.forEach(function (f) {
      var li = el('li', 'fix-item');
      li.appendChild(el('span', 'fix-pri is-' + f.priority.toLowerCase(), f.priority));
      li.appendChild(el('span', 'fix-text', f.text));
      els.fixList.appendChild(li);
    });
  }

  function renderChecks(r) {
    var areas = [
      ['structure', 'Parsing and layout', 'What the software and a searching recruiter need to find.'],
      ['impact', 'How it reads', 'What a recruiter judges in the first pass.'],
      ['content', 'Housekeeping', 'Small things that cost you a line or a second look.']
    ];
    els.checks.textContent = '';
    areas.forEach(function (a) {
      var items = r.checks.filter(function (c) { return c.area === a[0]; });
      if (!items.length) return;
      var sec = el('section', 'check-group');
      var head = el('div', 'check-group-head');
      head.appendChild(el('h3', '', a[1]));
      var passed = items.filter(function (c) { return c.status === 'pass'; }).length;
      head.appendChild(el('span', 'check-group-count', passed + '/' + items.length + ' pass'));
      sec.appendChild(head);
      sec.appendChild(el('p', 'check-group-note', a[2]));
      var ul = el('ul', 'check-list');
      items.forEach(function (c) {
        var li = el('li', statusClass(c.status));
        li.appendChild(el('b', '', c.label));
        li.appendChild(el('span', 'check-detail', c.detail));
        ul.appendChild(li);
      });
      sec.appendChild(ul);
      els.checks.appendChild(sec);
    });
    els.checksSummary.textContent = r.checks.filter(function (c) { return c.status === 'fix'; }).length + ' must fix · ' +
      r.checks.filter(function (c) { return c.status === 'warn'; }).length + ' to improve';
  }

  function renderMeta(r) {
    var bits = [];
    bits.push(r.resume.words + ' words');
    bits.push(r.resume.bullets + ' bullets');
    if (r.resume.bullets) bits.push(r.resume.quantified + ' with a number');
    if (r.title.title) bits.push('ad title: “' + r.title.title + '”');
    els.meta.textContent = bits.join(' · ');
  }

  function renderStuffing(r) {
    if (r.stuffing.length) {
      els.stuffing.hidden = false;
      els.stuffing.textContent = 'Repeated heavily: ' + r.stuffing.join(', ') + '. Repeating a term more than a few times reads as stuffing and adds nothing to the match; spread it across roles instead.';
    } else {
      els.stuffing.hidden = true;
    }
  }

  function renderNudge(r) {
    var el = els.kitNudge;
    if (!el) return;
    var miss = (r.stats && r.stats.requiredMissing) ? r.stats.requiredMissing.length : 0;
    if (!miss) { el.hidden = true; el.textContent = ''; return; }
    el.textContent = miss + (miss === 1 ? ' required term is' : ' required terms are') +
      ' missing from the resume. The kit is the rewrite, not another check: a single-column Word template, five cover letters, a 215-term workbook and 76 before/after bullets, $9. ';
    var a = document.createElement('a');
    a.href = '#kit';
    a.textContent = 'What is in it';
    el.appendChild(a);
    el.hidden = false;
  }

  function run() {
    var resumeText = els.resume.value;
    var jobText = els.job.value;
    if (!resumeText.trim()) {
      note('Paste your resume first — the text of it, not the PDF file.', true);
      els.resume.focus();
      return;
    }
    if (countWords(resumeText) < 40) {
      note('That looks too short to be a resume. Paste the whole text.', true);
      els.resume.focus();
      return;
    }
    note('');
    report = ATS.analyze(resumeText, jobText);
    els.empty.hidden = true;
    els.report.hidden = false;
    renderScore(report);
    renderKeywords(report);
    renderFixes(report);
    renderChecks(report);
    renderMeta(report);
    renderStuffing(report);
    renderNudge(report);
    announce('Report ready. Score ' + report.score + ' out of 100, ' + report.band.label + '.');
    var top = els.report.getBoundingClientRect().top + window.pageYOffset - 70;
    window.scrollTo({ top: top, behavior: 'smooth' });
    els.print.disabled = false;
    els.copy.disabled = false;
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(function () { fallbackCopy(text); });
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) { /* nothing else to try */ }
    document.body.removeChild(ta);
  }

  function loadSample() {
    els.resume.value = SAMPLE.resume;
    els.job.value = SAMPLE.job;
    updateCounts();
    run();
  }

  function clearAll() {
    els.resume.value = '';
    els.job.value = '';
    updateCounts();
    note('');
    els.report.hidden = true;
    els.empty.hidden = false;
    els.print.disabled = true;
    els.copy.disabled = true;
    if (els.kitNudge) { els.kitNudge.hidden = true; els.kitNudge.textContent = ''; }
    report = null;
    els.resume.focus();
  }

  function readFile(file) {
    if (!file) return;
    if (!/\.(txt|md|markdown|text)$/i.test(file.name)) {
      note('Only .txt or .md files can be read here. Open your PDF or Word file, select all, and paste instead — that is also what the parser receives.', true);
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      els.resume.value = String(reader.result || '');
      updateCounts();
      note('Loaded ' + file.name + '. The file was read in this tab and not uploaded.');
    };
    reader.readAsText(file);
  }

  function init() {
    updateCounts();
    els.resume.addEventListener('input', updateCounts);
    els.job.addEventListener('input', updateCounts);
    els.check.addEventListener('click', run);
    els.sample.addEventListener('click', loadSample);
    els.clear.addEventListener('click', clearAll);
    els.loadFile.addEventListener('click', function () { els.file.click(); });
    els.file.addEventListener('change', function () { readFile(els.file.files[0]); els.file.value = ''; });
    els.print.addEventListener('click', function () {
      if (!report) { run(); return; }
      window.print();
    });
    els.copy.addEventListener('click', function () {
      if (!report) return;
      copyText(ATS.toText(report));
      var old = els.copy.textContent;
      els.copy.textContent = 'Copied';
      window.setTimeout(function () { els.copy.textContent = old; }, 1400);
    });
    els.kwFilters.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-filter]');
      if (!b) return;
      filter = b.getAttribute('data-filter');
      if (report) renderKeywords(report);
    });
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); run(); }
    });
    els.print.disabled = true;
    els.copy.disabled = true;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
