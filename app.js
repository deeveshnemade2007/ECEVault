// =========================================================
// ECEVault — Frontend App
// All file operations go to the Node.js server via fetch()
// =========================================================

const YEARS = [{
        id: 'y2',
        label: 'Second Year',
        semesters: [
            { id: 'sem3', label: 'Semester 3' },
            { id: 'sem4', label: 'Semester 4' },
        ]
    },
    {
        id: 'y3',
        label: 'Third Year',
        semesters: [
            { id: 'sem5', label: 'Semester 5' },
            { id: 'sem6', label: 'Semester 6' },
        ]
    },
    {
        id: 'y4',
        label: 'Fourth Year',
        semesters: [
            { id: 'sem7', label: 'Semester 7' },
            { id: 'sem8', label: 'Semester 8' },
        ]
    },
];

const CATEGORIES = [
    { id: 'Assignment', icon: '📝', label: 'Assignments' },
    { id: 'Manual', icon: '📗', label: 'Manuals' },
    { id: 'Self Learning', icon: '🧠', label: 'Self Learning' },
    { id: 'Question Paper', icon: '📄', label: 'Question Papers' },
    { id: 'Question Bank', icon: '🗂️', label: 'Question Bank' },
    { id: 'Project', icon: '🚀', label: 'Projects' },
    { id: 'Other', icon: '📦', label: 'Other' },
];

const HOME_SEMESTERS = [
    {
        yearId: 'y2',
        yearLabel: 'SECOND YEAR',
        semId: 'sem3',
        title: 'Semester 3',
        subjects: [
            'Signals and Systems',
            'Data Structures and Algorithms',
            'Semiconductor Devices and Circuits',
            'Fundamentals of Data Science',
            'Open Elective Course-I',
            'Value Education Course-I',
            'Vocational and Skill Enhancement Course-I',
            'Principles of Management and Entrepreneurship'
        ]
    },
    {
        yearId: 'y2',
        yearLabel: 'SECOND YEAR',
        semId: 'sem4',
        title: 'Semester 4',
        subjects: [
            'Design and Analysis of Algorithms',
            'Object-Oriented Programming Using JAVA',
            'Digital Electronics and Microcontrollers',
            'Fundamentals of Artificial Intelligence',
            'Open Elective Course-II',
            'Value Education Course-II',
            'Community Engagement Project',
            'Entrepreneurship Skills Development',
            'Modern Indian Languages (Marathi)'
        ]
    },
    {
        yearId: 'y3',
        yearLabel: 'THIRD YEAR',
        semId: 'sem5',
        title: 'Semester 5',
        subjects: [
            'Network Architecture and Protocols',
            'Analog CMOS Circuits',
            'Database Management Systems and Applications',
            'Programme Elective Course-I',
            'Industrial IoT',
            'Open Elective Course-II',
            'Research Methodology-I'
        ]
    },
    {
        yearId: 'y3',
        yearLabel: 'THIRD YEAR',
        semId: 'sem6',
        title: 'Semester 6',
        subjects: [
            'Digital CMOS Circuits Design',
            'Industrial Data Analytics',
            'Industrial Electronics',
            'Programme Elective Course-II',
            'Programme Elective Course-III',
            'Embedded Systems',
            'Vocational and Skill Enhancement Course-II',
            'Internship'
        ]
    },
    {
        yearId: 'y4',
        yearLabel: 'FOURTH YEAR',
        semId: 'sem7',
        title: 'Semester 7',
        subjects: [
            'System on Chip (SoC)',
            'Edge AI Systems',
            'Programme Elective Course-IV',
            'Internship',
            'Project Stage-I'
        ]
    },
    {
        yearId: 'y4',
        yearLabel: 'FOURTH YEAR',
        semId: 'sem8',
        title: 'Semester 8',
        subjects: [
            'Semiconductor Device Modeling',
            'Programme Elective Course-V',
            'Energy Management Systems and SCADA',
            'Internship',
            'Research Methodology-II',
            'Project Stage-II'
        ]
    }
];

// ── app state (loaded from server) ────────────────────
let isAdmin = false;

let state = {
    subjects: {}, // { semId: string[] }
    files: [], // file metadata array
    syllabi: {}, // { semId: fileMetadata }
    activeMainTab: 'home',
    resourceStep: 'years', // 'years' | 'semesters' | 'files'
    resourceOrigin: 'picker', // 'picker' | 'home'
    activeYear: YEARS[0].id,
    activeSem: {},
    activeSubject: {},
};

// ── SERVER API CALLS ───────────────────────────────────

async function apiGet(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`GET ${url} → ${r.status}`);
    return r.json();
}

async function apiPost(url, body) {
    const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
    if (!r.ok) throw new Error(`POST ${url} → ${r.status}`);
    return r.json();
}

async function apiDelete(url) {
    const r = await fetch(url, { method: 'DELETE' });
    if (!r.ok) throw new Error(`DELETE ${url} → ${r.status}`);
    return r.json();
}

/** Upload a single File object directly to Supabase Storage via signed URL */
async function apiUploadFile(file, semId, subject, category, desc) {
    const mimeType = file.type || 'application/octet-stream';
    const initData = await apiPost('/api/upload/init', {
        name: file.name,
        semId,
        subject,
        size: file.size,
    });

    const putRes = await fetch(initData.signedUrl, {
        method: 'PUT',
        headers: {
            'Content-Type': mimeType,
        },
        body: file,
    });
    if (!putRes.ok) {
        throw new Error(`Storage upload failed: ${putRes.status}`);
    }

    return apiPost('/api/upload/complete', {
        id: initData.id,
        name: file.name,
        semId,
        subject,
        category,
        desc,
        mimeType,
        size: file.size,
    });
}

/** Load all data (subjects + file metadata) from server */
async function loadFromServer() {
    const data = await apiGet('/api/data');
    state.subjects = data.subjects || {};
    state.files = data.files || [];
    state.syllabi = data.syllabi || {};
}

// ── THEME ──────────────────────────────────────────────
function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('ecevault_theme', theme);
    const btn = document.getElementById('themeToggle');
    const logo = document.getElementById('brandLogo');
    if (theme === 'dark') {
        btn.textContent = '🌙';
        btn.title = 'Switch to Light Mode';
        if (logo) logo.src = 'logo-dark.png';
    } else {
        btn.textContent = '☀️';
        btn.title = 'Switch to Dark Mode';
        if (logo) logo.src = 'logo.png';
    }
}

function toggleTheme() {
    const cur = document.documentElement.getAttribute('data-theme') || 'dark';
    applyTheme(cur === 'dark' ? 'light' : 'dark');
}

// ── SECURE SERVER-SIDE ADMIN AUTH ──────────────────────

async function submitPassword() {
    const input = document.getElementById('pwInput');
    const error = document.getElementById('pwError');
    const wrapper = document.getElementById('pwInputWrapper');
    const password = input.value;

    try {
        const response = await fetch('/api/admin/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password })
        });

        const result = await response.json();

        if (!response.ok) {
            error.classList.add('show');
            wrapper.classList.add('pw-shake');

            setTimeout(() => {
                wrapper.classList.remove('pw-shake');
            }, 450);

            input.focus();
            input.select();
            return;
        }

        isAdmin = true;
        document.body.classList.add('admin-mode');

        closeModal('pwModal');
        input.value = '';
        error.classList.remove('show');

        toast('Welcome back, Admin! 👋', 'success');
        renderApp();

    } catch (e) {
        toast('Unable to contact the server. Please try again.', 'error');
        console.error('Admin login failed:', e);
    }
}

async function logoutAdmin() {
    try {
        const response = await fetch('/api/admin/logout', {
            method: 'POST'
        });

        if (!response.ok) {
            throw new Error(`Logout failed: ${response.status}`);
        }

        isAdmin = false;
        document.body.classList.remove('admin-mode');

        toast('Logged out of admin mode.', 'info');
        renderApp();

    } catch (e) {
        toast('Logout failed. Please try again.', 'error');
        console.error('Admin logout failed:', e);
    }
}

function togglePwVisibility() {
    const input = document.getElementById('pwInput');
    const button = document.getElementById('pwToggle');

    if (input.type === 'password') {
        input.type = 'text';
        button.textContent = '🙈';
    } else {
        input.type = 'password';
        button.textContent = '👁';
    }
}

// ── HELPERS ────────────────────────────────────────────
const getSubjects = semId => state.subjects[semId] || [];
const getFiles = (semId, s) => state.files.filter(f => f.semId === semId && f.subject === s);
const getFilesInSem = semId => state.files.filter(f => f.semId === semId);

function formatSize(b) {
    if (!b) return '';
    if (b < 1024) return b + ' B';
    if (b < 1048576) return (b / 1024).toFixed(1) + ' KB';
    return (b / 1048576).toFixed(1) + ' MB';
}

function formatDate(iso) {
    return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function getFileEmoji(str) {
    if (!str) return '📄';
    const t = str.toLowerCase();
    if (t.includes('pdf')) return '📕';
    if (t.includes('word') || t.includes('.doc')) return '📘';
    if (t.includes('excel') || t.includes('.xls') || t.includes('csv')) return '📗';
    if (t.includes('ppt')) return '📙';
    if (t.match(/image|png|jpe?g|gif|svg|webp/)) return '🖼️';
    if (t.match(/zip|rar|7z/)) return '🗜️';
    if (t.includes('txt')) return '📃';
    if (t.match(/video|mp4|mkv|avi/)) return '🎬';
    if (t.match(/audio|mp3|wav/)) return '🎵';
    return '📄';
}

function getCatClass(cat) {
    const m = {
        'Assignment': 'assignment',
        'Manual': 'manual',
        'Self Learning': 'selflearning',
        'Question Paper': 'questionpaper',
        'Question Bank': 'questionbank',
        'Project': 'project',
        'Other': 'other'
    };
    return m[cat] || 'other';
}

// ── TOAST ──────────────────────────────────────────────
function toast(msg, type = 'success') {
    const c = document.getElementById('toastContainer');
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    const icons = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };
    t.innerHTML = `<span class="toast-icon">${icons[type]||'ℹ️'}</span><span>${msg}</span>`;
    c.appendChild(t);
    requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add('show')));
    setTimeout(() => {
        t.classList.remove('show');
        setTimeout(() => t.remove(), 400);
    }, 3500);
}

// ── CONFIRM ────────────────────────────────────────────
function confirmDialog(title, msg) {
    return new Promise(resolve => {
        const overlay = document.getElementById('confirmOverlay');
        document.getElementById('confirmTitle').textContent = title;
        document.getElementById('confirmMsg').textContent = msg;
        overlay.classList.add('open');
        const yes = document.getElementById('confirmYes');
        const no = document.getElementById('confirmNo');
        const cleanup = val => {
            overlay.classList.remove('open');
            yes.removeEventListener('click', onYes);
            no.removeEventListener('click', onNo);
            resolve(val);
        };
        const onYes = () => cleanup(true);
        const onNo = () => cleanup(false);
        yes.addEventListener('click', onYes);
        no.addEventListener('click', onNo);
    });
}

// ── MAIN VIEW NAVIGATION (HOME vs GET RESOURCES) ──────
function switchMainTab(tab, keepStep = false) {
    state.activeMainTab = tab;
    const homeView = document.getElementById('homeView');
    const resourcesView = document.getElementById('resourcesView');
    const homeBtn = document.getElementById('navHomeBtn');

    if (tab === 'home') {
        homeView.classList.add('active');
        resourcesView.classList.remove('active');
        if (homeBtn) homeBtn.classList.add('active');
        document.body.classList.remove('on-resources-tab', 'in-semester-view');
    } else {
        if (!keepStep) {
            state.resourceStep = 'years';
            state.resourceOrigin = 'picker';
        }
        homeView.classList.remove('active');
        resourcesView.classList.add('active');
        if (homeBtn) homeBtn.classList.remove('active');
        document.body.classList.add('on-resources-tab');
        renderYearTabs();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openSemesterFromHome(yearId, semId) {
    state.activeYear = yearId;
    state.activeSem[yearId] = semId;
    delete state.activeSubject[semId];
    state.resourceStep = 'files';
    state.resourceOrigin = 'home';
    switchMainTab('resources', true);
}

function selectResourceYear(yearId) {
    state.activeYear = yearId;
    state.resourceStep = 'semesters';
    renderYearTabs();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function selectResourceSem(yearId, semId) {
    state.activeYear = yearId;
    state.activeSem[yearId] = semId;
    delete state.activeSubject[semId];
    state.resourceStep = 'files';
    renderYearTabs();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function backToResourceYears() {
    state.resourceStep = 'years';
    renderYearTabs();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function backToResourceSemesters() {
    if (state.resourceOrigin === 'home') {
        switchMainTab('home');
        return;
    }
    state.resourceStep = 'semesters';
    renderYearTabs();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function scrollToSyllabus() {
    const syllabus = document.getElementById('homeSyllabus');
    if (syllabus) syllabus.scrollIntoView({ behavior: 'smooth' });
}

function renderHomeView() {
    const home = document.getElementById('homeView');
    if (!home) return;

    const yearGroups = [
        { yearId: 'y2', label: 'Second Year', themeClass: 'year-theme-2', sems: HOME_SEMESTERS.filter(s => s.yearId === 'y2') },
        { yearId: 'y3', label: 'Third Year', themeClass: 'year-theme-3', sems: HOME_SEMESTERS.filter(s => s.yearId === 'y3') },
        { yearId: 'y4', label: 'Fourth Year', themeClass: 'year-theme-4', sems: HOME_SEMESTERS.filter(s => s.yearId === 'y4') }
    ];

    const groupsHtml = yearGroups.map(group => `
        <div class="home-year-block ${group.themeClass}">
            <div class="home-year-header">
                <h2 class="home-year-heading">${escHtml(group.label)}</h2>
                <span class="home-year-line"></span>
            </div>
            <div class="home-semesters-grid">
                ${group.sems.map((sem, idx) => `
                    <div class="home-sem-card card-variant-${sem.semId}" onclick="openSemesterFromHome('${sem.yearId}','${sem.semId}')" role="button" tabindex="0" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openSemesterFromHome('${sem.yearId}','${sem.semId}');}">
                        <div class="home-sem-card-header">
                            <span class="home-year-badge">${escHtml(sem.yearLabel)}</span>
                            <span class="home-sem-count">${sem.subjects.length} Subjects</span>
                        </div>
                        <h3 class="home-sem-title">${escHtml(sem.title)}</h3>
                        <ul class="home-subject-list">
                            ${sem.subjects.map(subj => `<li>${escHtml(subj)}</li>`).join('')}
                        </ul>
                        <div class="home-sem-footer">
                            <div class="home-sem-footer-left">
                                <button type="button" class="home-syllabus-btn" onclick="event.stopPropagation(); viewSemesterSyllabus('${sem.semId}')">📄 View Syllabus</button>
                                ${isAdmin ? `<button type="button" class="home-admin-syllabus-btn" onclick="event.stopPropagation(); openSyllabusModal('${sem.semId}')">${state.syllabi[sem.semId] ? '✏️ Update' : '＋ Add'}</button>` : ''}
                            </div>
                            <span class="home-explore-link">Explore Resources <span class="home-sem-arrow">→</span></span>
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>
    `).join('');

    home.innerHTML = `
        <div class="home-hero">
            <div class="home-side-cluster home-side-left" aria-hidden="true">
                <div class="home-float-card">📝 Assignments</div>
                <div class="home-float-card">📗 Lab Manuals</div>
                <div class="home-float-card">📄 Question Papers</div>
            </div>

            <div class="home-hero-content">
                <div class="home-desktop-pill">ELECTRONICS &amp; COMPUTER ENGINEERING</div>
                <h1 class="home-title"><span class="home-title-ece">ECE</span><span class="home-title-vault">Vault</span></h1>
                <p class="home-subtitle-links">Notes | Question Papers | Practical Files | Assignments</p>
                <p class="home-tagline">--- Your ECE Resource Hub ---</p>
                <div class="home-hero-actions">
                    <button class="btn btn-primary home-cta-btn" onclick="switchMainTab('resources')">Get Resources</button>
                    <button class="btn btn-ghost home-scroll-btn" onclick="scrollToSyllabus()">View Syllabus ↓</button>
                </div>
                <div class="home-desktop-stats">
                    <div class="home-stat-item"><strong>3</strong><span>Academic Years</span></div>
                    <div class="home-stat-divider"></div>
                    <div class="home-stat-item"><strong>6</strong><span>Semesters (3–8)</span></div>
                    <div class="home-stat-divider"></div>
                    <div class="home-stat-item"><strong>${HOME_SEMESTERS.reduce((acc, s) => acc + s.subjects.length, 0)}</strong><span>Subjects</span></div>
                </div>
            </div>

            <div class="home-side-cluster home-side-right" aria-hidden="true">
                <div class="home-float-card">🗂️ Question Banks</div>
                <div class="home-float-card">🚀 Projects</div>
                <div class="home-float-card">🧠 Self Learning</div>
            </div>
        </div>
        <div class="home-years-container" id="homeSyllabus">
            ${groupsHtml}
        </div>
    `;
}

// ── RENDER ────────────────────────────────────────────
function renderApp() {
    renderHomeView();
    renderYearTabs();
}

function renderYearTabs() {
    const nav = document.getElementById('yearTabsNav');
    const panels = document.getElementById('yearPanels');
    const navWrapper = nav ? nav.parentElement : null;
    nav.innerHTML = panels.innerHTML = '';

    const inSemView = state.activeMainTab === 'resources' && state.resourceStep === 'files';
    document.body.classList.toggle('in-semester-view', inSemView);

    if (state.resourceStep === 'years') {
        if (navWrapper) navWrapper.style.display = 'none';
        const cards = YEARS.map(year => {
            const totalFiles = year.semesters.reduce((sum, s) => sum + getFilesInSem(s.id).length, 0);
            const semNames = year.semesters.map(s => s.label).join(' & ');
            return `
                <div class="res-picker-card res-picker-${year.id}" onclick="selectResourceYear('${year.id}')" role="button" tabindex="0">
                    <div class="res-picker-badge">${escHtml(semNames)}</div>
                    <h2 class="res-picker-title">${escHtml(year.label)}</h2>
                    <p class="res-picker-meta">${totalFiles} file${totalFiles !== 1 ? 's' : ''} available</p>
                    <span class="res-picker-cta">Choose Semester →</span>
                </div>
            `;
        }).join('');

        panels.innerHTML = `
            <div class="res-picker-wrap">
                <div class="res-picker-header">
                    <h2 class="res-picker-heading">Select Academic Year</h2>
                    <p class="res-picker-sub">Choose your year to browse semesters and study materials</p>
                </div>
                <div class="res-years-grid">${cards}</div>
            </div>
        `;
        return;
    }

    if (state.resourceStep === 'semesters') {
        if (navWrapper) navWrapper.style.display = 'none';
        const year = YEARS.find(y => y.id === state.activeYear) || YEARS[0];
        const semCards = year.semesters.map(sem => {
            const cnt = getFilesInSem(sem.id).length;
            const subjCount = getSubjects(sem.id).length;
            return `
                <div class="res-picker-card res-picker-${year.id}" onclick="selectResourceSem('${year.id}','${sem.id}')" role="button" tabindex="0">
                    <div class="res-picker-badge">${escHtml(year.label)}</div>
                    <h2 class="res-picker-title">${escHtml(sem.label)}</h2>
                    <p class="res-picker-meta">${subjCount} subject${subjCount !== 1 ? 's' : ''} · ${cnt} file${cnt !== 1 ? 's' : ''}</p>
                    <span class="res-picker-cta">Open Resources →</span>
                </div>
            `;
        }).join('');

        panels.innerHTML = `
            <div class="res-picker-wrap">
                <div class="res-picker-topbar">
                    <button class="btn btn-ghost res-back-btn" onclick="backToResourceYears()">← All Years</button>
                </div>
                <div class="res-picker-header">
                    <h2 class="res-picker-heading">${escHtml(year.label)}</h2>
                    <p class="res-picker-sub">Select a semester to view subjects and files</p>
                </div>
                <div class="res-sems-grid">${semCards}</div>
            </div>
        `;
        return;
    }

    if (navWrapper) navWrapper.style.display = 'none';

    const year = YEARS.find(y => y.id === state.activeYear) || YEARS[0];
    if (!state.activeSem[year.id]) state.activeSem[year.id] = year.semesters[0].id;
    const semId = state.activeSem[year.id];
    const sem = year.semesters.find(s => s.id === semId) || year.semesters[0];

    panels.innerHTML = `
        <div class="year-panel active res-single-sem-panel" id="yearpanel-${year.id}">
            <div class="res-focused-bar">
                <button class="btn btn-ghost res-back-btn" onclick="backToResourceSemesters()">← Back</button>
                <div class="res-focused-crumb">
                    <span class="res-focused-year">${escHtml(year.label)}</span>
                    <span class="res-focused-sep">/</span>
                    <span class="res-focused-sem">${escHtml(sem.label)}</span>
                </div>
            </div>
            <div class="sem-panel active" id="sempanel-${sem.id}">
                ${renderSubjectArea(sem.id)}
            </div>
        </div>
    `;
}

function renderSemesterTabs(year) {
    if (!state.activeSem[year.id]) state.activeSem[year.id] = year.semesters[0].id;
    const active = state.activeSem[year.id];
    let html = `<div class="semester-tabs-wrapper"><div class="sem-tabs-nav">`;
    year.semesters.forEach(sem => {
                const cnt = getFilesInSem(sem.id).length;
                html += `<button class="sem-tab-btn ${sem.id===active?'active':''}"
      onclick="switchSem('${year.id}','${sem.id}')" id="sembtn-${sem.id}">
      ${sem.label}${cnt>0?` <span style="font-size:.7rem;color:var(--accent-primary);margin-left:4px;">${cnt}</span>`:''}
    </button>`;
  });
  html += `</div></div>`;
  year.semesters.forEach(sem => {
    html += `<div class="sem-panel ${sem.id===active?'active':''}" id="sempanel-${sem.id}">
      ${renderSubjectArea(sem.id)}
    </div>`;
  });
  return html;
}

function switchSem(yearId, semId) {
  state.activeSem[yearId] = semId;
  const year  = YEARS.find(y => y.id === yearId);
  const panel = document.getElementById(`yearpanel-${yearId}`);
  if (panel) panel.innerHTML = renderSemesterTabs(year);
}

function renderSubjectArea(semId) {
  const subjects = getSubjects(semId);
  const active = subjects.includes(state.activeSubject[semId]) ? state.activeSubject[semId] : null;

  let html = `<div class="subject-area" id="subjectarea-${semId}">
    <div class="subject-tabs-header" id="subjtabs-${semId}">`;

  subjects.forEach(subj => {
    const cnt = getFiles(semId, subj).length;
    html += `<div class="subject-tab-wrapper">
      <button class="subject-tab-btn ${subj===active?'active':''}"
        onclick="switchSubject('${semId}','${escAttr(subj)}')"
        id="subjtab-${semId}-${escId(subj)}">
        <span>${escHtml(subj)}</span>
        <span class="file-count">${cnt}</span>
      </button>
      <button class="subject-delete-btn" title="Delete subject"
        onclick="deleteSubject('${semId}','${escAttr(subj)}')">✕</button>
    </div>`;
  });

  html += `<button class="add-subject-btn" onclick="openAddSubjectModal('${semId}')">
    <span>＋</span> Add Subject
  </button></div>`;

  if (subjects.length === 0) {
    html += `<div class="no-subject-state">
      <div class="icon">📚</div>
      <h3>No subjects yet</h3>
      <p>${isAdmin ? 'Click "Add Subject" above to get started.' : 'No subjects have been added yet.'}</p>
    </div>`;
  } else {
    if (!active) {
      html += `<div class="no-subject-state" id="choose-subject-prompt-${semId}">
        <div class="icon">📂</div>
        <h3>Select a Subject</h3>
        <p>Choose a subject above to view its resources.</p>
      </div>`;
    }
    subjects.forEach(subj => {
      html += `<div class="subject-panel ${subj===active?'active':''}"
        id="subjpanel-${semId}-${escId(subj)}">
        ${renderSubjectPanel(semId, subj)}
      </div>`;
    });
  }
  html += `</div>`;
  return html;
}

function renderSubjectPanel(semId, subject) {
  const files = getFiles(semId, subject);
  return `
    <div class="sem-stats">
      <div class="stat-chip">📁 <strong>${files.length}</strong> file${files.length!==1?'s':''}</div>
      <div class="stat-chip">📚 <strong>${escHtml(subject)}</strong></div>
    </div>
    <div class="search-wrapper">
      <span class="search-icon">🔍</span>
      <input type="text" class="search-input"
        placeholder="Search files in ${escHtml(subject)}..."
        oninput="searchFiles(this,'${semId}','${escAttr(subject)}')" />
    </div>
    <div id="filecontent-${semId}-${escId(subject)}">
      ${renderCategoryBlocks(semId, subject, files)}
    </div>`;
}

function renderCategoryBlocks(semId, subject, files, q='') {
  let html = '';
  CATEGORIES.forEach(cat => {
    let catFiles = files.filter(f => f.category === cat.id);
    if (q) catFiles = catFiles.filter(f =>
      f.name.toLowerCase().includes(q.toLowerCase()) ||
      (f.desc||'').toLowerCase().includes(q.toLowerCase())
    );
    const cc        = getCatClass(cat.id);
    const collapsed = q && catFiles.length > 0 ? '' : 'collapsed';
    html += `<div class="category-section cat-${cc} ${collapsed}">
      <div class="category-header" onclick="toggleCategory(this.parentElement)">
        <div class="category-title">
          <div class="category-icon">${cat.icon}</div>${cat.label}
        </div>
        <div class="category-meta">
          <span class="cat-count">${catFiles.length} file${catFiles.length!==1?'s':''}</span>
          <span class="cat-toggle">▼</span>
        </div>
      </div>
      <div class="category-body">`;
    if (catFiles.length === 0) {
      html += `<div class="empty-state">
        <div class="empty-icon">${cat.icon}</div>
        <h4>No ${cat.label} yet</h4>
        <p>${isAdmin?'Upload files using the ＋ button.':'Nothing uploaded here yet.'}</p>
      </div>`;
    } else {
      html += `<div class="files-grid">`;
      catFiles.forEach(f => { html += renderFileCard(f, semId, subject); });
      html += `</div>`;
    }
    html += `</div></div>`;
  });
  return html;
}

function renderFileCard(f, semId, subject) {
  const cc = getCatClass(f.category);
  const emoji = getFileEmoji(f.mimeType || f.name);

  return `<div class="file-card" id="filecard-${f.id}">
    <div style="display:flex;align-items:center;gap:10px;">
      <div class="file-icon-wrapper">${emoji}</div>
      <div class="file-info">
        <div class="file-name" title="${escAttr(f.name)}">${escHtml(f.name)}</div>
        <div class="file-meta">
          <span class="type-badge badge-${cc}">${escHtml(f.category)}</span>
          ${f.size ? `<span class="file-size-badge">${formatSize(f.size)}</span>` : ''}
        </div>
      </div>
    </div>

    ${f.desc ? `<div style="font-size:.78rem;color:var(--text-muted);line-height:1.5;">${escHtml(f.desc)}</div>` : ''}

    <div style="font-size:.72rem;color:var(--text-muted);">
      📅 ${formatDate(f.date)}
    </div>

   <div class="file-actions">
  <button class="btn-download" onclick="viewFile('${f.id}')">
    👁 View
  </button>

  <button class="btn-download" onclick="downloadFile('${f.id}','${escAttr(f.name)}')">
    ⬇ Download
  </button>

  <button class="btn-admin-action delete" title="Delete"
    onclick="deleteFile('${f.id}','${semId}','${escAttr(subject)}')">🗑</button>
</div>
  </div>`;
}

function toggleCategory(section) { section.classList.toggle('collapsed'); }

// ── NAVIGATION ────────────────────────────────────────
function switchSubject(semId, subject) {
  state.activeSubject[semId] = subject;
  const prompt = document.getElementById(`choose-subject-prompt-${semId}`);
  if (prompt) prompt.style.display = 'none';
  const wrapper = document.getElementById(`subjectarea-${semId}`);
  if (!wrapper) return;
  wrapper.querySelectorAll('.subject-tab-btn').forEach(b => b.classList.remove('active'));
  const tab = document.getElementById(`subjtab-${semId}-${escId(subject)}`);
  if (tab) tab.classList.add('active');
  wrapper.querySelectorAll('.subject-panel').forEach(p => p.classList.remove('active'));
  const panel = document.getElementById(`subjpanel-${semId}-${escId(subject)}`);
  if (panel) panel.classList.add('active');
}

// ── SEARCH ────────────────────────────────────────────
function searchFiles(input, semId, subject) {
  const q    = input.value.trim();
  const cont = document.getElementById(`filecontent-${semId}-${escId(subject)}`);
  if (cont) cont.innerHTML = renderCategoryBlocks(semId, subject, getFiles(semId, subject), q);
}

// ── ADD SUBJECT ───────────────────────────────────────
let currentAddSubjectSemId = null;

function openAddSubjectModal(semId) {
  currentAddSubjectSemId = semId;
  document.getElementById('addSubjectInput').value = '';
  openModal('addSubjectModal');
}

async function submitAddSubject() {
  const name  = document.getElementById('addSubjectInput').value.trim();
  if (!name)  { toast('Please enter a subject name', 'error'); return; }
  const semId = currentAddSubjectSemId;

  if ((state.subjects[semId]||[]).includes(name)) { toast('Subject already exists', 'error'); return; }

  try {
    await apiPost('/api/subject', { semId, name });
    if (!state.subjects[semId]) state.subjects[semId] = [];
    state.subjects[semId].push(name);
    state.activeSubject[semId] = name;
    closeModal('addSubjectModal');
    toast(`Subject "${name}" added!`);
    refreshSemArea(semId);
  } catch(e) {
    toast('Failed to add subject: ' + e.message, 'error');
  }
}

async function deleteSubject(semId, subject) {
  const ok = await confirmDialog('Delete Subject', `Delete "${subject}"? All files inside will be permanently deleted from the server.`);
  if (!ok) return;
  try {
    await apiDelete(`/api/subject/${semId}/${encodeURIComponent(subject)}`);
    state.files        = state.files.filter(f => !(f.semId===semId && f.subject===subject));
    state.subjects[semId] = (state.subjects[semId]||[]).filter(s => s!==subject);
    if (state.activeSubject[semId]===subject)
      state.activeSubject[semId] = state.subjects[semId][0] || null;
    toast(`Subject "${subject}" deleted.`, 'info');
    refreshSemArea(semId);
  } catch(e) {
    toast('Failed to delete subject: ' + e.message, 'error');
  }
}

// ── UPLOAD ────────────────────────────────────────────
let currentUploadSemId = null;
let selectedFiles      = [];

function openUploadModal() {
  const year = YEARS.find(y => y.id === state.activeYear);
  if (!year) return;
  currentUploadSemId = state.activeSem[year.id] || year.semesters[0].id;
  const subjects = getSubjects(currentUploadSemId);
  if (!subjects.length) { toast('Add at least one subject first!', 'warning'); return; }

  const sel = document.getElementById('uploadSubjectSelect');
  sel.innerHTML = subjects.map(s => `<option value="${escAttr(s)}">${escHtml(s)}</option>`).join('');
  if (state.activeSubject[currentUploadSemId]) sel.value = state.activeSubject[currentUploadSemId];

  selectedFiles = [];
  document.getElementById('uploadDesc').value             = '';
  document.getElementById('uploadCategorySelect').value   = 'Assignment';
  document.getElementById('uploadProgress').classList.remove('active');
  renderSelectedFiles();
  openModal('uploadModal');
}

function handleFilesDrop(input) {
  selectedFiles.push(...Array.from(input.files));
  renderSelectedFiles();
  input.value = '';
}
function renderSelectedFiles() {
  const c = document.getElementById('selectedFilesList');
  if (!selectedFiles.length) { c.innerHTML = ''; return; }
  c.innerHTML = selectedFiles.map((f,i) => `
    <div class="selected-file-item">
      <span>${getFileEmoji(f.type || f.name)}</span>
      <span class="sf-name">${escHtml(f.name)}</span>
      <span style="color:var(--text-muted);font-size:.7rem;">${formatSize(f.size)}</span>
      <button onclick="removeSelectedFile(${i})"
        style="background:none;border:none;color:var(--text-muted);cursor:pointer;font-size:.8rem;padding:0;">✕</button>
    </div>`).join('');
}
function removeSelectedFile(idx) { selectedFiles.splice(idx,1); renderSelectedFiles(); }

async function submitUpload() {
  if (!selectedFiles.length) { toast('Please select at least one file','error'); return; }

  const subject  = document.getElementById('uploadSubjectSelect').value;
  const category = document.getElementById('uploadCategorySelect').value;
  const desc     = document.getElementById('uploadDesc').value.trim();
  const semId    = currentUploadSemId;
  const btn      = document.getElementById('uploadSubmitBtn');
  const progress = document.getElementById('uploadProgress');
  const bar      = document.getElementById('uploadProgressBar');
  const pText    = document.getElementById('uploadProgressText');

  btn.disabled   = true;
  btn.innerHTML  = `<span class="loading-spinner"></span> Uploading...`;
  progress.classList.add('active');

  let uploaded = 0;
  for (let i=0; i<selectedFiles.length; i++) {
    const file = selectedFiles[i];
    bar.style.width   = Math.round(((i+.5)/selectedFiles.length)*100) + '%';
    pText.textContent = `Uploading ${i+1} of ${selectedFiles.length}: ${file.name}`;
    try {
      const result = await apiUploadFile(file, semId, subject, category, desc);
      // Add to local state so UI updates immediately
      state.files.push({
        id      : result.id,
        name    : file.name,
        semId, subject, category,
        size    : file.size,
        mimeType: file.type,
        date    : new Date().toISOString(),
        desc,
      });
      uploaded++;
    } catch(e) {
      toast(`Failed to upload "${file.name}": ${e.message}`, 'error');
    }
  }

  bar.style.width   = '100%';
  pText.textContent = `${uploaded} of ${selectedFiles.length} uploaded!`;

  setTimeout(() => {
    closeModal('uploadModal');
    if (uploaded > 0) toast(`${uploaded} file(s) saved permanently to server! 🎉`);
    btn.disabled  = false;
    btn.innerHTML = '⬆ Upload Files';
    state.activeSubject[semId] = subject;
    refreshSemArea(semId);
  }, 600);
}

function viewSemesterSyllabus(semId) {
  const syllabus = state.syllabi && state.syllabi[semId];
  if (!syllabus) {
    toast('Syllabus has not been uploaded for this semester yet.', 'info');
    return;
  }
  viewFile(syllabus.id);
}

function openSyllabusModal(defaultSemId) {
  const select = document.getElementById('syllabusSemSelect');
  const fileInput = document.getElementById('syllabusFileInput');
  if (select && defaultSemId) select.value = defaultSemId;
  if (fileInput) fileInput.value = '';
  openModal('syllabusModal');
}

async function submitSyllabusUpload() {
  const semId = document.getElementById('syllabusSemSelect').value;
  const fileInput = document.getElementById('syllabusFileInput');
  const file = fileInput && fileInput.files && fileInput.files[0];
  const btn = document.getElementById('syllabusSubmitBtn');

  if (!file) {
    toast('Please choose a syllabus file first.', 'error');
    return;
  }

  btn.disabled = true;
  btn.innerHTML = '<span class="loading-spinner"></span> Saving...';

  try {
    const result = await apiUploadFile(file, semId, '__SYLLABUS__', 'Syllabus', 'Semester Syllabus');
    state.syllabi[semId] = {
      id: result.id,
      name: file.name,
      semId,
      subject: '__SYLLABUS__',
      category: 'Syllabus',
      size: file.size,
      mimeType: file.type || 'application/octet-stream',
      date: new Date().toISOString(),
      desc: 'Semester Syllabus',
    };
    closeModal('syllabusModal');
    toast('Syllabus saved successfully!', 'success');
    renderHomeView();
  } catch (e) {
    toast('Failed to upload syllabus: ' + e.message, 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '⬆ Save Syllabus';
  }
}

// ── DELETE FILE ───────────────────────────────────────
async function deleteFile(fileId, semId, subject) {
  const ok = await confirmDialog('Delete File', 'Permanently delete this file from the server? Cannot be undone.');
  if (!ok) return;
  try {
    await apiDelete(`/api/file/${fileId}`);
    state.files = state.files.filter(f => f.id !== fileId);
    toast('File deleted from server.', 'info');
    refreshSemArea(semId);
  } catch(e) {
    toast('Failed to delete: ' + e.message, 'error');
  }
}

// ── VIEW FILE (IN-APP VIEWER FOR PDF, IMAGES, MICROSOFT OFFICE DOCS) ──
function isOfficeFile(name, mimeType) {
  const n = (name || '').toLowerCase();
  const m = (mimeType || '').toLowerCase();
  return (
    /\.(docx?|xlsx?|pptx?|rtf|odt|ods|odp)$/i.test(n) ||
    m.includes('msword') ||
    m.includes('officedocument') ||
    m.includes('ms-excel') ||
    m.includes('ms-powerpoint') ||
    m.includes('opendocument')
  );
}

function closeViewerModal() {
  const body = document.getElementById('viewerBody');
  if (body) body.innerHTML = '';
  closeModal('viewerModal');
}

async function viewFile(fileId) {
  const titleEl = document.getElementById('viewerModalTitle');
  const bodyEl = document.getElementById('viewerBody');
  const extLink = document.getElementById('viewerOpenExternal');
  const dlBtn = document.getElementById('viewerDownloadBtn');

  titleEl.textContent = 'Loading document...';
  bodyEl.innerHTML = `
    <div class="viewer-loading">
      <div class="loading-spinner" style="width:32px;height:32px;border-width:3px;"></div>
      <p>Preparing document preview...</p>
    </div>`;
  openModal('viewerModal');

  try {
    const data = await apiGet(`/api/view-url/${encodeURIComponent(fileId)}`);
    const fileUrl = data.url;
    const name = data.name || 'Document';
    const mime = (data.mimeType || '').toLowerCase();

    titleEl.textContent = name;
    extLink.href = `/api/view/${encodeURIComponent(fileId)}`;
    dlBtn.onclick = () => downloadFile(fileId, name);

    if (isOfficeFile(name, mime)) {
      const officeSrc = `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(fileUrl)}`;
      bodyEl.innerHTML = `<iframe class="viewer-frame" src="${officeSrc}" title="${escAttr(name)}" allowfullscreen></iframe>`;
    } else if (mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(name)) {
      bodyEl.innerHTML = `<div class="viewer-media-wrap"><img class="viewer-image" src="${escAttr(fileUrl)}" alt="${escAttr(name)}" /></div>`;
    } else if (mime.startsWith('video/') || /\.(mp4|webm|ogg|mov)$/i.test(name)) {
      bodyEl.innerHTML = `<div class="viewer-media-wrap"><video class="viewer-video" src="${escAttr(fileUrl)}" controls autoplay></video></div>`;
    } else if (mime.startsWith('audio/') || /\.(mp3|wav|ogg|m4a)$/i.test(name)) {
      bodyEl.innerHTML = `<div class="viewer-media-wrap"><audio src="${escAttr(fileUrl)}" controls autoplay></audio></div>`;
    } else {
      bodyEl.innerHTML = `<iframe class="viewer-frame" src="${escAttr(fileUrl)}" title="${escAttr(name)}"></iframe>`;
    }
  } catch (e) {
    console.error('Preview error:', e);
    bodyEl.innerHTML = `
      <div class="viewer-loading">
        <p style="color:#ef4444;">Unable to load preview inside the app.</p>
        <button class="btn btn-primary" onclick="window.open('/api/view/${encodeURIComponent(fileId)}','_blank','noopener')">Open in New Tab</button>
      </div>`;
  }
}

// ── DOWNLOAD FILE ─────────────────────────────────────
function downloadFile(fileId, fileName) {
  // Direct link to server — browser handles the download natively
  const a = document.createElement('a');
  a.href     = `/api/download/${fileId}`;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => a.remove(), 500);
  toast(`Downloading "${fileName}"...`, 'info');
}

// ── REFRESH ───────────────────────────────────────────
function refreshSemArea(semId) {
  const panel = document.getElementById(`sempanel-${semId}`);
  if (panel) panel.innerHTML = renderSubjectArea(semId);
  const year = YEARS.find(y => y.semesters.some(s => s.id===semId));
  if (year) {
    const yp = document.getElementById(`yearpanel-${year.id}`);
    if (yp) yp.innerHTML = renderSemesterTabs(year);
  }
}

// ── MODALS ────────────────────────────────────────────
function openModal(id)  { document.getElementById(id).classList.add('open');    }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }
document.addEventListener('click', e => {
  if (e.target.classList.contains('modal-overlay')) {
    if (e.target.id === 'viewerModal') closeViewerModal();
    else e.target.classList.remove('open');
  }
});

// ── XSS HELPERS ───────────────────────────────────────
function escHtml(str) {
  const d = document.createElement('div');
  d.appendChild(document.createTextNode(str||''));
  return d.innerHTML;
}
function escAttr(str) { return (str||'').replace(/'/g,"\\'").replace(/"/g,'&quot;'); }
function escId(str)   { return (str||'').replace(/[^a-zA-Z0-9]/g,'_'); }

// ── DRAG & DROP ───────────────────────────────────────
function initDropzone() {
  const zone = document.getElementById('fileDropzone');
  if (!zone) return;
  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('dragover'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
  zone.addEventListener('drop', e => {
    e.preventDefault(); zone.classList.remove('dragover');
    selectedFiles.push(...Array.from(e.dataTransfer.files));
    renderSelectedFiles();
  });
}

// ── KEYBOARD ─────────────────────────────────────────
document.addEventListener('keydown', e => {
  if (e.key==='Escape')
    document.querySelectorAll('.modal-overlay.open,.confirm-overlay.open')
            .forEach(el => el.classList.remove('open'));
});

// ── INIT ─────────────────────────────────────────────
async function init() {
  // Device-only Admin button visibility (hidden from public visitors)
  initDeviceAdminAccess();

  // Apply saved theme
  const savedTheme = localStorage.getItem('ecevault_theme') || 'dark';
  applyTheme(savedTheme);
  if (typeof initInteractiveBackground === 'function') {
    initInteractiveBackground(() => state.activeMainTab === 'home');
  }
  renderHomeView();

  // Show loading state
  document.getElementById('yearPanels').innerHTML =
    `<div style="text-align:center;padding:4rem;color:var(--text-muted);">
       <div class="loading-spinner" style="width:32px;height:32px;margin:0 auto 1rem;border-width:3px;"></div>
       <p>Loading resources...</p>
     </div>`;

  try {
    await loadFromServer();
  } catch(e) {
    console.error('Failed to load data:', e);
    document.getElementById('yearPanels').innerHTML =
      `<div style="text-align:center;padding:4rem;color:#ef4444;">
         <div style="font-size:2rem;margin-bottom:.5rem;">⚠️</div>
         <p>Could not connect to server. Make sure <strong>node server.js</strong> is running.</p>
       </div>`;
    return;
  }

// Restore admin session from the server
try {
  const session = await apiGet('/api/admin/session');

  isAdmin = session.authenticated === true;

  if (isAdmin) {
    document.body.classList.add('admin-mode');
  } else {
    document.body.classList.remove('admin-mode');
  }
} catch (e) {
  console.error('Could not verify admin session:', e);
  isAdmin = false;
  document.body.classList.remove('admin-mode');
}
  renderApp();
  initDropzone();
}

window.addEventListener('DOMContentLoaded', init);

// ── PWA INSTALL PROMPT ───────────────────────────────
let deferredInstallPrompt = null;

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredInstallPrompt = e;
  const btn = document.getElementById('installPwaBtn');
  if (btn) btn.style.display = 'inline-flex';
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  const btn = document.getElementById('installPwaBtn');
  if (btn) btn.style.display = 'none';
  toast('ECEVault installed! 🎉');
});

async function installPwa() {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  const { outcome } = await deferredInstallPrompt.userChoice;
  if (outcome === 'accepted') {
    deferredInstallPrompt = null;
    const btn = document.getElementById('installPwaBtn');
    if (btn) btn.style.display = 'none';
  }
}

// ── DEVICE-ONLY ADMIN BUTTON VISIBILITY ──────────────
function initDeviceAdminAccess() {
  const DEVICE_KEY = 'ecevault_device_admin';
  const params = new URLSearchParams(window.location.search);

  if (params.get('admin') === '1') {
    localStorage.setItem(DEVICE_KEY, '1');
    params.delete('admin');
    const cleanUrl = window.location.pathname + (params.toString() ? `?${params.toString()}` : '') + window.location.hash;
    window.history.replaceState({}, '', cleanUrl);
  } else if (params.get('admin') === '0') {
    localStorage.removeItem(DEVICE_KEY);
    params.delete('admin');
    const cleanUrl = window.location.pathname + (params.toString() ? `?${params.toString()}` : '') + window.location.hash;
    window.history.replaceState({}, '', cleanUrl);
  }

  if (localStorage.getItem(DEVICE_KEY) === '1') {
    document.body.classList.add('device-admin-enabled');
  }

  // Secret keyboard shortcut (Ctrl+Shift+A) on laptop
  document.addEventListener('keydown', e => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      localStorage.setItem(DEVICE_KEY, '1');
      document.body.classList.add('device-admin-enabled');
      openModal('pwModal');
    }
  });

  // Secret 5-tap on footer on mobile/laptop
  const footer = document.getElementById('siteFooter');
  if (footer) {
    let taps = 0;
    let tapTimer = null;
    footer.addEventListener('click', () => {
      taps++;
      clearTimeout(tapTimer);
      if (taps >= 5) {
        taps = 0;
        localStorage.setItem(DEVICE_KEY, '1');
        document.body.classList.add('device-admin-enabled');
        openModal('pwModal');
      } else {
        tapTimer = setTimeout(() => { taps = 0; }, 1200);
      }
    });
  }
}