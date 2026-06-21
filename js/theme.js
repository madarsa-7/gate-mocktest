/* ═══════════════════════════════════════════════════════════
   GATE DA 2027 Mock Test — Theme Manager
   Dark/Light mode toggle with persistence
   ═══════════════════════════════════════════════════════════ */

/**
 * Initialize theme on page load.
 * Reads from localStorage and applies to DOM.
 * Called immediately (not deferred) to prevent flash of wrong theme.
 */
function initTheme() {
    const theme = getTheme();
    applyTheme(theme);
}

/**
 * Apply a theme to the document
 * @param {string} theme - 'dark' or 'light'
 */
function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    
    // Update meta theme-color for mobile browsers
    let metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (!metaThemeColor) {
        metaThemeColor = document.createElement('meta');
        metaThemeColor.name = 'theme-color';
        document.head.appendChild(metaThemeColor);
    }
    metaThemeColor.content = theme === 'dark' ? '#0f1117' : '#f8fafc';
}

/**
 * Toggle between dark and light themes
 */
function toggleTheme() {
    const current = getTheme();
    const next = current === 'dark' ? 'light' : 'dark';
    saveTheme(next);
    applyTheme(next);
    
    // Visual feedback
    showToast(
        `Switched to ${next === 'dark' ? '🌙 Dark' : '☀️ Light'} mode`,
        'info',
        1500
    );
}

// Apply theme immediately to prevent flash
initTheme();
