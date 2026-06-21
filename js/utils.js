/* ═══════════════════════════════════════════════════════════
   GATE DA 2027 Mock Test — Shared Utilities
   Timer, formatters, scoring, navigation, toast, keyboard
   ═══════════════════════════════════════════════════════════ */

/* ═══════════════════════════════════════════════════════════
   FORMATTERS
   ═══════════════════════════════════════════════════════════ */

/**
 * Format seconds into HH:MM:SS string
 * @param {number} totalSeconds
 * @returns {string} Formatted time string
 */
function formatTime(totalSeconds) {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Format a timestamp or Date to a readable date string
 * @param {number|string|Date} timestamp
 * @returns {string} Formatted date
 */
function formatDate(timestamp) {
    const date = new Date(timestamp);
    return date.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

/**
 * Format a short date (no time)
 * @param {number|string|Date} timestamp
 * @returns {string}
 */
function formatShortDate(timestamp) {
    const date = new Date(timestamp);
    return date.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
}

/**
 * Format a percentage with 1 decimal
 * @param {number} value
 * @param {number} total
 * @returns {string}
 */
function formatPercent(value, total) {
    if (total === 0) return '0.0%';
    return ((value / total) * 100).toFixed(1) + '%';
}

/* ═══════════════════════════════════════════════════════════
   GATE MARKING SCHEME
   ═══════════════════════════════════════════════════════════ */

/**
 * Question state constants for the palette
 */
const QUESTION_STATES = {
    NOT_VISITED: 'not-visited',
    NOT_ANSWERED: 'not-answered',
    ANSWERED: 'answered',
    MARKED: 'marked',
    ANSWERED_MARKED: 'answered-marked',
};

/**
 * Calculate score for a single question using GATE marking scheme
 * @param {Object} question - Question object
 * @param {*} response - User's response
 * @returns {Object} { score, status: 'correct'|'wrong'|'unattempted' }
 */
function evaluateQuestion(question, response) {
    const marks = question.marks || 1;
    const negativeMarks = question.negative !== undefined ? question.negative : (marks === 1 ? 1/3 : 2/3);

    // Unattempted
    if (response === null || response === undefined || response === '' || 
        (Array.isArray(response) && response.length === 0)) {
        return { score: 0, status: 'unattempted' };
    }

    const type = (question.type || 'MCQ').toUpperCase();

    switch (type) {
        case 'MCQ': {
            const isCorrect = String(response).trim() === String(question.answer).trim();
            return isCorrect 
                ? { score: marks, status: 'correct' }
                : { score: -negativeMarks, status: 'wrong' };
        }

        case 'MSQ': {
            // MSQ: All correct options must be selected, no partial marking
            const correctAnswers = Array.isArray(question.answer) 
                ? question.answer.map(a => String(a).trim()).sort()
                : [String(question.answer).trim()];
            const userAnswers = Array.isArray(response)
                ? response.map(a => String(a).trim()).sort()
                : [String(response).trim()];

            const isCorrect = correctAnswers.length === userAnswers.length &&
                correctAnswers.every((a, i) => a === userAnswers[i]);

            // MSQ: No negative marking
            return isCorrect
                ? { score: marks, status: 'correct' }
                : { score: 0, status: 'wrong' };
        }

        case 'NAT': {
            // NAT: Accept within tolerance range
            const correctAnswer = parseFloat(question.answer);
            const userAnswer = parseFloat(response);

            if (isNaN(userAnswer)) {
                return { score: 0, status: 'wrong' };
            }

            // If answer has a range specified
            const tolerance = question.tolerance || 0.01;
            const rangeMin = question.rangeMin !== undefined ? question.rangeMin : correctAnswer - tolerance;
            const rangeMax = question.rangeMax !== undefined ? question.rangeMax : correctAnswer + tolerance;

            const isCorrect = userAnswer >= rangeMin && userAnswer <= rangeMax;

            // NAT: No negative marking
            return isCorrect
                ? { score: marks, status: 'correct' }
                : { score: 0, status: 'wrong' };
        }

        default:
            return { score: 0, status: 'unattempted' };
    }
}

/**
 * Calculate total score for a complete test
 * @param {Array} questions - Array of question objects
 * @param {Object} responses - Map of question index → user response
 * @returns {Object} Full results summary
 */
function calculateTestScore(questions, responses) {
    let totalScore = 0;
    let maxScore = 0;
    let correct = 0;
    let wrong = 0;
    let unattempted = 0;
    const perQuestion = [];
    const subjectWise = {};
    const topicWise = {};

    questions.forEach((q, index) => {
        const response = responses[index];
        const result = evaluateQuestion(q, response);
        totalScore += result.score;
        maxScore += q.marks || 1;

        if (result.status === 'correct') correct++;
        else if (result.status === 'wrong') wrong++;
        else unattempted++;

        perQuestion.push({
            index,
            question: q,
            response,
            ...result,
        });

        // Subject-wise aggregation
        const subject = q.subject || 'General';
        if (!subjectWise[subject]) {
            subjectWise[subject] = { correct: 0, wrong: 0, unattempted: 0, total: 0, score: 0, maxScore: 0 };
        }
        subjectWise[subject].total++;
        subjectWise[subject].maxScore += q.marks || 1;
        subjectWise[subject].score += result.score;
        subjectWise[subject][result.status]++;

        // Topic-wise aggregation
        const topic = q.topic || 'General';
        const topicKey = `${subject} > ${topic}`;
        if (!topicWise[topicKey]) {
            topicWise[topicKey] = { correct: 0, wrong: 0, unattempted: 0, total: 0, score: 0, maxScore: 0, subject, topic };
        }
        topicWise[topicKey].total++;
        topicWise[topicKey].maxScore += q.marks || 1;
        topicWise[topicKey].score += result.score;
        topicWise[topicKey][result.status]++;
    });

    return {
        totalScore: Math.round(totalScore * 100) / 100,
        maxScore,
        correct,
        wrong,
        unattempted,
        totalQuestions: questions.length,
        accuracy: correct + wrong > 0 ? ((correct / (correct + wrong)) * 100).toFixed(1) : '0.0',
        percentage: maxScore > 0 ? ((totalScore / maxScore) * 100).toFixed(1) : '0.0',
        perQuestion,
        subjectWise,
        topicWise,
    };
}

/* ═══════════════════════════════════════════════════════════
   ARRAY UTILITIES
   ═══════════════════════════════════════════════════════════ */

/**
 * Fisher-Yates shuffle
 * @param {Array} arr - Array to shuffle (mutates in place)
 * @returns {Array} Shuffled array
 */
function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

/**
 * Generate a unique ID string
 * @returns {string}
 */
function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}

/* ═══════════════════════════════════════════════════════════
   FUNCTION UTILITIES
   ═══════════════════════════════════════════════════════════ */

/**
 * Debounce a function
 * @param {Function} fn
 * @param {number} ms - Delay in milliseconds
 * @returns {Function}
 */
function debounce(fn, ms) {
    let timer;
    return function (...args) {
        clearTimeout(timer);
        timer = setTimeout(() => fn.apply(this, args), ms);
    };
}

/**
 * Throttle a function
 * @param {Function} fn
 * @param {number} ms - Minimum interval
 * @returns {Function}
 */
function throttle(fn, ms) {
    let last = 0;
    return function (...args) {
        const now = Date.now();
        if (now - last >= ms) {
            last = now;
            return fn.apply(this, args);
        }
    };
}

/* ═══════════════════════════════════════════════════════════
   TOAST NOTIFICATION SYSTEM
   ═══════════════════════════════════════════════════════════ */

/**
 * Show a toast notification
 * @param {string} message - Toast message
 * @param {string} type - 'success' | 'error' | 'warning' | 'info'
 * @param {number} duration - Auto-dismiss in ms (default 3000)
 */
function showToast(message, type = 'info', duration = 3000) {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.className = 'toast-container';
        document.body.appendChild(container);
    }

    const icons = {
        success: '✓',
        error: '✕',
        warning: '⚠',
        info: 'ℹ',
    };

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
        <span class="toast-icon">${icons[type] || icons.info}</span>
        <span class="toast-message">${message}</span>
        <button class="toast-close" onclick="this.parentElement.remove()">×</button>
    `;

    container.appendChild(toast);

    // Trigger animation
    requestAnimationFrame(() => {
        toast.classList.add('show');
    });

    // Auto-dismiss
    if (duration > 0) {
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 300);
        }, duration);
    }
}

/* ═══════════════════════════════════════════════════════════
   NAVIGATION HELPERS
   ═══════════════════════════════════════════════════════════ */

/**
 * Get the current page name from URL
 * @returns {string} Page name (e.g., 'index', 'exam', 'results')
 */
function getCurrentPage() {
    const path = window.location.pathname;
    const filename = path.split('/').pop() || 'index.html';
    return filename.replace('.html', '');
}

/**
 * Generate the navigation bar HTML
 * @returns {string} HTML string for the navbar
 */
function generateNavbar() {
    const currentPage = getCurrentPage();
    
    const links = [
        { href: 'index.html', icon: '🏠', label: 'Dashboard', page: 'index' },
        { href: 'bank.html', icon: '📚', label: 'Question Bank', page: 'bank' },
        { href: 'import.html', icon: '📥', label: 'Import', page: 'import' },
        { href: 'history.html', icon: '📋', label: 'History', page: 'history' },
        { href: 'analytics.html', icon: '📊', label: 'Analytics', page: 'analytics' },
    ];

    const navLinks = links.map(link => `
        <a href="${link.href}" class="nav-link ${currentPage === link.page ? 'active' : ''}" id="nav-${link.page}">
            <span>${link.icon}</span>
            <span>${link.label}</span>
        </a>
    `).join('');

    return `
        <nav class="navbar" id="main-navbar">
            <a href="index.html" class="navbar-brand">
                <div class="logo">G</div>
                <span>GATE DA 2027</span>
            </a>
            <div class="navbar-nav" id="navbar-nav">
                ${navLinks}
            </div>
            <div class="navbar-actions">
                <button class="theme-toggle" id="theme-toggle" onclick="toggleTheme()" data-tooltip="Toggle Theme" aria-label="Toggle dark/light theme"></button>
                <button class="navbar-toggle" id="navbar-toggle" onclick="toggleMobileNav()" aria-label="Toggle navigation">☰</button>
            </div>
        </nav>
    `;
}

/**
 * Initialize the navbar on a page
 */
function initNavbar() {
    const navPlaceholder = document.getElementById('navbar-placeholder');
    if (navPlaceholder) {
        navPlaceholder.innerHTML = generateNavbar();
    }
}

/**
 * Toggle mobile navigation
 */
function toggleMobileNav() {
    const nav = document.getElementById('navbar-nav');
    if (nav) nav.classList.toggle('open');
}

/* ═══════════════════════════════════════════════════════════
   PRE-TEST MODAL
   ═══════════════════════════════════════════════════════════ */

/**
 * Show pre-test information modal before starting a test
 * @param {string} type - 'bank' or 'custom'
 * @param {Object|number} data - bankId if type is 'bank', or testConfig if type is 'custom'
 */
async function showPreTestModal(type, data) {
    await ensureDB();
    let testConfig;
    let title = '';
    let qCount = 0;
    let duration = 0;
    let totalMarks = 0;
    let startFn = null;

    if (type === 'bank') {
        const bank = await dbGet('questionBanks', data);
        const questions = await dbGetByIndex('questions', 'bankId', data);
        if (!bank || !questions) {
            showToast('Failed to load test info', 'error');
            return;
        }
        title = bank.name;
        qCount = questions.length;
        duration = bank.duration || 180;
        totalMarks = bank.totalMarks || questions.reduce((s,q) => s + (q.marks||1), 0);
        startFn = () => window.location.href = `exam.html?bankId=${data}`;
    } else if (type === 'custom') {
        testConfig = data;
        title = testConfig.testName;
        qCount = testConfig.questions.length;
        duration = testConfig.duration;
        totalMarks = testConfig.questions.reduce((s,q) => s + (q.marks||1), 0);
        startFn = () => {
            sessionStorage.setItem('customTestData', JSON.stringify(testConfig));
            window.location.href = 'exam.html?custom=1';
        };
    }
    
    // Fetch previous attempts
    const attempts = await dbGetByIndex('testAttempts', 'testName', title);
    let historyHtml = '';
    
    if (attempts && attempts.length > 0) {
        const bestAttempt = attempts.reduce((best, curr) => 
            (curr.results?.totalScore || 0) > (best.results?.totalScore || 0) ? curr : best
        , attempts[0]);
        const lastAttempt = attempts.sort((a,b) => b.date - a.date)[0];
        
        historyHtml = `
            <div class="alert mb-4" style="background: var(--bg-tertiary); border: 1px solid var(--border-secondary); padding: var(--sp-3);">
                <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: var(--sp-2);">
                    <div style="display: flex; align-items: center; gap: var(--sp-2);">
                        <span class="icon" style="color: var(--warning);">🕒</span>
                        <strong>Previous Attempts: ${attempts.length}</strong>
                    </div>
                    <div>
                        <span class="badge badge-success">Best Score: ${bestAttempt.results?.totalScore || 0} / ${bestAttempt.results?.maxScore || 0}</span>
                    </div>
                </div>
                <div class="text-sm mt-2 text-tertiary">
                    Last attempt: ${formatDate(lastAttempt.date)}
                </div>
            </div>
        `;
    }
    
    const modalHtml = `
        <div class="modal-overlay active animate-fade-in" id="pre-test-modal" style="z-index: 1000;">
            <div class="modal animate-fade-in-down" style="max-width: 600px;">
                <div class="modal-header">
                    <h3 class="modal-title">📝 Test Information</h3>
                    <button class="modal-close" onclick="document.getElementById('pre-test-modal').remove()">×</button>
                </div>
                <div class="modal-body" style="padding: var(--sp-6);">
                    <h2 class="mb-6 text-center" style="color: var(--primary); font-size: var(--fs-xl);">${title}</h2>
                    ${historyHtml}
                    <div class="grid-3 gap-4 mb-6">
                        <div class="stat-card" style="padding: var(--sp-3); text-align: center; border-color: var(--border-secondary); background: var(--bg-tertiary);">
                            <div class="text-sm text-tertiary">Questions</div>
                            <div class="text-xl font-bold" style="color: var(--info)">${qCount}</div>
                        </div>
                        <div class="stat-card" style="padding: var(--sp-3); text-align: center; border-color: var(--border-secondary); background: var(--bg-tertiary);">
                            <div class="text-sm text-tertiary">Duration</div>
                            <div class="text-xl font-bold" style="color: var(--warning)">${duration} mins</div>
                        </div>
                        <div class="stat-card" style="padding: var(--sp-3); text-align: center; border-color: var(--border-secondary); background: var(--bg-tertiary);">
                            <div class="text-sm text-tertiary">Total Marks</div>
                            <div class="text-xl font-bold" style="color: var(--success)">${totalMarks}</div>
                        </div>
                    </div>
                    <div class="alert alert-info">
                        <strong>General Instructions:</strong>
                        <ul class="mt-2 text-sm" style="list-style: disc; margin-left: var(--sp-5); gap: var(--sp-2); display: flex; flex-direction: column;">
                            <li>The countdown timer in the top right corner will display the remaining time available for you to complete the examination.</li>
                            <li>When the timer reaches zero, the examination will end by itself. You will not be required to end or submit your examination.</li>
                            <li>Click on <strong>Save & Next</strong> to save your answer for the current question and then go to the next question.</li>
                            <li>Do not refresh the page or navigate away during the exam.</li>
                        </ul>
                    </div>
                </div>
                <div class="modal-footer" style="justify-content: center; gap: var(--sp-4); padding: var(--sp-4);">
                    <button class="btn btn-secondary" onclick="document.getElementById('pre-test-modal').remove()">Cancel</button>
                    <button class="btn btn-primary" id="btn-confirm-proceed">Confirm & Proceed ▶</button>
                </div>
            </div>
        </div>
    `;

    const existing = document.getElementById('pre-test-modal');
    if (existing) existing.remove();

    document.body.insertAdjacentHTML('beforeend', modalHtml);
    document.getElementById('btn-confirm-proceed').onclick = () => {
        document.getElementById('pre-test-modal').remove();
        startFn();
    };
}

/* ═══════════════════════════════════════════════════════════
   PWA SERVICE WORKER REGISTRATION
   ═══════════════════════════════════════════════════════════ */

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js')
            .then(reg => console.log('Service Worker registered', reg))
            .catch(err => console.error('Service Worker registration failed', err));
    });
}

/* ═══════════════════════════════════════════════════════════
   KEYBOARD SHORTCUTS MANAGER
   ═══════════════════════════════════════════════════════════ */

const shortcutRegistry = {};

/**
 * Register a keyboard shortcut
 * @param {string} key - Key identifier (e.g., 'ArrowLeft', 'm', '1')
 * @param {Function} handler - Handler function
 * @param {string} description - Human-readable description
 */
function registerShortcut(key, handler, description = '') {
    shortcutRegistry[key.toLowerCase()] = { handler, description };
}

/**
 * Remove a keyboard shortcut
 * @param {string} key
 */
function unregisterShortcut(key) {
    delete shortcutRegistry[key.toLowerCase()];
}

/**
 * Initialize keyboard shortcut listener
 */
function initShortcuts() {
    document.addEventListener('keydown', (e) => {
        // Don't trigger shortcuts when typing in inputs
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') {
            return;
        }

        const key = e.key.toLowerCase();
        if (shortcutRegistry[key]) {
            e.preventDefault();
            shortcutRegistry[key].handler(e);
        }
    });
}

/* ═══════════════════════════════════════════════════════════
   FULLSCREEN API HELPER
   ═══════════════════════════════════════════════════════════ */

/**
 * Toggle fullscreen mode
 */
function toggleFullscreen() {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(err => {
            console.warn('Fullscreen request failed:', err);
        });
    } else {
        document.exitFullscreen();
    }
}

/**
 * Check if currently in fullscreen
 * @returns {boolean}
 */
function isFullscreen() {
    return !!document.fullscreenElement;
}

/* ═══════════════════════════════════════════════════════════
   HASH UTILITY (for duplicate detection)
   ═══════════════════════════════════════════════════════════ */

/**
 * Simple string hash for duplicate detection
 * @param {string} str
 * @returns {string} Hash string
 */
function simpleHash(str) {
    let hash = 0;
    const normalized = str.toLowerCase().replace(/\s+/g, ' ').trim();
    for (let i = 0; i < normalized.length; i++) {
        const char = normalized.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash; // Convert to 32-bit integer
    }
    return Math.abs(hash).toString(36);
}

/* ═══════════════════════════════════════════════════════════
   SUBJECTS LIST
   ═══════════════════════════════════════════════════════════ */

const GATE_SUBJECTS = [
    'Engineering Mathematics',
    'Probability & Statistics',
    'Linear Algebra',
    'Calculus',
    'Programming',
    'Data Structures',
    'Algorithms',
    'DBMS',
    'Machine Learning',
    'Artificial Intelligence',
    'Data Science',
    'Aptitude',
];
