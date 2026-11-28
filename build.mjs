// Static site builder: content/*.json + src/* -> site/
// Usage: node build.mjs            (production build)
//        node build.mjs --preview  (adds noindex, for branch/draft previews)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildKnowledge } from './lib/knowledge.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, 'site');
const PREVIEW = process.argv.includes('--preview');

const readJson = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'content', f), 'utf8'));
const site = readJson('site.json');
const pillars = readJson('pillars.json');
const work = readJson('work.json');
const experience = readJson('experience.json');
const certs = readJson('certifications.json');
const tools = readJson('tools.json');
const ai = readJson('ai.json');
const fw = readJson('framework.json');
const portfolio = readJson('portfolio.json');
const lab = readJson('lab.json');
const copilot = fs.readFileSync(path.join(ROOT, 'src', 'partials', 'copilot.html'), 'utf8');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const write = (rel, content) => {
  const file = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, 'utf8');
};

const mark = `<svg viewBox="0 0 120 120" aria-hidden="true"><rect x="24" y="24" width="30" height="30" rx="8" fill="#0f1f3d"/><rect x="66" y="24" width="30" height="30" rx="8" fill="#0f766e"/><rect x="24" y="66" width="30" height="30" rx="8" fill="#0f766e" opacity=".55"/><path d="M 81 62 l 5.5 13.5 13.5 5.5 -13.5 5.5 -5.5 13.5 -5.5 -13.5 -13.5 -5.5 13.5 -5.5 z" fill="#0f1f3d"/></svg>`;


const monogram = (name) => esc(name.replace(/[^A-Za-z]/g, '').charAt(0).toUpperCase());
const toolHtml = (t) =>
  `<li class="tool">${t.logo ? `<img src="/logos/${t.logo}" alt="" width="28" height="28" loading="lazy">` : `<span class="mono" aria-hidden="true">${monogram(t.name)}</span>`}<span>${esc(t.name)}</span></li>`;
const platformSection = (headingTag = 'h2') => `<div class="section-head"><p class="eyebrow">Core platform stack</p><${headingTag}>${esc(tools.title)}</${headingTag}>
  <p class="muted">The systems that connect quote, contract, CRM and data across the revenue lifecycle.</p></div>
  ${tools.groups.map((g) => `<div class="cert-group">${esc(g.group)}</div><ul class="tools">${g.items.map(toolHtml).join('')}</ul>`).join('')}`;


const layersHtml = () => `<div class="layers" role="img" aria-label="Architecture layers from business strategy to intelligence and automation, with governance across every layer">
  <div class="layers-stack">${fw.layers.map((l, i) => `<div class="layer l${i}"><strong>${esc(l.name)}</strong><span>${esc(l.text)}</span></div>`).join('')}</div>
  <div class="layers-cross"><strong>${esc(fw.crossCutting)}</strong><span>${esc(fw.crossNote)}</span></div>
</div>`;
const pyramidHtml = () => `<ol class="pyramid" aria-label="Value pyramid">${fw.pyramid.map((l, i) => `<li class="p${i}"><strong>${esc(l.name)}</strong><span>${esc(l.text)}</span></li>`).join('')}</ol>`;
const chainHtml = () => `<ol class="flow">${fw.chain.map((c) => `<li>${esc(c)}</li>`).join('')}</ol>`;

function page({ title, description, path: urlPath, body, jsonld, scripts = [] }) {
  const url = site.url + urlPath;
  const nav = site.nav
    .map((n) => `<a href="${n.href}"${n.href === urlPath ? ' aria-current="page"' : ''}>${esc(n.label)}</a>`)
    .join('');
  return `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title.length > 60 && title.includes(" | ") ? title.split(" | ").slice(0, -1).join(" | ") : title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
${PREVIEW ? '<meta name="robots" content="noindex, nofollow">\n' : ''}<link rel="icon" href="/logo.svg" type="image/svg+xml">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${site.url}${site.photo}">
<meta name="twitter:card" content="summary">
<link rel="stylesheet" href="/assets/styles.css">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld)}</script>\n` : ''}</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="site-header"><div class="wrap">
  <a class="brand" href="/">${mark}<span>${esc(site.name)}</span></a>
  <button class="nav-toggle" aria-expanded="false" aria-controls="site-nav">Menu</button>
  <nav class="nav" id="site-nav" aria-label="Main">${nav}</nav>
</div></header>
<main id="main">
${body}
</main>
<footer class="site-footer"><div class="wrap">
  <div><strong style="color:#fff">${esc(site.name)}</strong><br>${esc(site.tagline)}<br>${esc(site.location)}</div>
  <ul aria-label="Pages">${site.nav.map((n) => `<li><a href="${n.href}">${esc(n.label)}</a></li>`).join('')}</ul>
  <ul aria-label="Elsewhere">
    <li><a href="${site.linkedin}" target="_blank" rel="noopener noreferrer">LinkedIn</a></li>
    <li><a href="/contact/">Contact form</a></li>
    <li><a href="/privacy/">Privacy</a></li>
  </ul>
  <p style="max-width:30ch;margin:0">Looking for consulting or implementation work? See <a href="${site.headlessRevenue}" rel="noopener">Headless Revenue</a>.</p>
  <div class="small">© ${new Date().getFullYear()} ${esc(site.name)}. This site is a personal portfolio.</div>
</div></footer>
<script src="/assets/site.js" defer></script>
${scripts.map((x) => `<script src="${x}" defer></script>`).join('')}
${copilot}
</body>
</html>
`;
}

// ---------- Home ----------
function home() {
  const pickNames = [
    'Platform Data Architect', 'Platform Administrator II', 'Business Analyst', 'Platform App Builder',
    'Claude Certified Associate, Foundations', 'Program Manager Launch Certified', 'Billing Certified Solution Architect', 'Six Sigma Certified'
  ];
  const all = certs.completed.flatMap((g) => g.items);
  const picked = pickNames.map((n) => all.find((c) => c.name === n)).filter(Boolean);
  const certHtml = (c) => `<li class="cert"><img src="/logos/${c.logo}" alt="" width="30" height="30" loading="lazy"><div><strong>${esc(c.name)}</strong><span>${esc(c.vendor)}</span></div></li>`;

  const body = `
<section class="hero"><div class="wrap">
  <div>
    <p class="tagline">${esc(site.heroTagline)}</p>
    <h1>${esc(site.headline)}</h1>
    <p class="lede">${esc(site.heroText)}</p>
    <p class="muted">${esc(site.heroSub)}</p>
    <div class="actions">
      <a class="btn btn-primary" href="/portfolio/">Explore my portfolio</a>
      <a class="btn btn-secondary" href="${site.linkedin}" target="_blank" rel="noopener noreferrer">LinkedIn</a>
      ${site.cv ? `<a class="btn btn-secondary" href="${site.cv}" download>Download CV</a>` : ''}
    </div>
  </div>
  <img class="photo" src="${site.photo}" alt="Portrait of ${esc(site.name)}" width="230" height="230" fetchpriority="high">
</div></section>

<section class="strip"><div class="wrap"><p class="strip-label">Professional experience across</p>
  <ul class="strip-list">${experience.map((j) => `<li><strong>${esc(j.company)}</strong><span>${esc(j.descriptor)}</span></li>`).join('')}</ul>
</div></section>

<section class="block alt" id="pillars"><div class="wrap">
  <div class="section-head"><p class="eyebrow">What I do</p><h2>Four disciplines, one operating model</h2></div>
  <div class="grid grid-4">
    ${pillars.map((p) => `<a class="card top card-link" href="${p.href}"><h3>${esc(p.title)}</h3><p>${esc(p.summary)}</p><span class="more">${esc(p.linkText)} &rarr;</span></a>`).join('')}
  </div>
</div></section>

<section class="block" id="work"><div class="wrap">
  <div class="section-head"><p class="eyebrow">Selected work</p><h2>Use cases from enterprise environments</h2>
  <p class="muted">Organisations are described by industry.</p></div>
  <div class="grid grid-3">
    ${work.map((w) => `<article class="card work-card"><div class="industry">${esc(w.industry)}</div><h3><a class="plain" href="/portfolio/${w.slug}/">${esc(w.title)}</a></h3><p>${esc(w.useCase)}</p><p class="fact">${esc(w.fact)}</p><p class="fact">${esc(w.fact2)}</p><p style="margin-top:14px"><span class="badge">${esc(w.role)}</span></p></article>`).join('\n    ')}
  </div>
</div></section>

<section class="block alt" id="career"><div class="wrap">
  <div class="section-head"><p class="eyebrow">Career</p><h2>Career at a glance</h2></div>
  <ul class="career">
    ${experience.map((j) => `<li><div><div class="co">${esc(j.company)}</div><div class="ds">${esc(j.descriptor)}</div></div><div class="rl">${esc(j.role)}${j.current ? ' <span class="badge">Current</span>' : ''}</div></li>`).join('\n    ')}
  </ul>
  <div class="actions"><a class="btn btn-secondary" href="/experience/">Full experience</a></div>
</div></section>

<section class="block" id="ai"><div class="wrap">
  <div class="section-head"><p class="eyebrow">AI</p><h2>${esc(ai.title)}</h2>
  <p class="muted">${esc(ai.intro)}</p></div>
  <div class="grid grid-3">
    ${[...ai.lead.map((x) => ({ ...x, kind: 'Lead' })), ...ai.build.map((x) => ({ ...x, kind: 'Build' }))].map((x) => `<div class="card"><p style="margin-bottom:8px"><span class="badge neutral">${x.kind}</span> <span class="badge s-${x.status.toLowerCase().replace(/ /g, '-')}">${esc(x.status)}</span></p><h3>${esc(x.title)}</h3></div>`).join('')}
  </div>
  <div class="actions"><a class="btn btn-secondary" href="/ai/">AI in detail</a></div>
</div></section>

<section class="block" id="lab"><div class="wrap">
  <div class="section-head"><p class="eyebrow">Lab</p><h2>${esc(lab.headline)}</h2>
  <p class="muted">${esc(lab.description)}</p></div>
  <div class="grid grid-2">${lab.prototypes.map((x) => `<a class="card top card-link" href="/lab/${x.slug}/"><p style="margin-bottom:8px"><span class="badge s-implemented">${esc(x.status)}</span></p><h3>${esc(x.title)}</h3><p>${esc(x.summary)}</p><span class="more">Open the prototype &rarr;</span></a>`).join('')}</div>
  <h3 class="mini-h" style="margin-top:34px">${esc(lab.agentsTitle)}</h3>
  <div class="grid grid-2" style="margin-top:12px">${lab.agents.map((x) => `<a class="card card-link" href="/lab/${x.slug}/"><p style="margin-bottom:8px"><span class="badge s-production">${esc(x.status)}</span></p><h3>${esc(x.title)}</h3><span class="more">See how it works &rarr;</span></a>`).join('')}</div>
  <div class="actions"><a class="btn btn-secondary" href="/lab/">Explore the Lab</a></div>
</div></section>

<section class="block" id="framework"><div class="wrap fw-visual">
  <div><p class="eyebrow">Framework</p><h2>${esc(fw.title)}</h2>
  <p class="muted">${esc(fw.intro)}</p>
  <div class="actions"><a class="btn btn-secondary" href="/framework/">Explore the framework</a></div></div>
  <div>${layersHtml()}</div>
</div></section>

<section class="block alt" id="platforms"><div class="wrap">
  ${platformSection()}
</div></section>

<section class="block" id="credentials"><div class="wrap">
  <div class="section-head"><p class="eyebrow">Credentials</p><h2>Selected certifications</h2></div>
  <ul class="certs">${picked.map(certHtml).join('')}</ul>
  <div class="actions"><a class="btn btn-secondary" href="/credentials/">All credentials</a></div>
</div></section>

<section class="block alt" id="contact-cta"><div class="wrap">
  <div class="section-head" style="margin-bottom:0"><p class="eyebrow">Contact</p><h2>Get in touch</h2>
  <p class="lede">For leadership roles, speaking, or to connect professionally.</p>
  <div class="actions"><a class="btn btn-primary" href="/contact/">Send a message</a><a class="btn btn-secondary" href="${site.linkedin}" target="_blank" rel="noopener noreferrer">LinkedIn</a></div></div>
</div></section>`;

  return page({
    title: `${site.name} | Business systems, architecture and enterprise AI`,
    description: site.description,
    path: '/',
    body,
    jsonld: {
      '@context': 'https://schema.org',
      '@type': 'Person',
      name: site.name,
      url: site.url,
      image: site.url + site.photo,
      description: site.description,
      address: { '@type': 'PostalAddress', addressLocality: 'London', addressCountry: 'GB' },
      sameAs: [site.linkedin],
      knowsAbout: ['Business systems architecture', 'Salesforce', 'CPQ and quote-to-cash', 'Revenue operations', 'Data architecture and governance', 'Enterprise AI and automation']
    }
  });
}

// ---------- Experience ----------
function experiencePage() {
  const body = `
<section class="page-head"><div class="wrap">
  <p class="eyebrow">Experience</p><h1>Career journey</h1>
  <p class="lede">Roles in enterprise, marketplace, venture-backed and private-equity-backed environments, newest first.</p>
</div></section>
<section class="block" style="padding-top:20px"><div class="wrap">
${experience.map((j) => `<article class="job">
  <div class="meta"><div class="co">${esc(j.company)}</div><div class="ds">${esc(j.descriptor)}</div><div class="rl">${esc(j.role)}</div>${j.current ? '<p style="margin-top:10px"><span class="badge">Current</span></p>' : ''}</div>
  <div>
    <p>${esc(j.remit)}</p>
    <h4>Selected contributions</h4>
    <ul>${j.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>
    <h4>Leadership</h4>
    <p>${esc(j.leadership)}</p>
    <h4>Technology environment</h4>
    <ul class="tags">${j.stack.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
  </div>
</article>`).join('\n')}
</div></section>`;
  return page({
    title: `Experience | ${site.name}`,
    description: 'Career journey across enterprise, marketplace, venture-backed and PE-backed organisations: revenue systems, platform architecture and transformation.',
    path: '/experience/',
    body
  });
}

// ---------- Portfolio ----------
function portfolioIndex() {
  const body = `
<section class="page-head"><div class="wrap">
  <p class="eyebrow">Portfolio</p><h1>Case studies</h1>
  <p class="lede">Work from enterprise environments, described by industry. Each shows the problem, the design decisions, my role and the results.</p>
</div></section>
<section class="block" style="padding-top:10px"><div class="wrap">
  <div class="grid grid-2">${portfolio.map((c) => `<article class="card top"><div class="industry" style="font-size:.8rem;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);font-weight:700;margin-bottom:8px">${esc(c.industry)}</div><h3><a class="plain" href="/portfolio/${c.slug}/">${esc(c.title)}</a></h3><p>${esc(c.summary)}</p><p class="fact">${esc(c.outcomes[0])}</p><p style="margin-top:14px"><span class="badge">${esc(c.role)}</span> <span class="badge neutral">${esc(c.status)}</span></p></article>`).join('')}</div>
</div></section>`;
  return page({
    title: `Portfolio | ${site.name}`,
    description: 'Eight case studies from enterprise environments: sales process redesign, GTM data and enrichment, lead-to-bill process design, platform modernisation, forecasting and dashboards, governance, single source of truth and recurring revenue integrity.',
    path: '/portfolio/',
    body
  });
}

function caseStudyPage(c) {
  const renderSection = (x) => `<section class="cs-section"><h2>${esc(x.h)}</h2>${(x.p || []).map((t) => `<p>${esc(t)}</p>`).join('')}${x.bullets ? `<ul>${x.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}</section>`;
  const body = `
<section class="page-head"><div class="wrap">
  <p class="eyebrow"><a href="/portfolio/" style="color:inherit">Portfolio</a> / ${esc(c.industry)}</p>
  <h1>${esc(c.title)}</h1>
  <p class="lede">${esc(c.summary)}</p>
  <p><span class="badge">${esc(c.role)}</span> <span class="badge neutral">${esc(c.status)}</span></p>
  <ul class="stats">${c.stats.map((t) => `<li><strong>${esc(t.v)}</strong><span>${esc(t.l)}</span></li>`).join('')}</ul>
</div></section>
<section class="block" style="padding-top:10px"><div class="wrap cs-grid">
  <div class="cs-main">
    <h3 style="font-size:.8rem;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)">How the architecture flows</h3>
    <ol class="flow">${c.flow.map((f) => `<li>${esc(f)}</li>`).join('')}</ol>
    ${c.sections.map(renderSection).join('')}
  </div>
  <aside class="cs-aside">
    <div class="card"><h3>Results</h3><ul class="fw-list">${c.outcomes.map((o) => `<li>${esc(o)}</li>`).join('')}</ul></div>
    <div class="card"><h3>Context</h3><p style="margin-bottom:6px"><strong>Industry</strong><br>${esc(c.industry)}</p><p style="margin-bottom:6px"><strong>My role</strong><br>${esc(c.role)}</p><p style="margin-bottom:0"><strong>Status</strong><br>${esc(c.status)}</p></div>
    <div class="card"><h3>Technology</h3><ul class="tags">${c.stack.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>
  </aside>
</div></section>
<section class="block alt"><div class="wrap"><p class="lede" style="margin-bottom:0"><a href="/contact/">Get in touch</a> to talk through the detail, or <a href="/portfolio/">see the other case studies</a>.</p></div></section>`;
  return page({
    title: `${c.title} | ${site.name}`,
    description: c.summary,
    path: `/portfolio/${c.slug}/`,
    body
  });
}

// ---------- AI ----------
function aiPage() {
  const statusBadge = (st) => `<span class="badge s-${st.toLowerCase().replace(/ /g, '-')}">${esc(st)}</span>`;
  const item = (x) => `<article class="card"><p style="margin-bottom:8px">${statusBadge(x.status)}</p><h3>${esc(x.title)}</h3><p>${esc(x.text)}</p><dl class="ai-facts">${x.problem ? `<dt>Business problem</dt><dd>${esc(x.problem)}</dd>` : ''}${x.tech ? `<dt>Technologies</dt><dd><ul class="tags">${x.tech.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></dd>` : ''}${x.contribution ? `<dt>My contribution</dt><dd>${esc(x.contribution)}</dd>` : ''}<dt>In practice</dt><dd>${esc(x.example)}</dd></dl></article>`;
  const toolItem = (t) => `<li class="tool tool-wide">${t.logo ? `<img src="/logos/${t.logo}" alt="" width="28" height="28" loading="lazy">` : `<span class="mono" aria-hidden="true">${monogram(t.name)}</span>`}<div><strong>${esc(t.name)}</strong> ${statusBadge(t.status)}<div class="muted" style="font-weight:400;font-size:.9rem;margin-top:2px">${esc(t.note)}</div></div></li>`;
  const body = `
<section class="page-head"><div class="wrap">
  <p class="eyebrow">AI</p><h1>${esc(ai.title)}</h1>
  <p class="lede">${esc(ai.intro)}</p>
</div></section>
<section class="block" style="padding-top:10px"><div class="wrap">
  <h2>What I lead</h2>
  <div class="grid grid-2" style="margin-top:20px">${ai.lead.map(item).join('')}</div>
  <h2 style="margin-top:56px">What I build</h2>
  <div class="grid grid-2" style="margin-top:20px">${ai.build.map(item).join('')}</div>
</div></section>
<section class="block alt"><div class="wrap">
  <div class="section-head"><p class="eyebrow">Platforms</p><h2>Where this runs</h2></div>
  <ul class="tools tools-2">${ai.tools.map(toolItem).join('')}</ul>
</div></section>
<section class="block"><div class="wrap">
  <div class="section-head"><p class="eyebrow">Principles</p><h2>How I keep AI controlled</h2></div>
  <div class="grid grid-4">${ai.principles.map((p) => `<div class="card top"><h3>${esc(p.title)}</h3><p>${esc(p.text)}</p></div>`).join('')}</div>
</div></section>
<section class="block alt"><div class="wrap">
  <div class="section-head"><p class="eyebrow">Framework</p><h2>Enterprise AI maturity</h2><p class="muted">${esc(ai.maturityNote)} <span class="badge neutral">My framework: concept</span></p></div>
  <ol class="levels">${ai.maturity.map((m) => `<li>${esc(m)}</li>`).join('')}</ol>
</div></section>`;
  return page({
    title: `AI: what I build and lead | ${site.name}`,
    description: 'AI-native team infrastructure, insight-to-action, signal-bound workflows, handoff automation, and agents and copilots, each with its current status.',
    path: '/ai/',
    body
  });
}

// ---------- Framework ----------
function frameworkPage() {
  const total = fw.domains.reduce((n, d) => n + d.items.length, 0);
  const body = `
<section class="page-head"><div class="wrap">
  <p class="eyebrow">Framework</p><h1>${esc(fw.title)}</h1>
  <p class="lede">${esc(fw.intro)}</p>
  <p class="muted"><span class="badge neutral">${esc(fw.meta)}</span></p>
</div></section>
<section class="block" style="padding-top:10px"><div class="wrap">
  <div class="section-head"><p class="eyebrow">The model</p><h2>How I frame business architecture</h2>
  <p class="muted">Every layer is designed and governed together, so technology is shaped by the business rather than the other way round.</p></div>
  <div class="fw-visual">
    <div>${layersHtml()}</div>
    <div><h3 class="mini-h">Modelling chain</h3>${chainHtml()}<h3 class="mini-h" style="margin-top:26px">Five layers of value</h3>${pyramidHtml()}</div>
  </div>
</div></section>
<section class="block alt"><div class="wrap">
  <div class="section-head"><p class="eyebrow">How I think</p><h2>Six ideas that run through all of it</h2></div>
  <div class="grid grid-3">${fw.principles.map((p) => `<div class="card top"><h3>${esc(p.title)}</h3><p>${esc(p.text)}</p></div>`).join('')}</div>
</div></section>
<section class="block"><div class="wrap">
  <div class="section-head"><p class="eyebrow">The library</p><h2>${total} frameworks across eight domains</h2></div>
  <div class="grid grid-2">${fw.domains.map((d) => `<div class="card"><h3>${esc(d.name)} <span class="badge neutral">${d.items.length}</span></h3><p class="muted">${esc(d.blurb)}</p><ul class="fw-list">${d.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>`).join('')}</div>
</div></section>
<section class="block alt"><div class="wrap">
  <div class="section-head"><p class="eyebrow">What I have done</p><h2>Where this has been applied</h2></div>
  <div class="grid grid-2">${fw.done.map((x) => `<div class="card top"><h3>${esc(x.area)}</h3><p>${esc(x.text)}</p></div>`).join('')}</div>
</div></section>
<section class="block"><div class="wrap">
  <div class="section-head"><p class="eyebrow">What I can do for you</p><h2>What I bring to a team</h2></div>
  <div class="grid grid-3">${fw.offers.map((x) => `<div class="card"><h3>${esc(x.title)}</h3><p>${esc(x.text)}</p></div>`).join('')}</div>
  <p class="note" style="margin-top:26px;font-size:1rem">${esc(fw.closing.split('Headless Revenue')[0])}<a href="${site.headlessRevenue}" rel="noopener">Headless Revenue</a>.</p>
  <div class="actions"><a class="btn btn-primary" href="/contact/">Get in touch</a><a class="btn btn-secondary" href="/experience/">See where I have done it</a></div>
</div></section>`;
  return page({
    title: `Revenue architecture framework | ${site.name}`,
    description: 'A library of around 50 revenue architecture frameworks: operating model, go-to-market, accounts, quote-to-cash, master data and data quality.',
    path: '/framework/',
    body
  });
}

// ---------- Lab ----------
function labIndex() {
  const body = `
<section class="page-head"><div class="wrap">
  <p class="eyebrow">${esc(lab.title)}</p><h1>${esc(lab.headline)}</h1>
  <p class="lede">${esc(lab.description)}</p>
  <p class="muted">${esc(lab.note)}</p>
</div></section>
<section class="block" style="padding-top:10px"><div class="wrap">
  <div class="grid grid-2">${lab.prototypes.map((x) => `<article class="card top"><p style="margin-bottom:8px"><span class="badge s-implemented">${esc(x.status)}</span></p><h3><a class="plain" href="/lab/${x.slug}/">${esc(x.title)}</a></h3><p>${esc(x.summary)}</p><ul class="tags" style="margin:14px 0">${x.tech.map((t) => `<li>${esc(t)}</li>`).join('')}</ul><div class="actions" style="margin-top:8px"><a class="btn btn-primary" href="/lab/${x.slug}/">Open the prototype</a></div></article>`).join('')}</div>
</div></section>
<section class="block alt"><div class="wrap">
  <div class="section-head"><p class="eyebrow">Production</p><h2>${esc(lab.agentsTitle)}</h2><p class="muted">${esc(lab.agentsIntro)}</p></div>
  <div class="grid grid-2">${lab.agents.map((x) => `<a class="card top card-link" href="/lab/${x.slug}/"><p style="margin-bottom:8px"><span class="badge s-production">${esc(x.status)}</span> <span class="badge">${esc(x.role)}</span></p><h3>${esc(x.title)}</h3><p>${esc(x.summary)}</p><span class="more">See how it works &rarr;</span></a>`).join('')}</div>
</div></section>`;
  return page({
    title: `Lab | ${site.name}`,
    description: lab.description,
    path: '/lab/',
    body
  });
}

function prototypePage(slug, root, scriptFile, extraNote) {
  const x = lab.prototypes.find((p) => p.slug === slug);
  const body = `
<section class="page-head"><div class="wrap">
  <p class="eyebrow"><a href="/lab/" style="color:inherit">Lab</a> / Prototype</p><h1>${esc(x.title)}</h1>
  <p class="lede">${esc(x.summary)}</p>
  <p><span class="badge s-implemented">${esc(x.status)}</span></p>
</div></section>
<section class="block" style="padding-top:10px"><div class="wrap">
  <div id="${root}"><noscript><p class="note">This prototype needs JavaScript.</p></noscript></div>
</div></section>
<section class="block alt"><div class="wrap grid grid-2">
  <div><h2>What it demonstrates</h2><ul class="fw-list">${x.demonstrates.map((d) => `<li>${esc(d)}</li>`).join('')}</ul></div>
  <div><h2>Under the hood</h2><ul class="fw-list">${x.underHood.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>${extraNote ? `<p class="note">${esc(extraNote)}</p>` : ''}</div>
</div></section>
<section class="block"><div class="wrap"><p class="lede" style="margin-bottom:0"><a href="/lab/">Back to the Lab</a> or <a href="/contact/">get in touch</a> to talk through how it works.</p></div></section>`;
  return page({
    title: `${x.title} | Lab | ${site.name}`,
    description: x.summary,
    path: `/lab/${slug}/`,
    body,
    scripts: [`/assets/lab/${scriptFile}`]
  });
}

function agentPage(slug) {
  const x = lab.agents.find((a) => a.slug === slug);
  const body = `
<section class="page-head"><div class="wrap">
  <p class="eyebrow"><a href="/lab/" style="color:inherit">Lab</a> / Agents in production</p><h1>${esc(x.title)}</h1>
  <p class="lede">${esc(x.summary)}</p>
  <p><span class="badge s-production">${esc(x.status)}</span> <span class="badge">${esc(x.role)}</span></p>
</div></section>
<section class="block" style="padding-top:10px"><div class="wrap">
  <h3 class="mini-h">How it flows</h3>
  <ol class="flow">${x.flow.map((f) => `<li>${esc(f)}</li>`).join('')}</ol>
</div></section>
<section class="block alt"><div class="wrap grid grid-2">
  <div><h2>What it does</h2><ul class="fw-list">${x.does.map((d) => `<li>${esc(d)}</li>`).join('')}</ul></div>
  <div><h2>${slug === 'sherlock' ? 'How it is designed' : 'How it is controlled'}</h2><ul class="fw-list">${x.design.map((d) => `<li>${esc(d)}</li>`).join('')}</ul></div>
</div></section>
<section class="block"><div class="wrap">
  <div class="card top" style="max-width:760px"><h3>My role</h3><p style="margin-bottom:0">Architected and designed under my leadership. Built by the team I led.</p></div>
  <p class="lede" style="margin:26px 0 0"><a href="/lab/">Back to the Lab</a> or <a href="/contact/">get in touch</a> to talk through how it works.</p>
</div></section>`;
  return page({
    title: `${x.title} | Lab | ${site.name}`,
    description: x.summary,
    path: `/lab/${slug}/`,
    body
  });
}

// ---------- Credentials ----------
function credentialsPage() {
  const certHtml = (c) => `<li class="cert"><img src="/logos/${c.logo}" alt="" width="30" height="30" loading="lazy"><div><strong>${esc(c.name)}</strong><span>${esc(c.vendor)}</span></div></li>`;
  const body = `
<section class="page-head"><div class="wrap">
  <p class="eyebrow">Credentials</p><h1>Certifications and platforms</h1>
  <p class="lede">The certifications I hold, and the platforms I implement, integrate and govern.</p>
</div></section>
<section class="block" style="padding-top:10px"><div class="wrap">
  <h2>Certifications</h2>
  ${certs.completed.map((g) => `<div class="cert-group">${esc(g.group)}</div><ul class="certs">${g.items.map(certHtml).join('')}</ul>`).join('')}
</div></section>
<section class="block alt"><div class="wrap">
  ${platformSection('h2')}
</div></section>`;
  return page({
    title: `Credentials | ${site.name}`,
    description: 'Salesforce, Claude, Gong, Zuora and Six Sigma certifications, and the revenue, contract and data platforms I work with.',
    path: '/credentials/',
    body
  });
}

// ---------- Contact ----------
function contactPage() {
  const body = `
<section class="page-head"><div class="wrap">
  <p class="eyebrow">Contact</p><h1>Get in touch</h1>
  <p class="lede">For leadership roles, speaking, or to connect professionally. Send a message and I will reply personally.</p>
</div></section>
<section class="block" style="padding-top:10px"><div class="wrap contact-grid">
  <div>
    <form name="contact" method="POST" action="/contact/" data-netlify="true" netlify-honeypot="bot-field" id="contact-form" onsubmit="return contactSubmit(event)">
      <input type="hidden" name="form-name" value="contact">
      <p style="position:absolute;left:-9999px" aria-hidden="true"><label>Do not fill this out: <input name="bot-field" tabindex="-1" autocomplete="off"></label></p>
      <div class="row"><label for="cf-name">Name</label><input type="text" id="cf-name" name="name" required autocomplete="name"></div>
      <div class="row"><label for="cf-email">Email</label><input type="email" id="cf-email" name="email" required autocomplete="email"></div>
      <div class="row"><label for="cf-message">Message</label><textarea id="cf-message" name="message" required></textarea></div>
      <button type="submit" class="btn btn-primary" id="contact-form-submit">Send message</button>
      <div id="contact-form-status" role="status"></div>
    </form>
  </div>
  <aside>
    <ul class="contact-list">
      <li><strong>LinkedIn</strong><br><a href="${site.linkedin}" target="_blank" rel="noopener noreferrer">Connect with me</a></li>
      <li><strong>Based in</strong><br>${esc(site.location)}</li>
    </ul>
    <div class="card"><h3>Commercial advisory</h3><p>Consulting and implementation enquiries are handled separately through <a href="${site.headlessRevenue}" rel="noopener">Headless Revenue</a>.</p></div>
  </aside>
</div></section>`;
  return page({
    title: `Contact | ${site.name}`,
    description: 'Contact Fábio Magalhães about leadership roles, speaking or professional networking.',
    path: '/contact/',
    body
  });
}

// ---------- Privacy ----------
function privacyPage() {
  const body = `
<section class="page-head"><div class="wrap"><p class="eyebrow">Legal</p><h1>Privacy policy</h1><p class="muted">Last updated: November 2026</p></div></section>
<section class="block" style="padding-top:10px"><div class="wrap prose">
<h2>Who I am</h2>
<p>This website is operated by ${esc(site.name)}, based in the United Kingdom. To get in touch, use the <a href="/contact/">contact form</a>.</p>
<h2>What information is collected</h2>
<p>Browsing this site does not require you to give any personal data. This site does not use advertising, analytics or visitor-identification trackers.</p>
<ul>
<li><strong>Contact form:</strong> name, email address and message, processed through Netlify Forms and used only to reply to you.</li>
<li><strong>Server logs:</strong> IP address and device information are collected automatically by the hosting provider (Netlify).</li>
<li><strong>Lab prototypes:</strong> if you use live AI generation in the AI Business Process Architect, the text you enter is sent through this site's backend to Anthropic to generate the result. Please do not enter confidential or personal information. The Enterprise AI Control Center uses synthetic data only and sends nothing.</li>
<li><strong>AI copilot:</strong> if you use the chat widget, the messages you type are sent through this site's backend to Anthropic (the Claude API) to generate a reply. Please do not enter sensitive personal data. The conversation is held in your browser for the current visit only.</li>
</ul>
<h2>How the information is used</h2>
<ul><li>To reply to messages sent through the contact form or the copilot.</li><li>To keep the site secure and working.</li></ul>
<p>Personal data is not sold, rented or shared for third-party marketing.</p>
<h2>Third-party services</h2>
<ul>
<li><strong>Netlify</strong>: hosting and contact form processing. <a href="https://www.netlify.com/privacy/" target="_blank" rel="noopener">netlify.com/privacy</a></li>
<li><strong>Anthropic</strong>: processes AI copilot messages to generate replies. <a href="https://www.anthropic.com/legal/privacy" target="_blank" rel="noopener">anthropic.com/legal/privacy</a></li>
</ul>
<h2>Cookies</h2>
<p>This site does not set advertising or analytics cookies. Your browser may store small items needed for basic functionality.</p>
<h2>Your rights (UK and EEA)</h2>
<p>Under UK GDPR and GDPR you can ask to access, correct or delete your personal data, or object to its processing. Send your request through the <a href="/contact/">contact form</a>.</p>
<h2>Changes</h2>
<p>This policy may be updated from time to time. The date above shows the latest revision.</p>
</div></section>`;
  return page({ title: `Privacy policy | ${site.name}`, description: 'How this website handles personal data.', path: '/privacy/', body });
}

// ---------- Build ----------
write('index.html', home());
write('experience/index.html', experiencePage());
write('portfolio/index.html', portfolioIndex());
for (const c of portfolio) write(`portfolio/${c.slug}/index.html`, caseStudyPage(c));
write('ai/index.html', aiPage());
write('lab/index.html', labIndex());
write('lab/process-architect/index.html', prototypePage('process-architect', 'pa-root', 'process-architect.js', 'Text you enter for live AI generation is sent to Anthropic. Do not enter confidential information.'));
for (const a of lab.agents) write(`lab/${a.slug}/index.html`, agentPage(a.slug));
write('lab/ai-control-center/index.html', prototypePage('ai-control-center', 'cc-root', 'control-center.js', 'Everything in this prototype is synthetic. Model prices are illustrative.'));
write('framework/index.html', frameworkPage());
write('credentials/index.html', credentialsPage());
write('contact/index.html', contactPage());
write('privacy/index.html', privacyPage());
fs.mkdirSync(path.join(OUT, 'assets'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'src', 'styles.css'), path.join(OUT, 'assets', 'styles.css'));
fs.copyFileSync(path.join(ROOT, 'src', 'site.js'), path.join(OUT, 'assets', 'site.js'));
fs.mkdirSync(path.join(OUT, 'assets', 'lab'), { recursive: true });
for (const f of fs.readdirSync(path.join(ROOT, 'src', 'lab'))) fs.copyFileSync(path.join(ROOT, 'src', 'lab', f), path.join(OUT, 'assets', 'lab', f));
fs.copyFileSync(path.join(ROOT, 'content', 'lab-scenarios.json'), path.join(OUT, 'assets', 'lab', 'scenarios.json'));
fs.copyFileSync(path.join(ROOT, 'content', 'lab-agents.json'), path.join(OUT, 'assets', 'lab', 'agents.json'));

// Copilot knowledge base, generated from the same content files as the site.
fs.mkdirSync(path.join(ROOT, 'netlify', 'functions', '_generated'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'netlify', 'functions', '_generated', 'knowledge.json'), JSON.stringify(buildKnowledge({ site, experience, portfolio, certifications: certs, tools, ai, lab, framework: fw, pillars }), null, 1));

const urls = ['/', '/experience/', '/portfolio/', ...portfolio.map((c) => `/portfolio/${c.slug}/`), '/ai/', '/lab/', ...lab.prototypes.map((x) => `/lab/${x.slug}/`), ...lab.agents.map((x) => `/lab/${x.slug}/`), '/framework/', '/credentials/', '/contact/', '/privacy/'];
write(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((u) => `  <url><loc>${site.url}${u}</loc></url>`)
    .join('\n')}\n</urlset>\n`
);
console.log(`Built ${urls.length} pages${PREVIEW ? ' (preview, noindex)' : ''}.`);
