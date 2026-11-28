// Lightweight retrieval over the generated knowledge chunks (30 chunks, about 30 KB in total).
// A vector database is not justified at this size: keyword scoring with a small synonym map is
// deterministic, free, easy to test, and keeps the whole knowledge base in the function bundle.

export interface Chunk {
  id: string;
  type: string;
  title: string;
  url: string;
  status?: string;
  keywords: string[];
  text: string;
}

const STOP = new Set(
  "the and for with that this what which who whom whose how does did has have had was were are his him her she you your about from into over onto than then them they their there where when why can could would should will just also any all not but out its tell me give list some more most much many very really please explain describe fabio fábio magalhaes magalhães".split(" ")
);

// Tiny domain synonym map: a query term pulls in related vocabulary.
const SYN: Record<string, string[]> = {
  cpq: ["quote", "quoting", "dealhub", "pricing", "revenue", "cloud", "approvals"],
  forecast: ["forecasting", "decision", "dashboards", "variance", "cadence"],
  arr: ["recurring", "revenue", "integrity", "renewal", "churn"],
  agent: ["agents", "sherlock", "jira", "production"],
  agents: ["agent", "sherlock", "jira", "production"],
  prototype: ["lab", "process", "architect", "control", "center"],
  prototypes: ["lab", "process", "architect", "control", "center"],
  copilot: ["copilots", "business", "service"],
  certification: ["certifications", "certified", "credentials"],
  certified: ["certifications", "certification", "credentials"],
  email: ["contact", "form"],
  phone: ["contact", "form"],
  reach: ["contact", "form"],
  hire: ["contact", "available", "open", "fractional"],
  job: ["role", "current", "function"],
  work: ["experience", "role", "current"],
  employer: ["experience", "current"],
  company: ["experience", "current"],
  compan: ["experience", "current"],
  hiring: ["contact", "available", "open", "fractional"],
  enquiry: ["contact", "form"],
  enquiries: ["contact", "form"],
  enquir: ["contact", "form"],
  current: ["staffbase", "experience"],
  currently: ["staffbase", "experience", "current"],
  previous: ["experience", "realvnc", "lunio", "farfetch", "hilton"],
  past: ["experience", "realvnc", "lunio", "farfetch", "hilton"],
  personal: ["role", "led", "owned", "team", "leadership"],
  hands: ["role", "led", "team", "leadership"],
  built: ["role", "led", "team", "production", "prototype"],
  governance: ["governing", "governed", "enterprise"],
};

export const stem = (w: string): string => {
  let s = w.toLowerCase().replace(/[^a-z0-9]/g, "");
  for (const suf of ["ations", "ation", "ings", "ing", "ies", "ed", "es", "s"]) {
    if (s.length > suf.length + 3 && s.endsWith(suf)) {
      s = s.slice(0, -suf.length);
      break;
    }
  }
  return s;
};

export function terms(q: string): string[] {
  const base = q
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^A-Za-z0-9]+/)
    .filter((w) => w.length > 2 && !STOP.has(w.toLowerCase()));
  const out = new Set<string>();
  for (const w of base) {
    out.add(stem(w));
    for (const s of SYN[w.toLowerCase()] || SYN[stem(w)] || []) out.add(stem(s));
  }
  return [...out].filter(Boolean);
}

// Question-intent routing: some questions are about a whole category rather than a keyword.
const INTENTS: { re: RegExp; type: string; boost: number }[] = [
  { re: /\b(compan\w*|employers?|worked|working|career|previous\w*|past|history|before|where\s+does)\b/i, type: "experience", boost: 6 },
  { re: /\b(certif\w*|credential\w*|qualif\w*)\b/i, type: "certifications", boost: 6 },
  { re: /\b(prototypes?|lab|demos?)\b/i, type: "prototype", boost: 5 },
  { re: /\b(agents?)\b/i, type: "agent", boost: 5 },
  { re: /\b(case\s+stud\w*|portfolio|results?)\b/i, type: "case-study", boost: 2 },
];

export function retrieve(query: string, chunks: Chunk[], k = 4): { chunks: Chunk[]; scores: Record<string, number> } {
  const qs = terms(query);
  const scores: Record<string, number> = {};
  for (const c of chunks) {
    if (c.id === "profile") continue;
    const kw = new Set(c.keywords.flatMap((x) => String(x).split(/[^A-Za-z0-9]+/)).map(stem));
    const title = new Set(c.title.split(/[^A-Za-z0-9]+/).map(stem));
    const body = c.text.toLowerCase();
    let score = 0;
    for (const t of qs) {
      if (kw.has(t)) score += 4;
      if (title.has(t)) score += 3;
      let n = 0;
      let i = body.indexOf(t);
      while (i !== -1 && n < 3) {
        n++;
        i = body.indexOf(t, i + t.length);
      }
      score += n;
    }
    for (const it of INTENTS) if (it.type === c.type && it.re.test(query)) score += it.boost;
    if (score > 0) scores[c.id] = score;
  }
  const ranked = chunks.filter((c) => scores[c.id]).sort((a, b) => scores[b.id] - scores[a.id]).slice(0, k);
  const profile = chunks.find((c) => c.id === "profile");
  return { chunks: profile ? [profile, ...ranked] : ranked, scores };
}
