/*!
 * contract-core.js — the document engine. No DOM, no storage: pure functions so
 * the same code runs in the browser and under the test runner.
 *
 * Exposes window.CCTCore (and module.exports when loaded in Node).
 *
 * Everything here is a template for ordinary commercial projects. It is not
 * legal advice, and the site says so on every page that shows a document.
 */
(function (root) {
  'use strict';

  var CURRENCIES = {
    USD: { symbol: '$', label: 'US dollar', code: 'USD' },
    EUR: { symbol: '€', label: 'Euro', code: 'EUR' },
    GBP: { symbol: '£', label: 'Pound sterling', code: 'GBP' },
    AUD: { symbol: 'A$', label: 'Australian dollar', code: 'AUD' },
    CAD: { symbol: 'CA$', label: 'Canadian dollar', code: 'CAD' },
    SGD: { symbol: 'S$', label: 'Singapore dollar', code: 'SGD' },
    INR: { symbol: '₹', label: 'Indian rupee', code: 'INR' }
  };

  var IP_MODES = {
    transfer: 'On payment in full',
    licence: 'Licensed, provider keeps ownership',
    workmade: 'Work made for hire (client owns on creation)'
  };

  var DISPUTES = {
    courts: 'the courts',
    arbitration: 'binding arbitration'
  };

  function currencySymbol(code) {
    var c = CURRENCIES[String(code || 'USD').toUpperCase()];
    return c ? c.symbol : '$';
  }

  function formatMoney(amount, code) {
    var n = Number(amount);
    if (!isFinite(n)) n = 0;
    var sign = n < 0 ? '-' : '';
    n = Math.abs(n);
    var parts = n.toFixed(2).split('.');
    var whole = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return sign + currencySymbol(code) + whole + '.' + parts[1];
  }

  function clampPct(pct) {
    var p = Number(pct);
    if (!isFinite(p)) p = 0;
    if (p < 0) p = 0;
    if (p > 100) p = 100;
    return Math.round(p * 100) / 100;
  }

  /** Deposit and balance, rounded to cents so they always add back to the fee. */
  function split(total, pct) {
    var t = Number(total) || 0;
    var p = clampPct(pct);
    var deposit = Math.round(t * p) / 100;
    deposit = Math.round(deposit * 100) / 100;
    var balance = Math.round((t - deposit) * 100) / 100;
    return { deposit: deposit, balance: balance, percent: p };
  }

  function clean(value, fallback) {
    var v = (value === null || value === undefined) ? '' : String(value).trim();
    return v || fallback;
  }

  function todayISO(offsetDays) {
    var d = new Date();
    if (offsetDays) d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  }

  function longDate(iso) {
    if (!iso) return '[date]';
    var d = new Date(iso + 'T00:00:00');
    if (isNaN(d.getTime())) return iso;
    var months = ['January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'];
    return d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear();
  }

  function defaults() {
    return {
      doc: 'contract',
      provider: {
        name: '',
        business: '',
        address: '',
        email: '',
        taxId: '',
        jurisdiction: ''
      },
      client: {
        company: '',
        contact: '',
        address: '',
        email: ''
      },
      project: {
        title: '',
        summary: '',
        startDate: todayISO(7),
        fee: 12000,
        currency: 'USD',
        depositPct: 50,
        paymentDays: 14,
        revisions: 2,
        revisionRate: 95,
        ipMode: 'transfer',
        terminationDays: 14,
        dispute: 'courts',
        law: ''
      },
      nda: {
        purpose: '',
        termYears: 3,
        direction: 'mutual'
      },
      paper: 'a4'
    };
  }

  function provider(state) {
    var p = (state && state.provider) || {};
    return {
      name: clean(p.name, '[your name]'),
      business: clean(p.business, clean(p.name, '[your business]')),
      address: clean(p.address, '[your address]'),
      email: clean(p.email, '[your email]'),
      taxId: clean(p.taxId, ''),
      jurisdiction: clean(p.jurisdiction, '')
    };
  }

  function client(state) {
    var c = (state && state.client) || {};
    return {
      company: clean(c.company, '[client company]'),
      contact: clean(c.contact, '[client contact]'),
      address: clean(c.address, '[client address]'),
      email: clean(c.email, '[client email]')
    };
  }

  function project(state) {
    var p = (state && state.project) || {};
    var d = defaults().project;
    return {
      title: clean(p.title, '[project title]'),
      summary: clean(p.summary, '[one sentence: what you will deliver and what changes for the client when it is done]'),
      startDate: clean(p.startDate, d.startDate),
      fee: isFinite(Number(p.fee)) ? Number(p.fee) : d.fee,
      currency: clean(p.currency, d.currency).toUpperCase(),
      depositPct: p.depositPct === undefined || p.depositPct === '' ? d.depositPct : clampPct(p.depositPct),
      paymentDays: isFinite(Number(p.paymentDays)) ? Number(p.paymentDays) : d.paymentDays,
      revisions: isFinite(Number(p.revisions)) ? Number(p.revisions) : d.revisions,
      revisionRate: isFinite(Number(p.revisionRate)) ? Number(p.revisionRate) : d.revisionRate,
      ipMode: IP_MODES[p.ipMode] ? p.ipMode : d.ipMode,
      terminationDays: isFinite(Number(p.terminationDays)) ? Number(p.terminationDays) : d.terminationDays,
      dispute: DISPUTES[p.dispute] ? p.dispute : d.dispute,
      law: clean(p.law, '[jurisdiction]')
    };
  }

  var WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

  /** 1–10 read better as words in a clause; anything larger stays a numeral. */
  function count(n, lower) {
    var w = WORDS[Number(n)];
    if (w === undefined) return String(n);
    return lower ? w.toLowerCase() : w;
  }

  function ipText(mode, p, c) {
    if (mode === 'licence') {
      return 'The Provider keeps ownership of all deliverables and grants ' + c.company +
        ' a perpetual, worldwide, non-exclusive licence to use, reproduce and display them for its own business purposes. ' +
        'The licence does not allow resale of the deliverables as a standalone product, and it ends if the licence fee is refunded.';
    }
    if (mode === 'workmade') {
      return 'The deliverables are works made for hire: ownership vests in ' + c.company + ' when each deliverable is created. ' +
        'Where local law does not allow that, ownership transfers on payment in full. The Provider keeps ownership of pre-existing ' +
        'tools, libraries, know-how and working files, and grants ' + c.company + ' a perpetual licence to use them as part of the deliverables.';
    }
    return 'Full ownership of the final deliverables transfers to ' + c.company + ' when the final invoice is paid in full. ' +
      'Until then the Provider retains all rights. The Provider keeps ownership of pre-existing tools, libraries, frameworks, ' +
      'know-how and working files, and grants ' + c.company + ' a perpetual licence to use them as part of the deliverables.';
  }

  function buildContract(state) {
    var p = provider(state);
    var c = client(state);
    var j = project(state);
    var money = function (v) { return formatMoney(v, j.currency); };
    var cut = split(j.fee, j.depositPct);

    var sections = [];

    sections.push({
      title: 'Parties',
      body: [
        { t: 'p', text: 'This agreement is made on ' + longDate(j.startDate) + ' between:' },
        { t: 'p', text: '(1) ' + p.business + ', of ' + p.address + ', email ' + p.email +
          (p.taxId ? ', tax ID ' + p.taxId : '') + ' (“Provider”); and' },
        { t: 'p', text: '(2) ' + c.company + ', of ' + c.address + ', attention ' + c.contact + ', email ' + c.email + ' (“Client”).' },
        { t: 'p', text: 'The Provider and the Client are each a “party” and together “the parties”.' }
      ]
    });

    sections.push({
      title: 'Services',
      body: [
        { t: 'p', text: 'The Provider will provide the following services (“Services”) for the project “' + j.title + '”:' },
        { t: 'p', text: j.summary },
        { t: 'p', text: 'The Services are provided with reasonable skill and care by a competent professional. Any statement of work, quote or change order signed by both parties forms part of this agreement; if those documents conflict, the most recent signed document prevails on the point of conflict.' }
      ]
    });

    sections.push({
      title: 'Deliverables and schedule',
      body: [
        { t: 'p', text: 'Work starts on ' + longDate(j.startDate) + ', subject to receipt of the deposit in clause 4. ' +
          'Each deliverable is complete when it meets the acceptance criteria agreed in writing for it. If no criteria are recorded, ' +
          'a deliverable is complete when it is delivered and the Client has had five business days to request corrections that are ' +
          'within the agreed scope.' },
        { t: 'p', text: 'Dates assume that the Client provides content, access, decisions and feedback within three business days of being asked. ' +
          'If they arrive later, the schedule moves by at least the same number of days.' }
      ]
    });

    sections.push({
      title: 'Fees and payment',
      body: [
        { t: 'p', text: 'The fee for the Services is ' + money(j.fee) + ', excluding tax and third-party costs unless stated otherwise.' },
        { t: 'p', text: 'A non-refundable deposit of ' + count(cut.percent) + ' % (' + money(cut.deposit) + ') is due on signature. ' +
          'The balance of ' + money(cut.balance) + ' is due on delivery of the final deliverables and before transfer of ownership under clause 7.' },
        { t: 'p', text: 'Invoices are payable within ' + count(j.paymentDays, true) + ' days of the invoice date by bank transfer to the account shown on the invoice. ' +
          'The Client is responsible for any withholding tax in its own jurisdiction and will provide evidence of any withholding on request.' },
        { t: 'p', text: 'Overdue amounts carry interest of 1.5 % per month from the due date until payment. If an invoice is 14 days overdue, ' +
          'the Provider may suspend work and the schedule moves by the length of the suspension.' }
      ]
    });

    sections.push({
      title: 'Expenses',
      body: [
        { t: 'p', text: 'Third-party costs such as stock licences, fonts, plugins or travel are billed at cost with receipts, or pre-approved in writing. ' +
          'Recurring costs such as hosting, domains and subscriptions are paid by the Client directly.' }
      ]
    });

    sections.push({
      title: 'Revisions and change control',
      body: [
        { t: 'p', text: count(j.revisions) + ' rounds of revisions are included per deliverable. A round is one consolidated set of feedback delivered in writing. ' +
          'Further rounds, and changes to an approved direction, are billed at ' + money(j.revisionRate) + ' per hour and scheduled after the current milestone.' },
        { t: 'p', text: 'Any change to the deliverables, the schedule or the assumptions in this agreement is a change order. A change order states the scope of the change, ' +
          'its fee and its effect on the schedule, and is signed by both parties. Work on a change starts only after the change order is signed; until then the Provider ' +
          'continues with the agreed scope.' }
      ]
    });

    sections.push({
      title: 'Intellectual property',
      body: [
        { t: 'p', text: ipText(j.ipMode, p, c) },
        { t: 'p', text: 'Third-party assets such as photographs, fonts, icons and code libraries are licensed to the Client under their suppliers’ terms, and the Client is ' +
          'responsible for any licence fees that fall due after handover. The Client warrants that any material it supplies may be used for the project.' }
      ]
    });

    sections.push({
      title: 'Confidentiality',
      body: [
        { t: 'p', text: 'Each party keeps the other’s non-public information confidential, uses it only to perform this agreement, and returns or deletes it on request. ' +
          'This obligation survives the end of the agreement for three years and does not apply to information that is public, already known to the receiving party, ' +
          'independently developed, or required to be disclosed by law.' }
      ]
    });

    sections.push({
      title: 'Independent contractor',
      body: [
        { t: 'p', text: 'The Provider is an independent contractor, not an employee, partner or agent of the Client. The Provider is responsible for its own taxes, ' +
          'insurance and equipment, and may work for other clients. Nothing in this agreement creates an employment relationship.' }
      ]
    });

    sections.push({
      title: 'Term and termination',
      body: [
        { t: 'p', text: 'This agreement starts on the date above and continues until the deliverables are accepted and paid for, unless terminated earlier.' },
        { t: 'p', text: 'Either party may terminate with ' + count(j.terminationDays, true) + ' days’ written notice. If the Client terminates, the deposit is not refunded and work ' +
          'completed to the date of termination is invoiced at the rates in this agreement, including third-party costs already committed. If the Provider terminates without ' +
          'cause, work not delivered is refunded pro rata and work in progress is handed over.' },
        { t: 'p', text: 'Either party may terminate immediately if the other commits a material breach and does not remedy it within 10 business days of written notice.' }
      ]
    });

    sections.push({
      title: 'Portfolio and publicity',
      body: [
        { t: 'p', text: 'The Provider may describe and display the work in its portfolio, case studies and social profiles unless the Client asks otherwise in writing ' +
          'before the project starts. Neither party will issue a press release naming the other without written consent.' }
      ]
    });

    sections.push({
      title: 'Warranty and liability',
      body: [
        { t: 'p', text: 'The Provider warrants that the deliverables are its original work, or that it has the right to use the material in them, and that they will ' +
          'substantially conform to the agreed scope for 30 days after delivery. If they do not, the Provider will correct them at no charge.' },
        { t: 'p', text: 'Except for that warranty, the deliverables are provided without further warranty. Neither party is liable for indirect or consequential loss, ' +
          'and each party’s total liability under this agreement is limited to the fee paid or payable under it. Nothing in this clause limits liability for fraud, ' +
          'death or personal injury, or anything else that cannot be limited by law.' }
      ]
    });

    sections.push({
      title: 'Governing law and disputes',
      body: [
        { t: 'p', text: 'This agreement is governed by the laws of ' + j.law + '. The parties will first try to resolve any dispute by discussion in good faith for 21 days. ' +
          'If that fails, the dispute will be decided by ' + DISPUTES[j.dispute] + ' in ' + j.law + '.' }
      ]
    });

    sections.push({
      title: 'General',
      body: [
        { t: 'p', text: 'This agreement, together with any signed statement of work, quote or change order, is the entire agreement between the parties and replaces ' +
          'earlier discussions. Amendments must be in writing and signed by both parties. Notices may be given by email to the addresses above. Neither party may assign ' +
          'this agreement without the other’s written consent. If a provision is unenforceable, the rest stays in force. The agreement may be signed in counterparts, ' +
          'including by electronic signature.' }
      ]
    });

    var meta = {
      docLabel: 'FREELANCE SERVICES AGREEMENT',
      title: j.title,
      subtitle: p.business + ' and ' + c.company,
      reference: 'Agreement · ' + longDate(j.startDate),
      fee: money(j.fee),
      deposit: money(cut.deposit),
      balance: money(cut.balance),
      currency: j.currency,
      paper: (state && state.paper) || 'a4'
    };

    return {
      kind: 'contract',
      title: 'Freelance Services Agreement',
      meta: meta,
      sections: sections,
      signature: {
        left: { role: 'Provider', name: p.business, lines: ['Name:', 'Title:', 'Signature:', 'Date:'] },
        right: { role: 'Client', name: c.company, lines: ['Name:', 'Title:', 'Signature:', 'Date:'] }
      }
    };
  }

  function buildNda(state) {
    var p = provider(state);
    var c = client(state);
    var nda = (state && state.nda) || {};
    var purpose = clean(nda.purpose, '[the purpose: what you will discuss, e.g. evaluating a website redesign project]');
    var years = isFinite(Number(nda.termYears)) ? Number(nda.termYears) : 3;
    var law = project(state).law;
    var direction = nda.direction === 'provider-receives' || nda.direction === 'client-receives' ? nda.direction : 'mutual';

    var partyA = p.business + ', of ' + p.address + ', email ' + p.email;
    var partyB = c.company + ', of ' + c.address + ', attention ' + c.contact + ', email ' + c.email;

    var receiving = direction === 'mutual'
      ? 'Each party may receive Confidential Information from the other, and each party is a “Receiving Party” when it does.'
      : (direction === 'provider-receives'
        ? 'The Provider may receive Confidential Information from the Client, and the Provider is the “Receiving Party”.'
        : 'The Client may receive Confidential Information from the Provider, and the Client is the “Receiving Party”.');

    var sections = [
      {
        title: 'Parties',
        body: [
          { t: 'p', text: 'This confidentiality agreement is made on ' + longDate(todayISO(0)) + ' between:' },
          { t: 'p', text: '(1) ' + partyA + ' (“Provider”); and' },
          { t: 'p', text: '(2) ' + partyB + ' (“Client”).' },
          { t: 'p', text: receiving }
        ]
      },
      {
        title: 'Purpose',
        body: [
          { t: 'p', text: 'The parties wish to exchange information for the purpose of ' + purpose + ' (“Purpose”). ' +
            'They may not use the information for any other purpose without written consent.' }
        ]
      },
      {
        title: 'Confidential information',
        body: [
          { t: 'p', text: '“Confidential Information” means any non-public information disclosed by one party to the other in connection with the Purpose, whether written, ' +
            'oral, visual or electronic, including business plans, pricing, customer and supplier data, product designs, source code, financial information and the ' +
            'existence and content of the parties’ discussions.' }
        ]
      },
      {
        title: 'Exclusions',
        body: [
          { t: 'p', text: 'Confidential Information does not include information that: (a) is or becomes public without breach of this agreement; (b) the Receiving Party ' +
            'already knew without a duty of confidence; (c) the Receiving Party develops independently without using the disclosed information; or (d) is lawfully received ' +
            'from a third party without a duty of confidence.' }
        ]
      },
      {
        title: 'Obligations',
        body: [
          { t: 'p', text: 'The Receiving Party will: (a) use the Confidential Information only for the Purpose; (b) protect it with at least the care it uses for its own ' +
            'confidential information, and no less than reasonable care; (c) disclose it only to employees, contractors and professional advisers who need it for the Purpose ' +
            'and who are bound by equivalent obligations; and (d) not copy it except as necessary for the Purpose.' }
        ]
      },
      {
        title: 'Disclosure required by law',
        body: [
          { t: 'p', text: 'If the Receiving Party is required by law, regulation or court order to disclose Confidential Information, it may do so, provided it gives the ' +
            'disclosing party prompt notice where lawful and limits the disclosure to what is required.' }
        ]
      },
      {
        title: 'Term',
        body: [
          { t: 'p', text: 'This agreement starts on the date above. The confidentiality obligations continue for ' + years + ' years from the date of each disclosure, ' +
            'and indefinitely for trade secrets for as long as they remain trade secrets.' }
        ]
      },
      {
        title: 'Return or destruction',
        body: [
          { t: 'p', text: 'On written request or when the Purpose ends, the Receiving Party will return or destroy the Confidential Information and confirm in writing that it has done so. ' +
            'It may keep one copy where required by law or by its own compliance rules, subject to the same obligations.' }
        ]
      },
      {
        title: 'No licence, no obligation',
        body: [
          { t: 'p', text: 'All Confidential Information remains the property of the disclosing party. Nothing in this agreement grants a licence, transfer or other right ' +
            'beyond what is needed for the Purpose, or obliges either party to enter into any further agreement or transaction.' }
        ]
      },
      {
        title: 'Remedies',
        body: [
          { t: 'p', text: 'The parties agree that damages may not be an adequate remedy for breach of this agreement and that the disclosing party may seek injunctive relief ' +
            'in addition to any other remedy. These obligations are in addition to any duty of confidence at law.' }
        ]
      },
      {
        title: 'Governing law',
        body: [
          { t: 'p', text: 'This agreement is governed by the laws of ' + law + ', and the courts of ' + law + ' have exclusive jurisdiction over any dispute.' }
        ]
      },
      {
        title: 'General',
        body: [
          { t: 'p', text: 'This agreement is the entire agreement on confidentiality between the parties and replaces earlier discussions on that subject. Amendments must be ' +
            'in writing and signed by both parties. If a provision is unenforceable, the rest stays in force. The agreement may be signed in counterparts, including by ' +
            'electronic signature.' }
        ]
      }
    ];

    return {
      kind: 'nda',
      title: 'Mutual Non-Disclosure Agreement',
      meta: {
        docLabel: direction === 'mutual' ? 'MUTUAL NON-DISCLOSURE AGREEMENT' : 'NON-DISCLOSURE AGREEMENT',
        title: 'Confidentiality · ' + (direction === 'mutual' ? 'mutual' : 'one-way'),
        subtitle: p.business + ' and ' + c.company,
        reference: longDate(todayISO(0)),
        paper: (state && state.paper) || 'a4'
      },
      sections: sections,
      signature: {
        left: { role: 'Provider', name: p.business, lines: ['Name:', 'Title:', 'Signature:', 'Date:'] },
        right: { role: 'Client', name: c.company, lines: ['Name:', 'Title:', 'Signature:', 'Date:'] }
      }
    };
  }

  function build(state) {
    return (state && state.doc === 'nda') ? buildNda(state) : buildContract(state);
  }

  function plainText(doc, state) {
    var out = [];
    out.push(doc.meta.docLabel);
    out.push('');
    if (doc.kind === 'contract') {
      out.push(doc.meta.title);
      out.push(doc.meta.subtitle);
      out.push('Fee: ' + doc.meta.fee + ' · Deposit ' + doc.meta.deposit + ' · Balance ' + doc.meta.balance);
      out.push('');
    } else {
      out.push(doc.meta.title);
      out.push(doc.meta.subtitle);
      out.push('');
    }
    doc.sections.forEach(function (section, i) {
      out.push((i + 1) + '. ' + section.title.toUpperCase());
      section.body.forEach(function (block) { out.push(block.text); out.push(''); });
    });
    out.push('SIGNATURES');
    out.push('');
    out.push(doc.signature.left.role + ': ' + doc.signature.left.name);
    out.push('Name: ______________________  Signature: ______________________  Date: ____________');
    out.push('');
    out.push(doc.signature.right.role + ': ' + doc.signature.right.name);
    out.push('Name: ______________________  Signature: ______________________  Date: ____________');
    out.push('');
    out.push('Template generated with the Freelance Contract & NDA Generator. Not legal advice.');
    return out.join('\n');
  }

  function warnings(state) {
    var out = [];
    var p = provider(state);
    var c = client(state);
    var j = project(state);
    if (p.name === '[your name]') out.push('Add your name and business so the agreement names the right party.');
    if (c.company === '[client company]') out.push('Add the client company and its contact before you send this.');
    if (j.title === '[project title]' && state.doc !== 'nda') out.push('Give the project a title — it appears in the Services clause.');
    if (j.fee <= 0 && state.doc !== 'nda') out.push('Set the fee: the deposit and balance are calculated from it.');
    if (j.law === '[jurisdiction]') out.push('Name the governing law — “the laws of [jurisdiction]” is not enforceable wording.');
    return out;
  }

  var API = {
    CURRENCIES: CURRENCIES,
    IP_MODES: IP_MODES,
    DISPUTES: DISPUTES,
    currencySymbol: currencySymbol,
    formatMoney: formatMoney,
    split: split,
    longDate: longDate,
    todayISO: todayISO,
    defaults: defaults,
    buildContract: buildContract,
    buildNda: buildNda,
    build: build,
    plainText: plainText,
    warnings: warnings,
    project: project
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.CCTCore = API;
})(typeof window !== 'undefined' ? window : this);
