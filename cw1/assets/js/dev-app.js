const API_BASE = 'http://localhost:3001/api/v1/';

const DevApp = {
    state: {
        token: localStorage.getItem('alumni_token') || null,
        user: JSON.parse(localStorage.getItem('alumni_user')) || null,
        csrfToken: null
    },

    init() {
        this.fetchCsrf();
        if (!this.state.token || !this.state.user || this.state.user.role !== 'developer') {
            console.error('Unauthorized access to Developer Hub.');
            window.location.href = 'index.html';
            return;
        }
        
        const nameEl = document.getElementById('devUserName');
        if (nameEl) nameEl.textContent = this.state.user.name;

        this.render();
        this.bindEvents();
    },

    async fetchCsrf() {
        try {
            const resp = await fetch(API_BASE + 'csrf-token', { credentials: 'include' });
            const data = await resp.json();
            this.state.csrfToken = data.csrfToken;
        } catch (e) {
            console.warn('CSRF fetch failed.');
        }
    },

    async request(path, method = 'GET', body = null) {
        // Ensure CSRF is ready
        if (method !== 'GET' && !this.state.csrfToken) {
            await this.fetchCsrf();
        }

        const headers = { 'Content-Type': 'application/json' };
        if (this.state.token) headers['Authorization'] = 'Bearer ' + this.state.token;
        if (this.state.csrfToken) headers['x-csrf-token'] = this.state.csrfToken;

        const opts = { method, headers };
        if (body) opts.body = JSON.stringify(body);

        try {
            const resp = await fetch(API_BASE + path, { ...opts, credentials: 'include' });

            // Session expiry: clear state and redirect to login
            if (resp.status === 401) {
                alert('Your session has expired. Please log in again.');
                this.logout();
                throw new Error('Session expired.');
            }

            const data = await resp.json();
            if (!resp.ok) throw new Error(data.error || 'Request failed');
            return data;
        } catch (err) {
            if (err.message !== 'Session expired.') {
                console.error(`API Error (${path}):`, err.message);
            }
            throw err;
        }
    },


    async render() {
        try {
            console.log('Refreshing Developer Hub data...');
            const [keysData, usageData] = await Promise.all([
                this.request('stats/keys'),
                this.request('stats/usage')
            ]);

            if (keysData && keysData.my_keys) {
                this.renderKeys(keysData.my_keys);
            }
            if (usageData) {
                this.renderUsage(usageData.recent_activity || []);
                this.renderStats(keysData.my_keys || [], usageData.recent_activity || []);
            }
        } catch (err) {
            console.error('Render error:', err);
            const container = document.getElementById('keyManagementContent');
            if (container && container.innerHTML.includes('spinner')) {
                container.innerHTML = `<div style="color:#ef4444;text-align:center;padding:2rem;"><i class="fas fa-exclamation-triangle"></i> Failed to load keys. Please refresh.</div>`;
            }
        }
    },

    renderKeys(keys) {
        const container = document.getElementById('keyManagementContent');
        if (!keys || keys.length === 0) {
            container.innerHTML = `<div style="text-align:center;padding:2rem;font-size:0.9rem;color:var(--text-muted);">No API keys found. Generate one to get started!</div>`;
            return;
        }

        container.innerHTML = keys.map(k => `
            <div class="key-row">
                <div class="key-info">
                    <span class="key-name" title="${k.name}">${k.name}</span>
                    <span class="status-badge ${k.revoked ? 'status-revoked' : 'status-active'}">${k.revoked ? 'Revoked' : 'Active'}</span>
                </div>
                <div class="key-token-val">
                    ${k.token_prefix}...${k.revoked ? 'REDACTED' : '••••••••'}
                </div>
                <div class="key-actions">
                    ${!k.revoked ? `
                        <button class="btn btn-sm btn-ghost" data-action="inspect" data-id="${k.id}" data-name="${this.esc(k.name)}" style="padding:0.4rem;height:auto;margin-right:0.5rem;" title="View Details">
                            <i class="fas fa-eye"></i>
                        </button>
                        <button class="btn btn-sm btn-ghost revoke-btn" data-action="revoke" data-id="${k.id}" style="padding:0.4rem 0.8rem;height:auto;">
                            <i class="fas fa-ban"></i> Revoke
                        </button>
                    ` : ''}
                </div>
            </div>
        `).join('');
    },

    renderUsage(logs) {
        const container = document.getElementById('auditLogContainer');
        if (!logs || logs.length === 0) {
            container.innerHTML = '<p class="text-muted" style="text-align:center;padding:2rem;">No recent activity logged.</p>';
            return;
        }

        container.innerHTML = `
            <table style="width:100%;text-align:left;border-collapse:collapse;">
                <thead>
                    <tr style="color:var(--primary);border-bottom:1px solid rgba(255,255,255,0.05);">
                        <th style="padding:1rem;">Endpoint</th>
                        <th style="padding:1rem;">Method</th>
                        <th style="padding:1rem;">Source</th>
                        <th style="padding:1rem;">Timestamp</th>
                    </tr>
                </thead>
                <tbody>
                    ${logs.map(l => `
                        <tr style="border-bottom:1px solid rgba(255,255,255,0.03);">
                            <td style="padding:1rem;color:var(--text-muted);font-family:monospace;">${l.endpoint}</td>
                            <td style="padding:1rem;"><span style="color:var(--accent);font-weight:600;">${l.method}</span></td>
                            <td style="padding:1rem;font-size:0.85rem;">
                                <div style="font-weight:600;color:var(--text);">${l.user_name}</div>
                                <div style="font-size:0.75rem;margin-top:2px;display:flex;flex-direction:column;gap:2px;">
                                    ${l.key_name ? `<span style="color:var(--primary);"><i class="fas fa-key"></i> Key: ${l.key_name}</span>` : `<span class="text-muted"><i class="fas fa-globe"></i> Web Session</span>`}
                                    ${l.ip_address ? `<span style="color:rgba(255,255,255,0.4);font-family:monospace;"><i class="fas fa-network-wired"></i> IP: ${l.ip_address}</span>` : ''}
                                </div>
                            </td>
                            <td style="padding:1rem;color:var(--text-muted);font-size:0.85rem;">${new Date(l.timestamp).toLocaleString()}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;
    },

    renderStats(keys, usage) {
        document.getElementById('totalKeys').textContent = keys.length;
        document.getElementById('activeCalls').textContent = usage.length;
        document.getElementById('lastKeyUsed').textContent = usage.length > 0 ? usage[0].endpoint : 'No usage';
    },

    bindEvents() {
        document.getElementById('genKeyBtn').addEventListener('click', () => this.showModal());
        document.getElementById('refreshKeysBtn').addEventListener('click', () => this.render());
        document.getElementById('devLogoutBtn').addEventListener('click', () => this.logout());
        
        // Modal Events
        document.getElementById('cancelModalBtn').addEventListener('click', () => this.hideModal());
        document.getElementById('confirmModalBtn').addEventListener('click', () => this.handleModalConfirm());
        
        // Event Delegation for both containers
        const handleAction = (e) => {
            const btn = e.target.closest('button');
            if (!btn) return;
            
            const action = btn.dataset.action;
            const id = btn.dataset.id;
            const name = btn.dataset.name;
            const text = btn.dataset.copy;

            if (action === 'revoke' && id) {
                this.revokeKey(id);
            } else if (action === 'inspect' && id) {
                alert(`API Key: ${name}\nStatus: Active\n\nNote: For security reasons, full keys are only displayed once during generation. To protect your account, this key is stored as a secure hash.`);
            } else if (action === 'copy' && text) {
                this.copyToClipboard(text, btn);
            }
        };

        document.getElementById('keyManagementContent').addEventListener('click', handleAction);
        document.getElementById('keyAlertContainer').addEventListener('click', handleAction);
    },

    showModal() {
        const modal = document.getElementById('keyModal');
        const input = document.getElementById('modalKeyName');
        input.value = '';
        modal.style.display = 'flex';
        input.focus();
    },

    hideModal() {
        document.getElementById('keyModal').style.display = 'none';
    },

    async handleModalConfirm() {
        const name = document.getElementById('modalKeyName').value.trim();
        if (!name) return alert('Please enter a name for your key.');

        const permissions = [];
        if (document.getElementById('perm-alumni').checked)    permissions.push('read:alumni');
        if (document.getElementById('perm-analytics').checked) permissions.push('read:analytics');
        if (document.getElementById('perm-ar').checked)        permissions.push('read:alumni_of_day');

        this.hideModal();
        await this.generateKey(name, permissions);
    },

    async generateKey(name, permissions) {
        try {
            const res = await this.request('stats/generate', 'POST', { name, permissions });
            const keyContent = `
                <div class="glass active-new-key-box" style="background:rgba(245,158,11,0.08);padding:1.5rem;border-radius:12px;border:2px solid var(--primary);margin:1.5rem 0;animation: slideUp 0.5s ease;box-shadow: 0 0 30px var(--primary-glow);">
                    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.75rem;">
                        <p style="color:var(--primary);font-weight:800;margin:0;font-size:0.95rem;display:flex;align-items:center;gap:0.5rem;">
                            <i class="fas fa-key"></i> NEW KEY GENERATED
                        </p>
                    </div>
                    <p style="color:#fff;font-size:0.8rem;margin:0.5rem 0;">Copy and save this now. It will <strong>not</strong> be shown again.</p>
                    <div style="display:flex;gap:1rem;background:#000;padding:1rem;border-radius:10px;margin-top:1rem;border:1px solid rgba(255,255,255,0.2);align-items:center;justify-content:space-between;flex-wrap:wrap;width:100%;box-sizing:border-box;">
                        <code style="word-break:break-all;font-size:1rem;color:#fff;flex:1 1 200px;font-family:'JetBrains Mono', monospace;letter-spacing:1px;font-weight:700;padding:0.25rem;min-width:0;">${res.key}</code>
                        <button class="btn btn-primary" style="padding:0.6rem 1rem;font-weight:800;font-size:0.85rem;flex-shrink:0;margin-left:auto;" data-action="copy" data-copy="${res.key}">
                            <i class="fas fa-copy"></i> Copy Key
                        </button>
                    </div>
                </div>
            `;
            const container = document.getElementById('keyAlertContainer');
            const div = document.createElement('div');
            div.innerHTML = keyContent;
            
            // Clear previous alerts if any
            container.innerHTML = '';
            container.appendChild(div);
            
            // Re-render the masked list after a few seconds so the new key appears (masked) in the main table
            setTimeout(() => {
                this.render();
            }, 3000);

        } catch (err) {
            alert(err.message);
        }
    },

    async copyToClipboard(text, btn) {
        try {
            await navigator.clipboard.writeText(text);
            const original = btn.innerHTML;
            btn.innerHTML = '<i class="fas fa-check"></i> Copied!';
            btn.classList.replace('btn-primary', 'btn-success');
            setTimeout(() => {
                btn.innerHTML = original;
                btn.classList.replace('btn-success', 'btn-primary');
            }, 2000);
        } catch (err) {
            console.error('Copy failed:', err);
            alert('Failed to copy. Please manually select and copy the text.');
        }
    },

    async revokeKey(id) {
        if (!confirm('Are you sure? This key will stop working immediately.')) return;
        try {
            await this.request('auth/revoke', 'POST', { key_id: id });
            this.render();
        } catch (err) {
            alert(err.message);
        }
    },

    logout() {
        if (!confirm('Are you sure you want to log out?')) return;
        localStorage.removeItem('alumni_token');
        localStorage.removeItem('alumni_user');
        this.state.token = null;
        this.state.user = null;
        this.state.csrfToken = null;
        window.location.href = 'index.html';
    }
};

window.DevApp = DevApp;
window.onload = () => DevApp.init();

