/* ═══════════════════════════════════════════════════════════
   GATE DA 2027 Mock Test — Question Bank Explorer
   Allows searching and exploring subjects, topics, and questions
   ═══════════════════════════════════════════════════════════ */

let allQuestions = [];
let subjectStats = {};

document.addEventListener('DOMContentLoaded', async () => {
    await ensureDB();
    initNavbar();
    initShortcuts();

    await loadData();
    renderExplorer();

    // Setup search listener
    document.getElementById('search-input').addEventListener('input', debounce((e) => {
        renderExplorer(e.target.value.toLowerCase());
    }, 300));
});

async function loadData() {
    allQuestions = await dbGetAll('questions');
    subjectStats = await getSubjectAndTopicStats();

    // Render high level stats
    const totalQ = allQuestions.length;
    const totalSubjects = Object.keys(subjectStats).length;
    let totalTopics = 0;
    Object.values(subjectStats).forEach(s => totalTopics += Object.keys(s.topics).length);

    document.getElementById('bank-stats').innerHTML = `
        <div class="stat-card" style="padding: var(--sp-3); border-color: var(--border-secondary);">
            <div class="text-sm text-tertiary">Total Questions</div>
            <div class="text-xl font-bold" style="color: var(--primary)">${totalQ}</div>
        </div>
        <div class="stat-card" style="padding: var(--sp-3); border-color: var(--border-secondary);">
            <div class="text-sm text-tertiary">Subjects</div>
            <div class="text-xl font-bold" style="color: var(--info)">${totalSubjects}</div>
        </div>
        <div class="stat-card" style="padding: var(--sp-3); border-color: var(--border-secondary);">
            <div class="text-sm text-tertiary">Topics</div>
            <div class="text-xl font-bold" style="color: var(--warning)">${totalTopics}</div>
        </div>
    `;
}

function renderExplorer(searchQuery = '') {
    const container = document.getElementById('bank-explorer');

    if (allQuestions.length === 0) {
        container.innerHTML = `
            <div class="empty-state" style="padding: var(--sp-8);">
                <div class="empty-icon">📦</div>
                <div class="empty-title">No Questions Found</div>
                <div class="empty-text">Import your first question bank to get started</div>
                <a href="import.html" class="btn btn-primary mt-4">📥 Import Questions</a>
            </div>
        `;
        return;
    }

    // Filter logic
    let filteredStats = {};
    if (searchQuery) {
        allQuestions.forEach(q => {
            const subject = q.subject || 'General';
            const topic = q.topic || 'General';
            const text = (q.question || '').toLowerCase();

            const matches = subject.toLowerCase().includes(searchQuery) ||
                            topic.toLowerCase().includes(searchQuery) ||
                            text.includes(searchQuery);
            
            if (matches) {
                if (!filteredStats[subject]) {
                    filteredStats[subject] = { count: 0, topics: {} };
                }
                filteredStats[subject].count++;
                
                if (!filteredStats[subject].topics[topic]) {
                    filteredStats[subject].topics[topic] = 0;
                }
                filteredStats[subject].topics[topic]++;
            }
        });
    } else {
        filteredStats = subjectStats;
    }

    const subjects = Object.entries(filteredStats).sort((a, b) => b[1].count - a[1].count);

    if (subjects.length === 0) {
        container.innerHTML = `
            <div class="empty-state" style="padding: var(--sp-8);">
                <div class="empty-icon">🔍</div>
                <div class="empty-title">No Results</div>
                <div class="empty-text">No subjects or topics match your search.</div>
            </div>
        `;
        return;
    }

    container.innerHTML = `
        <div class="subject-accordion">
            ${subjects.map(([subject, data]) => {
                const topics = Object.entries(data.topics).sort((a, b) => b[1] - a[1]);
                return `
                <div class="subject-group" style="margin-bottom: var(--sp-4); border: 1px solid var(--border-secondary); border-radius: var(--radius-md); overflow: hidden;">
                    <div class="subject-header" style="background: var(--bg-tertiary); padding: var(--sp-4); display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--border-secondary);">
                        <h4 style="margin:0; font-size: var(--fs-lg); color: var(--primary);">${subject} <span class="badge badge-primary ml-2">${data.count} Q</span></h4>
                        <button class="btn btn-sm btn-secondary" onclick="startSubjectTest('${subject.replace(/'/g, "\\'")}')">▶ Take Subject Test</button>
                    </div>
                    <div class="topic-list" style="padding: var(--sp-4); background: var(--bg-primary); display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: var(--sp-4);">
                        ${topics.map(([topic, count]) => `
                            <div class="topic-card card-glass" style="border: 1px solid var(--border-secondary); border-radius: var(--radius-md); padding: var(--sp-4); display: flex; flex-direction: column; justify-content: space-between; background: var(--bg-secondary); transition: all 0.2s;">
                                <div style="margin-bottom: var(--sp-3);">
                                    <div class="text-md font-bold mb-1" style="color: var(--text-primary);">${topic}</div>
                                    <div class="text-sm" style="color: var(--text-tertiary);">${count} Questions</div>
                                </div>
                                <button class="btn btn-sm btn-ghost" style="color: var(--primary); border: 1px solid var(--primary); align-self: flex-start; width: 100%; justify-content: center;" onclick="startTopicTest('${topic.replace(/'/g, "\\'")}')">Start Topic Test</button>
                            </div>
                        `).join('')}
                    </div>
                </div>
                `;
            }).join('')}
        </div>
    `;
}

async function startSubjectTest(subject) {
    try {
        const testConfig = await generateSubjectTest(subject);
        showPreTestModal('custom', testConfig);
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function startTopicTest(topic) {
    try {
        const testConfig = await generateTopicTest(topic);
        showPreTestModal('custom', testConfig);
    } catch (err) {
        showToast(err.message, 'error');
    }
}
