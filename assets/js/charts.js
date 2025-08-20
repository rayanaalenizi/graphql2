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

    isMobile: () => {
        return window.innerWidth < 768;
    },
   
    generateCharts: () => {
        try {
            Charts.generateXPChart();
            Charts.generateSuccessChart();
            Charts.generateProjectsChart();
            Charts.generateCategoryChart();
            Charts.generateProjectsList();
        } catch (error) {
            console.log('Charts generation failed:', error);
        }
    },

    createArcPath: (centerX, centerY, radius, startAngle, endAngle) => {
        const startAngleRad = (startAngle - 90) * Math.PI / 180;
        const endAngleRad = (endAngle - 90) * Math.PI / 180;
        
        const x1 = centerX + radius * Math.cos(startAngleRad);
        const y1 = centerY + radius * Math.sin(startAngleRad);
        const x2 = centerX + radius * Math.cos(endAngleRad);
        const y2 = centerY + radius * Math.sin(endAngleRad);
        
        const largeArcFlag = endAngle - startAngle <= 180 ? "0" : "1";
        
        return `M ${x1} ${y1} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${x2} ${y2}`;
    },

    generateXPChart: () => {
        const xpChart = document.getElementById('xpChart');
        if (!xpChart) {
            console.log('XP Chart element not found, skipping...');
            return;
        }

        const transactions = Dashboard.userData.transactions || [];
        xpChart.innerHTML = '';
        
        if (transactions.length === 0) {
            xpChart.innerHTML = '<text x="200" y="125" text-anchor="middle" class="fill-gray-500 dark:fill-gray-400">No XP data available</text>';
            return;
        }

        const monthlyData = new Map();
        transactions.forEach(t => {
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
            xpChart.innerHTML = '<text x="200" y="125" text-anchor="middle" class="fill-gray-500 dark:fill-gray-400">No monthly data available</text>';
            return;
        }

        const width = 500;
        const height = 300;
        const margin = { top: 30, right: 30, bottom: 80, left: 80 };
        const chartWidth = width - margin.left - margin.right;
        const chartHeight = height - margin.top - margin.bottom;

        const maxXP = Math.max(...sortedData.map(d => d.xp));
        const barWidth = chartWidth / sortedData.length;

        const gridLines = [];
        for (let i = 0; i <= 4; i++) {
            const y = margin.top + (chartHeight / 4) * i;
            const value = Math.round(maxXP - (maxXP / 4) * i);
            gridLines.push(`
                <line x1="${margin.left}" y1="${y}" x2="${width - margin.right}" y2="${y}" 
                      stroke="currentColor" stroke-opacity="0.1" class="text-gray-400" />
                <text x="${margin.left - 10}" y="${y + 5}" text-anchor="end" 
                      class="text-xs fill-gray-500 dark:fill-gray-400">${value}</text>
            `);
        }

        const bars = sortedData.map((d, i) => {
            const x = margin.left + (i * barWidth) + (barWidth * 0.1);
            const barHeight = maxXP > 0 ? (d.xp / maxXP) * chartHeight : 0;
            const y = margin.top + chartHeight - barHeight;
            const actualBarWidth = barWidth * 0.8;

            return `
                <rect x="${x}" y="${y}" width="${actualBarWidth}" height="${barHeight}" 
                      fill="url(#barGradient)" class="chart-bar" style="animation-delay: ${i * 0.1}s" />
                <text x="${x + actualBarWidth/2}" y="${height - 40}" text-anchor="middle" 
                      class="text-xs fill-gray-600 dark:fill-gray-400" transform="rotate(-45 ${x + actualBarWidth/2} ${height - 40})">${d.month}</text>
                <text x="${x + actualBarWidth/2}" y="${y - 5}" text-anchor="middle" 
                      class="text-xs fill-gray-700 dark:fill-gray-300">${d.xp}</text>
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

generateProjectsList: () => {
    const progressList = document.getElementById('progressList');
    if (!progressList) {
        console.log('Progress List element not found, skipping...');
        return;
    }
    
    const progress = Dashboard.userData.progress || [];
    progressList.innerHTML = '';
    
    if (progress.length === 0) {
        progressList.innerHTML = `
            <div class="text-center py-8 text-gray-500 dark:text-gray-400">
                No project data available
            </div>
        `;
        return;
    }
    
    // Filter to show ONLY actual projects - exclude piscine exercises completely
    const actualProjects = progress.filter(item => {
        // Must have proper object data
        if (!item.object || !item.object.name || !item.object.type) return false;
        
        // Must have a valid grade
        if (item.grade === null || item.grade === undefined) return false;
        
        // Must be a project type
        if (item.object.type !== 'project') return false;
        
        // EXCLUDE anything from piscine modules
        if (item.path && (
            item.path.includes('piscine-js') || 
            item.path.includes('piscine-go') || 
            item.path.includes('bh-piscine') ||
            item.path.includes('/piscine/') ||
            item.object.name.toLowerCase().includes('piscine')
        )) return false;
        
        // EXCLUDE exercises, quests, raids
        if (item.object.name.toLowerCase().includes('exercise') ||
            item.object.name.toLowerCase().includes('quest') ||
            item.object.name.toLowerCase().includes('raid')) return false;
        
        // Only include actual module projects
        return true;
    });

    // Sort by date (newest first)
    const sortedProjects = actualProjects
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 25); // Show last 25 actual projects

    if (sortedProjects.length === 0) {
        progressList.innerHTML = `
            <div class="text-center py-8 text-gray-500 dark:text-gray-400">
                <div class="text-6xl mb-4">🚀</div>
                <div class="text-lg font-semibold mb-2">No Projects Found</div>
                <div class="text-sm">Only actual projects are displayed here.</div>
                <div class="text-xs mt-2 text-gray-600">Piscine exercises are excluded from this list.</div>
            </div>
        `;
        return;
    }
    
    const projectsHTML = sortedProjects.map(item => {
        const grade = Math.round(parseFloat(item.grade));
        const isPass = item.grade >= 1;
        const statusColor = isPass ? 'bg-green-500' : 'bg-red-500';
        const gradeColor = isPass ? 'text-green-400' : 'text-red-400';
        const statusIcon = isPass ? '✅' : '❌';
        
        // Format date
        const date = new Date(item.createdAt);
        const formattedDate = date.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric'
        }) + ' at ' + date.toLocaleTimeString('en-US', {
            hour: 'numeric',
            minute: '2-digit',
            hour12: true
        });
        
        // Get project details
        const projectName = item.object.name || 'Unknown Project';
        const projectId = item.object.id || item.id || 'N/A';
        
        // Clean up and format the project name
        let displayName = projectName;
        
        // Remove common prefixes
        displayName = displayName.replace(/^(group|project|module)[-_\s]/i, '');
        
        // Handle camelCase and kebab-case
        displayName = displayName.replace(/([a-z])([A-Z])/g, '$1 $2');
        displayName = displayName.replace(/[-_]/g, ' ');
        
        // Capitalize words properly
        displayName = displayName.split(' ').map(word => 
            word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
        ).join(' ');

        // Determine project category from path
        let category = 'General';
        let categoryColor = 'text-blue-400';
        let categoryIcon = '📁';
        
        if (item.path.includes('bh-module')) {
            category = 'Module Project';
            categoryColor = 'text-purple-400';
            categoryIcon = '🚀';
        } else if (item.path.includes('forum')) {
            category = 'Forum Project';
            categoryColor = 'text-orange-400';
            categoryIcon = '💬';
        } else if (item.path.includes('group')) {
            category = 'Group Project';
            categoryColor = 'text-green-400';
            categoryIcon = '👥';
        }
        
        return `
            <div class="bg-gray-800/80 rounded-lg p-5 border border-gray-700 hover:border-gray-600 transition-all duration-300 hover:bg-gray-800/90 hover:shadow-lg">
                <div class="flex items-center justify-between mb-3">
                    <div class="flex items-center space-x-3">
                        <div class="w-3 h-3 rounded-full ${statusColor} shadow-lg"></div>
                        <div>
                            <div class="flex items-center space-x-2 mb-1">
                                <span class="text-xl">${categoryIcon}</span>
                                <h3 class="text-white font-bold text-lg">${displayName}</h3>
                            </div>
                            <div class="flex items-center space-x-3">
                                <p class="${categoryColor} text-sm font-medium">${category}</p>
                                <span class="text-gray-500 text-xs">•</span>
                                <p class="text-gray-500 text-xs">ID: ${projectId}</p>
                            </div>
                        </div>
                    </div>
                    <div class="text-right">
                        <div class="flex items-center space-x-2 mb-1">
                            <span class="text-lg">${statusIcon}</span>
                            <div class="${gradeColor} text-2xl font-bold">${grade}</div>
                        </div>
                        <div class="text-gray-400 text-sm">Grade</div>
                        <div class="${isPass ? 'text-green-400' : 'text-red-400'} text-xs font-medium">
                            ${isPass ? 'PASSED' : 'FAILED'}
                        </div>
                    </div>
                </div>
                
                <div class="pt-3 border-t border-gray-700/50">
                    <div class="text-gray-400 text-sm">
                        <div class="mb-2">
                            <span class="text-gray-500 text-xs">Path:</span>
                            <div class="text-gray-300 text-sm font-mono bg-gray-900/50 px-2 py-1 rounded mt-1 truncate">
                                ${item.path}
                            </div>
                        </div>
                        <div class="flex items-center justify-between">
                            <span class="text-xs text-gray-500">Completed:</span>
                            <span class="text-xs text-gray-400">${formattedDate}</span>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }).join('');
        const headerHTML = `
        <div class="mb-6 p-4 bg-gray-800/50 rounded-lg border border-gray-700">
            <div class="flex items-center justify-between">
                <div class="flex items-center space-x-3">
                    <span class="text-2xl">🎯</span>
                    <div>
                        <h4 class="text-white font-bold">Projects Overview</h4>
                        <p class="text-gray-400 text-sm">Showing ${sortedProjects.length} actual projects </p>
                    </div>
                </div>
                <div class="text-right">
                    <div class="text-green-400 font-bold text-lg">${sortedProjects.filter(p => p.grade >= 1).length}</div>
                    <div class="text-gray-400 text-xs">Passed</div>
                </div>
            </div>
        </div>
    `;
    
    progressList.innerHTML = headerHTML + projectsHTML;
},

    generateProjectsChart: () => {
        const projectsChart = document.getElementById('projectsChart');
        if (!projectsChart) {
            console.log('Projects Chart element not found, skipping...');
            return;
        }

        const transactions = Dashboard.userData.transactions || [];
        const progress = Dashboard.userData.progress || [];
        projectsChart.innerHTML = '';
        
        const projectProgress = progress.filter(p => p.object?.type === 'project');
        
        if (projectProgress.length === 0) {
            projectsChart.innerHTML = '<text x="200" y="125" text-anchor="middle" class="fill-gray-500 dark:fill-gray-400">No project data available</text>';
            return;
        }

        const projectXPMap = new Map();
        
        projectProgress.forEach(project => {
            const projectName = project.object.name;
            const projectPath = project.path;
            
            const relatedTransactions = transactions.filter(t => 
                t.type === 'xp' && t.path === projectPath
            );
            
            if (relatedTransactions.length > 0) {
                const totalXP = relatedTransactions.reduce((sum, t) => sum + (t.amount || 0), 0);
                const latestDate = Math.max(...relatedTransactions.map(t => new Date(t.createdAt).getTime()));
                
                if (totalXP > 0) {
                    projectXPMap.set(projectPath, {
                        name: projectName,
                        xp: totalXP,
                        date: new Date(latestDate),
                        path: projectPath
                    });
                }
            }
        });

        if (projectXPMap.size === 0) {
            projectProgress.forEach(project => {
                const projectName = project.object.name;
                const projectPath = project.path;
                
                const relatedTransactions = transactions.filter(t => 
                    t.type === 'xp' && (
                        t.path.includes(projectName.toLowerCase()) ||
                        t.path.includes(projectName)
                    )
                );
                
                if (relatedTransactions.length > 0) {
                    const totalXP = relatedTransactions.reduce((sum, t) => sum + (t.amount || 0), 0);
                    const latestDate = Math.max(...relatedTransactions.map(t => new Date(t.createdAt).getTime()));
                    
                    if (totalXP > 0) {
                        projectXPMap.set(projectPath, {
                            name: projectName,
                            xp: totalXP,
                            date: new Date(latestDate),
                            path: projectPath
                        });
                    }
                }
            });
        }

        let projectsArray = Array.from(projectXPMap.values())
            .sort((a, b) => b.date - a.date)
            .slice(0, 12);

        if (projectsArray.length === 0) {
            projectsChart.innerHTML = '<text x="200" y="125" text-anchor="middle" class="fill-gray-500 dark:fill-gray-400">No project XP data available</text>';
            return;
        }

        projectsArray.reverse();

        const width = 500;
        const height = 300;
        const margin = { top: 30, right: 30, bottom: 100, left: 80 };
        const chartWidth = width - margin.left - margin.right;
        const chartHeight = height - margin.top - margin.bottom;

        const maxXP = Math.max(...projectsArray.map(p => p.xp));
        const barWidth = chartWidth / projectsArray.length;

        const gridLines = [];
        const gridSteps = 5;
        for (let i = 0; i <= gridSteps; i++) {
            const y = margin.top + (chartHeight / gridSteps) * i;
            const value = Math.round(maxXP - (maxXP / gridSteps) * i);
            gridLines.push(`
                <line x1="${margin.left}" y1="${y}" x2="${width - margin.right}" y2="${y}" 
                      stroke="currentColor" stroke-opacity="0.1" class="text-gray-400" />
                <text x="${margin.left - 10}" y="${y + 5}" text-anchor="end" 
                      class="text-xs fill-gray-500 dark:fill-gray-400">${value.toLocaleString()}</text>
            `);
        }

        const bars = projectsArray.map((project, i) => {
            const x = margin.left + (i * barWidth) + (barWidth * 0.1);
            const barHeight = maxXP > 0 ? (project.xp / maxXP) * chartHeight : 0;
            const y = margin.top + chartHeight - barHeight;
            const actualBarWidth = barWidth * 0.8;

            let displayName = project.name;
            displayName = displayName.replace(/^(group|project|exercise|quest|raid|challenge)[-_\s]/i, '');
            
            displayName = displayName.replace(/([a-z])([A-Z])/g, '$1 $2');
            displayName = displayName.replace(/[-_]/g, ' ');
            
            displayName = displayName.split(' ').map(word => 
                word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
            ).join(' ');
            
            if (displayName.length > 12) {
                displayName = displayName.substring(0, 10) + '...';
            }

            return `
                <rect x="${x}" y="${y}" width="${actualBarWidth}" height="${barHeight}" 
                      fill="url(#projectGradient)" class="chart-bar" style="animation-delay: ${i * 0.1}s" />
                <text x="${x + actualBarWidth/2}" y="${height - 45}" text-anchor="middle" 
                      class="text-xs fill-gray-600 dark:fill-gray-400" transform="rotate(-45 ${x + actualBarWidth/2} ${height - 45})">${displayName}</text>
                <text x="${x + actualBarWidth/2}" y="${y - 5}" text-anchor="middle" 
                      class="text-xs fill-gray-700 dark:fill-gray-300">${project.xp.toLocaleString()}</text>
            `;
        }).join('');

        projectsChart.innerHTML = `
            <defs>
                <linearGradient id="projectGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" style="stop-color:#10b981;stop-opacity:1" />
                    <stop offset="100%" style="stop-color:#059669;stop-opacity:1" />
                </linearGradient>
            </defs>
            ${gridLines.join('')}
            ${bars}
            <text x="${width/2}" y="${height - 5}" text-anchor="middle" class="text-sm fill-gray-600 dark:fill-gray-400">Latest Projects</text>
            <text x="15" y="20" text-anchor="middle" class="text-sm fill-gray-600 dark:fill-gray-400" transform="rotate(-90 15 20)">XP</text>
        `;
    },

    generateSuccessChart: () => {
        const successChart = document.getElementById('successChart');
        if (!successChart) {
            console.log('Success Chart element not found, skipping...');
            return;
        }
        
        const progress = Dashboard.userData.progress || [];
        successChart.innerHTML = '';
      
        const projectMap = new Map();
        progress.filter(p => p.object?.type === 'project').forEach(p => {
            const projectName = p.object.name;
            if (!projectMap.has(projectName) || new Date(p.createdAt) > new Date(projectMap.get(projectName).createdAt)) {
                projectMap.set(projectName, p);
            }
        });
        
        const uniqueProjects = Array.from(projectMap.values());
        if (uniqueProjects.length === 0) {
            successChart.innerHTML = '<text x="200" y="160" text-anchor="middle" class="fill-gray-500 dark:fill-gray-400">No project data</text>';
            return;
        }

        const passed = uniqueProjects.filter(p => p.grade >= 1).length;
        const failed = uniqueProjects.filter(p => p.grade < 1 && p.grade !== null).length;
        const total = passed + failed;

        if (total === 0) {
            successChart.innerHTML = '<text x="200" y="160" text-anchor="middle" class="fill-gray-500 dark:fill-gray-400">No project data</text>';
            return;
        }

        const passedAngle = (passed / total) * 360;
        const failedAngle = (failed / total) * 360;

        const isMobile = Charts.isMobile();
        const radius = isMobile ? 60 : 80;
        const centerX = isMobile ? 200 : 250;
        const centerY = isMobile ? 140 : 180;
        const legendX = isMobile ? 20 : 30;
        const legendY = isMobile ? 60 : 80;

        const passedPath = Charts.createArcPath(centerX, centerY, radius, 0, passedAngle);
        const failedPath = Charts.createArcPath(centerX, centerY, radius, passedAngle, passedAngle + failedAngle);

        successChart.innerHTML = `
            <!-- Chart circle and arcs -->
            <circle cx="${centerX}" cy="${centerY}" r="${radius}" fill="none" stroke="#8567d4ff" stroke-width="4" opacity="0.3" />
            <path d="${passedPath}" fill="none" stroke="#8567d4ff" stroke-width="${isMobile ? 12 : 14}" stroke-linecap="round" class="chart-line" />
            <path d="${failedPath}" fill="none" stroke="#f75555ff" stroke-width="${isMobile ? 12 : 14}" stroke-linecap="round" class="chart-line" style="animation-delay: 0.5s" />
            
            <!-- Center text -->
            <text x="${centerX}" y="${centerY - 10}" text-anchor="middle" class="${isMobile ? 'text-2xl' : 'text-3xl'} font-bold fill-gray-900 dark:fill-white">${Math.round((passed/total)*100)}%</text>
            <text x="${centerX}" y="${centerY + 15}" text-anchor="middle" class="text-sm fill-gray-600 dark:fill-gray-400">Success Rate</text>
            
            <!-- Legend -->
            <g transform="translate(${legendX}, ${isMobile ? 240 : legendY})">
                <circle cx="0" cy="0" r="5" fill="#8567d4ff" />
                <text x="15" y="5" class="text-sm fill-gray-600 dark:fill-gray-400">Passed (${passed})</text>
                <circle cx="${isMobile ? 120 : 0}" cy="${isMobile ? 0 : 25}" r="5" fill="#f75555ff" />
                <text x="${isMobile ? 135 : 15}" y="${isMobile ? 5 : 30}" class="text-sm fill-gray-600 dark:fill-gray-400">Failed (${failed})</text>
            </g>
        `;
    },

generateCategoryChart: () => {
    const categoryChart = document.getElementById('categoryChart');
    if (!categoryChart) {
        console.log('Category Chart element not found, skipping...');
        return;
    }
    
    const transactions = Dashboard.userData.transactions || [];
    categoryChart.innerHTML = '';
    
    if (transactions.length === 0) {
        categoryChart.innerHTML = '<div class="flex items-center justify-center h-full text-gray-500 dark:text-gray-400">No XP data available</div>';
        return;
    }

    const goXP = transactions.filter(t => t.path && t.path.includes('bh-piscine') && !t.path.includes('piscine-js')).reduce((sum, t) => sum + (t.amount || 0), 0);
    const jsXP = transactions.filter(t => t.path && t.path.includes('piscine-js')).reduce((sum, t) => sum + (t.amount || 0), 0);
    const projectXP = transactions.filter(t => t.path && t.path.includes('bh-module')).reduce((sum, t) => sum + (t.amount || 0), 0);
    const otherXP = transactions.filter(t => !t.path || (!t.path.includes('bh-piscine') && !t.path.includes('piscine-js') && !t.path.includes('bh-module'))).reduce((sum, t) => sum + (t.amount || 0), 0);

    const categories = [
        { name: 'Piscine Go', value: Math.round(goXP), color: '#0ea5e9' },
        { name: 'Piscine JS', value: Math.round(jsXP), color: '#f59e0b' },
        { name: 'Projects', value: Math.round(projectXP), color: '#10b981' },
        { name: 'Other', value: Math.round(otherXP), color: '#8b5cf6' }
    ].filter(cat => cat.value > 0);

    if (categories.length === 0) {
        categoryChart.innerHTML = '<div class="flex items-center justify-center h-full text-gray-500 dark:text-gray-400">No category data available</div>';
        return;
    }

    const total = Math.round(categories.reduce((sum, cat) => sum + cat.value, 0));
    
    const svgWidth = 800;   
    const svgHeight = 400;  
    
    const radius = 120;     
    const innerRadius = 80; 
    const centerX = 250;    
    const centerY = 200;    
    
    const legendX = 500;    
    const legendStartY = 120; 

    let currentAngle = 0;
    const arcs = categories.map((cat, i) => {
        const angle = (cat.value / total) * 360;
        const startAngle = currentAngle;
        const endAngle = currentAngle + angle;
        currentAngle += angle;

        const startAngleRad = (startAngle - 90) * Math.PI / 180;
        const endAngleRad = (endAngle - 90) * Math.PI / 180;
        
        const x1 = centerX + radius * Math.cos(startAngleRad);
        const y1 = centerY + radius * Math.sin(startAngleRad);
        const x2 = centerX + radius * Math.cos(endAngleRad);
        const y2 = centerY + radius * Math.sin(endAngleRad);
        const x3 = centerX + innerRadius * Math.cos(endAngleRad);
        const y3 = centerY + innerRadius * Math.sin(endAngleRad);
        const x4 = centerX + innerRadius * Math.cos(startAngleRad);
        const y4 = centerY + innerRadius * Math.sin(startAngleRad);
        
        const largeArcFlag = angle > 180 ? 1 : 0;
        
        const donutPath = `
            M ${x1} ${y1}
            A ${radius} ${radius} 0 ${largeArcFlag} 1 ${x2} ${y2}
            L ${x3} ${y3}
            A ${innerRadius} ${innerRadius} 0 ${largeArcFlag} 0 ${x4} ${y4}
            Z
        `;

        return `
            <path d="${donutPath}" fill="${cat.color}" opacity="0.9" class="hover:opacity-100 transition-opacity duration-300" />
        `;
    }).join('');

    const legend = categories.map((cat, i) => {
        const percentage = ((cat.value / total) * 100).toFixed(1);
        const yPos = legendStartY + (i * 60);  
        
        return `
            <g transform="translate(${legendX}, ${yPos})">
                <circle cx="0" cy="0" r="10" fill="${cat.color}" />
                <text x="25" y="0" class="text-base font-semibold fill-gray-200" dominant-baseline="middle">${cat.name}</text>
                <text x="25" y="20" class="text-sm fill-gray-400" dominant-baseline="middle">${percentage}% (${cat.value.toLocaleString()} XP)</text>
            </g>
        `;
    }).join('');

    categoryChart.innerHTML = `
        <svg width="100%" height="100%" viewBox="0 0 ${svgWidth} ${svgHeight}" class="bg-white/5 dark:bg-gray-800/20 rounded-xl">
            <!-- Chart arcs -->
            ${arcs}
            
            <!-- Center text -->
            <text x="${centerX}" y="${centerY - 15}" text-anchor="middle" class="text-2xl font-bold fill-gray-200">XP</text>
            <text x="${centerX}" y="${centerY + 15}" text-anchor="middle" class="text-lg fill-gray-400">Breakdown</text>
            
            <!-- Total XP in center (rounded) -->
            <text x="${centerX}" y="${centerY + 40}" text-anchor="middle" class="text-sm fill-gray-500">${total.toLocaleString()} Total</text>
            
            <!-- Legend -->
            ${legend}
        </svg>
    `;
}
};

Charts.init();

window.Charts = Charts;