/* ═══════════════════════════════════════════════════════════
   GATE DA 2027 Mock Test — JSON Import Module
   Validates, de-duplicates, and imports question banks
   ═══════════════════════════════════════════════════════════ */

/**
 * Validate the structure of an imported JSON file
 * @param {Object} data - Parsed JSON data
 * @returns {Object} { valid: boolean, errors: string[], warnings: string[] }
 */
function validateJSON(data) {
    const errors = [];
    const warnings = [];

    // Top-level validation
    if (!data || typeof data !== 'object') {
        errors.push('Invalid JSON: Root must be an object');
        return { valid: false, errors, warnings };
    }

    if (!data.testName || typeof data.testName !== 'string') {
        errors.push('Missing or invalid "testName" field (must be a non-empty string)');
    }

    if (!data.duration || typeof data.duration !== 'number' || data.duration <= 0) {
        warnings.push('Missing or invalid "duration" field — defaulting to 180 minutes');
    }

    if (!Array.isArray(data.questions) || data.questions.length === 0) {
        errors.push('Missing or empty "questions" array');
        return { valid: false, errors, warnings };
    }

    // Per-question validation
    const validTypes = ['MCQ', 'MSQ', 'NAT'];

    data.questions.forEach((q, i) => {
        const prefix = `Question ${q.id || (i + 1)}`;

        // Required fields
        if (!q.question || typeof q.question !== 'string') {
            errors.push(`${prefix}: Missing or invalid "question" text`);
        }

        if (!q.type || !validTypes.includes(q.type.toUpperCase())) {
            errors.push(`${prefix}: Invalid "type" — must be one of: MCQ, MSQ, NAT`);
        }

        if (!q.subject || typeof q.subject !== 'string') {
            warnings.push(`${prefix}: Missing "subject" — will be categorized as "General"`);
        }

        if (!q.marks || typeof q.marks !== 'number') {
            warnings.push(`${prefix}: Missing "marks" — defaulting to 1`);
        }

        // Type-specific validation
        const type = (q.type || '').toUpperCase();

        if (type === 'MCQ' || type === 'MSQ') {
            if (!Array.isArray(q.options) || q.options.length < 2) {
                errors.push(`${prefix}: ${type} questions must have at least 2 options`);
            }

            if (type === 'MCQ') {
                if (q.answer === undefined || q.answer === null || q.answer === '') {
                    errors.push(`${prefix}: Missing "answer" for MCQ`);
                } else if (Array.isArray(q.options) && !q.options.includes(q.answer)) {
                    warnings.push(`${prefix}: Answer "${q.answer}" not found in options`);
                }
            }

            if (type === 'MSQ') {
                if (!Array.isArray(q.answer) || q.answer.length === 0) {
                    errors.push(`${prefix}: MSQ "answer" must be a non-empty array of correct options`);
                } else if (Array.isArray(q.options)) {
                    q.answer.forEach(a => {
                        if (!q.options.includes(a)) {
                            warnings.push(`${prefix}: MSQ answer "${a}" not found in options`);
                        }
                    });
                }
            }
        }

        if (type === 'NAT') {
            if (q.answer === undefined || q.answer === null) {
                errors.push(`${prefix}: Missing "answer" for NAT`);
            } else if (typeof q.answer !== 'number' && isNaN(parseFloat(q.answer))) {
                errors.push(`${prefix}: NAT "answer" must be a number`);
            }
        }

        // Warnings for missing optional fields
        if (!q.explanation) {
            warnings.push(`${prefix}: Missing "explanation" — review mode will have no explanation`);
        }

        if (!q.topic) {
            warnings.push(`${prefix}: Missing "topic" — analytics won't show topic-level data`);
        }
    });

    return {
        valid: errors.length === 0,
        errors,
        warnings,
    };
}

/**
 * Detect duplicate questions by comparing question text hashes
 * @param {Array} newQuestions - New questions to check
 * @param {Array} existingQuestions - Already stored questions
 * @returns {Object} { duplicates: Array<{index, matchedWith}>, unique: Array }
 */
function detectDuplicates(newQuestions, existingQuestions) {
    const existingHashes = new Set();
    existingQuestions.forEach(q => {
        existingHashes.add(simpleHash(q.question));
    });

    const duplicates = [];
    const unique = [];

    newQuestions.forEach((q, index) => {
        const hash = simpleHash(q.question);
        if (existingHashes.has(hash)) {
            duplicates.push({ index, question: q.question.substring(0, 60) + '...' });
        } else {
            unique.push(q);
            existingHashes.add(hash); // Also check within the new batch
        }
    });

    return { duplicates, unique };
}

/**
 * Import questions from a validated JSON structure into IndexedDB
 * @param {Object} jsonData - Validated JSON data
 * @returns {Promise<Object>} Import summary
 */
async function importQuestions(jsonData) {
    await ensureDB();

    // Get existing questions for duplicate detection
    const existingQuestions = await dbGetAll('questions');

    // Normalize questions
    const normalizedQuestions = jsonData.questions.map((q, i) => ({
        id: q.id || (i + 1),
        type: (q.type || 'MCQ').toUpperCase(),
        subject: q.subject || 'General',
        topic: q.topic || 'General',
        marks: q.marks || 1,
        negative: q.negative !== undefined ? q.negative : ((q.marks || 1) === 1 ? 1/3 : 2/3),
        question: q.question,
        options: q.options || [],
        answer: q.answer,
        explanation: q.explanation || '',
        image: q.image || null,
    }));

    // Check for duplicates
    const { duplicates, unique } = detectDuplicates(normalizedQuestions, existingQuestions);

    if (unique.length === 0) {
        return {
            success: true,
            added: 0,
            duplicatesSkipped: duplicates.length,
            bankId: null,
            testName: jsonData.testName,
            message: 'All questions were duplicates. No new questions added.',
        };
    }

    // Create question bank entry
    const bankData = {
        name: jsonData.testName,
        description: jsonData.description || '',
        duration: jsonData.duration || 180,
        totalMarks: jsonData.totalMarks || unique.reduce((sum, q) => sum + (q.marks || 1), 0),
        questionCount: unique.length,
        importDate: Date.now(),
        subjects: [...new Set(unique.map(q => q.subject))],
        topics: [...new Set(unique.map(q => q.topic))],
    };

    const bankId = await dbAdd('questionBanks', bankData);

    // Add bankId to each question and batch insert
    const questionsWithBank = unique.map(q => ({
        ...q,
        bankId,
        importDate: Date.now(),
    }));

    await dbAddBatch('questions', questionsWithBank);

    return {
        success: true,
        added: unique.length,
        duplicatesSkipped: duplicates.length,
        duplicatesList: duplicates,
        bankId,
        testName: jsonData.testName,
        message: `Successfully imported ${unique.length} question(s).${duplicates.length > 0 ? ` Skipped ${duplicates.length} duplicate(s).` : ''}`,
    };
}

/**
 * Read and parse a JSON file from a File input
 * @param {File} file - File object from input
 * @returns {Promise<Object>} Parsed JSON data
 */
function readJSONFile(file) {
    return new Promise((resolve, reject) => {
        if (!file.name.endsWith('.json')) {
            reject(new Error('File must be a .json file'));
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = JSON.parse(e.target.result);
                resolve(data);
            } catch (err) {
                reject(new Error('Invalid JSON format: ' + err.message));
            }
        };
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsText(file);
    });
}

/**
 * Full import pipeline: read → validate → import
 * @param {File} file - File from input/drop
 * @returns {Promise<Object>} Import result
 */
async function processImport(file) {
    // Step 1: Read file
    const jsonData = await readJSONFile(file);

    // Step 2: Validate
    const validation = validateJSON(jsonData);
    if (!validation.valid) {
        return {
            success: false,
            errors: validation.errors,
            warnings: validation.warnings,
            message: 'Validation failed. Please fix errors and try again.',
        };
    }

    // Step 3: Import
    const result = await importQuestions(jsonData);
    result.warnings = validation.warnings;

    return result;
}

/**
 * Download the sample template JSON file
 */
function downloadTemplate() {
    fetch('assets/sample-test.json')
        .then(res => res.json())
        .then(data => {
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'gate-da-question-template.json';
            a.click();
            URL.revokeObjectURL(url);
            showToast('Template downloaded!', 'success');
        })
        .catch(() => {
            showToast('Failed to download template', 'error');
        });
}

/**
 * Delete a question bank and all its questions
 * @param {number} bankId
 * @returns {Promise<void>}
 */
async function deleteQuestionBank(bankId) {
    await ensureDB();
    
    // Delete all questions with this bankId
    const questions = await dbGetByIndex('questions', 'bankId', bankId);
    for (const q of questions) {
        await dbDelete('questions', q.qid);
    }
    
    // Delete the bank itself
    await dbDelete('questionBanks', bankId);
}

/* ═══════════════════════════════════════════════════════════
   IMPORT PAGE UI CONTROLLER
   ═══════════════════════════════════════════════════════════ */

/**
 * Initialize the import page
 */
async function initImportPage() {
    await ensureDB();
    initNavbar();
    initShortcuts();
    setupDropZone();
    await loadQuestionBanks();
}

/**
 * Setup drag-and-drop zone
 */
function setupDropZone() {
    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('file-input');

    if (!dropZone || !fileInput) return;

    // Drag events
    ['dragenter', 'dragover'].forEach(evt => {
        dropZone.addEventListener(evt, (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropZone.classList.add('drag-over');
        });
    });

    ['dragleave', 'drop'].forEach(evt => {
        dropZone.addEventListener(evt, (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropZone.classList.remove('drag-over');
        });
    });

    dropZone.addEventListener('drop', (e) => {
        const files = e.dataTransfer.files;
        if (files.length > 0) handleFileUpload(files[0]);
    });

    // Click to upload
    dropZone.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            handleFileUpload(e.target.files[0]);
            e.target.value = ''; // Reset for re-upload
        }
    });
}

/**
 * Handle file upload processing
 * @param {File} file
 */
async function handleFileUpload(file) {
    const resultsDiv = document.getElementById('import-results');
    const progressDiv = document.getElementById('import-progress');

    // Show progress
    progressDiv.classList.remove('hidden');
    progressDiv.innerHTML = `
        <div class="flex items-center gap-3">
            <div class="spinner spinner-sm"></div>
            <span>Importing ${file.name}...</span>
        </div>
    `;

    resultsDiv.innerHTML = '';

    try {
        const result = await processImport(file);

        progressDiv.classList.add('hidden');

        if (result.success) {
            resultsDiv.innerHTML = `
                <div class="import-result import-result-success animate-fade-in-up">
                    <div class="import-result-icon">✓</div>
                    <div class="import-result-content">
                        <h4>${result.testName}</h4>
                        <p>${result.message}</p>
                        ${result.warnings && result.warnings.length > 0 ? `
                            <details class="import-warnings">
                                <summary>⚠ ${result.warnings.length} warning(s)</summary>
                                <ul>${result.warnings.map(w => `<li>${w}</li>`).join('')}</ul>
                            </details>
                        ` : ''}
                        ${result.duplicatesSkipped > 0 ? `
                            <details class="import-duplicates">
                                <summary>📋 ${result.duplicatesSkipped} duplicate(s) skipped</summary>
                                <ul>${(result.duplicatesList || []).map(d => `<li>Q${d.index + 1}: ${d.question}</li>`).join('')}</ul>
                            </details>
                        ` : ''}
                    </div>
                </div>
            `;
            showToast(result.message, 'success');
            await loadQuestionBanks();
        } else {
            resultsDiv.innerHTML = `
                <div class="import-result import-result-error animate-fade-in-up">
                    <div class="import-result-icon">✕</div>
                    <div class="import-result-content">
                        <h4>Import Failed</h4>
                        <p>${result.message}</p>
                        <ul class="error-list">${result.errors.map(e => `<li>❌ ${e}</li>`).join('')}</ul>
                        ${result.warnings && result.warnings.length > 0 ? `
                            <ul class="warning-list">${result.warnings.map(w => `<li>⚠ ${w}</li>`).join('')}</ul>
                        ` : ''}
                    </div>
                </div>
            `;
            showToast('Import failed — check errors below', 'error');
        }
    } catch (err) {
        progressDiv.classList.add('hidden');
        resultsDiv.innerHTML = `
            <div class="import-result import-result-error animate-fade-in-up">
                <div class="import-result-icon">✕</div>
                <div class="import-result-content">
                    <h4>Error</h4>
                    <p>${err.message}</p>
                </div>
            </div>
        `;
        showToast('Import error: ' + err.message, 'error');
    }
}

/**
 * Load and display all imported question banks
 */
async function loadQuestionBanks() {
    const container = document.getElementById('question-banks');
    if (!container) return;

    const banks = await dbGetAll('questionBanks');
    const allQuestions = await dbGetAll('questions');

    if (banks.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">📦</div>
                <div class="empty-title">No Question Banks</div>
                <div class="empty-text">Upload a JSON file to create your first question bank</div>
            </div>
        `;
        return;
    }

    // Sort by import date (newest first)
    banks.sort((a, b) => b.importDate - a.importDate);

    // Build subject stats
    const subjectCounts = {};
    allQuestions.forEach(q => {
        subjectCounts[q.subject] = (subjectCounts[q.subject] || 0) + 1;
    });

    container.innerHTML = `
        <div class="banks-summary">
            <div class="stat-card">
                <div class="stat-icon" style="background: var(--primary-glow); color: var(--primary);">📚</div>
                <div class="stat-value">${banks.length}</div>
                <div class="stat-label">Question Banks</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon" style="background: var(--success-bg); color: var(--success);">❓</div>
                <div class="stat-value">${allQuestions.length}</div>
                <div class="stat-label">Total Questions</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon" style="background: var(--info-bg); color: var(--info);">📖</div>
                <div class="stat-value">${Object.keys(subjectCounts).length}</div>
                <div class="stat-label">Subjects</div>
            </div>
        </div>

        <div class="banks-list">
            ${banks.map(bank => {
                const bankQuestions = allQuestions.filter(q => q.bankId === bank.id);
                const subjects = [...new Set(bankQuestions.map(q => q.subject))];
                return `
                    <div class="bank-card card animate-fade-in-up" id="bank-${bank.id}">
                        <div class="card-header">
                            <div>
                                <h4 class="card-title">${bank.name}</h4>
                                <p class="text-sm text-tertiary">${formatDate(bank.importDate)}</p>
                            </div>
                            <div class="flex gap-2">
                                <button class="btn btn-sm btn-primary" onclick="startTestFromBank(${bank.id})">▶ Start Test</button>
                                <button class="btn btn-sm btn-danger" onclick="confirmDeleteBank(${bank.id}, '${bank.name.replace(/'/g, "\\'")}')">🗑</button>
                            </div>
                        </div>
                        <div class="bank-stats flex gap-4 flex-wrap">
                            <span class="badge badge-primary">${bankQuestions.length} Questions</span>
                            <span class="badge badge-info">${bank.duration || 180} min</span>
                            <span class="badge badge-success">${bank.totalMarks || bankQuestions.reduce((s, q) => s + (q.marks || 1), 0)} marks</span>
                        </div>
                        <div class="bank-subjects mt-4">
                            ${subjects.map(s => `<span class="chip">${s}</span>`).join('')}
                        </div>
                    </div>
                `;
            }).join('')}
        </div>
    `;
}

/**
 * Confirm and delete a question bank
 */
async function confirmDeleteBank(bankId, bankName) {
    if (!confirm(`Delete "${bankName}" and all its questions? This cannot be undone.`)) return;

    try {
        await deleteQuestionBank(bankId);
        showToast(`Deleted "${bankName}"`, 'success');
        await loadQuestionBanks();
    } catch (err) {
        showToast('Failed to delete: ' + err.message, 'error');
    }
}

/**
 * Start a test from an imported question bank
 */
function startTestFromBank(bankId) {
    showPreTestModal('bank', bankId);
}

/* ═══════════════════════════════════════════════════════════
   BACKUP & RESTORE
   ═══════════════════════════════════════════════════════════ */

/**
 * Export full database as a JSON file
 */
async function exportFullBackup() {
    try {
        await ensureDB();
        showToast('Preparing backup...', 'info');
        
        const data = {
            _type: 'GATE_DA_BACKUP',
            _version: 1,
            _timestamp: Date.now(),
            questions: await dbGetAll('questions'),
            questionBanks: await dbGetAll('questionBanks'),
            testAttempts: await dbGetAll('testAttempts'),
            testTemplates: await dbGetAll('testTemplates')
        };
        
        const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `gate-da-backup-${formatShortDate(Date.now()).replace(/\\s/g, '-')}.json`;
        a.click();
        URL.revokeObjectURL(url);
        
        showToast('Backup exported successfully!', 'success');
    } catch (err) {
        showToast('Failed to export backup: ' + err.message, 'error');
    }
}

let restoreFile = null;

/**
 * Handle file selection for restore
 */
function handleRestoreSelection(event) {
    const file = event.target.files[0];
    const btn = document.getElementById('btn-restore');
    if (file) {
        restoreFile = file;
        btn.disabled = false;
        btn.classList.replace('btn-secondary', 'btn-primary');
    } else {
        restoreFile = null;
        btn.disabled = true;
        btn.classList.replace('btn-primary', 'btn-secondary');
    }
}

/**
 * Confirm and restore the selected backup
 */
async function confirmAndRestoreBackup() {
    if (!restoreFile) return;
    
    if (!confirm('WARNING: Restoring a backup will overwrite ALL your current questions, banks, and test history. This action cannot be undone. Are you absolutely sure you want to proceed?')) {
        return;
    }
    
    try {
        showToast('Reading backup file...', 'info');
        const data = await readJSONFile(restoreFile);
        
        if (data._type !== 'GATE_DA_BACKUP') {
            throw new Error('Invalid backup file. Missing GATE_DA_BACKUP signature.');
        }
        
        showToast('Restoring data...', 'info');
        await ensureDB();
        
        // Clear all stores
        await dbClear('questions');
        await dbClear('questionBanks');
        await dbClear('testAttempts');
        await dbClear('testTemplates');
        
        // Restore all stores
        if (data.questions?.length) await dbAddBatch('questions', data.questions);
        if (data.questionBanks?.length) await dbAddBatch('questionBanks', data.questionBanks);
        if (data.testAttempts?.length) await dbAddBatch('testAttempts', data.testAttempts);
        if (data.testTemplates?.length) await dbAddBatch('testTemplates', data.testTemplates);
        
        showToast('Restore completed successfully! Reloading...', 'success');
        setTimeout(() => window.location.reload(), 1500);
        
    } catch (err) {
        showToast('Failed to restore: ' + err.message, 'error');
    }
}
