/* ═══════════════════════════════════════════════════════ */
/* charts.js — Chart.js rendering & configuration        */
/* ═══════════════════════════════════════════════════════ */

// Chart.js global defaults for dark theme
Chart.defaults.color = '#a0a0b8';
Chart.defaults.borderColor = 'rgba(255, 255, 255, 0.06)';
Chart.defaults.font.family = "'Plus Jakarta Sans', sans-serif";

const chartColors = [
    '#6c5ce7', '#00cec9', '#00b894', '#fdcb6e', '#e17055',
    '#74b9ff', '#a29bfe', '#81ecec', '#55efc4', '#ffeaa7',
    '#fab1a0', '#dfe6e9', '#ff7675', '#fd79a8', '#636e72'
];

const chartInstances = {};

function destroyChart(id) {
    if (chartInstances[id]) {
        chartInstances[id].destroy();
        delete chartInstances[id];
    }
}

function destroyAllCharts() {
    Object.keys(chartInstances).forEach(id => destroyChart(id));
}

// - 1. Certification Trends (Line Chart) -
async function renderCertTrends(canvasId, filters = {}) {
    destroyChart(canvasId);
    try {
        const qs = new URLSearchParams(filters).toString();
        const data = await apiFetch(`analytics/certification-trends?${qs}`);
        const trends = data.trends || [];

        // Group by year, then by cert title
        const years = [...new Set(trends.map(t => t.year))].sort();
        const titles = [...new Set(trends.map(t => t.title))].slice(0, 6);

        const datasets = titles.map((title, i) => ({
            label: title,
            data: years.map(y => {
                const match = trends.find(t => t.year === y && t.title === title);
                return match ? match.count : 0;
            }),
            borderColor: chartColors[i % chartColors.length],
            backgroundColor: chartColors[i % chartColors.length] + '20',
            tension: 0.4,
            fill: true,
            pointRadius: 4,
            pointHoverRadius: 7,
        }));

        const ctx = document.getElementById(canvasId);
        if (!ctx) return;
        
        chartInstances[canvasId] = new Chart(ctx, {
            type: 'line',
            data: { labels: years, datasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { position: 'bottom', labels: { padding: 16, usePointStyle: true } },
                    tooltip: { mode: 'index', intersect: false }
                },
                scales: {
                    y: { beginAtZero: true, ticks: { stepSize: 1 } }
                },
                animation: { duration: 800, easing: 'easeOutQuart' }
            }
        });
    } catch (err) {
        console.error('Cert trends chart error:', err);
    }
}

// - 2. Industry Distribution (Doughnut) -
async function renderIndustryDist(canvasId, filters = {}) {
    destroyChart(canvasId);
    try {
        const qs = new URLSearchParams(filters).toString();
        const data = await apiFetch(`analytics/industry-distribution?${qs}`);
        const dist = data.distribution || [];

        const ctx = document.getElementById(canvasId);
        if (!ctx) return;

        chartInstances[canvasId] = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: dist.map(d => d.industry_sector),
                datasets: [{
                    data: dist.map(d => d.count),
                    backgroundColor: chartColors,
                    borderWidth: 0,
                    hoverOffset: 8,
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '60%',
                plugins: {
                    legend: { position: 'right', labels: { padding: 12, usePointStyle: true, font: { size: 11 } } }
                },
                animation: { animateRotate: true, duration: 1000 }
            }
        });
    } catch (err) {
        console.error('Industry dist chart error:', err);
    }
}

// - 3. Graduation Breakdown (Bar Chart) -
async function renderGradBreakdown(canvasId, filters = {}) {
    destroyChart(canvasId);
    try {
        const qs = new URLSearchParams(filters).toString();
        const data = await apiFetch(`analytics/graduation-breakdown?${qs}`);
        const bd = data.breakdown || [];

        const ctx = document.getElementById(canvasId);
        if (!ctx) return;

        chartInstances[canvasId] = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: bd.map(b => b.year),
                datasets: [{
                    label: 'Alumni Count',
                    data: bd.map(b => b.count),
                    backgroundColor: chartColors.map(c => c + 'CC'),
                    borderColor: chartColors,
                    borderWidth: 1,
                    borderRadius: 6,
                    maxBarThickness: 50,
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } },
                animation: { duration: 800 }
            }
        });
    } catch (err) {
        console.error('Grad breakdown chart error:', err);
    }
}

// - 4. Top Skills (Horizontal Bar) -
async function renderTopSkills(canvasId, filters = {}) {
    destroyChart(canvasId);
    try {
        const qs = new URLSearchParams(filters).toString();
        const data = await apiFetch(`analytics/top-skills?${qs}`);
        const skills = data.skills || [];

        const ctx = document.getElementById(canvasId);
        if (!ctx) return;

        chartInstances[canvasId] = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: skills.map(s => s.title),
                datasets: [{
                    label: 'Holders',
                    data: skills.map(s => s.count),
                    backgroundColor: skills.map((_, i) => chartColors[i % chartColors.length] + 'BB'),
                    borderRadius: 4,
                }]
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: { x: { beginAtZero: true, ticks: { stepSize: 1 } } },
                animation: { duration: 800 }
            }
        });
    } catch (err) {
        console.error('Top skills chart error:', err);
    }
}

// - 5. Career Pathways (Grouped Bar) -
async function renderCareerPathways(canvasId, filters = {}) {
    destroyChart(canvasId);
    try {
        const qs = new URLSearchParams(filters).toString();
        const data = await apiFetch(`analytics/career-pathways?${qs}`);
        const pathways = data.pathways || [];

        const programmes = [...new Set(pathways.map(p => p.programme))];
        const industries = [...new Set(pathways.map(p => p.industry_sector))].slice(0, 8);

        const datasets = industries.map((ind, i) => ({
            label: ind,
            data: programmes.map(prog => {
                const match = pathways.find(p => p.programme === prog && p.industry_sector === ind);
                return match ? match.count : 0;
            }),
            backgroundColor: chartColors[i % chartColors.length] + 'BB',
            borderRadius: 4,
        }));

        const ctx = document.getElementById(canvasId);
        if (!ctx) return;

        chartInstances[canvasId] = new Chart(ctx, {
            type: 'bar',
            data: { labels: programmes, datasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom', labels: { padding: 12, usePointStyle: true, font: { size: 10 } } } },
                scales: { y: { beginAtZero: true, stacked: false }, x: { ticks: { font: { size: 10 } } } },
                animation: { duration: 800 }
            }
        });
    } catch (err) {
        console.error('Career pathways chart error:', err);
    }
}

// - 6. Development Timeline (Area Chart) -
async function renderDevTimeline(canvasId, filters = {}) {
    destroyChart(canvasId);
    try {
        const qs = new URLSearchParams(filters).toString();
        const data = await apiFetch(`analytics/development-timeline?${qs}`);
        const timeline = data.timeline || [];

        const ctx = document.getElementById(canvasId);
        if (!ctx) return;

        chartInstances[canvasId] = new Chart(ctx, {
            type: 'line',
            data: {
                labels: timeline.map(t => t.month),
                datasets: [{
                    label: 'Certifications & Courses Completed',
                    data: timeline.map(t => t.count),
                    borderColor: '#00cec9',
                    backgroundColor: 'rgba(0, 206, 201, 0.1)',
                    fill: true,
                    tension: 0.4,
                    pointRadius: 3,
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom' } },
                scales: { y: { beginAtZero: true } },
                animation: { duration: 800 }
            }
        });
    } catch (err) {
        console.error('Dev timeline chart error:', err);
    }
}

// - 7. Employment Growth (Area Chart) -
async function renderEmploymentGrowth(canvasId, filters = {}) {
    destroyChart(canvasId);
    try {
        const qs = new URLSearchParams(filters).toString();
        const data = await apiFetch(`analytics/employment-growth?${qs}`);
        const growth = data.growth || [];

        const ctx = document.getElementById(canvasId);
        if (!ctx) return;

        chartInstances[canvasId] = new Chart(ctx, {
            type: 'line',
            data: {
                labels: growth.map(g => `${g.year} Q${g.quarter}`),
                datasets: [{
                    label: 'New Positions Started',
                    data: growth.map(g => g.count),
                    borderColor: '#6c5ce7',
                    backgroundColor: 'rgba(108, 92, 231, 0.1)',
                    fill: true,
                    tension: 0.4,
                    pointRadius: 4,
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom' } },
                scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } },
                animation: { duration: 800 }
            }
        });
    } catch (err) {
        console.error('Employment growth chart error:', err);
    }
}

// - 8. Programme-Industry Mapping (Stacked Bar) -
async function renderProgIndustry(canvasId, filters = {}) {
    destroyChart(canvasId);
    try {
        const qs = new URLSearchParams(filters).toString();
        const data = await apiFetch(`analytics/programme-industry?${qs}`);
        const mapping = data.mapping || [];

        const programmes = [...new Set(mapping.map(m => m.programme))];
        const industries = [...new Set(mapping.map(m => m.industry_sector))].slice(0, 8);

        const datasets = industries.map((ind, i) => ({
            label: ind,
            data: programmes.map(prog => {
                const match = mapping.find(m => m.programme === prog && m.industry_sector === ind);
                return match ? match.count : 0;
            }),
            backgroundColor: chartColors[i % chartColors.length] + 'CC',
        }));

        const ctx = document.getElementById(canvasId);
        if (!ctx) return;

        chartInstances[canvasId] = new Chart(ctx, {
            type: 'bar',
            data: { labels: programmes, datasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, font: { size: 10 } } } },
                scales: { y: { beginAtZero: true, stacked: true }, x: { stacked: true, ticks: { font: { size: 10 } } } },
                animation: { duration: 800 }
            }
        });
    } catch (err) {
        console.error('Prog-industry chart error:', err);
    }
}

// - Download Chart as PNG -
function downloadChart(canvasId, fileName) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `${fileName || canvasId}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
}
