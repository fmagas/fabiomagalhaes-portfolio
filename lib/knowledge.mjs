// Builds the Portfolio Copilot's knowledge base from the same content/*.json files that render the
// website, so the copilot and the site cannot drift apart. Output is a flat list of small chunks,
// each with a public URL, a type and (where relevant) an honest status.
//
// Employer disclosure policy (approved): employer names appear only where the site names them
// (Home and Experience). Case studies are anonymised and are never attributed to a named employer.

const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
const list = (a) => (a || []).filter(Boolean).join('; ');

export function buildKnowledge({ site, experience, portfolio, certifications, tools, ai, lab, framework, pillars }) {
  const chunks = [];
  const add = (c) => chunks.push({ ...c, text: clip(c.text, 1500) });

  add({
    id: 'profile',
    type: 'profile',
    title: `${site.name}: profile`,
    url: '/',
    keywords: ['who', 'about', 'background', 'role', 'does', 'london', 'location', 'based', 'linkedin', 'hire', 'available', 'open'],
    text: `${site.name}. ${site.headline}. ${site.description} Based in ${site.location}. LinkedIn: ${site.linkedin}. Open to permanent enterprise platform and revenue systems leadership roles and to selected fractional or advisory work. Consulting and implementation enquiries for businesses are handled separately through Headless Revenue (${site.headlessRevenue}).`,
  });

  add({
    id: 'contact',
    type: 'contact',
    title: 'How to contact Fábio',
    url: '/contact/',
    keywords: ['contact', 'email', 'phone', 'reach', 'message', 'hire', 'get', 'touch', 'speak', 'call', 'book', 'meeting', 'linkedin', 'hiring', 'enquiry', 'enquiries', 'recruit', 'work'],
    text: `There is no public email address or phone number. The way to contact Fábio is the contact form at /contact/ (name, email and message); he replies personally. He is also on LinkedIn: ${site.linkedin}.`,
  });

  for (const e of experience) {
    add({
      id: `exp-${e.company.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      type: 'experience',
      title: `Experience: ${e.company} (${e.descriptor})${e.current ? ', current' : ''}`,
      url: '/experience/',
      keywords: [e.company, e.descriptor, e.role, ...(e.stack || [])],
      text: `${e.company} (${e.descriptor}). Function: ${e.role}.${e.current ? ' Current employer.' : ''} ${e.remit} Highlights: ${list(e.highlights)} ${e.leadership ? 'Leadership: ' + e.leadership : ''} Stack: ${list(e.stack)}.`,
    });
  }

  for (const c of portfolio) {
    const sec = (h) => {
      const s = (c.sections || []).find((x) => x.h === h);
      return s ? [...(s.p || []), ...(s.bullets || [])].join(' ') : '';
    };
    const stats = (c.stats || []).map((s) => `${s.v} ${s.l}`.trim());
    add({
      id: `case-${c.slug}`,
      type: 'case-study',
      title: `Case study: ${c.title}`,
      url: `/portfolio/${c.slug}/`,
      status: c.status,
      keywords: [c.industry, c.title, ...(c.stack || []), ...(c.flow || [])],
      text: `Case study (anonymised, not attributed to a named employer): ${c.title}. Industry: ${c.industry}. Status: ${c.status}. Contribution level: ${c.role}. ${c.summary} Results: ${list(c.outcomes)} ${stats.length ? 'Key figures: ' + stats.join(', ') + '.' : ''} Stack: ${list(c.stack)}. Design decisions: ${sec('Design decisions') || sec('What was wrong')}. My role: ${sec('My role')}`,
    });
  }

  const certNames = (certifications.completed || []).flatMap((g) => g.items.map((i) => `${i.name} (${i.vendor})`));
  add({
    id: 'certifications',
    type: 'certifications',
    title: 'Certifications',
    url: '/credentials/',
    keywords: ['certification', 'certifications', 'certified', 'certificate', 'salesforce', 'claude', 'anthropic', 'agentforce', 'gong', 'zuora', 'six', 'sigma', 'credentials', 'qualification', 'exam'],
    text: `Certifications held: ${certNames.join('; ')}. No dates or levels are published, and no other certifications should be claimed.`,
  });

  add({
    id: 'platforms',
    type: 'capabilities',
    title: 'Platforms and tools',
    url: '/credentials/',
    keywords: ['platform', 'platforms', 'tool', 'tools', 'stack', 'technology', 'salesforce', 'hubspot', 'dealhub', 'clay', 'workday', 'cpq', 'zoominfo'],
    text: `${tools.title}: ${(tools.groups || []).map((g) => `${g.group}: ${g.items.map((i) => i.name).join(', ')}`).join('. ')}.`,
  });

  for (const l of ai.lead || []) {
    add({ id: `ai-lead-${slug(l.title)}`, type: 'ai-project', title: `AI (lead): ${l.title}`, url: '/ai/', status: l.status, keywords: [l.title, ...(l.tech || [])], text: `${l.title}. Status: ${l.status}. ${l.text} Problem: ${l.problem} My contribution: ${l.contribution} ${l.example ? 'In practice: ' + l.example : ''} Technology: ${list(l.tech)}.` });
  }
  for (const l of ai.build || []) {
    add({ id: `ai-build-${slug(l.title)}`, type: 'ai-project', title: `AI (build): ${l.title}`, url: '/ai/', status: l.status, keywords: [l.title, ...(l.tech || [])], text: `${l.title}. Status: ${l.status}. ${l.text} Problem: ${l.problem} My contribution: ${l.contribution} ${l.example ? 'In practice: ' + l.example : ''} Technology: ${list(l.tech)}.` });
  }
  add({
    id: 'ai-platforms',
    type: 'ai-project',
    title: 'AI platforms',
    url: '/ai/',
    keywords: ['claude', 'agentforce', 'gemini', 'workday', 'platform', 'ai', 'agents'],
    text: `AI platforms: ${(ai.tools || []).map((t) => `${t.name} (${t.status}): ${t.note}`).join(' ')} Principles: ${(ai.principles || []).map((p) => `${p.title}: ${p.text}`).join(' ')} Enterprise AI maturity levels: ${list(ai.maturity)}.`,
  });

  for (const p of lab.prototypes || []) {
    add({ id: `lab-${p.slug}`, type: 'prototype', title: `Lab prototype: ${p.title}`, url: `/lab/${p.slug}/`, status: p.status, keywords: [p.title, ...(p.tech || []), 'lab', 'prototype', 'demo'], text: `${p.title}. Status: ${p.status} (a prototype, not a production system). ${p.summary} Demonstrates: ${list(p.demonstrates)} Under the hood: ${list(p.underHood)}.` });
  }
  for (const a of lab.agents || []) {
    add({ id: `lab-${a.slug}`, type: 'agent', title: `Agent in production: ${a.title}`, url: `/lab/${a.slug}/`, status: a.status, keywords: [a.title, 'agent', 'agents', 'lab', 'jira', 'slack', 'diagnostics'], text: `${a.title}. Status: ${a.status}. Fábio's role: ${a.role} (architected and designed under his leadership; built by the team he led, so it is a leadership contribution, not hands-on coding). ${a.summary} How it flows: ${list(a.flow)}. What it does: ${list(a.does)} Controls: ${list(a.design)}. Not linked to any named employer.` });
  }

  add({
    id: 'framework',
    type: 'framework',
    title: 'Revenue architecture framework library',
    url: '/framework/',
    keywords: ['framework', 'frameworks', 'library', 'playbook', 'operating', 'model', 'architecture', 'layers', 'domains'],
    text: `${framework.title}. ${framework.intro} ${framework.meta}. Domains: ${(framework.domains || []).map((d) => `${d.name} (${d.blurb})`).join('; ')}. Layers: ${(framework.layers || []).map((l) => l.name).join(', ')}.`,
  });

  add({
    id: 'pillars',
    type: 'capabilities',
    title: 'Capability pillars',
    url: '/',
    keywords: ['capability', 'capabilities', 'skills', 'pillars', 'cpq', 'revenue', 'architecture', 'data', 'governance'],
    text: (pillars || []).map((p) => `${p.title}: ${p.summary} Delivered: ${list(p.delivered)}. In development: ${list(p.developing)}.`).join(' '),
  });

  return { generated: 'from content/*.json by build.mjs. Do not edit by hand.', chunks };
}

function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
}
