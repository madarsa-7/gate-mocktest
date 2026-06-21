/* ═══════════════════════════════════════════════════════════
   GATE DA 2027 Mock Test — Analytics Dashboard
   Aggregates data and renders Chart.js visualizations
   ═══════════════════════════════════════════════════════════ */

let analyticsData = null;
let chartInstances = {};

/**
 * Initialize the analytics page
 */
async function initAnalyticsPage() {
    await ensureDB();
    initNavbar();
    initShortcuts();

    const attempts = await dbGetAll('testAttempts');

    if (attempts.length === 0) {
        document.getElementById('analytics-container').innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">📊</div>
                <div class="empty-title">No Analytics Data</div>
                <div class="empty-text">Complete at least one mock test to see analytics</div>
                <a href="import.html" class="btn btn-primary mt-4">📥 Import Questions & Start</a>
            </div>
        `;
        return;
    }

    analyticsData = computeAnalytics(attempts);
    renderAnalyticsSummary();
    renderCharts();
}

/* ═══════════════════════════════════════════════════════════
   DATA COMPUTATION
   ═══════════════════════════════════════════════════════════ */

function computeAnalytics(attempts) {
    // Sort by date
    const sorted = [...attempts].sort((a, b) => a.date - b.date);

    const totalTests = sorted.length;
    const scores = sorted.map(a => a.results.totalScore);
    const maxScores = sorted.map(a => a.results.maxScore);
    const accuracies = sorted.map(a => parseFloat(a.results.accuracy));

    const avgScore = scores.reduce((s, v) => s + v, 0) / totalTests;
    const bestScore = Math.max(...scores);
    const worstScore = Math.min(...scores);
    const avgAccuracy = accuracies.reduce((s, v) => s + v, 0) / totalTests;

    // Score trend data
    const trendLabels = sorted.map((a, i) => `Test ${i + 1}`);
    const trendScores = scores;
    const trendAccuracies = accuracies;
    const trendDates = sorted.map(a => formatShortDate(a.date));

    // Subject-wise aggregation
    const subjectStats = {};
    sorted.forEach(attempt => {
        const sw = attempt.results.subjectWise || {};
        Object.entries(sw).forEach(([subject, data]) => {
            if (!subjectStats[subject]) {
                subjectStats[subject] = { correct: 0, wrong: 0, unattempted: 0, total: 0, score: 0, maxScore: 0 };
            }
            subjectStats[subject].correct += data.correct;
            subjectStats[subject].wrong += data.wrong;
            subjectStats[subject].unattempted += data.unattempted;
            subjectStats[subject].total += data.total;
            subjectStats[subject].score += data.score;
            subjectStats[subject].maxScore += data.maxScore;
        });
    });

    // Topic-wise aggregation
    const topicStats = {};
    sorted.forEach(attempt => {
        const tw = attempt.results.topicWise || {};
        Object.entries(tw).forEach(([key, data]) => {
            if (!topicStats[key]) {
                topicStats[key] = { ...data, correct: 0, wrong: 0, unattempted: 0, total: 0, score: 0, maxScore: 0 };
            }
            topicStats[key].correct += data.correct;
            topicStats[key].wrong += data.wrong;
            topicStats[key].unattempted += data.unattempted;
            topicStats[key].total += data.total;
            topicStats[key].score += data.score;
            topicStats[key].maxScore += data.maxScore;
        });
    });

    // Question type stats
    const typeStats = { MCQ: { correct: 0, wrong: 0, total: 0 }, MSQ: { correct: 0, wrong: 0, total: 0 }, NAT: { correct: 0, wrong: 0, total: 0 } };
    sorted.forEach(attempt => {
        (attempt.results.perQuestion || []).forEach(pq => {
            const type = (pq.question.type || 'MCQ').toUpperCase();
            if (typeStats[type]) {
                typeStats[type].total++;
                if (pq.status === 'correct') typeStats[type].correct++;
                else if (pq.status === 'wrong') typeStats[type].wrong++;
            }
        });
    });

    return {
        totalTests,
        avgScore: avgScore.toFixed(1),
        bestScore: bestScore.toFixed(1),
        worstScore: worstScore.toFixed(1),
        avgAccuracy: avgAccuracy.toFixed(1),
        trendLabels,
        trendDates,
        trendScores,
        trendAccuracies,
        subjectStats,
        topicStats,
        typeStats,
        totalCorrect: sorted.reduce((s, a) => s + a.results.correct, 0),
        totalWrong: sorted.reduce((s, a) => s + a.results.wrong, 0),
        totalUnattempted: sorted.reduce((s, a) => s + a.results.unattempted, 0),
    };
}

/* ═══════════════════════════════════════════════════════════
   SUMMARY CARDS
   ═══════════════════════════════════════════════════════════ */

function renderAnalyticsSummary() {
    const container = document.getElementById('analytics-summary');
    const d = analyticsData;

    container.innerHTML = `
        <div class="grid-4 animate-fade-in-up">
            <div class="stat-card">
                <div class="stat-icon" style="background: var(--primary-glow); color: var(--primary);">📝</div>
                <div class="stat-value">${d.totalTests}</div>
                <div class="stat-label">Total Tests</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon" style="background: var(--success-bg); color: var(--success);">⭐</div>
                <div class="stat-value">${d.bestScore}</div>
                <div class="stat-label">Best Score</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon" style="background: var(--info-bg); color: var(--info);">📊</div>
                <div class="stat-value">${d.avgScore}</div>
                <div class="stat-label">Average Score</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon" style="background: var(--warning-bg); color: var(--warning);">🎯</div>
                <div class="stat-value">${d.avgAccuracy}%</div>
                <div class="stat-label">Average Accuracy</div>
            </div>
        </div>
    `;
}

/* ═══════════════════════════════════════════════════════════
   CHART RENDERING (Chart.js)
   ═══════════════════════════════════════════════════════════ */

function renderCharts() {
    const d = analyticsData;
    const isDark = getTheme() === 'dark';
    const gridColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
    const textColor = isDark ? '#94a3b8' : '#475569';

    // Shared defaults
    Chart.defaults.color = textColor;
    Chart.defaults.borderColor = gridColor;
    Chart.defaults.font.family = "'Inter', sans-serif";

    renderScoreTrendChart(d, gridColor, textColor);
    renderSubjectAccuracyChart(d, gridColor, textColor);
    renderTypePerformanceChart(d);
    renderProgressChart(d, gridColor, textColor);
    renderTopicChart(d, gridColor, textColor);
}

function destroyChart(id) {
    if (chartInstances[id]) {
        chartInstances[id].destroy();
        delete chartInstances[id];
    }
}

/**
 * Score Trend — Line Chart
 */
function renderScoreTrendChart(d, gridColor, textColor) {
    const canvas = document.getElementById('chart-score-trend');
    if (!canvas) return;
    destroyChart('scoreTrend');

    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 0, 300);
    gradient.addColorStop(0, 'rgba(99, 102, 241, 0.3)');
    gradient.addColorStop(1, 'rgba(99, 102, 241, 0.0)');

    chartInstances.scoreTrend = new Chart(ctx, {
        type: 'line',
        data: {
            labels: d.trendDates.length > 0 ? d.trendDates : d.trendLabels,
            datasets: [
                {
                    label: 'Score',
                    data: d.trendScores,
                    borderColor: '#6366f1',
                    backgroundColor: gradient,
                    fill: true,
                    tension: 0.4,
                    pointBackgroundColor: '#6366f1',
                    pointBorderColor: '#fff',
                    pointBorderWidth: 2,
                    pointRadius: 5,
                    pointHoverRadius: 7,
                },
                {
                    label: 'Accuracy %',
                    data: d.trendAccuracies,
                    borderColor: '#22c55e',
                    backgroundColor: 'transparent',
                    borderDash: [5, 5],
                    tension: 0.4,
                    pointBackgroundColor: '#22c55e',
                    pointRadius: 4,
                    yAxisID: 'y1',
                }
            ],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { position: 'top' },
                title: { display: false },
            },
            scales: {
                y: { 
                    beginAtZero: true, 
                    grid: { color: gridColor },
                    title: { display: true, text: 'Score' }
                },
                y1: {
                    position: 'right',
                    beginAtZero: true,
                    max: 100,
                    grid: { drawOnChartArea: false },
                    title: { display: true, text: 'Accuracy %' }
                },
                x: { grid: { color: gridColor } },
            },
        },
    });
}

/**
 * Subject-wise Accuracy — Horizontal Bar Chart
 */
function renderSubjectAccuracyChart(d, gridColor, textColor) {
    const canvas = document.getElementById('chart-subject-accuracy');
    if (!canvas) return;
    destroyChart('subjectAccuracy');

    const subjects = Object.keys(d.subjectStats);
    const accuracies = subjects.map(s => {
        const data = d.subjectStats[s];
        return data.correct + data.wrong > 0 
            ? ((data.correct / (data.correct + data.wrong)) * 100).toFixed(1) 
            : 0;
    });

    const colors = [
        '#6366f1', '#22c55e', '#f59e0b', '#ef4444', '#a855f7',
        '#3b82f6', '#ec4899', '#14b8a6', '#f97316', '#8b5cf6',
        '#06b6d4', '#84cc16'
    ];

    chartInstances.subjectAccuracy = new Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: {
            labels: subjects,
            datasets: [{
                label: 'Accuracy %',
                data: accuracies,
                backgroundColor: subjects.map((_, i) => colors[i % colors.length] + '40'),
                borderColor: subjects.map((_, i) => colors[i % colors.length]),
                borderWidth: 2,
                borderRadius: 6,
            }],
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { 
                    beginAtZero: true, 
                    max: 100,
                    grid: { color: gridColor },
                    title: { display: true, text: 'Accuracy %' }
                },
                y: { grid: { display: false } },
            },
        },
    });
}

/**
 * Question Type Performance — Doughnut Chart
 */
function renderTypePerformanceChart(d) {
    const canvas = document.getElementById('chart-type-performance');
    if (!canvas) return;
    destroyChart('typePerformance');

    const types = ['MCQ', 'MSQ', 'NAT'];
    const correctData = types.map(t => d.typeStats[t].correct);
    const wrongData = types.map(t => d.typeStats[t].wrong);
    const totalData = types.map(t => d.typeStats[t].total);

    chartInstances.typePerformance = new Chart(canvas.getContext('2d'), {
        type: 'doughnut',
        data: {
            labels: types.map((t, i) => `${t} (${totalData[i]})`),
            datasets: [{
                label: 'Correct',
                data: correctData,
                backgroundColor: ['rgba(99, 102, 241, 0.8)', 'rgba(34, 197, 94, 0.8)', 'rgba(245, 158, 11, 0.8)'],
                borderColor: ['#6366f1', '#22c55e', '#f59e0b'],
                borderWidth: 2,
                hoverOffset: 8,
            }],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '65%',
            plugins: {
                legend: { position: 'bottom' },
                tooltip: {
                    callbacks: {
                        label: (ctx) => {
                            const idx = ctx.dataIndex;
                            return `${types[idx]}: ${correctData[idx]}/${totalData[idx]} correct`;
                        }
                    }
                }
            },
        },
    });
}

/**
 * Progress Over Time — Area Chart
 */
function renderProgressChart(d, gridColor, textColor) {
    const canvas = document.getElementById('chart-progress');
    if (!canvas) return;
    destroyChart('progress');

    // Compute running average
    const runningAvg = [];
    let sum = 0;
    d.trendScores.forEach((s, i) => {
        sum += s;
        runningAvg.push(sum / (i + 1));
    });

    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 0, 250);
    gradient.addColorStop(0, 'rgba(34, 197, 94, 0.2)');
    gradient.addColorStop(1, 'rgba(34, 197, 94, 0.0)');

    chartInstances.progress = new Chart(ctx, {
        type: 'line',
        data: {
            labels: d.trendDates.length > 0 ? d.trendDates : d.trendLabels,
            datasets: [
                {
                    label: 'Score',
                    data: d.trendScores,
                    borderColor: '#6366f1',
                    backgroundColor: 'transparent',
                    tension: 0.3,
                    pointRadius: 4,
                },
                {
                    label: 'Running Average',
                    data: runningAvg,
                    borderColor: '#22c55e',
                    backgroundColor: gradient,
                    fill: true,
                    tension: 0.4,
                    pointRadius: 0,
                    borderWidth: 2,
                }
            ],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'top' } },
            scales: {
                y: { beginAtZero: true, grid: { color: gridColor } },
                x: { grid: { color: gridColor } },
            },
        },
    });
}

/**
 * Topic-wise Accuracy — Grouped Bar Chart
 */
function renderTopicChart(d, gridColor, textColor) {
    const canvas = document.getElementById('chart-topic');
    if (!canvas) return;
    destroyChart('topic');

    const topics = Object.entries(d.topicStats);
    if (topics.length === 0) return;

    // Limit to top 15 topics by total questions
    const topTopics = topics.sort((a, b) => b[1].total - a[1].total).slice(0, 15);

    const labels = topTopics.map(([key]) => {
        const parts = key.split(' > ');
        return parts.length > 1 ? parts[1] : parts[0];
    });

    const correctValues = topTopics.map(([, data]) => data.correct);
    const wrongValues = topTopics.map(([, data]) => data.wrong);

    chartInstances.topic = new Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: {
            labels,
            datasets: [
                {
                    label: 'Correct',
                    data: correctValues,
                    backgroundColor: 'rgba(34, 197, 94, 0.7)',
                    borderRadius: 4,
                },
                {
                    label: 'Wrong',
                    data: wrongValues,
                    backgroundColor: 'rgba(239, 68, 68, 0.7)',
                    borderRadius: 4,
                }
            ],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'top' } },
            scales: {
                y: { beginAtZero: true, grid: { color: gridColor }, ticks: { stepSize: 1 } },
                x: { grid: { display: false } },
            },
        },
    });
}

/* ═══════════════════════════════════════════════════════════
   PAGE INIT
   ═══════════════════════════════════════════════════════════ */

document.addEventListener('DOMContentLoaded', initAnalyticsPage);
