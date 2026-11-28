/* Enterprise AI Control Center: a working prototype on synthetic data.
   Registry, instructions, ownership, models, tool permissions, RBAC, approvals,
   execution history, token use and cost, audit log and errors. Rendering uses textContent only. */
(function () {
  var root = document.getElementById('cc-root');
  if (!root) return;

  var D, S; // data, state
  function h(tag, attrs, kids) {
    var el = document.createElement(tag); attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k]; if (v === false || v == null) return;
      if (k === 'class') el.className = v; else if (k === 'text') el.textContent = v;
      else if (k.indexOf('on') === 0) el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v; else if (k === 'checked') el.checked = !!v; else if (k === 'disabled') el.disabled = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c == null || c === false) return; el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  // ---------- seeded history ----------
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  var DAY = 86400000;
  function model(id) { return D.models.filter(function (m) { return m.id === id; })[0]; }
  function cost(modelId, tin, tout) { var m = model(modelId); return tin / 1e6 * m.inPerM + tout / 1e6 * m.outPerM; }
  function money(n) { return '$' + (n < 10 ? n.toFixed(2) : n.toFixed(0)); }
  function num(n) { return n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(Math.round(n)); }
  function when(ts) { return new Date(ts).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }

  function seed() {
    var r = rng(20260301), now = Date.now(), runs = [], id = 1000;
    var triggers = ['CRM event', 'Scheduled', 'Manual', 'API call'];
    S.agents.forEach(function (a) {
      var lastDay = a.status === 'paused' ? 4 : 0, firstDay = a.status === 'staging' ? 6 : 13;
      for (var d = firstDay; d >= lastDay; d--) {
        var n = Math.round(a.runsPerDay * (0.6 + r() * 0.8) * (a.status === 'staging' ? 0.4 : 1));
        for (var i = 0; i < n; i++) {
          var ts = now - d * DAY - r() * DAY * 0.95; if (ts > now) ts = now - 60000 * r() * 60;
          var run = { id: 'run-' + (id++), agent: a.id, ts: ts, trigger: triggers[Math.floor(r() * 4)], tin: Math.round(a.avgIn * (0.7 + r() * 0.6)), tout: Math.round(a.avgOut * (0.7 + r() * 0.6)), ms: Math.round(1500 + r() * 12000), status: 'success', error: '', decidedBy: '' };
          if (r() < a.errorRate) { run.status = 'error'; run.error = D.errors[Math.floor(r() * D.errors.length)]; }
          else if (r() < a.approvalRate) { run.status = r() < 0.86 ? 'approved' : 'rejected'; run.decidedBy = 'Approver (synthetic)'; }
          runs.push(run);
        }
      }
    });
    runs.sort(function (x, y) { return y.ts - x.ts; });
    // a few pending approvals from the last hours
    S.agents.filter(function (a) { return a.approvalRate > 0 && a.status !== 'paused'; }).forEach(function (a, k) {
      for (var j = 0; j < (k % 2 ? 1 : 2); j++) {
        runs.unshift({ id: 'run-' + (id++), agent: a.id, ts: now - (j + 1) * 1800000 - k * 600000, trigger: 'CRM event', tin: Math.round(a.avgIn), tout: Math.round(a.avgOut), ms: 6000, status: 'awaiting_approval', error: '', decidedBy: '' });
      }
    });
    S.runs = runs; S.nextId = id;
    var base = now - 11 * DAY;
    S.audit = [
      [base, 'j.carter (Admin)', 'deal-desk-triage', 'Model changed from Model L to Model M'],
      [base + 3 * 3600000, 'j.carter (Admin)', 'deal-desk-triage', 'Tool permission CPQ changed from read to write'],
      [base + 1 * DAY, 'm.okafor (Admin)', 'pipeline-hygiene', 'Instructions updated, version 11'],
      [base + 2 * DAY, 'm.okafor (Admin)', 'data-steward', 'Approval policy set to always'],
      [base + 3 * DAY, 'j.carter (Admin)', 'handover-brief', 'Environment set to staging'],
      [base + 4 * DAY, 'l.santos (Approver)', 'data-steward', 'Approved a merge proposal'],
      [base + 5 * DAY, 'm.okafor (Admin)', 'meeting-prep', 'Agent paused after repeated tool timeouts'],
      [base + 6 * DAY, 'j.carter (Admin)', 'renewal-risk', 'Billing access reduced from write to read'],
      [base + 7 * DAY, 'l.santos (Approver)', 'deal-desk-triage', 'Rejected an approval route change'],
      [base + 8 * DAY, 'j.carter (Admin)', 'contract-summariser', 'Model changed from Model M to Model L']
    ].map(function (e) { return { ts: e[0], who: e[1], agent: e[2], text: e[3] }; });
  }

  // ---------- state helpers ----------
  function agent(id) { return S.agents.filter(function (a) { return a.id === id; })[0]; }
  function role() { return D.roles.filter(function (r) { return r.id === S.role; })[0]; }
  function can(action, a) { var ok = role().can.indexOf(action) >= 0; if (ok && action === 'run' && a) ok = a.runRoles.indexOf(S.role) >= 0; return ok; }
  function log(agentId, text) { S.audit.unshift({ ts: Date.now(), who: 'You (' + role().name + ')', agent: agentId, text: text }); }
  function window14(list) { var from = Date.now() - 14 * DAY; return list.filter(function (r) { return r.ts >= from; }); }
  function runCost(r) { return cost(agent(r.agent).model, r.tin, r.tout); }
  function totals(list) {
    var t = { runs: list.length, tin: 0, tout: 0, cost: 0, errors: 0, pending: 0 };
    list.forEach(function (r) { t.tin += r.tin; t.tout += r.tout; t.cost += runCost(r); if (r.status === 'error') t.errors++; if (r.status === 'awaiting_approval') t.pending++; });
    return t;
  }
  function rerender() { var y = window.scrollY; render(); window.scrollTo(0, y); }

  // ---------- small UI parts ----------
  function chip(text, kind) { return h('span', { class: 'cc-chip ' + (kind || ''), text: text }); }
  function statusChip(st) { var k = { success: 'ok', approved: 'ok', error: 'err', rejected: 'warn', awaiting_approval: 'wait' }[st] || ''; return chip(st.replace('_', ' '), k); }
  function table(head, rows) {
    return h('div', { class: 'cc-tablewrap' }, [h('table', { class: 'cc-table' }, [h('thead', {}, [h('tr', {}, head.map(function (x) { return h('th', { text: x }); }))]), h('tbody', {}, rows)])]);
  }
  function tr(cells) { return h('tr', {}, cells.map(function (c) { return h('td', {}, [typeof c === 'string' ? document.createTextNode(c) : c]); })); }
  function bars(items, labelFn) {
    var max = Math.max.apply(null, items.map(function (i) { return i.a + i.b; })) || 1;
    return h('div', { class: 'cc-bars', role: 'img', 'aria-label': 'Daily token consumption, input and output' }, items.map(function (i) {
      return h('div', { class: 'cc-bar', title: i.title }, [
        h('div', { class: 'cc-barstack' }, [h('div', { class: 'cc-seg out', style: 'height:' + (i.b / max * 100) + '%' }), h('div', { class: 'cc-seg in', style: 'height:' + (i.a / max * 100) + '%' })]),
        h('span', { text: i.label })
      ]);
    }));
  }
  function daily(list) {
    var out = [];
    for (var d = 13; d >= 0; d--) {
      var from = Date.now() - (d + 1) * DAY, to = Date.now() - d * DAY, a = 0, b = 0;
      list.forEach(function (r) { if (r.ts >= from && r.ts < to) { a += r.tin; b += r.tout; } });
      var dt = new Date(to - 3600000);
      out.push({ a: a, b: b, label: String(dt.getDate()), title: dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) + ': ' + num(a) + ' in, ' + num(b) + ' out' });
    }
    return out;
  }
  function decide(run, approve) {
    var a = agent(run.agent);
    if (!can('approve')) return;
    run.status = approve ? 'approved' : 'rejected'; run.decidedBy = 'You (' + role().name + ')';
    log(a.id, (approve ? 'Approved' : 'Rejected') + ' ' + run.id);
    rerender();
  }
  function approvalRow(run) {
    var a = agent(run.agent);
    var ok = can('approve');
    return tr([a.name, when(run.ts), run.trigger, money(runCost(run)),
      h('span', { class: 'cc-actions' }, [
        h('button', { class: 'cc-btn', type: 'button', text: 'Approve', disabled: !ok, title: ok ? '' : 'Your role cannot approve', onclick: function () { decide(run, true); } }),
        h('button', { class: 'cc-btn ghost', type: 'button', text: 'Reject', disabled: !ok, title: ok ? '' : 'Your role cannot approve', onclick: function () { decide(run, false); } })
      ])]);
  }
  function auditTable(list) {
    return table(['When', 'Who', 'Agent', 'Event'], list.slice(0, 25).map(function (e) { return tr([when(e.ts), e.who, e.agent === 'all' ? 'All' : (agent(e.agent) || { name: e.agent }).name, e.text]); }));
  }

  // ---------- views ----------
  function dashboard() {
    var w = window14(S.runs), pend = S.runs.filter(function (r) { return r.status === 'awaiting_approval'; });
    var byAgent = S.agents.map(function (a) { return { a: a, c: totals(w.filter(function (r) { return r.agent === a.id; })).cost }; }).sort(function (x, y) { return y.c - x.c; });
    var maxC = byAgent[0].c || 1;
    var errs = w.filter(function (r) { return r.status === 'error'; }).slice(0, 8);
    return h('div', {}, [
      h('h3', { text: 'Token consumption, last 14 days' }),
      bars(daily(w)),
      h('p', { class: 'cc-legend' }, [chip('input', 'in'), ' ', chip('output', 'out')]),
      h('h3', { text: 'Estimated cost by agent' }),
      h('div', { class: 'cc-hbars' }, byAgent.map(function (x) { return h('div', { class: 'cc-hbar' }, [h('span', { text: x.a.name }), h('div', {}, [h('div', { class: 'cc-hfill', style: 'width:' + (x.c / maxC * 100) + '%' })]), h('strong', { text: money(x.c) })]); })),
      h('h3', { text: 'Approvals waiting (' + pend.length + ')' }),
      pend.length ? table(['Agent', 'Requested', 'Trigger', 'Est. cost', 'Decision'], pend.map(approvalRow)) : h('p', { class: 'muted', text: 'Nothing waiting for approval.' }),
      h('h3', { text: 'Recent errors' }),
      errs.length ? table(['Agent', 'When', 'Error'], errs.map(function (r) { return tr([agent(r.agent).name, when(r.ts), r.error]); })) : h('p', { class: 'muted', text: 'No errors.' }),
      h('h3', { text: 'Audit log' }),
      auditTable(S.audit)
    ]);
  }

  function agentView(a) {
    var w = window14(S.runs.filter(function (r) { return r.agent === a.id; }));
    var tabs = [['config', 'Configuration'], ['access', 'Tools and access'], ['approval', 'Approvals'], ['runs', 'Execution history'], ['usage', 'Usage and cost'], ['errors', 'Errors'], ['audit', 'Audit log']];
    var tabBar = h('div', { class: 'cc-tabs', role: 'tablist' }, tabs.map(function (t) { return h('button', { class: 'cc-tab' + (S.tab === t[0] ? ' on' : ''), type: 'button', role: 'tab', text: t[1], onclick: function () { S.tab = t[0]; rerender(); } }); }));
    var body;
    var admin = can('edit');
    var lock = admin ? '' : 'Your role cannot edit. Switch to Admin.';

    if (S.tab === 'config') {
      var t14 = totals(w);
      var modelSel = h('select', { disabled: !admin, title: lock, 'aria-label': 'Model', onchange: function (e) { var old = model(a.model).name; a.model = e.target.value; log(a.id, 'Model changed from ' + old + ' to ' + model(a.model).name); rerender(); } }, D.models.map(function (m) { var o = h('option', { value: m.id, text: m.name + ' (' + m.tier + ')' }); if (m.id === a.model) o.selected = true; return o; }));
      var envSel = h('select', { disabled: !admin, title: lock, 'aria-label': 'Environment', onchange: function (e) { log(a.id, 'Environment changed from ' + a.env + ' to ' + e.target.value); a.env = e.target.value; rerender(); } }, ['production', 'staging', 'development'].map(function (v) { var o = h('option', { value: v, text: v }); if (v === a.env) o.selected = true; return o; }));
      var ta = h('textarea', { rows: '6', disabled: !admin, title: lock, 'aria-label': 'Agent instructions', value: a.instructions });
      body = h('div', {}, [
        h('p', { text: a.purpose }),
        h('dl', { class: 'cc-dl' }, [h('dt', { text: 'Owner' }), h('dd', { text: a.owner + ', ' + a.team }), h('dt', { text: 'Version' }), h('dd', { text: String(a.version) }), h('dt', { text: 'Status' }), h('dd', {}, [chip(a.status, a.status === 'active' ? 'ok' : 'warn')]),
          h('dt', { text: 'Model' }), h('dd', {}, [modelSel]), h('dt', { text: 'Environment' }), h('dd', {}, [envSel])]),
        h('div', { class: 'cc-actions' }, [h('button', { class: 'cc-btn ghost', type: 'button', disabled: !admin, title: lock, text: a.status === 'paused' ? 'Resume agent' : 'Pause agent', onclick: function () { a.status = a.status === 'paused' ? 'active' : 'paused'; log(a.id, a.status === 'paused' ? 'Agent paused' : 'Agent resumed'); rerender(); } })]),
        h('h3', { text: 'Estimated cost of this agent\'s last 14 days by model' }),
        table(['Model', 'Tier', 'Est. cost', 'Cost per run'], D.models.map(function (m) { var c = cost(m.id, t14.tin, t14.tout); return tr([m.name + (m.id === a.model ? ' (current)' : ''), m.tier, money(c), money(t14.runs ? c / t14.runs : 0)]); })),
        h('h3', { text: 'Instructions' }), ta,
        h('div', { class: 'cc-actions' }, [h('button', { class: 'cc-btn', type: 'button', text: 'Save instructions', disabled: !admin, title: lock, onclick: function () { a.instructions = ta.value; a.version++; log(a.id, 'Instructions updated, version ' + a.version); rerender(); } })])
      ]);
    } else if (S.tab === 'access') {
      body = h('div', {}, [
        h('h3', { text: 'Tool permissions' }),
        table(['Tool', 'Access'], D.tools.map(function (tool) {
          var sel = h('select', { disabled: !admin, title: lock, 'aria-label': tool + ' access', onchange: function (e) { log(a.id, 'Tool permission ' + tool + ' changed from ' + a.tools[tool] + ' to ' + e.target.value); a.tools[tool] = e.target.value; rerender(); } }, ['none', 'read', 'write'].map(function (v) { var o = h('option', { value: v, text: v }); if (a.tools[tool] === v) o.selected = true; return o; }));
          return tr([tool, sel]);
        })),
        h('h3', { text: 'Who can run this agent' }),
        h('div', { class: 'cc-checks' }, D.roles.filter(function (r) { return r.can.indexOf('run') >= 0 || r.id === 'viewer'; }).map(function (r) {
          var on = a.runRoles.indexOf(r.id) >= 0;
          return h('label', {}, [h('input', { type: 'checkbox', checked: on, disabled: !admin || r.id === 'admin', title: lock, onchange: function (e) { if (e.target.checked) a.runRoles.push(r.id); else a.runRoles = a.runRoles.filter(function (x) { return x !== r.id; }); log(a.id, 'Run access ' + (e.target.checked ? 'granted to ' : 'removed from ') + r.name); rerender(); } }), ' ' + r.name]);
        })),
        h('h3', { text: 'Role definitions' }),
        table(['Role', 'View', 'Run', 'Approve', 'Edit configuration'], D.roles.map(function (r) { return tr([r.name, r.can.indexOf('view') >= 0 ? 'Yes' : '', (r.can.indexOf('run') >= 0 && a.runRoles.indexOf(r.id) >= 0) ? 'Yes' : '', r.can.indexOf('approve') >= 0 ? 'Yes' : '', r.can.indexOf('edit') >= 0 ? 'Yes' : '']); }))
      ]);
    } else if (S.tab === 'approval') {
      var pend = S.runs.filter(function (r) { return r.agent === a.id && r.status === 'awaiting_approval'; });
      var modeSel = h('select', { disabled: !admin, title: lock, 'aria-label': 'Approval policy', onchange: function (e) { log(a.id, 'Approval policy changed from ' + a.approval.mode + ' to ' + e.target.value); a.approval.mode = e.target.value; rerender(); } }, [['never', 'No approval needed'], ['sensitive', 'Approval for sensitive actions'], ['always', 'Approval for every run']].map(function (v) { var o = h('option', { value: v[0], text: v[1] }); if (a.approval.mode === v[0]) o.selected = true; return o; }));
      body = h('div', {}, [h('dl', { class: 'cc-dl' }, [h('dt', { text: 'Policy' }), h('dd', {}, [modeSel]), h('dt', { text: 'Rationale' }), h('dd', { text: a.approval.note })]),
        h('h3', { text: 'Waiting for a decision (' + pend.length + ')' }),
        pend.length ? table(['Agent', 'Requested', 'Trigger', 'Est. cost', 'Decision'], pend.map(approvalRow)) : h('p', { class: 'muted', text: 'Nothing waiting.' })]);
    } else if (S.tab === 'runs') {
      var ok = can('run', a) && a.status !== 'paused';
      var why = a.status === 'paused' ? 'Agent is paused' : (!can('run', a) ? 'Your role cannot run this agent' : '');
      body = h('div', {}, [
        h('div', { class: 'cc-actions' }, [h('button', { class: 'cc-btn', type: 'button', text: 'Run agent (simulated)', disabled: !ok, title: why, onclick: function () { simulate(a); } }), h('span', { class: 'muted', text: 'Creates a synthetic run using this agent\'s model, permissions and approval policy.' })]),
        table(['Run', 'When', 'Trigger', 'Status', 'Tokens in / out', 'Est. cost', 'Duration'], S.runs.filter(function (r) { return r.agent === a.id; }).slice(0, 30).map(function (r) { return tr([r.id, when(r.ts), r.trigger, statusChip(r.status), num(r.tin) + ' / ' + num(r.tout), money(runCost(r)), (r.ms / 1000).toFixed(1) + 's']); }))
      ]);
    } else if (S.tab === 'usage') {
      var t = totals(w), good = w.filter(function (r) { return r.status !== 'error'; }).length;
      body = h('div', {}, [
        h('div', { class: 'cc-tiles small' }, [tile('Runs (14d)', String(t.runs)), tile('Input tokens', num(t.tin)), tile('Output tokens', num(t.tout)), tile('Est. cost', money(t.cost)), tile('Cost per successful run', money(good ? t.cost / good : 0)), tile('Error rate', t.runs ? (t.errors / t.runs * 100).toFixed(1) + '%' : '0%')]),
        h('h3', { text: 'Daily tokens' }), bars(daily(w)), h('p', { class: 'cc-legend' }, [chip('input', 'in'), ' ', chip('output', 'out')])
      ]);
    } else if (S.tab === 'errors') {
      var er = w.filter(function (r) { return r.status === 'error'; }), g = {};
      er.forEach(function (r) { g[r.error] = (g[r.error] || 0) + 1; });
      body = er.length ? h('div', {}, [h('h3', { text: 'Errors by type' }), table(['Error', 'Count'], Object.keys(g).map(function (k) { return tr([k, String(g[k])]); })), h('h3', { text: 'Recent failed runs' }), table(['Run', 'When', 'Error'], er.slice(0, 15).map(function (r) { return tr([r.id, when(r.ts), r.error]); }))]) : h('p', { class: 'muted', text: 'No errors in the last 14 days.' });
    } else {
      body = auditTable(S.audit.filter(function (e) { return e.agent === a.id; }));
    }
    return h('div', {}, [h('h2', { text: a.name }), tabBar, body]);
  }

  function simulate(a) {
    var needs = a.approval.mode === 'always' || (a.approval.mode === 'sensitive' && Math.random() < 0.4);
    var failed = Math.random() < a.errorRate * 1.5;
    var run = { id: 'run-' + (S.nextId++), agent: a.id, ts: Date.now(), trigger: 'Manual', tin: Math.round(a.avgIn * (0.8 + Math.random() * 0.4)), tout: Math.round(a.avgOut * (0.8 + Math.random() * 0.4)), ms: Math.round(2000 + Math.random() * 9000), status: 'success', error: '', decidedBy: '' };
    if (failed) { run.status = 'error'; run.error = D.errors[Math.floor(Math.random() * D.errors.length)]; }
    else if (needs) run.status = 'awaiting_approval';
    S.runs.unshift(run);
    log(a.id, 'Run started manually: ' + run.id + (needs ? ' (approval required)' : ''));
    rerender();
  }

  function tile(label, value, onclick) { return h('div', { class: 'cc-tile' + (onclick ? ' click' : ''), onclick: onclick }, [h('strong', { text: value }), h('span', { text: label })]); }

  // ---------- page ----------
  function render() {
    root.textContent = '';
    var w = window14(S.runs), t = totals(w), pend = S.runs.filter(function (r) { return r.status === 'awaiting_approval'; }).length;
    var roleSel = h('select', { 'aria-label': 'Acting role', onchange: function (e) { S.role = e.target.value; rerender(); } }, D.roles.map(function (r) { var o = h('option', { value: r.id, text: r.name }); if (r.id === S.role) o.selected = true; return o; }));
    root.appendChild(h('div', { class: 'cc-top' }, [
      h('div', {}, [h('strong', { text: D.company }), h('p', { class: 'muted', text: 'All data is synthetic. Model rates are illustrative, not real prices.' })]),
      h('div', { class: 'cc-top-controls' }, [h('label', {}, ['Acting as ', roleSel]), h('button', { class: 'cc-btn ghost', type: 'button', text: 'Reset demo', onclick: function () { init(true); } })])
    ]));
    root.appendChild(h('div', { class: 'cc-tiles' }, [
      tile('Agents active', String(S.agents.filter(function (a) { return a.status === 'active'; }).length) + ' of ' + S.agents.length),
      tile('Runs (14 days)', String(t.runs)), tile('Tokens (14 days)', num(t.tin + t.tout)), tile('Est. cost (14 days)', money(t.cost)),
      tile('Error rate', t.runs ? (t.errors / t.runs * 100).toFixed(1) + '%' : '0%'),
      tile('Awaiting approval', String(pend), function () { S.view = 'dashboard'; rerender(); })
    ]));
    var side = h('nav', { class: 'cc-side', 'aria-label': 'Agents' }, [h('button', { class: 'cc-item' + (S.view === 'dashboard' ? ' on' : ''), type: 'button', onclick: function () { S.view = 'dashboard'; rerender(); } }, [h('strong', { text: 'Overview' }), h('span', { text: 'Usage, approvals, errors, audit' })])]);
    S.agents.forEach(function (a) {
      var c = totals(window14(S.runs.filter(function (r) { return r.agent === a.id; }))).cost;
      side.appendChild(h('button', { class: 'cc-item' + (S.view === a.id ? ' on' : ''), type: 'button', onclick: function () { S.view = a.id; if (!S.tab) S.tab = 'config'; rerender(); } }, [
        h('strong', {}, [h('i', { class: 'cc-dot ' + a.status }), ' ' + a.name]), h('span', { text: model(a.model).name + ' · ' + a.env + ' · ' + money(c) })]));
    });
    root.appendChild(h('div', { class: 'cc-layout' }, [side, h('div', { class: 'cc-main' }, [S.view === 'dashboard' ? dashboard() : agentView(agent(S.view))])]));
  }

  function init(reset) {
    S = { agents: clone(D.agents), role: reset && S ? S.role : 'admin', view: 'dashboard', tab: 'config', runs: [], audit: [], nextId: 1000 };
    seed(); render();
  }
  fetch('/assets/lab/agents.json').then(function (r) { return r.json(); }).then(function (j) { D = j; init(false); }).catch(function () { root.textContent = 'The demo data could not be loaded.'; });
})();
