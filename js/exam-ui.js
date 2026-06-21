/* ═══════════════════════════════════════════════════════════
   GATE DA 2027 Mock Test — Exam UI
   Renders the GATE CBT interface, palette, timer display
   ═══════════════════════════════════════════════════════════ */

/* ═══════════════════════════════════════════════════════════
   EXAM PAGE INITIALIZATION
   ═══════════════════════════════════════════════════════════ */

let examUIInitialized = false;

/**
 * Initialize the exam page
 */
async function initExamPage() {
    await ensureDB();

    // Check for recovery first
    const recovery = checkRecovery();
    const urlParams = new URLSearchParams(window.location.search);
    const bankId = urlParams.get('bankId');
    const customTest = urlParams.get('custom');
    const reviewAttempt = urlParams.get('reviewAttempt');

    if (recovery && !bankId && !customTest && !reviewAttempt) {
        // Show recovery prompt
        showRecoveryPrompt(recovery);
        return;
    }

    if (reviewAttempt) {
        const attempt = await dbGet('testAttempts', parseInt(reviewAttempt));
        if (attempt) {
            initExamFromAttempt(attempt);
            startReviewUI();
            return;
        } else {
            showToast('Attempt not found', 'error');
            window.location.href = 'index.html';
            return;
        }
    }

    if (bankId) {
        const success = await initExam(parseInt(bankId));
        if (!success) {
            window.location.href = 'import.html';
            return;
        }
    } else if (customTest) {
        // Custom test data stored in sessionStorage
        const testData = JSON.parse(sessionStorage.getItem('customTestData'));
        if (!testData) {
            window.location.href = 'index.html';
            return;
        }
        initExamFromConfig(testData);
        sessionStorage.removeItem('customTestData');
    } else {
        window.location.href = 'index.html';
        return;
    }

    startExamUI();
}

/**
 * Show recovery prompt for unfinished test
 */
function showRecoveryPrompt(recovery) {
    document.getElementById('exam-container').innerHTML = `
        <div class="recovery-prompt animate-fade-in-up">
            <div class="recovery-card card-glass">
                <div class="recovery-icon">${recovery.paused ? '⏸️' : '⚠️'}</div>
                <h2>${recovery.paused ? 'Paused Test' : 'Unfinished Test Found'}</h2>
                <p class="text-secondary mt-2">"${recovery.testName}"</p>
                <div class="recovery-stats mt-4 grid-2">
                    <div class="stat-card">
                        <div class="stat-value">${recovery.questionsAnswered}/${recovery.totalQuestions}</div>
                        <div class="stat-label">Questions Answered</div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-value">${formatTime(recovery.timeRemaining)}</div>
                        <div class="stat-label">Time Remaining</div>
                    </div>
                </div>
                <p class="text-xs text-tertiary mt-4">Last saved: ${recovery.savedAt}</p>
                <div class="flex gap-3 mt-6 justify-center">
                    <button class="btn btn-primary btn-lg" onclick="resumeTest()">
                        ▶ Resume Test
                    </button>
                    <button class="btn btn-danger" onclick="discardAndRedirect()">
                        🗑 Discard
                    </button>
                </div>
            </div>
        </div>
    `;
}

/**
 * Resume a saved test
 */
function resumeTest() {
    if (recoverExam()) {
        startExamUI();
    } else {
        showToast('Failed to recover test', 'error');
        clearTestState();
        window.location.href = 'index.html';
    }
}

/**
 * Discard saved test and go to dashboard
 */
function discardAndRedirect() {
    clearTestState();
    window.location.href = 'index.html';
}

/**
 * Start the exam UI after initialization
 */
function startExamUI() {
    examUIInitialized = true;

    renderExamLayout();
    renderQuestion();
    renderPalette();
    updateTimerDisplay(examState.timeRemaining);
    updateProgressDisplay();

    // Start timer
    startTimer(
        (timeRemaining) => {
            updateTimerDisplay(timeRemaining);
            // Pulse animation when < 5 minutes
            const timerEl = document.getElementById('exam-timer');
            if (timerEl) {
                if (timeRemaining <= 300) {
                    timerEl.classList.add('timer-critical');
                } else {
                    timerEl.classList.remove('timer-critical');
                }
            }
        },
        () => {
            // Time's up!
            showToast('⏰ Time is up! Auto-submitting your test...', 'warning', 3000);
            handleSubmit(true);
        }
    );

    // Start auto-save
    startAutoSave();

    // Register keyboard shortcuts
    registerExamShortcuts();

    // Warn before leaving
    window.addEventListener('beforeunload', (e) => {
        if (examState.active && !examState.submitted) {
            performAutoSave();
            e.preventDefault();
            e.returnValue = 'You have an ongoing test. Are you sure you want to leave?';
        }
    });
}

/**
 * Start the Review UI
 */
function startReviewUI() {
    examUIInitialized = true;

    renderExamLayout();
    renderQuestion();
    renderPalette();
    
    // Modify top bar for review mode
    document.getElementById('exam-timer').innerHTML = `<span class="badge badge-primary">REVIEW MODE</span>`;
    const pauseBtn = document.getElementById('btn-pause');
    if (pauseBtn) pauseBtn.style.display = 'none';
    
    // Modify bottom bar
    document.getElementById('exam-bottombar').innerHTML = `
        <div class="exam-bottombar-left">
            <button class="btn btn-secondary" id="btn-prev" onclick="handlePrev()">← Previous</button>
        </div>
        <div class="exam-bottombar-right">
            <button class="btn btn-primary" id="btn-next" onclick="handleSaveNext()">Next →</button>
            <button class="btn btn-ghost ml-2" onclick="window.location.href='results.html?attemptId=${new URLSearchParams(window.location.search).get('reviewAttempt')}'">Back to Results</button>
        </div>
    `;
    
    updateProgressDisplay();
}

/* ═══════════════════════════════════════════════════════════
   LAYOUT RENDERING
   ═══════════════════════════════════════════════════════════ */

/**
 * Render the main exam layout
 */
function renderExamLayout() {
    const container = document.getElementById('exam-container');
    container.innerHTML = `
        <!-- Top Bar -->
        <div class="exam-topbar" id="exam-topbar">
            <div class="exam-topbar-left">
                <h3 class="exam-title">${examState.testName}</h3>
            </div>
            <div class="exam-topbar-center">
                <div class="exam-timer" id="exam-timer">
                    <span class="timer-icon">⏱</span>
                    <span class="timer-value" id="timer-value">${formatTime(examState.timeRemaining)}</span>
                </div>
            </div>
            <div class="exam-topbar-right" style="display: flex; align-items: center; gap: var(--sp-3);">
                <button class="btn btn-sm btn-secondary" id="btn-pause" onclick="handlePauseExam()">⏸ Pause</button>
                <span class="exam-progress" id="exam-progress">Q 1/${examState.questions.length}</span>
                <button class="btn btn-sm btn-ghost" onclick="toggleFullscreen()" data-tooltip="Fullscreen" id="btn-fullscreen">⛶</button>
            </div>
        </div>

        <!-- Main Content -->
        <div class="exam-body">
            <!-- Left: Question Area -->
            <div class="exam-question-area" id="exam-question-area">
                <div class="question-header" id="question-header"></div>
                <div class="question-body" id="question-body"></div>
                <div class="question-options" id="question-options"></div>
            </div>

            <!-- Right: Question Palette -->
            <div class="exam-palette-area" id="exam-palette-area">
                <div class="palette-header">
                    <h4>Question Palette</h4>
                    <button class="btn btn-sm btn-ghost palette-toggle-btn" id="palette-toggle" onclick="togglePalette()">◀</button>
                </div>
                <div class="palette-grid" id="palette-grid"></div>
                <div class="palette-legend">
                    <div class="legend-item">
                        <span class="legend-dot legend-not-visited"></span>
                        <span>Not Visited</span>
                    </div>
                    <div class="legend-item">
                        <span class="legend-dot legend-not-answered"></span>
                        <span>Not Answered</span>
                    </div>
                    <div class="legend-item">
                        <span class="legend-dot legend-answered"></span>
                        <span>Answered</span>
                    </div>
                    <div class="legend-item">
                        <span class="legend-dot legend-marked"></span>
                        <span>Marked for Review</span>
                    </div>
                    <div class="legend-item">
                        <span class="legend-dot legend-answered-marked"></span>
                        <span>Answered & Marked</span>
                    </div>
                </div>
            </div>
        </div>

        <!-- Bottom Bar -->
        <div class="exam-bottombar" id="exam-bottombar">
            <div class="exam-bottombar-left">
                <button class="btn btn-secondary" id="btn-prev" onclick="handlePrev()">← Previous</button>
                <button class="btn btn-secondary" id="btn-clear" onclick="handleClear()">✕ Clear Response</button>
            </div>
            <div class="exam-bottombar-right">
                <button class="btn btn-warning" id="btn-mark" onclick="handleMarkReview()">🔖 Mark for Review</button>
                <button class="btn btn-primary" id="btn-save-next" onclick="handleSaveNext()">Save & Next →</button>
                <button class="btn btn-danger" id="btn-submit" onclick="handleSubmitClick()">📤 Submit Test</button>
            </div>
        </div>

        <!-- Submit Confirmation Modal -->
        <div class="modal-overlay" id="submit-modal">
            <div class="modal">
                <div class="modal-header">
                    <h3 class="modal-title">Submit Test?</h3>
                    <button class="modal-close" onclick="closeSubmitModal()">×</button>
                </div>
                <div class="modal-body" id="submit-modal-body"></div>
                <div class="modal-footer">
                    <button class="btn btn-secondary" onclick="closeSubmitModal()">Go Back</button>
                    <button class="btn btn-danger" onclick="handleSubmit(false)">Confirm Submit</button>
                </div>
            </div>
        </div>
    `;
}

/**
 * Handle pause exam button click
 */
function handlePauseExam() {
    if (confirm('Are you sure you want to pause the test? You can resume it later from the dashboard.')) {
        pauseExam();
    }
}

/* ═══════════════════════════════════════════════════════════
   QUESTION RENDERING
   ═══════════════════════════════════════════════════════════ */

/**
 * Render the current question
 */
function renderQuestion() {
    const index = examState.currentIndex;
    const q = examState.questions[index];
    const response = examState.responses[index];

    // Question header
    const headerEl = document.getElementById('question-header');
    headerEl.innerHTML = `
        <div class="question-number">
            <span class="q-num">Question ${index + 1}</span>
            <span class="q-type badge badge-${q.type === 'MCQ' ? 'primary' : q.type === 'MSQ' ? 'info' : 'warning'}">${q.type}</span>
            <span class="q-marks badge badge-success">+${q.marks || 1} ${q.type === 'NAT' || q.type === 'MSQ' ? '/ 0' : `/ -${q.negative || (q.marks === 2 ? '0.66' : '0.33')}`}</span>
            <span class="q-subject chip">${q.subject || 'General'}</span>
        </div>
    `;

    // Question body
    const bodyEl = document.getElementById('question-body');
    bodyEl.innerHTML = `
        <div class="question-text">${q.question}</div>
        ${q.image ? `<img src="${q.image}" alt="Question image" class="question-image">` : ''}
    `;

    // Question options
    const optionsEl = document.getElementById('question-options');
    const type = (q.type || 'MCQ').toUpperCase();

    if (type === 'MCQ') {
        optionsEl.innerHTML = (q.options || []).map((opt, oi) => {
            const optionLetter = String.fromCharCode(65 + oi); // A, B, C, D
            const isSelected = response === opt;
            return `
                <label class="exam-option ${isSelected ? 'selected' : ''}" id="option-${oi}">
                    <input type="radio" name="q-option" value="${escapeHtml(opt)}" 
                           ${isSelected ? 'checked' : ''} 
                           onchange="handleOptionChange('${escapeHtml(opt)}')">
                    <span class="option-letter">${optionLetter}</span>
                    <span class="option-text">${opt}</span>
                </label>
            `;
        }).join('');
    } else if (type === 'MSQ') {
        const selectedAnswers = Array.isArray(response) ? response : [];
        optionsEl.innerHTML = (q.options || []).map((opt, oi) => {
            const optionLetter = String.fromCharCode(65 + oi);
            const isSelected = selectedAnswers.includes(opt);
            return `
                <label class="exam-option ${isSelected ? 'selected' : ''}" id="option-${oi}">
                    <input type="checkbox" name="q-option" value="${escapeHtml(opt)}" 
                           ${isSelected ? 'checked' : ''} 
                           onchange="handleMSQChange()">
                    <span class="option-letter">${optionLetter}</span>
                    <span class="option-text">${opt}</span>
                </label>
            `;
        }).join('');
    } else if (type === 'NAT') {
        optionsEl.innerHTML = `
            <div class="nat-input-container">
                <label class="nat-label">Enter your numerical answer:</label>
                <input type="number" step="any" class="form-input nat-input" id="nat-input"
                       value="${response !== null && response !== undefined ? response : ''}"
                       oninput="handleNATChange(this.value)"
                       placeholder="Type your answer here...">
                <p class="text-xs text-tertiary mt-2">
                    Note: Answers within ±0.01 range are accepted. No negative marking for NAT.
                </p>
            </div>
        `;
    }

    // Apply Review Mode Highlights
    if (examState.isReviewMode) {
        const correctAnswers = Array.isArray(q.answer) ? q.answer : [q.answer];
        
        // Disable inputs
        const inputs = optionsEl.querySelectorAll('input');
        inputs.forEach(inp => inp.disabled = true);
        
        if (type === 'MCQ' || type === 'MSQ') {
            const labels = optionsEl.querySelectorAll('.exam-option');
            labels.forEach(label => {
                const optInput = label.querySelector('input');
                const optVal = optInput ? optInput.value : '';
                
                const isCorrect = correctAnswers.includes(optVal);
                const isSelected = label.classList.contains('selected');
                
                if (isCorrect) {
                    label.style.borderColor = 'var(--success)';
                    label.style.backgroundColor = 'var(--success-bg)';
                    label.innerHTML += `<span class="badge badge-success" style="margin-left: auto;">✓ Correct</span>`;
                }
                if (isSelected && !isCorrect) {
                    label.style.borderColor = 'var(--danger)';
                    label.style.backgroundColor = 'var(--danger-bg)';
                    label.innerHTML += `<span class="badge badge-danger" style="margin-left: auto;">✕ Your Answer</span>`;
                }
            });
        } else if (type === 'NAT') {
            optionsEl.innerHTML += `
                <div class="mt-4 p-3 rounded" style="background: var(--bg-tertiary); border: 1px solid var(--success);">
                    <strong>Correct Answer:</strong> <span class="text-success">${q.answer}</span>
                </div>
            `;
        }
        
        if (q.explanation) {
            optionsEl.innerHTML += `
                <div class="mt-6 p-4 rounded" style="background: var(--bg-tertiary); border: 1px solid var(--primary);">
                    <h4 class="mb-2 text-primary" style="display: flex; align-items: center; gap: 8px;">
                        <span class="icon">💡</span> Explanation
                    </h4>
                    <p style="color: var(--text-secondary); line-height: 1.6;">${q.explanation}</p>
                </div>
            `;
        }
    }

    // Update button states
    updateButtonStates();
}

/**
 * Escape HTML to prevent XSS
 */
function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML.replace(/'/g, "\\'");
}

/* ═══════════════════════════════════════════════════════════
   OPTION HANDLERS
   ═══════════════════════════════════════════════════════════ */

function handleOptionChange(value) {
    // Unescape the value
    const div = document.createElement('div');
    div.innerHTML = value.replace(/\\'/g, "'");
    const cleanValue = div.textContent;
    saveAnswer(cleanValue);
    renderQuestion(); // Re-render to update styles
    renderPalette();
}

function handleMSQChange() {
    const checkboxes = document.querySelectorAll('input[name="q-option"]:checked');
    const values = Array.from(checkboxes).map(cb => {
        const div = document.createElement('div');
        div.innerHTML = cb.value.replace(/\\'/g, "'");
        return div.textContent;
    });
    
    if (values.length > 0) {
        saveAnswer(values);
    } else {
        clearResponse();
    }
    renderQuestion();
    renderPalette();
}

function handleNATChange(value) {
    if (value === '' || value === null) {
        clearResponse();
    } else {
        saveAnswer(value);
    }
    renderPalette();
}

/* ═══════════════════════════════════════════════════════════
   PALETTE RENDERING
   ═══════════════════════════════════════════════════════════ */

/**
 * Render the question palette grid
 */
function renderPalette() {
    const grid = document.getElementById('palette-grid');
    if (!grid) return;

    grid.innerHTML = examState.questions.map((_, i) => {
        const state = examState.questionStates[i];
        const isCurrent = i === examState.currentIndex;
        return `
            <button class="palette-btn palette-${state} ${isCurrent ? 'palette-current' : ''}" 
                    onclick="goToQuestion(${i})"
                    data-tooltip="Q${i + 1}"
                    id="palette-${i}">
                ${i + 1}
            </button>
        `;
    }).join('');
}

/**
 * Toggle palette visibility on mobile
 */
function togglePalette() {
    const paletteArea = document.getElementById('exam-palette-area');
    paletteArea.classList.toggle('collapsed');
    
    const toggleBtn = document.getElementById('palette-toggle');
    toggleBtn.textContent = paletteArea.classList.contains('collapsed') ? '▶' : '◀';
}

/* ═══════════════════════════════════════════════════════════
   DISPLAY UPDATES
   ═══════════════════════════════════════════════════════════ */

function updateTimerDisplay(seconds) {
    const timerEl = document.getElementById('timer-value');
    if (timerEl) timerEl.textContent = formatTime(seconds);
}

function updateProgressDisplay() {
    const progressEl = document.getElementById('exam-progress');
    if (progressEl) {
        progressEl.textContent = `Q ${examState.currentIndex + 1}/${examState.questions.length}`;
    }
}

function updateButtonStates() {
    const prevBtn = document.getElementById('btn-prev');
    const saveNextBtn = document.getElementById('btn-save-next');

    if (prevBtn) {
        prevBtn.disabled = examState.currentIndex === 0;
    }
    if (saveNextBtn) {
        if (examState.currentIndex === examState.questions.length - 1) {
            saveNextBtn.textContent = '✓ Save';
        } else {
            saveNextBtn.textContent = 'Save & Next →';
        }
    }
}

/* ═══════════════════════════════════════════════════════════
   ACTION HANDLERS
   ═══════════════════════════════════════════════════════════ */

function goToQuestion(index) {
    navigateToQuestion(index);
    renderQuestion();
    renderPalette();
    updateProgressDisplay();
}

function handlePrev() {
    prevQuestion();
    renderQuestion();
    renderPalette();
    updateProgressDisplay();
}

function handleSaveNext() {
    if (examState.isReviewMode) {
        if (examState.currentIndex < examState.questions.length - 1) {
            examState.currentIndex++;
            renderQuestion();
            updatePaletteFocus();
            updateProgressDisplay();
            updateButtonStates();
        }
        return;
    }

    saveAndNext();
    renderQuestion();
    renderPalette();
    updateProgressDisplay();
}

function handleClear() {
    clearResponse();
    renderQuestion();
    renderPalette();
}

function handleMarkReview() {
    markAndNext();
    renderQuestion();
    renderPalette();
    updateProgressDisplay();
}

function handleSubmitClick() {
    const summary = getExamSummary();
    const modalBody = document.getElementById('submit-modal-body');

    modalBody.innerHTML = `
        <div class="submit-summary">
            <p class="text-secondary mb-4">Are you sure you want to submit this test?</p>
            <div class="submit-stats">
                <div class="submit-stat">
                    <span class="submit-stat-num" style="color: var(--success)">${summary.answered}</span>
                    <span class="submit-stat-label">Answered</span>
                </div>
                <div class="submit-stat">
                    <span class="submit-stat-num" style="color: var(--danger)">${summary.notAnswered}</span>
                    <span class="submit-stat-label">Not Answered</span>
                </div>
                <div class="submit-stat">
                    <span class="submit-stat-num" style="color: var(--text-tertiary)">${summary.notVisited}</span>
                    <span class="submit-stat-label">Not Visited</span>
                </div>
                <div class="submit-stat">
                    <span class="submit-stat-num" style="color: var(--palette-marked)">${summary.marked}</span>
                    <span class="submit-stat-label">Marked</span>
                </div>
            </div>
            <div class="submit-time mt-4">
                <p class="text-sm">⏱ Time remaining: <strong>${formatTime(summary.timeRemaining)}</strong></p>
                <p class="text-sm">📊 Time used: <strong>${formatTime(summary.timeTaken)}</strong></p>
            </div>
        </div>
    `;

    document.getElementById('submit-modal').classList.add('active');
}

function closeSubmitModal() {
    document.getElementById('submit-modal').classList.remove('active');
}

async function handleSubmit(forced = false) {
    closeSubmitModal();

    if (forced) {
        showToast('⏰ Time expired! Submitting test...', 'warning');
    }

    try {
        const result = await submitExam();
        // Redirect to results page
        window.location.href = `results.html?attemptId=${result.attemptId}`;
    } catch (err) {
        showToast('Failed to submit: ' + err.message, 'error');
    }
}

/* ═══════════════════════════════════════════════════════════
   KEYBOARD SHORTCUTS
   ═══════════════════════════════════════════════════════════ */

function registerExamShortcuts() {
    initShortcuts();

    registerShortcut('ArrowLeft', () => {
        handlePrev();
    }, 'Previous question');

    registerShortcut('ArrowRight', () => {
        handleSaveNext();
    }, 'Save & Next');

    registerShortcut('a', () => {
        handlePrev();
    }, 'Previous question');

    registerShortcut('d', () => {
        handleSaveNext();
    }, 'Save & Next');

    registerShortcut('m', () => {
        handleMarkReview();
    }, 'Mark for review');

    registerShortcut('c', () => {
        handleClear();
    }, 'Clear response');

    // Number keys to select options (MCQ only)
    ['1', '2', '3', '4', '5'].forEach((key, i) => {
        registerShortcut(key, () => {
            const q = examState.questions[examState.currentIndex];
            if (q.type === 'MCQ' && q.options && q.options[i]) {
                handleOptionChange(escapeHtml(q.options[i]));
            }
        }, `Select option ${key}`);
    });

    registerShortcut('f', () => {
        toggleFullscreen();
    }, 'Toggle fullscreen');
}

/* ═══════════════════════════════════════════════════════════
   PAGE INIT
   ═══════════════════════════════════════════════════════════ */

document.addEventListener('DOMContentLoaded', initExamPage);
