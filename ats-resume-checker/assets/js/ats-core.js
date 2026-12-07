/*!
 * ats-core.js — the checking engine behind Resume Lens.
 *
 * Everything here is pure text analysis: no DOM, no network, no storage.
 * The tests drive these functions directly (tools/test_core.py), and the page
 * calls ATS.analyze() with the two pasted documents.
 *
 * The report is deliberately not a single magic number. It separates what the
 * screening software can measure (keyword coverage, section headings, dates,
 * contact block) from what a recruiter reads (quantified bullets, weak verbs),
 * and every warning names the evidence it found in the text.
 */
(function (root) {
  'use strict';

  /* ------------------------------------------------------------------ *
   * 1. Vocabulary
   *
   * A curated list of canonical terms and the ways the same skill is written
   * on a job ad. Matching is bounded by word edges, so "sql" does not match
   * "mysql"; separators inside a term are flexible ("power bi" / "power-bi").
   * ------------------------------------------------------------------ */
  var LEXICON = [
    // Software and data
    { t: 'JavaScript', a: ['javascript', 'java script', 'js', 'ecmascript'] },
    { t: 'TypeScript', a: ['typescript', 'type script', 'ts'] },
    { t: 'Python', a: ['python'] },
    { t: 'Java', a: ['java'] },
    { t: 'C#', a: ['c#', 'c sharp', 'csharp'] },
    { t: 'C++', a: ['c++', 'cpp'] },
    { t: 'Go', a: ['golang', 'go lang'] },
    { t: 'Ruby', a: ['ruby'] },
    { t: 'PHP', a: ['php'] },
    { t: 'Swift', a: ['swift'] },
    { t: 'Kotlin', a: ['kotlin'] },
    { t: 'SQL', a: ['sql'] },
    { t: 'MySQL', a: ['mysql'] },
    { t: 'PostgreSQL', a: ['postgresql', 'postgres', 'psql'] },
    { t: 'SQL Server', a: ['sql server', 'mssql', 't-sql', 'tsql'] },
    { t: 'MongoDB', a: ['mongodb', 'mongo'] },
    { t: 'Redis', a: ['redis'] },
    { t: 'Oracle', a: ['oracle'] },
    { t: 'SAP', a: ['sap'] },
    { t: 'Salesforce', a: ['salesforce'] },
    { t: 'HubSpot', a: ['hubspot'] },
    { t: 'Workday', a: ['workday'] },
    { t: 'NetSuite', a: ['netsuite'] },
    { t: 'QuickBooks', a: ['quickbooks'] },
    { t: 'Excel', a: ['excel', 'microsoft excel', 'ms excel', 'spreadsheet', 'spreadsheets'] },
    { t: 'PowerPoint', a: ['powerpoint', 'power point'] },
    { t: 'Outlook', a: ['outlook'] },
    { t: 'Power BI', a: ['power bi', 'powerbi'] },
    { t: 'Tableau', a: ['tableau'] },
    { t: 'Looker', a: ['looker', 'looker studio', 'data studio'] },
    { t: 'Google Analytics', a: ['google analytics', 'ga4', 'universal analytics'] },
    { t: 'Google Ads', a: ['google ads', 'adwords', 'google adwords'] },
    { t: 'Meta Ads', a: ['meta ads', 'facebook ads', 'fb ads', 'instagram ads'] },
    { t: 'LinkedIn Ads', a: ['linkedin ads', 'linkedin advertising'] },
    { t: 'Demand generation', a: ['demand generation', 'demand gen'] },
    { t: 'Product-led growth', a: ['product-led growth', 'product led growth', 'plg'] },
    { t: 'Webinars', a: ['webinars', 'webinar'] },
    { t: 'Case studies', a: ['case studies', 'case study'] },
    { t: 'SEO', a: ['seo', 'search engine optimization', 'search engine optimisation'] },
    { t: 'SEM', a: ['sem', 'search engine marketing'] },
    { t: 'PPC', a: ['ppc', 'pay per click', 'paid search'] },
    { t: 'A/B testing', a: ['a/b testing', 'ab testing', 'split testing'] },
    { t: 'Data analysis', a: ['data analysis', 'data analytics', 'analytics'] },
    { t: 'Data visualization', a: ['data visualization', 'data visualisation', 'dashboards', 'dashboarding'] },
    { t: 'Statistics', a: ['statistics', 'statistical', 'statistically'] },
    { t: 'Machine learning', a: ['machine learning', 'ml models', 'predictive modeling'] },
    { t: 'PyTorch', a: ['pytorch'] },
    { t: 'TensorFlow', a: ['tensorflow'] },
    { t: 'NLP', a: ['nlp', 'natural language processing'] },
    { t: 'Pandas', a: ['pandas'] },
    { t: 'NumPy', a: ['numpy'] },
    { t: 'R', a: ['r programming', 'rstudio'] },
    { t: 'ETL', a: ['etl', 'extract transform load', 'data pipeline', 'data pipelines'] },
    { t: 'REST API', a: ['rest api', 'restful', 'rest apis'] },
    { t: 'GraphQL', a: ['graphql'] },
    { t: 'API integration', a: ['api integration', 'api integrations', 'integrations'] },
    { t: 'Docker', a: ['docker', 'containerization', 'containerisation'] },
    { t: 'Kubernetes', a: ['kubernetes', 'k8s'] },
    { t: 'AWS', a: ['aws', 'amazon web services'] },
    { t: 'Azure', a: ['azure', 'microsoft azure'] },
    { t: 'Google Cloud', a: ['google cloud', 'gcp'] },
    { t: 'Terraform', a: ['terraform'] },
    { t: 'CI/CD', a: ['ci/cd', 'cicd', 'continuous integration', 'continuous delivery'] },
    { t: 'Git', a: ['git', 'github', 'gitlab', 'version control'] },
    { t: 'Linux', a: ['linux', 'unix'] },
    { t: 'Bash', a: ['bash', 'shell scripting'] },
    { t: 'HTML', a: ['html', 'html5'] },
    { t: 'CSS', a: ['css', 'css3'] },
    { t: 'React', a: ['react', 'react.js', 'reactjs'] },
    { t: 'Angular', a: ['angular', 'angularjs'] },
    { t: 'Vue', a: ['vue', 'vue.js', 'vuejs'] },
    { t: 'Node.js', a: ['node.js', 'nodejs', 'node js'] },
    { t: 'Django', a: ['django'] },
    { t: 'Flask', a: ['flask'] },
    { t: 'Spring', a: ['spring boot', 'spring framework'] },
    { t: 'Laravel', a: ['laravel'] },
    { t: 'React Native', a: ['react native'] },
    { t: 'Flutter', a: ['flutter'] },
    { t: 'Jira', a: ['jira'] },
    { t: 'Confluence', a: ['confluence'] },
    { t: 'Figma', a: ['figma'] },
    { t: 'Sketch', a: ['sketch app'] },
    { t: 'Adobe XD', a: ['adobe xd'] },
    { t: 'Photoshop', a: ['photoshop', 'adobe photoshop'] },
    { t: 'Illustrator', a: ['illustrator', 'adobe illustrator'] },
    { t: 'InDesign', a: ['indesign', 'adobe indesign'] },
    { t: 'Canva', a: ['canva'] },
    { t: 'Premiere Pro', a: ['premiere pro', 'premiere'] },
    { t: 'After Effects', a: ['after effects'] },
    { t: 'UI design', a: ['ui design', 'user interface design', 'interface design'] },
    { t: 'UX design', a: ['ux design', 'user experience design', 'ux'] },
    { t: 'User research', a: ['user research', 'ux research', 'usability testing'] },
    { t: 'Wireframing', a: ['wireframing', 'wireframes', 'mockups'] },
    { t: 'Prototyping', a: ['prototyping', 'prototypes'] },
    { t: 'Design system', a: ['design system', 'design systems', 'component library'] },
    { t: 'Accessibility', a: ['accessibility', 'wcag', 'a11y', 'section 508'] },
    { t: 'Unit testing', a: ['unit testing', 'unit tests', 'jest', 'pytest', 'junit'] },
    { t: 'Selenium', a: ['selenium'] },
    { t: 'Cypress', a: ['cypress'] },
    { t: 'Postman', a: ['postman'] },
    { t: 'Agile', a: ['agile', 'agile methodology'] },
    { t: 'Scrum', a: ['scrum', 'scrum master'] },
    { t: 'Kanban', a: ['kanban'] },
    { t: 'Project management', a: ['project management', 'project manager'] },
    { t: 'Stakeholder management', a: ['stakeholder management', 'stakeholders', 'stakeholder'] },
    { t: 'Product management', a: ['product management', 'product manager', 'product owner'] },
    { t: 'Roadmap', a: ['roadmap', 'roadmaps', 'product roadmap'] },
    { t: 'Requirements gathering', a: ['requirements gathering', 'requirements analysis', 'business requirements'] },
    { t: 'Process improvement', a: ['process improvement', 'continuous improvement', 'process optimization', 'process optimisation'] },
    { t: 'Change management', a: ['change management'] },
    { t: 'Vendor management', a: ['vendor management', 'vendors'] },
    { t: 'Contract negotiation', a: ['contract negotiation', 'contract negotiations', 'negotiate contracts'] },
    { t: 'Negotiation', a: ['negotiation', 'negotiating', 'negotiate'] },
    { t: 'KPIs', a: ['kpi', 'kpis', 'key performance indicator', 'key performance indicators'] },
    { t: 'OKRs', a: ['okr', 'okrs', 'objectives and key results'] },
    { t: 'CRM', a: ['crm', 'customer relationship management'] },
    { t: 'Lead generation', a: ['lead generation', 'lead gen', 'prospecting'] },
    { t: 'Pipeline management', a: ['pipeline management', 'sales pipeline', 'pipeline'] },
    { t: 'Cold calling', a: ['cold calling', 'cold call cold calls', 'cold outreach'] },
    { t: 'Account management', a: ['account management', 'key accounts', 'account manager'] },
    { t: 'Upselling', a: ['upselling', 'upsell', 'cross-selling', 'cross selling'] },
    { t: 'Customer service', a: ['customer service', 'customer support', 'client support'] },
    { t: 'Zendesk', a: ['zendesk'] },
    { t: 'Intercom', a: ['intercom'] },
    { t: 'Content marketing', a: ['content marketing', 'content strategy', 'content creation'] },
    { t: 'Copywriting', a: ['copywriting', 'copywriter', 'copy writing'] },
    { t: 'Email marketing', a: ['email marketing', 'email campaigns', 'newsletter', 'mailchimp', 'klaviyo'] },
    { t: 'Social media', a: ['social media', 'social channels', 'instagram', 'linkedin posts'] },
    { t: 'Video editing', a: ['video editing', 'video production'] },
    { t: 'Photography', a: ['photography', 'photo editing'] },
    { t: 'E-commerce', a: ['e-commerce', 'ecommerce', 'online store', 'shopify', 'woocommerce'] },
    { t: 'Stripe', a: ['stripe'] },
    { t: 'PayPal', a: ['paypal'] },
    { t: 'B2B', a: ['b2b', 'business to business'] },
    { t: 'B2C', a: ['b2c', 'business to consumer'] },
    { t: 'SaaS', a: ['saas', 'software as a service'] },
    // Finance and accounting
    { t: 'Bookkeeping', a: ['bookkeeping', 'bookkeeper', 'books'] },
    { t: 'Accounts payable', a: ['accounts payable', 'ap', 'payables'] },
    { t: 'Accounts receivable', a: ['accounts receivable', 'ar', 'receivables'] },
    { t: 'Payroll', a: ['payroll', 'payroll processing'] },
    { t: 'GAAP', a: ['gaap', 'us gaap'] },
    { t: 'IFRS', a: ['ifrs'] },
    { t: 'Financial modeling', a: ['financial modeling', 'financial modelling', 'financial models'] },
    { t: 'Forecasting', a: ['forecasting', 'forecast', 'forecasts'] },
    { t: 'Budgeting', a: ['budgeting', 'budget', 'budgets'] },
    { t: 'Variance analysis', a: ['variance analysis', 'variance reporting', 'variances'] },
    { t: 'Reconciliation', a: ['reconciliation', 'reconciliations', 'reconcile'] },
    { t: 'Audit', a: ['audit', 'audits', 'auditing'] },
    { t: 'Tax', a: ['tax', 'taxation', 'tax compliance'] },
    { t: 'Month-end close', a: ['month-end close', 'month end close', 'monthly close', 'closing the books'] },
    { t: 'P&L', a: ['p&l', 'profit and loss', 'income statement'] },
    { t: 'Cost accounting', a: ['cost accounting', 'standard costing'] },
    { t: 'Internal controls', a: ['internal controls', 'internal control'] },
    // Operations, supply chain, manufacturing
    { t: 'Supply chain', a: ['supply chain'] },
    { t: 'Inventory management', a: ['inventory management', 'inventory control', 'stock control'] },
    { t: 'Procurement', a: ['procurement', 'purchasing'] },
    { t: 'Logistics', a: ['logistics', 'freight', 'shipping'] },
    { t: 'Warehouse', a: ['warehouse', 'warehousing', 'distribution center'] },
    { t: 'Lean', a: ['lean', 'lean manufacturing', 'lean principles'] },
    { t: 'Six Sigma', a: ['six sigma', '6 sigma'] },
    { t: 'ISO 9001', a: ['iso 9001', 'iso9001'] },
    { t: 'ISO 14001', a: ['iso 14001'] },
    { t: 'OSHA', a: ['osha', 'safety regulations', 'ehs'] },
    { t: 'HACCP', a: ['haccp'] },
    { t: 'GMP', a: ['gmp', 'good manufacturing practice'] },
    { t: 'Quality assurance', a: ['quality assurance', 'qa'] },
    { t: 'Quality control', a: ['quality control', 'qc', 'inspection'] },
    { t: 'CNC', a: ['cnc', 'cnc machining'] },
    { t: 'Welding', a: ['welding', 'welder'] },
    { t: 'PLC', a: ['plc', 'programmable logic controller', 'plc programming'] },
    { t: 'Electrical', a: ['electrical', 'electrician', 'wiring'] },
    { t: 'HVAC', a: ['hvac', 'heating ventilation'] },
    { t: 'Preventive maintenance', a: ['preventive maintenance', 'preventative maintenance', 'pm schedule'] },
    { t: 'Maintenance', a: ['maintenance', 'repairs', 'troubleshooting'] },
    { t: 'AutoCAD', a: ['autocad', 'auto cad'] },
    { t: 'SolidWorks', a: ['solidworks', 'solid works'] },
    { t: 'CAD', a: ['cad', 'computer-aided design'] },
    { t: 'ERP', a: ['erp', 'enterprise resource planning'] },
    { t: 'MRP', a: ['mrp', 'material requirements planning'] },
    { t: 'Production planning', a: ['production planning', 'production scheduling', 'scheduling'] },
    { t: 'Manufacturing', a: ['manufacturing', 'production floor', 'assembly'] },
    { t: 'Forklift', a: ['forklift', 'forklift operation'] },
    { t: 'Forklift certification', a: ['forklift certification', 'forklift license', 'forklift licence'] },
    // Healthcare
    { t: 'Patient care', a: ['patient care', 'direct patient care'] },
    { t: 'EHR', a: ['ehr', 'emr', 'electronic health records', 'electronic medical records'] },
    { t: 'Epic', a: ['epic systems', 'epic ehr'] },
    { t: 'HIPAA', a: ['hipaa'] },
    { t: 'Phlebotomy', a: ['phlebotomy', 'blood draw', 'venipuncture'] },
    { t: 'Triage', a: ['triage'] },
    { t: 'Medication administration', a: ['medication administration', 'medication management'] },
    { t: 'Vital signs', a: ['vital signs', 'vitals'] },
    { t: 'CPR', a: ['cpr', 'bls', 'basic life support'] },
    { t: 'Infection control', a: ['infection control', 'sterile technique'] },
    { t: 'Clinical documentation', a: ['clinical documentation', 'charting'] },
    // Education and office
    { t: 'Curriculum', a: ['curriculum', 'curricula'] },
    { t: 'Lesson planning', a: ['lesson planning', 'lesson plans'] },
    { t: 'Classroom management', a: ['classroom management'] },
    { t: 'IEP', a: ['iep', 'individualized education program'] },
    { t: 'Microsoft Office', a: ['microsoft office', 'ms office', 'office 365', 'microsoft 365'] },
    { t: 'Google Workspace', a: ['google workspace', 'g suite', 'google sheets', 'google docs'] },
    { t: 'Data entry', a: ['data entry', 'data processing'] },
    { t: 'Scheduling', a: ['scheduling', 'calendar management'] },
    { t: 'Administrative support', a: ['administrative support', 'admin support', 'office administration'] },
    { t: 'Event planning', a: ['event planning', 'event management'] },
    { t: 'Documentation', a: ['documentation', 'technical writing', 'sop', 'sops'] },
    { t: 'Training', a: ['training', 'onboarding', 'staff training'] },
    { t: 'Compliance', a: ['compliance', 'regulatory compliance'] },
    { t: 'Budget management', a: ['budget management', 'budget ownership'] },
    // Languages
    { t: 'English', a: ['english'] },
    { t: 'Korean', a: ['korean'] },
    { t: 'Spanish', a: ['spanish'] },
    { t: 'Japanese', a: ['japanese'] },
    { t: 'Mandarin', a: ['mandarin', 'chinese'] },
    { t: 'French', a: ['french'] },
    { t: 'German', a: ['german'] }
  ];

  /* Words that carry no keyword value on their own. Kept broad on purpose:
     a job ad is mostly these, and leaving them in would bury the real terms. */
  var STOPWORDS = ('a about above after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each ' +
    'few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just me more most my myself no nor not now of off on once only or ' +
    'other our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very ' +
    'was we were what when where which while who whom why will with would you your yours yourself yourselves ' +
    'ability able across additional additionally advantage advantages all also always among amount another anyone anything apply applicant applicants application applications area areas ' +
    'available background base benefits best bonus bringing business candidate candidates company competitive culture daily day days degree deliver demonstrated department desired ' +
    'detail develop different driven duties employee employer employment ensure environment equal equivalent etc excellent experience experienced field flexible following full ' +
    'good great growth handle hands help high highly hire including inclusive individual insurance job join knowledge level like looking lot love make making many may minimum must need ' +
    'needed new nice offer office one opportunity opportunities others package paid part passion people per perform plus position positions preferred previous provide provided ' +
    'qualification qualifications qualified quarter range related relevant require required requirement requirements responsibilities responsibility results right role roles salary ' +
    'seeking senior set skill skills solid someone strong successful support taking team teams technical technologies thing three time top two type understanding upon used using ' +
    'various want wanting week weeks well whether within work working works world year years you your years ' +
    'company description overview responsibilities youll youre were we are ' +
    'benefits perks salary compensation equal opportunity employer diversity inclusion apply button ' +
    'monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december').split(/\s+/);

  var STOP = {};
  STOPWORDS.forEach(function (w) { if (w) STOP[w] = true; });

  /* Business words that appear in every job ad and therefore identify nothing.
     Free terms (the words the ad repeats, outside the curated list) are filtered
     through this, so "product" or "reporting" never reaches the report as if it
     were a requirement. Curated terms such as "Content marketing" are unaffected
     because they are extracted from LEXICON, not from raw frequency. */
  var GENERIC = {};
  ('product products project projects programme programs program team teams team member customer customers client clients user users stakeholder stakeholders ' +
    'market markets business businesses company companies industry industries service services platform platforms tool tools system systems process processes ' +
    'solution solutions role roles position positions job jobs work working workforce time times year years month months week weeks day days quarter quarters ' +
    'people person manager managers management director directors owner owners partner partners office offices remote hybrid salary benefits perk perks ' +
    'application applications applicant interview interviews candidate candidates hire hiring start starting join joining ' +
    'cost costs price prices pricing budget budgets plan plans planning report reports reporting review reviews ' +
    'campaign campaigns marketing sales brand brands social media channel channels audience audiences strategy strategic ' +
    'value values result results metric metrics goal goals target targets performance quality ' +
    'support training documentation communication communications written verbal excellent strong ability abilities skill skills knowledge understanding familiarity comfortable ' +
    'comparable least plus preferred required relate related relevant similar various multiple different new current previous proven demonstrated hands-on ' +
    'minimum maximum above below over more less than within across including include includes including ' +
    'write writing written build building built plan planning run running own owning manage managing create creating develop developing delivery deliver delivering ' +
    'drive driving lead leading help helping ensure ensuring maintain maintaining present presenting coordinate coordinating collaborate collaborating ' +
    'communicate communicating identify identifying analyze analyse analyzing analysing improve improving increase increasing reduce reducing track tracking ' +
    'measure measuring monitor monitoring optimize optimise optimizing optimising produce producing provide providing handle handling prepare preparing ' +
    'conduct conducting assist assisting participate participating execute executing implement implementing launch launching test testing ' +
    'level levels area areas part parts end side kind type types lot number numbers case cases point points place places world life ' +
    'hand hands head heads eye home line lines group groups member members detail details day-to-day ' +
    'analytical quantitative organizational organisational interpersonal problem solving thinking mindset attitude passion ' +
    'weekly monthly daily annual quarterly global local regional national international ' +
    'fast fast-paced paced dynamic exciting great good best high low large small big ' +
    'apply application click button link below above here ads email linkedin instagram facebook twitter tiktok youtube ').split(/\s+/).forEach(function (w) { if (w) GENERIC[w] = true; });

  /* Heads of a two-word phrase that make the phrase generic even when the first
     word is specific: "marketing team", "campaign performance". */
  var GENERIC_HEAD = {};
  ('team teams process processes platform platforms tool tools system systems side level area role roles company companies business industry partner partners ' +
    'manager managers owner owners member members experience skills skill work job time part end lot kind type number case point place world life ' +
    'environment culture opportunity opportunities position positions candidate candidates applicant applicants').split(/\s+/).forEach(function (w) { if (w) GENERIC_HEAD[w] = true; });

  /* Section headings a parser and a recruiter both look for. The patterns are
     matched against a trimmed, lowercased line, so "PROFESSIONAL EXPERIENCE"
     and "Work History" both land in "experience". */
  var SECTION_PATTERNS = [
    { id: 'contact', re: /^(contact|contact information|contact details)$/ },
    { id: 'summary', re: /^(summary|professional summary|profile|objective|career objective|about me|about|professional profile|highlights|career summary)$/ },
    { id: 'experience', re: /^(experience|work experience|professional experience|employment|employment history|work history|career history|relevant experience|professional background)$/ },
    { id: 'education', re: /^(education|academic background|academics|education and training|qualifications|academic qualifications)$/ },
    { id: 'skills', re: /^(skills|technical skills|core skills|key skills|skills and abilities|core competencies|competencies|areas of expertise|expertise|technical proficiencies)$/ },
    { id: 'projects', re: /^(projects|selected projects|key projects|portfolio|personal projects)$/ },
    { id: 'certifications', re: /^(certifications|certificates|licenses|licences|certifications and licenses|professional certifications|training)$/ },
    { id: 'awards', re: /^(awards|honors|honours|achievements|accomplishments|awards and honors)$/ },
    { id: 'publications', re: /^(publications|papers|research|talks|presentations)$/ },
    { id: 'volunteer', re: /^(volunteer|volunteering|volunteer experience|community involvement)$/ },
    { id: 'languages', re: /^(languages|language skills)$/ },
    { id: 'interests', re: /^(interests|hobbies|activities)$/ },
    { id: 'references', re: /^(references|referees)$/ }
  ];

  var REQUIRED_MARKER = /(requirements?|qualifications?|must[- ]have|what you.?ll need|what we.?re looking for|who you are|minimum qualifications|basic qualifications|skills? (and|&) experience|you have|you bring|essential)/i;
  var PREFERRED_MARKER = /(preferred|nice[- ]to[- ]have|bonus|desirable|advantage|ideally|a plus|plus(es)?\b|good to have)/i;

  /* ------------------------------------------------------------------ *
   * 2. Text primitives
   * ------------------------------------------------------------------ */

  function fixPunctuation(text) {
    return String(text || '')
      .replace(/[\u2018\u2019\u02bc\u2032]/g, "'")
      .replace(/[\u201c\u201d\u2033]/g, '"')
      .replace(/[\u2013\u2014\u2212]/g, '-')
      .replace(/\u00a0/g, ' ')
      .replace(/\u2022|\u25aa|\u25cf|\u25e6|\u2023|\u2043/g, ' ')
      .replace(/\r\n?/g, '\n');
  }

  /** Lowercase, punctuation folded to spaces, one space between words. */
  function flatten(text) {
    return ' ' + fixPunctuation(text)
      .toLowerCase()
      .replace(/[^a-z0-9+#.'\-\/]+/g, ' ')
      .replace(/\.(?=\s|$)/g, ' ')
      .replace(/\//g, ' ')
      .replace(/-/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() + ' ';
  }

  function escapeRe(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /** Occurrences of a word or phrase in flattened text, with word edges. */
  function countPhrase(flat, phrase) {
    var p = String(phrase).toLowerCase().replace(/[^a-z0-9+#.]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!p) return 0;
    var body = p.split(' ').map(escapeRe).join(' ');
    var re = new RegExp('(^| )' + body + '(?:s|es)?(?= |$)', 'g');
    var n = 0;
    while (re.exec(flat)) { n++; if (n > 200) break; }
    return n;
  }

  function words(text) {
    var flat = flatten(text).trim();
    return flat ? flat.split(' ') : [];
  }

  /** A crude stem that is good enough to pair "manage", "manager" and
      "management", and "analyze" with "analysis". Deliberately short: an
      aggressive stemmer creates matches that are not there. */
  function stem(word) {
    var w = String(word).toLowerCase().replace(/[^a-z0-9]/g, '');
    if (w.length <= 4) return w;
    var suffixes = ['ational', 'ization', 'isation', 'ements', 'ement', 'ations', 'ation', 'ingly', 'ities', 'ity', 'ings', 'ing', 'ies', 'ers', 'er', 'ed', 'es', 'ly', 'al', 's'];
    for (var i = 0; i < suffixes.length; i++) {
      var s = suffixes[i];
      if (w.length - s.length >= 4 && w.slice(-s.length) === s) {
        w = w.slice(0, -s.length);
        if (w.slice(-1) === w.slice(-2, -1)) w = w.slice(0, -1); // running -> runn -> run
        break;
      }
    }
    // "manage" and "managed" must land on the same stem, so a trailing e goes.
    if (w.length > 4 && w.slice(-1) === 'e') w = w.slice(0, -1);
    return w;
  }

  /* ------------------------------------------------------------------ *
   * 3. Resume structure
   * ------------------------------------------------------------------ */

  function splitLines(text) {
    return fixPunctuation(text).split('\n').map(function (l) { return l.trim(); });
  }

  function sectionOfLine(line) {
    var probe = line
      .toLowerCase()
      .replace(/^[\s#*\-_=]+/, '')
      .replace(/[\s:._\-=]+$/, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (!probe || probe.length > 60) return null;
    for (var i = 0; i < SECTION_PATTERNS.length; i++) {
      if (SECTION_PATTERNS[i].re.test(probe)) return SECTION_PATTERNS[i].id;
    }
    return null;
  }

  /**
   * Split a resume into sections. A line becomes a heading when it matches a
   * known heading or when it is a short standalone line in capitals with no
   * sentence punctuation. Text before the first heading is "header" — where
   * the name, email and phone normally live.
   */
  function parseSections(text) {
    var lines = splitLines(text);
    var out = [{ id: 'header', lines: [], text: '' }];
    var current = out[0];
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (!line) continue;
      var known = sectionOfLine(line);
      var looksLikeHeading = !known &&
        line.length <= 40 &&
        /[A-Z]/.test(line) &&
        !/[.,;:!?]$/.test(line) &&
        line === line.toUpperCase() &&
        !/@|https?:|\d{3}/.test(line);
      var id = known || (looksLikeHeading ? 'other' : null);
      if (id) {
        current = { id: id, heading: line, lines: [], text: '' };
        out.push(current);
        continue;
      }
      current.lines.push(line);
    }
    out.forEach(function (s) { s.text = s.lines.join('\n'); });
    return out.filter(function (s) { return s.id === 'header' ? s.text.trim().length > 0 : true; });
  }

  function hasSection(sections, id) {
    return sections.some(function (s) { return s.id === id && (s.text.trim().length > 0 || s.heading); });
  }

  function bulletsOf(lines) {
    var bullets = [];
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      if (/^([-*\u2022\u25aa\u25cf\u25e6\u2023\u2043]|\d+[.)])\s+\S/.test(l)) bullets.push(l.replace(/^([-*\u2022\u25aa\u25cf\u25e6\u2023\u2043]|\d+[.)])\s+/, ''));
    }
    return bullets;
  }

  function contactInfo(text) {
    var t = fixPunctuation(text);
    var email = (t.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/) || [''])[0];
    var phoneMatch = t.match(/(\+?\d{1,3}[\s.-]?)?(\(?\d{2,4}\)?[\s.-]?)\d{3,4}[\s.-]?\d{4}/);
    var phone = phoneMatch ? phoneMatch[0].trim() : '';
    var linkedin = /linkedin\.com\/[A-Za-z0-9\-_/%]+/i.test(t);
    var github = /github\.com\/[A-Za-z0-9\-_/%]+/i.test(t);
    var portfolio = /(https?:\/\/)?[A-Za-z0-9-]+\.(com|io|dev|me|net|co|app|site|xyz|kr)\/?[A-Za-z0-9\-_/]*/i.test(t.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, ''));
    var location = /([A-Z][a-z]+(?:\s[A-Z][a-z]+)?),\s*(?:[A-Z]{2}|[A-Z][a-z]+)/.test(t.split('\n').slice(0, 8).join('\n'));
    return { email: email, phone: phone, linkedin: linkedin, github: github, portfolio: portfolio, location: location };
  }

  function dateFormats(text) {
    var t = fixPunctuation(text);
    var numeric = t.match(/\b(0?[1-9]|1[0-2])\/(19|20)\d{2}\b/g) || [];
    var monthName = t.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+(19|20)\d{2}\b/gi) || [];
    var yearOnly = t.match(/\b(19|20)\d{2}\s*-\s*((19|20)\d{2}|present|current)\b/gi) || [];
    return {
      numeric: numeric.length,
      monthName: monthName.length,
      yearOnly: yearOnly.length,
      mixed: numeric.length > 0 && monthName.length > 0
    };
  }

  /* ------------------------------------------------------------------ *
   * 4. Job description
   * ------------------------------------------------------------------ */

  function findJobTitle(jd) {
    var lines = splitLines(jd).filter(Boolean);
    var i, m;
    for (i = 0; i < lines.length; i++) {
      m = lines[i].match(/^(job title|position|role|title|job)\s*[:\-]\s*(.{3,80})$/i);
      if (m) return m[0].replace(/^(job title|position|role|title|job)\s*[:\-]\s*/i, '').trim();
    }
    var titleWord = /(engineer|engineering|manager|designer|analyst|developer|specialist|coordinator|director|accountant|nurse|technician|operator|teacher|assistant|associate|consultant|representative|administrator|supervisor|writer|marketer|scientist|architect|lead|head of|intern|clerk|driver|electrician|mechanic|planner|recruiter|paralegal|therapist|pharmacist|cashier|server|chef|police|officer|auditor|controller|buyer|scheduler|receptionist|dispatcher|inspector|foreman|superintendent)/i;
    for (i = 0; i < Math.min(lines.length, 10); i++) {
      var l = lines[i].replace(/^[#*\-\s]+/, '').trim();
      if (l.length >= 3 && l.length <= 70 && titleWord.test(l) && !/[.!?]$/.test(l) && !/^(we|you|our|the)\b/i.test(l)) return l;
    }
    return '';
  }

  /** Per-line requirement / preferred context of a job description. */
  function lineModes(jd) {
    var lines = splitLines(jd);
    var modes = [];
    var mode = 'other';
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      if (!l) { modes.push(mode); continue; }
      var isHeading = l.length <= 90 && /[A-Za-z]/.test(l) && !/[.!?]$/.test(l);
      if (isHeading && PREFERRED_MARKER.test(l)) mode = 'preferred';
      else if (isHeading && REQUIRED_MARKER.test(l)) mode = 'required';
      else if (isHeading && /(responsibilities|what you.?ll do|what you will do|day to day|about (the|us|this role)|benefits|perks|description|overview|the role)/i.test(l)) mode = 'other';
      modes.push(mode);
    }
    return modes;
  }

  function keywordFromJD(jd) {
    var lines = splitLines(jd);
    var modes = lineModes(jd);
    var flat = flatten(jd);
    var found = [];
    var seen = {};

    // (a) Curated terms, with the context of their first occurrence.
    LEXICON.forEach(function (entry) {
      var count = 0;
      var mode = 'other';
      var modeSet = false;
      entry.a.forEach(function (alias) {
        var c = countPhrase(flat, alias);
        if (c > 0) {
          count += c;
          if (!modeSet) {
            for (var i = 0; i < lines.length; i++) {
              if (countPhrase(flatten(lines[i]), alias) > 0) { mode = modes[i] || 'other'; modeSet = true; break; }
            }
          }
        }
      });
      if (!count) return;
      seen[entry.t.toLowerCase()] = true;
      found.push({ label: entry.t, requirement: mode, jdCount: count, source: 'curated', aliases: entry.a });
    });

    // (b) Free terms: words and two-word phrases the ad repeats, outside the
    // curated list. Frequency is the filter; STOP and GENERIC remove the words
    // every ad contains, so what is left is specific to this posting.
    var freq = {};
    for (var i = 0; i < lines.length; i++) {
      var lineMode = modes[i] || 'other';
      var toks = flatten(lines[i]).trim().split(' ').filter(Boolean);
      for (var j = 0; j < toks.length; j++) {
        var w = toks[j].replace(/^[.'-]+|[.'-]+$/g, '');
        if (w.length < 4 || w.length > 24 || STOP[w] || GENERIC[w] || /^\d+$/.test(w)) continue;
        freq[w] = freq[w] || { n: 0, mode: 'other' };
        freq[w].n++;
        if (freq[w].mode === 'other' && lineMode !== 'other') freq[w].mode = lineMode;
      }
      for (var k = 0; k + 1 < toks.length; k++) {
        var a = (toks[k] || '').replace(/^[.'-]+|[.'-]+$/g, '');
        var b = (toks[k + 1] || '').replace(/^[.'-]+|[.'-]+$/g, '');
        if (a.length < 3 || b.length < 3 || STOP[a] || STOP[b]) continue;
        if (GENERIC[a] && GENERIC[b]) continue;
        if (GENERIC_HEAD[b] || GENERIC[a]) continue;
        var bg = a + ' ' + b;
        freq[bg] = freq[bg] || { n: 0, mode: 'other', bigram: true };
        freq[bg].n++;
        if (freq[bg].mode === 'other' && lineMode !== 'other') freq[bg].mode = lineMode;
      }
    }

    var acceptedBigrams = {};
    Object.keys(freq).forEach(function (term) {
      if (freq[term].bigram && freq[term].n >= 2) acceptedBigrams[term] = true;
    });

    var candidates = Object.keys(freq).map(function (term) {
      var f = freq[term];
      return { term: term, n: f.n, mode: f.mode, bigram: !!f.bigram };
    }).filter(function (c) {
      if (c.bigram) return c.n >= 2;
      if (c.n < 2) return false;
      // A word that only appears as half of an accepted phrase adds nothing.
      var parts = Object.keys(acceptedBigrams).some(function (bg) {
        return bg.split(' ').indexOf(c.term) !== -1 && freq[bg].n >= c.n;
      });
      return !parts;
    }).filter(function (c) {
      // Drop a word that only ever appears inside a curated term.
      for (var key in seen) {
        if (key.indexOf(c.term) >= 0 && key.split(/\s+/).length > c.term.split(/\s+/).length) return false;
      }
      return true;
    }).sort(function (x, y) {
      var mx = x.mode === 'required' ? 2 : x.mode === 'preferred' ? 1 : 0;
      var my = y.mode === 'required' ? 2 : y.mode === 'preferred' ? 1 : 0;
      if (my !== mx) return my - mx;
      if (x.bigram !== y.bigram) return x.bigram ? -1 : 1;
      return y.n - x.n;
    }).slice(0, 12);

    candidates.forEach(function (c) {
      // A free phrase already covered by a curated term is a duplicate.
      var dup = found.some(function (f) {
        return f.aliases && f.aliases.some(function (alias) { return countPhrase(flat, alias) > 0 && alias === c.term; });
      });
      if (dup) return;
      found.push({ label: c.term.replace(/\b[a-z]/g, function (m) { return m.toUpperCase(); }), requirement: c.mode, jdCount: c.n, source: 'frequency', aliases: [c.term] });
    });

    var rank = { required: 3, preferred: 2, other: 1 };
    found.forEach(function (f) {
      f.weight = rank[f.requirement] * (1 + Math.min(f.jdCount - 1, 3) * 0.15) * (f.source === 'curated' ? 1.15 : 1);
    });
    found.sort(function (a, b) { return b.weight - a.weight; });

    // Keep every required term, then fill up to 45 with the strongest others.
    var out = [];
    var required = found.filter(function (f) { return f.requirement === 'required'; }).slice(0, 35);
    out = required.slice();
    for (var n = 0; n < found.length && out.length < 45; n++) {
      if (out.indexOf(found[n]) === -1) out.push(found[n]);
    }
    return out;
  }

  /* ------------------------------------------------------------------ *
   * 5. Matching a term against the resume
   * ------------------------------------------------------------------ */

  /** Sections in which the term can actually be found, using the same rule the
      match used — a whole-word hit, or an inflected single-word hit. */
  function sectionsForTerm(sections, aliases) {
    var hits = [];
    sections.forEach(function (s) {
      var text = (s.heading || '') + '\n' + (s.text || '');
      var toks = words(text);
      var m = matchTerm(text, toks, toks.map(stem), aliases);
      if (m.matched && hits.indexOf(s.id) === -1) hits.push(s.id);
    });
    return hits;
  }

  function matchTerm(resumeText, resumeTokens, resumeStems, aliases) {
    var flat = flatten(resumeText);
    var count = 0;
    aliases.forEach(function (alias) { count += countPhrase(flat, alias); });
    if (count > 0) return { matched: true, count: count };

    // Fall back to stems for inflected forms the aliases did not list:
    // "managed" for "management", "analysing" for "analysis". Only for a
    // one-word alias: stemming the first word of "Google Ads" would count
    // every mention of Google, which is not what the ad asked for.
    var aliasStems = aliases
      .filter(function (a) { return a.trim().indexOf(' ') === -1; })
      .map(stem)
      .filter(function (s) { return s.length >= 4; });
    if (!aliasStems.length) return { matched: false, count: 0 };
    var hits = 0;
    for (var i = 0; i < resumeTokens.length; i++) {
      if (aliasStems.indexOf(resumeStems[i]) !== -1) hits++;
    }
    return { matched: hits > 0, count: hits };
  }

  /* ------------------------------------------------------------------ *
   * 6. Format and readability checks
   * ------------------------------------------------------------------ */

  function ratio(n, d) { return d > 0 ? n / d : 0; }

  function formatChecks(text, sections) {
    var raw = fixPunctuation(text);
    var lines = splitLines(text);
    var content = lines.filter(Boolean);
    var bullets = bulletsOf(lines);
    var allBulletText = bullets.join('\n');
    var wordCount = words(text).length;
    var contact = contactInfo(text);
    var dates = dateFormats(text);
    var checks = [];

    function add(id, label, status, detail, area, weight) {
      checks.push({ id: id, label: label, status: status, detail: detail, area: area, weight: weight === undefined ? 1 : weight });
    }

    // Contact block
    add('contact-email', 'Email address in the top block', contact.email ? 'pass' : 'fix',
      contact.email ? 'Found: ' + contact.email : 'No email address found. A parser reads the email from the first lines; without it the application cannot be matched to you.',
      'structure', 1.2);
    add('contact-phone', 'Phone number', contact.phone ? 'pass' : 'warn',
      contact.phone ? 'Found: ' + contact.phone : 'No phone number found. Add one in the same format as the country you are applying in.',
      'structure', 1);
    add('contact-linkedin', 'LinkedIn or portfolio link', (contact.linkedin || contact.portfolio || contact.github) ? 'pass' : 'warn',
      contact.linkedin ? 'LinkedIn profile found.' : contact.github ? 'GitHub profile found.' : contact.portfolio ? 'A web link was found.' : 'No profile link found. Recruiters search for it; a full URL (not "LinkedIn") is what a parser can keep.',
      'structure', 0.5);

    // Standard sections
    add('section-experience', 'Experience section', hasSection(sections, 'experience') ? 'pass' : 'fix',
      hasSection(sections, 'experience') ? 'A work-experience section was found.' : 'No experience heading recognised. Use the plain word "Experience" (or "Work Experience") on its own line.',
      'structure', 1.4);
    add('section-education', 'Education section', hasSection(sections, 'education') ? 'pass' : 'warn',
      hasSection(sections, 'education') ? 'An education section was found.' : 'No education heading found. If you have any degree or certificate, list it under "Education".',
      'structure', 0.7);
    add('section-skills', 'Skills section', hasSection(sections, 'skills') ? 'pass' : 'warn',
      hasSection(sections, 'skills') ? 'A skills section was found.' : 'No skills heading found. A short skills block is what the keyword match reads first.',
      'structure', 1.1);

    // Dates
    if (dates.numeric === 0 && dates.monthName === 0 && dates.yearOnly === 0) {
      add('dates', 'Dates on your roles', 'warn', 'No employment dates found. Most parsers expect a start and end date per role, in one format.', 'structure', 1);
    } else if (dates.mixed) {
      add('dates', 'Dates on your roles', 'warn', 'Two date formats are mixed (' + dates.numeric + ' numeric, ' + dates.monthName + ' with a month name). Pick one — "Mar 2022 - Present" or "03/2022 - Present".', 'structure', 0.8);
    } else {
      add('dates', 'Dates on your roles', 'pass', 'Dates found in a single format (' + (dates.numeric || dates.monthName || dates.yearOnly) + ' entries).', 'structure', 1);
    }

    // Bullets
    add('bullets', 'Bullet points', bullets.length >= 5 ? 'pass' : bullets.length >= 2 ? 'warn' : 'fix',
      bullets.length + ' bullet line' + (bullets.length === 1 ? '' : 's') + ' found. Three to six bullets per recent role is the readable range.',
      'structure', 0.9);

    // Layout hazards that survive copy-and-paste
    var pipes = (raw.match(/\|/g) || []).length;
    add('layout-tables', 'No table or column layout', pipes >= 3 ? 'warn' : 'pass',
      pipes >= 3 ? pipes + ' vertical bars found. That is how a table or a two-column layout arrives when pasted; parsers often read across the columns and join two jobs into one sentence.' : 'No table or column separators were found in the text.',
      'structure', 1);
    var tabs = (raw.match(/\t/g) || []).length;
    var wideGaps = (raw.match(/[^\s] {3,}[^\s]/g) || []).length;
    add('layout-spacing', 'No spacer alignment', (tabs > 2 || wideGaps > 4) ? 'warn' : 'pass',
      (tabs > 2 || wideGaps > 4) ? tabs + ' tab(s) and ' + wideGaps + ' run(s) of three or more spaces. Alignment made with spaces is the most common cause of scrambled parsing.' : 'No tab or multi-space alignment detected.',
      'structure', 0.6);
    var emoji = (raw.match(/[\u2190-\u21ff\u2300-\u27bf]|[\ud800-\udbff][\udc00-\udfff]/g) || []).length;
    add('layout-symbols', 'No icons or emoji', emoji > 0 ? 'warn' : 'pass',
      emoji > 0 ? emoji + ' symbol or emoji character(s) found. Some parsers drop the whole line that holds them; use plain text.' : 'Plain text only.',
      'structure', 0.5);
    var smart = (text.match(/[\u2018\u2019\u201c\u201d\u2013\u2014]/g) || []).length;
    add('layout-quotes', 'Straight quotes and hyphens', smart > 0 ? 'warn' : 'pass',
      smart > 0 ? smart + ' curly quote or long dash character(s). They arrive from Word and some older systems misread them; a find-and-replace fixes it.' : 'No typographic quotes or dashes found.',
      'structure', 0.4);

    // Impact
    var quantified = bullets.filter(function (b) { return /\d|%|\$|₩|€|£/.test(b); }).length;
    var qRatio = ratio(quantified, bullets.length);
    add('impact-numbers', 'Bullets with a number', bullets.length === 0 ? 'warn' : qRatio >= 0.4 ? 'pass' : qRatio >= 0.2 ? 'warn' : 'fix',
      quantified + ' of ' + bullets.length + ' bullets carry a figure, percentage or amount. Aim for at least half; a result without a size is a claim without a scale.',
      'impact', 1.2);
    var weak = (allBulletText.match(/\b(responsible for|duties included|worked on|helped with|assisted with|in charge of|participated in|tasked with)\b/gi) || []).length;
    add('impact-verbs', 'Strong opening verbs', weak > 0 ? 'warn' : 'pass',
      weak > 0 ? weak + ' bullet(s) start from "responsible for" or a similar phrase. Open with the verb: "Cut", "Built", "Ran", "Recovered".' : 'No "responsible for" phrasing found.',
      'impact', 1);
    var longBullets = bullets.filter(function (b) { return words(b).length > 32; }).length;
    add('impact-length', 'Bullet length', longBullets > 1 ? 'warn' : 'pass',
      longBullets > 1 ? longBullets + ' bullets run past 32 words. One idea per bullet, two lines at most.' : 'Bullets are within two printed lines.',
      'impact', 0.6);
    var firstPerson = (allBulletText.match(/\b(I|me|my|mine)\b/g) || []).length;
    add('impact-person', 'No first person', firstPerson > 0 ? 'warn' : 'pass',
      firstPerson > 0 ? firstPerson + ' first-person word(s) in the bullets. Resumes are written without "I".' : 'No first-person pronouns in the bullets.',
      'impact', 0.5);
    add('impact-total-length', 'Length of the resume', wordCount >= 350 && wordCount <= 950 ? 'pass' : wordCount < 350 ? 'warn' : 'warn',
      wordCount + ' words. One page is roughly 350-550 words, two pages 700-950; outside that range either evidence or attention is missing.',
      'impact', 0.7);

    // Housekeeping
    add('house-references', 'No "references available"', /\breferences?\s+(available|upon request)\b/i.test(raw) ? 'fix' : 'pass',
      /\breferences?\s+(available|upon request)\b/i.test(raw) ? 'That line wastes a line and is assumed by every employer. Delete it.' : 'Clean.',
      'content', 0.3);
    var personal = /(date of birth|marital status|marital|religion|nationality|place of birth|photo attached|\bage\s*:\s*\d)/i.test(raw);
    add('house-personal', 'No personal details an employer must ignore', personal ? 'warn' : 'pass',
      personal ? 'Date of birth, marital status, religion or a photo can expose an employer to a discrimination claim; most US and UK guides say leave them out. (Korean and some EU applications differ — follow the local form.)' : 'No date of birth, marital status, religion or nationality found.',
      'content', 0.4);
    var caps = content.filter(function (l) { return l.length > 40 && l === l.toUpperCase() && /[A-Z]/.test(l); }).length;
    add('house-caps', 'No long all-caps lines', caps > 0 ? 'warn' : 'pass',
      caps > 0 ? caps + ' line(s) in capitals over 40 characters. Capitals read as shouting and some parsers treat them as headings.' : 'No long all-caps lines.',
      'content', 0.3);

    return checks;
  }

  /* ------------------------------------------------------------------ *
   * 7. Scoring
   * ------------------------------------------------------------------ */

  function areaScore(checks, area) {
    var total = 0, got = 0;
    checks.forEach(function (c) {
      if (c.area !== area) return;
      total += c.weight;
      got += c.weight * (c.status === 'pass' ? 1 : c.status === 'warn' ? 0.5 : 0);
    });
    return total > 0 ? got / total : 0;
  }

  function titleScore(jd, resumeText) {
    var title = findJobTitle(jd);
    if (!title) return { title: '', score: 0.5, matched: false, words: [] };
    var titleWords = flatten(title).trim().split(' ').filter(function (w) { return w.length > 2 && !STOP[w]; });
    if (!titleWords.length) return { title: title, score: 0.5, matched: false, words: [] };
    var resumeStems = words(resumeText).map(stem);
    var hits = titleWords.filter(function (w) { return resumeStems.indexOf(stem(w)) !== -1; });
    var score = hits.length / titleWords.length;
    return { title: title, score: Math.min(1, score), matched: score >= 0.7, words: titleWords, hits: hits };
  }

  function band(score) {
    if (score >= 82) return { id: 'excellent', label: 'Strong match', note: 'The ad would find this resume and a recruiter would keep reading.' };
    if (score >= 68) return { id: 'strong', label: 'Good match', note: 'It clears the screen; a few missing terms and one formatting fix would make it safer.' };
    if (score >= 50) return { id: 'fair', label: 'Partly matched', note: 'Roughly half of what the ad asks for is visible. The missing list is the work.' };
    return { id: 'weak', label: 'Weak match', note: 'Most of what the ad asks for is not in the text — or the text is too short to hold it.' };
  }

  function stuffers(keywords, resumeText) {
    var flat = flatten(resumeText);
    return keywords.filter(function (k) {
      if (!k.matched) return false;
      var inResume = k.resumeCount;
      return inResume >= 8 && inResume > k.jdCount * 3;
    }).map(function (k) { return k.label; });
  }

  function fixes(report) {
    var list = [];
    report.checks.forEach(function (c) {
      if (c.status === 'fix') list.push({ priority: 'High', text: c.detail, id: c.id });
    });
    if (report.stats.requiredMissing.length) {
      list.push({
        priority: 'High',
        id: 'keywords-required',
        text: 'Add the required terms still missing: ' + report.stats.requiredMissing.slice(0, 8).join(', ') +
          (report.stats.requiredMissing.length > 8 ? ' and ' + (report.stats.requiredMissing.length - 8) + ' more' : '') +
          '. Use the employer\'s own wording, once each, in the summary or the most recent role.'
      });
    }
    report.checks.forEach(function (c) {
      if (c.status === 'warn' && list.length < 9) list.push({ priority: 'Medium', text: c.detail, id: c.id });
    });
    if (report.stats.preferredMissing.length) {
      list.push({
        priority: 'Low',
        id: 'keywords-preferred',
        text: 'Worth adding if true: ' + report.stats.preferredMissing.slice(0, 6).join(', ') + '.',
      });
    }
    return list.slice(0, 10);
  }

  /* ------------------------------------------------------------------ *
   * 8. The report
   * ------------------------------------------------------------------ */

  function analyze(resumeText, jobText, options) {
    var opts = options || {};
    resumeText = String(resumeText || '');
    jobText = String(jobText || '');

    var sections = parseSections(resumeText);
    var tokens = words(resumeText);
    var stems = tokens.map(stem);

    var jdKeywords = keywordFromJD(jobText).map(function (k) {
      var m = matchTerm(resumeText, tokens, stems, k.aliases);
      return {
        label: k.label,
        requirement: k.requirement,
        jdCount: k.jdCount,
        weight: k.weight,
        matched: m.matched,
        resumeCount: m.count,
        where: m.matched ? sectionsForTerm(sections, k.aliases) : []
      };
    });

    var required = jdKeywords.filter(function (k) { return k.requirement === 'required'; });
    var preferred = jdKeywords.filter(function (k) { return k.requirement === 'preferred'; });

    var weightTotal = 0, weightHit = 0;
    jdKeywords.forEach(function (k) {
      weightTotal += k.weight;
      if (k.matched) weightHit += k.weight;
    });
    var keywordScore = weightTotal > 0 ? weightHit / weightTotal : 0;

    var checks = formatChecks(resumeText, sections);
    var tScore = titleScore(jobText, resumeText);

    var sub = {
      keywords: keywordScore,
      title: tScore.score,
      structure: areaScore(checks, 'structure'),
      impact: areaScore(checks, 'impact')
    };
    var score = Math.round(100 * (0.55 * sub.keywords + 0.10 * sub.title + 0.20 * sub.structure + 0.15 * sub.impact));
    if (jobText.trim().length < 120) score = Math.round(100 * (0.2 * sub.keywords + 0.35 * sub.structure + 0.45 * sub.impact));

    var bullets = bulletsOf(splitLines(resumeText));
    var report = {
      score: score,
      band: band(score),
      sub: sub,
      title: tScore,
      keywords: jdKeywords,
      shipping: {
        requiredTotal: required.length,
        requiredMatched: required.filter(function (k) { return k.matched; }).length,
        preferredTotal: preferred.length,
        preferredMatched: preferred.filter(function (k) { return k.matched; }).length,
        allMatched: jdKeywords.filter(function (k) { return k.matched; }).length,
        allTotal: jdKeywords.length
      },
      stats: {
        requiredMissing: required.filter(function (k) { return !k.matched; }).map(function (k) { return k.label; }),
        preferredMissing: preferred.filter(function (k) { return !k.matched; }).map(function (k) { return k.label; }),
        matched: jdKeywords.filter(function (k) { return k.matched; }).map(function (k) { return k.label; })
      },
      checks: checks,
      resume: {
        words: tokens.length,
        bullets: bullets.length,
        quantified: bullets.filter(function (b) { return /\d|%|\$|₩|€|£/.test(b); }).length,
        sections: sections.map(function (s) { return s.id; }).filter(function (s, i, a) { return a.indexOf(s) === i; }),
        contact: contactInfo(resumeText),
        dates: dateFormats(resumeText)
      },
      stuffing: stuffers(jdKeywords, resumeText),
      hasJobText: jobText.trim().length >= 120
    };

    report.fixes = fixes(report);
    report.summary = summaryLine(report);
    if (opts.now) report.generatedAt = opts.now;
    return report;
  }

  function summaryLine(r) {
    if (!r.hasJobText) {
      return 'Format check only: ' + r.checks.filter(function (c) { return c.status === 'pass'; }).length + ' of ' + r.checks.length +
        ' checks pass. Paste a job description for the keyword match.';
    }
    return r.shipping.requiredMatched + ' of ' + r.shipping.requiredTotal + ' required terms found, ' +
      r.shipping.allMatched + ' of ' + r.shipping.allTotal + ' terms overall, ' +
      r.checks.filter(function (c) { return c.status === 'fix'; }).length + ' must-fix item(s).';
  }

  /** Plain-text version of the report, for the copy button. */
  function toText(r) {
    var lines = [];
    lines.push('RESUME LENS — MATCH REPORT');
    lines.push('Score: ' + r.score + '/100 (' + r.band.label + ')');
    lines.push(r.summary);
    lines.push('');
    lines.push('Required terms: ' + r.shipping.requiredMatched + '/' + r.shipping.requiredTotal +
      '   Preferred: ' + r.shipping.preferredMatched + '/' + r.shipping.preferredTotal);
    if (r.stats.requiredMissing.length) lines.push('Missing required: ' + r.stats.requiredMissing.join(', '));
    if (r.stats.preferredMissing.length) lines.push('Missing preferred: ' + r.stats.preferredMissing.join(', '));
    lines.push('');
    lines.push('FIX FIRST');
    r.fixes.forEach(function (f, i) { lines.push((i + 1) + '. [' + f.priority + '] ' + f.text); });
    lines.push('');
    lines.push('CHECKS');
    r.checks.forEach(function (c) { lines.push((c.status === 'pass' ? 'OK   ' : c.status === 'warn' ? 'WARN ' : 'FIX  ') + c.label + ' — ' + c.detail); });
    lines.push('');
    lines.push('Made with Resume Lens — https://wlalsrb1109-ctrl.github.io/ats-resume-checker/');
    return lines.join('\n');
  }

  var ATS = {
    analyze: analyze,
    toText: toText,
    flatten: flatten,
    words: words,
    stem: stem,
    countPhrase: countPhrase,
    parseSections: parseSections,
    contactInfo: contactInfo,
    dateFormats: dateFormats,
    findJobTitle: findJobTitle,
    keywordFromJD: keywordFromJD,
    lineModes: lineModes,
    formatChecks: formatChecks,
    LEXICON: LEXICON,
    STOPWORDS: STOPWORDS
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = ATS;
  root.ATS = ATS;
})(typeof window !== 'undefined' ? window : globalThis);
