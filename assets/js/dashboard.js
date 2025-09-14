const Dashboard = {
    userData: {},

    loadUserData: async () => {
        try {
            console.log('=== STARTING DATA LOAD ===');

            const userId = Auth.currentUser['https://hasura.io/jwt/claims']['x-hasura-user-id'];
            console.log('User ID from JWT:', userId);

            // Combined query to reduce API calls
            const mainQuery = `
                query($userId: Int!) {
                    user(where: {id: {_eq: $userId}}) {
                        id
                        login
                        profile
                        attrs
                        createdAt
                        campus
                    }
                    
                    transaction(
                        where: { 
                            userId: { _eq: $userId }
                            type: { _in: ["xp", "up", "down"] }
                        }
                        order_by: { createdAt: desc }
                    ) {
                        id
                        type
                        amount
                        createdAt
                        path
                        objectId
                    }
                    
                    progress(
                        where: { 
                            userId: { _eq: $userId }
                            object: { type: { _in: ["project", "exercise", "exam"] } }
                        }
                    ) {
                        id
                        grade
                        isDone
                        createdAt
                        path
                        object {
                            name
                            type
                        }
                    }
                }
            `;

            const result = await Auth.client.query(mainQuery, { userId: parseInt(userId) });
            
            Dashboard.userData = {
                user: result.user[0],
                transactions: result.transaction,
                progress: result.progress
            };

            Dashboard.updateProfile();
            
            // Only generate charts if Charts module exists
            if (typeof Charts !== 'undefined') {
                Charts.generateCharts();
            }

            console.log('User data loaded successfully');

        } catch (error) {
            console.error('Error loading user data:', error);
            if (typeof UI !== 'undefined') {
                UI.showErrorDialog(`Failed to load profile data: ${error.message}`);
            }
        }
    },

    // Fixed XP calculation - exclude ALL piscine-js individual exercises
    calculateTotalXP: () => {
        const transactions = Dashboard.userData.transactions || [];
        
        console.log('=== DETAILED XP DEBUG ===');
        console.log('Total XP transactions:', transactions.filter(t => t.type === 'xp').length);
        
        const validTransactions = [];
        const excludedTransactions = [];
        
        transactions.forEach(t => {
            if (t.type !== 'xp' || !t.amount) return;
            
            const path = (t.path || '').toLowerCase();
            
            // EXCLUDE: All piscine-go related transactions
            if (path.includes('piscine-go') || path.includes('bh-piscine')) {
                excludedTransactions.push({path: t.path, amount: t.amount, reason: 'piscine-go/bh-piscine'});
                return;
            }
            
            // EXCLUDE: All individual piscine-js exercises (node/, async/, object/, etc.)
            if (path.includes('piscine-js/') && 
                (path.includes('/node/') || 
                 path.includes('/async/') || 
                 path.includes('/object/') || 
                 path.includes('/dom/') || 
                 path.includes('/call-me-maybe/') || 
                 path.includes('/time/') || 
                 path.includes('/find/') || 
                 path.includes('/loop/'))) {
                excludedTransactions.push({path: t.path, amount: t.amount, reason: 'piscine-js individual exercise'});
                return;
            }
            
            // INCLUDE: Main module projects (but not piscine exercises within them)
            if (path.includes('bh-module/') && !path.includes('piscine-js/')) {
                validTransactions.push({path: t.path, amount: t.amount, reason: 'bh-module project'});
                return;
            }
            
            // INCLUDE: Main piscine-js completion only (exact path match)
            if (path === '/bahrain/bh-module/piscine-js') {
                validTransactions.push({path: t.path, amount: t.amount, reason: 'piscine-js completion'});
                return;
            }
            
            // INCLUDE: Exam exercises
            if (path.includes('/exam/')) {
                validTransactions.push({path: t.path, amount: t.amount, reason: 'exam exercise'});
                return;
            }
            
            excludedTransactions.push({path: t.path, amount: t.amount, reason: 'other'});
        });

        console.log('INCLUDED TRANSACTIONS:');
        validTransactions.forEach(t => {
            console.log(`  ${t.reason}: ${t.path} = ${t.amount} bytes`);
        });
        
        console.log('EXCLUDED TRANSACTIONS (first 5):');
        excludedTransactions.slice(0, 5).forEach(t => {
            console.log(`  ${t.reason}: ${t.path} = ${t.amount} bytes`);
        });
        
        const totalBytes = validTransactions.reduce((sum, t) => sum + (t.amount || 0), 0);
        const totalKB = Math.round(totalBytes / 1000);
        
        console.log(`Valid transactions: ${validTransactions.length}`);
        console.log(`Excluded transactions: ${excludedTransactions.length}`);
        console.log(`Total bytes: ${totalBytes}`);
        console.log(`Total kB: ${totalKB}`);
        console.log(`Expected: 748 kB`);
        console.log(`Difference: ${totalKB - 748} kB`);
        console.log('=== END DEBUG ===');
        
        return totalKB;
    },

    // Comprehensive XP breakdown - shows ALL earned XP by category (different from official total)
    getComprehensiveXPBreakdown: () => {
        const transactions = Dashboard.userData.transactions || [];
        
        const breakdown = {
            piscineGo: 0,
            piscineJS: 0,
            projects: 0,
            exams: 0
        };

        // Include ALL XP transactions for comprehensive view
        transactions.forEach(t => {
            if (t.type !== 'xp' || !t.amount) return;
            
            const path = (t.path || '').toLowerCase();
            const amount = Math.round((t.amount || 0) / 1000); // Convert to kB
            
            // Piscine Go - ALL go piscine related XP
            if (path.includes('piscine-go') || path.includes('bh-piscine')) {
                breakdown.piscineGo += amount;
                return;
            }
            
            // Piscine JS - ALL JS piscine related XP (including individual exercises)
            if (path.includes('piscine-js')) {
                breakdown.piscineJS += amount;
                return;
            }
            
            // Exam exercises
            if (path.includes('/exam/')) {
                breakdown.exams += amount;
                return;
            }
            
            // Module projects (everything else in bh-module)
            if (path.includes('bh-module/')) {
                breakdown.projects += amount;
                return;
            }
        });

        return breakdown;
    },

    // Helper function to format numbers with K notation
    formatNumberShort: (num) => {
        if (num >= 1000000) {
            return (num / 1000000).toFixed(1) + 'M';
        } else if (num >= 1000) {
            return (num / 1000).toFixed(1) + 'K';
        }
        return num.toString();
    },

    // Get skills distribution data for charts
    getSkillsDistribution: () => {
        const progress = Dashboard.userData.progress || [];
        
        const distribution = {
            excellent: 0,    // Grade >= 2.0
            good: 0,         // Grade 1.5-1.99
            passing: 0,      // Grade 1.0-1.49
            failing: 0       // Grade < 1.0
        };

        progress.forEach(p => {
            if (p.grade === null || p.grade === undefined) return;
            
            const grade = parseFloat(p.grade);
            if (isNaN(grade)) return;
            
            if (grade >= 2.0) {
                distribution.excellent++;
            } else if (grade >= 1.5) {
                distribution.good++;
            } else if (grade >= 1.0) {
                distribution.passing++;
            } else {
                distribution.failing++;
            }
        });

        return distribution;
    },

    // Simplified project statistics
    getProjectStats: () => {
        const progress = Dashboard.userData.progress || [];
        
        // Get only actual projects (not exercises)
        const projects = progress.filter(p => {
            if (p.object?.type !== 'project') return false;
            
            const path = (p.path || '').toLowerCase();
            const name = (p.object?.name || '').toLowerCase();
            
            // Exclude piscine exercises
            if (path.includes('piscine-js/node/') || 
                path.includes('piscine-go/') || 
                name.includes('exercise')) return false;
            
            return true;
        });

        // Get unique projects (latest attempt for each)
        const projectMap = new Map();
        projects.forEach(p => {
            const projectName = p.object.name;
            if (!projectMap.has(projectName) ||
                new Date(p.createdAt) > new Date(projectMap.get(projectName).createdAt)) {
                projectMap.set(projectName, p);
            }
        });

        const uniqueProjects = Array.from(projectMap.values());
        
        let passed = 0;
        let failed = 0;

        uniqueProjects.forEach(p => {
            const grade = parseFloat(p.grade);
            if (!isNaN(grade) && grade >= 1) {
                passed++;
            } else {
                failed++;
            }
        });

        return { passed, failed, total: passed + failed, projects: uniqueProjects };
    },

    // Simplified audit ratio calculation
    getAuditRatio: () => {
        const transactions = Dashboard.userData.transactions || [];
        
        const auditUp = transactions.filter(t => t.type === 'up');
        const auditDown = transactions.filter(t => t.type === 'down');

        const doneBytes = auditUp.reduce((sum, t) => sum + Math.abs(t.amount || 0), 0);
        const receivedBytes = auditDown.reduce((sum, t) => sum + Math.abs(t.amount || 0), 0);

        const ratio = receivedBytes > 0 ? doneBytes / receivedBytes : 0;
        
        return {
            ratio: parseFloat(ratio.toFixed(1)),
            done: Math.round(doneBytes / 1000), // kB
            received: Math.round(receivedBytes / 1000) // kB
        };
    },

    updateProfile: () => {
        const user = Dashboard.userData.user;
        if (!user) return;

        // Parse profile data safely
        let profileData = {};
        try {
            if (typeof user.profile === 'string') {
                profileData = JSON.parse(user.profile);
            } else if (typeof user.profile === 'object') {
                profileData = user.profile || {};
            }
        } catch (e) {
            console.log('Could not parse profile data:', e);
        }

        // Parse attrs data safely
        let attrsData = {};
        try {
            if (typeof user.attrs === 'string') {
                attrsData = JSON.parse(user.attrs);
            } else if (typeof user.attrs === 'object') {
                attrsData = user.attrs || {};
            }
        } catch (e) {
            console.log('Could not parse attrs data:', e);
        }

        // Update basic profile elements
        Dashboard.updateElement('userNameHeader', user.login);
        Dashboard.updateElement('userName', user.login);
        Dashboard.updateElement('userLogin', `@${user.login} (ID: ${user.id})`);
        Dashboard.updateElement('userAvatar', user.login.charAt(0).toUpperCase());
        Dashboard.updateElement('userJoinDate', `Joined ${new Date(user.createdAt).toLocaleDateString()}`);

        // Update profile details
        Dashboard.updateProfileDetails(profileData, attrsData, user);

        // Update statistics
        const totalXP = Dashboard.calculateTotalXP();
        const comprehensiveXP = Dashboard.getComprehensiveXPBreakdown(); // Use comprehensive for XP Summary
        const projectStats = Dashboard.getProjectStats();
        const auditRatio = Dashboard.getAuditRatio();

        // Update XP displays
        Dashboard.updateElement('totalXP', `${totalXP.toLocaleString()} kB`);
        Dashboard.updateElement('xpSummaryProject', comprehensiveXP.projects.toLocaleString());
        Dashboard.updateElement('xpSummaryGo', comprehensiveXP.piscineGo.toLocaleString());
        Dashboard.updateElement('xpSummaryJS', comprehensiveXP.piscineJS.toLocaleString());

        // Update project stats
        Dashboard.updateElement('passedProjects', projectStats.passed);
        Dashboard.updateElement('failedProjects', projectStats.failed);

        // Update audit ratio
        Dashboard.updateElement('auditRatio', auditRatio.ratio);
        
        // Show/hide audit warning
        const auditMessage = document.getElementById('auditMessage');
        if (auditMessage) {
            auditMessage.style.display = auditRatio.ratio < 1.0 ? 'block' : 'none';
        }

        // Update projects list
        Dashboard.populateProjectsList(projectStats.projects);

        console.log('Profile updated - Total XP:', totalXP, 'kB');
    },

    // Helper function to safely update elements
    updateElement: (id, content) => {
        const element = document.getElementById(id);
        if (element) {
            element.textContent = content;
        }
    },

    // Get only successfully completed projects for the history section
    getAllCompletedAchievements: () => {
        const progress = Dashboard.userData.progress || [];
        
        const achievements = [];
        
        // Get completed module projects
        const moduleProjects = progress.filter(p => {
            if (p.object?.type !== 'project') return false;
            
            const path = (p.path || '').toLowerCase();
            const name = (p.object?.name || '').toLowerCase();
            
            // Exclude piscine exercises but include main piscine completion
            if (path.includes('piscine-js/node/') || 
                path.includes('piscine-go/') || 
                name.includes('exercise')) return false;
            
            // Only include projects with grade >= 1.0 (passed)
            const grade = parseFloat(p.grade);
            return !isNaN(grade) && grade >= 1.0 && p.isDone === true;
        });

        // Add module projects to achievements
        moduleProjects.forEach(project => {
            const path = (project.path || '').toLowerCase();
            let category = 'Module Project';
            let icon = 'project';
            let color = 'green';
            
            // Special handling for piscine-js completion
            if (path.includes('piscine-js') && !path.includes('piscine-js/')) {
                category = 'JavaScript Piscine';
                icon = 'piscine';
                color = 'yellow';
            }
            
            achievements.push({
                ...project,
                category,
                icon,
                color,
                type: 'project'
            });
        });

        // Look for piscine completions in XP transactions
        const transactions = Dashboard.userData.transactions || [];
        const piscineCompletions = new Map();

        transactions.forEach(t => {
            if (t.type !== 'xp' || !t.amount) return;
            
            const path = (t.path || '').toLowerCase();
            
            // Detect piscine completions
            if (path === '/bahrain/bh-module/piscine-js') {
                piscineCompletions.set('piscine-js', {
                    name: 'JavaScript Piscine',
                    path: t.path,
                    createdAt: t.createdAt,
                    amount: t.amount,
                    category: 'JavaScript Piscine',
                    icon: 'piscine',
                    color: 'yellow',
                    type: 'piscine'
                });
            }
            
            if (path.includes('piscine-go') || path.includes('bh-piscine')) {
                piscineCompletions.set('piscine-go', {
                    name: 'Go Piscine',
                    path: t.path,
                    createdAt: t.createdAt,
                    amount: t.amount,
                    category: 'Go Piscine',
                    icon: 'piscine',
                    color: 'blue',
                    type: 'piscine'
                });
            }
        });

        // Add piscine completions to achievements
        piscineCompletions.forEach(piscine => {
            achievements.push(piscine);
        });

        // Remove duplicates and get latest attempt for each
        const achievementMap = new Map();
        achievements.forEach(achievement => {
            const key = achievement.object?.name || achievement.name;
            if (!achievementMap.has(key) ||
                new Date(achievement.createdAt) > new Date(achievementMap.get(key).createdAt)) {
                achievementMap.set(key, achievement);
            }
        });

        return Array.from(achievementMap.values());
    },

    updateProfileDetails: (profileData, attrsData, user) => {
        const profileHeaderDetails = document.getElementById('profileHeaderDetails');
        if (!profileHeaderDetails) return;

        let detailsHTML = '<div class="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">';

        // Contact Information - get email from attrs
        detailsHTML += `
            <div class="space-y-2">
                <h4 class="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2 flex items-center">
                    <span class="mr-2">📧</span>Contact Information
                </h4>
                <div class="space-y-1">
                    <div class="text-sm">
                        <span class="text-gray-600 dark:text-gray-400">Email:</span>
                        <span class="text-gray-900 dark:text-white ml-2 font-medium">${attrsData.email || 'Not provided'}</span>
                    </div>
                    <div class="text-sm">
                        <span class="text-gray-600 dark:text-gray-400">Campus:</span>
                        <span class="text-gray-900 dark:text-white ml-2 font-medium">${user.campus || 'Not specified'}</span>
                    </div>
                    <div class="text-sm">
                        <span class="text-gray-600 dark:text-gray-400">Phone:</span>
                        <span class="text-gray-900 dark:text-white ml-2 font-medium">${attrsData.PhoneNumber || 'Not provided'}</span>
                    </div>
                </div>
            </div>
        `;

        // Personal Information - get from attrs
        if (attrsData.firstName || attrsData.lastName) {
            detailsHTML += `
                <div class="space-y-2">
                    <h4 class="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2 flex items-center">
                        <span class="mr-2">👤</span>Personal Information
                    </h4>
                    <div class="space-y-1">
                        <div class="text-sm">
                            <span class="text-gray-600 dark:text-gray-400">Full Name:</span>
                            <span class="text-gray-900 dark:text-white ml-2 font-medium">${attrsData.firstName || ''} ${attrsData.lastName || ''}</span>
                        </div>
                        <div class="text-sm">
                            <span class="text-gray-600 dark:text-gray-400">Date of Birth:</span>
                            <span class="text-gray-900 dark:text-white ml-2 font-medium">${attrsData.dateOfBirth ? new Date(attrsData.dateOfBirth).toLocaleDateString() : 'Not provided'}</span>
                        </div>
                        <div class="text-sm">
                            <span class="text-gray-600 dark:text-gray-400">Country:</span>
                            <span class="text-gray-900 dark:text-white ml-2 font-medium">${attrsData.country || 'Not provided'}</span>
                        </div>
                    </div>
                </div>
            `;
        }

        detailsHTML += '</div>';
        profileHeaderDetails.innerHTML = detailsHTML;
    },

    populateProjectsList: (projects = []) => {
        const progressList = document.getElementById('progressList');
        if (!progressList) return;
    
        // Get all completed achievements
        const completedAchievements = Dashboard.getAllCompletedAchievements();
    
        if (completedAchievements.length === 0) {
            progressList.innerHTML = '<p class="text-gray-500 dark:text-gray-400 text-center py-4">No completed achievements yet</p>';
            return;
        }
    
        const sortedAchievements = completedAchievements.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    
        progressList.innerHTML = sortedAchievements.map(achievement => {
            const date = new Date(achievement.createdAt).toLocaleDateString();
            const time = new Date(achievement.createdAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
            
            const name = achievement.object?.name || achievement.name;
            const path = achievement.path;
            
            // Handle different achievement types
            let score, scoreLabel, gradientColors, borderColor, badgeColor, badgeTextColor;
            
            if (achievement.type === 'piscine') {
                score = `${Math.round(achievement.amount / 1000)} kB`;
                scoreLabel = 'XP Earned';
                
                if (achievement.color === 'yellow') {
                    gradientColors = 'from-yellow-50 to-orange-50 dark:from-yellow-900/20 dark:to-orange-900/20';
                    borderColor = 'border-yellow-200 dark:border-yellow-800';
                    badgeColor = 'bg-yellow-100 dark:bg-yellow-900';
                    badgeTextColor = 'text-yellow-700 dark:text-yellow-300';
                } else {
                    gradientColors = 'from-blue-50 to-cyan-50 dark:from-blue-900/20 dark:to-cyan-900/20';
                    borderColor = 'border-blue-200 dark:border-blue-800';
                    badgeColor = 'bg-blue-100 dark:bg-blue-900';
                    badgeTextColor = 'text-blue-700 dark:text-blue-300';
                }
            } else {
                score = parseFloat(achievement.grade).toFixed(2);
                scoreLabel = 'Final Score';
                gradientColors = 'from-green-50 to-emerald-50 dark:from-green-900/20 dark:to-emerald-900/20';
                borderColor = 'border-green-200 dark:border-green-800';
                badgeColor = 'bg-green-100 dark:bg-green-900';
                badgeTextColor = 'text-green-700 dark:text-green-300';
            }
            
            // Choose appropriate icon
            let iconSvg;
            if (achievement.icon === 'piscine') {
                iconSvg = `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.746 0 3.332.477 4.5 1.253v13C19.832 18.477 18.246 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"></path>`;
            } else {
                iconSvg = `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path>`;
            }
            
            return `
                <div class="bg-gradient-to-r ${gradientColors} rounded-lg p-6 border ${borderColor} hover:shadow-lg transition-all duration-300">
                    <div class="flex items-start justify-between">
                        <div class="flex items-start space-x-4">
                            <div class="w-12 h-12 bg-gradient-to-br ${achievement.color === 'yellow' ? 'from-yellow-500 to-orange-600' : achievement.color === 'blue' ? 'from-blue-500 to-cyan-600' : 'from-green-500 to-emerald-600'} rounded-xl flex items-center justify-center shadow-lg">
                                <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    ${iconSvg}
                                </svg>
                            </div>
                            <div class="flex-1">
                                <h3 class="text-xl font-bold text-gray-900 dark:text-white mb-1">${name}</h3>
                                <p class="${achievement.color === 'yellow' ? 'text-yellow-600 dark:text-yellow-400' : achievement.color === 'blue' ? 'text-blue-600 dark:text-blue-400' : 'text-green-600 dark:text-green-400'} text-sm font-medium mb-2">
                                    Completed Successfully${achievement.type === 'project' ? ` • Score: ${score}` : ` • Earned: ${score}`}
                                </p>
                                <div class="text-sm text-gray-600 dark:text-gray-400">
                                    <div class="flex items-center space-x-4">
                                        <span>${date} at ${time}</span>
                                        <span class="${badgeColor} ${badgeTextColor} px-2 py-1 rounded-full text-xs font-medium">
                                            ${achievement.category}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div class="text-right">
                            <div class="text-2xl font-bold ${achievement.color === 'yellow' ? 'text-yellow-600 dark:text-yellow-400' : achievement.color === 'blue' ? 'text-blue-600 dark:text-blue-400' : 'text-green-600 dark:text-green-400'} mb-1">${score}</div>
                            <div class="text-xs text-gray-500 dark:text-gray-400">${scoreLabel}</div>
                        </div>
                    </div>
                    
                    <div class="mt-4 pt-4 border-t ${borderColor}">
                        <div class="text-sm text-gray-600 dark:text-gray-400">
                            <span class="font-medium">Path:</span>
                        </div>
                        <div class="${achievement.color === 'yellow' ? 'bg-yellow-100 dark:bg-yellow-900/30' : achievement.color === 'blue' ? 'bg-blue-100 dark:bg-blue-900/30' : 'bg-green-100 dark:bg-green-900/30'} rounded-lg px-3 py-2 mt-1">
                            <code class="text-sm ${achievement.color === 'yellow' ? 'text-yellow-700 dark:text-yellow-300' : achievement.color === 'blue' ? 'text-blue-700 dark:text-blue-300' : 'text-green-700 dark:text-green-300'}">${path}</code>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    },
};

window.Dashboard = Dashboard;