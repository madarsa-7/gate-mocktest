/* ═══════════════════════════════════════════════════════════
   GATE DA 2027 Mock Test — Exam Engine
   Core state machine: timer, responses, palette, auto-save
   ═══════════════════════════════════════════════════════════ */

/**
 * The central exam state object.
 * Managed entirely by this module — UI reads from it.
 */
let examState = {
    active: false,
    testName: '',
    bankId: null,
    questions: [],
    responses: {},          // index → response value
    questionStates: {},     // index → QUESTION_STATES.*
    currentIndex: 0,
    timeRemaining: 0,       // seconds
    totalDuration: 0,       // seconds (original)
    startTime: null,
    timerInterval: null,
    autoSaveInterval: null,
    submitted: false,
    paused: false,
};

/* ═══════════════════════════════════════════════════════════
   INITIALIZATION
   ═══════════════════════════════════════════════════════════ */

/**
 * Initialize a new exam from a question bank
 * @param {number} bankId - Question bank ID
 * @returns {Promise<boolean>} - True if initialized successfully
 */
async function initExam(bankId) {
    await ensureDB();

    const bank = await dbGet('questionBanks', bankId);
    if (!bank) {
        showToast('Question bank not found', 'error');
        return false;
    }

    const questions = await dbGetByIndex('questions', 'bankId', bankId);
    if (questions.length === 0) {
        showToast('No questions found in this bank', 'error');
        return false;
    }

    const durationMinutes = bank.duration || Math.ceil(questions.length * 2.5);
    const durationSeconds = durationMinutes * 60;

    examState = {
        active: true,
        testName: bank.name,
        bankId,
        questions,
        responses: {},
        questionStates: {},
        currentIndex: 0,
        timeRemaining: durationSeconds,
        totalDuration: durationSeconds,
        startTime: Date.now(),
        timerInterval: null,
        autoSaveInterval: null,
        submitted: false,
        paused: false,
    };

    // Initialize all questions as NOT_VISITED
    questions.forEach((_, i) => {
        examState.questionStates[i] = QUESTION_STATES.NOT_VISITED;
        examState.responses[i] = null;
    });

    // Mark first question as NOT_ANSWERED (visited but not answered)
    examState.questionStates[0] = QUESTION_STATES.NOT_ANSWERED;

    return true;
}

/**
 * Initialize exam engine for Review Mode using a past attempt
 * @param {Object} attempt - The past attempt record
 */
function initExamFromAttempt(attempt) {
    examState = {
        active: false,
        testName: attempt.testName + " (Review)",
        bankId: attempt.bankId,
        questions: attempt.questions,
        responses: attempt.responses || {},
        questionStates: attempt.questionStates || {},
        currentIndex: 0,
        timeRemaining: 0,
        totalDuration: attempt.duration,
        startTime: null,
        timerInterval: null,
        autoSaveInterval: null,
        submitted: true,
        paused: false,
        isReviewMode: true
    };
}

/**
 * Initialize exam from a custom test (generated test)
 * @param {Object} config - { testName, questions, duration }
 * @returns {boolean}
 */
function initExamFromConfig(config) {
    const durationSeconds = (config.duration || 180) * 60;

    examState = {
        active: true,
        testName: config.testName,
        bankId: config.bankId || null,
        questions: config.questions,
        responses: {},
        questionStates: {},
        currentIndex: 0,
        timeRemaining: durationSeconds,
        totalDuration: durationSeconds,
        startTime: Date.now(),
        timerInterval: null,
        autoSaveInterval: null,
        submitted: false,
        paused: false,
    };

    config.questions.forEach((_, i) => {
        examState.questionStates[i] = QUESTION_STATES.NOT_VISITED;
        examState.responses[i] = null;
    });

    examState.questionStates[0] = QUESTION_STATES.NOT_ANSWERED;

    return true;
}

/**
 * Recover an exam from auto-saved state
 * @returns {boolean} True if recovery successful
 */
function recoverExam() {
    const saved = loadTestState();
    if (!saved) return false;

    examState = {
        ...saved,
        active: true,
        submitted: false,
        timerInterval: null,
        autoSaveInterval: null,
    };

    return true;
}

/* ═══════════════════════════════════════════════════════════
   TIMER
   ═══════════════════════════════════════════════════════════ */

/**
 * Start the countdown timer
 * @param {Function} onTick - Called every second with timeRemaining
 * @param {Function} onExpiry - Called when timer reaches 0
 */
function startTimer(onTick, onExpiry) {
    if (examState.timerInterval) clearInterval(examState.timerInterval);

    examState.timerInterval = setInterval(() => {
        examState.timeRemaining--;

        if (onTick) onTick(examState.timeRemaining);

        if (examState.timeRemaining <= 0) {
            clearInterval(examState.timerInterval);
            examState.timeRemaining = 0;
            if (onExpiry) onExpiry();
        }
    }, 1000);
}

/**
 * Stop the timer
 */
function stopTimer() {
    if (examState.timerInterval) {
        clearInterval(examState.timerInterval);
        examState.timerInterval = null;
    }
}

/* ═══════════════════════════════════════════════════════════
   AUTO-SAVE (every 10 seconds)
   ═══════════════════════════════════════════════════════════ */

/**
 * Start the auto-save interval
 */
function startAutoSave() {
    if (examState.autoSaveInterval) clearInterval(examState.autoSaveInterval);

    examState.autoSaveInterval = setInterval(() => {
        performAutoSave();
    }, 10000); // Every 10 seconds
}

/**
 * Perform a single auto-save
 */
function performAutoSave() {
    if (!examState.active || examState.submitted) return;

    const stateToSave = {
        testName: examState.testName,
        bankId: examState.bankId,
        questions: examState.questions,
        responses: examState.responses,
        questionStates: examState.questionStates,
        currentIndex: examState.currentIndex,
        timeRemaining: examState.timeRemaining,
        totalDuration: examState.totalDuration,
        startTime: examState.startTime,
    };

    saveTestState(stateToSave);
    saveTimerState(examState.timeRemaining);
}

/**
 * Stop auto-save
 */
function stopAutoSave() {
    if (examState.autoSaveInterval) {
        clearInterval(examState.autoSaveInterval);
        examState.autoSaveInterval = null;
    }
}

/* ═══════════════════════════════════════════════════════════
   QUESTION NAVIGATION
   ═══════════════════════════════════════════════════════════ */

/**
 * Navigate to a specific question
 * @param {number} index - Question index
 */
function navigateToQuestion(index) {
    if (index < 0 || index >= examState.questions.length) return;

    examState.currentIndex = index;

    // Mark as visited if not visited
    if (examState.questionStates[index] === QUESTION_STATES.NOT_VISITED) {
        examState.questionStates[index] = QUESTION_STATES.NOT_ANSWERED;
    }
}

/**
 * Go to next question
 */
function nextQuestion() {
    if (examState.currentIndex < examState.questions.length - 1) {
        navigateToQuestion(examState.currentIndex + 1);
    }
}

/**
 * Go to previous question
 */
function prevQuestion() {
    if (examState.currentIndex > 0) {
        navigateToQuestion(examState.currentIndex - 1);
    }
}

/* ═══════════════════════════════════════════════════════════
   RESPONSE MANAGEMENT
   ═══════════════════════════════════════════════════════════ */

/**
 * Save the user's answer for the current question
 * @param {*} answer - The selected answer
 */
function saveAnswer(answer) {
    const index = examState.currentIndex;
    examState.responses[index] = answer;

    // Update state based on current state
    const currentState = examState.questionStates[index];
    if (currentState === QUESTION_STATES.MARKED || currentState === QUESTION_STATES.ANSWERED_MARKED) {
        examState.questionStates[index] = QUESTION_STATES.ANSWERED_MARKED;
    } else {
        examState.questionStates[index] = QUESTION_STATES.ANSWERED;
    }
}

/**
 * Save answer and move to next question
 * @param {*} answer - The selected answer (if provided, else uses current response)
 */
function saveAndNext(answer) {
    if (answer !== undefined) {
        saveAnswer(answer);
    } else {
        // Even if no new answer, update state for current question
        const index = examState.currentIndex;
        const response = examState.responses[index];
        if (response !== null && response !== undefined && response !== '' && 
            !(Array.isArray(response) && response.length === 0)) {
            const currentState = examState.questionStates[index];
            if (currentState === QUESTION_STATES.MARKED) {
                examState.questionStates[index] = QUESTION_STATES.ANSWERED_MARKED;
            } else if (currentState !== QUESTION_STATES.ANSWERED_MARKED) {
                examState.questionStates[index] = QUESTION_STATES.ANSWERED;
            }
        }
    }
    nextQuestion();
}

/**
 * Clear the response for the current question
 */
function clearResponse() {
    const index = examState.currentIndex;
    examState.responses[index] = null;

    const currentState = examState.questionStates[index];
    if (currentState === QUESTION_STATES.ANSWERED_MARKED) {
        examState.questionStates[index] = QUESTION_STATES.MARKED;
    } else {
        examState.questionStates[index] = QUESTION_STATES.NOT_ANSWERED;
    }
}

/**
 * Toggle mark for review on the current question
 */
function markForReview() {
    const index = examState.currentIndex;
    const currentState = examState.questionStates[index];
    const hasAnswer = examState.responses[index] !== null && 
                      examState.responses[index] !== undefined && 
                      examState.responses[index] !== '' &&
                      !(Array.isArray(examState.responses[index]) && examState.responses[index].length === 0);

    switch (currentState) {
        case QUESTION_STATES.MARKED:
            examState.questionStates[index] = hasAnswer ? QUESTION_STATES.ANSWERED : QUESTION_STATES.NOT_ANSWERED;
            break;
        case QUESTION_STATES.ANSWERED_MARKED:
            examState.questionStates[index] = QUESTION_STATES.ANSWERED;
            break;
        case QUESTION_STATES.ANSWERED:
            examState.questionStates[index] = QUESTION_STATES.ANSWERED_MARKED;
            break;
        default:
            examState.questionStates[index] = QUESTION_STATES.MARKED;
    }
}

/**
 * Mark for review and move to next
 */
function markAndNext() {
    markForReview();
    nextQuestion();
}

/* ═══════════════════════════════════════════════════════════
   EXAM SUBMISSION
   ═══════════════════════════════════════════════════════════ */

/**
 * Get summary of current exam state for confirmation dialog
 * @returns {Object} Summary counts
 */
function getExamSummary() {
    const states = Object.values(examState.questionStates);
    return {
        total: examState.questions.length,
        answered: states.filter(s => s === QUESTION_STATES.ANSWERED || s === QUESTION_STATES.ANSWERED_MARKED).length,
        notAnswered: states.filter(s => s === QUESTION_STATES.NOT_ANSWERED).length,
        notVisited: states.filter(s => s === QUESTION_STATES.NOT_VISITED).length,
        marked: states.filter(s => s === QUESTION_STATES.MARKED || s === QUESTION_STATES.ANSWERED_MARKED).length,
        timeRemaining: examState.timeRemaining,
        timeTaken: examState.totalDuration - examState.timeRemaining,
    };
}

/**
 * Submit the exam and save results to IndexedDB
 * @returns {Promise<Object>} Test results
 */
async function submitExam() {
    // Stop timer and auto-save
    stopTimer();
    stopAutoSave();
    examState.submitted = true;
    examState.active = false;

    // Calculate results
    const results = calculateTestScore(examState.questions, examState.responses);
    const timeTaken = examState.totalDuration - examState.timeRemaining;

    // Build attempt record
    const attempt = {
        testName: examState.testName,
        bankId: examState.bankId,
        date: Date.now(),
        duration: examState.totalDuration,
        timeTaken,
        questions: examState.questions,
        responses: examState.responses,
        questionStates: examState.questionStates,
        results: {
            totalScore: results.totalScore,
            maxScore: results.maxScore,
            correct: results.correct,
            wrong: results.wrong,
            unattempted: results.unattempted,
            accuracy: results.accuracy,
            percentage: results.percentage,
            subjectWise: results.subjectWise,
            topicWise: results.topicWise,
            perQuestion: results.perQuestion,
        },
    };

    // Save to IndexedDB
    await ensureDB();
    const attemptId = await dbAdd('testAttempts', attempt);

    // Clear auto-save state
    clearTestState();

    return { attemptId, ...attempt };
}

/**
 * Cleanup exam state (called when leaving exam page without submitting)
 */
function cleanupExam() {
    stopTimer();
    stopAutoSave();
    // Don't clear test state — keep it for recovery
    examState.active = false;
}

/**
 * Pause the exam and return to dashboard
 */
function pauseExam() {
    stopTimer();
    stopAutoSave();
    examState.active = false;
    examState.paused = true;
    performAutoSave(); // Force one last save with paused=true
    window.location.href = 'index.html';
}
