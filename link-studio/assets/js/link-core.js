/*!
 * link-core.js — campaign links and QR payloads, as pure functions.
 *
 * One job: turn a destination and a handful of campaign values into a URL that
 * Google Analytics 4 will actually read, and say honestly where it might not.
 * Nothing here touches the DOM, so every rule can be tested on its own.
 */
(function (root) {
  'use strict';

  /* The six parameters GA4 documents, in the order this tool writes them. */
  var FIELDS = [
    { key: 'utm_source', id: 'source', label: 'Source', hint: 'Where the click came from: newsletter, instagram, google' },
    { key: 'utm_medium', id: 'medium', label: 'Medium', hint: 'What kind of traffic: email, social, cpc' },
    { key: 'utm_campaign', id: 'campaign', label: 'Campaign', hint: 'The push itself: winter_sale, launch_week' },
    { key: 'utm_id', id: 'id', label: 'Campaign ID', hint: 'Optional code that groups a campaign with its ads' },
    { key: 'utm_term', id: 'term', label: 'Term', hint: 'Paid keyword, for search campaigns' },
    { key: 'utm_content', id: 'content', label: 'Content', hint: 'Which link or creative: header_button, story_1' }
  ];

  var RESERVED = FIELDS.map(function (field) { return field.key; });

  /* Medium → GA4 default channel group. GA4 applies its own rules to a
     session; this is the common case, labelled as an estimate in the UI. */
  var CHANNELS = [
    { match: ['organic'], channel: 'Organic Search' },
    { match: ['cpc', 'ppc', 'paidsearch', 'paid-search', 'paid_search', 'sem', 'paid-search-ads'], channel: 'Paid Search' },
    { match: ['display', 'banner', 'cpm', 'interstitial'], channel: 'Display' },
    { match: ['paid-social', 'paid_social', 'paidsocial', 'paid social'], channel: 'Paid Social' },
    { match: ['social', 'social-network', 'social-media', 'social_network', 'social_media', 'sm'], channel: 'Organic Social' },
    { match: ['email', 'e-mail', 'newsletter', 'mail'], channel: 'Email' },
    { match: ['referral', 'refer', 'link'], channel: 'Referral' },
    { match: ['affiliate', 'affiliates'], channel: 'Affiliates' },
    { match: ['video'], channel: 'Video' },
    { match: ['audio'], channel: 'Audio' },
    { match: ['push', 'mobile-push'], channel: 'Mobile Push Notifications' },
    { match: ['cpv', 'paid', 'paid-other'], channel: 'Paid Other' }
  ];

  var PLACEHOLDERS = ['test', 'testing', 'campaign', 'campaign1', 'todo', 'tbd', 'temp', 'xxx',
    'asdf', 'untitled', 'example', 'sample', 'link', 'new campaign'];

  /* ---------------------------------------------------------------- *
   * Small helpers
   * ---------------------------------------------------------------- */

  function trim(value) {
    return value == null ? '' : String(value).replace(/^[\s\u00a0]+|[\s\u00a0]+$/g, '');
  }

  function isBlank(value) {
    return trim(value) === '';
  }

  function lower(value) {
    return value.toLowerCase();
  }

  function looksLikeHost(text) {
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?([/?#].*)?$/i.test(text) ||
      /^localhost(:\d+)?([/?#].*)?$/i.test(text);
  }

  /* Percent-encode a query value, with a choice about spaces.
     encodeURIComponent leaves !'()* alone, which are legal in a query but
     surprise people when they appear raw, so they are escaped too. */
  function encodeValue(value, options) {
    var opts = options || {};
    var text = trim(value);
    if (opts.lowercase) text = lower(text);
    var space = opts.spaces || 'percent';
    var encoded = encodeURIComponent(text)
      .replace(/[!'()*]/g, function (ch) { return '%' + ch.charCodeAt(0).toString(16).toUpperCase(); });
    if (space === 'underscore') encoded = encoded.replace(/%20/g, '_');
    else if (space === 'hyphen') encoded = encoded.replace(/%20/g, '-');
    return encoded;
  }

  function decodePart(value) {
    try { return decodeURIComponent(String(value).replace(/\+/g, ' ')); } catch (e) { return String(value); }
  }

  /* `new URL` is the only reliable parser for a scheme, host, port and path;
     it is in every browser this page supports. */
  function parseUrl(text) {
    try {
      var url = new URL(text);
      var params = [];
      url.searchParams.forEach(function (value, key) {
        params.push({ key: key, value: value });
      });
      return { ok: true, url: url, params: params };
    } catch (e) {
      return { ok: false, error: 'That is not a valid web address.' };
    }
  }

  function splitFragment(text) {
    var index = text.indexOf('#');
    if (index === -1) return { body: text, fragment: '' };
    return { body: text.slice(0, index), fragment: text.slice(index) };
  }

  /* ---------------------------------------------------------------- *
   * The destination
   * ---------------------------------------------------------------- */

  function normaliseDestination(raw) {
    var text = trim(raw);
    if (!text) {
      return { ok: false, error: 'Add the page the campaign should open.' };
    }
    if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(text) && !/^https?:/i.test(text)) {
      var scheme = text.slice(0, text.indexOf(':')).toLowerCase();
      return {
        ok: false,
        error: 'Only http and https links work here — this one starts with “' + scheme + ':”.'
      };
    }
    var addedScheme = false;
    if (!/^https?:/i.test(text)) {
      if (!looksLikeHost(text)) {
        return {
          ok: false,
          error: 'That does not look like a web address. Try something like example.com/winter or https://example.com/winter.'
        };
      }
      text = 'https://' + text;
      addedScheme = true;
    }
    var parsed = parseUrl(text);
    if (!parsed.ok) return { ok: false, error: 'That is not a valid web address.' };
    if (!parsed.url.hostname || parsed.url.hostname.indexOf('.') === -1 && parsed.url.hostname !== 'localhost') {
      return { ok: false, error: 'That address has no domain in it.' };
    }
    return {
      ok: true,
      url: parsed.url,
      text: parsed.url.href,
      addedScheme: addedScheme,
      insecure: parsed.url.protocol === 'http:'
    };
  }

  /* ---------------------------------------------------------------- *
   * Building the link
   * ---------------------------------------------------------------- */

  function build(input) {
    var data = input || {};
    var values = data.values || {};
    var options = data.options || {};
    var result = {
      ok: false,
      code: 'empty',
      url: '',
      errors: [],
      warnings: [],
      notes: [],
      params: [],
      info: {}
    };

    if (!FIELDS.some(function (field) { return !isBlank(values[field.id]); }) && isBlank(data.destination)) {
      return result;
    }

    var dest = normaliseDestination(data.destination);
    if (!dest.ok) {
      result.errors.push({ field: 'destination', message: dest.error });
      result.code = 'bad-destination';
      return result;
    }
    if (dest.addedScheme) {
      result.notes.push('https:// was added to the address, because a campaign link has to be absolute.');
    }
    if (dest.insecure) {
      result.warnings.push({
        field: 'destination',
        message: 'This page is served over http://, which browsers mark as “not secure” and some apps refuse to open. Use https:// if the site supports it.'
      });
    }

    var destParams = dest.url.searchParams;
    var existing = [];
    var replaced = [];
    var reservedInDestination = [];
    destParams.forEach(function (value, key) {
      if (RESERVED.indexOf(lower(key)) !== -1) {
        if (key !== lower(key)) reservedInDestination.push(key);
        else replaced.push(key);
        return;                    /* rewritten from the fields below */
      }
      existing.push({ key: key, value: value });
    });
    if (replaced.length) {
      result.notes.push('The address already carried ' + replaced.join(', ') +
        '; the value you set below replaces it, so no parameter appears twice.');
    }

    var pairs = [];
    existing.forEach(function (pair) {
      pairs.push(pair.key + '=' + encodeValue(pair.value, { lowercase: false, spaces: options.spaces }));
    });
    if (existing.length) {
      result.notes.push('The address already had ' + existing.length + ' parameter' +
        (existing.length === 1 ? '' : 's') + '; ' + (existing.length === 1 ? 'it is' : 'they are') + ' kept.');
    }
    if (reservedInDestination.length) {
      result.warnings.push({
        field: 'destination',
        message: 'The address already contains ' + reservedInDestination.join(', ') +
          '. GA4 only reads lowercase parameter names, so the uppercase copy is not counted — this tool writes the values you set below in lowercase.'
      });
    }

    var written = [];
    FIELDS.forEach(function (field) {
      var raw = values[field.id];
      if (isBlank(raw)) return;
      var value = encodeValue(raw, options);
      pairs.push(field.key + '=' + value);
      written.push({
        key: field.key, label: field.label, id: field.id,
        value: trim(raw), encoded: value,
        changed: options.lowercase ? lower(trim(raw)) !== trim(raw) : false
      });
    });

    if (!written.length) {
      result.code = 'no-parameters';
      result.errors.push({ field: 'source', message: 'Add at least a source and a medium — without them the visit is recorded as direct traffic.' });
      return result;
    }

    /* ---- what GA4 needs ---- */
    var byId = {};
    written.forEach(function (param) { byId[param.id] = param; });

    if (!byId.source) {
      result.warnings.push({ field: 'source', message: 'No source: GA4 has nothing to attribute this visit to, so it lands in Unassigned or Direct.' });
    }
    if (!byId.medium) {
      result.warnings.push({ field: 'medium', message: 'No medium: GA4 cannot place the session in a channel group. email, social and cpc are the common ones.' });
    }
    if (!byId.campaign) {
      result.warnings.push({ field: 'campaign', message: 'No campaign name: the visit is attributed, but it is hard to tell two pushes apart in reports.' });
    }

    written.forEach(function (param) {
      var original = trim(values[param.id]);
      if (/[A-Z]/.test(original) && !options.lowercase) {
        result.warnings.push({
          field: param.id,
          message: '“' + original + '” has capital letters. GA4 is case-sensitive, so Email and email become two different rows — turn on Lowercase values to settle it.'
        });
      }
      if (/[&#?=+]/.test(original)) {
        result.notes.push('The character in “' + original + '” was percent-encoded so it cannot break the query string.');
      }
      if (/[^\x00-\x7f]/.test(original)) {
        result.notes.push('“' + original + '” is not ASCII. It is percent-encoded, and GA4 will show the decoded text.');
      }
      if (PLACEHOLDERS.indexOf(lower(original)) !== -1) {
        result.warnings.push({
          field: param.id,
          message: '“' + original + '” looks like a placeholder. A name you cannot search for later is the same as no name at all.'
        });
      }
      if (original.length > 80) {
        result.warnings.push({ field: param.id, message: 'This value is ' + original.length + ' characters; reports truncate long values, so keep it under 80.' });
      }
    });

    if (byId.medium) {
      var medium = lower(byId.medium.value);
      if (medium === 'social' && byId.source && /facebook|instagram|linkedin|twitter|x$|tiktok/i.test(byId.source.value) && options.lowercase !== true) {
        result.notes.push('Social posts are usually tagged medium=social. medium=paid tells GA4 the post was paid.');
      }
      if (byId.source && byteLength(byId.source.value) > 0 && /\./.test(byId.source.value)) {
        result.warnings.push({ field: 'source', message: 'A source is normally a name, not a domain: newsletter reads better than mail.example.com.' });
      }
    }

    var fragment = dest.url.hash || '';
    var base = dest.url.origin + dest.url.pathname;
    var query = pairs.join('&');
    var url = base + (query ? '?' + query : '') + fragment;

    if (byteLength(url) > 2000) {
      result.warnings.push({
        field: 'destination',
        message: 'The finished link is ' + byteLength(url) + ' characters. Mail clients and QR scanners can handle it, but some tools truncate long links, and a denser QR code is harder to scan when printed small.'
      });
    }
    if (fragment) {
      result.notes.push('The #' + dest.url.hash.slice(1) + ' part stays at the end. It is never sent to the server, so it does not disturb the campaign parameters.');
    }

    result.ok = true;
    result.code = 'ok';
    result.url = url;
    result.base = base;
    result.fragment = fragment;
    result.params = written;
    result.existing = existing;
    result.pairs = pairs.map(function (pair) {
      var index = pair.indexOf('=');
      return { key: pair.slice(0, index), value: pair.slice(index + 1) };
    });
    result.info = {
      length: byteLength(url),
      chars: url.length,
      paramCount: written.length + existing.length,
      source: byId.source ? byId.source.value : '',
      medium: byId.medium ? byId.medium.value : '',
      campaign: byId.campaign ? byId.campaign.value : '',
      content: byId.content ? byId.content.value : '',
      id: byId.id ? byId.id.value : '',
      channel: channelGroup(byId.medium ? byId.medium.value : '', byId.source ? byId.source.value : ''),
      hasFragment: !!fragment,
      addedScheme: dest.addedScheme,
      insecure: dest.insecure
    };
    return result;
  }

  function channelGroup(medium, source) {
    var m = lower(trim(medium));
    var s = lower(trim(source));
    if (!m && !s) return '';
    if (!m) return 'Unassigned (no medium)';
    for (var i = 0; i < CHANNELS.length; i++) {
      if (CHANNELS[i].match.indexOf(m) !== -1) return CHANNELS[i].channel;
    }
    return 'Unassigned (custom medium)';
  }

  /* UTF-8 length, so a Korean or emoji URL is measured the way a server sees it. */
  function byteLength(text) {
    if (root.TextEncoder) return new TextEncoder().encode(String(text)).length;
    return unescape(encodeURIComponent(String(text))).length;
  }

  /* ---------------------------------------------------------------- *
   * QR payloads
   * ---------------------------------------------------------------- */

  function escapeWifi(value) {
    return String(value).replace(/([\\;,:"])/g, '\\$1');
  }

  function escapeVcard(value) {
    return String(value)
      .replace(/\\/g, '\\\\')
      .replace(/\r?\n/g, '\\n')
      .replace(/,/g, '\\,')
      .replace(/;/g, '\\;');
  }

  var PAYLOADS = {
    link: function (fields, context) {
      var url = trim(fields.url);
      if (!url) return { ok: false, error: 'Paste the link to encode.' };
      var dest = normaliseDestination(url);
      if (!dest.ok) return { ok: false, error: dest.error.replace('the campaign should open', 'the code should open') };
      return { ok: true, text: dest.text };
    },
    text: function (fields) {
      var text = fields.text == null ? '' : String(fields.text);
      if (!trim(text)) return { ok: false, error: 'Nothing to encode yet.' };
      return { ok: true, text: text };
    },
    email: function (fields) {
      var to = trim(fields.emailTo);
      if (!to) return { ok: false, error: 'Add the address the mail should go to.' };
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return { ok: false, error: 'That email address is missing something.' };
      var query = [];
      if (trim(fields.emailSubject)) query.push('subject=' + encodeURIComponent(trim(fields.emailSubject)));
      if (trim(fields.emailBody)) query.push('body=' + encodeURIComponent(trim(fields.emailBody)));
      return { ok: true, text: 'mailto:' + to + (query.length ? '?' + query.join('&') : '') };
    },
    phone: function (fields) {
      var number = trim(fields.phone).replace(/[^\d+]/g, '');
      if (number.replace(/\D/g, '').length < 6) return { ok: false, error: 'That phone number is too short.' };
      return { ok: true, text: 'tel:' + number };
    },
    sms: function (fields) {
      var number = trim(fields.smsNumber).replace(/[^\d+]/g, '');
      if (number.replace(/\D/g, '').length < 6) return { ok: false, error: 'That phone number is too short.' };
      var message = trim(fields.smsMessage);
      return { ok: true, text: 'SMSTO:' + number + (message ? ':' + message : '') };
    },
    wifi: function (fields) {
      var ssid = trim(fields.wifiSsid);
      if (!ssid) return { ok: false, error: 'Add the network name (SSID).' };
      var security = fields.wifiSecurity || 'WPA';
      if (security !== 'nopass' && !trim(fields.wifiPassword)) {
        return { ok: false, error: 'Add the network password, or choose “Open network”.' };
      }
      var text = 'WIFI:T:' + security + ';S:' + escapeWifi(ssid) + ';';
      if (security !== 'nopass') text += 'P:' + escapeWifi(fields.wifiPassword) + ';';
      if (fields.wifiHidden) text += 'H:true;';
      return { ok: true, text: text + ';' };
    },
    vcard: function (fields) {
      var name = trim(fields.contactName);
      if (!name) return { ok: false, error: 'Add a name for the contact card.' };
      var lines = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:' + escapeVcard(name)];
      if (trim(fields.contactOrg)) lines.push('ORG:' + escapeVcard(fields.contactOrg));
      if (trim(fields.contactTitle)) lines.push('TITLE:' + escapeVcard(fields.contactTitle));
      if (trim(fields.contactPhone)) lines.push('TEL;TYPE=CELL:' + trim(fields.contactPhone));
      if (trim(fields.contactEmail)) lines.push('EMAIL:' + trim(fields.contactEmail));
      if (trim(fields.contactUrl)) lines.push('URL:' + trim(fields.contactUrl));
      lines.push('END:VCARD');
      return { ok: true, text: lines.join('\n') };
    }
  };

  function payload(kind, fields) {
    var builder = PAYLOADS[kind] || PAYLOADS.text;
    return builder(fields || {}, {});
  }

  /* ---------------------------------------------------------------- *
   * Saved campaigns
   * ---------------------------------------------------------------- */

  var STORE_KEY = 'linkstudio.campaigns.v1';
  var MAX_SAVED = 12;

  function readSaved() {
    try {
      var raw = root.localStorage.getItem(STORE_KEY);
      if (!raw) return [];
      var list = JSON.parse(raw);
      return Array.isArray(list) ? list.filter(function (item) {
        return item && typeof item.url === 'string' && item.url;
      }).slice(0, MAX_SAVED) : [];
    } catch (e) {
      return [];
    }
  }

  function writeSaved(list) {
    try {
      root.localStorage.setItem(STORE_KEY, JSON.stringify(list.slice(0, MAX_SAVED)));
      return true;
    } catch (e) {
      return false;
    }
  }

  function saveCampaign(entry) {
    var url = trim(entry && entry.url);
    if (!url) return readSaved();
    var list = readSaved().filter(function (item) { return item.url !== url; });
    list.unshift({
      url: url,
      name: trim(entry.name) || guessName(url),
      at: new Date().toISOString()
    });
    writeSaved(list);
    return list;
  }

  function removeCampaign(url) {
    var list = readSaved().filter(function (item) { return item.url !== url; });
    writeSaved(list);
    return list;
  }

  function clearSaved() {
    writeSaved([]);
    return [];
  }

  function guessName(url) {
    var parsed = parseUrl(url);
    if (!parsed.ok) return url.slice(0, 40);
    var campaign = parsed.url.searchParams.get('utm_campaign');
    var source = parsed.url.searchParams.get('utm_source');
    var parts = [campaign, source].filter(Boolean);
    return parts.length ? parts.join(' · ') : parsed.url.hostname + parsed.url.pathname;
  }

  /* ---------------------------------------------------------------- *
   * Presets
   * ---------------------------------------------------------------- */

  var PRESETS = [
    {
      id: 'newsletter', label: 'Newsletter',
      values: { source: 'newsletter', medium: 'email', campaign: '', content: 'header_link' },
      note: 'medium=email keeps the visit in the Email channel.'
    },
    {
      id: 'paid-social', label: 'Paid social',
      values: { source: 'instagram', medium: 'paid_social', campaign: '', content: 'story' },
      note: 'paid_social is a custom medium; GA4 files it under Paid Social once the channel is set up.'
    },
    {
      id: 'organic-social', label: 'Organic post',
      values: { source: 'instagram', medium: 'social', campaign: '', content: 'bio_link' },
      note: 'medium=social lands in Organic Social.'
    },
    {
      id: 'google-ads', label: 'Google Ads',
      values: { source: 'google', medium: 'cpc', campaign: '', term: '', content: '' },
      note: 'Google Ads adds its own gclid; these tags keep the report readable next to it.'
    },
    {
      id: 'qr-poster', label: 'QR on a poster',
      values: { source: 'qrcode', medium: 'offline', campaign: '', content: 'poster_a3' },
      note: 'medium=offline keeps printed traffic out of Referral.'
    },
    {
      id: 'influencer', label: 'Influencer',
      values: { source: 'creator_name', medium: 'influencer', campaign: '', content: 'video_1' },
      note: 'One source per creator is the only way to compare them later.'
    },
    {
      id: 'affiliate', label: 'Affiliate',
      values: { source: 'partner_name', medium: 'affiliate', campaign: '' },
      note: 'medium=affiliate is a default GA4 channel.'
    }
  ];

  root.LinkCore = {
    FIELDS: FIELDS,
    PRESETS: PRESETS,
    build: build,
    normaliseDestination: normaliseDestination,
    encodeValue: encodeValue,
    channelGroup: channelGroup,
    byteLength: byteLength,
    payload: payload,
    payloadKinds: Object.keys(PAYLOADS),
    readSaved: readSaved,
    saveCampaign: saveCampaign,
    removeCampaign: removeCampaign,
    clearSaved: clearSaved,
    guessName: guessName,
    parseUrl: parseUrl
  };
})(window);
