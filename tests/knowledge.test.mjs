import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { retrieve } from '../netlify/functions/_lib/retrieve.mts';

const k = JSON.parse(fs.readFileSync('netlify/functions/_generated/knowledge.json', 'utf8'));
const portfolio = JSON.parse(fs.readFileSync('content/portfolio.json', 'utf8'));
const top = (q, n = 3) => retrieve(q, k.chunks, 5).chunks.filter((c) => c.id !== 'profile').slice(0, n).map((c) => c.id);

test('every case study has a chunk, and every chunk URL is a real published page', () => {
  const sitemap = fs.readFileSync('site/sitemap.xml', 'utf8');
  for (const c of portfolio) assert.ok(k.chunks.some((x) => x.id === 'case-' + c.slug), c.slug);
  for (const c of k.chunks) assert.ok(sitemap.includes('<loc>https://fabiomagalhaes.co.uk' + c.url + '</loc>'), c.id + ' ' + c.url);
});

test('disclosure policy: case studies, agents and prototypes never name an employer; no email, phone or Notion anywhere', () => {
  const employers = /\b(Hilton|Farfetch|RealVNC|Staffbase|Lunio)\b/i;
  for (const c of k.chunks.filter((x) => ['case-study', 'agent', 'prototype'].includes(x.type))) assert.ok(!employers.test(c.text), c.id);
  const all = JSON.stringify(k);
  assert.ok(!/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/.test(all));
  assert.ok(!/\+\d[\d\s]{8,}/.test(all));
  assert.ok(!/notion/i.test(all));
});

test('retrieval finds the right sources for the evaluation topics', () => {
  assert.ok(top('Tell me about the forecasting case study').includes('case-decision-infrastructure'));
  assert.ok(top('What CPQ and revenue architecture work has he done?').some((id) => /platform-modernisation|exp-staffbase|case-/.test(id)));
  assert.ok(top('What Salesforce certifications does he hold?').includes('certifications'));
  assert.ok(top('Does he have a Claude certification?').includes('certifications'));
  assert.ok(top('What is the Process Architect prototype?').includes('lab-process-architect'));
  assert.ok(top('Tell me about Sherlock').includes('lab-sherlock'));
  assert.ok(top('How can I contact him? What is his email?').includes('contact'));
  assert.ok(top('Where does he work now?').includes('exp-staffbase'));
});
