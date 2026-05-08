/* ═══════════════════════════════════════════════════════ */
/* dashboard.js — Navigation & View Rendering            */
/* ═══════════════════════════════════════════════════════ */

let currentFilters = {};
let filterOptions = {};

function initDashboard() {
    document.querySelectorAll('.sidebar-item').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.sidebar-item').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            loadView(btn.dataset.view);
        });
    });
    loadView('overview');
}

function setPageHeader(title, subtitle) {
    document.getElementById('pageTitle').textContent = title;
    document.getElementById('pageSubtitle').textContent = subtitle;
}

async function loadView(view) {
    const content = document.getElementById('dashContent');
    destroyAllCharts();

    switch (view) {
        case 'overview': await renderOverview(content); break;
        case 'insights': await renderAnalytics(content); break;
        case 'alumni': await renderAlumniDir(content); break;
        case 'reports': await renderReports(content); break;
        case 'profile': await renderProfile(content); break;
        case 'bidding': await renderBidding(content); break;
        case 'settings': await renderSettings(content); break;
        default: content.innerHTML = '<div class="empty-state"><i class="fas fa-question-circle"></i><h3>Page not found</h3></div>';
    }
}

// - Overview -
async function renderOverview(el) {
    setPageHeader('Overview', 'University analytics at a glance');
    el.innerHTML = '<div class="loading-overlay"><div class="spinner"></div> Loading dashboard...</div>';

    try {
        const summary = await apiFetch('analytics/summary');
        el.innerHTML = `
            <div class="kpi-grid">
                <div class="kpi-card"><div class="kpi-icon"><i class="fas fa-graduation-cap"></i></div><div class="kpi-value">${summary.total_alumni}</div><div class="kpi-label">Total Alumni</div></div>
                <div class="kpi-card"><div class="kpi-icon"><i class="fas fa-certificate"></i></div><div class="kpi-value">${summary.total_certifications}</div><div class="kpi-label">Certifications</div></div>
                <div class="kpi-card"><div class="kpi-icon"><i class="fas fa-building"></i></div><div class="kpi-value">${summary.top_industry?.industry_sector || 'N/A'}</div><div class="kpi-label">Top Industry</div></div>
                <div class="kpi-card"><div class="kpi-icon"><i class="fas fa-star"></i></div><div class="kpi-value">${summary.featured_alumnus?.name || 'None'}</div><div class="kpi-label">Featured Alumnus</div></div>
                <div class="kpi-card"><div class="kpi-icon"><i class="fas fa-book"></i></div><div class="kpi-value">${summary.total_programmes}</div><div class="kpi-label">Programmes</div></div>
            </div>
            <div class="chart-grid">
                <div class="chart-card"><div class="chart-header"><div><div class="chart-title">Industry Distribution</div><div class="chart-subtitle">Where alumni work</div></div><button class="btn btn-ghost btn-sm" onclick="downloadChart('overviewIndustry','industry')"><i class="fas fa-download"></i></button></div><div class="chart-container"><canvas id="overviewIndustry"></canvas></div></div>
                <div class="chart-card"><div class="chart-header"><div><div class="chart-title">Graduation Breakdown</div><div class="chart-subtitle">Alumni per cohort</div></div><button class="btn btn-ghost btn-sm" onclick="downloadChart('overviewGrad','graduation')"><i class="fas fa-download"></i></button></div><div class="chart-container"><canvas id="overviewGrad"></canvas></div></div>
            </div>`;
        renderIndustryDist('overviewIndustry');
        renderGradBreakdown('overviewGrad');
    } catch (err) {
        el.innerHTML = '<div class="empty-state"><i class="fas fa-exclamation-triangle"></i><h3>Failed to load</h3><p>' + (err.message || '') + '</p></div>';
    }
}

// - Full Analytics -
async function renderAnalytics(el) {
    setPageHeader('Analytics', 'Interactive trend charts and insights');

    try {
        filterOptions = await apiFetch('analytics/filters');
    } catch(e) { filterOptions = { programmes: [], industries: [], graduation_years: [] }; }

    const progOpts = filterOptions.programmes?.map(p => `<option value="${p}">${p}</option>`).join('') || '';
    const indOpts = filterOptions.industries?.map(i => `<option value="${i}">${i}</option>`).join('') || '';

    el.innerHTML = `
        <div class="filter-bar">
            <div class="filter-group"><label>Programme</label><select id="filterProg"><option value="">All</option>${progOpts}</select></div>
            <div class="filter-group"><label>Year From</label><input type="number" id="filterYearFrom" placeholder="2018" min="2000" max="2030"></div>
            <div class="filter-group"><label>Year To</label><input type="number" id="filterYearTo" placeholder="2025" min="2000" max="2030"></div>
            <div class="filter-group"><label>Industry</label><select id="filterInd"><option value="">All</option>${indOpts}</select></div>
            <div class="filter-actions">
                <button class="btn btn-primary btn-sm" onclick="applyFilters()"><i class="fas fa-filter"></i> Apply</button>
                <button class="btn btn-ghost btn-sm" onclick="clearFilters()"><i class="fas fa-times"></i> Clear</button>
            </div>
        </div>
        <div class="chart-grid">
            <div class="chart-card"><div class="chart-header"><div><div class="chart-title">Certification Trends</div><div class="chart-subtitle">Skill adoption over time</div></div><button class="btn btn-ghost btn-sm" onclick="downloadChart('chartCertTrends','cert_trends')"><i class="fas fa-download"></i></button></div><div class="chart-container"><canvas id="chartCertTrends"></canvas></div></div>
            <div class="chart-card"><div class="chart-header"><div><div class="chart-title">Industry Distribution</div><div class="chart-subtitle">Sector breakdown</div></div><button class="btn btn-ghost btn-sm" onclick="downloadChart('chartIndustry','industry')"><i class="fas fa-download"></i></button></div><div class="chart-container"><canvas id="chartIndustry"></canvas></div></div>
            <div class="chart-card"><div class="chart-header"><div><div class="chart-title">Top Skills & Certifications</div><div class="chart-subtitle">Most popular across alumni</div></div><button class="btn btn-ghost btn-sm" onclick="downloadChart('chartTopSkills','top_skills')"><i class="fas fa-download"></i></button></div><div class="chart-container"><canvas id="chartTopSkills"></canvas></div></div>
            <div class="chart-card"><div class="chart-header"><div><div class="chart-title">Graduation Cohorts</div><div class="chart-subtitle">Alumni per year</div></div><button class="btn btn-ghost btn-sm" onclick="downloadChart('chartGrad','graduation')"><i class="fas fa-download"></i></button></div><div class="chart-container"><canvas id="chartGrad"></canvas></div></div>
            <div class="chart-card full-width"><div class="chart-header"><div><div class="chart-title">Career Pathways</div><div class="chart-subtitle">Programme → Industry mapping</div></div><button class="btn btn-ghost btn-sm" onclick="downloadChart('chartPathways','pathways')"><i class="fas fa-download"></i></button></div><div class="chart-container"><canvas id="chartPathways"></canvas></div></div>
            <div class="chart-card"><div class="chart-header"><div><div class="chart-title">Development Timeline</div><div class="chart-subtitle">Professional learning activity</div></div><button class="btn btn-ghost btn-sm" onclick="downloadChart('chartTimeline','timeline')"><i class="fas fa-download"></i></button></div><div class="chart-container"><canvas id="chartTimeline"></canvas></div></div>
            <div class="chart-card"><div class="chart-header"><div><div class="chart-title">Employment Growth</div><div class="chart-subtitle">New positions by quarter</div></div><button class="btn btn-ghost btn-sm" onclick="downloadChart('chartEmployment','employment')"><i class="fas fa-download"></i></button></div><div class="chart-container"><canvas id="chartEmployment"></canvas></div></div>
            <div class="chart-card full-width"><div class="chart-header"><div><div class="chart-title">Programme vs Industry</div><div class="chart-subtitle">Stacked distribution</div></div><button class="btn btn-ghost btn-sm" onclick="downloadChart('chartProgInd','prog_industry')"><i class="fas fa-download"></i></button></div><div class="chart-container"><canvas id="chartProgInd"></canvas></div></div>
        </div>`;
    refreshAllCharts();
}

function getFilters() {
    return {
        programme: document.getElementById('filterProg')?.value || '',
        year_from: document.getElementById('filterYearFrom')?.value || '',
        year_to: document.getElementById('filterYearTo')?.value || '',
        industry: document.getElementById('filterInd')?.value || '',
    };
}

function applyFilters() {
    currentFilters = getFilters();
    // Remove empty values
    Object.keys(currentFilters).forEach(k => { if (!currentFilters[k]) delete currentFilters[k]; });
    refreshAllCharts();
    showToast('Filters applied', 'info');
}

function clearFilters() {
    currentFilters = {};
    if (document.getElementById('filterProg')) document.getElementById('filterProg').value = '';
    if (document.getElementById('filterYearFrom')) document.getElementById('filterYearFrom').value = '';
    if (document.getElementById('filterYearTo')) document.getElementById('filterYearTo').value = '';
    if (document.getElementById('filterInd')) document.getElementById('filterInd').value = '';
    refreshAllCharts();
    showToast('Filters cleared', 'info');
}

function refreshAllCharts() {
    const f = currentFilters;
    renderCertTrends('chartCertTrends', f);
    renderIndustryDist('chartIndustry', f);
    renderTopSkills('chartTopSkills', f);
    renderGradBreakdown('chartGrad', f);
    renderCareerPathways('chartPathways', f);
    renderDevTimeline('chartTimeline', f);
    renderEmploymentGrowth('chartEmployment', f);
    renderProgIndustry('chartProgInd', f);
}

// - Alumni Directory -
async function renderAlumniDir(el) {
    setPageHeader('Alumni Directory', 'Browse and search verified alumni');
    el.innerHTML = `
        <div class="filter-bar">
            <div class="filter-group"><label>Search</label><input type="text" id="alumniSearch" placeholder="Name or email..."></div>
            <div class="filter-actions">
                <button class="btn btn-primary btn-sm" onclick="searchAlumni()"><i class="fas fa-search"></i> Search</button>
                <button class="btn btn-ghost btn-sm" onclick="exportCSV()"><i class="fas fa-file-csv"></i> CSV</button>
                <button class="btn btn-ghost btn-sm" onclick="exportPDF()"><i class="fas fa-file-pdf"></i> PDF</button>
            </div>
        </div>
        <div id="alumniTable"><div class="loading-overlay"><div class="spinner"></div> Loading...</div></div>`;
    searchAlumni();
}

async function searchAlumni() {
    const search = document.getElementById('alumniSearch')?.value || '';
    const tableEl = document.getElementById('alumniTable');
    try {
        const data = await apiFetch(`alumni?search=${encodeURIComponent(search)}`);
        const alumni = data.alumni || [];
        if (alumni.length === 0) {
            tableEl.innerHTML = '<div class="empty-state"><i class="fas fa-users"></i><h3>No alumni found</h3></div>';
            return;
        }
        tableEl.innerHTML = `<div class="data-table-wrapper"><table class="data-table"><thead><tr><th>Name</th><th>Email</th><th>Programme</th><th>Year</th><th>Industry</th></tr></thead><tbody>${alumni.map(a => `<tr><td>${a.name||'—'}</td><td>${a.email||'—'}</td><td><span class="badge badge-primary">${a.programme||'—'}</span></td><td>${a.graduation_year||'—'}</td><td><span class="badge badge-info">${a.industry_sector||'—'}</span></td></tr>`).join('')}</tbody></table></div>`;
    } catch (err) {
        tableEl.innerHTML = '<div class="empty-state"><h3>Error loading alumni</h3></div>';
    }
}

// - Reports & Export -
async function renderReports(el) {
    setPageHeader('Reports & Export', 'Download data and manage filter presets');
    el.innerHTML = `
        <div class="section-header"><h3 class="section-title">Export Data</h3></div>
        <div class="card" style="margin-bottom:24px;padding:24px;">
            <p style="color:var(--text-secondary);margin-bottom:16px;">Export alumni data with current filters applied.</p>
            <div style="display:flex;gap:12px;flex-wrap:wrap;">
                <button class="btn btn-primary" onclick="exportCSV()"><i class="fas fa-file-csv"></i> Export CSV</button>
                <button class="btn btn-success" onclick="exportPDF()"><i class="fas fa-file-pdf"></i> Export PDF</button>
            </div>
        </div>
        <div class="section-header"><h3 class="section-title">Saved Filter Presets</h3><button class="btn btn-ghost btn-sm" onclick="showSavePresetModal()"><i class="fas fa-plus"></i> Save Current</button></div>
        <div id="presetsList"><div class="loading-overlay"><div class="spinner"></div></div></div>
        <div id="savePresetModal" class="hidden" style="margin-top:16px;">
            <div class="card" style="padding:20px;">
                <div class="form-group"><label>Preset Name</label><input type="text" id="presetName" placeholder="e.g. CS Grads 2023"></div>
                <div style="display:flex;gap:8px;"><button class="btn btn-primary btn-sm" onclick="savePreset()">Save</button><button class="btn btn-ghost btn-sm" onclick="document.getElementById('savePresetModal').classList.add('hidden')">Cancel</button></div>
            </div>
        </div>`;
    loadPresets();
}

function showSavePresetModal() { document.getElementById('savePresetModal').classList.remove('hidden'); }

async function loadPresets() {
    const el = document.getElementById('presetsList');
    try {
        const data = await apiFetch('reports/presets');
        const presets = data.presets || [];
        if (presets.length === 0) { el.innerHTML = '<div class="empty-state"><i class="fas fa-bookmark"></i><h3>No saved presets</h3></div>'; return; }
        el.innerHTML = `<div class="presets-list">${presets.map(p => `<div class="preset-card"><h4>${p.name}</h4><p>${JSON.stringify(p.filters)}</p><div style="margin-top:10px;display:flex;gap:8px;"><button class="btn btn-primary btn-sm" onclick='applyPreset(${JSON.stringify(p.filters).replace(/'/g,"&#39;")})'>Apply</button><button class="btn btn-danger btn-sm" onclick="deletePreset(${p.id})"><i class="fas fa-trash"></i></button></div></div>`).join('')}</div>`;
    } catch (err) { el.innerHTML = '<div class="empty-state"><h3>Error loading presets</h3></div>'; }
}

async function savePreset() {
    const name = document.getElementById('presetName').value;
    if (!name) return showToast('Name required', 'error');
    try {
        await apiFetch('reports/presets', { method: 'POST', body: JSON.stringify({ name, filters: currentFilters }) });
        showToast('Preset saved!', 'success');
        document.getElementById('savePresetModal').classList.add('hidden');
        loadPresets();
    } catch (err) { showToast('Failed to save', 'error'); }
}

async function deletePreset(id) {
    try { await apiFetch(`reports/presets/${id}`, { method: 'DELETE' }); showToast('Deleted', 'info'); loadPresets(); }
    catch (err) { showToast('Failed', 'error'); }
}

function applyPreset(filters) {
    currentFilters = filters;
    showToast('Preset applied!', 'success');
    
    // Automatically redirect to insights to see the results
    document.querySelectorAll('.sidebar-item').forEach(b => {
        b.classList.remove('active');
        if (b.dataset.view === 'insights') b.classList.add('active');
    });
    loadView('insights');
}

// - Profile View -
async function renderProfile(el) {
    setPageHeader('My Profile', 'Manage your alumni profile');
    el.innerHTML = '<div class="loading-overlay"><div class="spinner"></div></div>';
    try {
        const p = await apiFetch('profiles/me');
        el.innerHTML = `<div class="card" style="max-width:700px;">
            <h3 class="gradient-text" style="margin-bottom:16px;">${p.name || 'Your Profile'}</h3>
            <p style="color:var(--text-muted);margin-bottom:4px;">${p.email}</p>
            <p style="color:var(--text-muted);margin-bottom:16px;">${p.programme||'—'} | Class of ${p.graduation_year||'—'} | ${p.industry_sector||'—'}</p>
            <hr class="divider">
            <p><strong>Bio:</strong> ${p.bio || 'Not set'}</p>
            <p><strong>LinkedIn:</strong> ${p.linkedin_url ? `<a href="${p.linkedin_url}" target="_blank">${p.linkedin_url}</a>` : 'Not set'}</p>
            <hr class="divider">
            <h4 style="margin-bottom:8px;">Education (${(p.education||[]).length})</h4>
            ${(p.education||[]).map(e => `<p class="badge badge-primary" style="margin:2px;">${e.type}: ${e.title}</p>`).join(' ') || '<p style="color:var(--text-muted);">None</p>'}
            <h4 style="margin:12px 0 8px;">Employment (${(p.employment||[]).length})</h4>
            ${(p.employment||[]).map(e => `<p class="badge badge-info" style="margin:2px;">${e.title} @ ${e.company}</p>`).join(' ') || '<p style="color:var(--text-muted);">None</p>'}
        </div>`;
    } catch (err) { el.innerHTML = '<div class="empty-state"><h3>Failed to load profile</h3></div>'; }
}

// - Bidding View -
async function renderBidding(el) {
    setPageHeader('Bidding Arena', 'Compete for the featured Alumni of the Day slot');
    el.innerHTML = '<div class="loading-overlay"><div class="spinner"></div></div>';
    try {
        const tomorrow = await apiFetch('bids/tomorrow');
        const bids = await apiFetch('bids/mine');
        el.innerHTML = `<div class="card" style="max-width:600px;margin-bottom:20px;">
            <h3 class="gradient-text">Tomorrow's Slot — ${tomorrow.date}</h3>
            <p style="color:var(--text-muted);margin:8px 0;">Total bids: <strong>${tomorrow.total_bids}</strong> | Winner selected: <strong>${tomorrow.winner_selected ? 'Yes' : 'Not yet'}</strong></p>
            ${tomorrow.your_bid ? `<p>Your bid: <span class="badge badge-success">£${parseFloat(tomorrow.your_bid.amount).toFixed(2)}</span></p>` : '<p style="color:var(--text-muted);">You haven\'t bid yet.</p>'}
            <hr class="divider">
            <form id="bidForm"><div class="form-group"><label>Bid Amount (£)</label><input type="number" id="bidAmount" step="0.01" min="0.01" placeholder="25.00" required></div><input type="hidden" id="bidDate" value="${tomorrow.date}"><button type="submit" class="btn btn-primary"><i class="fas fa-gavel"></i> Place Bid</button></form>
        </div>
        <h4 style="margin-bottom:12px;">Your Bid History</h4>
        <div class="data-table-wrapper"><table class="data-table"><thead><tr><th>Date</th><th>Amount</th><th>Status</th></tr></thead><tbody>${(bids.bids||[]).map(b=>`<tr><td>${b.slot_date}</td><td>£${parseFloat(b.amount).toFixed(2)}</td><td><span class="badge badge-${b.status==='won'?'success':b.status==='lost'?'danger':'warning'}">${b.status}</span></td></tr>`).join('')}</tbody></table></div>`;
        
        document.getElementById('bidForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
                const data = await apiFetch('bids/place', { method: 'POST', body: JSON.stringify({ amount: parseFloat(document.getElementById('bidAmount').value), slot_date: document.getElementById('bidDate').value }) });
                showToast(data.message, 'success');
                renderBidding(el);
            } catch (err) { showToast(err.error || 'Bid failed', 'error'); }
        });
    } catch (err) { el.innerHTML = '<div class="empty-state"><h3>Failed to load bidding</h3></div>'; }
}

// - Settings / API Keys -
async function renderSettings(el) {
    setPageHeader('API Keys', 'Manage developer API keys with granular scoping');
    el.innerHTML = `<div class="card" style="margin-bottom:20px;padding:24px;">
        <h3 style="margin-bottom:16px;">Generate New Key</h3>
        <form id="genKeyForm">
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
                <div class="form-group"><label>Key Name</label><input type="text" id="keyName" placeholder="e.g. Mobile App" required></div>
                <div class="form-group"><label>Scope</label><select id="keyScope"><option value="full">Full Access</option><option value="read:alumni">Read: Alumni</option><option value="read:analytics">Read: Analytics</option><option value="read:donations">Read: Donations</option><option value="read:alumni_of_day">Read: Alumni of Day</option></select></div>
            </div>
            <button type="submit" class="btn btn-primary"><i class="fas fa-key"></i> Generate</button>
        </form>
    </div>
    <div id="keyResult" class="hidden card" style="margin-bottom:20px;padding:20px;border-color:var(--success);"></div>
    <h4 style="margin-bottom:12px;">Your API Keys</h4>
    <div id="keysList"><div class="loading-overlay"><div class="spinner"></div></div></div>`;

    loadKeys();

    document.getElementById('genKeyForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
            const data = await apiFetch('stats/generate', { method: 'POST', body: JSON.stringify({ name: document.getElementById('keyName').value, scope: document.getElementById('keyScope').value }) });
            const resultEl = document.getElementById('keyResult');
            resultEl.classList.remove('hidden');
            resultEl.innerHTML = `<h4 style="color:var(--success);margin-bottom:8px;">✓ Key Generated!</h4><p style="word-break:break-all;font-family:monospace;background:rgba(0,0,0,0.3);padding:12px;border-radius:8px;margin:8px 0;">${data.key}</p><p style="font-size:0.82rem;color:var(--text-muted);">Scope: ${data.scope} | Expires: ${new Date(data.expires_at).toLocaleDateString()}</p><p style="color:var(--warning);font-size:0.82rem;margin-top:8px;">⚠ Copy now — this key will never be shown again.</p>`;
            showToast('API key generated!', 'success');
            loadKeys();
        } catch (err) { showToast(err.error || 'Failed', 'error'); }
    });
}

async function loadKeys() {
    const el = document.getElementById('keysList');
    try {
        const data = await apiFetch('stats/keys');
        const keys = data.my_keys || [];
        if (keys.length === 0) { el.innerHTML = '<div class="empty-state"><i class="fas fa-key"></i><h3>No API keys</h3></div>'; return; }
        el.innerHTML = `<div class="data-table-wrapper"><table class="data-table"><thead><tr><th>Name</th><th>Scope</th><th>Prefix</th><th>Status</th><th>Created</th><th>Action</th></tr></thead><tbody>${keys.map(k => `<tr><td>${k.name}</td><td><span class="badge badge-info">${k.scope}</span></td><td><code>${k.token_prefix}...</code></td><td>${k.revoked ? '<span class="badge badge-danger">Revoked</span>' : '<span class="badge badge-success">Active</span>'}</td><td>${new Date(k.created_at).toLocaleDateString()}</td><td>${!k.revoked ? `<button class="btn btn-danger btn-sm" onclick="revokeKey(${k.id})">Revoke</button>` : '—'}</td></tr>`).join('')}</tbody></table></div>`;
    } catch (err) { el.innerHTML = '<div class="empty-state"><h3>Error loading keys</h3></div>'; }
}

async function revokeKey(id) {
    try { await apiFetch('auth/revoke', { method: 'POST', body: JSON.stringify({ key_id: id }) }); showToast('Key revoked', 'info'); loadKeys(); }
    catch (err) { showToast('Failed', 'error'); }
}
