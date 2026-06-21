/* ═══════════════════════════════════════════════════════════
   GATE DA 2027 Mock Test — Results & Review Module
   Score display, question-by-question review with explanations
   ═══════════════════════════════════════════════════════════ */

let currentAttempt = null;
let reviewFilter = 'all'; // all | correct | wrong | unattempted | marked
let reviewSubjectFilter = 'all';

/**
 * Initialize the results page
 */
async function initResultsPage() {
    await ensureDB();
    initNavbar();
    initShortcuts();

    const urlParams = new URLSearchParams(window.location.search);
    const attemptId = parseInt(urlParams.get('attemptId'));

    if (!attemptId) {
        window.location.href = 'history.html';
        return;
    }

    currentAttempt = await dbGet('testAttempts', attemptId);
    if (!currentAttempt) {
        showToast('Test attempt not found', 'error');
        window.location.href = 'history.html';
        return;
    }

    renderResultsSummary();
    renderSubjectBreakdown();
    renderReviewSection();
}

/* ═══════════════════════════════════════════════════════════
   RESULTS SUMMARY
   ═══════════════════════════════════════════════════════════ */

function renderResultsSummary() {
    const r = currentAttempt.results;
    const container = document.getElementById('results-summary');

    const scorePercent = r.maxScore > 0 ? (r.totalScore / r.maxScore) * 100 : 0;
    const scoreColor = scorePercent >= 60 ? 'var(--success)' : scorePercent >= 40 ? 'var(--warning)' : 'var(--danger)';

    container.innerHTML = `
        <div class="results-header animate-fade-in-up">
            <h2>${currentAttempt.testName}</h2>
            <p class="text-secondary">${formatDate(currentAttempt.date)}</p>
        </div>

        <div class="results-score-card animate-fade-in-up delay-1">
            <div class="score-circle">
                <svg viewBox="0 0 120 120" class="score-ring">
                    <circle cx="60" cy="60" r="52" fill="none" stroke="var(--bg-tertiary)" stroke-width="8"/>
                    <circle cx="60" cy="60" r="52" fill="none" stroke="${scoreColor}" stroke-width="8"
                            stroke-dasharray="${2 * Math.PI * 52}"
                            stroke-dashoffset="${2 * Math.PI * 52 * (1 - Math.max(0, scorePercent) / 100)}"
                            stroke-linecap="round"
                            transform="rotate(-90 60 60)"
                            class="score-ring-fill"/>
                </svg>
                <div class="score-text">
                    <span class="score-value" style="color: ${scoreColor}">${r.totalScore}</span>
                    <span class="score-max">/ ${r.maxScore}</span>
                </div>
            </div>
        </div>

        <div class="results-stats grid-4 animate-fade-in-up delay-2">
            <div class="stat-card">
                <div class="stat-icon" style="background: var(--success-bg); color: var(--success);">✓</div>
                <div class="stat-value">${r.correct}</div>
                <div class="stat-label">Correct</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon" style="background: var(--danger-bg); color: var(--danger);">✕</div>
                <div class="stat-value">${r.wrong}</div>
                <div class="stat-label">Wrong</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon" style="background: rgba(100,116,139,0.12); color: var(--text-tertiary);">—</div>
                <div class="stat-value">${r.unattempted}</div>
                <div class="stat-label">Unattempted</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon" style="background: var(--info-bg); color: var(--info);">%</div>
                <div class="stat-value">${r.accuracy}%</div>
                <div class="stat-label">Accuracy</div>
            </div>
        </div>

        <div class="results-time-bar animate-fade-in-up delay-3">
            <div class="flex justify-between items-center">
                <span class="text-secondary">⏱ Time Taken: <strong>${formatTime(currentAttempt.timeTaken)}</strong></span>
                <span class="text-secondary">Total Duration: ${formatTime(currentAttempt.duration)}</span>
            </div>
            <div class="progress-bar mt-2">
                <div class="progress-fill" style="width: ${(currentAttempt.timeTaken / currentAttempt.duration) * 100}%"></div>
            </div>
        </div>
        
        <div class="mt-6 flex justify-center animate-fade-in-up delay-4" style="margin-top: var(--sp-6); margin-bottom: var(--sp-4);">
            <button class="btn btn-primary btn-lg" onclick="window.location.href='exam.html?reviewAttempt=${currentAttempt.id}'">
                ▶ Interactive Exam Review
            </button>
        </div>
    `;
}

/* ═══════════════════════════════════════════════════════════
   SUBJECT BREAKDOWN
   ═══════════════════════════════════════════════════════════ */

function renderSubjectBreakdown() {
    const r = currentAttempt.results;
    const container = document.getElementById('subject-breakdown');

    const subjects = Object.entries(r.subjectWise || {});
    if (subjects.length === 0) {
        container.innerHTML = '';
        return;
    }

    container.innerHTML = `
        <h3 class="section-title mt-8 mb-4">📊 Subject-wise Breakdown</h3>
        <div class="table-container animate-fade-in-up">
            <table>
                <thead>
                    <tr>
                        <th>Subject</th>
                        <th>Questions</th>
                        <th>Correct</th>
                        <th>Wrong</th>
                        <th>Score</th>
                        <th>Accuracy</th>
                    </tr>
                </thead>
                <tbody>
                    ${subjects.map(([subject, data]) => {
                        const acc = data.correct + data.wrong > 0 
                            ? ((data.correct / (data.correct + data.wrong)) * 100).toFixed(1) 
                            : '0.0';
                        return `
                            <tr>
                                <td><strong>${subject}</strong></td>
                                <td>${data.total}</td>
                                <td style="color: var(--success)">${data.correct}</td>
                                <td style="color: var(--danger)">${data.wrong}</td>
                                <td class="font-semibold">${data.score.toFixed(2)}/${data.maxScore}</td>
                                <td>
                                    <div class="flex items-center gap-2">
                                        <div class="progress-bar" style="width: 60px; height: 6px;">
                                            <div class="progress-fill" style="width: ${acc}%"></div>
                                        </div>
                                        <span>${acc}%</span>
                                    </div>
                                </td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>
        </div>
    `;
}

/* ═══════════════════════════════════════════════════════════
   REVIEW MODE
   ═══════════════════════════════════════════════════════════ */

function renderReviewSection() {
    const container = document.getElementById('review-section');
    const r = currentAttempt.results;
    const perQuestion = r.perQuestion || [];

    // Get unique subjects
    const subjects = [...new Set(currentAttempt.questions.map(q => q.subject || 'General'))];

    container.innerHTML = `
        <div class="section-header mt-8">
            <h3 class="section-title">📝 Question Review</h3>
        </div>
        
        <div class="review-filters flex gap-2 flex-wrap mb-6">
            <button class="chip ${reviewFilter === 'all' ? 'active' : ''}" onclick="setReviewFilter('all')">All (${perQuestion.length})</button>
            <button class="chip ${reviewFilter === 'correct' ? 'active' : ''}" onclick="setReviewFilter('correct')">✓ Correct (${r.correct})</button>
            <button class="chip ${reviewFilter === 'wrong' ? 'active' : ''}" onclick="setReviewFilter('wrong')">✕ Wrong (${r.wrong})</button>
            <button class="chip ${reviewFilter === 'unattempted' ? 'active' : ''}" onclick="setReviewFilter('unattempted')">— Unattempted (${r.unattempted})</button>
            
            <select class="form-select" style="width: auto; padding: 4px 30px 4px 12px; font-size: var(--fs-xs);" 
                    onchange="setReviewSubjectFilter(this.value)" id="review-subject-filter">
                <option value="all">All Subjects</option>
                ${subjects.map(s => `<option value="${s}" ${reviewSubjectFilter === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
        </div>

        <div class="review-questions" id="review-questions"></div>
    `;

    renderReviewQuestions();
}

function setReviewFilter(filter) {
    reviewFilter = filter;
    renderReviewSection();
}

function setReviewSubjectFilter(subject) {
    reviewSubjectFilter = subject;
    renderReviewQuestions();
}

function renderReviewQuestions() {
    const container = document.getElementById('review-questions');
    const perQuestion = currentAttempt.results.perQuestion || [];

    let filtered = perQuestion;

    // Apply status filter
    if (reviewFilter !== 'all') {
        filtered = filtered.filter(q => q.status === reviewFilter);
    }

    // Apply subject filter
    if (reviewSubjectFilter !== 'all') {
        filtered = filtered.filter(q => (q.question.subject || 'General') === reviewSubjectFilter);
    }

    if (filtered.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">🔍</div>
                <div class="empty-title">No questions match this filter</div>
            </div>
        `;
        return;
    }

    container.innerHTML = filtered.map(item => {
        const q = item.question;
        const type = (q.type || 'MCQ').toUpperCase();
        const statusClass = item.status === 'correct' ? 'review-correct' : item.status === 'wrong' ? 'review-wrong' : 'review-unattempted';
        const statusIcon = item.status === 'correct' ? '✓' : item.status === 'wrong' ? '✕' : '—';
        const scoreText = item.score > 0 ? `+${item.score}` : item.score < 0 ? `${item.score.toFixed(2)}` : '0';

        let optionsHtml = '';
        if (type === 'MCQ' || type === 'MSQ') {
            const correctAnswers = Array.isArray(q.answer) ? q.answer : [q.answer];
            const userAnswers = Array.isArray(item.response) ? item.response : (item.response ? [item.response] : []);

            optionsHtml = (q.options || []).map((opt, oi) => {
                const letter = String.fromCharCode(65 + oi);
                const isCorrect = correctAnswers.includes(opt);
                const isSelected = userAnswers.includes(opt);
                let optionClass = '';
                if (isCorrect && isSelected) optionClass = 'option-correct-selected';
                else if (isCorrect) optionClass = 'option-correct';
                else if (isSelected) optionClass = 'option-wrong-selected';

                return `
                    <div class="review-option ${optionClass}">
                        <span class="option-letter">${letter}</span>
                        <span class="option-text">${opt}</span>
                        ${isCorrect ? '<span class="option-badge correct-badge">✓ Correct</span>' : ''}
                        ${isSelected && !isCorrect ? '<span class="option-badge wrong-badge">✕ Your Answer</span>' : ''}
                        ${isSelected && isCorrect ? '<span class="option-badge correct-badge">✓ Your Answer</span>' : ''}
                    </div>
                `;
            }).join('');
        } else if (type === 'NAT') {
            const correctAnswer = q.answer;
            const userAnswer = item.response;
            optionsHtml = `
                <div class="nat-review">
                    <div class="nat-review-row">
                        <span class="text-secondary">Your Answer:</span>
                        <span class="font-semibold ${item.status === 'correct' ? 'text-success' : item.status === 'wrong' ? 'text-danger' : 'text-tertiary'}">
                            ${userAnswer !== null && userAnswer !== undefined && userAnswer !== '' ? userAnswer : 'Not Answered'}
                        </span>
                    </div>
                    <div class="nat-review-row">
                        <span class="text-secondary">Correct Answer:</span>
                        <span class="font-semibold text-success">${correctAnswer}</span>
                    </div>
                </div>
            `;
        }

        return `
            <div class="review-card ${statusClass} animate-fade-in-up" id="review-q-${item.index}">
                <div class="review-card-header">
                    <div class="flex items-center gap-3">
                        <span class="review-status-icon">${statusIcon}</span>
                        <span class="font-semibold">Q${item.index + 1}</span>
                        <span class="badge badge-${type === 'MCQ' ? 'primary' : type === 'MSQ' ? 'info' : 'warning'}">${type}</span>
                        <span class="chip">${q.subject || 'General'}</span>
                    </div>
                    <span class="review-score ${item.score > 0 ? 'text-success' : item.score < 0 ? 'text-danger' : 'text-tertiary'}">${scoreText}</span>
                </div>
                <div class="review-question-text">${q.question}</div>
                ${q.image ? `<img src="${q.image}" alt="Question image" class="question-image">` : ''}
                <div class="review-options mt-4">${optionsHtml}</div>
                ${q.explanation ? `
                    <details class="review-explanation mt-4">
                        <summary>💡 Explanation</summary>
                        <div class="explanation-text">${q.explanation}</div>
                    </details>
                ` : ''}
            </div>
        `;
    }).join('');
}

/* ═══════════════════════════════════════════════════════════
   PAGE INIT
   ═══════════════════════════════════════════════════════════ */

document.addEventListener('DOMContentLoaded', initResultsPage);
