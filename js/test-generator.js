/* ═══════════════════════════════════════════════════════════
   GATE DA 2027 Mock Test — Test Generator
   Random test generation from question bank with filters
   ═══════════════════════════════════════════════════════════ */

/**
 * Generate a random test from the question bank
 * @param {Object} config - Test configuration
 * @param {string} config.testName - Name for the test
 * @param {number} config.totalQuestions - Number of questions
 * @param {number} config.duration - Duration in minutes
 * @param {Array<string>} config.subjects - Filter by subjects (empty = all)
 * @param {Array<string>} config.topics - Filter by topics (empty = all)
 * @param {Object} config.marksDistribution - { 1: count, 2: count } or null
 * @returns {Promise<Object>} Test configuration ready for exam engine
 */
async function generateRandomTest(config) {
    await ensureDB();

    let questions = await dbGetAll('questions');

    // Apply subject filter
    if (config.subjects && config.subjects.length > 0) {
        questions = questions.filter(q => config.subjects.includes(q.subject));
    }

    // Apply topic filter
    if (config.topics && config.topics.length > 0) {
        questions = questions.filter(q => config.topics.includes(q.topic));
    }

    if (questions.length === 0) {
        throw new Error('No questions found matching the selected filters');
    }

    // Shuffle
    shuffleArray(questions);

    // Apply marks distribution if specified
    let selectedQuestions;
    if (config.marksDistribution) {
        selectedQuestions = [];
        const oneMarkQ = questions.filter(q => q.marks === 1);
        const twoMarkQ = questions.filter(q => q.marks === 2);
        shuffleArray(oneMarkQ);
        shuffleArray(twoMarkQ);

        const oneCount = Math.min(config.marksDistribution[1] || 0, oneMarkQ.length);
        const twoCount = Math.min(config.marksDistribution[2] || 0, twoMarkQ.length);

        selectedQuestions.push(...oneMarkQ.slice(0, oneCount));
        selectedQuestions.push(...twoMarkQ.slice(0, twoCount));
        shuffleArray(selectedQuestions);
    } else {
        const count = Math.min(config.totalQuestions || 30, questions.length);
        selectedQuestions = questions.slice(0, count);
    }

    if (selectedQuestions.length === 0) {
        throw new Error('Could not generate test with the specified constraints');
    }

    return {
        testName: config.testName || `Random Test — ${formatShortDate(Date.now())}`,
        duration: config.duration || Math.ceil(selectedQuestions.length * 2.5),
        questions: selectedQuestions,
        bankId: null, // Mixed source
    };
}

/**
 * Generate a subject-wise test
 * @param {string} subject - Subject name
 * @param {number} duration - Duration in minutes (auto-calculated if not provided)
 * @returns {Promise<Object>}
 */
async function generateSubjectTest(subject) {
    await ensureDB();

    const questions = await dbGetByIndex('questions', 'subject', subject);
    if (questions.length === 0) {
        throw new Error(`No questions found for subject: ${subject}`);
    }

    shuffleArray(questions);

    // Auto-calculate duration: 2.5 minutes per question
    const duration = Math.ceil(questions.length * 2.5);

    return {
        testName: `${subject} — Practice Test`,
        duration,
        questions,
        bankId: null,
    };
}

/**
 * Generate a topic-wise test
 * @param {string} topic - Topic name
 * @returns {Promise<Object>}
 */
async function generateTopicTest(topic) {
    await ensureDB();

    const questions = await dbGetByIndex('questions', 'topic', topic);
    if (questions.length === 0) {
        throw new Error(`No questions found for topic: ${topic}`);
    }

    shuffleArray(questions);
    const duration = Math.ceil(questions.length * 2.5);

    return {
        testName: `${topic} — Practice Test`,
        duration,
        questions,
        bankId: null,
    };
}

/**
 * Get available subjects and their question counts
 * @returns {Promise<Object>} { subject: count }
 */
async function getSubjectStats() {
    await ensureDB();
    const questions = await dbGetAll('questions');
    const stats = {};
    questions.forEach(q => {
        const subject = q.subject || 'General';
        stats[subject] = (stats[subject] || 0) + 1;
    });
    return stats;
}

/**
 * Get available subjects, their question counts, and topics under them
 * @returns {Promise<Object>} { subject: { count, topics: { topic: count } } }
 */
async function getSubjectAndTopicStats() {
    await ensureDB();
    const questions = await dbGetAll('questions');
    const stats = {};
    questions.forEach(q => {
        const subject = q.subject || 'General';
        const topic = q.topic || 'General';
        
        if (!stats[subject]) {
            stats[subject] = { count: 0, topics: {} };
        }
        stats[subject].count++;
        
        if (!stats[subject].topics[topic]) {
            stats[subject].topics[topic] = 0;
        }
        stats[subject].topics[topic]++;
    });
    return stats;
}

/**
 * Get available topics and their question counts
 * @returns {Promise<Object>} { topic: count }
 */
async function getTopicStats() {
    await ensureDB();
    const questions = await dbGetAll('questions');
    const stats = {};
    questions.forEach(q => {
        const topic = q.topic || 'General';
        stats[topic] = (stats[topic] || 0) + 1;
    });
    return stats;
}

/**
 * Start a generated test
 * @param {Object} testConfig - Generated test configuration
 */
function startGeneratedTest(testConfig) {
    sessionStorage.setItem('customTestData', JSON.stringify(testConfig));
    window.location.href = 'exam.html?custom=1';
}
