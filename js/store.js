/* ═══════════════════════════════════════════════════════════
   GATE DA 2027 Mock Test — LocalStorage & State Helpers
   Manages theme, auto-save, recovery, and session state
   ═══════════════════════════════════════════════════════════ */

const STORAGE_KEYS = {
    THEME: 'gate_mock_theme',
    ACTIVE_TEST: 'gate_mock_active_test',
    TIMER_STATE: 'gate_mock_timer_state',
    LAST_SAVE: 'gate_mock_last_save',
};

/* ═══════════════════════════════════════════════════════════
   THEME STORAGE
   ═══════════════════════════════════════════════════════════ */

/**
 * Get the current theme preference
 * @returns {string} 'dark' or 'light'
 */
function getTheme() {
    return localStorage.getItem(STORAGE_KEYS.THEME) || 'dark';
}

/**
 * Save theme preference
 * @param {string} theme - 'dark' or 'light'
 */
function saveTheme(theme) {
    localStorage.setItem(STORAGE_KEYS.THEME, theme);
}

/* ═══════════════════════════════════════════════════════════
   AUTO-SAVE: TEST STATE
   ═══════════════════════════════════════════════════════════ */

/**
 * Save the current test state to LocalStorage for auto-recovery.
 * Called every 10 seconds during an active test.
 * @param {Object} testState - Full exam state object
 */
function saveTestState(testState) {
    try {
        const stateToSave = {
            ...testState,
            savedAt: Date.now(),
        };
        localStorage.setItem(STORAGE_KEYS.ACTIVE_TEST, JSON.stringify(stateToSave));
        localStorage.setItem(STORAGE_KEYS.LAST_SAVE, new Date().toISOString());
    } catch (e) {
        console.warn('Failed to auto-save test state:', e);
    }
}

/**
 * Load saved test state from LocalStorage
 * @returns {Object|null} - Saved test state or null
 */
function loadTestState() {
    try {
        const raw = localStorage.getItem(STORAGE_KEYS.ACTIVE_TEST);
        if (!raw) return null;
        return JSON.parse(raw);
    } catch (e) {
        console.warn('Failed to load test state:', e);
        return null;
    }
}

/**
 * Clear saved test state (called after submission)
 */
function clearTestState() {
    localStorage.removeItem(STORAGE_KEYS.ACTIVE_TEST);
    localStorage.removeItem(STORAGE_KEYS.TIMER_STATE);
    localStorage.removeItem(STORAGE_KEYS.LAST_SAVE);
}

/**
 * Check if there's an unfinished test that can be recovered
 * @returns {Object|null} - Recovery info with test name and save time
 */
function checkRecovery() {
    const state = loadTestState();
    if (!state) return null;

    // Check if the saved state is still valid (not older than 24 hours)
    const savedAt = state.savedAt || 0;
    const hoursSinceSave = (Date.now() - savedAt) / (1000 * 60 * 60);
    if (hoursSinceSave > 24) {
        clearTestState();
        return null;
    }

    return {
        testName: state.testName || 'Unknown Test',
        savedAt: new Date(savedAt).toLocaleString(),
        timeRemaining: state.timeRemaining || 0,
        questionsAnswered: state.responses ? 
            Object.values(state.responses).filter(r => r !== null && r !== undefined && r !== '').length : 0,
        totalQuestions: state.questions ? state.questions.length : 0,
    };
}

/**
 * Save timer state separately for quick access
 * @param {number} timeRemaining - Seconds remaining
 */
function saveTimerState(timeRemaining) {
    localStorage.setItem(STORAGE_KEYS.TIMER_STATE, String(timeRemaining));
}

/**
 * Load timer state
 * @returns {number|null}
 */
function loadTimerState() {
    const val = localStorage.getItem(STORAGE_KEYS.TIMER_STATE);
    return val ? parseInt(val, 10) : null;
}
