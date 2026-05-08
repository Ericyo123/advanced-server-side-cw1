/**
 * Alumni Influencers Platform — Frontend SPA
 *
 * All dashboard content is built via JavaScript DOM methods.
 * Event listeners are attached programmatically — zero inline onclick attributes.
 * localStorage stores only the session Bearer token (no sensitive profile data).
 */
'use strict';

/* - State - */
const app = {
    state: {
        token: localStorage.getItem('alumni_token'),
        user: JSON.parse(localStorage.getItem('alumni_user')),
        csrfToken: null,
        csrfPromise: null, // Tracks the handshake
        currentPage: 'login', // Redirect to login by default
        activeTab: 'profile',
    },

    /* - Init - */
    init() {
        this._bindStaticEvents();
        this.fetchCsrf();

        const params = new URLSearchParams(window.location.search);
        const vToken = params.get('verify_token');
        const rToken = params.get('reset_token');

        if (vToken) {
            this.showPage('verify');
            setTimeout(() => {
                const el = document.getElementById('verifyTokenInput');
                if (el) { el.value = vToken; this.toast('Verification token loaded from link.', 'info'); }
            }, 120);
        } else if (rToken) {
            this.showPage('resetPassword');
            setTimeout(() => {
                const el = document.getElementById('resetToken');
                if (el) { el.value = rToken; this.toast('Please enter your new password below.', 'info'); }
            }, 120);
        } else if (this.state.token) {
            // If a developer lands here, redirect them back
            if (this.state.user?.role === 'developer') {
                window.location.href = 'developer.html';
                return;
            }
            this.showPage('dashboard');
        } else {
            this.showPage('login');
        }
    },

    /* - Bind all static elements (navigation & auth forms) - */
    _bindStaticEvents() {
        const on = (id, ev, fn) => {
            const el = document.getElementById(id);
            if (el) el.addEventListener(ev, fn.bind(this));
        };

        // Nav buttons
        on('navLogin', 'click', () => this.showPage('login'));
        on('navRegister', 'click', () => this.showPage('register'));
        on('navDashboard', 'click', () => this.showPage('dashboard'));
        on('navLogout', 'click', () => this.logout());

        // Login form
        on('loginForm', 'submit', (e) => this.handleLogin(e));
        // Login page links
        on('linkForgot', 'click', (e) => { e.preventDefault(); this.showPage('forgotPassword'); });
        on('linkCreateAccount', 'click', (e) => { e.preventDefault(); this.showPage('register'); });
        on('linkVerify', 'click', (e) => { e.preventDefault(); this.showPage('verify'); });

        // Register form
        on('registerForm', 'submit', (e) => this.handleRegister(e));
        on('linkLoginFromReg', 'click', (e) => { e.preventDefault(); this.showPage('login'); });

        // Verify form
        on('verifyForm', 'submit', (e) => this.handleVerify(e));
        on('resendForm', 'submit', (e) => this.handleResendVerification(e));
        on('linkBackToLogin', 'click', (e) => { e.preventDefault(); this.showPage('login'); });

        // Forgot password form
        on('forgotForm', 'submit', (e) => this.handleForgotPassword(e));
        on('linkBackToLoginFP', 'click', (e) => { e.preventDefault(); this.showPage('login'); });
        on('linkHaveToken', 'click', (e) => { e.preventDefault(); this.showPage('resetPassword'); });

        // Reset password form
        on('resetForm', 'submit', (e) => this.handleResetPassword(e));
        on('linkRequestNewToken', 'click', (e) => { e.preventDefault(); this.showPage('forgotPassword'); });
        on('linkBackToLoginRP', 'click', (e) => { e.preventDefault(); this.showPage('login'); });

        // Sidebar buttons
        on('sidebarBidding', 'click', () => this.showDashTab('bidding'));
        // Removed API Hub sidebar listener

        // Password visibility toggles (CSP compliant)
        document.addEventListener('click', (e) => {
            const btn = e.target.closest('.password-toggle-btn');
            if (btn && btn.dataset.toggle) {
                const input = document.getElementById(btn.dataset.toggle);
                const icon = btn.querySelector('i');
                if (input.type === 'password') {
                    input.type = 'text';
                    icon.className = 'fas fa-eye-slash';
                } else {
                    input.type = 'password';
                    icon.className = 'fas fa-eye';
                }
            }
        });

    },

    /* - Toast - */
    toast(message, type = 'info') {
        const icons = {
            success: 'fas fa-check-circle',
            error: 'fas fa-exclamation-circle',
            warning: 'fas fa-exclamation-triangle',
            info: 'fas fa-info-circle',
        };
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;

        const icon = document.createElement('i');
        icon.className = `toast-icon ${icons[type] || icons.info}`;

        const text = document.createElement('span');
        text.textContent = message;

        toast.appendChild(icon);
        toast.appendChild(text);
        container.appendChild(toast);
        setTimeout(() => toast.remove(), 4200);
    },

    /* - Safe HTML escape - */
    esc(str) {
        if (str === null || str === undefined) return '';
        const d = document.createElement('div');
        d.textContent = String(str);
        return d.innerHTML;
    },

    /* - Date Formatter - */
    dt(val, showTime = false) {
        if (!val) return '—';
        const d = new Date(val);
        if (isNaN(d.getTime())) return val;

        const options = { year: 'numeric', month: 'short', day: 'numeric' };
        if (showTime) {
            options.hour = '2-digit';
            options.minute = '2-digit';
        }
        return d.toLocaleDateString('en-GB', options);
    },

    /* - Navigation - */
    showPage(page) {
        this.state.currentPage = page;
        window.scrollTo({ top: 0, behavior: 'smooth' });
        this.render();
    },

    showDashTab(tab) {
        this.state.activeTab = tab;
        this.render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    render() {
        document.querySelectorAll('.page').forEach(p => p.classList.add('hidden'));
        const page = document.getElementById(this.state.currentPage + 'Page');
        if (page) page.classList.remove('hidden');

        const isAuth = !!this.state.token;
        const role = this.state.user?.role || 'alumni';

        const toggle = (id, show) => {
            const el = document.getElementById(id);
            if (el) el.classList.toggle('hidden', !show);
        };

        toggle('navLogin', !isAuth);
        toggle('navRegister', !isAuth);
        toggle('navDashboard', isAuth);
        toggle('navLogout', isAuth);

        // Sidebar logic (Stats/API Hub removed)
        ['profile', 'bidding'].forEach(t => {
            const btn = document.getElementById('sidebar' + t.charAt(0).toUpperCase() + t.slice(1));
            if (btn) {
                btn.classList.toggle('active', t === this.state.activeTab);
            }
        });

        if (this.state.currentPage === 'dashboard') this.renderDashboard();
    },

    /* - Dashboard Rendering - */
    renderDashboard() {
        const content = document.getElementById('dashContent');
        if (!content) return;
        content.innerHTML = '';

        if (this.state.activeTab === 'profile') this._renderProfileTab(content);
        else if (this.state.activeTab === 'bidding') this._renderBiddingTab(content);
    },

    /* - Profile Tab - */
    _renderProfileTab(parent) {
        const wrap = document.createElement('div');
        wrap.className = 'animate-fade';

        wrap.innerHTML = `
        <div id="profileViewMode" class="animate-fade">
            <div class="profile-header-actions">
                <button class="btn btn-primary" id="enableEditBtn">
                    <i class="fas fa-edit"></i> Edit Profile
                </button>
            </div>
            <div class="profile-info-grid">
                <div class="profile-avatar-view" id="viewAvatarBox">
                    <i class="fas fa-user-circle" style="font-size:4rem;color:var(--text-subtle);"></i>
                </div>
                <div class="profile-bio-box">
                    <h2 class="gradient-text" id="viewName">My Identity</h2>
                    <h3 id="viewTitle">Alumni Member</h3>
                    <p id="viewBio">No biography added yet. Click edit to tell your story.</p>
                    <div id="viewLinkedinBox" style="margin-top:1rem;"></div>
                </div>
            </div>

            <div class="view-section">
                <div class="view-section-title"><i class="fas fa-graduation-cap" style="color:var(--primary);"></i> Academic Qualifications</div>
                <div id="viewDegrees" class="view-list"></div>
            </div>

            <div class="view-section">
                <div class="view-section-title"><i class="fas fa-briefcase" style="color:var(--accent);"></i> Professional Experience</div>
                <div id="viewEmployment" class="view-list"></div>
            </div>

            <div class="view-section" id="viewCertsSection">
                <div class="view-section-title"><i class="fas fa-certificate" style="color:var(--warning);"></i> Certifications & Licences</div>
                <div id="viewCerts" class="view-list"></div>
            </div>
        </div>

        <div id="profileEditMode" class="animate-fade hidden">
            <div class="flex-between mb-3">
                <h2 class="gradient-text m-0"><i class="fas fa-user-edit"></i> Edit Profile</h2>
                <button class="btn btn-ghost btn-sm" id="cancelEditBtn">Cancel</button>
            </div>
            
            <p class="text-muted mb-3" style="font-size:0.92rem;">
                Update your professional details. These are shown to students when you win a featured spotlight.
            </p>

            <!-- Name, Image + Bio -->
            <div style="display:flex;gap:2rem;align-items:flex-start;margin-bottom:2rem;flex-wrap:wrap;">
                <div style="text-align:center;">
                    <div class="profile-image-container" id="profileImageBox" title="Click to upload profile photo"
                         style="cursor:pointer;">
                        <i class="fas fa-user" style="font-size:2.5rem;color:var(--text-subtle);"></i>
                    </div>
                    <input type="file" id="imageFileInput" accept="image/gif,image/jpeg,image/png" style="display:none;">
                    <p style="font-size:0.72rem;color:var(--text-subtle);margin-top:0.5rem;">Click to upload photo</p>
                </div>
                <div style="flex:1;min-width:220px;">
                    <div class="form-group">
                        <label for="profileName">Full Name</label>
                        <input type="text" id="profileName" placeholder="e.g. Mark Alumni">
                    </div>
                    <div class="form-group">
                        <label for="profileBio">Biography</label>
                        <textarea id="profileBio" rows="5" placeholder="Tell students about your journey, expertise, and advice..."></textarea>
                    </div>
                    <div class="form-group">
                        <label for="profileLinkedin">LinkedIn Profile URL</label>
                        <input type="url" id="profileLinkedin" placeholder="https://linkedin.com/in/yourprofile">
                    </div>
                </div>
            </div>

            <!-- Degrees -->
            <div class="section-header">
                <span class="section-title"><i class="fas fa-graduation-cap"></i> Degrees</span>
                <button class="btn btn-ghost btn-sm" id="addDegreeBtn"><i class="fas fa-plus"></i> Add Degree</button>
            </div>
            <div id="degreesContainer"></div>

            <!-- Certifications -->
            <div class="section-header">
                <span class="section-title"><i class="fas fa-certificate"></i> Certifications</span>
                <button class="btn btn-ghost btn-sm" id="addCertBtn"><i class="fas fa-plus"></i> Add Certification</button>
            </div>
            <div id="certificationsContainer"></div>

            <!-- Licences -->
            <div class="section-header">
                <span class="section-title"><i class="fas fa-id-card"></i> Professional Licences</span>
                <button class="btn btn-ghost btn-sm" id="addLicenceBtn"><i class="fas fa-plus"></i> Add Licence</button>
            </div>
            <div id="licencesContainer"></div>

            <!-- Short Courses -->
            <div class="section-header">
                <span class="section-title"><i class="fas fa-book-open"></i> Short Professional Courses</span>
                <button class="btn btn-ghost btn-sm" id="addCourseBtn"><i class="fas fa-plus"></i> Add Course</button>
            </div>
            <div id="coursesContainer"></div>

            <!-- Employment -->
            <div class="section-header">
                <span class="section-title"><i class="fas fa-briefcase"></i> Employment History</span>
                <button class="btn btn-ghost btn-sm" id="addEmpBtn"><i class="fas fa-plus"></i> Add Role</button>
            </div>
            <div id="employmentContainer"></div>

            <hr class="divider">
            <div class="flex-between">
                <button class="btn btn-primary" id="saveProfileBtn" style="min-width:180px;">
                    <i class="fas fa-save"></i> Save Changes
                </button>
                <button class="btn btn-ghost" id="cancelEditBottomBtn">Discard Changes</button>
            </div>
        </div>`;

        parent.appendChild(wrap);

        // Bind Edit Mode Toggle
        document.getElementById('enableEditBtn').addEventListener('click', () => {
            document.getElementById('profileViewMode').classList.add('hidden');
            document.getElementById('profileEditMode').classList.remove('hidden');
        });

        const hideEdit = () => {
            document.getElementById('profileEditMode').classList.add('hidden');
            document.getElementById('profileViewMode').classList.remove('hidden');
        };
        document.getElementById('cancelEditBtn').addEventListener('click', hideEdit);
        document.getElementById('cancelEditBottomBtn').addEventListener('click', hideEdit);

        // Bind interactive form buttons
        document.getElementById('addDegreeBtn').addEventListener('click', () => this.addEducationRow('degree'));
        document.getElementById('addCertBtn').addEventListener('click', () => this.addEducationRow('certification'));
        document.getElementById('addLicenceBtn').addEventListener('click', () => this.addEducationRow('licence'));
        document.getElementById('addCourseBtn').addEventListener('click', () => this.addEducationRow('course'));
        document.getElementById('addEmpBtn').addEventListener('click', () => this.addEmploymentRow());
        document.getElementById('saveProfileBtn').addEventListener('click', () => this.saveProfile());

        const imgBox = document.getElementById('profileImageBox');
        const imgInput = document.getElementById('imageFileInput');
        imgBox.addEventListener('click', () => imgInput.click());
        imgInput.addEventListener('change', () => this.uploadImage(imgInput));

        this.loadProfile();
    },

    /* - Bidding Tab - */
    _renderBiddingTab(parent) {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        
        const yyyy = tomorrow.getFullYear();
        const mm = String(tomorrow.getMonth() + 1).padStart(2, '0');
        const dd = String(tomorrow.getDate()).padStart(2, '0');
        const tStr = `${yyyy}-${mm}-${dd}`;

        const wrap = document.createElement('div');
        wrap.className = 'animate-fade';
        wrap.innerHTML = `
        <!-- Monthly stats -->
        <div class="stats-grid mb-3">
            <div class="stats-counter glass">
                <div class="num gradient-text" id="statWinsUsed">–</div>
                <div class="lbl">Wins This Month</div>
            </div>
            <div class="stats-counter glass">
                <div class="num gradient-text" id="statWinsLeft">–</div>
                <div class="lbl">Slots Remaining</div>
            </div>
            <div class="stats-counter glass">
                <div class="num gradient-text" id="statTotalBids">–</div>
                <div class="lbl">Total Bids</div>
            </div>
            <div class="stats-counter glass" id="eventBonusCounter" style="border:1px solid rgba(255,215,0,0.15);">
                <div class="num" id="statBonusActive" style="font-size:0.9rem;font-weight:700;">–</div>
                <div class="lbl">Event Bonus</div>
            </div>
        </div>

        <div class="bid-grid mb-3">
            <!-- Place Bid -->
            <div class="p-3">
                <h3><i class="fas fa-gavel" style="color:var(--primary);"></i> Place a Blind Bid</h3>
                <p class="text-muted" style="font-size:0.87rem;margin-bottom:1.5rem;">
                    Bid for tomorrow's exclusive slot. You won't see the highest bid — that's the game.
                </p>
                <div class="form-group" style="background:rgba(255,255,255,0.03);padding:1rem;border-radius:var(--radius-md);border:1px solid var(--border);margin-bottom:1.5rem;">
                    <label style="margin-bottom:0.25rem;">Slot Date (Tomorrow)</label>
                    <div style="font-size:1.2rem;font-weight:800;color:var(--primary);letter-spacing:0.02em;">
                        <i class="far fa-calendar-alt"></i> ${tStr}
                    </div>
                </div>
                <div class="form-group">
                    <label for="bidAmount">Bid Amount (£)</label>
                    <input type="number" id="bidAmount" step="0.01" min="0.01" placeholder="e.g. 25.00">
                </div>
                <button class="btn btn-primary btn-full" id="placeBidBtn">
                    <i class="fas fa-gavel"></i> Submit Blind Bid
                </button>
            </div>

            <!-- Event Attendance -->
            <div class="p-3">
                <h3><i class="fas fa-calendar-check" style="color:var(--secondary);"></i> University Event Bonus</h3>
                <p class="text-muted" style="font-size:0.87rem;margin-bottom:1.5rem;">
                    Attended an alumni seminar? Enter your code to unlock a 4th slot this month!
                </p>
                <div id="eventVerifyUI">
                    <div class="form-group">
                        <label for="eventCodeInput">Attendance Code</label>
                        <input type="text" id="eventCodeInput" placeholder="e.g. ALUMNI2026">
                    </div>
                    <button class="btn btn-ghost btn-full" id="verifyEventBtn">
                        <i class="fas fa-check-circle"></i> Verify Attendance
                    </button>
                </div>
            </div>
        </div>

        <div class="bid-grid mb-3">
            <!-- Check Status -->
            <div class="p-3">
                <h3><i class="fas fa-search" style="color:var(--accent);"></i> View Tomorrow's Slot</h3>
                <p class="text-muted" style="font-size:0.87rem;margin-bottom:1.5rem;">
                    See if you're currently leading for tomorrow's featured slot.
                </p>
                <button class="btn btn-ghost btn-full" id="checkStatusBtn" data-date="${tStr}">
                    <i class="fas fa-chart-line"></i> Check My Standing
                </button>
                <div id="bidStatusResult" style="margin-top:1.25rem;min-height:60px;display:flex;flex-direction:column;align-items:center;justify-content:center;"></div>
            </div>

            <!-- Bid Refresh -->
            <div class="p-3" style="display:flex;flex-direction:column;justify-content:center;align-items:center;">
                 <button class="btn btn-ghost" id="refreshBidsBtn" style="padding:1rem 2rem;">
                    <i class="fas fa-sync"></i> Refresh Bid History
                </button>
            </div>
        </div>

        <div id="myBidsContent">
            <div style="text-align:center;padding:2rem;color:var(--text-muted);">
                <div class="spinner" style="margin:0 auto 1rem;"></div>Loading bids...
            </div>
        </div>`;

        parent.appendChild(wrap);

        document.getElementById('placeBidBtn').addEventListener('click', () => this.placeBid(tStr));
        document.getElementById('checkStatusBtn').addEventListener('click', (e) => this.checkBidStatus(e.currentTarget.dataset.date));
        document.getElementById('refreshBidsBtn').addEventListener('click', () => this.loadMyBids());

        // Event Attendance Bonus listener
        const verifyBtn = document.getElementById('verifyEventBtn');
        if (verifyBtn) verifyBtn.addEventListener('click', () => this.handleVerifyEvent());

        this.loadMonthlyStats();
        this.loadMyBids();
    },

    /* Removed _renderStatsTab to decouple Developer Portal */


    /* - API Request Helper - */
    async request(endpoint, method = 'GET', data = null) {
        // Ensure CSRF is ready for non-GET requests if not using Bearer
        if (method !== 'GET' && !this.state.csrfToken) {
            await this.fetchCsrf();
        }

        const headers = {};
        if (this.state.token) headers['Authorization'] = 'Bearer ' + this.state.token;
        if (this.state.csrfToken) headers['x-csrf-token'] = this.state.csrfToken;

        let body = null;
        if (data) {
            headers['Content-Type'] = 'application/x-www-form-urlencoded';
            body = new URLSearchParams(data).toString();
        }

        try {
            const resp = await fetch(API_BASE + endpoint, { method, headers, body, credentials: 'include' });
            const ct = resp.headers.get('content-type') || '';

            // - Session Expiry: force logout on 401 from protected routes -
            if (resp.status === 401 && this.state.token) {
                this.toast('Your session has expired. Please log in again.', 'warning');
                localStorage.removeItem('alumni_token');
                localStorage.removeItem('alumni_user');
                this.state.token = null;
                this.state.user = null;
                setTimeout(() => this.showPage('login'), 1500);
                throw new Error('Session expired.');
            }

            if (!ct.includes('application/json')) {
                const txt = await resp.text();
                console.error('Non-JSON from ' + endpoint + ':', txt.substring(0, 400));
                throw new Error('Server error — check browser console for details.');
            }

            const result = await resp.json();
            if (!resp.ok) {
                let msg = result.error || result.message;
                if (result.errors && Array.isArray(result.errors)) {
                    msg = result.errors.map(err => err.msg).join(' ');
                }
                throw new Error(msg || 'Request failed (' + resp.status + ')');
            }
            return result;
        } catch (e) {
            if (e.message.includes('Failed to fetch'))
                this.toast('Cannot connect to server. Is XAMPP running?', 'error');
            else if (e.message !== 'Session expired.')
                this.toast(e.message, 'error');
            throw e;
        }
    },

    async requestWithArrays(endpoint, data) {
        // Ensure CSRF is ready
        if (!this.state.csrfToken) {
            await this.fetchCsrf();
        }

        const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
        if (this.state.token) headers['Authorization'] = 'Bearer ' + this.state.token;
        if (this.state.csrfToken) headers['x-csrf-token'] = this.state.csrfToken;

        const params = new URLSearchParams();
        for (const [key, value] of Object.entries(data)) {
            if (Array.isArray(value)) {
                value.forEach((item, i) => {
                    for (const [k, v] of Object.entries(item)) {
                        params.append(`${key}[${i}][${k}]`, v || '');
                    }
                });
            } else {
                params.append(key, value || '');
            }
        }

        try {
            const resp = await fetch(API_BASE + endpoint, { method: 'POST', headers, body: params.toString(), credentials: 'include' });
            const ct = resp.headers.get('content-type') || '';
            if (!ct.includes('application/json')) {
                const txt = await resp.text();
                console.error('Non-JSON:', txt.substring(0, 400));
                throw new Error('Server returned an unexpected response.');
            }
            const result = await resp.json();
            if (!resp.ok) {
                let msg = result.error || result.message;
                if (result.errors && Array.isArray(result.errors)) {
                    msg = result.errors.map(err => err.msg).join(' ');
                }
                throw new Error(msg || 'Request failed');
            }
            return result;
        } catch (e) {
            this.toast(e.message, 'error');
            throw e;
        }
    },

    fetchCsrf() {
        if (this.csrfPromise) return this.csrfPromise;
        this.csrfPromise = fetch(API_BASE + 'csrf-token', { credentials: 'include' })
            .then(res => res.json())
            .then(data => {
                this.state.csrfToken = data.csrfToken;
                return data.csrfToken;
            })
            .catch(e => {
                console.warn('CSRF fetch failed.', e);
                this.csrfPromise = null;
            });
        return this.csrfPromise;
    },

    /* - Auth Handlers - */
    async handleLogin(e) {
        e.preventDefault();
        const btn = document.getElementById('loginBtn');
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner"></span> Signing in...';
        try {
            const selectedRole = document.querySelector('input[name="loginRole"]:checked')?.value || 'alumni';
            const data = {
                email: document.getElementById('loginEmail').value,
                password: document.getElementById('loginPassword').value,
            };
            const res = await this.request('auth/login', 'POST', data);

            if (res.user.role === 'developer') {
                this.toast('Welcome, Developer. Redirecting to Hub...', 'success');
                this.state.token = res.access_token;
                this.state.user = res.user;
                localStorage.setItem('alumni_token', res.access_token);
                localStorage.setItem('alumni_user', JSON.stringify(res.user));
                setTimeout(() => window.location.href = 'developer.html', 1000);
                return;
            }


            this.state.token = res.access_token;
            this.state.user = res.user;
            localStorage.setItem('alumni_token', res.access_token);
            localStorage.setItem('alumni_user', JSON.stringify(res.user));

            this.toast('Welcome back, ' + res.user.name, 'success');
            document.getElementById('loginForm').reset();
            
            this.state.activeTab = 'profile'; 
            this.showPage('dashboard');
        } catch (e) {
            this.toast(e.message, 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-sign-in-alt"></i> Sign In';
        }
    },

    async handleRegister(e) {
        e.preventDefault();
        const btn = document.getElementById('registerBtn');
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner"></span> Creating account...';
        try {
            const data = {
                name: document.getElementById('regName').value,
                email: document.getElementById('regEmail').value,
                password: document.getElementById('regPassword').value,
            };
            const res = await this.request('auth/register', 'POST', data);
            this.toast('Account created! Check your email for the verification token.', 'success');
            document.getElementById('registerForm').reset();

            if (res.verification_token) {
                try {
                    await this.request('auth/verify?token=' + res.verification_token);
                    this.toast('Email auto-verified (dev mode). Please log in.', 'success');
                    this.showPage('login');
                } catch (_) {
                    this.showPage('verify');
                    setTimeout(() => {
                        const el = document.getElementById('verifyTokenInput');
                        if (el) el.value = res.verification_token;
                    }, 100);
                }
            } else {
                this.showPage('verify');
            }
        } catch (_) {
        } finally {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-user-plus"></i> Create Account';
        }
    },

    async handleVerify(e) {
        e.preventDefault();
        const token = document.getElementById('verifyTokenInput').value.trim();
        if (!token) { this.toast('Please enter the verification token.', 'warning'); return; }
        try {
            await this.request('auth/verify?token=' + encodeURIComponent(token));
            this.toast('Email verified! You can now log in.', 'success');
            this.showPage('login');
        } catch (_) { }
    },

    async handleResendVerification(e) {
        e.preventDefault();
        const email = document.getElementById('resendEmail').value;
        if (!email) { this.toast('Please enter your email address.', 'warning'); return; }
        try {
            await this.request('auth/resend_verification', 'POST', { email });
            this.toast('Verification email resent! Check your logs folder.', 'success');
        } catch (_) { }
    },

    async handleForgotPassword(e) {
        e.preventDefault();
        const btn = document.getElementById('forgotBtn');
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner"></span> Sending...';
        try {
            const email = document.getElementById('forgotEmail').value;
            await this.request('auth/forgot_password', 'POST', { email });
            this.toast('If that email exists, a reset link has been sent to your inbox. Please check your email.', 'success');
            // Do NOT auto-redirect — user must click the link in their email
        } catch (_) {
        } finally {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-paper-plane"></i> Send Reset Link';
        }
    },

    async handleResetPassword(e) {
        e.preventDefault();
        const btn = document.getElementById('resetBtn');
        const token = document.getElementById('resetToken').value;
        const password = document.getElementById('resetPassword').value;
        const confirm = document.getElementById('resetPasswordConfirm').value;

        if (!token) {
            this.toast('Invalid reset link. Please request a new password reset from your email.', 'error');
            return;
        }
        if (password !== confirm) {
            this.toast('Passwords do not match. Please try again.', 'error');
            return;
        }
        if (password.length < 8) {
            this.toast('Password must be at least 8 characters long.', 'error');
            return;
        }

        btn.disabled = true;
        btn.innerHTML = '<span class="spinner"></span> Resetting...';
        try {
            await this.request('auth/reset_password', 'POST', { token, password });
            this.toast('Password reset successfully! You can now log in.', 'success');
            document.getElementById('resetForm').reset();
            this.showPage('login');
        } catch (_) {
        } finally {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-shield-alt"></i> Reset Password';
        }
    },

    async logout() {
        // Ask for confirmation before logging out
        if (!confirm('Are you sure you want to log out?')) return;
        try { await this.request('auth/logout', 'POST'); } catch (_) { }
        localStorage.removeItem('alumni_token');
        localStorage.removeItem('alumni_user');
        this.state.token = null;
        this.state.user = null;
        // Force refresh CSRF on next entry to prevent stale token mismatch
        this.state.csrfToken = null;
        this.csrfPromise = null;
        
        this.toast('Logged out successfully.', 'success');
        this.showPage('login');
        this.fetchCsrf(); // Pre-fetch for next login
    },

    /* - Featured Alumnus (Deprecated in Web UI) - */
    // Note: The loadFeatured method has been removed from the Web Portal to support 
    // the requested Login-First structure. The /api/v1/featured endpoint remains 
    // active for external AR and Developer integrations.

    /* - Profile — Education Row Builder - */
    addEducationRow(type, data = {}) {
        const containerId = {
            degree: 'degreesContainer',
            certification: 'certificationsContainer',
            licence: 'licencesContainer',
            course: 'coursesContainer',
        }[type];

        const container = document.getElementById(containerId);
        if (!container) { console.warn('Container not found:', containerId); return; }

        const row = document.createElement('div');
        row.className = 'edu-row';
        row.dataset.type = type;

        // Remove button
        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'row-remove';
        removeBtn.title = 'Remove';
        removeBtn.innerHTML = '<i class="fas fa-times"></i>';
        removeBtn.addEventListener('click', () => row.remove());

        // Fields grid
        const grid = document.createElement('div');
        grid.className = 'field-row';

        const makeField = (label, cls, type, value, placeholder) => {
            const fg = document.createElement('div');
            fg.className = 'form-group';
            fg.style.marginBottom = '0';
            const lbl = document.createElement('label');
            lbl.textContent = label;
            const inp = document.createElement('input');
            inp.type = type;
            inp.className = cls;
            if (type === 'date' && value) {
                try {
                    const d = new Date(value);
                    if (!isNaN(d.getTime())) value = d.toISOString().split('T')[0];
                } catch (e) {}
            }
            inp.value = value || '';
            inp.placeholder = placeholder || '';
            fg.appendChild(lbl);
            fg.appendChild(inp);
            return fg;
        };

        grid.appendChild(makeField('Title', 'edu-title', 'text', data.title, 'e.g. BSc Computer Science'));
        grid.appendChild(makeField('Institution', 'edu-institution', 'text', data.institution, 'e.g. University of Westminster'));
        grid.appendChild(makeField('Official URL', 'edu-url', 'url', data.url, 'https://...'));
        grid.appendChild(makeField('Completion Date', 'edu-date', 'date', data.completion_date, ''));

        row.appendChild(removeBtn);
        row.appendChild(grid);
        container.appendChild(row);
    },

    /* - Profile — Employment Row Builder - */
    addEmploymentRow(data = {}) {
        const container = document.getElementById('employmentContainer');
        if (!container) { console.warn('employmentContainer not found'); return; }

        const row = document.createElement('div');
        row.className = 'emp-row';

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'row-remove';
        removeBtn.title = 'Remove';
        removeBtn.innerHTML = '<i class="fas fa-times"></i>';
        removeBtn.addEventListener('click', () => row.remove());

        const grid = document.createElement('div');
        grid.className = 'field-row';

        const makeField = (label, cls, type, value, placeholder) => {
            const fg = document.createElement('div');
            fg.className = 'form-group';
            fg.style.marginBottom = '0';
            const lbl = document.createElement('label');
            lbl.textContent = label;
            const inp = document.createElement('input');
            inp.type = type;
            inp.className = cls;
            if (type === 'date' && value) {
                try {
                    const d = new Date(value);
                    if (!isNaN(d.getTime())) value = d.toISOString().split('T')[0];
                } catch (e) {}
            }
            inp.value = value || '';
            inp.placeholder = placeholder || '';
            fg.appendChild(lbl);
            fg.appendChild(inp);
            return fg;
        };

        grid.appendChild(makeField('Company', 'emp-company', 'text', data.company, 'e.g. Google'));
        grid.appendChild(makeField('Job Title', 'emp-title', 'text', data.title, 'e.g. Software Engineer'));
        grid.appendChild(makeField('Start Date', 'emp-start', 'date', data.start_date, ''));

        const endFg = makeField('End Date', 'emp-end', 'date', data.end_date, '');
        endFg.querySelector('label').innerHTML = 'End Date <span style="font-weight:400;font-style:italic;color:var(--text-subtle);">(leave blank if current)</span>';
        grid.appendChild(endFg);

        row.appendChild(removeBtn);
        row.appendChild(grid);
        container.appendChild(row);
    },

    /* - Profile — Load Data - */
    async loadProfile() {
        // Simple date formatter helper
        const formatDate = (dStr) => {
            if (!dStr) return '';
            try {
                const d = new Date(dStr);
                if (isNaN(d.getTime())) return dStr;
                return d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
            } catch (_) { return dStr; }
        };

        try {
            const res = await this.request('profiles/me');

            // --- POPULATE EDIT MODE (Inputs) ---
            const nameEl = document.getElementById('profileName');
            const bioEl = document.getElementById('profileBio');
            const liEl = document.getElementById('profileLinkedin');

            if (nameEl) nameEl.value = res.name || '';
            if (bioEl) bioEl.value = res.bio || '';
            if (liEl) liEl.value = res.linkedin_url || '';

            const degCont = document.getElementById('degreesContainer');
            const certCont = document.getElementById('certificationsContainer');
            const licCont = document.getElementById('licencesContainer');
            const crsCont = document.getElementById('coursesContainer');
            const empCont = document.getElementById('employmentContainer');

            [degCont, certCont, licCont, crsCont, empCont].forEach(c => { if (c) c.innerHTML = ''; });

            if (res.education) {
                res.education.forEach(edu => this.addEducationRow(edu.type, edu));
            }
            if (res.employment) {
                res.employment.forEach(emp => this.addEmploymentRow(emp));
            }

            let fullUrl = res.image_url;
            if (fullUrl && !fullUrl.startsWith('http')) {
                fullUrl = API_BASE.replace('/api/v1/', '') + fullUrl;
            }

            const editBox = document.getElementById('profileImageBox');
            if (editBox && fullUrl) {
                editBox.innerHTML = `<img src="${this.esc(fullUrl)}" alt="Profile photo" style="width:100%;height:100%;object-fit:cover;">`;
            }

            // --- POPULATE VIEW MODE (Static) ---
            const vName = document.getElementById('viewName');
            const vBio = document.getElementById('viewBio');
            const vAvatar = document.getElementById('viewAvatarBox');
            const vLnk = document.getElementById('viewLinkedinBox');
            const vDeg = document.getElementById('viewDegrees');
            const vEmp = document.getElementById('viewEmployment');
            const vCrt = document.getElementById('viewCerts');

            if (vName) vName.textContent = res.name || 'My Identity';
            if (vBio) vBio.textContent = res.bio || 'Professional alumni. No biography added yet.';
            if (vAvatar && fullUrl) {
                vAvatar.innerHTML = `<img src="${this.esc(fullUrl)}" alt="Alumni profile">`;
            }

            if (vLnk) {
                vLnk.innerHTML = res.linkedin_url
                    ? `<a href="${this.esc(res.linkedin_url)}" target="_blank" class="view-item-link"><i class="fab fa-linkedin"></i> View Linkedln Profile</a>`
                    : '';
            }

            // View Mode Lists (Updated with Link support)
            const renderViewItem = (title, meta, extra = '', url = '') => {
                const titleHtml = url
                    ? `<a href="${this.esc(url)}" target="_blank" class="view-item-title-link">${this.esc(title)}</a>`
                    : `<h4>${this.esc(title)}</h4>`;

                return `
                <div class="view-item">
                    <div class="view-item-main">
                        ${url ? `<h4>${titleHtml}</h4>` : titleHtml}
                        <div class="view-item-meta">${this.esc(meta)}</div>
                    </div>
                    ${extra}
                </div>`;
            };

            if (vDeg) {
                const degrees = (res.education || []).filter(e => e.type === 'degree');
                vDeg.innerHTML = degrees.length
                    ? degrees.map(e => renderViewItem(e.title, e.institution, `<div class="view-item-meta">${formatDate(e.completion_date)}</div>`, e.url)).join('')
                    : '<div class="empty-view-state">No degrees listed yet.</div>';
            }

            if (vEmp) {
                const emps = (res.employment || []);
                vEmp.innerHTML = emps.length
                    ? emps.map(e => renderViewItem(e.title, e.company, `<div class="view-item-meta">${formatDate(e.start_date)} — ${formatDate(e.end_date) || 'Current'}</div>`)).join('')
                    : '<div class="empty-view-state">No work history listed yet.</div>';
            }

            if (vCrt) {
                const certs = (res.education || []).filter(e => e.type !== 'degree');
                vCrt.innerHTML = certs.length
                    ? certs.map(e => renderViewItem(e.title, e.institution, `<div class="view-item-meta" style="text-transform:uppercase;">${e.type}</div>`, e.url)).join('')
                    : '<div class="empty-view-state">No certifications or licences listed.</div>';
            }

        } catch (e) {
            console.warn('Profile Load Info:', e.message);
        }
    },

    /* - Profile — Save - */
    async saveProfile() {
        const btn = document.getElementById('saveProfileBtn');
        if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Saving...'; }

        try {
            const data = {
                name: document.getElementById('profileName')?.value || '',
                bio: document.getElementById('profileBio')?.value || '',
                linkedin_url: document.getElementById('profileLinkedin')?.value || '',
                education: [],
                employment: []
            };

            document.querySelectorAll('.edu-row').forEach(row => {
                data.education.push({
                    type: row.dataset.type,
                    title: row.querySelector('.edu-title')?.value || '',
                    institution: row.querySelector('.edu-institution')?.value || '',
                    url: row.querySelector('.edu-url')?.value || '',
                    completion_date: row.querySelector('.edu-date')?.value || null
                });
            });

            document.querySelectorAll('.emp-row').forEach(row => {
                data.employment.push({
                    company: row.querySelector('.emp-company')?.value || '',
                    title: row.querySelector('.emp-title')?.value || '',
                    start_date: row.querySelector('.emp-start')?.value || '',
                    end_date: row.querySelector('.emp-end')?.value || null
                });
            });

            // Use JSON for profile as it contains arrays
            const headers = { 'Content-Type': 'application/json' };
            if (this.state.token) headers['Authorization'] = 'Bearer ' + this.state.token;

            const resp = await fetch(API_BASE + 'profiles/update', {
                method: 'POST',
                headers,
                body: JSON.stringify(data)
            });

            const result = await resp.json();
            if (!resp.ok) throw new Error(result.error || 'Failed to save profile');

            this.toast('Profile updated successfully!', 'success');

            // Refresh and switch back to View Mode
            await this.loadProfile();
            document.getElementById('profileEditMode').classList.add('hidden');
            document.getElementById('profileViewMode').classList.remove('hidden');

        } catch (e) {
            this.toast(e.message, 'error');
        } finally {
            if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-save"></i> Save Changes'; }
        }
    },

    /* - Profile — Image Upload - */
    async uploadImage(input) {
        if (!input.files[0]) return;
        const formData = new FormData();
        formData.append('image', input.files[0]);
        const headers = {};
        if (this.state.token) headers['Authorization'] = 'Bearer ' + this.state.token;

        try {
            const resp = await fetch(API_BASE + 'profiles/upload', { method: 'POST', headers, body: formData });
            const result = await resp.json();
            if (!resp.ok) throw new Error(result.error || 'Upload failed');
            this.toast('Profile image updated!', 'success');
            if (result.image_url) {
                const box = document.getElementById('profileImageBox');
                let fullUrl = result.image_url;
                if (fullUrl && !fullUrl.startsWith('http')) {
                    fullUrl = API_BASE.replace('/api/v1/', '') + fullUrl;
                }
                if (box) box.innerHTML = `<img src="${this.esc(fullUrl)}" alt="Profile photo" style="width:100%;height:100%;object-fit:cover;">`;

                // Also update the view mode avatar
                const viewAv = document.getElementById('viewAvatarBox');
                if (viewAv) viewAv.innerHTML = `<img src="${this.esc(fullUrl)}" alt="Alumni profile">`;
            }
        } catch (e) {
            this.toast(e.message, 'error');
        }
    },

    /* - Bidding — Monthly Stats - */
    async loadMonthlyStats() {
        try {
            const bids = await this.request('bids/mine');
            const allBids = bids.bids || [];
            const now = new Date();
            const month = now.getMonth() + 1;
            const year = now.getFullYear();

            const monthlyWins = allBids.filter(b => {
                // Robust local month/year extraction from YYYY-MM-DD
                const parts = b.slot_date.split('-');
                const bYear = parseInt(parts[0]);
                const bMonth = parseInt(parts[1]);
                
                if (bYear !== year || bMonth !== month) return false;
                
                // --- PROACTIVE QUOTA LOGIC ---
                // Count it if:
                // 1. They have ALREADY WON (status 'won')
                // 2. Or they have a PENDING bid for TODAY or TOMORROW
                if (b.status === 'won') return true;
                
                const todayStr = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString().split('T')[0];
                if (b.status === 'pending' && b.slot_date >= todayStr) return true;
                
                return false;
            }).length;

            // Fetch profile to check for bonus limit (Standard 3, Bonus 4)
            const profile = await this.request("profiles/me");

            const limit = profile.has_event_bonus ? 4 : 3;
            const remaining = Math.max(0, limit - monthlyWins);

            const set = (id, val) => { const e = document.getElementById(id); if (e) e.textContent = val; };
            set("statWinsUsed", monthlyWins);
            set("statWinsLeft", remaining);
            set("statTotalBids", allBids.length);

            const bonusStat = document.getElementById("statBonusActive");
            if (bonusStat) {
                if (profile.has_event_bonus) {
                   bonusStat.innerHTML = '<span class="bonus-active-chip">ACTIVE (4 SLOTS)</span>';
                   const ui = document.getElementById("eventVerifyUI");
                   if (ui) ui.innerHTML = '<div class="success-alert"><i class="fas fa-check-circle"></i> Bonus is currently active for this month!</div>';
                } else {
                   bonusStat.textContent = "INACTIVE (3 SLOTS)";
                }
            }
        } catch (_) { }
    },

    async handleVerifyEvent() {
        const btn = document.getElementById("verifyEventBtn");
        const codeInput = document.getElementById("eventCodeInput");
        const code = codeInput ? codeInput.value.trim() : "";

        if (!code) {
            this.toast("Please enter an attendance code.", "warning");
            return;
        }

        btn.disabled = true;
        btn.innerHTML = '<span class="spinner"></span> Verifying...';

        try {
            const res = await this.request("profiles/verify-event", "POST", { code });
            this.toast(res.message, "success");
            this.loadMonthlyStats();
        } catch (_) {
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-check-circle"></i> Verify Attendance';
            }
        }
    },

    /* - Bidding — Place Bid - */
    async placeBid(slot_date) {
        const btn = document.getElementById('placeBidBtn');
        if (!btn) return;

        // Capture original state BEFORE modifying
        const originalHTML = btn.innerHTML;
        
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner"></span> Placing bid...';
        
        try {
            const amount = document.getElementById('bidAmount').value;
            if (!slot_date || !amount) {
                this.toast('Please enter a bid amount.', 'warning');
                return;
            }
            const res = await this.request('bids/place', 'POST', { slot_date, amount });
            this.toast(res.message, 'success');
            
            // UX: Update button text to reflect 'Update' mode
            btn.innerHTML = '<i class="fas fa-gavel"></i> Increase My Bid';
            
            await Promise.all([this.loadMonthlyStats(), this.loadMyBids()]);
        } catch (e) {
            this.toast(e.message || 'Failed to place bid', 'error');
            // Restore original text on error
            if (btn) btn.innerHTML = originalHTML;
        } finally {
            if (btn) btn.disabled = false;
        }
    },

    /* - Bidding — Check Status - */
    async checkBidStatus(date) {
        const resultEl = document.getElementById('bidStatusResult');
        if (!resultEl) return;
        if (!date) { this.toast('Please select a date.', 'warning'); return; }

        resultEl.innerHTML = '<div class="spinner" style="margin:0 auto;"></div>';
        try {
            const res = await this.request(`bids/status?date=${date}`);
            const isWinning = res.status === 'Winning';
            const isNoBid = res.status === 'No Bid';
            resultEl.innerHTML = '';

            const badge = document.createElement('div');
            let badgeCls = 'badge-losing';
            let icon = 'fa-times-circle';
            let text = 'Not Currently Winning';

            if (isWinning) {
                badgeCls = 'badge-winning';
                icon = 'fa-trophy';
                text = 'Currently Winning!';
            } else if (isNoBid) {
                badgeCls = 'badge-pending'; // Using pending style for neutral grey
                icon = 'fa-exclamation-circle';
                text = 'No Bid Placed Yet';
            }

            badge.className = `bid-status-badge ${badgeCls}`;
            badge.style.cssText = 'font-size:1rem;padding:0.6rem 1.5rem;';
            badge.innerHTML = `<i class="fas ${icon}"></i> ${text}`;
            resultEl.appendChild(badge);

            const sub = document.createElement('p');
            sub.style.cssText = 'font-size:0.82rem;color:var(--text-muted);margin-top:0.75rem;text-align:center;';
            
            if (isWinning) {
                sub.textContent = 'Your bid is currently the highest for this slot.';
            } else if (isNoBid) {
                sub.textContent = 'You haven\'t entered the auction for tomorrow yet. Place a bid above!';
            } else {
                sub.textContent = 'Someone has placed a higher bid. Consider raising yours.';
            }
            resultEl.appendChild(sub);

            // UX: Sync the main bidding button to 'Increase' mode if a bid is found
            const mainBtn = document.getElementById('placeBidBtn');
            if (mainBtn) mainBtn.innerHTML = '<i class="fas fa-gavel"></i> Increase My Bid';

            // --- QUICK CANCEL BUTTON ---
            // If they have a bid, show a cancel button right here for convenience
            if (res.bid && res.bid.status === 'pending') {
                const qCancelContainer = document.createElement('div');
                qCancelContainer.style.marginTop = '1.25rem';
                
                const qCancelBtn = document.createElement('button');
                qCancelBtn.className = 'btn btn-ghost btn-sm';
                qCancelBtn.style.color = 'var(--error)';
                qCancelBtn.style.borderColor = 'rgba(239, 68, 68, 0.2)';
                qCancelBtn.innerHTML = '<i class="fas fa-trash"></i> Cancel My Bid';
                qCancelBtn.onclick = () => this.cancelBid(res.bid.id);
                
                qCancelContainer.appendChild(qCancelBtn);
                resultEl.appendChild(qCancelContainer);
            }
        } catch (_) {
            resultEl.innerHTML = '<p class="text-muted" style="font-size:0.85rem;text-align:center;">No active bid found for tomorrow.</p>';
        }
    },

    /* - Bidding — My Bids - */
    async loadMyBids() {
        const container = document.getElementById('myBidsContent');
        if (!container) return;
        try {
            const res = await this.request('bids/mine');
            const bids = res.bids || [];
            if (bids.length === 0) {
                container.innerHTML = '<p style="text-align:center;color:var(--text-muted);padding:2rem;">No bids placed yet. Place your first bid above!</p>';
                return;
            }
            const wrap = document.createElement('div');
            wrap.className = 'table-wrap';
            const table = document.createElement('table');
            table.innerHTML = '<thead><tr><th>Date</th><th>Amount</th><th>Status</th><th>Placed</th><th>Actions</th></tr></thead>';
            const tbody = document.createElement('tbody');

            const now = new Date();
            const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
            const yyyy = tomorrow.getFullYear();
            const mm = String(tomorrow.getMonth() + 1).padStart(2, '0');
            const dd = String(tomorrow.getDate()).padStart(2, '0');
            const tStr = `${yyyy}-${mm}-${dd}`;

            bids.forEach(bid => {
                const tr = document.createElement('tr');
                const isPast = bid.slot_date < tStr;
                
                // If it's a past bid still marked as pending, it's effectively "Closed"
                const displayStatus = (bid.status === 'pending' && isPast) ? 'closed' : bid.status;
                
                const cls = { won: 'badge-won', lost: 'badge-lost', pending: 'badge-pending', closed: 'badge-lost' }[displayStatus] || 'badge-pending';
                const icon = { won: 'fa-trophy', lost: 'fa-times-circle', pending: 'fa-clock', closed: 'fa-lock' }[displayStatus] || 'fa-clock';
                
                tr.innerHTML = `
                    <td class="td-date">${this.dt(bid.slot_date)}</td>
                    <td class="td-amount">£${parseFloat(bid.amount).toFixed(2)}</td>
                    <td><span class="bid-status-badge ${cls}"><i class="fas ${icon}"></i> ${this.esc(displayStatus)}</span></td>
                    <td class="td-placed">${this.dt(bid.created_at, true)}</td>`;

                const actionsTd = document.createElement('td');
                // Only allow cancellation for TOMORROW'S bid if it is still pending
                if (bid.status === 'pending' && bid.slot_date === tStr) {
                    const cancelBtn = document.createElement('button');
                    cancelBtn.className = 'btn btn-ghost btn-sm';
                    cancelBtn.style.color = 'var(--error)';
                    cancelBtn.style.borderColor = 'rgba(239, 68, 68, 0.2)';
                    cancelBtn.innerHTML = '<i class="fas fa-trash"></i> Cancel';
                    cancelBtn.addEventListener('click', () => this.cancelBid(bid.id));
                    actionsTd.appendChild(cancelBtn);
                } else {
                    actionsTd.innerHTML = `<span class="text-subtle" style="font-size:0.75rem;">${isPast ? 'Auction Ended' : 'Locked'}</span>`;
                }
                tr.appendChild(actionsTd);
                tbody.appendChild(tr);
            });

            // UX: If there's a pending bid for tomorrow in the list, set main button to 'Increase'
            const hasTomorrowBid = bids.some(b => b.slot_date === tStr && b.status === 'pending');
            const mainBtn = document.getElementById('placeBidBtn');
            if (mainBtn) {
                mainBtn.innerHTML = hasTomorrowBid 
                    ? '<i class="fas fa-gavel"></i> Increase My Bid' 
                    : '<i class="fas fa-gavel"></i> Submit Blind Bid';
            }

            table.appendChild(tbody);
            wrap.appendChild(table);
            container.innerHTML = '';
            container.appendChild(wrap);
        } catch (_) {
            container.innerHTML = '<p style="text-align:center;color:var(--text-muted);">Could not load bids.</p>';
        }
    },

    /* - Bidding — Cancel Bid - */
    async cancelBid(bidId) {
        if (!confirm('Are you sure you want to cancel this bid? This cannot be undone.')) return;

        try {
            const res = await this.request(`bids/${bidId}`, 'DELETE');
            this.toast(res.message, 'success');
            
            // --- UI RESET ---
            // Clear status result area
            const resultEl = document.getElementById('bidStatusResult');
            if (resultEl) resultEl.innerHTML = '';
            
            // Clear amount input
            const amountInput = document.getElementById('bidAmount');
            if (amountInput) amountInput.value = '';
            
            // Revert main button text
            const mainBtn = document.getElementById('placeBidBtn');
            if (mainBtn) mainBtn.innerHTML = '<i class="fas fa-gavel"></i> Submit Blind Bid';

            await Promise.all([this.loadMonthlyStats(), this.loadMyBids()]);
        } catch (_) { }
    },

    /* Removed loadUsageStats, loadApiKeys, and revokeKey to decouple Developer Portal */

};

// Attach to window so any late-bound calls can find it
window.app = app;

document.addEventListener('DOMContentLoaded', () => app.init());
