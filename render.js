document.getElementById('pingBtn').addEventListener('click', async () => {
  const res = await window.electronAPI.ping();
  document.getElementById('response').innerText = res;
});

// Tab handling
const tabChart = document.getElementById('tabChart');
const tabCurrent = document.getElementById('tabCurrent');
const tabAll = document.getElementById('tabAll');
tabChart?.addEventListener('click', () => showTab('chart'));
tabCurrent?.addEventListener('click', () => showTab('current'));
tabAll?.addEventListener('click', () => showTab('all'));
function showTab(name) {
  const chartSection = document.getElementById('chartSection');
  const allSection = document.getElementById('allSection');
  const currentSection = document.getElementById('currentSection');
  if (name === 'chart') {
    if (chartSection) chartSection.classList.add('show', 'active');
    if (currentSection) currentSection.classList.remove('show', 'active');
    if (allSection) allSection.classList.remove('show', 'active');
    tabChart?.classList.add('active');
    tabCurrent?.classList.remove('active');
    tabAll?.classList.remove('active');
  } else if (name === 'current') {
    if (chartSection) chartSection.classList.remove('show', 'active');
    if (currentSection) currentSection.classList.add('show', 'active');
    if (allSection) allSection.classList.remove('show', 'active');
    tabChart?.classList.remove('active');
    tabCurrent?.classList.add('active');
    tabAll?.classList.remove('active');
  } else {
    if (chartSection) chartSection.classList.remove('show', 'active');
    if (currentSection) currentSection.classList.remove('show', 'active');
    if (allSection) allSection.classList.add('show', 'active');
    tabChart?.classList.remove('active');
    tabCurrent?.classList.remove('active');
    tabAll?.classList.add('active');
  }
}

// Live data display: listen for updates from main and request initial data
let liveChartInstance = null;
let doughnutInstance = null;
let scoreChartInstance = null;
let memoryChartInstance = null;
function updateLiveDataView(data) {
  const container = document.getElementById('liveList') || (() => {
    const s = document.createElement('div');
    s.id = 'liveList';
    return s;
  })();
  // normalize to array (itemsLatestFirst for table)
  const items = Array.isArray(data) ? data.slice().reverse() : [data]; // show latest first

  // update chart and full data list (chart uses chronological order)
  renderChart(items.slice().reverse());

  const tbody = document.getElementById('liveTableBody');
  if (!tbody) return;

  if (!items || items.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8"><em>No live data yet.</em></td></tr>';
    return;
  }

  // populate table rows (latest first)
  const rows = items.map((it, idx) => {
    const profile = escapeHtml(it?.profile || '');
    const appTitle = escapeHtml(it?.title || '');
    const histUrl = it?.url || '';
    const domain = escapeHtml(getDomain(histUrl));
    const inTime = it?.in_time;
    const outTime = it?.out_time;
    const urlHtml = histUrl ? `<a href="#" class="external-link" data-href="${escapeAttr(histUrl)}">${escapeHtml(histUrl)}</a>` : '';

    return `<tr>
      <td>${idx + 1}</td>
      <td>${profile}</td>
      <td>${appTitle}</td>
      <td>${domain}</td>      
      <td>${urlHtml}</td>
      <td>${inTime}</td>
      <td>${outTime}</td>
    </tr>`;
  }).join('');

  tbody.innerHTML = rows;

  // wire external link clicks to main process
  document.querySelectorAll('.external-link').forEach(a => {
    a.addEventListener('click', (ev) => {
      ev.preventDefault();
      const url = a.dataset.href;
      if (window.electronAPI && window.electronAPI.openExternal) {
        window.electronAPI.openExternal(url);
      } else {
        window.open(url, '_blank');
      }
    });
  });

  // update current tab view (latest item)
  try {
    updateCurrentTabView(items[0]);
  } catch (err) {
    updateCurrentTabView(null);
  }
}

function updateCurrentTabView(item) {
  const titleEl = document.getElementById('currentTitle');
  const profileEl = document.getElementById('currentProfile');
  const domainEl = document.getElementById('currentDomain');  

  if (!item) {
    if (titleEl) titleEl.innerText = 'No active tab';
    if (profileEl) profileEl.innerText = '';
    if (domainEl) domainEl.innerHTML = '';
    return;
  }

  const profile = escapeHtml(item?.profile || '');
  const title = escapeHtml(item?.title || '');
  const url = item?.url || '';
  const domain = escapeHtml(getDomain(url));

  if (titleEl) titleEl.innerText = title || 'No title';
  if (profileEl) profileEl.innerText = profile ? `Profile: ${profile}` : '';
  if (domainEl) domainEl.innerHTML = domain ? `<strong>Domain:</strong> ${domain}` : '';  
}

// Render a chart showing top URLs by occurrence (or optionString), latest-first input
function renderChart(items) {
  // Items here are chronological (oldest -> newest)
  // extract domain per item
  const domains = items.map(it => {
    const url = it?.url || '';
    return getDomain(url) || 'unknown';
  });

  // count totals per domain to pick top domains
  const totals = {};
  for (const d of domains) totals[d] = (totals[d] || 0) + 1;
  const topDomains = Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, 6).map(e => e[0]);

  if (topDomains.length === 0) {
    // nothing to chart
    const ctxEmpty = document.getElementById('liveChart').getContext('2d');
    if (liveChartInstance) {
      liveChartInstance.data.labels = [];
      liveChartInstance.data.datasets = [];
      liveChartInstance.update();
    }
    return;
  }

  // Build cumulative series for each top domain across the item index
  const labels = items.map((_, i) => `${i + 1}`); // simple step index labels
  const datasets = topDomains.map((domain, di) => {
    const values = [];
    let cum = 0;
    for (const d of domains) {
      if (d === domain) cum++;
      values.push(cum);
    }
    const hue = (di * 60) % 360;
    return {
      label: domain,
      data: values,
      borderColor: `hsl(${hue} 70% 40%)`,
      backgroundColor: `hsl(${hue} 70% 60% / 0.15)`,
      fill: false,
      tension: 0.25,
      pointRadius: 2
    };
  });

  const ctx = document.getElementById('liveChart').getContext('2d');
  if (liveChartInstance) {
    liveChartInstance.data.labels = labels;
    liveChartInstance.data.datasets = datasets;
    liveChartInstance.update();
    return;
  }

  try {
    liveChartInstance = new Chart(ctx, {
      type: 'line',
      data: {
        labels: labels,
        datasets: datasets
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: { legend: { position: 'bottom' } },
        scales: {
          x: { title: { display: true, text: 'Entry index (chronological)' } },
          y: { title: { display: true, text: 'Cumulative occurrences' }, beginAtZero: true }
        }
      }
    });
  } catch (err) {
    console.warn('Failed to create line chart', err);
  }
}


function escapeHtml(str) {
  if (!str && str !== 0) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/"/g, '&quot;');
}

function getDomain(url) {
  if (!url) return '';
  try {
    // Ensure URL has protocol; URL constructor requires it
    const normalized = url.startsWith('http') ? url : 'https://' + url;
    const h = new URL(normalized).hostname.toLowerCase();
    return h.replace(/^www\./, '');
  } catch (err) {
    return '';
  }
}

// subscribe to live updates
if (window.electronAPI && window.electronAPI.onLiveData) {
  window.electronAPI.onLiveData((data) => {
    updateLiveDataView(data);
  });

  // request initial snapshot
  (async () => {
    try {
      const snapshot = await window.electronAPI.getLiveData();
      updateLiveDataView(snapshot);
    } catch (err) {
      console.warn('Failed to get initial live data', err);
    }
  })();
}
