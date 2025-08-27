const Dashboard = {
    userData: {},

    loadUserData: async () => {
        try {
            console.log('=== STARTING DATA LOAD ===');

            const userId = Auth.currentUser['https://hasura.io/jwt/claims']['x-hasura-user-id'];
            console.log('User ID from JWT:', userId);

            const userQuery = `
                query($userId: Int!) {
                    user(where: {id: {_eq: $userId}}) {
                        id
                        login
                        profile
                        attrs
                        createdAt
                        campus
                    }
                }
            `;
            const userResult = await Auth.client.query(userQuery, { userId: parseInt(userId) });
            Dashboard.userData.user = userResult.user[0];

            const transactionQuery = `
              query($userId: Int!) {
                transaction(
                  where: { userId: { _eq: $userId } }
                  order_by: { createdAt: desc }
                  limit: 10000
                ) {
                  id
                  type
                  amount
                  createdAt
                  path
                  attrs
                  objectId
                  eventId
                  campus
                }
              }
            `;
            const transactionResult = await Auth.client.query(transactionQuery, { userId: parseInt(userId) });
            Dashboard.userData.transactions = transactionResult.transaction;

            const progressQuery = `
                query($userId: Int!) {
                    progress(where: {userId: {_eq: $userId}}) {
                        id
                        grade
                        isDone
                        version
                        createdAt
                        path
                        campus
                        groupId
                        eventId
                        object {
                            name
                            type
                            attrs
                        }
                    }
                }
            `;
            const progressResult = await Auth.client.query(progressQuery, { userId: parseInt(userId) });
            Dashboard.userData.progress = progressResult.progress;

            const resultQuery = `
                query($userId: Int!) {
                    result(where: {userId: {_eq: $userId}}) {
                        id
                        grade
                        type
                        createdAt
                        path
                        object {
                            name
                            type
                        }
                    }
                }
            `;
            const resultResult = await Auth.client.query(resultQuery, { userId: parseInt(userId) });
            Dashboard.userData.results = resultResult.result;

            // Audits
            const auditTransactions = Dashboard.userData.transactions.filter(t =>
                t.type === 'down' || t.type === 'up'
            );
            Dashboard.userData.audits = auditTransactions;

            const groupQuery = `
                query($userId: Int!) {
                    group_user(where: {userId: {_eq: $userId}}) {
                        id
                        createdAt
                        group {
                            id
                            status
                            path
                            object {
                                name
                                type
                            }
                        }
                    }
                }
            `;
            const groupResult = await Auth.client.query(groupQuery, { userId: parseInt(userId) });
            Dashboard.userData.groups = groupResult.group_user;

            const eventQuery = `
                query($userId: Int!) {
                    event_user(where: {userId: {_eq: $userId}}) {
                        id
                        createdAt
                        event {
                            id
                            createdAt
                            endAt
                            path
                            campus
                            object {
                                name
                                type
                            }
                        }
                    }
                }
            `;
            const eventResult = await Auth.client.query(eventQuery, { userId: parseInt(userId) });
            Dashboard.userData.events = eventResult.event_user;

            Dashboard.updateProfile();
            Charts.generateCharts();

            console.log('User data loaded successfully');

        } catch (error) {
            console.error('Error loading user data:', error);
            UI.showErrorDialog(`Failed to load profile data: ${error.message}`);
        }
    },

    updateProfile: () => {
        const user = Dashboard.userData.user;
        const transactions = Dashboard.userData.transactions || [];
        const progress = Dashboard.userData.progress || [];
        const results = Dashboard.userData.results || [];

        let profileData = {};
        let attrsData = {};

        try {
            if (user.profile && typeof user.profile === 'string') {
                profileData = JSON.parse(user.profile);
            } else if (user.profile && typeof user.profile === 'object') {
                profileData = user.profile;
            }
        } catch (e) {
            console.log('Could not parse profile data:', e);
        }

        try {
            if (user.attrs && typeof user.attrs === 'string') {
                attrsData = JSON.parse(user.attrs);
            } else if (user.attrs && typeof user.attrs === 'object') {
                attrsData = user.attrs;
            }
        } catch (e) {
            console.log('Could not parse attrs data:', e);
        }

        document.getElementById('userNameHeader').textContent = user.login;
        document.getElementById('userName').textContent = user.login;
        document.getElementById('userLogin').textContent = `@${user.login} (ID: ${user.id})`;
        document.getElementById('userAvatar').textContent = user.login.charAt(0).toUpperCase();
        document.getElementById('userJoinDate').textContent = `Joined ${new Date(user.createdAt).toLocaleDateString()}`;

        const profileHeaderDetails = document.getElementById('profileHeaderDetails');
        if (profileHeaderDetails) {
            let detailsHTML = '<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">';

            detailsHTML += `
                <div class="space-y-2">
                    <h4 class="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2 flex items-center">
                        <span class="mr-2">📧</span>Contact Information
                    </h4>
                    <div class="space-y-1">
                        <div class="text-sm">
                            <span class="text-gray-600 dark:text-gray-400">Email:</span>
                            <span class="text-gray-900 dark:text-white ml-2 font-medium">${profileData.email || attrsData.email || 'Not provided'}</span>
                        </div>
                        <div class="text-sm">
                            <span class="text-gray-600 dark:text-gray-400">Campus:</span>
                            <span class="text-gray-900 dark:text-white ml-2 font-medium">${user.campus || 'Not specified'}</span>
                        </div>
                        ${profileData.phone || attrsData.phone ? `
                        <div class="text-sm">
                            <span class="text-gray-600 dark:text-gray-400">Phone:</span>
                            <span class="text-gray-900 dark:text-white ml-2 font-medium">${profileData.phone || attrsData.phone}</span>
                        </div>
                        ` : ''}
                    </div>
                </div>
            `;

            if (profileData.firstName || profileData.lastName || profileData.dateOfBirth || attrsData.dateOfBirth || profileData.address || attrsData.address) {
                detailsHTML += `
                    <div class="space-y-2">
                        <h4 class="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2 flex items-center">
                            <span class="mr-2">👤</span>Personal Information
                        </h4>
                        <div class="space-y-1">
                            ${profileData.firstName || profileData.lastName ? `
                            <div class="text-sm">
                                <span class="text-gray-600 dark:text-gray-400">Full Name:</span>
                                <span class="text-gray-900 dark:text-white ml-2 font-medium">${(profileData.firstName || '') + ' ' + (profileData.lastName || '')}</span>
                            </div>
                            ` : ''}
                            ${profileData.dateOfBirth || attrsData.dateOfBirth ? `
                            <div class="text-sm">
                                <span class="text-gray-600 dark:text-gray-400">Date of Birth:</span>
                                <span class="text-gray-900 dark:text-white ml-2 font-medium">${new Date(profileData.dateOfBirth || attrsData.dateOfBirth).toLocaleDateString('en-US', {
                                    year: 'numeric',
                                    month: 'long',
                                    day: 'numeric'
                                })}</span>
                            </div>
                            ` : ''}
                            ${profileData.address || attrsData.address ? `
                            <div class="text-sm">
                                <span class="text-gray-600 dark:text-gray-400">Address:</span>
                                <span class="text-gray-900 dark:text-white ml-2 font-medium">${profileData.address || attrsData.address}</span>
                            </div>
                            ` : ''}
                        </div>
                    </div>
                `;
            }

            detailsHTML += '</div>';
            profileHeaderDetails.innerHTML = detailsHTML;
        } else {
            console.log('profileHeaderDetails element not found, add <div id="profileHeaderDetails"></div> to your HTML');
        }

        // ========================
        // XP math: match Reboot total
        // Sum every XP entry that is not an exercise, convert using 1000 bytes per kB,
        // include duplicates and negative corrections
        // ========================

        // Map progress by path to classify rows
        const progressByPath = new Map();
        for (const p of progress) {
            const key = (p.path || '').toLowerCase();
            if (key && !progressByPath.has(key)) progressByPath.set(key, p.object || {});
        }

        function isExerciseRow(r) {
            const path = (r.path || '').toLowerCase();
            const pobj = progressByPath.get(path) || {};
            const t = (pobj.type || '').toLowerCase();
            const n = (pobj.name || '').toLowerCase();

            if (t === 'exercise' || t === 'exam') return true;
            if (n.startsWith('exercise') || n.includes('exercise ' ) || n.includes('exercise-') || n.includes('exercise—')) return true;
            if (path.includes('/exam/')) return true;
            // treat piscine per-exercise nodes as exercises
            if (path.includes('piscine-js/node/') || path.includes('piscine-go/')) return true;

            return false;
        }

        // Decimal kB conversion to mirror Reboot UI
        function amountToKB(val) {
            if (val == null) return 0;
            if (typeof val === 'number' && Number.isFinite(val)) return val / 1000; // bytes to kB (1000)
            if (typeof val === 'string') {
                const m = val.trim().match(/^(-?\d+(?:\.\d+)?)(?:\s*)([KMGT]?B)?$/i);
                if (!m) return 0;
                const num = parseFloat(m[1]);
                const unit = (m[2] || 'B').toUpperCase();
                const factorKB = {
                    B: 1 / 1000,
                    KB: 1,
                    MB: 1000,
                    GB: 1000 * 1000,
                    TB: 1000 * 1000 * 1000
                }[unit] ?? (1 / 1000);
                return num * factorKB;
            }
            return 0;
        }

        // All xp rows, include positive and negative, duplicates allowed
        const xpRowsAll = transactions.filter(t => t.type === 'xp' && t.amount != null);

        // Filter out exercises and exams only
        const nonExerciseRows = xpRowsAll.filter(r => !isExerciseRow(r));

        // Sum in kB and round to nearest integer like the card
        const totalXPKB = Math.round(nonExerciseRows.reduce((sum, r) => sum + amountToKB(r.amount), 0));

        // For the small summary badges, keep project-only if you want
        const projectOnlyRows = nonExerciseRows.filter(r => {
            const pobj = progressByPath.get((r.path || '').toLowerCase()) || {};
            const t = (pobj.type || '').toLowerCase();
            // prefer explicit project tag when we have it
            if (t === 'project') return true;
            // fallback heuristic when progress lookup is missing
            const p = (r.path || '').toLowerCase();
            if (p.includes('bh-module/')) return true;
            return false;
        });
        const projectXPKB = Math.round(projectOnlyRows.reduce((s, r) => s + amountToKB(r.amount), 0));

        const goXPKB = Math.round(nonExerciseRows
            .filter(r => r.path?.includes('bh-piscine') && !r.path?.includes('piscine-js'))
            .reduce((s, r) => s + amountToKB(r.amount), 0));

        const jsXPKB = Math.round(nonExerciseRows
            .filter(r => r.path?.includes('piscine-js'))
            .reduce((s, r) => s + amountToKB(r.amount), 0));

        // Render the card total as the non-exercise XP, which matches your ~748 kB
        document.getElementById('totalXP').textContent = `${Utils.formatNumber(totalXPKB)} kB`;
        // Optional: show the breakdowns
        document.getElementById('xpSummaryProject').textContent = Utils.formatNumber(projectXPKB);
        document.getElementById('xpSummaryGo').textContent = Utils.formatNumber(goXPKB);
        document.getElementById('xpSummaryJS').textContent = Utils.formatNumber(jsXPKB);

        // ========================
        // Projects and audits
        // ========================

        const projectStats = (() => {
            const allProjects = progress.filter(p => p.object?.type === 'project');

            const actualProjects = allProjects.filter(p => {
                if (!p.object || !p.object.name) return false;
                if (p.path && (
                    p.path.includes('piscine-js/node/') ||
                    p.path.includes('piscine-go/') ||
                    p.path.includes('bh-piscine/')
                )) return false;
                if (p.object.name.toLowerCase().includes('exercise')) return false;
                return true;
            });

            if (actualProjects.length === 0) {
                return { passed: 0, failed: 0, total: 0 };
            }

            const projectMap = new Map();
            actualProjects.forEach(p => {
                const projectName = p.object.name;
                if (!projectMap.has(projectName) ||
                    new Date(p.createdAt) > new Date(projectMap.get(projectName).createdAt)) {
                    projectMap.set(projectName, p);
                }
            });

            const uniqueProjects = Array.from(projectMap.values());

            let passedCount = 0;
            let failedCount = 0;

            uniqueProjects.forEach(p => {
                if (p.grade == null) {
                    failedCount++;
                } else {
                    const grade = parseFloat(p.grade);
                    if (!isNaN(grade) && grade >= 1) passedCount++;
                    else failedCount++;
                }
            });

            return {
                passed: passedCount,
                failed: failedCount,
                total: passedCount + failedCount
            };
        })();

        const auditRatio = (() => {
            const auditTransactions = transactions.filter(t =>
                t.type === 'down' || t.type === 'up'
            );

            if (auditTransactions.length === 0) {
                return {
                    ratio: 0,
                    doneBytes: 0,
                    receivedBytes: 0,
                    doneFormatted: '0 B',
                    receivedFormatted: '0 B'
                };
            }

            const doneBytes = auditTransactions
                .filter(t => t.type === 'up')
                .reduce((sum, t) => sum + Math.abs(t.amount || 0), 0);

            const receivedBytes = auditTransactions
                .filter(t => t.type === 'down')
                .reduce((sum, t) => sum + Math.abs(t.amount || 0), 0);

            let ratio = 0;
            if (receivedBytes > 0) ratio = doneBytes / receivedBytes;
            if (isNaN(ratio) || !isFinite(ratio)) ratio = 0;

            const doneFormatted = Utils.formatBytes(doneBytes);
            const receivedFormatted = Utils.formatBytes(receivedBytes);

            return {
                ratio,
                doneBytes,
                receivedBytes,
                doneFormatted,
                receivedFormatted
            };
        })();

        document.getElementById('passedProjects').textContent = projectStats.passed;
        document.getElementById('failedProjects').textContent = projectStats.failed;

        document.getElementById('auditRatio').textContent = (auditRatio.ratio || 0).toFixed(1);

        const auditMessageEl = document.getElementById('auditMessage');
        if (auditMessageEl) {
            auditMessageEl.style.display = auditRatio.ratio < 1.0 ? 'block' : 'none';
        }

        const doneProgressBar = document.querySelector('.bg-blue-500');
        const receivedProgressBar = document.querySelector('.bg-red-500');

        if (doneProgressBar && receivedProgressBar) {
            const maxAmount = Math.max(auditRatio.doneBytes, auditRatio.receivedBytes);
            if (maxAmount > 0) {
                const donePercent = (auditRatio.doneBytes / maxAmount) * 100;
                const receivedPercent = (auditRatio.receivedBytes / maxAmount) * 100;

                doneProgressBar.style.width = `${Math.max(donePercent, 10)}%`;
                receivedProgressBar.style.width = `${Math.max(receivedPercent, 10)}%`;
            }
        }

        Dashboard.populateTransactionsList();
        Dashboard.populateProgressList();
        Dashboard.populateProjectsList();

        console.log('=== FINAL SUMMARY ===');
        console.log(`Total XP shown (kB, non-exercise, dupes allowed, decimal kB): ${totalXPKB}`);
    },

    populateProfileDetails: () => {
        const user = Dashboard.userData.user;
        const transactions = Dashboard.userData.transactions || [];
        const progress = Dashboard.userData.progress || [];
        const events = Dashboard.userData.events || [];
        const groups = Dashboard.userData.groups || [];
        const profileDetails = document.getElementById('profileDetails');

        let profileData = {};
        let attrsData = {};

        try {
            if (user.profile && typeof user.profile === 'string') {
                profileData = JSON.parse(user.profile);
            } else if (user.profile && typeof user.profile === 'object') {
                profileData = user.profile;
            }
        } catch (e) {
            console.log('Could not parse profile data:', e);
        }

        try {
            if (user.attrs && typeof user.attrs === 'string') {
                attrsData = JSON.parse(user.attrs);
            } else if (user.attrs && typeof user.attrs === 'object') {
                attrsData = user.attrs;
            }
        } catch (e) {
            console.log('Could not parse attrs data:', e);
        }

        const completedProgress = progress.filter(p => p.isDone).length;
        const totalTransactionTypes = [...new Set(transactions.map(t => t.type))].length;
        const totalEvents = events.length;
        const totalGroups = groups.length;

        const latestTransaction = transactions.length > 0 ?
            transactions.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0] : null;
        const latestProgress = progress.length > 0 ?
            progress.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0] : null;

        const profileCards = [
            {
                title: 'Contact Information',
                icon: '📧',
                items: [
                    { label: 'Email', value: profileData.email || attrsData.email || 'Not provided' },
                    { label: 'GitHub', value: user.login || 'Not linked' },
                    { label: 'Campus', value: user.campus || 'Not specified' }
                ]
            },
            {
                title: 'Latest Activity',
                icon: '🕒',
                items: [
                    {
                        label: 'Last Transaction',
                        value: latestTransaction ?
                            `${new Date(latestTransaction.createdAt).toLocaleDateString()} - ${latestTransaction.path.split('/').pop()}` :
                            'No transactions'
                    },
                    {
                        label: 'Last Progress',
                        value: latestProgress ?
                            `${new Date(latestProgress.createdAt).toLocaleDateString()} - ${latestProgress.object?.name || latestProgress.path.split('/').pop()}` :
                            'No progress'
                    },
                ]
            }
        ];

        if (profileData || attrsData) {
            const additionalInfo = {
                title: 'Additional Information',
                icon: '👤',
                items: []
            };

            if (profileData.firstName || profileData.lastName) {
                additionalInfo.items.push({
                    label: 'Full Name',
                    value: `${profileData.firstName || ''} ${profileData.lastName || ''}`.trim()
                });
            }

            if (profileData.phone || attrsData.phone) {
                additionalInfo.items.push({
                    label: 'Phone',
                    value: profileData.phone || attrsData.phone
                });
            }

            if (profileData.address || attrsData.address) {
                additionalInfo.items.push({
                    label: 'Address',
                    value: profileData.address || attrsData.address
                });
            }

            if (profileData.dateOfBirth || attrsData.dateOfBirth) {
                const dobValue = profileData.dateOfBirth || attrsData.dateOfBirth;
                const formattedDob = new Date(dobValue).toLocaleDateString('en-US', {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric'
                });
                additionalInfo.items.push({
                    label: 'Date of Birth',
                    value: formattedDob
                });
            }

            if (additionalInfo.items.length > 0) {
                profileCards.push(additionalInfo);
            }
        }

              profileDetails.innerHTML = profileCards.map(card => `
            <div class="bg-white dark:bg-gray-800/50 rounded-lg p-4 border border-gray-200 dark:border-gray-700">
                <div class="flex items-center space-x-2 mb-3">
                    <span class="text-2xl">${card.icon}</span>
                    <h4 class="text-lg font-semibold text-gray-900 dark:text-white">${card.title}</h4>
                </div>
                <div class="space-y-2">
                    ${card.items.map(item => `
                        <div class="flex justify-between items-center">
                            <span class="text-sm text-gray-600 dark:text-gray-400">${item.label}</span>
                            <span class="text-sm font-medium text-gray-900 dark:text-white text-right">${item.value}</span>
                        </div>
                    `).join('')}
                </div>
            </div>
         `).join('');
    },

    populateTransactionsList: () => {
        const transactions = Dashboard.userData.transactions || [];
        const transactionsList = document.getElementById('transactionsList');

        if (!transactionsList) {
            return;
        }

        if (transactions.length === 0) {
            transactionsList.innerHTML = '<p class="text-gray-500 dark:text-gray-400 text-center py-4">No transactions found</p>';
            return;
        }

        const recentTransactions = [...transactions]
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
            .slice(0, 10);

        transactionsList.innerHTML = recentTransactions.map(transaction => {
            const date = new Date(transaction.createdAt).toLocaleDateString();
            const time = new Date(transaction.createdAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
            const pathParts = transaction.path.split('/');
            const exercise = pathParts[pathParts.length - 1];

            const amountDisplay = typeof transaction.amount === 'string'
                ? transaction.amount
                : Utils.formatBytes(transaction.amount);

     return `
                <div class="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
                    <div class="flex-1">
                        <div class="flex items-center space-x-2">
                            <div class="w-3 h-3 bg-blue-500 rounded-full"></div>
                            <span class="font-medium text-gray-900 dark:text-white">${exercise}</span>
                            <span class="text-xs text-gray-500 dark:text-gray-400">ID: ${transaction.id}</span>
                        </div>
                        <p class="text-xs text-gray-600 dark:text-gray-400 mt-1">${transaction.path}</p>
                        <p class="text-xs text-gray-500 dark:text-gray-500 mt-1">${date} at ${time}</p>
                    </div>
                    <div class="text-right">
                        <span class="font-bold text-green-600 dark:text-green-400">+${amountDisplay}</span>
                        <p class="text-xs text-gray-500 dark:text-gray-400">XP</p>
                    </div>
                </div>
            `;
         }).join('');
    },

    currentFilter: 'all',

    filterProgress: (type) => {
        Dashboard.currentFilter = type;

        document.querySelectorAll('.filter-btn').forEach(btn => {
            btn.classList.remove('active', 'bg-primary-500', 'text-white');
            btn.classList.add('bg-gray-200', 'dark:bg-gray-700', 'text-gray-700', 'dark:text-gray-300');
        });

        const activeBtn = document.getElementById(`filter-${type}`);
        if (activeBtn) {
            activeBtn.classList.remove('bg-gray-200', 'dark:bg-gray-700', 'text-gray-700', 'dark:text-gray-300');
            activeBtn.classList.add('active', 'bg-primary-500', 'text-white');
        }

        Dashboard.populateProgressList();
    },

    populateProjectsList: () => {
        const progress = Dashboard.userData.progress || [];
        const projectsList = document.getElementById('projectsList');

        if (!projectsList) {
            console.log('Projects list element not found');
            return;
        }

        const allProjects = progress.filter(p => p.object?.type === 'project');

        const actualProjects = allProjects.filter(p => {
            if (!p.object || !p.object.name) return false;
            if (p.path && (
                p.path.includes('piscine-js/node/') ||
                p.path.includes('piscine-go/') ||
                p.path.includes('bh-piscine/')
            )) return false;
            if (p.object.name.toLowerCase().includes('exercise')) return false;
            return true;
        });

        if (actualProjects.length === 0) {
            projectsList.innerHTML = '<p class="text-gray-500 dark:text-gray-400 text-center py-4">No projects found</p>';
            return;
        }

        const projectMap = new Map();
        actualProjects.forEach(p => {
            const projectName = p.object.name;
            if (!projectMap.has(projectName) ||
                new Date(p.createdAt) > new Date(projectMap.get(projectName).createdAt)) {
                projectMap.set(projectName, p);
            }
        });

        const uniqueProjects = Array.from(projectMap.values());
        const sortedProjects = uniqueProjects.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        const projectsOverview = document.getElementById('projectsOverview');
        if (projectsOverview) {
            projectsOverview.textContent = `Showing ${uniqueProjects.length} actual projects (piscine exercises excluded)`;
        }

        projectsList.innerHTML = sortedProjects.map(project => {
            const date = new Date(project.createdAt).toLocaleDateString();
            const time = new Date(project.createdAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});

            let status = 'FAILED';
            let statusClass = 'bg-red-500';
            let gradeDisplay = 'N/A';
            let gradeClass = 'text-red-600 dark:text-red-400';

            if (project.grade !== null && project.grade !== undefined) {
                const grade = parseFloat(project.grade);
                gradeDisplay = grade.toFixed(2);

                if (!isNaN(grade) && grade >= 1) {
                    status = 'PASSED';
                    statusClass = 'bg-green-500';
                    gradeClass = 'text-green-600 dark:text-green-400';
                }
            }

                return `
                <div class="bg-gray-800/50 rounded-lg p-4 border border-gray-700 hover:bg-gray-700/50 transition-colors">
                    <div class="flex items-start justify-between">
                        <div class="flex items-center space-x-3">
                            <div class="w-4 h-4 ${statusClass} rounded-full"></div>
                            <div>
                                <h3 class="text-lg font-semibold text-white">${project.object.name}</h3>
                                <p class="text-purple-400 text-sm">Module Project • ID: ${project.id}</p>
                            </div>
                        </div>
                        <div class="text-right">
                            <div class="flex items-center space-x-2">
                                <span class="text-2xl">✅</span>
                                <span class="text-2xl font-bold ${gradeClass}">${gradeDisplay}</span>
                            </div>
                            <p class="text-sm text-gray-400">Grade</p>
                            <p class="text-xs text-green-400 font-semibold">${status}</p>
                        </div>
                    </div>

                    <div class="mt-3 space-y-1">
                        <div class="text-sm text-gray-400">
                            <span class="font-medium">Path:</span>
                        </div>
                        <div class="bg-gray-900/50 rounded px-3 py-1">
                            <code class="text-sm text-gray-300">${project.path}</code>
                        </div>
                        <div class="text-sm text-gray-400 mt-2">
                            <span class="font-medium">Completed:</span>
                            <span class="float-right">${date} at ${time}</span>
                        </div>
                    </div>
                </div>
            `;
              }).join('');
    },

    populateProgressList: () => {
        const progress = Dashboard.userData.progress || [];
        const progressList = document.getElementById('progressList');

        if (!progressList) {
            return;
        }

        if (progress.length === 0) {
            progressList.innerHTML = '<p class="text-gray-500 dark:text-gray-400 text-center py-4">No progress data found</p>';
            return;
        }

        let filteredProgress = progress;
        if (Dashboard.currentFilter !== 'all') {
            filteredProgress = progress.filter(item => item.object?.type === Dashboard.currentFilter);
        }

        if (filteredProgress.length === 0) {
            progressList.innerHTML = '<p class="text-gray-500 dark:text-gray-400 text-center py-4">No data found for this filter</p>';
            return;
        }

        const recentProgress = [...filteredProgress]
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
            .slice(0, 20);

        progressList.innerHTML = recentProgress.map(item => {
            const date = new Date(item.createdAt).toLocaleDateString();
            const time = new Date(item.createdAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
            const pathParts = item.path.split('/');
            const exercise = pathParts[pathParts.length - 1];
            const isPassed = item.grade >= 1;
            const isProject = item.object?.type === 'project';

            let gradeDisplay = item.grade;
            if (item.grade === null || item.grade === undefined) {
                gradeDisplay = 'N/A';
            } else if (typeof item.grade === 'number') {
                gradeDisplay = item.grade.toFixed(2);
            }

            let typeClass = 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300';
            if (isProject) typeClass = 'bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300';
            else if (item.object?.type === 'exam') typeClass = 'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300';
            else if (item.object?.type === 'interview') typeClass = 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300';

           return `
                <div class="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
                    <div class="flex-1">
                        <div class="flex items-center space-x-2">
                            <div class="w-3 h-3 ${isPassed ? 'bg-green-500' : 'bg-red-500'} rounded-full"></div>
                            <span class="font-medium text-gray-900 dark:text-white">${item.object?.name || exercise}</span>
                            <span class="text-xs px-2 py-1 rounded-full ${typeClass}">${item.object?.type || 'unknown'}</span>
                            <span class="text-xs text-gray-500 dark:text-gray-400">ID: ${item.id}</span>
                        </div>
                        <p class="text-xs text-gray-600 dark:text-gray-400 mt-1">${item.path}</p>
                        <p class="text-xs text-gray-500 dark:text-gray-500 mt-1">${date} at ${time}</p>
                    </div>
                    <div class="text-right">
                        <span class="font-bold ${isPassed ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}">${gradeDisplay}</span>
                        <p class="text-xs text-gray-500 dark:text-gray-400">Grade</p>
                    </div>
                </div>
            `;
        }).join('');
    }
};

window.Dashboard = Dashboard;
