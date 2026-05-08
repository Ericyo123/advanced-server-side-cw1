/* export.js — CSV/PDF export handlers */

async function exportCSV() {
    try {
        const qs = new URLSearchParams(currentFilters).toString();
        const res = await fetch(API_BASE + `reports/export/csv?${qs}`, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `alumni_report_${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('CSV downloaded!', 'success');
    } catch (err) {
        showToast('CSV export failed', 'error');
    }
}

async function exportPDF() {
    showToast('Preparing PDF report...', 'info');
    try {
        // Gather all currently rendered chart base64 strings
        // chartInstances is globally available from charts.js
        const charts = [];
        if (typeof chartInstances !== 'undefined') {
            Object.keys(chartInstances).forEach(id => {
                const canvas = document.getElementById(id);
                if (canvas) {
                    // Get base64 image data from the canvas
                    charts.push(canvas.toDataURL('image/png'));
                }
            });
        }

        const res = await fetch(API_BASE + 'reports/export/pdf', {
            method: 'POST',
            headers: { 
                'Authorization': `Bearer ${authToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                filters: currentFilters,
                charts: charts
            })
        });

        if (!res.ok) throw new Error('PDF server error');

        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `alumni_analytics_report_${new Date().toISOString().split('T')[0]}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('PDF Report downloaded!', 'success');
    } catch (err) {
        console.error('Export Error:', err);
        showToast('PDF export failed', 'error');
    }
}
