/*!
 * link-app.js — wires the form to link-core.js and qr-core.js.
 * Every value that comes from the visitor is written with textContent; the
 * only innerHTML in the page is the SVG this file builds from a matrix.
 */
(function () {
  'use strict';

  var Link = window.LinkCore;
  var QR = window.QRCore;
  var $ = function (id) { return document.getElementById(id); };
  if (!Link || !QR) return;

  var FIELDS = [
    { id: 'source', key: 'utm_source' },
    { id: 'medium', key: 'utm_medium' },
    { id: 'campaign', key: 'utm_campaign' },
    { id: 'utmId', key: 'utm_id' },
    { id: 'term', key: 'utm_term' },
    { id: 'content', key: 'utm_content' }
  ];

  var state = {
    link: null,
    qr: null,
    qrText: '',
    qrError: null,
    saved: [],
    activePreset: ''
  };

  var linkTimer = null;
  var qrTimer = null;
  var nf = new Intl.NumberFormat('en-US');

  var SAMPLE = {
    destination: 'northline.studio/winter',
    source: 'instagram',
    medium: 'paid_social',
    campaign: 'winter_sale_2026',
    content: 'story_1'
  };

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

  function values() {
    var out = {};
    FIELDS.forEach(function (field) { out[field.id] = $(field.id).value; });
    return out;
  }

  function options() {
    return {
      lowercase: $('lowercaseChk').checked,
      spaces: $('spacesSelect').value
    };
  }

  function two(value) {
    return (value < 10 ? '0' : '') + value;
  }

  function stamp() {
    var d = new Date();
    return '' + d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate());
  }

  function slugify(text) {
    return String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'qr';
  }

  /* ------------------------------------------------------------------ *
   * Painting the link
   * ------------------------------------------------------------------ */

  function paintLink(result) {
    state.link = result;
    var hasUrl = result.ok && result.url;
    var dest = $('destination');
    var bad = !result.ok && result.code === 'bad-destination';

    dest.setAttribute('aria-invalid', bad ? 'true' : 'false');
    $('destinationHint').classList.toggle('is-bad', bad);
    if (bad) setText($('destinationHint'), (result.errors[0] && result.errors[0].message) || 'Check the address.');
    else setText($('destinationHint'), 'The page the campaign should open. https:// is added if you leave it out.');

    paintUrl(result);
    paintParams(result);
    paintChecks(result);
    paintKpis(result);

    $('copyUrlBtn').disabled = !hasUrl;
    $('openUrlBtn').disabled = !hasUrl;
    $('saveBtn').disabled = !hasUrl;

    var status = $('resultStatus');
    status.classList.remove('is-ok', 'is-bad');
    if (!result.ok) {
      status.classList.add('is-bad');
      setText(status, result.code === 'empty' ? 'Waiting for a destination'
        : result.code === 'bad-destination' ? 'That address needs a look'
          : 'Not enough to build a link');
    } else {
      status.classList.add('is-ok');
      var warn = result.warnings.length;
      setText(status, warn ? warn + (warn === 1 ? ' suggestion' : ' suggestions') + ' to consider' : 'Ready to copy');
    }
  }

  function paintUrl(result) {
    var node = $('urlText');
    clear(node);
    if (!result.ok || !result.url) {
      node.classList.add('is-empty');
      setText(node, result.ok === false && result.code === 'bad-destination'
        ? 'Fix the destination and the link appears here.'
        : 'The finished link appears here.');
      return;
    }
    node.classList.remove('is-empty');
    node.appendChild(el('span', 'u-base', result.base));
    var query = result.pairs || [];
    if (query.length) {
      node.appendChild(el('span', 'u-sep', '?'));
      query.forEach(function (pair, index) {
        if (index) {
          node.appendChild(document.createElement('wbr'));
          node.appendChild(el('span', 'u-sep', '&'));
        }
        node.appendChild(el('span', 'u-key', pair.key));
        node.appendChild(document.createTextNode('=' + pair.value));
      });
    }
    if (result.fragment) node.appendChild(el('span', 'u-sep', result.fragment));
  }

  function paintParams(result) {
    var table = $('paramTable');
    var body = $('paramBody');
    clear(body);
    if (!result.ok || !result.params || !result.params.length) {
      show(table, false);
      return;
    }
    result.params.forEach(function (param) {
      var tr = document.createElement('tr');
      var key = el('td', 'p-key', param.key);
      var value = el('td', 'p-val', param.value);
      var encoded = el('td', 'p-enc', param.encoded === param.value ? '—' : param.encoded);
      tr.appendChild(key);
      tr.appendChild(value);
      tr.appendChild(encoded);
      body.appendChild(tr);
    });
    show(table, true);
  }

  function paintChecks(result) {
    var list = $('checkList');
    clear(list);
    var items = [];

    if (!result.ok && result.code !== 'empty') {
      (result.errors || []).forEach(function (error) {
        items.push({ kind: 'error', text: error.message });
      });
    } else if (!result.ok) {
      items.push({ kind: 'note', text: 'Start with the destination, then a source and a medium. The checks run as you type.' });
    } else {
      (result.errors || []).forEach(function (error) { items.push({ kind: 'error', text: error.message }); });
      (result.warnings || []).forEach(function (warning) { items.push({ kind: 'warn', text: warning.message }); });
      (result.notes || []).forEach(function (note) { items.push({ kind: 'note', text: note }); });
      if (!result.warnings.length) {
        items.push({
          kind: 'ok',
          text: 'GA4 will read ' + result.params.length + ' parameter' + (result.params.length === 1 ? '' : 's') +
            (result.info.channel ? ', and the medium suggests the ' + result.info.channel + ' channel.' : '.')
        });
      }
    }

    items.forEach(function (item) {
      var li = el('li', 'is-' + item.kind);
      li.appendChild(el('span', null, item.text));
      list.appendChild(li);
    });
  }

  function paintKpis(result) {
    var link = result && result.ok ? result.info : null;
    setText($('kpiLength'), link ? nf.format(link.chars) : '—');
    setText($('kpiLengthSub'), link ? 'characters · ' + (link.channel ? link.channel + ' (est.)' : 'no channel') : 'nothing yet');
    setText($('kpiParams'), link ? nf.format(link.paramCount) : '—');
    setText($('kpiParamsSub'), link ? 'in the query string' : 'nothing yet');
  }

  function paintQrKpis() {
    var qr = state.qr;
    setText($('kpiVersion'), qr ? 'v' + qr.version : '—');
    setText($('kpiVersionSub'), qr ? qr.size + ' × ' + qr.size + ' modules' : 'nothing yet');
  }

  /* ------------------------------------------------------------------ *
   * Running the builder
   * ------------------------------------------------------------------ */

  function run() {
    var result = Link.build({ destination: $('destination').value, values: values(), options: options() });
    paintLink(result);
    scheduleQr();
  }

  function schedule() {
    clearTimeout(linkTimer);
    linkTimer = setTimeout(run, 130);
  }

  /* ------------------------------------------------------------------ *
   * The QR payload
   * ------------------------------------------------------------------ */

  function payloadFields() {
    return {
      url: state.link && state.link.ok ? state.link.url : '',
      text: $('qrText').value,
      emailTo: $('emailTo').value,
      emailSubject: $('emailSubject').value,
      emailBody: $('emailBody').value,
      phone: $('phoneNumber').value,
      smsNumber: $('smsNumber').value,
      smsMessage: $('smsMessage').value,
      wifiSsid: $('wifiSsid').value,
      wifiPassword: $('wifiPassword').value,
      wifiSecurity: $('wifiSecurity').value,
      wifiHidden: $('wifiHidden').checked,
      contactName: $('contactName').value,
      contactOrg: $('contactOrg').value,
      contactPhone: $('contactPhone').value,
      contactEmail: $('contactEmail').value
    };
  }

  function currentPayload() {
    var kind = $('payloadKind').value;
    if (kind === 'link') {
      if (!state.link || !state.link.ok) {
        return { ok: false, error: 'Add a destination and a campaign value on the left, and the code appears here.' };
      }
      return { ok: true, text: state.link.url };
    }
    return Link.payload(kind, payloadFields());
  }

  function scheduleQr() {
    clearTimeout(qrTimer);
    qrTimer = setTimeout(drawQr, 120);
  }

  function drawQr() {
    var payload = currentPayload();
    var stage = $('qrPreview');
    var empty = $('qrEmpty');
    var caption = $('qrCaption');
    var warns = $('qrWarn');
    clear(warns);

    if (!payload.ok) {
      state.qr = null;
      state.qrError = payload.error;
      clear(stage);
      show(stage, false);
      setText(empty, payload.error);
      show(empty, true);
      setText(caption, '');
      setText($('qrMeta'), '—');
      lockQr(true);
      addWarn(warns, payload.error, 'is-error');
      paintQrKpis();
      setText($('kpiModule'), '—');
      setText($('kpiModuleSub'), 'at the print width');
      return;
    }

    state.qrError = null;
    var ecc = $('eccSelect').value;
    var margin = clamp(parseInt($('marginInput').value, 10), 0, 16, 4);
    var result = QR.encode(payload.text, { ecc: ecc });

    if (!result.ok) {
      state.qr = null;
      clear(stage);
      show(stage, false);
      setText(empty, result.message);
      show(empty, true);
      setText(caption, '');
      setText($('qrMeta'), '—');
      lockQr(true);
      addWarn(warns, result.message, 'is-error');
      if (result.code === 'too-long' && ecc !== 'L') {
        addWarn(warns, 'Level L holds the most text — switch error correction to L, or shorten the payload.', '');
      }
      paintQrKpis();
      setText($('kpiModule'), '—');
      setText($('kpiModuleSub'), 'at the print width');
      return;
    }

    state.qr = result;
    state.qrText = payload.text;
    show(empty, false);
    show(stage, true);
    stage.innerHTML = QR.toSvg(result.modules, {
      size: 512,
      margin: margin,
      dark: $('darkColor').value,
      light: $('lightColor').value,
      label: 'QR code for ' + describeKind()
    });

    var kind = $('payloadKind').value;
    var campaignName = state.link && state.link.ok ? state.link.info.campaign : '';
    setText(caption, kind === 'link'
      ? (campaignName ? 'Encodes the campaign link for ' + campaignName + '.' : 'Encodes the campaign link above.')
      : 'Encodes ' + describeKind() + '.');

    var printWidth = clamp(parseFloat($('printWidth').value), 10, 1000, 60);
    var moduleMm = printWidth / (result.size + margin * 2);
    var meta = $('qrMeta');
    clear(meta);
    [['Version', result.version + ' · ' + result.size + '×' + result.size],
      ['Level', result.ecc],
      ['Uses', result.bytes + ' of ' + result.capacity + ' bytes'],
      ['Module', (moduleMm >= 1 ? moduleMm.toFixed(1) : moduleMm.toFixed(2)) + ' mm']
    ].forEach(function (pair) {
      var span = el('span', 'qm');
      span.appendChild(document.createTextNode(pair[0] + ' '));
      span.appendChild(el('b', null, pair[1]));
      meta.appendChild(span);
    });

    checkPrint(result, margin, moduleMm, warns);

    lockQr(false);
    paintQrKpis();
    setText($('kpiModule'), moduleMm >= 1 ? moduleMm.toFixed(1) + ' mm' : moduleMm.toFixed(2) + ' mm');
    setText($('kpiModuleSub'), 'at ' + printWidth + ' mm wide');
  }

  function describeKind() {
    var kind = $('payloadKind').value;
    if (kind === 'link') {
      var campaign = state.link && state.link.ok && state.link.info.campaign;
      return (campaign ? campaign : 'the campaign link') + ' link';
    }
    return {
      text: 'plain text', email: 'an email', phone: 'a phone number',
      sms: 'a text message', wifi: 'a Wi-Fi network', vcard: 'a contact card'
    }[kind] || 'this payload';
  }

  function checkPrint(result, margin, moduleMm, list) {
    var dark = $('darkColor').value;
    var light = $('lightColor').value;
    var ratio = QR.contrastRatio(dark, light);

    if (QR.isDark(dark) === QR.isDark(light)) {
      addWarn(list, 'The modules and the background have almost the same lightness, so the code will not scan. Pick one dark and one light colour.', 'is-error');
    } else if (!QR.isDark(dark) && QR.isDark(light)) {
      addWarn(list, 'The colours are inverted — light modules on a dark background. Many scanner apps refuse inverted codes; use a dark colour for the modules.', 'is-error');
    } else if (ratio != null && ratio < 3) {
      addWarn(list, 'Contrast is ' + ratio.toFixed(1) + ':1, which is low for a camera in poor light. Aim for at least 4.5:1.', '');
    }

    if (margin < 4) {
      addWarn(list, 'The quiet zone is ' + margin + ' module' + (margin === 1 ? '' : 's') + '. The standard is 4, and scanners need that white border to find the code.', '');
    }
    if (moduleMm < 0.4) {
      addWarn(list, 'Each module would be ' + moduleMm.toFixed(2) + ' mm at this width, below the 0.4 mm floor. Print wider, or shorten the payload.', 'is-error');
    } else if (moduleMm < 0.6) {
      addWarn(list, 'Each module is ' + moduleMm.toFixed(2) + ' mm — scannable at close range, but 0.6 mm or more is safer for a poster read from a step away.', '');
    }
    if (result.version >= 10 && moduleMm < 1) {
      addWarn(list, 'Version ' + result.version + ' is a dense code. Below 1 mm per module it is worth testing one print before a run.', '');
    }
    if (!$('qrWarn').children.length) {
      addWarn(list, 'Contrast ' + (ratio == null ? 'ok' : ratio.toFixed(1) + ':1') + ', quiet zone ' + margin + ' modules, ' +
        moduleMm.toFixed(2) + ' mm per module at ' + $('printWidth').value + ' mm.', 'is-ok');
    }
  }

  function addWarn(list, message, className) {
    var li = el('li', className || null, message);
    list.appendChild(li);
  }

  function clamp(value, min, max, fallback) {
    if (isNaN(value) || value == null) return fallback;
    return Math.min(max, Math.max(min, value));
  }

  function lockQr(locked) {
    $('downloadPngBtn').disabled = locked;
    $('downloadSvgBtn').disabled = locked;
    $('printSvgBtn').disabled = locked;
  }

  /* ------------------------------------------------------------------ *
   * Downloads
   * ------------------------------------------------------------------ */

  function fileBase() {
    var campaign = state.link && state.link.ok ? state.link.info.campaign : '';
    var kind = $('payloadKind').value;
    var name = campaign ? slugify(campaign) : 'qr-' + kind;
    return name + '-' + stamp();
  }

  function downloadBlob(blob, name) {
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

  function pngCanvas(target) {
    var result = state.qr;
    var margin = clamp(parseInt($('marginInput').value, 10), 0, 16, 4);
    var total = result.size + margin * 2;
    var scale = Math.max(1, Math.floor(target / total));
    var canvas = document.createElement('canvas');
    canvas.width = total * scale;
    canvas.height = total * scale;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = $('lightColor').value;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = $('darkColor').value;
    for (var r = 0; r < result.size; r++) {
      for (var c = 0; c < result.size; c++) {
        if (result.modules[r][c]) {
          ctx.fillRect((margin + c) * scale, (margin + r) * scale, scale, scale);
        }
      }
    }
    return canvas;
  }

  function downloadPng() {
    if (!state.qr) return;
    var target = parseInt($('sizeSelect').value, 10) || 1024;
    var canvas = pngCanvas(target);
    var name = fileBase() + '.png';
    if (canvas.toBlob) {
      canvas.toBlob(function (blob) {
        if (blob) downloadBlob(blob, name);
        else toast('The browser could not make the image.');
      }, 'image/png');
    } else {
      downloadBlob(new Blob([canvas.toDataURL('image/png')], { type: 'image/png' }), name);
    }
  }

  function svgMarkup(unit) {
    var margin = clamp(parseInt($('marginInput').value, 10), 0, 16, 4);
    var width = clamp(parseFloat($('printWidth').value), 10, 1000, 60);
    return QR.toSvg(state.qr.modules, {
      size: unit === 'mm' ? width : (parseInt($('sizeSelect').value, 10) || 1024),
      unit: unit,
      margin: margin,
      dark: $('darkColor').value,
      light: $('lightColor').value,
      label: 'QR code for ' + describeKind()
    });
  }

  function downloadSvg(unit) {
    if (!state.qr) return;
    var svg = svgMarkup(unit);
    var name = fileBase() + (unit === 'mm' ? '-print.svg' : '.svg');
    downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), name);
  }

  /* ------------------------------------------------------------------ *
   * Saved campaigns
   * ------------------------------------------------------------------ */

  function paintSaved() {
    var list = $('savedList');
    clear(list);
    state.saved = Link.readSaved();
    state.saved.forEach(function (entry) {
      var li = document.createElement('li');
      var main = el('div', 'saved-item-main');
      main.appendChild(el('span', 'saved-name', entry.name));
      main.appendChild(el('span', 'saved-url', entry.url));
      li.appendChild(main);

      var actions = el('div', 'saved-actions');
      var load = el('button', 'btn btn-outline', 'Load');
      load.type = 'button';
      load.addEventListener('click', function () { loadFromUrl(entry.url); });
      var open = el('button', 'btn btn-ghost', 'Open');
      open.type = 'button';
      open.addEventListener('click', function () { window.open(entry.url, '_blank', 'noopener'); });
      var remove = el('button', 'btn btn-ghost btn-danger', 'Remove');
      remove.type = 'button';
      remove.addEventListener('click', function () {
        state.saved = Link.removeCampaign(entry.url);
        paintSaved();
        toast('Removed from this browser.');
      });
      actions.appendChild(load);
      actions.appendChild(open);
      actions.appendChild(remove);
      li.appendChild(actions);
      list.appendChild(li);
    });
    $('clearSavedBtn').hidden = !state.saved.length;
    $('savedEmpty').hidden = !!state.saved.length;
  }

  function loadFromUrl(url) {
    var parsed = Link.parseUrl(url);
    if (!parsed.ok) { toast('That link could not be read.'); return; }
    var keep = [];
    var known = { utm_source: 'source', utm_medium: 'medium', utm_campaign: 'campaign', utm_id: 'utmId', utm_term: 'term', utm_content: 'content' };
    var found = {};
    parsed.params.forEach(function (pair) {
      if (known[pair.key]) found[known[pair.key]] = pair.value;
      else keep.push(encodeURIComponent(pair.key) + '=' + encodeURIComponent(pair.value));
    });
    var destination = parsed.url.origin + parsed.url.pathname +
      (keep.length ? '?' + keep.join('&') : '') + (parsed.url.hash || '');
    $('destination').value = destination;
    FIELDS.forEach(function (field) {
      $(field.id).value = found[field.id] || '';
    });
    state.activePreset = '';
    syncPresets();
    run();
    $('destination').focus();
    toast('Loaded into the builder.');
  }

  /* ------------------------------------------------------------------ *
   * Presets
   * ------------------------------------------------------------------ */

  function buildPresets() {
    var box = $('presets');
    clear(box);
    Link.PRESETS.forEach(function (preset) {
      var button = el('button', 'chip', preset.label);
      button.type = 'button';
      button.setAttribute('aria-pressed', 'false');
      button.dataset.preset = preset.id;
      button.addEventListener('click', function () {
        FIELDS.forEach(function (field) {
          var value = preset.values[field.id];
          if (value != null && value !== '') $(field.id).value = value;
        });
        state.activePreset = preset.id;
        syncPresets();
        run();
        if (preset.note) toast(preset.note);
        if (!$('destination').value) $('destination').focus();
        else $('campaign').focus();
      });
      box.appendChild(button);
    });
  }

  function syncPresets() {
    var buttons = $('presets').querySelectorAll('button');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute('aria-pressed', buttons[i].dataset.preset === state.activePreset ? 'true' : 'false');
    }
  }

  /* ------------------------------------------------------------------ *
   * Payload type
   * ------------------------------------------------------------------ */

  var GROUPS = {
    link: 'group-link', text: 'group-text', email: 'group-email', phone: 'group-phone',
    sms: 'group-sms', wifi: 'group-wifi', vcard: 'group-vcard'
  };

  function syncPayloadGroups() {
    var kind = $('payloadKind').value;
    Object.keys(GROUPS).forEach(function (key) {
      show($(GROUPS[key]), key === kind);
    });
  }

  /* ------------------------------------------------------------------ *
   * Wiring
   * ------------------------------------------------------------------ */

  ['destination', 'source', 'medium', 'campaign', 'utmId', 'term', 'content'].forEach(function (id) {
    $(id).addEventListener('input', function () {
      if (id !== 'destination') { state.activePreset = ''; syncPresets(); }
      schedule();
    });
  });

  $('lowercaseChk').addEventListener('change', run);
  $('spacesSelect').addEventListener('change', run);

  $('sampleBtn').addEventListener('click', function () {
    $('destination').value = SAMPLE.destination;
    $('source').value = SAMPLE.source;
    $('medium').value = SAMPLE.medium;
    $('campaign').value = SAMPLE.campaign;
    $('utmId').value = '';
    $('term').value = '';
    $('content').value = SAMPLE.content;
    $('payloadKind').value = 'link';
    syncPayloadGroups();
    state.activePreset = '';
    syncPresets();
    run();
    toast('A paid social campaign, ready to edit.');
  });

  $('resetBtn').addEventListener('click', function () {
    $('destination').value = '';
    FIELDS.forEach(function (field) { $(field.id).value = ''; });
    state.activePreset = '';
    syncPresets();
    run();
    $('destination').focus();
    toast('Cleared.');
  });

  $('copyUrlBtn').addEventListener('click', function () {
    if (!state.link || !state.link.ok) return;
    var text = state.link.url;
    function done() { toast('Link copied — ' + text.length + ' characters.'); }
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
      try { document.execCommand('copy'); done(); }
      catch (e) { toast('Select the link and copy it with Ctrl+C.'); }
      document.body.removeChild(area);
    }
  });

  $('openUrlBtn').addEventListener('click', function () {
    if (!state.link || !state.link.ok) return;
    window.open(state.link.url, '_blank', 'noopener');
  });

  $('saveBtn').addEventListener('click', function () {
    if (!state.link || !state.link.ok) return;
    state.saved = Link.saveCampaign({
      url: state.link.url,
      name: state.link.info.campaign || Link.guessName(state.link.url)
    });
    paintSaved();
    toast('Saved in this browser.');
  });

  $('clearSavedBtn').addEventListener('click', function () {
    state.saved = Link.clearSaved();
    paintSaved();
    toast('Saved campaigns cleared.');
  });

  $('payloadKind').addEventListener('change', function () {
    syncPayloadGroups();
    drawQr();
  });

  ['qrText', 'emailTo', 'emailSubject', 'emailBody', 'phoneNumber', 'smsNumber', 'smsMessage',
    'wifiSsid', 'wifiPassword', 'contactName', 'contactOrg', 'contactPhone', 'contactEmail'
  ].forEach(function (id) {
    $(id).addEventListener('input', scheduleQr);
  });

  ['wifiSecurity', 'wifiHidden'].forEach(function (id) {
    $(id).addEventListener('change', drawQr);
  });

  ['eccSelect', 'marginInput', 'sizeSelect', 'darkColor', 'lightColor', 'printWidth'].forEach(function (id) {
    $(id).addEventListener('input', drawQr);
    $(id).addEventListener('change', drawQr);
  });

  $('swapColoursBtn').addEventListener('click', function () {
    var dark = $('darkColor').value;
    $('darkColor').value = $('lightColor').value;
    $('lightColor').value = dark;
    drawQr();
  });

  $('downloadPngBtn').addEventListener('click', downloadPng);
  $('downloadSvgBtn').addEventListener('click', function () { downloadSvg('px'); });
  $('printSvgBtn').addEventListener('click', function () { downloadSvg('mm'); });

  $('destination').addEventListener('keydown', function (event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      $('source').focus();
    }
  });

  /* ------------------------------------------------------------------ *
   * First paint
   * ------------------------------------------------------------------ */

  buildPresets();
  paintSaved();
  syncPayloadGroups();
  run();
  drawQr();

  window.LINKSTUDIO = {
    state: state,
    run: run,
    drawQr: drawQr,
    loadFromUrl: loadFromUrl
  };
})();
