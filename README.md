# fabiomagalhaes.co.uk

Personal portfolio. Static site built from `content/*.json` and `src/` into `site/`.

- Build: `node build.mjs` (production) or `node build.mjs --preview` (adds noindex for draft previews)
- Publish folder: `site/` only. Never deploy the repo root.
- Deploy: `netlify deploy --prod --dir=site`
- Private files (evidence register, scripts with secrets) live in `_local/`, which is gitignored.
