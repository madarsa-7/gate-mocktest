/* ═══════════════════════════════════════════════════════════
   GATE DA 2027 Mock Test — Test History Module
   Lists, filters, and manages past test attempts
   ═══════════════════════════════════════════════════════════ */

let allAttempts = [];
let sortField = 'date';
let sortDirection = 'desc';

/**
 * Initialize the history page
 */
async function initHistoryPage() {
    await ensureDB();
    initNavbar();
    initShortcuts();
    await loadHistory();
}

/**
 * Load all test attempts from IndexedDB
 */
async function loadHistory() {
    allAttempts = await dbGetAll('testAttempts');
    renderHistory();
}

/**
 * Render the history page
 */
function renderHistory() {
    const container = document.getElementById('history-container');

    if (allAttempts.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">📋</div>
                <div class="empty-title">No Test History</div>
                <div class="empty-text">Complete a mock test to see your results here</div>
                <a href="import.html" class="btn btn-primary mt-4">📥 Import Questions</a>
            </div>
        `;
        return;
    }

    // Sort attempts
    const sorted = [...allAttempts].sort((a, b) => {
        let aVal, bVal;
        switch (sortField) {
            case 'date': aVal = a.date; bVal = b.date; break;
            case 'score': aVal = a.results.totalScore; bVal = b.results.totalScore; break;
            case 'accuracy': aVal = parseFloat(a.results.accuracy); bVal = parseFloat(b.results.accuracy); break;
            case 'name': aVal = a.testName.toLowerCase(); bVal = b.testName.toLowerCase(); break;
            default: aVal = a.date; bVal = b.date;
        }
        if (sortDirection === 'asc') return aVal > bVal ? 1 : -1;
        return aVal < bVal ? 1 : -1;
    });

    // Summary stats
    const avgScore = allAttempts.reduce((sum, a) => sum + a.results.totalScore, 0) / allAttempts.length;
    const bestScore = Math.max(...allAttempts.map(a => a.results.totalScore));
    const avgAccuracy = allAttempts.reduce((sum, a) => sum + parseFloat(a.results.accuracy), 0) / allAttempts.length;

    container.innerHTML = `
        <div class="history-summary grid-4 mb-8 animate-fade-in-up">
            <div class="stat-card">
                <div class="stat-icon" style="background: var(--primary-glow); color: var(--primary);">📝</div>
                <div class="stat-value">${allAttempts.length}</div>
                <div class="stat-label">Total Tests</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon" style="background: var(--success-bg); color: var(--success);">⭐</div>
                <div class="stat-value">${bestScore.toFixed(1)}</div>
                <div class="stat-label">Best Score</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon" style="background: var(--info-bg); color: var(--info);">📊</div>
                <div class="stat-value">${avgScore.toFixed(1)}</div>
                <div class="stat-label">Avg Score</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon" style="background: var(--warning-bg); color: var(--warning);">🎯</div>
                <div class="stat-value">${avgAccuracy.toFixed(1)}%</div>
                <div class="stat-label">Avg Accuracy</div>
            </div>
        </div>

        <div class="history-controls flex justify-between items-center mb-4 animate-fade-in-up delay-1">
            <h3 class="section-title">📋 My Previous Tests</h3>
            <div class="flex gap-2 items-center">
                <select class="form-select" style="width: auto; padding: 6px 30px 6px 12px; font-size: var(--fs-sm);" 
                        onchange="changeSortField(this.value)" id="sort-field">
                    <option value="date" ${sortField === 'date' ? 'selected' : ''}>Sort by Date</option>
                    <option value="score" ${sortField === 'score' ? 'selected' : ''}>Sort by Score</option>
                    <option value="accuracy" ${sortField === 'accuracy' ? 'selected' : ''}>Sort by Accuracy</option>
                    <option value="name" ${sortField === 'name' ? 'selected' : ''}>Sort by Name</option>
                </select>
                <button class="btn btn-sm btn-ghost" onclick="toggleSortDirection()" data-tooltip="${sortDirection === 'desc' ? 'Descending' : 'Ascending'}">
                    ${sortDirection === 'desc' ? '↓' : '↑'}
                </button>
                <button class="btn btn-sm btn-secondary" onclick="exportHistory()" data-tooltip="Export History">📤</button>
            </div>
        </div>

        <div class="history-list animate-fade-in-up delay-2">
            ${sorted.map(attempt => {
                const r = attempt.results;
                const scorePercent = r.maxScore > 0 ? (r.totalScore / r.maxScore * 100) : 0;
                const scoreColor = scorePercent >= 60 ? 'var(--success)' : scorePercent >= 40 ? 'var(--warning)' : 'var(--danger)';

                return `
                    <div class="history-card card" id="history-${attempt.id}">
                        <div class="history-card-main">
                            <div class="history-card-info">
                                <h4 class="history-test-name">${attempt.testName}</h4>
                                <p class="text-sm text-tertiary">${formatDate(attempt.date)}</p>
                            </div>
                            <div class="history-card-scores">
                                <div class="history-score" style="color: ${scoreColor}">
                                    <span class="text-mono font-bold">${r.totalScore}</span>
                                    <span class="text-tertiary text-sm">/ ${r.maxScore}</span>
                                </div>
                                <div class="history-meta flex gap-3">
                                    <span class="text-sm"><span class="text-success">✓${r.correct}</span></span>
                                    <span class="text-sm"><span class="text-danger">✕${r.wrong}</span></span>
                                    <span class="text-sm text-tertiary">—${r.unattempted}</span>
                                    <span class="text-sm">🎯 ${r.accuracy}%</span>
                                    <span class="text-sm">⏱ ${formatTime(attempt.timeTaken)}</span>
                                </div>
                            </div>
                        </div>
                        <div class="history-card-actions">
                            <a href="results.html?attemptId=${attempt.id}" class="btn btn-sm btn-primary">📊 Results</a>
                            <a href="results.html?attemptId=${attempt.id}#review" class="btn btn-sm btn-secondary">📝 Review</a>
                            <button class="btn btn-sm btn-danger" onclick="confirmDeleteAttempt(${attempt.id}, '${attempt.testName.replace(/'/g, "\\'")}')">🗑</button>
                        </div>
                    </div>
                `;
            }).join('')}
        </div>
    `;
}

function changeSortField(field) {
    sortField = field;
    renderHistory();
}

function toggleSortDirection() {
    sortDirection = sortDirection === 'desc' ? 'asc' : 'desc';
    renderHistory();
}

async function confirmDeleteAttempt(id, name) {
    if (!confirm(`Delete "${name}" attempt? This cannot be undone.`)) return;

    try {
        await dbDelete('testAttempts', id);
        showToast('Attempt deleted', 'success');
        await loadHistory();
    } catch (err) {
        showToast('Failed to delete: ' + err.message, 'error');
    }
}

/**
 * Export all history as JSON
 */
function exportHistory() {
    const data = allAttempts.map(a => ({
        testName: a.testName,
        date: new Date(a.date).toISOString(),
        score: a.results.totalScore,
        maxScore: a.results.maxScore,
        correct: a.results.correct,
        wrong: a.results.wrong,
        unattempted: a.results.unattempted,
        accuracy: a.results.accuracy,
        timeTaken: a.timeTaken,
    }));

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gate-da-history-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('History exported!', 'success');
}

/* ═══════════════════════════════════════════════════════════
   PAGE INIT
   ═══════════════════════════════════════════════════════════ */

document.addEventListener('DOMContentLoaded', initHistoryPage);
