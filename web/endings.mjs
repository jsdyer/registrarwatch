// ICANN counts have their own date and denominator, independent of the selected quarter.
const num = new Intl.NumberFormat('en-CA');
const node = (tag, text = '') => {
  const item = document.createElement(tag);
  item.textContent = text;
  return item;
};
function link(text, url) {
  const a = node('a', text);
  a.href = url;
  return a;
}
function share(n, total) {
  const pct = n * 100 / total;
  return pct > 0 && pct < .01 ? '<0.01%' : Number(pct.toFixed(2)) + '%';
}

export function showEndings(edition, ids, names) {
  const panel = document.querySelector('#endings');
  const expanded = panel.querySelector('details')?.open ?? false;
  const relative = panel.querySelector('input')?.checked ?? false;
  panel.replaceChildren();
  if (!edition) {
    panel.textContent = 'The separate ICANN breakdown by ending is unavailable.';
    return;
  }
  const month = new Intl.DateTimeFormat('en-CA', {year:'numeric',month:'long',timeZone:'UTC'})
    .format(new Date(edition.month + '-01T00:00:00Z'));
  const rows = [...edition.extensions].sort((a,b) =>
    (b.counts[ids[0]] ?? -1) - (a.counts[ids[0]] ?? -1));
  const details = node('details');
  details.open = expanded;
  details.append(node('summary', 'Explore ' + rows.length + ' domain endings and their sale prices'));
  panel.append(node('h3', 'Which endings do they manage? · ' + month));
  for (const id of ids) {
    const top = rows.filter(r => r.counts[id] > 0).sort((a,b) => b.counts[id]-a.counts[id])[0];
    panel.append(node('p', names.get(id) + (top
      ? ' managed ' + num.format(top.counts[id]) + ' .' + top.tld + ' domains, its largest count among these endings.'
      : ' has no positive count in this selection.')));
  }
  panel.append(details);
  details.append(node('p', 'ICANN reports each registrar ID separately. This monthly snapshot stays fixed when you change the phishing quarter. A dash means no figure here. The selected endings cover only part of a portfolio.'));
  const label = node('label');
  const toggle = node('input');
  toggle.type = 'checkbox';
  toggle.checked = relative;
  label.append(toggle, ' Compare share of each ending across all registrars');
  const chart = node('div');
  chart.className = 'ending-chart';
  details.append(label, chart, node('p', 'Both colours use one scale. Market and sales links cover the whole ending, across registrars. Compare with .ca in the sales table. Each tool dates its own figures.'));
  function draw() {
    const measure = (r,id) => (r.counts[id] ?? 0) / (toggle.checked ? r.total : 1);
    const max = Math.max(...rows.flatMap(r => ids.map(id => measure(r,id)))) || 1;
    chart.replaceChildren();
    for (const r of rows) {
      const suffix = '.' + r.tld;
      const group = node('section');
      const title = node('h4', suffix + ' · ' + num.format(r.total) + ' in the registry');
      group.append(title);
      ids.forEach((id,i) => {
        const n = r.counts[id];
        const line = node('div');
        const track = node('span');
        track.className = 'trend';
        const bar = node('i');
        bar.style.width = (measure(r,id) / max * 100) + '%';
        if (i) bar.style.background = '#4c62a1';
        track.append(bar);
        line.append(node('span',names.get(id)),track,node('strong',n == null ? '—' :
          toggle.checked ? share(n,r.total) : num.format(n)));
        group.append(line);
      });
      group.append(link(suffix + ' market', 'https://coolcode.ca/domainalmanac/?tld=' + suffix + '&compare=.ca&also='),
        ' · ',link(suffix + ' sales', 'https://coolcode.ca/domainsales/?extensions=' + suffix + ',.ca'),
        ' · ',link('ICANN CSV', r.source));
      chart.append(group);
    }
  }
  toggle.addEventListener('change',draw);
  draw();
}
