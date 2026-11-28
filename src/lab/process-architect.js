/* AI Business Process Architect
   Describe a process (or pick a scenario) and get a structured, editable business architecture:
   swimlane diagram, details and JSON. Rendering uses textContent only (no innerHTML). */
(function () {
  var root = document.getElementById('pa-root');
  if (!root) return;

  var MAX = 700;
  var state = { arch: null, mode: '', scenarios: [], busy: false, tab: 'diagram', pending: null };

  // ---------- tiny DOM helper ----------
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === false || v == null) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.indexOf('on') === 0) el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) {
      if (c == null || c === false) return;
      el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return el;
  }
  var NS = 'http://www.w3.org/2000/svg';
  function s(tag, attrs, kids) {
    var el = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  var uid = (function () { var n = 100; return function (p) { n += 1; return p + n; }; })();

  // ---------- model helpers ----------
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function actorName(id) { var a = state.arch.actors.filter(function (x) { return x.id === id; })[0]; return a ? a.name : id; }
  function repair() {
    var a = state.arch;
    var actorIds = a.actors.map(function (x) { return x.id; });
    var sysNames = a.systems.map(function (x) { return x.name; });
    a.stages.forEach(function (st, i) {
      if (!st.id) st.id = 's' + (i + 1);
      if (actorIds.indexOf(st.actor) < 0) st.actor = actorIds[0] || '';
      if (sysNames.indexOf(st.system) < 0) st.system = sysNames[0] || '';
    });
    var stageIds = a.stages.map(function (x) { return x.id; });
    ['exceptions', 'automation', 'approvals'].forEach(function (k) {
      a[k] = (a[k] || []).filter(function (x) { return stageIds.indexOf(x.stage) >= 0; });
    });
    a.handoffs = (a.handoffs || []).filter(function (x) { return actorIds.indexOf(x.from) >= 0 && actorIds.indexOf(x.to) >= 0; });
  }
  function validArch(a) {
    if (!a || typeof a !== 'object') return 'The JSON is not an object.';
    var need = ['actors', 'systems', 'stages', 'rules', 'validations', 'dataDependencies', 'handoffs', 'exceptions', 'automation', 'approvals'];
    for (var i = 0; i < need.length; i++) if (!Array.isArray(a[need[i]])) return 'Missing list: ' + need[i];
    if (a.stages.length < 2) return 'At least two stages are needed.';
    if (a.actors.length < 1) return 'At least one actor is needed.';
    return '';
  }

  // ---------- layout ----------
  var status = h('p', { class: 'pa-status', role: 'status' });
  var ta = h('textarea', { id: 'pa-input', maxlength: String(MAX), rows: '4', 'aria-label': 'Business process description', placeholder: 'Describe a business process in a sentence or two…' });
  var count = h('span', { class: 'pa-count', text: '0 / ' + MAX });
  var scenarioRow = h('div', { class: 'pa-scenarios' });
  var genBtn = h('button', { class: 'btn btn-primary', type: 'button', text: 'Generate with AI', onclick: generate });
  var results = h('div', { class: 'pa-results', hidden: '' });

  ta.addEventListener('input', function () { count.textContent = ta.value.length + ' / ' + MAX; });

  root.appendChild(h('div', { class: 'pa-panel' }, [
    h('label', { for: 'pa-input', class: 'pa-label', text: 'Process description' }),
    ta,
    h('div', { class: 'pa-row' }, [count]),
    h('p', { class: 'pa-label', text: 'Or start from a scenario' }),
    scenarioRow,
    h('div', { class: 'actions', style: 'margin-top:16px' }, [genBtn]),
    h('p', { class: 'pa-note', text: 'AI generation sends your text to Anthropic through a serverless function. Please do not enter confidential or personal information. Scenarios load instantly and use no AI.' }),
    status
  ]));
  root.appendChild(results);

  function setStatus(msg, kind) { status.textContent = msg || ''; status.className = 'pa-status' + (kind ? ' ' + kind : ''); }

  // ---------- scenarios ----------
  fetch('/assets/lab/scenarios.json').then(function (r) { return r.json(); }).then(function (list) {
    state.scenarios = list;
    list.forEach(function (sc) {
      scenarioRow.appendChild(h('button', { class: 'pa-chip', type: 'button', text: sc.label, onclick: function () {
        ta.value = sc.input; count.textContent = ta.value.length + ' / ' + MAX;
        load(clone(sc.architecture), 'Scenario: ' + sc.label + ' (precomputed, no AI call)');
        setStatus('Loaded the scenario. You can edit anything, or press Generate with AI to interpret the text above live.', 'ok');
      } }, []));
    });
  }).catch(function () { scenarioRow.appendChild(h('span', { class: 'pa-note', text: 'Scenarios could not be loaded.' })); });

  // ---------- AI generation ----------
  function generate() {
    if (state.busy) return;
    var text = ta.value.trim();
    if (text.length < 20) { setStatus('Please describe the process in at least a sentence.', 'err'); return; }
    state.busy = true; genBtn.disabled = true; ta.readOnly = true; genBtn.textContent = 'Generating…';
    var started = Date.now();
    function tick() {
      var s = Math.round((Date.now() - started) / 1000);
      setStatus('Generating with AI (' + s + 's). Live generation usually takes 20 to 40 seconds. Please keep this page open.');
    }
    tick();
    var timer = setInterval(tick, 1000);
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var abortTimer = setTimeout(function () { if (ctl) ctl.abort(); }, 70000);
    fetch('/api/process-architect', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text }), signal: ctl ? ctl.signal : undefined })
      .then(function (r) {
        // The edge rate limiter answers with a non-JSON 429, so tolerate any body.
        return r.text().then(function (t) {
          var j = null; try { j = JSON.parse(t); } catch (e) { /* not JSON */ }
          if (!j && r.status === 429) j = { error: 'rate_limited' };
          return { ok: r.ok, status: r.status, body: j };
        });
      })
      .then(function (res) {
        if (res.ok && res.body.architecture) {
          load(res.body.architecture, 'AI generated');
          setStatus('Generated. Inspect and edit any part, and the diagram and JSON update.', 'ok');
        } else {
          var e = (res.body && res.body.error) || '';
          var msg = {
            not_a_process: 'That does not read as a business process. Try describing who does what, in which order.',
            rate_limited: 'You have reached the limit for live AI generation (6 per 10 minutes). Please wait a few minutes, or try a scenario instead.',
            daily_limit: 'Live AI generation has reached its daily limit. Try a scenario instead.',
            busy: 'Several people are generating right now. Please try again in a few seconds.',
            service_unavailable: 'Live AI generation is temporarily unavailable. Try a scenario instead.',
            forbidden: 'Live AI generation is only available from this website.',
            payload_too_large: 'That description is too long.',
            too_long: 'Please keep the description under ' + MAX + ' characters.',
            too_short: 'Please describe the process in at least a sentence.',
            not_configured: 'Live AI generation is not available here. Try a scenario instead.'
          }[e] || 'Live AI generation is unavailable right now. Try a scenario instead.';
          setStatus(msg, 'err');
        }
      })
      .catch(function (err) { setStatus(err && err.name === 'AbortError' ? 'That took too long and was stopped. Please try again, or try a scenario.' : 'Could not reach the AI service. Try a scenario instead.', 'err'); })
      .then(function () { clearInterval(timer); clearTimeout(abortTimer); ta.readOnly = false; state.busy = false; genBtn.disabled = false; genBtn.textContent = 'Generate with AI'; });
  }

  // ---------- load + render ----------
  function load(arch, mode) {
    state.arch = arch; state.mode = mode; repair();
    results.hidden = false;
    renderResults();
    results.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  var panes = {};
  function renderResults() {
    results.textContent = '';
    var a = state.arch;
    results.appendChild(h('div', { class: 'pa-head' }, [
      h('h2', { text: a.title || 'Business process' }),
      h('p', { text: a.summary || '' }),
      h('span', { class: 'badge neutral', text: state.mode })
    ]));
    var tabs = h('div', { class: 'pa-tabs', role: 'tablist' });
    [['diagram', 'Diagram'], ['details', 'Details'], ['json', 'JSON']].forEach(function (t) {
      tabs.appendChild(h('button', { class: 'pa-tab' + (state.tab === t[0] ? ' on' : ''), type: 'button', role: 'tab', 'aria-selected': String(state.tab === t[0]), text: t[1], onclick: function () { state.tab = t[0]; renderResults(); } }));
    });
    results.appendChild(tabs);
    if (state.tab === 'diagram') results.appendChild(diagramPane());
    if (state.tab === 'details') results.appendChild(detailsPane());
    if (state.tab === 'json') results.appendChild(jsonPane());
  }

  // ---------- diagram ----------
  function wrap(text, n) {
    var words = String(text).split(/\s+/), lines = [], cur = '';
    words.forEach(function (w) { if ((cur + ' ' + w).trim().length > n && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); });
    if (cur) lines.push(cur);
    return lines.slice(0, 3);
  }
  function diagramPane() {
    var a = state.arch, laneH = 112, labelW = 150, colW = 184, nodeW = 156, nodeH = 66, pad = 14;
    var lanes = a.actors, n = a.stages.length;
    var W = labelW + 30 + n * colW, H = lanes.length * laneH + pad * 2;
    var svg = s('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, style: 'max-width:' + W + 'px', role: 'img', 'aria-label': 'Swimlane diagram of ' + (a.title || 'the process') + ' with ' + n + ' stages across ' + lanes.length + ' actors' });
    svg.appendChild(s('defs', {}, [s('marker', { id: 'arr', viewBox: '0 0 10 10', refX: '9', refY: '5', markerWidth: '7', markerHeight: '7', orient: 'auto-start-reverse' }, [s('path', { d: 'M 0 0 L 10 5 L 0 10 z', fill: '#0f1f3d' })])]));
    lanes.forEach(function (ac, i) {
      var y = pad + i * laneH;
      svg.appendChild(s('rect', { x: 0, y: y, width: W, height: laneH, fill: i % 2 ? '#ffffff' : '#f6f7f9', stroke: '#e2e6ee' }));
      svg.appendChild(s('rect', { x: 0, y: y, width: labelW, height: laneH, fill: '#0f1f3d', opacity: i % 2 ? '0.94' : '1' }));
      wrap(ac.name, 18).forEach(function (line, li) {
        svg.appendChild(s('text', { x: 12, y: y + laneH / 2 - 8 + li * 15, fill: '#ffffff', 'font-size': '13', 'font-weight': '700', 'font-family': 'system-ui, sans-serif' }, [line]));
      });
    });
    function pos(i) {
      var lane = Math.max(0, lanes.map(function (x) { return x.id; }).indexOf(a.stages[i].actor));
      return { x: labelW + 20 + i * colW, y: pad + lane * laneH + (laneH - nodeH) / 2, lane: lane };
    }
    for (var i = 0; i < n - 1; i++) {
      var p1 = pos(i), p2 = pos(i + 1);
      var x1 = p1.x + nodeW, y1 = p1.y + nodeH / 2, x2 = p2.x, y2 = p2.y + nodeH / 2, xm = x1 + (x2 - x1) / 2;
      var hand = p1.lane !== p2.lane;
      svg.appendChild(s('path', { d: 'M ' + x1 + ' ' + y1 + ' H ' + xm + ' V ' + y2 + ' H ' + (x2 - 2), fill: 'none', stroke: hand ? '#0f766e' : '#0f1f3d', 'stroke-width': '2', 'stroke-dasharray': hand ? '6 4' : '', 'marker-end': 'url(#arr)' }));
      if (hand) svg.appendChild(s('text', { x: xm + 4, y: (y1 + y2) / 2 + 4, fill: '#0b5a54', 'font-size': '10', 'font-weight': '700', 'font-family': 'system-ui, sans-serif' }, ['handoff']));
    }
    a.stages.forEach(function (st, i) {
      var p = pos(i);
      svg.appendChild(s('rect', { x: p.x, y: p.y, width: nodeW, height: nodeH, rx: 9, fill: '#ffffff', stroke: st.approval ? '#b45309' : '#0f1f3d', 'stroke-width': st.approval ? '2.5' : '1.6' }));
      svg.appendChild(s('circle', { cx: p.x + 4, cy: p.y + 4, r: 11, fill: '#0f1f3d' }));
      svg.appendChild(s('text', { x: p.x + 4, y: p.y + 8, 'text-anchor': 'middle', fill: '#ffffff', 'font-size': '11', 'font-weight': '700', 'font-family': 'system-ui, sans-serif' }, [String(i + 1)]));
      var lines = wrap(st.name, 21);
      lines.forEach(function (line, li) {
        svg.appendChild(s('text', { x: p.x + nodeW / 2, y: p.y + 22 + li * 15 - (lines.length - 1) * 4, 'text-anchor': 'middle', fill: '#161b26', 'font-size': '12', 'font-weight': '600', 'font-family': 'system-ui, sans-serif' }, [line]));
      });
      if (st.approval) svg.appendChild(s('path', { d: 'M ' + (p.x + nodeW - 12) + ' ' + (p.y + 3) + ' l 9 9 l -9 9 l -9 -9 z', fill: '#b45309' }));
      if (st.automatable) {
        svg.appendChild(s('circle', { cx: p.x + 14, cy: p.y + nodeH - 11, r: 8, fill: '#0f766e' }));
        svg.appendChild(s('text', { x: p.x + 14, y: p.y + nodeH - 7, 'text-anchor': 'middle', fill: '#ffffff', 'font-size': '10', 'font-weight': '700', 'font-family': 'system-ui, sans-serif' }, ['A']));
      }
      svg.appendChild(s('text', { x: p.x + nodeW - 6, y: p.y + nodeH - 6, 'text-anchor': 'end', fill: '#5b6475', 'font-size': '10', 'font-family': 'system-ui, sans-serif' }, [(st.system || '').slice(0, 24)]));
    });
    return h('div', {}, [
      h('div', { class: 'pa-diagram' }, [svg]),
      h('ul', { class: 'pa-legend' }, [
        h('li', { text: 'Numbered box: process stage, with its system underneath' }),
        h('li', { text: 'Amber outline and diamond: human approval' }),
        h('li', { text: 'Green A: automation candidate' }),
        h('li', { text: 'Dashed green arrow: handoff between actors' })
      ])
    ]);
  }

  // ---------- details editor ----------
  function selectEl(opts, value, onchange, label) {
    var sel = h('select', { 'aria-label': label, onchange: function () { onchange(sel.value); } });
    opts.forEach(function (o) { var op = h('option', { value: o[0], text: o[1] }); if (o[0] === value) op.selected = true; sel.appendChild(op); });
    return sel;
  }
  function actorOpts() { return state.arch.actors.map(function (x) { return [x.id, x.name]; }); }
  function stageOpts() { return state.arch.stages.map(function (x, i) { return [x.id, (i + 1) + '. ' + x.name]; }); }
  function systemOpts() { return state.arch.systems.map(function (x) { return [x.name, x.name]; }); }

  var SECTIONS = [
    { key: 'actors', title: 'Actors and responsibilities', fields: [['name', 'Name', 'text'], ['responsibility', 'Responsibility', 'text']], make: function () { return { id: uid('a'), name: 'New actor', responsibility: '' }; }, structural: true },
    { key: 'systems', title: 'Systems involved', fields: [['name', 'System', 'text'], ['role', 'Role', 'text']], make: function () { return { name: 'New system', role: '' }; }, structural: true },
    { key: 'stages', title: 'Process stages', fields: [['name', 'Stage', 'text'], ['actor', 'Actor', 'actor'], ['system', 'System', 'system'], ['description', 'Description', 'text'], ['approval', 'Human approval', 'check'], ['automatable', 'Automation candidate', 'check']], make: function () { return { id: uid('s'), name: 'New stage', actor: state.arch.actors[0] ? state.arch.actors[0].id : '', system: state.arch.systems[0] ? state.arch.systems[0].name : '', description: '', approval: false, automatable: false }; }, structural: true },
    { key: 'rules', title: 'Business rules', list: true },
    { key: 'validations', title: 'Validation requirements', list: true },
    { key: 'dataDependencies', title: 'Data dependencies', fields: [['data', 'Data', 'text'], ['from', 'From', 'text'], ['to', 'To', 'text']], make: function () { return { data: 'New data item', from: '', to: '' }; } },
    { key: 'handoffs', title: 'Handoffs', fields: [['from', 'From', 'actor'], ['to', 'To', 'actor'], ['trigger', 'Trigger', 'text']], make: function () { var a = state.arch.actors; return { from: a[0].id, to: (a[1] || a[0]).id, trigger: '' }; } },
    { key: 'exceptions', title: 'Exceptions', fields: [['stage', 'Stage', 'stage'], ['condition', 'Condition', 'text'], ['handling', 'Handling', 'text']], make: function () { return { stage: state.arch.stages[0].id, condition: '', handling: '' }; } },
    { key: 'automation', title: 'Automation opportunities', fields: [['stage', 'Stage', 'stage'], ['idea', 'Opportunity', 'text']], make: function () { return { stage: state.arch.stages[0].id, idea: '' }; } },
    { key: 'approvals', title: 'Human approval requirements', fields: [['stage', 'Stage', 'stage'], ['approver', 'Approver', 'text'], ['reason', 'Reason', 'text']], make: function () { return { stage: state.arch.stages[0].id, approver: '', reason: '' }; } }
  ];

  function detailsPane() {
    var wrapEl = h('div', { class: 'pa-details' });
    wrapEl.appendChild(h('p', { class: 'pa-note', text: 'Edit any field. The diagram and JSON update. Add or remove rows with the buttons.' }));
    SECTIONS.forEach(function (sec) {
      var list = state.arch[sec.key];
      var body = h('div', { class: 'pa-rows' });
      list.forEach(function (item, idx) {
        var row = h('div', { class: 'pa-rowitem' });
        if (sec.list) {
          row.appendChild(h('input', { type: 'text', value: item, 'aria-label': sec.title + ' ' + (idx + 1), oninput: function (e) { list[idx] = e.target.value; touch(); } }));
        } else {
          sec.fields.forEach(function (f) {
            var key = f[0], type = f[2], label = f[1], cell = h('label', { class: 'pa-cell' + (type === 'check' ? ' chk' : '') });
            if (type === 'text') cell.appendChild(h('input', { type: 'text', value: item[key] || '', 'aria-label': label, placeholder: label, oninput: function (e) { item[key] = e.target.value; touch(); } }));
            else if (type === 'check') { cell.appendChild(h('input', { type: 'checkbox', checked: !!item[key], onchange: function (e) { item[key] = e.target.checked; touch(); } })); cell.appendChild(h('span', { text: label })); }
            else {
              var opts = type === 'actor' ? actorOpts() : type === 'stage' ? stageOpts() : systemOpts();
              cell.appendChild(selectEl(opts, item[key], function (v) { item[key] = v; touch(); }, label));
            }
            row.appendChild(cell);
          });
        }
        row.appendChild(h('button', { class: 'pa-del', type: 'button', 'aria-label': 'Remove row', text: 'Remove', onclick: function () { list.splice(idx, 1); repair(); renderResults(); } }));
        body.appendChild(row);
      });
      var add = h('button', { class: 'btn btn-secondary pa-add', type: 'button', text: 'Add', onclick: function () {
        if (sec.list) list.push(''); else list.push(sec.make());
        repair(); renderResults();
      } });
      wrapEl.appendChild(h('details', { class: 'pa-sec', open: '' }, [h('summary', { text: sec.title + ' (' + list.length + ')' }), body, add]));
    });
    return wrapEl;
  }
  var touchTimer;
  function touch() { clearTimeout(touchTimer); touchTimer = setTimeout(function () { /* model updated in place; diagram and JSON render on next tab view */ }, 0); }

  // ---------- JSON ----------
  function jsonPane() {
    var box = h('textarea', { class: 'pa-json', rows: '22', spellcheck: 'false', 'aria-label': 'Architecture JSON' });
    box.value = JSON.stringify(state.arch, null, 2);
    var msg = h('p', { class: 'pa-status', role: 'status' });
    var actions = h('div', { class: 'actions' }, [
      h('button', { class: 'btn btn-primary', type: 'button', text: 'Apply JSON', onclick: function () {
        try {
          var parsed = JSON.parse(box.value), err = validArch(parsed);
          if (err) { msg.textContent = err; msg.className = 'pa-status err'; return; }
          state.arch = parsed; state.mode = 'Edited JSON'; repair(); state.tab = 'diagram'; renderResults();
        } catch (e) { msg.textContent = 'Invalid JSON: ' + e.message; msg.className = 'pa-status err'; }
      } }),
      h('button', { class: 'btn btn-secondary', type: 'button', text: 'Copy', onclick: function () { navigator.clipboard.writeText(box.value).then(function () { msg.textContent = 'Copied.'; msg.className = 'pa-status ok'; }); } }),
      h('button', { class: 'btn btn-secondary', type: 'button', text: 'Download', onclick: function () {
        var blob = new Blob([box.value], { type: 'application/json' });
        var a = h('a', { href: URL.createObjectURL(blob), download: 'business-architecture.json' });
        document.body.appendChild(a); a.click(); a.remove();
      } })
    ]);
    return h('div', {}, [box, actions, msg]);
  }
})();
