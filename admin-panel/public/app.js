const firebaseConfig = {
    apiKey: "AIzaSyBeeCxP9gSCegdcXdju5bcVD7ASa82Dnd0",
    projectId: "expert-classes-rourkela",
    storageBucket: "expert-classes-rourkela.firebasestorage.app",
    appId: "1:402973191693:web:4d9a6b35c8612d0c98ef44" // Optional for basic web compat if mostly using DB
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();
const storage = (typeof firebase !== 'undefined' && typeof firebase.storage === 'function') ? firebase.storage() : null;

// Always use production Firebase — no emulator redirect

// ----------------------------------------------------
// Authentication
// ----------------------------------------------------
const loginScreen = document.getElementById('loginScreen');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');

auth.onAuthStateChanged(async user => {
    if (user) {
        // Verify this user exists in the protected 'admins' collection
        try {
            const adminDoc = await db.collection('admins').doc(user.uid).get();
            if (adminDoc.exists) {
                loginScreen.style.display = 'none';
                loadDashboardData();
                setupRealtimeListeners();
            } else {
                // Not an admin — sign out immediately
                await auth.signOut();
                loginError.style.display = 'block';
                loginError.innerText = '⛔ Unauthorized. This panel is for admin only.';
            }
        } catch (e) {
            await auth.signOut();
            loginError.style.display = 'block';
            loginError.innerText = 'Access check failed. Please try again.';
        }
    } else {
        loginScreen.style.display = 'flex';
    }
});

loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    loginError.style.display = 'none';
    
    try {
        await auth.signInWithEmailAndPassword(email, password);
    } catch (error) {
        loginError.style.display = 'block';
        loginError.innerText = error.message;
    }
});

function logout() {
    auth.signOut();
}

// ----------------------------------------------------
// UI Navigation & Modals
// ----------------------------------------------------
let activeChatStudentId = null;
let chatsUnsubscribe = null;
let messagesUnsubscribe = null;
let conversationUnsubscribe = null;

function showSection(sectionId) {
    if (sectionId !== 'chat') {
        if (messagesUnsubscribe) {
            messagesUnsubscribe();
            messagesUnsubscribe = null;
        }
        if (conversationUnsubscribe) {
            conversationUnsubscribe();
            conversationUnsubscribe = null;
        }
        activeChatStudentId = null;
    }

    // Hide all sections
    document.querySelectorAll('.content-section').forEach(sec => sec.classList.remove('active'));
    // Show target section
    document.getElementById(sectionId).classList.add('active');
    
    // Update nav active state
    document.querySelectorAll('.nav-item').forEach(nav => nav.classList.remove('active'));
    
    if (window.event && window.event.currentTarget && window.event.currentTarget.classList) {
        window.event.currentTarget.classList.add('active');
    } else {
        const items = document.querySelectorAll('.nav-item');
        items.forEach(item => {
            if (item.getAttribute('onclick') && item.getAttribute('onclick').includes(sectionId)) {
                item.classList.add('active');
            }
        });
    }

    if (sectionId === 'chat') {
        loadChatConversations();
    }
    if (sectionId === 'tvpin') {
        loadTvPin();
    }
}

function openModal(modalId) {
    document.getElementById(modalId).classList.add('active');
}

function closeModal(modalId) {
    document.getElementById(modalId).classList.remove('active');
}

// ----------------------------------------------------
// Data Loading (Dashboard)
// ----------------------------------------------------
async function loadDashboardData() {
    // We'll update the stat counts using the snapshot listeners to keep them real-time.
}

// Global caches to resolve names/emails/batches for listings
let studentsCache = {};
let batchesCache = {};
let testsCache = {};
let resultsCacheSnapshot = null;
let flashcardsCacheSnapshot = null;
let currentWeeklyReportMessage = "";

// Helper function to force-refresh the results table display
function refreshResultsTable() {
    if (!resultsCacheSnapshot) return;
    const tbody = document.querySelector('#resultsTable tbody');
    if (tbody) {
        tbody.innerHTML = '';
        if (resultsCacheSnapshot.empty) {
            tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; color:var(--text-muted); padding: 16px;">No student attempts submitted yet.</td></tr>';
            return;
        }
        resultsCacheSnapshot.forEach(doc => {
            const data = doc.data();
            const submittedDate = data.submittedAt ? new Date(data.submittedAt).toLocaleString() : 'N/A';
            
            // Fallback to cache lookup if studentName or studentEmail is not in result doc
            let studentName = data.studentName;
            let studentEmail = data.studentEmail;
            let studentPhone = data.studentPhone || '';
            if (!studentName || studentName === 'Student') {
                const cached = studentsCache[data.userId];
                if (cached) {
                    studentName = cached.name;
                    studentEmail = cached.email || cached.phone;
                    if (!studentPhone) studentPhone = cached.phone || '';
                }
            }
            if (!studentName) studentName = 'Student';
            if (!studentEmail) studentEmail = data.userId || 'N/A';

            let statusBadge = '';
            if (data.cheated) {
                statusBadge = '<span class="badge badge-danger">⚠️ Cheated (App Exit)</span>';
            } else if (data.graded) {
                statusBadge = '<span class="badge badge-success">Graded</span>';
            } else {
                const hasSubjective = data.subjectiveAnswers && Object.keys(data.subjectiveAnswers).length > 0;
                statusBadge = hasSubjective ? '<span class="badge badge-warning">Needs Grading</span>' : '<span class="badge badge-success">Auto-Graded</span>';
            }
            if (data.autoSubmitted) {
                statusBadge += ' <span class="badge badge-timeout" title="Auto-submitted due to timer expiry">⏰ Timeout</span>';
            }

            const encName = encodeURIComponent(studentName);
            const encPhone = encodeURIComponent(studentPhone);

            tbody.innerHTML += `
                <tr>
                    <td><strong>${studentName}</strong><br><span style="font-size:0.8rem; color:var(--text-muted);">${studentEmail}</span></td>
                    <td>${data.testTitle}</td>
                    <td>${submittedDate}</td>
                    <td>${(data.mcqScore !== undefined ? data.mcqScore : (data.graded ? (data.score || 0) - (data.subjectiveScore || 0) : data.score || 0)).toFixed(1)}</td>
                    <td>${(data.subjectiveScore || 0).toFixed(1)}</td>
                    <td><strong>${(data.score || 0).toFixed(1)}</strong></td>
                    <td>${statusBadge}</td>
                    <td style="display: flex; gap: 8px;">
                        <button class="btn btn-outline" onclick="openGradingModal('${doc.id}')" style="padding: 5px 10px;" title="Grade Test">
                            <i class="fa-solid fa-pen-to-square"></i> Grade
                        </button>
                        <button class="btn btn-outline" onclick="openStudentWeeklyReportModal('${data.userId}', '${encName}', '${encPhone}')" style="padding: 5px 10px; color: #25D366;" title="Weekly WhatsApp Report">
                            <i class="fa-brands fa-whatsapp"></i> Report
                        </button>
                        <button class="btn btn-outline" onclick="deleteDoc('results', '${doc.id}')" style="color:var(--danger-color); padding: 5px 10px;">✕</button>
                    </td>
                </tr>
            `;
        });
    }
}

// ----------------------------------------------------
// Firestore Realtime Listeners
// ----------------------------------------------------
function setupRealtimeListeners() {
    // Chat Unread Badge Listener
    db.collection('chats').onSnapshot(snapshot => {
        let unreadCount = 0;
        snapshot.forEach(doc => {
            if (doc.data().unreadByAdmin) {
                unreadCount++;
            }
        });
        const badge = document.getElementById('chatNotificationBadge');
        if (unreadCount > 0) {
            badge.innerText = unreadCount;
            badge.style.display = 'inline-block';
        } else {
            badge.style.display = 'none';
        }
    });

    // Batches
    db.collection('batches').onSnapshot(snapshot => {
        document.getElementById('statBatches').innerText = snapshot.size;
        batchesCache = {};
        const tbody = document.querySelector('#batchesTable tbody');
        tbody.innerHTML = '';

        const flashBatchSelect = document.getElementById('flashcardBatch');
        const flashFilterSelect = document.getElementById('flashcardBatchFilter');
        if (flashBatchSelect) {
            flashBatchSelect.innerHTML = '<option value="">Select Batch</option>';
        }
        if (flashFilterSelect) {
            flashFilterSelect.innerHTML = '<option value="">All Batches</option>';
        }

        snapshot.forEach(doc => {
            const data = doc.data();
            batchesCache[doc.id] = data;

            if (flashBatchSelect) {
                const opt = document.createElement('option');
                opt.value = doc.id;
                opt.textContent = `${data.name} (${data.className} ${data.board})`;
                flashBatchSelect.appendChild(opt);
            }
            if (flashFilterSelect) {
                const opt = document.createElement('option');
                opt.value = doc.id;
                opt.textContent = data.name;
                flashFilterSelect.appendChild(opt);
            }

            tbody.innerHTML += `
                <tr>
                    <td><strong>${data.name}</strong></td>
                    <td>${data.className}</td>
                    <td>${data.board}</td>
                    <td>${data.subject || '-'}</td>
                    <td>
                        <button class="btn btn-outline" onclick="deleteDoc('batches', '${doc.id}')" style="color:var(--danger-color); padding: 5px 10px;">Delete</button>
                    </td>
                </tr>
            `;
        });

        // Re-render flashcards table to update batch names
        if (typeof renderFlashcardsTable === 'function') {
            renderFlashcardsTable();
        }
    });

    // Tests
    db.collection('tests').onSnapshot(snapshot => {
        document.getElementById('statTests').innerText = snapshot.size;
        testsCache = {};
        const tbody = document.querySelector('#testsTable tbody');
        tbody.innerHTML = '';
        snapshot.forEach(doc => {
            const data = doc.data();
            testsCache[doc.id] = { id: doc.id, ...data };
            const statusClass = data.status === 'published' ? 'badge-success' : 'badge-warning';
            tbody.innerHTML += `
                <tr>
                    <td><strong>${data.title}</strong></td>
                    <td>${data.subject}</td>
                    <td>${data.duration}</td>
                    <td>${data.totalMarks}</td>
                    <td><span class="badge ${statusClass}">${data.status}</span></td>
                    <td>
                        <button class="btn btn-outline" onclick="openQuestionBuilder('${doc.id}', '${data.title}')" style="padding: 5px 10px;">Questions (${data.questionCount || 0})</button>
                        <button class="btn btn-outline" onclick="deleteDoc('tests', '${doc.id}')" style="color:var(--danger-color); padding: 5px 10px;">Delete</button>
                    </td>
                </tr>
            `;
        });
    });

    // Study Materials
    db.collection('study').onSnapshot(snapshot => {
        document.getElementById('statMaterials').innerText = snapshot.size;
        const tbody = document.querySelector('#studyTable tbody');
        tbody.innerHTML = '';
        snapshot.forEach(doc => {
            const data = doc.data();
            tbody.innerHTML += `
                <tr>
                    <td><strong>${data.title}</strong></td>
                    <td><a href="${data.url}" target="_blank">View Link</a></td>
                    <td>All</td>
                    <td>
                        <button class="btn btn-outline" onclick="deleteDoc('study', '${doc.id}')" style="color:var(--danger-color); padding: 5px 10px;">Delete</button>
                    </td>
                </tr>
            `;
        });
    });
    
    // Videos
    db.collection('videos').onSnapshot(snapshot => {
        const tbody = document.querySelector('#videosTable tbody');
        tbody.innerHTML = '';
        snapshot.forEach(doc => {
            const data = doc.data();
            tbody.innerHTML += `
                <tr>
                    <td><strong>${data.title}</strong></td>
                    <td>${data.youtubeId}</td>
                    <td>${data.subject}</td>
                    <td>
                        <button class="btn btn-outline" onclick="deleteDoc('videos', '${doc.id}')" style="color:var(--danger-color); padding: 5px 10px;">Delete</button>
                    </td>
                </tr>
            `;
        });
    });
    
    // Resources
    db.collection('resources').onSnapshot(snapshot => {
        const tbody = document.querySelector('#resourcesTable tbody');
        if (!tbody) return;
        tbody.innerHTML = '';
        if (snapshot.empty) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:var(--text-muted); padding: 16px;">No announcements or notices posted yet.</td></tr>';
            return;
        }
        snapshot.forEach(doc => {
            const data = doc.data();
            let catBadge = '';
            if (data.isUrgent) {
                catBadge = '<span class="badge badge-danger">🚨 Urgent</span>';
            } else if (data.category === 'homework_reminder') {
                catBadge = '<span class="badge badge-warning">⏰ Homework</span>';
            } else if (data.category === 'schedule') {
                catBadge = '<span class="badge" style="background:rgba(23,162,184,0.15); color:#17a2b8;">🗓️ Schedule</span>';
            } else {
                catBadge = '<span class="badge badge-success">📢 Notice</span>';
            }

            const batchName = (data.batchIds && data.batchIds.length > 0 && batchesCache && batchesCache[data.batchIds[0]])
                ? batchesCache[data.batchIds[0]].name
                : (data.batchIds && data.batchIds.length > 0 ? data.batchIds[0] : 'All Batches');

            tbody.innerHTML += `
                <tr>
                    <td>${catBadge}</td>
                    <td>
                        <strong>${data.title}</strong>
                        ${data.testId ? '<br><small style="color:var(--secondary-color); font-weight:600;"><i class="fa-solid fa-link"></i> Linked Test Attached</small>' : ''}
                        <br><span style="font-size:0.8rem; color:var(--text-muted);">${(data.content || '').substring(0, 45)}...</span>
                    </td>
                    <td><span class="badge" style="background:rgba(26,60,110,0.1); color:var(--primary-color);">${batchName}</span></td>
                    <td>${data.date || 'N/A'}</td>
                    <td>
                        <button class="btn btn-outline" onclick="deleteDoc('resources', '${doc.id}')" style="color:var(--danger-color); padding: 5px 10px;">Delete</button>
                    </td>
                </tr>
            `;
        });
    });

    // Students
    db.collection('users').where('role', '==', 'student').onSnapshot(snapshot => {
        studentsCache = {};
        const tbody = document.querySelector('#studentsTable tbody');
        if (tbody) {
            tbody.innerHTML = '';
            snapshot.forEach(doc => {
                const data = doc.data();
                if (data.uid) studentsCache[data.uid] = data;
                if (data.phone) studentsCache[data.phone] = data;
                const encName = encodeURIComponent(data.name || 'Student');
                const encPhone = encodeURIComponent(data.phone || '');
                tbody.innerHTML += `
                    <tr>
                        <td><strong>${data.name}</strong></td>
                        <td>${data.email}</td>
                        <td>${data.phone || '-'}</td>
                        <td>${data.batchName || '-'}</td>
                        <td style="display: flex; gap: 8px;">
                            <button class="btn btn-outline" onclick="openStudentWeeklyReportModal('${data.uid || doc.id}', '${encName}', '${encPhone}')" style="padding: 5px 10px; color: var(--primary-color);" title="Generate 7-Day Performance Report">
                                <i class="fa-solid fa-chart-line"></i> Report
                            </button>
                            <button class="btn btn-outline" onclick="deleteDoc('users', '${doc.id}')" style="color:var(--danger-color); padding: 5px 10px;">Remove Profile</button>
                        </td>
                    </tr>
                `;
            });
        }
        // Force refresh results table with newly cached student data
        refreshResultsTable();
    });

    // Results
    db.collection('results').orderBy('submittedAt', 'desc').onSnapshot(snapshot => {
        resultsCacheSnapshot = snapshot;
        const statResultsElem = document.getElementById('statResults');
        if (statResultsElem) statResultsElem.innerText = snapshot.size;
        refreshResultsTable();
    });

    // Flashcards
    db.collection('flashcards').onSnapshot(snapshot => {
        flashcardsCacheSnapshot = snapshot;
        const statFlashElem = document.getElementById('statFlashcards');
        if (statFlashElem) statFlashElem.innerText = snapshot.size;
        renderFlashcardsTable();
    });
}

// ----------------------------------------------------
// Form Submissions (Create Data)
// ----------------------------------------------------

document.getElementById('batchForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const batch = {
        name: document.getElementById('batchName').value,
        className: document.getElementById('batchClass').value,
        board: document.getElementById('batchBoard').value,
        subject: document.getElementById('batchSubject').value
    };
    await db.collection('batches').add(batch);
    closeModal('batchModal');
    e.target.reset();
});

document.getElementById('testForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const test = {
        title: document.getElementById('testTitle').value,
        subject: document.getElementById('testSubject').value,
        duration: parseInt(document.getElementById('testDuration').value),
        totalMarks: parseInt(document.getElementById('testMarks').value),
        status: 'published',
        questionCount: 0,
        batchIds: []
    };
    await db.collection('tests').add(test);
    closeModal('testModal');
    e.target.reset();
});

// ----------------------------------------------------
// Paper Studio Bulk Test Import
// ----------------------------------------------------
async function openImportPaperStudioModal() {
    const sel = document.getElementById('paperStudioBatchSelect');
    if (sel) {
        sel.innerHTML = '<option value="">All Batches (Public to Enrolled Students)</option>';
        try {
            const snap = await db.collection('batches').get();
            snap.forEach(doc => {
                const b = doc.data();
                sel.innerHTML += `<option value="${doc.id}">${b.name} (${b.className}th - ${b.board})</option>`;
            });
        } catch (e) {
            console.warn("Could not load batches for import:", e);
        }
    }
    const msg = document.getElementById('importStatusMessage');
    if (msg) msg.style.display = 'none';
    openModal('importPaperStudioModal');
}

// Auto-fill textarea when JSON file is chosen
document.getElementById('paperStudioJsonFile')?.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
        document.getElementById('paperStudioJsonText').value = event.target.result;
    };
    reader.readAsText(file);
});

document.getElementById('importPaperStudioForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btnSubmitImportPaperStudio');
    const msg = document.getElementById('importStatusMessage');
    const text = document.getElementById('paperStudioJsonText').value.trim();
    const batchId = document.getElementById('paperStudioBatchSelect').value;

    if (!text) {
        alert("Please paste the Test JSON or select a JSON file.");
        return;
    }

    let bundle;
    try {
        bundle = JSON.parse(text);
    } catch (err) {
        alert("Invalid JSON format: " + err.message);
        return;
    }

    // Support both bundle formats: { test: {...}, questions: [...] } or direct questions array [...]
    let testData = bundle.test || {};
    let questionsList = bundle.questions || (Array.isArray(bundle) ? bundle : []);

    if (questionsList.length === 0) {
        alert("No questions found in this JSON data.");
        return;
    }

    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Importing...';
    if (msg) {
        msg.style.display = 'block';
        msg.style.background = 'rgba(56, 189, 248, 0.15)';
        msg.style.color = '#38bdf8';
        msg.innerText = `Publishing test with ${questionsList.length} questions...`;
    }

    try {
        const totalMarks = testData.totalMarks || questionsList.reduce((sum, q) => sum + (parseInt(q.marks) || 1), 0);
        const finalBatchIds = batchId ? [batchId] : (testData.batchIds || []);

        const testDoc = {
            title: testData.title || "Imported Practice Test",
            subject: testData.subject || "General",
            className: testData.className || "Class 10",
            duration: parseInt(testData.duration) || 30,
            totalMarks: parseInt(totalMarks),
            status: "published",
            questionCount: questionsList.length,
            batchIds: finalBatchIds,
            dueDate: testData.dueDate || (Date.now() + 7 * 86400000),
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        };

        const testRef = await db.collection('tests').add(testDoc);
        const testId = testRef.id;

        // Write questions to subcollection
        // Firestore batches support up to 500 operations
        let batch = db.batch();
        let opCount = 0;

        for (let i = 0; i < questionsList.length; i++) {
            const q = questionsList[i];
            const isMcq = (q.type === 'mcq') || (Array.isArray(q.options) && q.options.length >= 2);
            const qDocRef = db.collection('tests').doc(testId).collection('questions').doc();

            const questionDoc = {
                text: q.text || q.body || "",
                type: isMcq ? "mcq" : "subjective",
                options: q.options || [],
                correctAnswer: isMcq ? (q.correctAnswer !== undefined ? parseInt(q.correctAnswer) : 0) : -1,
                modelAnswer: q.modelAnswer || "",
                marks: parseInt(q.marks) || (isMcq ? 4 : 2),
                negativeMarks: isMcq ? (q.negativeMarks !== undefined ? parseFloat(q.negativeMarks) : 1.0) : 0.0,
                order: q.order !== undefined ? parseInt(q.order) : i,
                imageUrl: q.imageUrl || null
            };

            batch.set(qDocRef, questionDoc);
            opCount++;

            if (opCount === 450) {
                await batch.commit();
                batch = db.batch();
                opCount = 0;
            }
        }

        if (opCount > 0) {
            await batch.commit();
        }

        if (msg) {
            msg.style.background = 'rgba(52, 211, 153, 0.15)';
            msg.style.color = '#34d399';
            msg.innerText = `✅ Test "${testDoc.title}" successfully created with ${questionsList.length} questions!`;
        }

        setTimeout(() => {
            closeModal('importPaperStudioModal');
            document.getElementById('importPaperStudioForm')?.reset();
            if (msg) msg.style.display = 'none';
        }, 1500);

        alert(`✅ Test "${testDoc.title}" imported & published successfully!`);
    } catch (error) {
        console.error("Import error:", error);
        alert("Failed to import test: " + error.message);
        if (msg) {
            msg.style.background = 'rgba(239, 68, 68, 0.15)';
            msg.style.color = '#f87171';
            msg.innerText = "❌ Error: " + error.message;
        }
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Import & Publish Test';
    }
});

document.getElementById('studyForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const material = {
        title: document.getElementById('studyTitle').value,
        url: document.getElementById('studyUrl').value,
        type: 'pdf',
        batchIds: []
    };
    await db.collection('study').add(material);
    closeModal('studyModal');
    e.target.reset();
});

document.getElementById('videoForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const video = {
        title: document.getElementById('videoTitle').value,
        youtubeId: document.getElementById('videoYoutubeId').value,
        subject: document.getElementById('videoSubject').value,
        batchIds: [],
        thumbnailUrl: `https://img.youtube.com/vi/${document.getElementById('videoYoutubeId').value}/0.jpg`
    };
    await db.collection('videos').add(video);
    closeModal('videoModal');
    e.target.reset();
});

function openResourceModal() {
    const batchSelect = document.getElementById('resourceBatch');
    if (batchSelect) {
        batchSelect.innerHTML = '<option value="">All Batches (Global Broadcast)</option>';
        Object.keys(batchesCache).forEach(id => {
            const b = batchesCache[id];
            batchSelect.innerHTML += `<option value="${id}">${b.name} (${b.className || 'General'})</option>`;
        });
    }

    const testSelect = document.getElementById('resourceTest');
    if (testSelect) {
        testSelect.innerHTML = '<option value="">-- None (Information Only) --</option>';
        Object.keys(testsCache).forEach(id => {
            const t = testsCache[id];
            testSelect.innerHTML += `<option value="${id}">${t.title} (${t.subject || 'All'})</option>`;
        });
    }

    const dateInput = document.getElementById('resourceDate');
    if (dateInput) {
        const d = new Date();
        const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
        dateInput.value = `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
    }

    const urgentCheckbox = document.getElementById('resourceIsUrgent');
    if (urgentCheckbox) urgentCheckbox.checked = false;

    const categorySelect = document.getElementById('resourceCategory');
    if (categorySelect) categorySelect.value = 'announcement';

    openModal('resourceModal');
}
window.openResourceModal = openResourceModal;

document.getElementById('resourceCategory')?.addEventListener('change', (e) => {
    const cat = e.target.value;
    const urgentCb = document.getElementById('resourceIsUrgent');
    if (urgentCb && cat === 'urgent') {
        urgentCb.checked = true;
    }
});

document.getElementById('resourceForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const batchId = document.getElementById('resourceBatch').value;
    const category = document.getElementById('resourceCategory').value || 'announcement';
    const testId = document.getElementById('resourceTest').value || '';
    const isUrgent = document.getElementById('resourceIsUrgent').checked;

    const resource = {
        title: document.getElementById('resourceTitle').value.trim(),
        date: document.getElementById('resourceDate').value.trim(),
        content: document.getElementById('resourceContent').value.trim(),
        category: category,
        batchIds: batchId ? [batchId] : [],
        testId: testId,
        isUrgent: isUrgent,
        createdAt: Date.now()
    };
    await db.collection('resources').add(resource);
    closeModal('resourceModal');
    e.target.reset();
    alert('✅ Notice broadcasted successfully to students!');
});

function openDailyQuestionModal() {
    const dateInput = document.getElementById('dailyDate');
    if (dateInput) {
        const today = new Date();
        const yyyy = today.getFullYear();
        const mm = String(today.getMonth() + 1).padStart(2, '0');
        const dd = String(today.getDate()).padStart(2, '0');
        dateInput.value = `${yyyy}-${mm}-${dd}`;
    }
    openModal('dailyQuestionModal');
}
window.openDailyQuestionModal = openDailyQuestionModal;

document.getElementById('dailyQuestionForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Publishing...';
    }

    try {
        const date = document.getElementById('dailyDate').value;
        const subject = document.getElementById('dailySubject').value;
        const targetExam = document.getElementById('dailyExam').value;
        const text = document.getElementById('dailyText').value.trim();
        const optA = document.getElementById('dailyOptA').value.trim();
        const optB = document.getElementById('dailyOptB').value.trim();
        const optC = document.getElementById('dailyOptC').value.trim();
        const optD = document.getElementById('dailyOptD').value.trim();
        const correctAnswer = parseInt(document.getElementById('dailyCorrect').value, 10);
        const explanation = document.getElementById('dailyExplanation').value.trim();

        const dailyQuestion = {
            date: date,
            subject: subject,
            targetExam: targetExam,
            text: text,
            options: [optA, optB, optC, optD],
            correctAnswer: correctAnswer,
            explanation: explanation,
            createdAt: Date.now()
        };

        await db.collection('daily_questions').add(dailyQuestion);
        closeModal('dailyQuestionModal');
        e.target.reset();
        alert('🎯 Question of the Day published successfully to student apps!');
    } catch (error) {
        console.error("Failed to publish Daily Question:", error);
        alert("Error publishing Daily Question: " + error.message);
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Broadcast Question of the Day';
        }
    }
});

document.getElementById('broadcastForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btnSendBroadcast');
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Broadcasting...';

    try {
        const title = document.getElementById('broadcastTitle').value.trim();
        const content = document.getElementById('broadcastContent').value.trim();
        const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

        // Save high-priority resource notice trigger
        await db.collection('resources').add({
            title: "📢 ALERT: " + title,
            date: today,
            content: content,
            batchIds: [],
            isUrgent: true,
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });

        alert("✅ Push Alert Announcement sent successfully to all students!");
        closeModal('broadcastModal');
        e.target.reset();
    } catch (err) {
        alert("❌ Error broadcasting notification: " + err.message);
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Send Push Announcement';
    }
});

// ----------------------------------------------------
// Student Management
// ----------------------------------------------------
async function openStudentModal() {
    const select = document.getElementById('studentBatch');
    select.innerHTML = '<option value="">Loading batches...</option>';
    
    try {
        const snapshot = await db.collection('batches').get();
        select.innerHTML = '<option value="">Select a batch...</option>';
        snapshot.forEach(doc => {
            const batch = doc.data();
            select.innerHTML += `<option value="${doc.id}">${batch.name} (${batch.className}th - ${batch.board})</option>`;
        });
        openModal('studentModal');
    } catch (error) {
        alert("Failed to load batches: " + error.message);
    }
}

document.getElementById('studentForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btnCreateStudent');
    const originalText = btn.innerText;
    btn.disabled = true;
    btn.innerText = "Creating Account...";

    const name = document.getElementById('studentName').value;
    const email = document.getElementById('studentEmail').value;
    let phone = document.getElementById('studentPhone').value.trim();
    if (phone) {
        const cleaned = phone.replace(/[^0-9+]/g, '');
        if (cleaned.startsWith('+')) {
            phone = cleaned;
        } else if (cleaned.length === 10) {
            phone = '+91' + cleaned;
        } else if (cleaned.length === 12 && cleaned.startsWith('91')) {
            phone = '+' + cleaned;
        } else {
            phone = cleaned;
        }
    }
    const password = document.getElementById('studentPassword').value;
    const batchSelect = document.getElementById('studentBatch');
    const batchId = batchSelect.value;
    const batchName = batchSelect.options[batchSelect.selectedIndex].text;

    try {
        // Initialize isolated secondary Firebase app to create user without signing out the current admin
        const secondaryApp = firebase.initializeApp(firebaseConfig, "Secondary");
        const userCredential = await secondaryApp.auth().createUserWithEmailAndPassword(email, password);
        const uid = userCredential.user.uid;
        
        // Log out the secondary user session
        await secondaryApp.auth().signOut();
        // Destroy the secondary app instance
        await secondaryApp.delete();

        // Save profile metadata in Firestore under the admin's session (primary app)
        await db.collection('users').doc(uid).set({
            uid: uid,
            name: name,
            email: email,
            phone: phone,
            batchId: batchId,
            batchName: batchName,
            role: 'student',
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });

        closeModal('studentModal');
        e.target.reset();
        alert("Student account successfully created!");
    } catch (error) {
        alert("Error: " + error.message);
    } finally {
        btn.disabled = false;
        btn.innerText = originalText;
    }
});

// Helper for deletion
async function deleteDoc(collection, docId) {
    if (confirm('Are you sure you want to delete this item?')) {
        await db.collection(collection).doc(docId).delete();
    }
}

// ----------------------------------------------------
// Question Builder
// ----------------------------------------------------
let currentTestId = '';
let currentTestTitle = '';
let questionsUnsubscribe = null;

function openQuestionBuilder(testId, testTitle) {
    currentTestId = testId;
    currentTestTitle = testTitle;
    document.getElementById('qbTestTitle').innerText = testTitle;
    loadQuestions(testId);
    openModal('questionBuilderModal');
}

function loadQuestions(testId) {
    const list = document.getElementById('questionsList');
    list.innerHTML = '<p style="color: var(--text-muted);">Loading questions...</p>';

    // Unsubscribe from previous listener if any
    if (questionsUnsubscribe) questionsUnsubscribe();

    questionsUnsubscribe = db.collection('tests').doc(testId).collection('questions').orderBy('order')
      .onSnapshot(snapshot => {
        list.innerHTML = '';
        if (snapshot.empty) {
            list.innerHTML = '<p style="color: var(--text-muted);">No questions yet. Add your first question below.</p>';
            return;
        }
        snapshot.forEach(doc => {
            const q = doc.data();
            if (q.type === 'subjective') {
                list.innerHTML += `
                    <div style="padding: 12px; border: 1px solid var(--border-color); border-radius: 8px; margin-bottom: 8px;">
                        <div style="display: flex; justify-content: space-between; align-items: start;">
                            <div>
                                <strong style="color: var(--secondary-color);">Q${snapshot.docs.indexOf(doc) + 1}. [Subjective]</strong> ${q.text}<br>
                                <span style="font-size: 0.8rem; color: var(--text-muted);">${q.marks} mark(s)</span>
                            </div>
                            <button class="btn btn-outline" onclick="deleteQuestion('${testId}', '${doc.id}')" style="color:var(--danger-color); padding: 4px 8px; font-size: 0.8rem;">✕</button>
                        </div>
                    </div>
                `;
            } else {
                const correctLetter = ['A','B','C','D'][q.correctAnswer] || '?';
                list.innerHTML += `
                    <div style="padding: 12px; border: 1px solid var(--border-color); border-radius: 8px; margin-bottom: 8px;">
                        <div style="display: flex; justify-content: space-between; align-items: start;">
                            <div>
                                <strong>Q${snapshot.docs.indexOf(doc) + 1}.</strong> ${q.text}<br>
                                <span style="font-size: 0.85rem; color: var(--text-muted);">
                                    A) ${q.options[0]} &nbsp; B) ${q.options[1]} &nbsp; C) ${q.options[2]} &nbsp; D) ${q.options[3]}
                                </span><br>
                                <span style="font-size: 0.8rem; color: var(--success-color);">✓ Correct: ${correctLetter}</span>
                                <span style="font-size: 0.8rem; color: var(--text-muted); margin-left: 12px;">${q.marks} mark(s)</span>
                                ${q.negativeMarks ? `<span style="font-size: 0.8rem; color: var(--danger-color); margin-left: 8px;">-${q.negativeMarks}</span>` : ''}
                            </div>
                            <button class="btn btn-outline" onclick="deleteQuestion('${testId}', '${doc.id}')" style="color:var(--danger-color); padding: 4px 8px; font-size: 0.8rem;">✕</button>
                        </div>
                    </div>
                `;
            }
        });
    });
}

function toggleQuestionTypeFields() {
    const qType = document.getElementById('qType').value;
    const mcqContainer = document.getElementById('mcqFieldsContainer');
    const subjectiveContainer = document.getElementById('subjectiveFieldsContainer');
    
    const mcqInputs = mcqContainer.querySelectorAll('input, select');
    const subjectiveInputs = subjectiveContainer.querySelectorAll('input');

    if (qType === 'subjective') {
        mcqContainer.style.display = 'none';
        subjectiveContainer.style.display = 'block';
        
        mcqInputs.forEach(input => input.removeAttribute('required'));
        subjectiveInputs.forEach(input => input.setAttribute('required', ''));
    } else {
        mcqContainer.style.display = 'block';
        subjectiveContainer.style.display = 'none';
        
        mcqInputs.forEach(input => input.setAttribute('required', ''));
        subjectiveInputs.forEach(input => input.removeAttribute('required'));
    }
}

document.getElementById('questionForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const qType = document.getElementById('qType').value;
    const questionCount = await db.collection('tests').doc(currentTestId).collection('questions').get().then(s => s.size);
    
    let question = {};
    if (qType === 'subjective') {
        question = {
            text: document.getElementById('qText').value,
            type: 'subjective',
            options: [],
            correctAnswer: -1,
            marks: parseInt(document.getElementById('qSubjectiveMarks').value) || 1,
            negativeMarks: 0,
            order: questionCount
        };
    } else {
        question = {
            text: document.getElementById('qText').value,
            type: 'mcq',
            options: [
                document.getElementById('qOptionA').value,
                document.getElementById('qOptionB').value,
                document.getElementById('qOptionC').value,
                document.getElementById('qOptionD').value
            ],
            correctAnswer: parseInt(document.getElementById('qCorrectAnswer').value),
            marks: parseInt(document.getElementById('qMarks').value) || 1,
            negativeMarks: parseFloat(document.getElementById('qNegativeMarks').value) || 0,
            order: questionCount
        };
    }
    
    await db.collection('tests').doc(currentTestId).collection('questions').add(question);
    // Update questionCount on the test document
    await db.collection('tests').doc(currentTestId).update({ questionCount: questionCount + 1 });
    
    e.target.reset();
    document.getElementById('qType').value = qType;
    toggleQuestionTypeFields();
    
    // Set default values back
    if (qType === 'mcq') {
        document.getElementById('qMarks').value = '1';
        document.getElementById('qNegativeMarks').value = '0';
    } else {
        document.getElementById('qSubjectiveMarks').value = '1';
    }
});

async function deleteQuestion(testId, questionId) {
    if (confirm('Delete this question?')) {
        await db.collection('tests').doc(testId).collection('questions').doc(questionId).delete();
        const newCount = await db.collection('tests').doc(testId).collection('questions').get().then(s => s.size);
        await db.collection('tests').doc(testId).update({ questionCount: newCount });
    }
}

// ----------------------------------------------------
// PDF Parser & Answer Key Logic
// ----------------------------------------------------
// Configure PDF.js worker
if (typeof pdfjsLib !== 'undefined') {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js';
}

let tempParsedQuestions = [];
let tempAnswerKey = {}; // Maps questionNumber -> correctAnswerIndex

async function handleAnswerKeyUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const btn = document.getElementById('btnUploadAnswerKeyPdf');
    const originalText = btn.innerText;
    btn.disabled = true;
    btn.innerText = "Parsing Key...";

    try {
        const text = await extractTextFromPdf(file);
        tempAnswerKey = parseAnswerKeyFromText(text);
        const keysCount = Object.keys(tempAnswerKey).length;
        
        if (keysCount === 0) {
            alert("No correct answer mappings matched the expected format. Please verify the PDF format:\n\nE.g.\n1. B\n2. C\nQ3: A\n4) D");
            btn.disabled = false;
            btn.innerText = originalText;
            event.target.value = '';
            return;
        }

        btn.innerText = `Key Parsed (${keysCount} answers)`;
        btn.style.borderColor = 'var(--success-color)';
        btn.style.color = 'var(--success-color)';

        // If questions are already parsed and shown in preview, update their correct answers / model answers!
        if (tempParsedQuestions.length > 0) {
            tempParsedQuestions.forEach((q, index) => {
                const qNum = index + 1;
                const keyEntry = tempAnswerKey[qNum];
                if (keyEntry) {
                    if (q.type === 'mcq' && keyEntry.type === 'mcq') {
                        q.correctAnswer = keyEntry.answer;
                    } else if (q.type === 'subjective' && keyEntry.type === 'subjective') {
                        q.modelAnswer = keyEntry.answer;
                    }
                }
            });
            renderPdfPreview();
        }
    } catch (error) {
        alert("Failed to parse Answer Key PDF: " + error.message);
    } finally {
        btn.disabled = false;
        event.target.value = '';
    }
}

function parseAnswerKeyFromText(text) {
    const cleanText = text.replace(/\s+/g, ' ');
    // Split the text into blocks by question numbers, e.g. "1." or "Q1:" or "1)"
    const blocks = cleanText.split(/(?=\b(?:Q|Question)?\s*\d+\s*[\.\:\-\)])/gi);
    const keyMap = {};
    
    blocks.forEach(block => {
        block = block.trim();
        if (!block) return;
        
        const numMatch = block.match(/^(?:Q|Question)?\s*(\d+)\s*[\.\:\-\)]/i);
        if (!numMatch) return;
        const qNum = parseInt(numMatch[1]);
        const remainingText = block.substring(numMatch[0].length).trim();
        
        // If the remaining text is just a single letter A-D (optionally surrounded by spaces/symbols)
        const mcqMatch = remainingText.match(/^[A-D]$/i);
        if (mcqMatch) {
            keyMap[qNum] = {
                type: 'mcq',
                answer: ['A', 'B', 'C', 'D'].indexOf(mcqMatch[0].toUpperCase())
            };
        } else {
            keyMap[qNum] = {
                type: 'subjective',
                answer: remainingText
            };
        }
    });
    return keyMap;
}

async function handlePdfUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const btn = document.getElementById('btnUploadQuestionPdf');
    const originalText = btn.innerText;
    btn.disabled = true;
    btn.innerText = "Parsing Questions...";

    try {
        const text = await extractTextFromPdf(file);
        tempParsedQuestions = parseQuestionsFromText(text);
        
        if (tempParsedQuestions.length === 0) {
            alert("Could not extract any questions from the PDF. Please check its formatting.");
            btn.disabled = false;
            btn.innerText = originalText;
            event.target.value = '';
            return;
        }

        btn.innerText = `Questions Parsed (${tempParsedQuestions.length})`;
        renderPdfPreview();
    } catch (error) {
        alert("Failed to parse PDF: " + error.message);
    } finally {
        btn.disabled = false;
        event.target.value = '';
    }
}

function extractTextFromPdf(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = async function() {
            try {
                const typedarray = new Uint8Array(this.result);
                const pdf = await pdfjsLib.getDocument({ data: typedarray }).promise;
                let fullText = '';
                for (let i = 1; i <= pdf.numPages; i++) {
                    const page = await pdf.getPage(i);
                    const textContent = await page.getTextContent();
                    const pageText = textContent.items.map(item => item.str).join(' ');
                    fullText += pageText + '\n';
                }
                resolve(fullText);
            } catch (error) {
                reject(error);
            }
        };
        reader.onerror = reject;
        reader.readAsArrayBuffer(file);
    });
}

function parseQuestionsFromText(text) {
    const cleanText = text.replace(/\s+/g, ' ');
    // Split by question boundaries: match numbers followed by dot or bracket, e.g. " 1. " or " 2) "
    const questionBlocks = cleanText.split(/(?=\b\d+[\.\)]\s)/g);
    const parsedQuestions = [];

    questionBlocks.forEach((block, index) => {
        block = block.trim();
        if (!block) return;

        const qNum = index + 1;

        // Matches option lists (e.g. A. option text B. option text...)
        const optionsRegex = /(?:^|\s+)([A-D])[\.\)]\s*(.*?)(?=\s+[A-D][\.\)]|$)/gi;
        const optionsMatches = [...block.matchAll(optionsRegex)];

        if (optionsMatches.length >= 4) {
            // MCQ question
            const options = [];
            optionsMatches.slice(0, 4).forEach(m => options.push(m[2].trim()));

            const firstOptIndex = block.indexOf(optionsMatches[0][0]);
            let questionText = block.substring(0, firstOptIndex).replace(/^\d+[\.\)]\s*/, '').trim();

            // Extract correct answer from text if it exists (e.g. "Answer: B")
            const answerMatch = block.match(/(?:Answer|Ans|Correct)\s*:\s*([A-D])/i);
            let correctAnswerIndex = 0;
            if (answerMatch) {
                const correctLetter = answerMatch[1].toUpperCase();
                correctAnswerIndex = ['A', 'B', 'C', 'D'].indexOf(correctLetter);
            } else if (tempAnswerKey[qNum] !== undefined && tempAnswerKey[qNum].type === 'mcq') {
                // Otherwise use the pre-parsed answer key
                correctAnswerIndex = tempAnswerKey[qNum].answer;
            }

            parsedQuestions.push({
                text: questionText,
                type: 'mcq',
                options: options,
                correctAnswer: correctAnswerIndex >= 0 ? correctAnswerIndex : 0,
                marks: 1,
                negativeMarks: 0
            });
        } else {
            // Subjective / Extract-based question
            const questionText = block.replace(/^\d+[\.\)]\s*/, '').trim();
            let modelAnswer = "";
            if (tempAnswerKey[qNum] !== undefined && tempAnswerKey[qNum].type === 'subjective') {
                modelAnswer = tempAnswerKey[qNum].answer;
            }
            parsedQuestions.push({
                text: questionText,
                type: 'subjective',
                options: [],
                correctAnswer: -1,
                modelAnswer: modelAnswer,
                marks: 1,
                negativeMarks: 0
            });
        }
    });

    return parsedQuestions;
}

function renderPdfPreview() {
    const previewList = document.getElementById('pdfPreviewList');
    previewList.innerHTML = '';
    
    document.getElementById('parsedCount').innerText = tempParsedQuestions.length;

    tempParsedQuestions.forEach((q, index) => {
        if (q.type === 'subjective') {
            previewList.innerHTML += `
                <div class="parsed-question-card" style="margin-bottom: 15px; padding: 12px; border: 1px solid var(--border-color); border-radius: 8px;" data-index="${index}" data-type="subjective">
                    <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                        <div>
                            <strong style="color: var(--secondary-color);">Question ${index + 1} [Subjective]</strong>
                        </div>
                        <button class="btn btn-outline" onclick="removeParsedQuestion(${index})" style="color: var(--danger-color); padding: 2px 6px; font-size: 0.75rem;">✕ Remove</button>
                    </div>
                    <div class="form-group">
                        <textarea class="form-control q-text-input" rows="2" style="font-size: 0.9rem;" required>${q.text}</textarea>
                    </div>
                    <div class="form-group" style="margin-top: 8px; margin-bottom: 8px;">
                        <label style="font-size: 0.8rem; color: var(--text-muted);">Model Answer Key (Optional):</label>
                        <textarea class="form-control q-model-answer" rows="2" style="font-size: 0.85rem;" placeholder="Model answer text...">${q.modelAnswer || ''}</textarea>
                    </div>
                    <div style="display: grid; grid-template-columns: 1fr; gap: 8px;">
                        <div style="display: flex; align-items: center; gap: 6px;">
                            <label style="font-size: 0.8rem; margin: 0;">Marks:</label>
                            <input type="number" class="form-control q-marks" value="${q.marks}" style="font-size: 0.8rem; padding: 4px; width: 50px;" required>
                        </div>
                    </div>
                </div>
            `;
        } else {
            previewList.innerHTML += `
                <div class="parsed-question-card" style="margin-bottom: 15px; padding: 12px; border: 1px solid var(--border-color); border-radius: 8px;" data-index="${index}" data-type="mcq">
                    <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                        <strong>Question ${index + 1} [MCQ]</strong>
                        <button class="btn btn-outline" onclick="removeParsedQuestion(${index})" style="color: var(--danger-color); padding: 2px 6px; font-size: 0.75rem;">✕ Remove</button>
                    </div>
                    <div class="form-group">
                        <textarea class="form-control q-text-input" rows="2" style="font-size: 0.9rem;" required>${q.text}</textarea>
                    </div>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 8px;">
                        <input type="text" class="form-control q-opt-a" value="${q.options[0]}" style="font-size: 0.85rem;" required>
                        <input type="text" class="form-control q-opt-b" value="${q.options[1]}" style="font-size: 0.85rem;" required>
                        <input type="text" class="form-control q-opt-c" value="${q.options[2]}" style="font-size: 0.85rem;" required>
                        <input type="text" class="form-control q-opt-d" value="${q.options[3]}" style="font-size: 0.85rem;" required>
                    </div>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                        <div style="display: flex; align-items: center; gap: 6px;">
                            <label style="font-size: 0.8rem; margin: 0;">Correct Answer:</label>
                            <select class="form-control q-correct" style="font-size: 0.8rem; padding: 4px;">
                                <option value="0" ${q.correctAnswer === 0 ? 'selected' : ''}>A</option>
                                <option value="1" ${q.correctAnswer === 1 ? 'selected' : ''}>B</option>
                                <option value="2" ${q.correctAnswer === 2 ? 'selected' : ''}>C</option>
                                <option value="3" ${q.correctAnswer === 3 ? 'selected' : ''}>D</option>
                            </select>
                        </div>
                        <div style="display: flex; align-items: center; gap: 6px;">
                            <label style="font-size: 0.8rem; margin: 0;">Marks:</label>
                            <input type="number" class="form-control q-marks" value="${q.marks}" style="font-size: 0.8rem; padding: 4px; width: 50px;" required>
                        </div>
                    </div>
                </div>
            `;
        }
    });

    // Toggle views
    document.getElementById('standardQuestionSection').style.display = 'none';
    document.getElementById('pdfPreviewSection').style.display = 'block';
}

function removeParsedQuestion(index) {
    tempParsedQuestions.splice(index, 1);
    if (tempParsedQuestions.length === 0) {
        cancelPdfImport();
    } else {
        renderPdfPreview();
    }
}

function cancelPdfImport() {
    tempParsedQuestions = [];
    tempAnswerKey = {};
    
    // Reset buttons
    const btnQ = document.getElementById('btnUploadQuestionPdf');
    btnQ.innerText = "Choose PDF";
    const btnK = document.getElementById('btnUploadAnswerKeyPdf');
    btnK.innerText = "Choose Key PDF";
    btnK.style.borderColor = 'var(--border-color)';
    btnK.style.color = 'var(--text-color)';
    
    document.getElementById('standardQuestionSection').style.display = 'block';
    document.getElementById('pdfPreviewSection').style.display = 'none';
}

async function confirmPdfImport() {
    const btn = document.getElementById('btnConfirmPdfImport');
    const originalText = btn.innerText;
    btn.disabled = true;
    btn.innerText = "Saving to Database...";

    try {
        const questionCards = document.querySelectorAll('.parsed-question-card');
        const batch = db.batch();
        const testRef = db.collection('tests').doc(currentTestId);
        
        let startOrder = await testRef.collection('questions').get().then(s => s.size);

        questionCards.forEach(card => {
            const index = card.getAttribute('data-index');
            const type = card.getAttribute('data-type');
            const text = card.querySelector('.q-text-input').value;
            const marks = parseInt(card.querySelector('.q-marks').value) || 1;

            const qRef = testRef.collection('questions').doc();
            
            if (type === 'subjective') {
                const modelAnswer = card.querySelector('.q-model-answer').value;
                batch.set(qRef, {
                    text: text,
                    type: 'subjective',
                    options: [],
                    correctAnswer: -1,
                    modelAnswer: modelAnswer,
                    marks: marks,
                    negativeMarks: 0,
                    order: startOrder++
                });
            } else {
                const optA = card.querySelector('.q-opt-a').value;
                const optB = card.querySelector('.q-opt-b').value;
                const optC = card.querySelector('.q-opt-c').value;
                const optD = card.querySelector('.q-opt-d').value;
                const correctAnswer = parseInt(card.querySelector('.q-correct').value);

                batch.set(qRef, {
                    text: text,
                    type: 'mcq',
                    options: [optA, optB, optC, optD],
                    correctAnswer: correctAnswer,
                    marks: marks,
                    negativeMarks: 0,
                    order: startOrder++
                });
            }
        });

        // Write batch
        await batch.commit();

        // Sync questionCount metadata
        await testRef.update({ questionCount: startOrder });

        cancelPdfImport();
        alert("Successfully imported all questions!");
    } catch (error) {
        alert("Failed to import questions: " + error.message);
    } finally {
        btn.disabled = false;
        btn.innerText = originalText;
    }
}

function handleWebPasteImport() {
    const rawText = document.getElementById('webPasteInput').value.trim();
    if (!rawText) {
        alert("Please paste some text before clicking Parse.");
        return;
    }
    
    tempParsedQuestions = parseQuestionsFromText(rawText);
    
    if (tempParsedQuestions.length === 0) {
        alert("Could not extract any questions from the pasted text. Please verify it follows standard formatting (e.g. numbered questions and option lists).");
        return;
    }
    
    document.getElementById('webPasteInput').value = '';
    renderPdfPreview();
}

async function handleUrlImport() {
    const url = document.getElementById('webUrlInput').value.trim();
    if (!url) {
        alert("Please enter a URL.");
        return;
    }
    
    const btn = document.getElementById('btnUrlImport');
    const originalText = btn.innerText;
    btn.disabled = true;
    btn.innerText = "Fetching...";
    
    try {
        const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`;
        const response = await fetch(proxyUrl);
        if (!response.ok) throw new Error("CORS Proxy request failed");
        
        const html = await response.text();
        
        const tempDiv = document.createElement("div");
        tempDiv.innerHTML = html;
        const text = tempDiv.textContent || tempDiv.innerText || "";
        
        tempParsedQuestions = parseQuestionsFromText(text);
        
        if (tempParsedQuestions.length === 0) {
            alert("No questions could be automatically extracted from the webpage. Please copy the question text manually and paste it into the 'Paste text' area.");
            return;
        }
        
        document.getElementById('webUrlInput').value = '';
        renderPdfPreview();
    } catch (error) {
        alert("Failed to fetch webpage: " + error.message + "\n\nTip: You can manually copy the question text from the page and paste it into the 'Paste text' area below.");
    } finally {
        btn.disabled = false;
        btn.innerText = originalText;
    }
}

// ----------------------------------------------------
// Results & Subjective Grading
// ----------------------------------------------------
let currentGradingResultId = '';
let currentGradingQuestions = [];

async function openGradingModal(resultId) {
    currentGradingResultId = resultId;
    
    // Clear and show loading
    document.getElementById('gradingStudentName').innerText = 'Loading...';
    document.getElementById('gradingStudentEmail').innerText = '';
    document.getElementById('gradingTestTitle').innerText = '';
    document.getElementById('gradingSubmittedTime').innerText = '';
    document.getElementById('gradingStatusBadge').innerHTML = '';
    
    const container = document.getElementById('gradingQuestionsContainer');
    container.innerHTML = '<p style="color:var(--text-muted); padding:20px; text-align:center;">Loading attempt details...</p>';
    
    openModal('gradingModal');
    
    try {
        const resultDoc = await db.collection('results').doc(resultId).get();
        if (!resultDoc.exists) {
            alert("Submission not found!");
            closeModal('gradingModal');
            return;
        }
        const result = resultDoc.data();
        
        document.getElementById('gradingStudentName').innerText = result.studentName || 'Student';
        document.getElementById('gradingStudentEmail').innerText = result.studentEmail || '';
        document.getElementById('gradingTestTitle').innerText = result.testTitle || '';
        document.getElementById('gradingSubmittedTime').innerText = result.submittedAt ? new Date(result.submittedAt).toLocaleString() : 'N/A';
        
        let statusHtml = '';
        if (result.cheated) {
            statusHtml = '<span class="badge badge-danger">⚠️ CHEATED (App Exited)</span>';
        } else if (result.graded) {
            statusHtml = '<span class="badge badge-success">GRADED</span>';
        } else {
            statusHtml = '<span class="badge badge-warning">NEEDS GRADING</span>';
        }
        if (result.autoSubmitted) {
            statusHtml += ' <span class="badge badge-timeout" title="Auto-submitted due to timer expiry">⏰ Timeout</span>';
        }
        document.getElementById('gradingStatusBadge').innerHTML = statusHtml;
        
        // Fetch test questions
        const questionsSnapshot = await db.collection('tests').doc(result.testId).collection('questions').orderBy('order').get();
        
        container.innerHTML = '';
        currentGradingQuestions = [];
        
        if (questionsSnapshot.empty) {
            container.innerHTML = '<p style="color:var(--text-muted); padding:20px; text-align:center;">No questions found in this test.</p>';
            return;
        }
        
        questionsSnapshot.forEach(doc => {
            const q = doc.data();
            q.id = doc.id;
            currentGradingQuestions.push(q);
            
            let cardClass = 'grading-question-card';
            let detailHtml = '';
            
            if (q.type === 'mcq') {
                const studentAns = result.answers ? result.answers[q.id] : undefined;
                const isCorrect = studentAns === q.correctAnswer;
                cardClass += isCorrect ? ' mcq-correct' : ' mcq-wrong';
                
                const letterSelected = studentAns !== undefined ? ['A','B','C','D'][studentAns] : 'Unanswered';
                const letterCorrect = ['A','B','C','D'][q.correctAnswer];
                
                detailHtml = `
                    <div style="font-size:0.9rem; margin-top:8px;">
                        <span style="color:${isCorrect ? 'var(--success-color)' : 'var(--danger-color)'}; font-weight:600;">
                            ${isCorrect ? '✓ Correct' : '✗ Incorrect'}
                        </span>
                        <br>
                        <strong>Selected:</strong> ${letterSelected} &nbsp;|&nbsp; <strong>Correct:</strong> ${letterCorrect}
                    </div>
                `;
            } else { // subjective
                cardClass += ' subjective-pending';
                const studentAns = result.subjectiveAnswers ? result.subjectiveAnswers[q.id] : '';
                const modelAnswer = q.modelAnswer || 'No model answer provided.';
                const sheetUrl = result.answerSheetUrls ? result.answerSheetUrls[q.id] : null;
                
                const awardedMarks = result.subjectiveScores && result.subjectiveScores[q.id] !== undefined ? result.subjectiveScores[q.id] : 0;
                const feedback = result.subjectiveFeedbacks && result.subjectiveFeedbacks[q.id] !== undefined ? result.subjectiveFeedbacks[q.id] : '';
                
                let sheetHtml = '';
                if (sheetUrl) {
                    sheetHtml = `
                        <div style="margin-top:10px;">
                            <strong>Uploaded Answer Sheet:</strong><br>
                            <div class="grading-image-preview" onclick="window.open('${sheetUrl}', '_blank')">
                                <img src="${sheetUrl}" alt="Handwritten Answer Sheet">
                            </div>
                            <span style="font-size:0.75rem; color:var(--text-muted);">Click image to view full size</span>
                        </div>
                    `;
                }
                
                detailHtml = `
                    <div style="margin-top:8px; display:flex; flex-direction:column; gap:8px;">
                        <div style="background:var(--bg-color); padding:10px; border-radius:var(--radius-md); border:1px solid var(--border-color);">
                            <strong>Student Answer:</strong><br>
                            <p style="white-space:pre-wrap; font-size:0.9rem; margin-top:4px;">${studentAns || '<span style="color:var(--text-muted);">No text answer submitted.</span>'}</p>
                        </div>
                        <div style="background:rgba(16, 185, 129, 0.04); padding:10px; border-radius:var(--radius-md); border:1px dashed var(--success-color);">
                            <strong>Model Answer Key:</strong><br>
                            <p style="white-space:pre-wrap; font-size:0.9rem; margin-top:4px; color:var(--success-color);">${modelAnswer}</p>
                        </div>
                        ${sheetHtml}
                        <div style="display:grid; grid-template-columns:120px 1fr; gap:12px; align-items:center; margin-top:10px;">
                            <div>
                                <label style="font-weight:600; font-size:0.85rem;">Award Marks:</label>
                                <input type="number" class="form-control score-input" data-qid="${q.id}" data-max="${q.marks}" value="${awardedMarks}" min="0" max="${q.marks}" step="0.5" style="padding:6px;">
                            </div>
                            <div>
                                <label style="font-weight:600; font-size:0.85rem;">Feedback:</label>
                                <input type="text" class="form-control feedback-input" data-qid="${q.id}" value="${feedback}" placeholder="Provide feedback for student" style="padding:6px;">
                            </div>
                        </div>
                    </div>
                `;
            }
            
            const timeSpent = result.questionTimeSpent ? result.questionTimeSpent[q.id] || 0 : 0;
            const timeStr = timeSpent >= 60 ? `${Math.floor(timeSpent / 60)}m ${timeSpent % 60}s` : `${timeSpent}s`;
            
            container.innerHTML += `
                <div class="${cardClass}">
                    <div>
                        <span class="badge ${q.type === 'mcq' ? 'badge-success' : 'badge-warning'}" style="margin-bottom:6px;">${q.type.toUpperCase()}</span>
                        <strong style="margin-left:8px;">Max Marks: ${q.marks}</strong>
                        <span class="badge" style="margin-bottom:6px; margin-left:8px; background: rgba(26, 60, 110, 0.08); color: #1A3C6E;"><i class="fa-solid fa-clock"></i> Time Spent: ${timeStr}</span>
                    </div>
                    <p style="font-weight:600; font-size:0.95rem;">${q.text}</p>
                    ${detailHtml}
                </div>
            `;
        });
        
    } catch (error) {
        alert("Failed to load attempt details: " + error.message);
        closeModal('gradingModal');
    }
}

async function submitGrades() {
    const btn = document.getElementById('btnSaveGrades');
    const originalText = btn.innerText;
    btn.disabled = true;
    btn.innerText = "Saving...";
    
    try {
        const resultDoc = await db.collection('results').doc(currentGradingResultId).get();
        if (!resultDoc.exists) {
            alert("Attempt result not found!");
            return;
        }
        const result = resultDoc.data();
        
        const subjectiveScores = {};
        const subjectiveFeedbacks = {};
        let totalSubjectiveScore = 0;
        
        // Find all score inputs
        const scoreInputs = document.querySelectorAll('.score-input');
        scoreInputs.forEach(input => {
            const qid = input.getAttribute('data-qid');
            const maxVal = parseFloat(input.getAttribute('data-max')) || 0;
            let val = parseFloat(input.value) || 0;
            
            if (val < 0) val = 0;
            if (val > maxVal) val = maxVal;
            
            subjectiveScores[qid] = val;
            totalSubjectiveScore += val;
        });
        
        // Find all feedback inputs
        const feedbackInputs = document.querySelectorAll('.feedback-input');
        feedbackInputs.forEach(input => {
            const qid = input.getAttribute('data-qid');
            subjectiveFeedbacks[qid] = input.value.trim();
        });
        
        // Calculate new total score
        const mcqScore = result.mcqScore !== undefined ? result.mcqScore : (result.graded ? (result.score || 0) - (result.subjectiveScore || 0) : (result.score || 0));
        const newTotalScore = mcqScore + totalSubjectiveScore;
        
        // Update document
        await db.collection('results').doc(currentGradingResultId).update({
            mcqScore: mcqScore,
            subjectiveScore: totalSubjectiveScore,
            score: newTotalScore,
            subjectiveScores: subjectiveScores,
            subjectiveFeedbacks: subjectiveFeedbacks,
            graded: true
        });
        
        closeModal('gradingModal');
        alert("Grades saved successfully!");
    } catch (error) {
        alert("Failed to save grades: " + error.message);
    } finally {
        btn.disabled = false;
        btn.innerText = originalText;
    }
}

// ----------------------------------------------------
// Chat / Direct Messaging Service
// ----------------------------------------------------
function loadChatConversations() {
    if (chatsUnsubscribe) chatsUnsubscribe();
    
    const conversationsList = document.getElementById('chatConversationsList');
    conversationsList.innerHTML = '<p class="text-muted" style="padding:15px; text-align:center;">Loading conversations...</p>';
    
    chatsUnsubscribe = db.collection('chats')
        .orderBy('lastMessageAt', 'desc')
        .onSnapshot(snapshot => {
            if (snapshot.empty) {
                conversationsList.innerHTML = '<p class="text-muted" style="padding:15px; text-align:center;">No active chats.</p>';
                return;
            }
            
            conversationsList.innerHTML = '';
            snapshot.forEach(doc => {
                const data = doc.data();
                const studentId = doc.id;
                
                const lastMsg = data.lastMessage || '';
                const unread = data.unreadByAdmin || false;
                const timeStr = data.lastMessageAt ? formatChatTime(data.lastMessageAt) : '';
                
                const activeClass = studentId === activeChatStudentId ? 'active' : '';
                const unreadBadge = unread ? `<span class="chat-conversation-unread-badge">New</span>` : '';
                
                conversationsList.innerHTML += `
                    <div class="chat-conversation-item ${activeClass}" onclick="openConversation('${studentId}')">
                        <div class="chat-conversation-header">
                            <span class="chat-conversation-name">${data.studentName || 'Student'}</span>
                            <span class="chat-conversation-time">${timeStr}</span>
                        </div>
                        <div class="chat-conversation-header">
                            <span class="chat-conversation-preview">${lastMsg}</span>
                            ${unreadBadge}
                        </div>
                    </div>
                `;
            });
        }, error => {
            console.error("Chats listener error:", error);
            conversationsList.innerHTML = `<p class="text-muted" style="padding:15px; text-align:center; color:var(--danger-color);">Error loading chats.</p>`;
        });
}

async function openConversation(studentId) {
    activeChatStudentId = studentId;
    
    // Highlight active item
    document.querySelectorAll('.chat-conversation-item').forEach(item => {
        item.classList.remove('active');
    });
    
    document.getElementById('chatDefaultView').style.display = 'none';
    const activeWindow = document.getElementById('chatActiveWindow');
    activeWindow.style.display = 'flex';
    
    const messagesContainer = document.getElementById('chatMessagesContainer');
    messagesContainer.innerHTML = '<p class="text-muted" style="text-align:center; padding:20px;">Loading messages...</p>';
    
    if (conversationUnsubscribe) conversationUnsubscribe();
    conversationUnsubscribe = db.collection('chats').doc(studentId)
        .onSnapshot(doc => {
            if (doc.exists) {
                const data = doc.data();
                const nameEl = document.getElementById('chatActiveStudentName');
                const emailEl = document.getElementById('chatActiveStudentEmail');
                
                if (data.isStudentTyping) {
                    nameEl.innerHTML = `${data.studentName || 'Student'} <span style="font-size: 0.8rem; color: var(--success-color); font-weight: normal; margin-left: 8px;">typing...</span>`;
                } else {
                    nameEl.innerText = data.studentName || 'Student';
                }
                emailEl.innerText = data.studentEmail || 'No contact email';
                
                // Mark chat as read by admin
                if (data.unreadByAdmin) {
                    db.collection('chats').doc(studentId).update({
                        unreadByAdmin: false
                    }).catch(err => console.error("Error marking as read:", err));
                }
            }
        }, error => {
            console.error("Conversation listener error:", error);
        });
    
    // Set up message snapshot listener
    if (messagesUnsubscribe) messagesUnsubscribe();
    
    messagesUnsubscribe = db.collection('chats').doc(studentId)
        .collection('messages')
        .orderBy('timestamp', 'asc')
        .onSnapshot(snapshot => {
            messagesContainer.innerHTML = '';
            if (snapshot.empty) {
                messagesContainer.innerHTML = '<p class="text-muted" style="text-align:center; padding:20px;">No messages yet. Send a message to start the conversation.</p>';
                return;
            }
            
            snapshot.forEach(doc => {
                const msg = doc.data();
                const isStudent = msg.senderId === studentId;
                const rowClass = isStudent ? 'student' : 'admin';
                const timeStr = msg.timestamp ? formatChatTime(msg.timestamp) : '';
                
                let messageBody = '';
                if (msg.imageUrl) {
                    const imgSrc = convertDriveUrl(msg.imageUrl, false);
                    messageBody = `
                        <img src="${imgSrc}" class="chat-message-image"
                            referrerpolicy="no-referrer"
                            onclick="window.open('${imgSrc}', '_blank')"
                            alt="Image Attachment"
                            style="max-width:100%; border-radius:var(--radius-md); cursor:pointer; display:block; margin-top:5px;"
                            onerror="this.style.display='none'; this.nextElementSibling.style.display='block';"
                        >
                        <a href="${convertDriveUrl(msg.imageUrl, false)}" target="_blank" style="display:none; font-size:0.85rem; color:var(--primary-color);">📎 View Image</a>
                        ${msg.text ? `<div class="chat-message-text" style="margin-top:6px;">${msg.text}</div>` : ''}
                    `;
                } else if (msg.audioUrl) {
                    const fileId = extractDriveFileId(msg.audioUrl);
                    if (fileId) {
                        const previewUrl = `https://drive.google.com/file/d/${fileId}/preview`;
                        messageBody = `
                            <div style="display:flex; flex-direction:column; gap:6px; margin-top:5px;">
                                <iframe
                                    src="${previewUrl}"
                                    width="100%"
                                    height="80"
                                    frameborder="0"
                                    allow="autoplay"
                                    style="border-radius:8px; background:#f0f0f0;"
                                ></iframe>
                                <a href="https://drive.google.com/file/d/${fileId}/view" target="_blank"
                                    style="font-size:0.75rem; color:var(--text-muted); text-decoration:none;">
                                    🔗 Open in Drive
                                </a>
                            </div>
                        `;
                    } else {
                        messageBody = `<a href="${msg.audioUrl}" target="_blank" style="font-size:0.85rem;">▶ Play voice message</a>`;
                    }

                } else {
                    messageBody = `<div class="chat-message-text">${msg.text}</div>`;
                }
                
                messagesContainer.innerHTML += `
                    <div class="chat-message-row ${rowClass}">
                        <div class="chat-message-bubble">
                            ${messageBody}
                            <span class="chat-message-meta">${timeStr}</span>
                        </div>
                    </div>
                `;
            });
            
            // Scroll to bottom
            messagesContainer.scrollTop = messagesContainer.scrollHeight;
        }, error => {
            console.error("Messages listener error:", error);
            messagesContainer.innerHTML = `<p class="text-muted" style="text-align:center; padding:20px; color:var(--danger-color);">Error loading messages.</p>`;
        });
}

document.getElementById('chatFormInput').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('chatMessageText');
    const text = input.value.trim();
    if (!text || !activeChatStudentId) return;
    
    input.value = '';
    
    try {
        const timestamp = Date.now();
        // Add message
        await db.collection('chats').doc(activeChatStudentId)
            .collection('messages')
            .add({
                senderId: 'admin',
                senderName: 'Teacher',
                text: text,
                timestamp: timestamp
            });
            
        // Update chat conversation metadata
        if (teacherTypingTimeout) {
            clearTimeout(teacherTypingTimeout);
            teacherTypingTimeout = null;
        }
        await db.collection('chats').doc(activeChatStudentId).update({
            lastMessage: text,
            lastMessageAt: timestamp,
            unreadByStudent: true,
            unreadByAdmin: false,
            isAdminTyping: false
        });
    } catch (error) {
        console.error("Send message error:", error);
        alert("Failed to send message: " + error.message);
    }
});

let teacherTypingTimeout = null;
document.getElementById('chatMessageText').addEventListener('input', () => {
    if (!activeChatStudentId) return;
    
    if (teacherTypingTimeout) clearTimeout(teacherTypingTimeout);
    
    db.collection('chats').doc(activeChatStudentId).set({
        isAdminTyping: true
    }, { merge: true }).catch(err => console.error("Error setting typing status:", err));
    
    teacherTypingTimeout = setTimeout(() => {
        if (activeChatStudentId) {
            db.collection('chats').doc(activeChatStudentId).set({
                isAdminTyping: false
            }, { merge: true }).catch(err => console.error("Error clearing typing status:", err));
        }
    }, 3000);
});

// Image Upload Listener for Admin
const GDRIVE_UPLOAD_URL = "https://script.google.com/macros/s/AKfycbzKkRrIdQNwvMhFXU7IzXsWxkji3_D6ceqhuqvOluPi9dzNB1aWY6xouWW1a-SbkSWXMQ/exec";

document.getElementById('chatImageInput').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file || !activeChatStudentId) return;
    e.target.value = '';

    const btn = document.getElementById('chatSendImageBtn');
    if (btn) { btn.disabled = true; btn.innerText = 'Uploading...'; }

    try {
        // Convert file to base64
        const base64Data = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result.split(',')[1]); // strip data:...;base64,
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });

        const extension = file.name.split('.').pop() || 'jpg';
        const fileName = `admin_chat_${Date.now()}.${extension}`;
        const studentName = document.getElementById('chatActiveStudentName')?.innerText || 'Student';

        // Upload to Google Drive via Apps Script
        const response = await fetch(GDRIVE_UPLOAD_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                fileBase64: base64Data,
                fileName: fileName,
                mimeType: file.type || 'image/jpeg',
                studentName: studentName,
                subject: 'Support Chat'
            }),
            redirect: 'follow'
        });

        const result = await response.json();
        if (!result.success) throw new Error(result.error || 'Upload failed');

        const downloadUrl = result.url;
        const timestamp = Date.now();

        // Send message with Drive URL
        await db.collection('chats').doc(activeChatStudentId)
            .collection('messages')
            .add({
                senderId: 'admin',
                senderName: 'Teacher',
                text: '',
                imageUrl: downloadUrl,
                timestamp: timestamp
            });

        await db.collection('chats').doc(activeChatStudentId).update({
            lastMessage: '[Image Attachment]',
            lastMessageAt: timestamp,
            unreadByStudent: true,
            unreadByAdmin: false
        });
    } catch (error) {
        console.error("Upload image error:", error);
        alert("Failed to send image: " + error.message);
    } finally {
        if (btn) { btn.disabled = false; btn.innerText = '📎'; }
    }
});


function formatChatTime(timestamp) {
    const date = new Date(timestamp);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// Extracts Google Drive file ID from any Drive URL format
function extractDriveFileId(url) {
    if (!url) return null;
    const fileMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (fileMatch) return fileMatch[1];
    const idMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    return idMatch ? idMatch[1] : null;
}

// Converts Google Drive sharing URLs to directly embeddable URLs
function convertDriveUrl(url, isAudio = false) {
    if (!url) return url;
    if (url.includes('firebasestorage.googleapis.com')) return url;

    const fileId = extractDriveFileId(url);
    if (!fileId) return url;

    // For audio: use uc?export=view (needs raw bytes)
    if (isAudio) return `https://docs.google.com/uc?export=view&id=${fileId}`;

    // For images: use thumbnail URL — embeddable without CORS issues
    return `https://drive.google.com/thumbnail?id=${fileId}&sz=s1600`;
}

// ─────────────────────────────────────────────────────────────────────────────
// TV PIN Management
// ─────────────────────────────────────────────────────────────────────────────

/** Loads the current TV PIN from Firestore when the section is first shown. */
async function loadTvPin() {
    const el = document.getElementById('currentTvPin');
    if (!el) return;
    try {
        const doc = await db.collection('config').doc('tvAccess').get();
        if (doc.exists && doc.data().pin) {
            el.value = doc.data().pin;
        } else {
            el.value = '(not set)';
        }
    } catch (e) {
        el.value = 'Error loading PIN';
    }
}

/** Saves a new 4-digit PIN to Firestore config/tvAccess. */
async function saveTvPin() {
    const newPin = document.getElementById('newTvPin').value.trim();
    const statusEl = document.getElementById('tvPinStatus');

    if (!/^\d{4}$/.test(newPin)) {
        statusEl.style.display = 'block';
        statusEl.style.color = 'var(--danger-color)';
        statusEl.textContent = '❌ PIN must be exactly 4 digits (0–9 only).';
        return;
    }

    try {
        await db.collection('config').doc('tvAccess').set({ pin: newPin }, { merge: true });
        document.getElementById('currentTvPin').value = newPin;
        document.getElementById('newTvPin').value = '';
        statusEl.style.display = 'block';
        statusEl.style.color = 'var(--success-color, #28a745)';
        statusEl.textContent = '✅ TV PIN updated successfully!';
        setTimeout(() => { statusEl.style.display = 'none'; }, 3000);
    } catch (e) {
        statusEl.style.display = 'block';
        statusEl.style.color = 'var(--danger-color)';
        statusEl.textContent = '❌ Failed to save PIN: ' + e.message;
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Revision Flashcards Management
// ─────────────────────────────────────────────────────────────────────────────

function renderFlashcardsTable() {
    const tbody = document.querySelector('#flashcardsTable tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (!flashcardsCacheSnapshot || flashcardsCacheSnapshot.empty) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--text-muted); padding: 16px;">No flashcards created yet. Click "New Flashcard" to create revision cards.</td></tr>';
        return;
    }

    const filterBatchId = document.getElementById('flashcardBatchFilter')?.value || '';

    let visibleCount = 0;
    flashcardsCacheSnapshot.forEach(doc => {
        const data = doc.data();
        if (filterBatchId && data.batchId !== filterBatchId) {
            return;
        }
        visibleCount++;

        const batchObj = batchesCache[data.batchId];
        const batchName = batchObj ? `${batchObj.name} (${batchObj.className})` : (data.batchId || 'All');
        const isMistake = data.createdBy === 'mistake_bank';
        const sourceBadge = isMistake 
            ? '<span class="badge badge-warning" title="Auto-generated from student test mistake">⚠️ Mistake Bank</span>'
            : '<span class="badge badge-success">Faculty Deck</span>';

        const frontSnippet = (data.front || '').length > 60 ? (data.front.substring(0, 60) + '...') : (data.front || '-');
        const backSnippet = (data.back || '').length > 60 ? (data.back.substring(0, 60) + '...') : (data.back || '-');

        tbody.innerHTML += `
            <tr>
                <td style="max-width: 200px; word-break: break-word;"><strong>${frontSnippet}</strong></td>
                <td style="max-width: 200px; word-break: break-word; color: var(--text-muted);">${backSnippet}</td>
                <td><span class="badge" style="background:#EEF2F6; color:var(--primary-color);">${data.subject || 'General'}</span></td>
                <td>${batchName}</td>
                <td>${sourceBadge}</td>
                <td>
                    <button class="btn btn-outline" onclick="deleteDoc('flashcards', '${doc.id}')" style="color:var(--danger-color); padding: 5px 10px;">Delete</button>
                </td>
            </tr>
        `;
    });

    if (visibleCount === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--text-muted); padding: 16px;">No flashcards found for selected batch.</td></tr>';
    }
}

function filterFlashcards() {
    renderFlashcardsTable();
}

// Flashcard Form Submit
const flashcardFormElem = document.getElementById('flashcardForm');
if (flashcardFormElem) {
    flashcardFormElem.addEventListener('submit', async (e) => {
        e.preventDefault();
        const batchId = document.getElementById('flashcardBatch').value;
        const subject = document.getElementById('flashcardSubject').value.trim();
        const front = document.getElementById('flashcardFront').value.trim();
        const back = document.getElementById('flashcardBack').value.trim();

        if (!batchId || !front || !back) {
            alert('Please fill out batch, prompt, and answer.');
            return;
        }

        try {
            await db.collection('flashcards').add({
                batchId,
                subject: subject || 'General',
                front,
                back,
                createdBy: 'admin',
                createdAt: Date.now()
            });
            closeModal('flashcardModal');
            flashcardFormElem.reset();
        } catch (err) {
            alert('Failed to save flashcard: ' + err.message);
        }
    });
}

// ----------------------------------------------------
// Paper Studio Bulk Flashcard Deck Import
// ----------------------------------------------------
async function openImportFlashcardsModal() {
    const sel = document.getElementById('importFlashcardBatchSelect');
    if (sel) {
        sel.innerHTML = '<option value="">Use Batch from Deck (or All Batches)</option>';
        try {
            const snap = await db.collection('batches').get();
            snap.forEach(doc => {
                const b = doc.data();
                sel.innerHTML += `<option value="${doc.id}">${b.name} (${b.className}th - ${b.board})</option>`;
            });
        } catch (e) {
            console.warn("Could not load batches for flashcard import:", e);
        }
    }
    const msg = document.getElementById('importFlashcardsStatusMessage');
    if (msg) msg.style.display = 'none';
    openModal('importFlashcardsModal');
}

// Auto-fill textarea when JSON file is chosen
document.getElementById('flashcardsJsonFile')?.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
        document.getElementById('flashcardsJsonText').value = event.target.result;
    };
    reader.readAsText(file);
});

document.getElementById('importFlashcardsForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btnSubmitImportFlashcards');
    const msg = document.getElementById('importFlashcardsStatusMessage');
    const text = document.getElementById('flashcardsJsonText').value.trim();
    const batchOverride = document.getElementById('importFlashcardBatchSelect').value;

    if (!text) {
        alert("Please paste the Flashcard Deck JSON or select a JSON file.");
        return;
    }

    let bundle;
    try {
        bundle = JSON.parse(text);
    } catch (err) {
        alert("Invalid JSON format: " + err.message);
        return;
    }

    // Support both bundle formats: { deck: {...}, cards: [...] } or direct cards array [...]
    const deckInfo = bundle.deck || {};
    const cardsList = bundle.cards || (Array.isArray(bundle) ? bundle : []);

    if (cardsList.length === 0) {
        alert("No flashcards found in this JSON data.");
        return;
    }

    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Importing...';
    if (msg) {
        msg.style.display = 'block';
        msg.style.background = 'rgba(245, 158, 11, 0.15)';
        msg.style.color = '#f59e0b';
        msg.innerText = `Publishing ${cardsList.length} revision flashcards...`;
    }

    try {
        let batch = db.batch();
        let opCount = 0;
        const now = Date.now();

        for (let i = 0; i < cardsList.length; i++) {
            const card = cardsList[i];
            const front = (card.front || "").trim();
            const back = (card.back || "").trim();
            if (!front && !back) continue;

            const cardDocRef = db.collection('flashcards').doc();
            const flashcardDoc = {
                front: front || `Revision Card #${i + 1}`,
                back: back || "Key revision concept",
                subject: card.subject || deckInfo.subject || "General",
                batchId: batchOverride || card.batchId || deckInfo.batchId || "",
                testId: card.testId || "",
                questionId: card.questionId || "",
                createdBy: "admin",
                createdAt: now
            };

            batch.set(cardDocRef, flashcardDoc);
            opCount++;

            if (opCount === 450) {
                await batch.commit();
                batch = db.batch();
                opCount = 0;
            }
        }

        if (opCount > 0) {
            await batch.commit();
        }

        if (msg) {
            msg.style.background = 'rgba(52, 211, 153, 0.15)';
            msg.style.color = '#34d399';
            msg.innerText = `✅ Successfully imported ${cardsList.length} revision flashcards!`;
        }

        setTimeout(() => {
            closeModal('importFlashcardsModal');
            document.getElementById('importFlashcardsForm')?.reset();
            if (msg) msg.style.display = 'none';
        }, 1500);

        alert(`✅ Imported ${cardsList.length} flashcards to student revision!`);
    } catch (error) {
        console.error("Flashcard import error:", error);
        alert("Failed to import flashcards: " + error.message);
        if (msg) {
            msg.style.background = 'rgba(239, 68, 68, 0.15)';
            msg.style.color = '#f87171';
            msg.innerText = "❌ Error: " + error.message;
        }
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Import & Publish Cards';
    }
});

// ─────────────────────────────────────────────────────────────────────────────
// Weekly Performance Report & WhatsApp Summary Card
// ─────────────────────────────────────────────────────────────────────────────

let currentComputedWeeklyReport = null;

async function openStudentWeeklyReportModal(studentId, encodedStudentName, encodedStudentPhone) {
    const studentName = decodeURIComponent(encodedStudentName || 'Student');
    const studentPhone = decodeURIComponent(encodedStudentPhone || '');
    const modalContent = document.getElementById('weeklyReportContent');
    const whatsAppBtn = document.getElementById('btnSendWhatsAppParent');
    const saveBtn = document.getElementById('btnSaveWeeklyReportFirestore');

    if (!modalContent) return;

    modalContent.innerHTML = `
        <div style="text-align:center; padding: 30px;">
            <i class="fa-solid fa-spinner fa-spin fa-2x" style="color: var(--primary-color);"></i>
            <p style="margin-top: 10px; color: var(--text-muted);">Aggregating 7-day performance metrics for ${studentName}...</p>
        </div>
    `;

    openModal('weeklyReportModal');

    try {
        const now = Date.now();
        const weekAgo = now - 7 * 24 * 60 * 60 * 1000;

        // Query results for this student
        const resultsSnap = await db.collection('results').where('userId', '==', studentId).get();
        const resultsList = [];
        resultsSnap.forEach(doc => {
            const data = doc.data();
            resultsList.push({ id: doc.id, ...data });
        });

        // Filter last 7 days
        const pastWeekResults = resultsList.filter(r => (r.submittedAt || 0) >= weekAgo);

        // Flashcards reviewed count
        let flashcardsReviewed = 0;
        try {
            const progressSnap = await db.collection('users').doc(studentId).collection('flashcard_progress').get();
            progressSnap.forEach(doc => {
                const p = doc.data();
                if ((p.lastReviewedAt || 0) >= weekAgo) {
                    flashcardsReviewed++;
                }
            });
        } catch (e) {
            console.warn('Could not load flashcard progress:', e);
        }

        const testsAttempted = pastWeekResults.length;
        const totalScoreSum = pastWeekResults.reduce((acc, r) => acc + (r.score || 0), 0);
        const avgScore = testsAttempted > 0 ? (totalScoreSum / testsAttempted) : 0;

        const correctCount = pastWeekResults.reduce((acc, r) => acc + (r.correctCount || 0), 0);
        const wrongCount = pastWeekResults.reduce((acc, r) => acc + (r.wrongCount || 0), 0);
        const totalQuestions = pastWeekResults.reduce((acc, r) => acc + (r.totalQuestions || (r.correctCount + r.wrongCount) || 0), 0);

        const totalAttemptedQs = correctCount + wrongCount;
        const accuracy = totalAttemptedQs > 0 ? ((correctCount / totalAttemptedQs) * 100) : 0;

        // Subject breakdown
        const subjectMap = {};
        pastWeekResults.forEach(test => {
            const subj = test.subject || 'General';
            if (!subjectMap[subj]) subjectMap[subj] = [];
            subjectMap[subj].push(test);
        });

        const subjectItems = Object.entries(subjectMap).map(([subject, tests]) => {
            const subjCorrect = tests.reduce((acc, t) => acc + (t.correctCount || 0), 0);
            const subjWrong = tests.reduce((acc, t) => acc + (t.wrongCount || 0), 0);
            const subjAttempted = subjCorrect + subjWrong;
            const subjAccuracy = subjAttempted > 0 ? ((subjCorrect / subjAttempted) * 100) : 0;
            return {
                subject,
                accuracy: subjAccuracy,
                testsCount: tests.length,
                isStrength: subjAccuracy >= 75.0
            };
        }).sort((a, b) => b.accuracy - a.accuracy);

        const strengths = subjectItems.filter(s => s.accuracy >= 75.0).map(s => s.subject);
        const weaknesses = subjectItems.filter(s => s.accuracy < 65.0).map(s => s.subject);

        const startPeriod = new Date(weekAgo).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
        const endPeriod = new Date(now).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
        const periodText = `${startPeriod} - ${endPeriod}`;

        currentComputedWeeklyReport = {
            studentId,
            studentName,
            weekStart: weekAgo,
            weekEnd: now,
            testsAttempted,
            avgScore,
            accuracy,
            strengths,
            weaknesses,
            totalQuestionsSolved: totalQuestions,
            correctCount,
            wrongCount,
            flashcardsReviewed,
            subjectAccuracies: Object.fromEntries(subjectItems.map(s => [s.subject, s.accuracy])),
            generatedAt: now
        };

        // Build WhatsApp message
        let whatsAppMsg = `📊 *EXPERT CLASSES ROURKELA*\n` +
                          `*Weekly Student Performance Report*\n` +
                          `━━━━━━━━━━━━━━━━━━━━━━━━\n` +
                          `👤 *Student:* ${studentName}\n` +
                          `📅 *Period:* ${periodText}\n\n` +
                          `📝 *Tests Attempted:* ${testsAttempted}\n` +
                          `🎯 *Overall Accuracy:* ${accuracy.toFixed(1)}%\n` +
                          `🏆 *Average Score:* ${avgScore.toFixed(1)} marks\n` +
                          `⚡ *Questions Solved:* ${totalQuestions} (${correctCount} Correct, ${wrongCount} Mistakes)\n` +
                          `🔄 *Flashcards Mastered:* ${flashcardsReviewed} reviews\n\n`;

        if (subjectItems.length > 0) {
            whatsAppMsg += `📚 *Subject Performance:*\n`;
            subjectItems.forEach(item => {
                const status = item.accuracy >= 75.0 ? '⭐ Strong' : (item.accuracy >= 60.0 ? '✓ Good' : '⚠️ Needs Practice');
                whatsAppMsg += `• *${item.subject}:* ${item.accuracy.toFixed(1)}% (${status})\n`;
            });
            whatsAppMsg += `\n`;
        }

        if (weaknesses.length > 0) {
            whatsAppMsg += `💡 *Faculty Recommendation:*\n` +
                           `Focus extra revision on ${weaknesses.join(', ')}. Review your Mistake Bank flashcards daily.\n\n`;
        } else if (testsAttempted > 0) {
            whatsAppMsg += `💡 *Faculty Recommendation:*\n` +
                           `Excellent consistency this week! Keep maintaining high accuracy in upcoming mock tests.\n\n`;
        } else {
            whatsAppMsg += `💡 *Faculty Recommendation:*\n` +
                           `No mock tests were attempted this week. Please make sure to attempt homework and practice tests.\n\n`;
        }

        whatsAppMsg += `_Expert Classes — Learn Today. Lead Tomorrow._`;
        currentWeeklyReportMessage = whatsAppMsg;

        // Render HTML UI Card
        let subjectTagsHtml = subjectItems.map(s => {
            const badgeClass = s.accuracy >= 75 ? 'badge-success' : (s.accuracy >= 60 ? 'badge-warning' : 'badge-danger');
            return `<span class="badge ${badgeClass}" style="margin: 3px;">${s.subject}: ${s.accuracy.toFixed(1)}%</span>`;
        }).join('') || '<span style="color:var(--text-muted); font-size:0.85rem;">No subject tests this week</span>';

        modalContent.innerHTML = `
            <div style="background: #F1F5F9; border-radius: 8px; padding: 14px; margin-bottom: 14px;">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    <div>
                        <h4 style="margin:0; font-size:1.1rem; color:var(--primary-color);">${studentName}</h4>
                        <span style="font-size:0.8rem; color:var(--text-muted);">${periodText} • Contact: ${studentPhone || 'N/A'}</span>
                    </div>
                    <div style="text-align:right;">
                        <span style="font-size:1.4rem; font-weight:700; color: ${accuracy >= 75 ? 'var(--success-color)' : (accuracy >= 60 ? 'var(--secondary-color)' : 'var(--danger-color)')};">
                            ${accuracy.toFixed(1)}%
                        </span>
                        <div style="font-size:0.75rem; color:var(--text-muted);">Accuracy</div>
                    </div>
                </div>
            </div>

            <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 14px;">
                <div style="background:white; border:1px solid var(--border-color); border-radius:6px; padding:10px; text-align:center;">
                    <div style="font-size:1.2rem; font-weight:700; color:var(--text-main);">${testsAttempted}</div>
                    <div style="font-size:0.75rem; color:var(--text-muted);">Tests Attempted</div>
                </div>
                <div style="background:white; border:1px solid var(--border-color); border-radius:6px; padding:10px; text-align:center;">
                    <div style="font-size:1.2rem; font-weight:700; color:var(--text-main);">${avgScore.toFixed(1)}</div>
                    <div style="font-size:0.75rem; color:var(--text-muted);">Avg Score</div>
                </div>
                <div style="background:white; border:1px solid var(--border-color); border-radius:6px; padding:10px; text-align:center;">
                    <div style="font-size:1.2rem; font-weight:700; color:var(--text-main);">${flashcardsReviewed}</div>
                    <div style="font-size:0.75rem; color:var(--text-muted);">Cards Mastered</div>
                </div>
            </div>

            <div style="margin-bottom: 14px;">
                <div style="font-size:0.85rem; font-weight:600; margin-bottom:6px;">Subject Accuracy</div>
                <div>${subjectTagsHtml}</div>
            </div>

            <div style="margin-bottom: 10px;">
                <div style="font-size:0.85rem; font-weight:600; margin-bottom:4px;">WhatsApp Message Preview</div>
                <textarea readonly class="form-control" rows="6" style="font-family:monospace; font-size:0.8rem; background:#FAFAFA; resize:none;">${whatsAppMsg}</textarea>
            </div>
        `;

        // Configure WhatsApp link
        let cleanPhone = studentPhone.replace(/\D/g, '');
        if (cleanPhone.length === 10) cleanPhone = '91' + cleanPhone;
        const waUrl = cleanPhone 
            ? `https://web.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(whatsAppMsg)}`
            : `https://wa.me/?text=${encodeURIComponent(whatsAppMsg)}`;
        
        whatsAppBtn.href = waUrl;

        // Configure Save Report button
        saveBtn.onclick = async () => {
            try {
                saveBtn.disabled = true;
                saveBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';
                await db.collection('weekly_reports').add(currentComputedWeeklyReport);
                saveBtn.innerHTML = '<i class="fa-solid fa-check"></i> Saved!';
                setTimeout(() => {
                    saveBtn.disabled = false;
                    saveBtn.innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Save Report';
                }, 2000);
            } catch (err) {
                alert('Failed to save report: ' + err.message);
                saveBtn.disabled = false;
                saveBtn.innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Save Report';
            }
        };

    } catch (err) {
        modalContent.innerHTML = `<p style="color:var(--danger-color); padding: 15px;">Failed to load weekly report: ${err.message}</p>`;
    }
}

function copyWeeklyReportWhatsApp() {
    if (!currentWeeklyReportMessage) return;
    navigator.clipboard.writeText(currentWeeklyReportMessage).then(() => {
        alert('Weekly Performance Report copied to clipboard! You can paste it into WhatsApp.');
    }).catch(() => {
        alert('Could not copy automatically. Please select the text in preview and copy.');
    });
}


