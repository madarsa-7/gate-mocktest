/* ═══════════════════════════════════════════════════════════
   GATE DA 2027 Mock Test — Dashboard Controller
   Home page: stats, quick actions, test generation modal
   ═══════════════════════════════════════════════════════════ */

/**
 * Initialize the dashboard
 */
async function initDashboard() {
    await ensureDB();
    initNavbar();
    initShortcuts();

    // Check for unfinished test
    const recovery = checkRecovery();
    if (recovery) {
        renderRecoveryBanner(recovery);
    }

    await renderDashboardStats();
    await renderQuestionBankOverview();
    await renderRecentTests();
    await renderQuickTestModal();
}

/* ═══════════════════════════════════════════════════════════
   RECOVERY BANNER
   ═══════════════════════════════════════════════════════════ */

function renderRecoveryBanner(recovery) {
    const banner = document.getElementById('recovery-banner');
    if (!banner) return;

    banner.innerHTML = `
        <div class="recovery-banner animate-fade-in-down" style="${recovery.paused ? 'border-left-color: var(--primary);' : ''}">
            <div class="recovery-banner-content">
                <span class="recovery-banner-icon">${recovery.paused ? '⏸️' : '⚠️'}</span>
                <div>
                    <strong>${recovery.paused ? 'Paused test:' : 'Unfinished test found:'}</strong> "${recovery.testName}"
                    <span class="text-sm text-tertiary ml-2">${recovery.questionsAnswered}/${recovery.totalQuestions} answered · ${formatTime(recovery.timeRemaining)} remaining</span>
                </div>
            </div>
            <div class="flex gap-2">
                <a href="exam.html" class="btn btn-sm btn-primary">▶ Resume</a>
                <button class="btn btn-sm btn-ghost" onclick="discardRecovery()">Discard</button>
            </div>
        </div>
    `;
    banner.classList.remove('hidden');
}

function discardRecovery() {
    clearTestState();
    document.getElementById('recovery-banner').classList.add('hidden');
    showToast('Saved test discarded', 'info');
}

/* ═══════════════════════════════════════════════════════════
   DASHBOARD STATS
   ═══════════════════════════════════════════════════════════ */

async function renderDashboardStats() {
    const container = document.getElementById('dashboard-stats');
    if (!container) return;

    const attempts = await dbGetAll('testAttempts');
    const questions = await dbGetAll('questions');
    const banks = await dbGetAll('questionBanks');

    const totalTests = attempts.length;
    const avgScore = totalTests > 0 
        ? (attempts.reduce((s, a) => s + a.results.totalScore, 0) / totalTests).toFixed(1)
        : '0';
    const bestScore = totalTests > 0 
        ? Math.max(...attempts.map(a => a.results.totalScore)).toFixed(1) 
        : '0';
    const avgAccuracy = totalTests > 0
        ? (attempts.reduce((s, a) => s + parseFloat(a.results.accuracy), 0) / totalTests).toFixed(1)
        : '0';

    container.innerHTML = `
        <div class="stat-card animate-fade-in-up delay-1">
            <div class="stat-icon" style="background: var(--primary-glow); color: var(--primary);">📚</div>
            <div class="stat-value">${questions.length}</div>
            <div class="stat-label">Questions in Bank</div>
        </div>
        <div class="stat-card animate-fade-in-up delay-2">
            <div class="stat-icon" style="background: var(--success-bg); color: var(--success);">📝</div>
            <div class="stat-value">${totalTests}</div>
            <div class="stat-label">Tests Attempted</div>
        </div>
        <div class="stat-card animate-fade-in-up delay-3">
            <div class="stat-icon" style="background: var(--info-bg); color: var(--info);">⭐</div>
            <div class="stat-value">${bestScore}</div>
            <div class="stat-label">Best Score</div>
        </div>
        <div class="stat-card animate-fade-in-up delay-4">
            <div class="stat-icon" style="background: var(--warning-bg); color: var(--warning);">🎯</div>
            <div class="stat-value">${avgAccuracy}%</div>
            <div class="stat-label">Avg Accuracy</div>
        </div>
    `;
}

/* ═══════════════════════════════════════════════════════════
   QUESTION BANK OVERVIEW
   ═══════════════════════════════════════════════════════════ */

async function renderQuestionBankOverview() {
    const container = document.getElementById('bank-overview');
    if (!container) return;

    const subjectStats = await getSubjectAndTopicStats();
    const subjects = Object.entries(subjectStats).sort((a, b) => b[1].count - a[1].count).slice(0, 5); // Show top 5

    if (subjects.length === 0) {
        container.innerHTML = `
            <div class="empty-state" style="padding: var(--sp-8);">
                <div class="empty-icon">📦</div>
                <div class="empty-title">No Questions Yet</div>
                <div class="empty-text">Import your first question bank to get started</div>
                <a href="import.html" class="btn btn-primary mt-4">📥 Import Questions</a>
            </div>
        `;
        return;
    }

    container.innerHTML = `
        <div class="subject-grid">
            ${subjects.map(([subject, data]) => {
                const numTopics = Object.keys(data.topics).length;
                return `
                <div class="subject-card" onclick="window.location.href='bank.html'" style="display: flex; flex-direction: column; gap: 4px; align-items: flex-start; padding: var(--sp-4);">
                    <div class="text-sm font-bold" style="color: var(--text-primary); margin-bottom: 4px;">${subject}</div>
                    <div style="display: flex; gap: var(--sp-2);">
                        <span class="badge badge-primary">${data.count} Q</span>
                        <span class="badge badge-info">${numTopics} Topics</span>
                    </div>
                </div>
                `;
            }).join('')}
            <div class="subject-card" onclick="window.location.href='bank.html'" style="display: flex; justify-content: center; align-items: center; background: var(--bg-primary); border-style: dashed;">
                <div class="text-sm font-medium" style="color: var(--primary);">View All Subjects →</div>
            </div>
        </div>
    `;
}



/* ═══════════════════════════════════════════════════════════
   RECENT TESTS
   ═══════════════════════════════════════════════════════════ */

async function renderRecentTests() {
    const container = document.getElementById('recent-tests');
    if (!container) return;

    const attempts = await dbGetAll('testAttempts');
    const recent = attempts.sort((a, b) => b.date - a.date).slice(0, 5);

    if (recent.length === 0) {
        container.innerHTML = `
            <div class="empty-state" style="padding: var(--sp-6);">
                <div class="empty-icon">📋</div>
                <div class="empty-title">No Tests Yet</div>
                <div class="empty-text">Your recent test results will appear here</div>
            </div>
        `;
        return;
    }

    container.innerHTML = recent.map(attempt => {
        const r = attempt.results;
        const scorePercent = r.maxScore > 0 ? (r.totalScore / r.maxScore * 100) : 0;
        const scoreColor = scorePercent >= 60 ? 'var(--success)' : scorePercent >= 40 ? 'var(--warning)' : 'var(--danger)';

        return `
            <a href="results.html?attemptId=${attempt.id}" class="recent-test-item">
                <div class="recent-test-info">
                    <span class="font-medium">${attempt.testName}</span>
                    <span class="text-xs text-tertiary">${formatDate(attempt.date)}</span>
                </div>
                <div class="recent-test-score" style="color: ${scoreColor}">
                    ${r.totalScore}/${r.maxScore}
                    <span class="text-xs ml-1">(${r.accuracy}%)</span>
                </div>
            </a>
        `;
    }).join('');
}

/* ═══════════════════════════════════════════════════════════
   QUICK TEST GENERATION MODAL
   ═══════════════════════════════════════════════════════════ */

async function renderQuickTestModal() {
    const subjectStats = await getSubjectStats();
    const subjects = Object.keys(subjectStats);
    const totalQuestions = Object.values(subjectStats).reduce((s, v) => s + v, 0);

    const modal = document.getElementById('quick-test-modal');
    if (!modal) return;

    document.getElementById('quick-test-form').innerHTML = `
        <div class="form-group">
            <label class="form-label">Test Name</label>
            <input type="text" class="form-input" id="qt-name" placeholder="My Custom Test" value="Custom Test — ${formatShortDate(Date.now())}">
        </div>
        <div class="form-group">
            <label class="form-label">Number of Questions (max: ${totalQuestions})</label>
            <input type="number" class="form-input" id="qt-count" min="1" max="${totalQuestions}" value="${Math.min(30, totalQuestions)}">
        </div>
        <div class="form-group">
            <label class="form-label">Duration (minutes)</label>
            <input type="number" class="form-input" id="qt-duration" min="10" max="360" value="180">
        </div>
        <div class="form-group">
            <label class="form-label">Filter by Subjects</label>
            <div class="subject-filter-grid">
                ${subjects.map(s => `
                    <label class="form-check">
                        <input type="checkbox" name="qt-subjects" value="${s}" checked>
                        <span class="form-check-label">${s} (${subjectStats[s]})</span>
                    </label>
                `).join('')}
            </div>
        </div>
    `;
}

function openQuickTestModal() {
    document.getElementById('quick-test-modal').classList.add('active');
}

function closeQuickTestModal() {
    document.getElementById('quick-test-modal').classList.remove('active');
}

async function startQuickTest() {
    const name = document.getElementById('qt-name').value || 'Custom Test';
    const count = parseInt(document.getElementById('qt-count').value) || 30;
    const duration = parseInt(document.getElementById('qt-duration').value) || 180;

    const checkedSubjects = Array.from(document.querySelectorAll('input[name="qt-subjects"]:checked'))
        .map(cb => cb.value);

    try {
        const testConfig = await generateRandomTest({
            testName: name,
            totalQuestions: count,
            duration,
            subjects: checkedSubjects,
        });

        closeQuickTestModal();
        showPreTestModal('custom', testConfig);
    } catch (err) {
        showToast(err.message, 'error');
    }
}

/* ═══════════════════════════════════════════════════════════
   PAGE INIT
   ═══════════════════════════════════════════════════════════ */

document.addEventListener('DOMContentLoaded', initDashboard);
