const Charts = {
    init: () => {
        document.addEventListener('DOMContentLoaded', function() {
            const token = localStorage.getItem('authToken');
            if (!token) {
                window.location.href = 'login.html';
                return;
            }
        
            Auth.checkExistingLogin();
           
            setTimeout(() => {
                if (Auth.authToken && typeof Dashboard !== 'undefined') {
                    Dashboard.loadUserData().catch(error => {
                        console.error('Failed to load dashboard data:', error);
                        Auth.logout();
                    });
                }
            }, 100);
        });
    },
   
    generateCharts: () => {
        try {
            Charts.generateXPChart();
            Charts.generateLevelChart();
        } catch (error) {
            console.log('Charts generation failed:', error);
        }
    },

    generateXPChart: () => {
        const xpChart = document.getElementById('xpChart');
        if (!xpChart) {
            console.log('XP Chart element not found, skipping...');
            return;
        }

        // Use the allXP data for monthly breakdown
        const allXP = Dashboard.userData.transactions.filter(t => t.type === 'xp') || [];
        xpChart.innerHTML = '';
        
        if (allXP.length === 0) {
            xpChart.innerHTML = '<text x="250" y="150" text-anchor="middle" class="fill-gray-500 dark:fill-gray-400">No XP data available</text>';
            return;
        }

        const monthlyData = new Map();
        allXP.forEach(t => {
            const date = new Date(t.createdAt);
            const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
            const monthName = date.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
            
            if (!monthlyData.has(monthKey)) {
                monthlyData.set(monthKey, { month: monthName, xp: 0, date: new Date(date.getFullYear(), date.getMonth()) });
            }
            monthlyData.get(monthKey).xp += t.amount || 0;
        });

        const sortedData = Array.from(monthlyData.values())
            .sort((a, b) => a.date - b.date)
            .slice(-12);

        if (sortedData.length === 0) {
            xpChart.innerHTML = '<text x="250" y="150" text-anchor="middle" class="fill-gray-500 dark:fill-gray-400">No monthly data available</text>';
            return;
        }

        const width = 500;
        const height = 300;
        const margin = { top: 30, right: 30, bottom: 80, left: 80 };
        const chartWidth = width - margin.left - margin.right;
        const chartHeight = height - margin.top - margin.bottom;

        const maxXP = Math.max(...sortedData.map(d => d.xp));
        const barWidth = chartWidth / sortedData.length;

        // Grid lines with K-notation
        const gridLines = [];
        for (let i = 0; i <= 4; i++) {
            const y = margin.top + (chartHeight / 4) * i;
            const value = maxXP - (maxXP / 4) * i;
            const formattedValue = Dashboard.formatNumberShort(value);
            gridLines.push(`
                <line x1="${margin.left}" y1="${y}" x2="${width - margin.right}" y2="${y}" 
                      stroke="currentColor" stroke-opacity="0.1" class="text-gray-400" />
                <text x="${margin.left - 10}" y="${y + 5}" text-anchor="end" 
                      class="text-xs fill-gray-500 dark:fill-gray-400">${formattedValue}</text>
            `);
        }

        // Bars with K-notation labels
        const bars = sortedData.map((d, i) => {
            const x = margin.left + (i * barWidth) + (barWidth * 0.1);
            const barHeight = maxXP > 0 ? (d.xp / maxXP) * chartHeight : 0;
            const y = margin.top + chartHeight - barHeight;
            const actualBarWidth = barWidth * 0.8;
            const formattedXP = Dashboard.formatNumberShort(d.xp);

            return `
                <rect x="${x}" y="${y}" width="${actualBarWidth}" height="${barHeight}" 
                      fill="url(#barGradient)" class="chart-bar" style="animation-delay: ${i * 0.1}s" />
                <text x="${x + actualBarWidth/2}" y="${height - 40}" text-anchor="middle" 
                      class="text-xs fill-gray-600 dark:fill-gray-400" transform="rotate(-45 ${x + actualBarWidth/2} ${height - 40})">${d.month}</text>
                <text x="${x + actualBarWidth/2}" y="${y - 5}" text-anchor="middle" 
                      class="text-xs fill-gray-700 dark:fill-gray-300">${formattedXP}</text>
            `;
        }).join('');

        xpChart.innerHTML = `
            <defs>
                <linearGradient id="barGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" style="stop-color:#0ea5e9;stop-opacity:1" />
                    <stop offset="100%" style="stop-color:#0284c7;stop-opacity:1" />
                </linearGradient>
            </defs>
            ${gridLines.join('')}
            ${bars}
            <text x="${width/2}" y="${height - 5}" text-anchor="middle" class="text-sm fill-gray-600 dark:fill-gray-400">Month</text>
            <text x="15" y="20" text-anchor="middle" class="text-sm fill-gray-600 dark:fill-gray-400" transform="rotate(-90 15 20)">XP</text>
        `;
    },

    getProjectProgressData: () => {
        if (!Dashboard.userData || !Dashboard.userData.progress) {
            return [];
        }

        // Filter for completed projects only (not exercises)
        const projects = Dashboard.userData.progress.filter(p => {
            return p.object?.type === 'project' && 
                   p.isDone === true && 
                   p.grade !== null && 
                   parseFloat(p.grade) >= 1.0; // Only passed projects
        });

        if (projects.length === 0) return [];

        // Group by month and count completed projects
        const monthlyData = new Map();
        
        projects.forEach(project => {
            const date = new Date(project.createdAt);
            const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
            const monthName = date.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
            
            if (!monthlyData.has(monthKey)) {
                monthlyData.set(monthKey, { 
                    month: monthName, 
                    projects: 0, 
                    date: new Date(date.getFullYear(), date.getMonth()) 
                });
            }
            monthlyData.get(monthKey).projects += 1;
        });

        // Sort by date and calculate cumulative project count
        const sortedData = Array.from(monthlyData.values())
            .sort((a, b) => a.date - b.date)
            .slice(-12);

        let cumulativeProjects = 0;
        return sortedData.map(d => {
            cumulativeProjects += d.projects;
            return {
                month: d.month,
                level: cumulativeProjects, // Use project count as "level"
                totalProjects: cumulativeProjects
            };
        });
    },

    generateLevelChart: () => {
        const levelChart = document.getElementById('levelChart');
        if (!levelChart) {
            console.log('Level Chart element not found, skipping...');
            return;
        }

        // Use the project progress data instead of XP data
        const levelData = Charts.getProjectProgressData();
        levelChart.innerHTML = '';
        
        if (levelData.length === 0) {
            levelChart.innerHTML = '<text x="250" y="150" text-anchor="middle" class="fill-gray-500 dark:fill-gray-400">No project completion data available</text>';
            return;
        }

        const width = 500;
        const height = 300;
        const margin = { top: 30, right: 30, bottom: 80, left: 60 };
        const chartWidth = width - margin.left - margin.right;
        const chartHeight = height - margin.top - margin.bottom;

        const maxProjects = Math.max(...levelData.map(d => d.level));
        const minProjects = Math.min(...levelData.map(d => d.level));
        const projectRange = maxProjects - minProjects || 1;

        // Create line path
        const points = levelData.map((d, i) => {
            const x = margin.left + (i / (levelData.length - 1)) * chartWidth;
            const y = margin.top + chartHeight - ((d.level - minProjects) / projectRange) * chartHeight;
            return `${x},${y}`;
        });

        const linePath = `M ${points.join(' L ')}`;

        // Grid lines for project count
        const gridLines = [];
        const gridSteps = Math.min(5, maxProjects - minProjects + 1);
        for (let i = 0; i <= gridSteps; i++) {
            const projects = minProjects + Math.round((projectRange / gridSteps) * i);
            const y = margin.top + chartHeight - ((projects - minProjects) / projectRange) * chartHeight;
            gridLines.push(`
                <line x1="${margin.left}" y1="${y}" x2="${width - margin.right}" y2="${y}" 
                      stroke="currentColor" stroke-opacity="0.1" class="text-gray-400" />
                <text x="${margin.left - 10}" y="${y + 5}" text-anchor="end" 
                      class="text-xs fill-gray-500 dark:fill-gray-400">${projects}</text>
            `);
        }

        // Data points
        const dataPoints = levelData.map((d, i) => {
            const x = margin.left + (i / (levelData.length - 1)) * chartWidth;
            const y = margin.top + chartHeight - ((d.level - minProjects) / projectRange) * chartHeight;
            
            return `
                <circle cx="${x}" cy="${y}" r="4" fill="#10b981" class="chart-point" style="animation-delay: ${i * 0.1}s" />
                <text x="${x}" y="${y - 10}" text-anchor="middle" class="text-xs fill-gray-700 dark:fill-gray-300">${d.level}</text>
            `;
        });

        // Month labels
        const monthLabels = levelData.map((d, i) => {
            const x = margin.left + (i / (levelData.length - 1)) * chartWidth;
            return `
                <text x="${x}" y="${height - 40}" text-anchor="middle" 
                      class="text-xs fill-gray-600 dark:fill-gray-400" transform="rotate(-45 ${x} ${height - 40})">${d.month}</text>
            `;
        });

        levelChart.innerHTML = `
            <defs>
                <linearGradient id="levelGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" style="stop-color:#10b981;stop-opacity:1" />
                    <stop offset="100%" style="stop-color:#059669;stop-opacity:1" />
                </linearGradient>
            </defs>
            ${gridLines.join('')}
            <path d="${linePath}" fill="none" stroke="url(#levelGradient)" stroke-width="3" class="chart-line" />
            ${dataPoints.join('')}
            ${monthLabels.join('')}
            <text x="${width/2}" y="${height - 5}" text-anchor="middle" class="text-sm fill-gray-600 dark:fill-gray-400">Month</text>
            <text x="15" y="20" text-anchor="middle" class="text-sm fill-gray-600 dark:fill-gray-400" transform="rotate(-90 15 20)">Level</text>
        `;
    }
};

Charts.init();
window.Charts = Charts;