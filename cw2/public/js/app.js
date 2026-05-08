/* app.js — Local Filtering & Insights Export */

let token = localStorage.getItem('token') || null;
let user = JSON.parse(localStorage.getItem('user') || 'null');
let charts = {};
let currentView = 'overview';
const init = async () => {
    if (token && user) {
        showDashboard();
    } else {
        showPage('loginPage');
    }
};



let alumniFilters = { programme: '', gradYear: '' };
let insightsFilters = { programme: '', gradYear: '' };
let availableFilters = { programmes: [], years: [] };
let currentAlumniList = [];

// Permission gating
window._systemPermissions = [];

const hasPerm = (scope) => {
    // If not logged in or no permissions yet, deny by default
    if (!window._systemPermissions) return false;
    return window._systemPermissions.includes(scope);
};

const loadSystemPermissions = async () => {
    try {
        const data = await api('system/status');
        window._systemPermissions = data.permissions || [];
        // console.log('[Security] System Scopes Loaded:', window._systemPermissions);
        applyPermissionGates();
    } catch (err) {
        console.error('[Security] Failed to load permissions:', err);
        window._systemPermissions = [];
    }
};

const applyPermissionGates = () => {
    document.querySelectorAll('[data-perm]').forEach(el => {
        const required = el.dataset.perm;
        if (!hasPerm(required)) {
            el.style.display = 'none';
        } else {
            el.style.display = ''; // Restore default
        }
    });
};


window.removeFilter = (type, key) => {
    if (type === 'alumni') {
        document.getElementById(key === 'programme' ? 'filterProg' : 'filterYear').value = '';
        document.getElementById('applyFiltersBtn')?.click();
    } else {
        document.getElementById(key === 'programme' ? 'insFilterProg' : 'insFilterYear').value = '';
        document.getElementById('applyInsFiltersBtn')?.click();
    }
};

const getChipsHtml = (type) => {
    const filters = type === 'alumni' ? alumniFilters : insightsFilters;
    let html = '';
    const chipStyle = "display:inline-flex; align-items:center; gap:0.5rem; background:rgba(59,130,246,0.2); color:var(--primary); padding:0.25rem 0.75rem; border-radius:16px; font-size:0.85rem; font-weight:600;";
    const closeStyle = "cursor:pointer; opacity:0.7; font-size:1.1rem; line-height:1;";
    if (filters.programme) html += `<div style="${chipStyle}">🎓 ${filters.programme} <span style="${closeStyle}" onclick="removeFilter('${type}', 'programme')" onmouseover="this.style.opacity='1'" onmouseout="this.style.opacity='0.7'">&times;</span></div>`;
    if (filters.gradYear) html += `<div style="${chipStyle}">📅 ${filters.gradYear} <span style="${closeStyle}" onclick="removeFilter('${type}', 'gradYear')" onmouseover="this.style.opacity='1'" onmouseout="this.style.opacity='0.7'">&times;</span></div>`;
    return html ? `<div style="display:flex; gap:0.5rem; margin-top:0.5rem; margin-bottom:1rem;">${html}</div>` : '';
};

// Presets logic
const saveCurrentPreset = () => {
    const name = prompt("Enter a name for this filter preset:");
    if (!name) return;
    
    api('reports/presets', {
        method: 'POST',
        body: JSON.stringify({
            name,
            filters: insightsFilters
        })
    }).then(() => {
        showToast('Filter preset saved!', 'success');
        loadPresets();
    }).catch(err => showToast(err.message, 'error'));
};

const loadPresets = () => {
    api('reports/presets').then(data => {
        const select = document.getElementById('presetSelect');
        if (!select) return;
        select.innerHTML = '<option value="">-- Load Saved Preset --</option>';
        data.presets.forEach(p => {
            const opt = document.createElement('option');
            opt.value = JSON.stringify(p.filters);
            opt.textContent = p.name;
            select.appendChild(opt);
        });
    });
};

const applyPreset = (filtersJson) => {
    if (!filtersJson) return;
    const filters = JSON.parse(filtersJson);
    insightsFilters.programme = filters.programme || '';
    insightsFilters.gradYear = filters.gradYear || '';
    
    // Update UI if on insights page
    const progEl = document.getElementById('insFilterProg');
    const yearEl = document.getElementById('insFilterYear');
    if (progEl) progEl.value = insightsFilters.programme;
    if (yearEl) yearEl.value = insightsFilters.gradYear;
    
    document.getElementById('insChipsContainer').innerHTML = getChipsHtml('insights');
    const btn = document.getElementById('applyInsFiltersBtn');
    if (btn) btn.click();
};

const showToast = (msg, type = 'info') => {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = msg;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 4000);
};

const api = (endpoint, opts = {}) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return fetch('/api/v1/' + endpoint, { ...opts, headers }).then(async r => {
        if (r.status === 401 && !endpoint.includes('auth/login')) {
            localStorage.clear();
            location.reload();
        }
        const data = await r.json();
        if (!r.ok) {
            console.error(`API Error [${r.status}] ${endpoint}:`, data);
            if (r.status === 403) {
                throw new Error(data.message || 'Access Denied: Missing permissions.');
            }
            throw new Error(data.message || data.error || 'API Error');
        }
        return data;
    }).catch(err => {
        console.error(`Fetch Error ${endpoint}:`, err.message);
        throw err;
    });
};

const destroyCharts = () => {
    Object.values(charts).forEach(c => { try { c.destroy(); } catch(_) {} });
    charts = {};
};



// - Overview (KPIs + Basic Charts, No Filters) -
const renderOverview = () => {
    const content = document.getElementById('dashContent');
    content.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2rem;">
            <div>
                <h1 style="margin:0; font-size:1.5rem; font-weight:800; background:linear-gradient(135deg,#fff,#a5b4fc); -webkit-background-clip:text; -webkit-text-fill-color:transparent;">Dashboard Overview</h1>
                <p style="color:var(--text-muted); font-size:0.8rem; margin-top:0.25rem;">Analytics Gateway & Secure Scoping Demo</p>
            </div>
            <div id="alumniOfDayContainer" class="glass" style="padding:0.75rem 1.25rem; border-radius:16px; border:1px solid rgba(255,255,255,0.1); width:320px;">
                <div style="font-size:0.7rem; color:var(--primary); font-weight:700; text-transform:uppercase; letter-spacing:1px; margin-bottom:0.25rem;">ALUMNI OF THE DAY</div>
                <div id="alumniOfDayContent" style="font-size:0.8rem; color:var(--text-muted);">Loading secure data...</div>
            </div>
        </div>

        <div class="kpi-grid" id="kpiContainer">
            <div class="kpi-card glass"><div class="kpi-value">…</div><div class="kpi-label">Loading</div></div>
            <div class="kpi-card glass"><div class="kpi-value">…</div><div class="kpi-label">Loading</div></div>
            <div class="kpi-card glass"><div class="kpi-value">…</div><div class="kpi-label">Loading</div></div>
        </div>
        <div class="chart-grid">
            <div class="chart-card glass">
                <h3>Graduation Trends</h3>
                <div style="height:300px;"><canvas id="chart1"></canvas></div>
            </div>
            <div class="chart-card glass">
                <h3>Certification Trends</h3>
                <div style="height:300px;"><canvas id="chart2"></canvas></div>
            </div>
        </div>
    `;

    api('analytics/summary').then(s => {
        const kpi = document.getElementById('kpiContainer');
        if (!kpi) return;
        kpi.innerHTML = `
            <div class="kpi-card glass"><div class="kpi-value">${s.totalAlumni || 0}</div><div class="kpi-label">Total Alumni</div></div>
            <div class="kpi-card glass"><div class="kpi-value">${s.verifiedCount || 0}</div><div class="kpi-label">Verified</div></div>
            <div class="kpi-card glass"><div class="kpi-value">${s.avgGradYear || 'N/A'}</div><div class="kpi-label">Avg Grad Year</div></div>
        `;
    }).catch(err => {
        const kpi = document.getElementById('kpiContainer');
        if (kpi) kpi.innerHTML = '<div style="grid-column: span 3; color:var(--text-muted); text-align:center; padding:1rem;">KPI Data Restricted: N/A</div>';
    });


    api('analytics/graduation-breakdown').then(d => {
        const el = document.getElementById('chart1');
        if (!el) return;
        charts.c1 = new Chart(el.getContext('2d'), {
            type: 'bar',
            data: {
                labels: d.breakdown.map(b => b.year),
                datasets: [{ label: 'Alumni', data: d.breakdown.map(b => b.count), backgroundColor: '#f59e0b', borderRadius: 8 }]
            },
            options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' } } } }
        });
    });

    api('analytics/certification-trends').then(data => {
        const el = document.getElementById('chart2');
        if (!el) return;
        charts.c2 = new Chart(el.getContext('2d'), {
            type: 'pie',
            data: { labels: data.map(d => d.label), datasets: [{ data: data.map(d => d.value), backgroundColor: ['#f59e0b','#10b981','#3b82f6'] }] },
            options: { responsive: true, maintainAspectRatio: false }
        });
    });

    fetchAlumniOfDay();
};

const fetchAlumniOfDay = () => {
    api('alumni/featured').then(data => {
        const container = document.getElementById('alumniOfDayContent');
        if (!container) return;

        if (data.status === 'no_winner' || !data.featured_alumnus) {
            container.innerHTML = `<span style="color:var(--text-muted); font-style:italic;">No featured alumnus for today.</span>`;
            return;
        }

        const alumni = data.featured_alumnus;
        container.innerHTML = `
            <div style="display:flex; align-items:center; gap:0.75rem;">
                <div style="width:32px; height:32px; border-radius:50%; background:var(--primary); display:flex; align-items:center; justify-content:center; font-weight:bold; color:white;">${alumni.name ? alumni.name.charAt(0) : '?'}</div>
                <div>
                    <div style="color:var(--text); font-weight:600;">${alumni.name || 'Unknown'}</div>
                    <div style="font-size:0.7rem;">${alumni.email || ''}</div>
                </div>
            </div>
        `;
    }).catch(err => {
        const container = document.getElementById('alumniOfDayContent');
        if (!container) return;
        if (err.message.includes('Access Denied') || err.message.includes('403')) {
            container.innerHTML = `
                <div style="display:flex; align-items:center; gap:0.5rem; color:var(--text-muted); opacity:0.6;">
                    <i class="fas fa-lock" style="font-size:0.7rem;"></i>
                    <span style="font-style:italic;">Data Restricted: N/A</span>
                </div>
            `;
        } else {
            container.innerHTML = `<span style="color:var(--error);">Unable to load: N/A</span>`;
        }
    });
};

// - Insights (Filtered + Charts to PDF) -
const renderInsights = () => {
    const content = document.getElementById('dashContent');

    content.innerHTML = `
        <div class="glass" style="padding:2rem; margin-bottom:1.5rem; display:flex; gap:1rem; align-items:flex-end; flex-wrap:wrap; justify-content:space-between;">
            <div style="display:flex; gap:1rem; align-items:flex-end; flex-wrap:wrap; flex:1;">
                <div class="form-group" style="margin:0; flex:1; min-width:200px;">
                    <label>Programme</label>
                    <select id="insFilterProg" class="form-control" style="background:rgba(255,255,255,0.05); border:1px solid var(--border); color:white; padding:0.75rem; border-radius:8px; width:100%;">
                        <option value="">All Programmes</option>
                        ${availableFilters.programmes.map(p => `<option value="${p}" ${insightsFilters.programme === p ? 'selected' : ''}>${p}</option>`).join('')}
                    </select>
                </div>
                <div class="form-group" style="margin:0; flex:1; min-width:150px;">
                    <label>Graduation Year</label>
                    <select id="insFilterYear" class="form-control" style="background:rgba(255,255,255,0.05); border:1px solid var(--border); color:white; padding:0.75rem; border-radius:8px; width:100%;">
                        <option value="">All Years</option>
                        ${availableFilters.years.map(y => `<option value="${y}" ${insightsFilters.gradYear == y ? 'selected' : ''}>${y}</option>`).join('')}
                    </select>
                </div>
                <button id="applyInsFiltersBtn" class="btn btn-primary">Apply Filters</button>
            </div>
            <div style="display:flex; gap:0.5rem; align-items:center;">
                <select id="presetSelect" class="form-control" style="max-width:200px; padding:0.5rem; border-radius:8px; font-size:0.85rem; height:38px;"></select>
                <button id="savePresetBtn" class="btn btn-ghost btn-sm" title="Save Current Filters"><i class="fas fa-bookmark"></i> Save</button>
                <div style="width:1px; height:24px; background:var(--border); margin:0 0.5rem;"></div>
                <button id="exportInsPdfBtn" class="btn btn-ghost btn-sm"><i class="fas fa-file-pdf"></i> Insights PDF</button>
            </div>
        </div>
        <div id="insChipsContainer"></div>
        
        <div class="chart-grid" id="insightsChartsGrid">
            <div class="chart-card glass">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem;">
                    <h3 style="margin:0;">Curriculum Skills Gap</h3>
                    <button class="btn btn-ghost btn-sm download-chart-btn" data-canvas="chartSkillsGap" data-name="skills_gap"><i class="fas fa-download"></i></button>
                </div>
                <div style="height:250px;"><canvas id="chartSkillsGap"></canvas></div>
            </div>
            <div class="chart-card glass">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem;">
                    <h3 style="margin:0;">Employment by Industry</h3>
                    <button class="btn btn-ghost btn-sm download-chart-btn" data-canvas="chartIndustry" data-name="industry"><i class="fas fa-download"></i></button>
                </div>
                <div style="height:250px;"><canvas id="chartIndustry"></canvas></div>
            </div>
            <div class="chart-card glass">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem;">
                    <h3 style="margin:0;">Most Common Job Titles</h3>
                    <button class="btn btn-ghost btn-sm download-chart-btn" data-canvas="chartJobTitles" data-name="job_titles"><i class="fas fa-download"></i></button>
                </div>
                <div style="height:250px;"><canvas id="chartJobTitles"></canvas></div>
            </div>
            <div class="chart-card glass">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem;">
                    <h3 style="margin:0;">Top Employers</h3>
                    <button class="btn btn-ghost btn-sm download-chart-btn" data-canvas="chartTopEmployers" data-name="top_employers"><i class="fas fa-download"></i></button>
                </div>
                <div style="height:250px;"><canvas id="chartTopEmployers"></canvas></div>
            </div>
            <div class="chart-card glass">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem;">
                    <h3 style="margin:0;">Employment Growth</h3>
                    <button class="btn btn-ghost btn-sm download-chart-btn" data-canvas="chartGrowth" data-name="employment_growth"><i class="fas fa-download"></i></button>
                </div>
                <div style="height:250px;"><canvas id="chartGrowth"></canvas></div>
            </div>
            <div class="chart-card glass">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem;">
                    <h3 style="margin:0;">Programme Impact</h3>
                    <button class="btn btn-ghost btn-sm download-chart-btn" data-canvas="chartImpact" data-name="prog_impact"><i class="fas fa-download"></i></button>
                </div>
                <div style="height:250px;"><canvas id="chartImpact"></canvas></div>
            </div>
        </div>
    `;

    const fetchAndRenderCharts = () => {
        destroyCharts();
        const insParams = new URLSearchParams();
        if (insightsFilters.programme) insParams.set('programme', insightsFilters.programme);
        if (insightsFilters.gradYear)  insParams.set('year',      insightsFilters.gradYear);
        const insQs = insParams.toString() ? `?${insParams}` : '';

        // Curriculum Skills Gap
        api(`analytics/top-skills${insQs}`).then(data => {
            const el = document.getElementById('chartSkillsGap');
            if (el) charts.skills = new Chart(el.getContext('2d'), {
                type: 'polarArea',
                data: { labels: data.map(d => d.label), datasets: [{ data: data.map(d => d.value), backgroundColor: ['#f59e0b','#10b981','#3b82f6','#ef4444','#8b5cf6'] }] },
                options: { responsive: true, maintainAspectRatio: false }
            });
        });

        // Employment by Industry Sector
        api(`analytics/industry-distribution${insQs}`).then(d => {
            const el = document.getElementById('chartIndustry');
            if (el) charts.industry = new Chart(el.getContext('2d'), {
                type: 'doughnut',
                data: { labels: (d.distribution || []).map(i => i.sector), datasets: [{ data: (d.distribution || []).map(i => i.count), backgroundColor: ['#f59e0b','#fbbf24','#d97706','#10b981','#3b82f6'] }] },
                options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { color: '#94a3b8' } } } }
            });
        });

        // Most Common Job Titles
        api(`analytics/career-pathways${insQs}`).then(data => {
            const el = document.getElementById('chartJobTitles');
            if (el) charts.jobs = new Chart(el.getContext('2d'), {
                type: 'bar',
                data: { labels: data.map(d => d.label), datasets: [{ label: 'Roles', data: data.map(d => d.value), backgroundColor: '#3b82f6', borderRadius: 6 }] },
                options: { responsive: true, maintainAspectRatio: false }
            });
        });

        // Top Employers
        api(`analytics/top-employers${insQs}`).then(data => {
            const el = document.getElementById('chartTopEmployers');
            if (el) charts.employers = new Chart(el.getContext('2d'), {
                type: 'bar',
                data: { labels: data.map(d => d.label), datasets: [{ label: 'Alumni', data: data.map(d => d.value), backgroundColor: '#10b981', borderRadius: 6 }] },
                options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y', plugins: { legend: { display: false } } }
            });
        });

        // Employment Growth (Line Chart)
        api(`analytics/employment-growth${insQs}`).then(data => {
            const el = document.getElementById('chartGrowth');
            if (el) charts.growth = new Chart(el.getContext('2d'), {
                type: 'line',
                data: { labels: data.map(d => d.label), datasets: [{ label: 'New Hires', data: data.map(d => d.value), borderColor: '#f59e0b', tension: 0.4, fill: true, backgroundColor: 'rgba(245,158,11,0.1)' }] },
                options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
            });
        });

        // Programme Impact (Radar)
        api(`analytics/programme-impact${insQs}`).then(data => {
            const el = document.getElementById('chartImpact');
            if (el) charts.impact = new Chart(el.getContext('2d'), {
                type: 'radar',
                data: { 
                    labels: data.map(d => d.label), 
                    datasets: [
                        { label: 'Enrollment', data: data.map(d => d.x), borderColor: '#3b82f6', backgroundColor: 'rgba(59,130,246,0.2)' },
                        { label: 'Employment', data: data.map(d => d.y), borderColor: '#10b981', backgroundColor: 'rgba(16,185,129,0.2)' }
                    ] 
                },
                options: { 
                    responsive: true, 
                    maintainAspectRatio: false,
                    scales: { r: { grid: { color: 'rgba(255,255,255,0.05)' }, angleLines: { color: 'rgba(255,255,255,0.05)' } } }
                }
            });
        });

        // Bind download listeners to the newly rendered buttons
        document.querySelectorAll('.download-chart-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                downloadChart(btn.dataset.canvas, btn.dataset.name);
            });
        });
    };

    document.getElementById('presetSelect')?.addEventListener('change', (e) => applyPreset(e.target.value));
    document.getElementById('savePresetBtn')?.addEventListener('click', saveCurrentPreset);
    loadPresets();

    document.getElementById('applyInsFiltersBtn')?.addEventListener('click', () => {
        insightsFilters.programme = document.getElementById('insFilterProg').value.trim();
        insightsFilters.gradYear  = document.getElementById('insFilterYear').value.trim();
        document.getElementById('insChipsContainer').innerHTML = getChipsHtml('insights');
        fetchAndRenderCharts();
    });

    document.getElementById('exportInsPdfBtn')?.addEventListener('click', async () => {
        showToast('Generating High-Quality PDF Report...', 'info');
        try {
            // Gather all canvas data for server-side generation
            const canvasList = document.querySelectorAll('#insightsChartsGrid canvas');
            const chartImages = Array.from(canvasList).map(canvas => canvas.toDataURL('image/png'));

            const res = await fetch('/api/v1/reports/export/pdf', {
                method: 'POST',
                headers: { 
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    filters: insightsFilters,
                    charts: chartImages
                })
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(errData.message || 'PDF server error (likely payload too large)');
            }
            
            showToast('PDF data received, finalising...', 'info');

            const blob = await res.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `alumni_analytics_report_${new Date().toISOString().split('T')[0]}.pdf`;
            a.click();
            window.URL.revokeObjectURL(url);
            showToast('PDF Report downloaded successfully!', 'success');
        } catch (err) {
            console.error('Export Error:', err);
            showToast('PDF export failed. Try refreshing.', 'error');
        }
    });

    document.getElementById('insChipsContainer').innerHTML = getChipsHtml('insights');
    fetchAndRenderCharts();
};

// - Alumni List (Local Filter & CSV/PDF Data Export) -
const renderAlumni = () => {
    const content = document.getElementById('dashContent');
    content.innerHTML = `
        <div class="glass" style="padding:2rem; margin-bottom:1.5rem; display:flex; gap:1rem; align-items:flex-end; flex-wrap:wrap; justify-content:space-between;">
            <div style="display:flex; gap:1rem; align-items:flex-end; flex-wrap:wrap; flex:1;">
                <div class="form-group" style="margin:0; flex:1; min-width:200px;">
                    <label>Programme</label>
                    <select id="filterProg" class="form-control" style="background:rgba(255,255,255,0.05); border:1px solid var(--border); color:white; padding:0.75rem; border-radius:8px; width:100%;">
                        <option value="">All Programmes</option>
                        ${availableFilters.programmes.map(p => `<option value="${p}" ${alumniFilters.programme === p ? 'selected' : ''}>${p}</option>`).join('')}
                    </select>
                </div>
                <div class="form-group" style="margin:0; flex:1; min-width:150px;">
                    <label>Graduation Year</label>
                    <select id="filterYear" class="form-control" style="background:rgba(255,255,255,0.05); border:1px solid var(--border); color:white; padding:0.75rem; border-radius:8px; width:100%;">
                        <option value="">All Years</option>
                        ${availableFilters.years.map(y => `<option value="${y}" ${alumniFilters.gradYear == y ? 'selected' : ''}>${y}</option>`).join('')}
                    </select>
                </div>
                <button id="applyFiltersBtn" class="btn btn-primary">Apply Filters</button>
            </div>
            <div style="display:flex; gap:0.5rem; align-items:flex-end;">
                <div class="form-group" style="margin:0;">
                    <input type="text" id="localSearchInput" placeholder="Instant Search (Name/Email)..." class="form-control" style="background:rgba(255,255,255,0.05); border:1px solid var(--border); color:white; padding:0.75rem; border-radius:8px; min-width:250px;">
                </div>
                <button id="exportAlumniCsvBtn" class="btn btn-ghost"><i class="fas fa-file-csv"></i> CSV</button>
                <button id="exportAlumniPdfBtn" class="btn btn-ghost"><i class="fas fa-file-pdf"></i> PDF</button>
            </div>
        </div>
        <div id="alumniChipsContainer"></div>
        <div id="alumniList" style="display:flex; flex-direction:column; gap:1rem;">
            <div class="loading-spinner">Fetching records...</div>
        </div>
    `;

    document.getElementById('applyFiltersBtn')?.addEventListener('click', () => {
        alumniFilters.programme = document.getElementById('filterProg').value.trim();
        alumniFilters.gradYear  = document.getElementById('filterYear').value.trim();
        document.getElementById('alumniChipsContainer').innerHTML = getChipsHtml('alumni');
        loadAlumni();
    });

    document.getElementById('localSearchInput')?.addEventListener('input', (e) => {
        renderAlumniListHtml(e.target.value.toLowerCase());
    });

    document.getElementById('alumniChipsContainer').innerHTML = getChipsHtml('alumni');

    document.getElementById('exportAlumniPdfBtn')?.addEventListener('click', async () => {
        showToast('Preparing PDF Directory...', 'info');
        try {
            const res = await fetch('/api/v1/reports/export/pdf', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ filters: alumniFilters, charts: [] })
            });
            const blob = await res.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `alumni_directory_${Date.now()}.pdf`;
            a.click();
        } catch (err) {
            showToast('Failed to generate PDF', 'error');
        }
    });

    document.getElementById('exportAlumniCsvBtn')?.addEventListener('click', () => exportData('csv', alumniFilters));

    loadAlumni();
};

const renderAlumniListHtml = (searchTerm = '') => {
    const list = document.getElementById('alumniList');
    if (!list) return;

    const filtered = currentAlumniList.filter(a => 
        (a.name || '').toLowerCase().includes(searchTerm) || 
        (a.email || '').toLowerCase().includes(searchTerm)
    );

    if (filtered.length === 0) {
        list.innerHTML = '<div class="glass" style="padding:4rem; text-align:center; color:var(--text-muted); width:100%;">No alumni records found matching your criteria.</div>';
        return;
    }

    list.innerHTML = filtered.map(a => `
        <div class="glass" style="padding:1.5rem 2rem; display:flex; align-items:center; justify-content:space-between; gap:2rem;">
            <div style="display:flex; align-items:center; gap:1.5rem; flex:1;">
                <div style="width:50px; height:50px; background:var(--primary); border-radius:12px; display:flex; align-items:center; justify-content:center; font-weight:800; color:black; font-size:1.2rem; flex-shrink:0;">
                    ${a.name.charAt(0)}
                </div>
                <div style="overflow:hidden;">
                    <h4 style="margin:0; font-size:1.1rem; color:white; white-space:nowrap; text-overflow:ellipsis; overflow:hidden;">${a.name}</h4>
                    <p style="margin:0.2rem 0 0; font-size:0.85rem; color:var(--text-muted);">${a.email}</p>
                </div>
            </div>
            <div style="flex:1; display:flex; flex-direction:column; gap:0.25rem;">
                <span style="font-size:0.7rem; color:var(--text-subtle); text-transform:uppercase; font-weight:700;">Programme / Expertise</span>
                <span style="color:var(--primary); font-weight:600; font-size:0.9rem;">${a.programme || 'General Alumni'}</span>
            </div>
            <div style="display:flex; gap:1rem; align-items:center;">
                <button class="btn btn-primary btn-sm view-profile-btn" data-email="${a.email}">
                    <i class="fas fa-external-link-alt"></i> View Profile
                </button>
            </div>
        </div>
    `).join('');

    document.querySelectorAll('.view-profile-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            renderAlumnusProfile(btn.dataset.email);
        });
    });
};

const loadAlumni = () => {
    const list = document.getElementById('alumniList');
    if (!list) return;
    list.innerHTML = '<div style="color:var(--text-muted); padding:2rem;">Searching records...</div>';

    api(`alumni?programme=${encodeURIComponent(alumniFilters.programme)}&gradYear=${encodeURIComponent(alumniFilters.gradYear)}`).then(d => {
        currentAlumniList = d.alumni || [];
        renderAlumniListHtml(document.getElementById('localSearchInput')?.value.toLowerCase() || '');
    }).catch(() => {
        if (list) list.innerHTML = '<div class="glass" style="padding:4rem; text-align:center; color:var(--text-muted);">Failed to load alumni records.</div>';
    });
};

const renderAlumnusProfile = (email) => {
    const content = document.getElementById('dashContent');
    content.innerHTML = '<div style="padding:4rem; text-align:center;"><i class="fas fa-spinner fa-spin fa-3x" style="color:var(--primary);"></i><p style="margin-top:1rem; color:var(--text-muted);">Fetching alumnus profile...</p></div>';
    
    api(`profiles/view?email=${encodeURIComponent(email)}`).then(p => {
        content.innerHTML = `
            <button onclick="switchView('alumni')" class="btn btn-ghost btn-sm" style="margin-bottom:2rem;"><i class="fas fa-arrow-left"></i> Back to Directory</button>
            <div style="display:grid; grid-template-columns:1fr 1.5fr; gap:2.5rem;">
                <div class="glass" style="padding:3rem; border-radius:24px; text-align:center;">
                    <div style="width:120px; height:120px; border-radius:50%; background:linear-gradient(135deg,var(--primary),var(--accent)); margin:0 auto 1.5rem; display:flex; align-items:center; justify-content:center; font-size:3rem; color:white; font-weight:800; box-shadow:0 10px 30px var(--primary-glow);">
                        ${p.name.charAt(0)}
                    </div>
                    <h2 style="margin:0;">${p.name}</h2>
                    <p style="color:var(--primary); font-weight:700; margin-top:0.5rem;">Verified Alumnus</p>
                    <div style="margin-top:2rem; display:flex; flex-direction:column; gap:1rem;">
                        <div style="background:rgba(255,255,255,0.03); padding:1rem; border-radius:12px; text-align:left;">
                            <label style="font-size:0.75rem; color:var(--text-muted); text-transform:uppercase;">Email</label>
                            <div style="font-weight:600;">${p.email}</div>
                        </div>
                        <div style="background:rgba(255,255,255,0.03); padding:1rem; border-radius:12px; text-align:left;">
                            <label style="font-size:0.75rem; color:var(--text-muted); text-transform:uppercase;">Programme</label>
                            <div style="font-weight:600;">${p.programme || 'N/A'}</div>
                        </div>
                        <div style="background:rgba(255,255,255,0.03); padding:1rem; border-radius:12px; text-align:left;">
                            <label style="font-size:0.75rem; color:var(--text-muted); text-transform:uppercase;">Industry</label>
                            <div style="font-weight:600;">${p.industry_sector || 'N/A'}</div>
                        </div>
                    </div>
                </div>
                <div style="display:flex; flex-direction:column; gap:2.5rem;">
                    <div class="glass" style="padding:2.5rem; border-radius:24px;">
                        <h3 style="margin-bottom:1.5rem; display:flex; align-items:center; gap:0.75rem;"><i class="fas fa-info-circle" style="color:var(--primary);"></i> Professional Bio</h3>
                        <p style="color:var(--text-muted); line-height:1.8;">${p.bio || 'This alumnus has not provided a bio yet.'}</p>
                        ${p.linkedin_url ? `<a href="${p.linkedin_url}" target="_blank" class="btn btn-primary btn-sm" style="margin-top:1.5rem;"><i class="fab fa-linkedin"></i> View LinkedIn</a>` : ''}
                    </div>
                    <div class="glass" style="padding:2.5rem; border-radius:24px;">
                        <h3 style="margin-bottom:1.5rem; display:flex; align-items:center; gap:0.75rem;"><i class="fas fa-graduation-cap" style="color:var(--primary);"></i> Education & History</h3>
                        <div style="display:flex; flex-direction:column; gap:1rem;">
                            ${(p.education || []).map(e => `
                                <div style="padding:1rem; background:rgba(255,255,255,0.03); border-radius:12px; border-left:3px solid var(--primary);">
                                    <div style="font-weight:700; color:white;">${e.title}</div>
                                    <div style="font-size:0.85rem; color:var(--text-muted);">${e.institution} • ${e.type}</div>
                                </div>
                            `).join('') || '<p style="color:var(--text-subtle);">No education records listed.</p>'}
                        </div>
                    </div>
                </div>
            </div>
        `;
    }).catch(err => {
        showToast('Failed to load profile', 'error');
        switchView('alumni');
    });
};

// - Profile / Security Audit -
const renderProfile = () => {
    const content = document.getElementById('dashContent');
    content.innerHTML = `
        <div style="display:grid; grid-template-columns:1fr 1.5fr; gap:2.5rem;">
            <div class="glass" style="padding:3rem; border-radius:24px; text-align:center;">
                <div style="width:120px; height:120px; border-radius:50%; background:linear-gradient(135deg,var(--primary),var(--accent)); margin:0 auto 1.5rem; display:flex; align-items:center; justify-content:center; font-size:3rem; color:white; font-weight:800; box-shadow:0 10px 30px var(--primary-glow);">
                    ${user.name.charAt(0)}
                </div>
                <h2 style="margin:0;">${user.name}</h2>
                <p style="color:var(--primary); font-weight:700; margin-top:0.5rem;">University Administrator</p>
                <div style="margin-top:2rem; display:flex; flex-direction:column; gap:1rem;">
                    <div style="background:rgba(255,255,255,0.03); padding:1rem; border-radius:12px; text-align:left;">
                        <label style="font-size:0.75rem; color:var(--text-muted); text-transform:uppercase;">Email</label>
                        <div style="font-weight:600;">${user.email}</div>
                    </div>
                    <div style="background:rgba(255,255,255,0.03); padding:1rem; border-radius:12px; text-align:left;">
                        <label style="font-size:0.75rem; color:var(--text-muted); text-transform:uppercase;">Access Scope</label>
                        <div style="font-weight:700; color:var(--primary); font-family:monospace;" id="userScopeBadge">...</div>
                    </div>
                </div>
            </div>
            <div style="display:flex; flex-direction:column; gap:2.5rem;">
                <div class="glass" style="padding:2.5rem; border-radius:24px;">
                    <h3 style="margin-bottom:1.5rem; display:flex; align-items:center; gap:0.75rem;"><i class="fas fa-lock" style="color:var(--primary);"></i> Security Settings</h3>
                    <form id="changePassForm" style="display:flex; flex-direction:column; gap:1.25rem;">
                        <div class="form-group">
                            <label>Current Password</label>
                            <input type="password" id="currPass" placeholder="••••••••" required style="width:100%; padding:0.75rem; background:rgba(0,0,0,0.2); border:1px solid rgba(255,255,255,0.1); border-radius:8px; color:white;">
                        </div>
                        <div class="form-group">
                            <label>New Password</label>
                            <input type="password" id="newPass" placeholder="••••••••" required style="width:100%; padding:0.75rem; background:rgba(0,0,0,0.2); border:1px solid rgba(255,255,255,0.1); border-radius:8px; color:white;">
                        </div>
                        <button type="submit" class="btn btn-primary">Change Password</button>
                    </form>
                </div>
                <div class="glass" style="padding:2.5rem; border-radius:24px;">
                    <h3 style="margin-bottom:1.5rem; display:flex; align-items:center; gap:0.75rem;"><i class="fas fa-history" style="color:var(--primary);"></i> Security Audit Log</h3>
                    <div id="usageLogs" style="font-size:0.8rem; color:var(--text-muted); max-height:200px; overflow-y:auto;">
                        Loading security logs...
                    </div>
                </div>
            </div>
        </div>
    `;

    document.getElementById('changePassForm')?.addEventListener('submit', e => {
        e.preventDefault();
        const currentPassword = document.getElementById('currPass').value;
        const newPassword = document.getElementById('newPass').value;
        
        api('auth/change-password', {
            method: 'POST',
            body: JSON.stringify({ currentPassword, newPassword })
        }).then(() => {
            showToast('Password changed successfully!', 'success');
            e.target.reset();
        }).catch(err => showToast(err.message, 'error'));
    });

    api('auth/me').then(d => {
        const badge = document.getElementById('userScopeBadge');
        if (badge) {
            // Display the actual permissions from the API key instead of 'full'
            const perms = window._systemPermissions.length > 0 
                ? window._systemPermissions.join(', ').toUpperCase()
                : 'FULL ACCESS (LOCAL)';
            badge.textContent = perms;
        }
    });

    api('analytics/usage-logs').then(d => {
        const logBox = document.getElementById('usageLogs');
        if (!logBox) return;
        if (!d.logs || d.logs.length === 0) {
            logBox.innerHTML = '<div style="padding:1rem; color:var(--text-muted);">No audit logs found.</div>';
            return;
        }
        logBox.innerHTML = d.logs.map(l => `
            <div style="padding:0.75rem 0; border-bottom:1px solid rgba(255,255,255,0.05);">
                <div style="display:flex; justify-content:space-between;">
                    <span style="color:white; font-weight:600;">${l.method} ${l.endpoint}</span>
                    <span style="font-size:0.7rem;">${new Date(l.timestamp).toLocaleString()}</span>
                </div>
            </div>
        `).join('');
    }).catch(() => {
        const logBox = document.getElementById('usageLogs');
        if (logBox) logBox.innerHTML = '<div style="color:var(--text-muted);">Could not load audit logs.</div>';
    });
};

// Authentication
const switchView = (view) => {
    // Permission Gate for specific views
    if (view === 'insights' && !hasPerm('read:analytics')) {
        showToast('Access Denied: read:analytics required', 'error');
        return;
    }
    if (view === 'alumni' && !hasPerm('read:alumni')) {
        showToast('Access Denied: read:alumni required', 'error');
        return;
    }

    currentView = view;
    destroyCharts();
    document.querySelectorAll('.sidebar-item').forEach(i => i.classList.remove('active'));
    document.querySelector(`[data-view="${view}"]`)?.classList.add('active');
    document.getElementById('viewTitle').textContent = view.charAt(0).toUpperCase() + view.slice(1);

    if (view === 'overview') renderOverview();
    if (view === 'insights') renderInsights();
    if (view === 'alumni')   renderAlumni();
    if (view === 'profile')  renderProfile();
};


const showDashboard = async () => {
    document.getElementById('authContainer').classList.add('hidden');
    document.getElementById('dashboardContainer').classList.remove('hidden');
    document.getElementById('userName').textContent = user.name;
    
    // Load permission scopes for the current API key
    await loadSystemPermissions();

    // Fetch global filter options once and cache them before showing views
    api('analytics/filters').then(f => {
        availableFilters = f;
        switchView('overview');
    }).catch(() => switchView('overview'));
};


// - Export Data (Alumni List APIs) -
const exportData = (type, filtersObj) => {
    showToast(`Preparing ${type.toUpperCase()}...`, 'info');
    fetch(`/api/v1/reports/export/${type}?programme=${encodeURIComponent(filtersObj.programme)}&gradYear=${encodeURIComponent(filtersObj.gradYear)}`, {
        headers: { 'Authorization': `Bearer ${token}` }
    })
        .then(r => r.blob())
        .then(blob => {
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `report_${type}_${Date.now()}.${type}`;
            a.click();
        });
};

const showPage = (id) => {
    document.querySelectorAll('.page').forEach(p => p.classList.add('hidden'));
    document.getElementById(id)?.classList.remove('hidden');
};

// UI Helpers
document.getElementById('navLogin')?.addEventListener('click', () => showPage('loginPage'));
document.getElementById('navRegister')?.addEventListener('click', () => showPage('registerPage'));
document.getElementById('forgotPasswordBtn')?.addEventListener('click', () => showPage('forgotPasswordPage'));
document.getElementById('backToLogin')?.addEventListener('click', () => showPage('loginPage'));

document.getElementById('registerForm')?.addEventListener('submit', e => {
    e.preventDefault();
    api('auth/register', {
        method: 'POST',
        body: JSON.stringify({
            name: document.getElementById('regName').value,
            email: document.getElementById('regEmail').value,
            password: document.getElementById('regPassword').value
        })
    }).then(() => {
        showToast('Registration successful! Please sign in.', 'success');
        showPage('loginPage');
    }).catch(err => showToast(err.message, 'error'));
});

document.getElementById('loginForm')?.addEventListener('submit', e => {
    e.preventDefault();
    api('auth/login', {
        method: 'POST',
        body: JSON.stringify({
            email: document.getElementById('loginEmail').value,
            password: document.getElementById('loginPassword').value
        })
    }).then(d => {
        token = d.access_token; user = d.user;
        localStorage.setItem('token', token);
        localStorage.setItem('user', JSON.stringify(user));
        showDashboard();
    }).catch(err => showToast(err.message, 'error'));
});

document.getElementById('logoutBtn')?.addEventListener('click', () => {
    if (confirm('Log out?')) { localStorage.clear(); location.reload(); }
});

document.getElementById('forgotForm')?.addEventListener('submit', e => {
    e.preventDefault();
    const email = document.getElementById('forgotEmail').value;
    api('auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email })
    }).then(d => {
        showToast(d.message, 'success');
        document.getElementById('forgotForm').classList.add('hidden');
        document.getElementById('resetForm').classList.remove('hidden');
    }).catch(err => showToast(err.message, 'error'));
});

document.getElementById('resetForm')?.addEventListener('submit', e => {
    e.preventDefault();
    const token = document.getElementById('resetToken').value;
    const password = document.getElementById('resetNewPass').value;
    const confirm = document.getElementById('resetConfirmPass').value;

    if (password !== confirm) return showToast('Passwords do not match.', 'error');

    api('auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password })
    }).then(d => {
        showToast(d.message, 'success');
        showPage('loginPage');
        // Reset the forms for next time
        document.getElementById('forgotForm').classList.remove('hidden');
        document.getElementById('resetForm').classList.add('hidden');
        e.target.reset();
        document.getElementById('forgotForm').reset();
    }).catch(err => showToast(err.message, 'error'));
});

document.querySelectorAll('.sidebar-item[data-view]').forEach(item =>
    item.addEventListener('click', () => switchView(item.dataset.view))
);

window.addEventListener('load', init);

window.downloadChart = (canvasId, name) => {
    try {
        const canvas = document.getElementById(canvasId);
        if (!canvas) {
            showToast('Chart canvas not found', 'error');
            return;
        }
        const url = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = url;
        a.download = `chart_${name}_${Date.now()}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        showToast('Image Downloaded!', 'success');
    } catch (err) {
        console.error('Download error:', err);
        showToast('Failed to download image', 'error');
    }
};
