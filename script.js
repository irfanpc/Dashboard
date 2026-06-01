const demoSirs = [{id:'init_1', name:'John Sir', phone:'555-000-1234', sport:'Cricket'}];
const demoStudents = Array.from({length: 10}, (_, i) => {
    const d = new Date();
    const nextD = new Date(d); nextD.setMonth(nextD.getMonth() + 1);
    return {
        id: 'test_' + i,
        name: 'Student ' + (i + 1),
        phone: '987654321' + (i % 10),
        email: 'student' + (i + 1) + '@demo.com',
        course: i % 2 === 0 ? 'Cricket' : 'Tennis',
        sir: 'John Sir',
        batch: i % 2 === 0 ? 'Morning 1' : 'Evening 1',
        admissionFee: 500,
        fee: 1000,
        joinDate: d.toISOString(),
        nextDueDate: nextD.toISOString(),
        lastPaidDate: d.toISOString(),
        lastPaymentMethod: 'Cash',
        dueBalance: 0
    };
});

let students = JSON.parse(localStorage.getItem('academy_students')) || demoStudents;
let sirsRaw = JSON.parse(localStorage.getItem('academy_sirs')) || demoSirs;
let sirs = [];
let editingStudentId = null;
let editingSirId = null;
let pendingPaymentId = null;
let clearingDueMode = false;
let currentViewedSir = null;
let currentCollectionFilter = 'today';
let currentBatchFilter = null;

// Migrate old Sir strings to objects if needed
sirsRaw.forEach(val => {
    if(typeof val === 'string') {
        sirs.push({ id: Date.now().toString() + Math.random(), name: val, phone: '', sport: '' });
    } else {
        sirs.push(val);
    }
});

// Data migration for old batch format to prevent user data loss
students.forEach(s => {
    if(s.batch === 'Morning') s.batch = 'Morning 1';
    if(s.batch === 'Evening') s.batch = 'Evening 1';
});

// DOM Elements
const addStudentBtn = document.getElementById('addStudentBtn');
const studentModal = document.getElementById('studentModal');
const closeModalBtn = document.getElementById('closeModalBtn');
const studentForm = document.getElementById('studentForm');
const navItems = document.querySelectorAll('.nav-item');
const pageSections = document.querySelectorAll('.page-section');
const studentSirSelect = document.getElementById('studentSir');

const detailsModal = document.getElementById('detailsModal');
const closeDetailsBtn = document.getElementById('closeDetailsBtn');
const searchInput = document.getElementById('searchInput');

// New Sir Modal
const sirModal = document.getElementById('sirModal');
const openAddSirModalBtn = document.getElementById('openAddSirModalBtn');
const closeSirModalBtn = document.getElementById('closeSirModalBtn');
const sirForm = document.getElementById('sirForm');

// Core Logics for Status
function getStudentStatusInfo(student) {
    const today = new Date();
    today.setHours(0,0,0,0);
    const due = new Date(student.nextDueDate);
    due.setHours(0,0,0,0);
    
    // Calculate difference in days between due date and today
    const diffDays = Math.round((due - today) / (1000 * 60 * 60 * 24));
    
    if (diffDays < 0) {
        return { text: 'Overdue', class: 'due', isDue: true, diffDays };
    } else if (diffDays <= 2) {
        return { text: `Due in ${diffDays} day${diffDays!==1?'s':''}`, class: 'due', isDue: true, diffDays };
    } else {
        return { text: 'Paid', class: 'paid', isDue: false, diffDays };
    }
}

function formatDate(isoString) {
    if (!isoString) return 'N/A';
    const d = new Date(isoString);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getFilteredStudents() {
    const q = (searchInput?.value || '').toLowerCase();
    if (!q) return students;
    return students.filter(s => 
        (s.name && s.name.toLowerCase().includes(q)) || 
        (s.phone && s.phone.includes(q)) || 
        (s.email && s.email.toLowerCase().includes(q)) ||
        (s.course && s.course.toLowerCase().includes(q)) ||
        (s.sir && s.sir.toLowerCase().includes(q))
    );
}

// Initial Setup
document.addEventListener('DOMContentLoaded', () => {
    let migrated = false;
    students = students.map(s => {
        if (!s.joinDate) {
            migrated = true;
            const today = new Date();
            const jDate = new Date();
            jDate.setMonth(today.getMonth() - (s.status === 'Paid' ? 0 : 1));
            const pDate = new Date(jDate);
            pDate.setMonth(pDate.getMonth() + 1);
            
            s.joinDate = jDate.toISOString();
            s.nextDueDate = pDate.toISOString();
        }
        return s;
    });
    // Save migrated data early
    saveData();

    const todayStr = new Date().toISOString().split('T')[0];
    const joinDateInput = document.getElementById('studentJoinDate');
    if(joinDateInput) joinDateInput.value = todayStr;

    renderAll();
});

// Performance Upgrade: Debounced Search Target
let searchTimeout;
if (searchInput) {
    searchInput.addEventListener('input', () => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            renderAll();
        }, 200);
    });
}

// Dropdown Global Click
document.addEventListener('click', (e) => {
    if(!e.target.closest('.dropdown')) {
        document.querySelectorAll('.dropdown.active').forEach(d => d.classList.remove('active'));
    }
});

window.toggleDropdown = function(id, e) {
    if(e) e.stopPropagation();
    document.querySelectorAll('.dropdown').forEach(d => {
        if(d.id !== `drop-${id}`) d.classList.remove('active');
    });
    const dropdown = document.getElementById(`drop-${id}`);
    if(dropdown) dropdown.classList.toggle('active');
}

// Navigation Logic
navItems.forEach(item => {
    item.addEventListener('click', (e) => {
        e.preventDefault();
        changeSection(item.getAttribute('data-target'));
    });
});

window.changeSection = function(targetId) {
    if(targetId !== 'sir-details' && targetId !== 'sirs' && targetId !== 'morning-1' && targetId !== 'morning-2' && targetId !== 'evening-1' && targetId !== 'evening-2') {
        currentBatchFilter = null;
    }
    
    let domTarget = targetId;

    if(targetId === 'dashboard' || targetId === 'students' || targetId === 'due' || targetId === 'paid' || targetId === 'today-collection') {
        const pageTitle = document.getElementById('page-title');
        const activeNav = document.getElementById(`nav-${targetId}`);
        if(activeNav) pageTitle.textContent = activeNav.textContent.trim();
        navItems.forEach(nav => nav.classList.remove('active'));
        if(activeNav) activeNav.classList.add('active');
    } else if(targetId === 'sirs') {
        currentBatchFilter = null;
        document.getElementById('page-title').textContent = "All Sirs";
        document.getElementById('sirsTitle').textContent = "Manage Sirs";
        navItems.forEach(nav => nav.classList.remove('active'));
        document.getElementById('nav-sirs').classList.add('active');
    } else if(targetId === 'morning-1') {
        currentBatchFilter = 'Morning 1';
        domTarget = 'sirs';
        document.getElementById('page-title').textContent = "Morning 1 Batch";
        document.getElementById('sirsTitle').textContent = "Morning 1 Batch Sirs";
        navItems.forEach(nav => nav.classList.remove('active'));
        const a = document.getElementById('nav-morning-1'); if(a) a.classList.add('active');
    } else if(targetId === 'morning-2') {
        currentBatchFilter = 'Morning 2';
        domTarget = 'sirs';
        document.getElementById('page-title').textContent = "Morning 2 Batch";
        document.getElementById('sirsTitle').textContent = "Morning 2 Batch Sirs";
        navItems.forEach(nav => nav.classList.remove('active'));
        const a = document.getElementById('nav-morning-2'); if(a) a.classList.add('active');
    } else if(targetId === 'evening-1') {
        currentBatchFilter = 'Evening 1';
        domTarget = 'sirs';
        document.getElementById('page-title').textContent = "Evening 1 Batch";
        document.getElementById('sirsTitle').textContent = "Evening 1 Batch Sirs";
        navItems.forEach(nav => nav.classList.remove('active'));
        const a = document.getElementById('nav-evening-1'); if(a) a.classList.add('active');
    } else if(targetId === 'evening-2') {
        currentBatchFilter = 'Evening 2';
        domTarget = 'sirs';
        document.getElementById('page-title').textContent = "Evening 2 Batch";
        document.getElementById('sirsTitle').textContent = "Evening 2 Batch Sirs";
        navItems.forEach(nav => nav.classList.remove('active'));
        const a = document.getElementById('nav-evening-2'); if(a) a.classList.add('active');
    }

    pageSections.forEach(section => {
        section.classList.remove('active');
        if(section.id === domTarget) {
            section.classList.add('active');
        }
    });

    // Close mobile sidebar if open
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    if (sidebar && sidebar.classList.contains('active')) {
        sidebar.classList.remove('active');
        if (overlay) overlay.classList.remove('active');
    }

    renderAll();
}

// Student Modal logic
addStudentBtn.addEventListener('click', () => {
    editingStudentId = null;
    const studentForm = document.getElementById('studentForm');
    studentForm.reset();
    if(document.getElementById('studentId')) document.getElementById('studentId').value = '';
    document.getElementById('studentJoinDate').value = new Date().toISOString().split('T')[0];
    document.getElementById('modalTitle').textContent = 'Add New Student';
    document.getElementById('submitBtnText').textContent = 'Save Student Details';
    
    if(document.getElementById('paymentEntrySection')) {
        document.getElementById('paymentEntrySection').style.display = 'block';
        document.getElementById('initialPaymentMethod').value = 'Cash';
        document.getElementById('initialPaidAmount').value = '';
        document.getElementById('initialPaidAmount').disabled = false;
        if(document.getElementById('dynamicDueBadge')) document.getElementById('dynamicDueBadge').style.display = 'none';
    }
    
    populateSirSelect();
    studentModal.classList.add('active');
});

closeModalBtn.addEventListener('click', () => {
    studentModal.classList.remove('active');
});

studentModal.addEventListener('click', (e) => {
    if(e.target === studentModal) {
        studentModal.classList.remove('active');
    }
});

// Student Form Submission
studentForm.addEventListener('submit', (e) => {
    e.preventDefault();
    
    if (editingStudentId) {
        const studentIndex = students.findIndex(s => s.id === editingStudentId);
        if(studentIndex > -1) {
            students[studentIndex].name = document.getElementById('studentName').value;
            students[studentIndex].phone = document.getElementById('studentPhone').value;
            students[studentIndex].email = document.getElementById('studentEmail').value;
            students[studentIndex].course = document.getElementById('studentCourse').value;
            students[studentIndex].sir = document.getElementById('studentSir').value;
            students[studentIndex].batch = document.getElementById('studentBatch').value;
            students[studentIndex].admissionFee = parseFloat(document.getElementById('admissionFee') ? document.getElementById('admissionFee').value : 0) || 0;
            students[studentIndex].fee = parseFloat(document.getElementById('monthlyFee').value);
            
            const joinDateObj = new Date(document.getElementById('studentJoinDate').value);
            students[studentIndex].joinDate = joinDateObj.toISOString();
        }
    } else {
        const joinDateObj = new Date(document.getElementById('studentJoinDate').value);
        const nextDateObj = new Date(joinDateObj);
        nextDateObj.setMonth(nextDateObj.getMonth() + 1);
        
        let initMethod = 'Unpaid';
        let dueBal = 0;
        let lastPaid = null;
        
        const admissionAmt = parseFloat(document.getElementById('admissionFee') ? document.getElementById('admissionFee').value : 0) || 0;
        
        if (document.getElementById('paymentEntrySection') && document.getElementById('paymentEntrySection').style.display !== 'none') {
            initMethod = document.getElementById('initialPaymentMethod').value;
            const monthly = parseFloat(document.getElementById('monthlyFee').value) || 0;
            const fee = monthly + admissionAmt;
            let paid = fee;
            
            if (initMethod === 'Unpaid') {
                paid = 0;
            } else if (document.getElementById('initialPaidAmount').value !== '') {
                paid = parseFloat(document.getElementById('initialPaidAmount').value) || 0;
            }
            
            dueBal = fee - paid;
            if (paid > 0) {
                lastPaid = joinDateObj.toISOString();
            } else {
                initMethod = 'Unpaid';
            }
        }
        
        const newStudent = {
            id: Date.now().toString(),
            name: document.getElementById('studentName').value,
            phone: document.getElementById('studentPhone').value,
            email: document.getElementById('studentEmail').value,
            course: document.getElementById('studentCourse').value,
            sir: document.getElementById('studentSir').value,
            batch: document.getElementById('studentBatch').value,
            admissionFee: admissionAmt,
            fee: parseFloat(document.getElementById('monthlyFee').value),
            joinDate: joinDateObj.toISOString(),
            nextDueDate: nextDateObj.toISOString(),
            lastPaidDate: lastPaid,
            lastPaymentMethod: initMethod !== 'Unpaid' ? initMethod : null,
            dueBalance: dueBal > 0 ? dueBal : 0
        };
        students.push(newStudent);
    }
    
    saveData();
    studentModal.classList.remove('active');
    renderAll();
});

window.editStudent = function(id) {
    const student = students.find(s => s.id === id);
    if(!student) return;

    editingStudentId = id;
    populateSirSelect();
    
    document.getElementById('studentName').value = student.name || '';
    document.getElementById('studentPhone').value = student.phone || '';
    document.getElementById('studentEmail').value = student.email || '';
    document.getElementById('studentCourse').value = student.course || '';
    document.getElementById('studentSir').value = student.sir || '';
    document.getElementById('studentBatch').value = student.batch || 'Morning 1';
    document.getElementById('admissionFee').value = student.admissionFee !== undefined ? student.admissionFee : 0;
    document.getElementById('monthlyFee').value = student.fee || '';
    
    if (student.joinDate) {
        document.getElementById('studentJoinDate').value = new Date(student.joinDate).toISOString().split('T')[0];
    }
    
    document.getElementById('modalTitle').textContent = 'Edit Student';
    document.getElementById('submitBtnText').textContent = 'Update Student Details';
    
    if(document.getElementById('admissionFeeContainer')) {
        document.getElementById('admissionFeeContainer').style.display = 'block';
        document.getElementById('admissionFee').removeAttribute('required');
    }
    
    if(document.getElementById('paymentEntrySection')) {
        document.getElementById('paymentEntrySection').style.display = 'none';
    }
    
    studentModal.classList.add('active');
    document.querySelectorAll('.dropdown.active').forEach(d => d.classList.remove('active'));
    detailsModal.classList.remove('active');
}


// Sir Modal Logic
if (openAddSirModalBtn) {
    openAddSirModalBtn.addEventListener('click', () => {
        editingSirId = null;
        sirForm.reset();
        document.getElementById('sirModalTitle').textContent = 'Add New Sir';
        document.getElementById('submitSirBtnText').textContent = 'Save Sir Details';
        sirModal.classList.add('active');
    });
}
closeSirModalBtn.addEventListener('click', () => {
    sirModal.classList.remove('active');
});
sirModal.addEventListener('click', (e) => {
    if(e.target === sirModal) sirModal.classList.remove('active');
});

sirForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const nameStr = document.getElementById('sirName').value.trim();
    
    if (editingSirId) {
        const tSir = sirs.find(s => s.id === editingSirId);
        if(tSir) {
            if(tSir.name.toLowerCase() !== nameStr.toLowerCase() && sirs.some(s => s.name.toLowerCase() === nameStr.toLowerCase())) {
                alert("Another Sir with this name already exists.");
                return;
            }
            
            const oldName = tSir.name;
            tSir.name = nameStr;
            tSir.phone = document.getElementById('sirPhone').value;
            tSir.sport = document.getElementById('sirSport').value;
            
            // cascade update students who had this sir!
            if(oldName !== nameStr) {
                students.forEach(s => {
                    if(s.sir === oldName) s.sir = nameStr;
                });
            }
            
            if(currentViewedSir === oldName) {
                currentViewedSir = nameStr;
            }
        }
    } else {
        if (sirs.some(s => s.name.toLowerCase() === nameStr.toLowerCase())) {
            alert("This Sir already exists.");
            return;
        }
        
        const newSir = {
            id: Date.now().toString(),
            name: nameStr,
            phone: document.getElementById('sirPhone').value,
            sport: document.getElementById('sirSport').value
        };
        
        sirs.push(newSir);
    }
    
    saveData();
    sirModal.classList.add('active');
    sirForm.reset();
    renderAll();
});

window.editSir = function(sirId, event) {
    if(event) event.stopPropagation();
    const tSir = sirs.find(s => s.id === sirId);
    if(tSir) {
        editingSirId = sirId;
        document.getElementById('sirName').value = tSir.name;
        document.getElementById('sirPhone').value = tSir.phone;
        document.getElementById('sirSport').value = tSir.sport;
        document.getElementById('sirModalTitle').textContent = 'Edit Sir Details';
        document.getElementById('submitSirBtnText').textContent = 'Update Sir Details';
        sirModal.classList.add('active');
    }
}

// Details Modal Logic
closeDetailsBtn.addEventListener('click', () => {
    detailsModal.classList.remove('active');
});

detailsModal.addEventListener('click', (e) => {
    if(e.target === detailsModal) {
        detailsModal.classList.remove('active');
    }
});


// Helpers
function saveData() {
    localStorage.setItem('academy_students', JSON.stringify(students));
    localStorage.setItem('academy_sirs', JSON.stringify(sirs));
}

function populateSirSelect() {
    studentSirSelect.innerHTML = '<option value="">-- Unassigned --</option>' + sirs.map(sir => `<option value="${sir.name}">${sir.name}</option>`).join('');
}

window.removeStudent = function(id) {
    if(confirm('Are you sure you want to remove this student?')) {
        students = students.filter(s => s.id !== id);
        saveData();
        renderAll();
        if (detailsModal.classList.contains('active')) {
            detailsModal.classList.remove('active');
        }
    }
}

window.promptPayment = function(id) {
    pendingPaymentId = id;
    clearingDueMode = false;
    const pModal = document.getElementById('paymentModal');
    if (pModal) {
        const title = document.getElementById('paymentModalTitle');
        if (title) title.textContent = 'Pay For Month';
        const amtCont = document.getElementById('clearDueAmountContainer');
        if(amtCont) amtCont.style.display = 'none';
        
        document.getElementById('paymentDateInput').value = new Date().toISOString().split('T')[0];
        pModal.classList.add('active');
        document.querySelectorAll('.dropdown.active').forEach(d => d.classList.remove('active'));
    }
}

window.promptClearDue = function(id) {
    pendingPaymentId = id;
    clearingDueMode = true;
    const pModal = document.getElementById('paymentModal');
    if (pModal) {
        const title = document.getElementById('paymentModalTitle');
        const student = students.find(s => s.id === id);
        if (title) title.textContent = `Clear Due: ₹${student ? student.dueBalance : ''}`;
        
        const amtCont = document.getElementById('clearDueAmountContainer');
        const amtInput = document.getElementById('clearDueAmountInput');
        if(amtCont && amtInput && student) {
            amtCont.style.display = 'block';
            amtInput.max = student.dueBalance;
            amtInput.value = student.dueBalance;
            document.getElementById('clearDueAmountHelp').textContent = `Maximum outstanding: ₹${student.dueBalance}. (Remaining balance automatically tracks)`;
        }
        
        document.getElementById('paymentDateInput').value = new Date().toISOString().split('T')[0];
        pModal.classList.add('active');
        document.querySelectorAll('.dropdown.active').forEach(d => d.classList.remove('active'));
    }
}

window.finalizePayment = function(method) {
    const pModal = document.getElementById('paymentModal');
    if(pModal) pModal.classList.remove('active');
    
    if(!pendingPaymentId) return;
    
    const student = students.find(s => s.id === pendingPaymentId);
    if(student) {
        const inputVal = document.getElementById('paymentDateInput').value;
        const selectedDate = inputVal ? new Date(inputVal) : new Date();
        
        student.lastPaidDate = selectedDate.toISOString();
        student.lastPaymentMethod = method;
        
        if (clearingDueMode) {
            const paidAmtInput = document.getElementById('clearDueAmountInput');
            let payingAmount = student.dueBalance;
            if(paidAmtInput && paidAmtInput.value) {
                payingAmount = parseFloat(paidAmtInput.value);
                if(payingAmount > student.dueBalance) payingAmount = student.dueBalance;
                if(payingAmount < 0) payingAmount = 0;
            }
            
            student.lastClearedDueAmount = payingAmount;
            student.lastClearedDueDate = selectedDate.toISOString();
            
            student.dueBalance = student.dueBalance - payingAmount;
            if (student.dueBalance < 0) student.dueBalance = 0;
            
            clearingDueMode = false;
        } else {
            const d = new Date(student.nextDueDate);
            d.setMonth(d.getMonth() + 1);
            student.nextDueDate = d.toISOString();
            student.dueBalance = 0;
        }
        
        saveData();
        renderAll();
        
        if (detailsModal.classList.contains('active') && document.getElementById(`details-btn-${student.id}`)) {
            window.showStudentDetails(student.id);
        }
    }
    pendingPaymentId = null;
}

window.markDue = function(id) {
    const student = students.find(s => s.id === id);
    if(student) {
        const d = new Date(student.nextDueDate);
        d.setMonth(d.getMonth() - 1);
        student.nextDueDate = d.toISOString();
        student.lastPaidDate = null;
        student.lastPaymentMethod = null;
        saveData();
        renderAll();
        
        if (detailsModal.classList.contains('active') && document.getElementById(`details-btn-${id}`)) {
            window.showStudentDetails(id);
        }
    }
}

window.showStudentDetails = function(id) {
    const student = students.find(s => s.id === id);
    if(student) {
        const info = getStudentStatusInfo(student);
        const md = document.getElementById('detailsModalContent');
        
        const actionBtn = info.isDue 
            ? `<button class="btn-success" style="width:100%; margin-top:15px;" onclick="promptPayment('${student.id}')">Pay a Month</button>`
            : `<button class="btn-outline" style="width:100%; margin-top:15px;" onclick="markDue('${student.id}')">Revert Month</button>`;
            
        const clearDueBtn = student.dueBalance > 0 
            ? `<button class="btn-outline" style="width:100%; margin-top:10px; border-color:var(--danger); color:var(--danger);" onclick="promptClearDue('${student.id}')">Clear Pending Due (₹${student.dueBalance})</button>`
            : '';
            
        md.innerHTML = `
            <div style="font-size: 1rem; line-height: 1.8; color: var(--dark);" id="details-btn-${id}">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    <h3 style="margin-bottom: 0px; font-size: 1.3rem;">${student.name}</h3>
                    <span class="status-badge status-${info.class}">${info.text}</span>
                </div>
                <hr style="margin: 15px 0; border: none; border-top: 1px solid var(--gray-200);">
                <p><i class="fas fa-phone-alt" style="color:var(--gray-600); width:25px;"></i> <strong>Phone:</strong> ${student.phone || 'Not Provided'}</p>
                <p><i class="fas fa-envelope" style="color:var(--gray-600); width:25px;"></i> <strong>Email:</strong> ${student.email || 'Not Provided'}</p>
                <p><i class="fas fa-table-tennis" style="color:var(--gray-600); width:25px;"></i> <strong>Sport:</strong> ${student.course}</p>
                <p><i class="fas fa-medal" style="color:var(--gray-600); width:25px;"></i> <strong>Sir:</strong> ${student.sir || 'Unassigned'}</p>
                <p><i class="fas fa-sun" style="color:var(--gray-600); width:25px;"></i> <strong>Batch:</strong> ${student.batch || 'General'}</p>
                <hr style="margin: 15px 0; border: none; border-top: 1px solid var(--gray-200);">
                <p><i class="fas fa-ticket-alt" style="color:var(--gray-600); width:25px;"></i> <strong>Admission Fee:</strong> ₹${student.admissionFee !== undefined ? student.admissionFee : 0}</p>
                <p><i class="fas fa-money-bill-wave" style="color:var(--gray-600); width:25px;"></i> <strong>Monthly Fee:</strong> ₹${student.fee}</p>
                ${student.dueBalance ? `<p><i class="fas fa-exclamation-circle" style="color:var(--danger); width:25px;"></i> <strong style="color:var(--danger);">Pending Due:</strong> ₹${student.dueBalance}</p>` : ''}
                <p><i class="fas fa-calendar-check" style="color:var(--gray-600); width:25px;"></i> <strong>Joined:</strong> ${formatDate(student.joinDate)}</p>
                <p><i class="fas fa-calendar-alt" style="color:var(--gray-600); width:25px;"></i> <strong>Next Due:</strong> ${formatDate(student.nextDueDate)}</p>
                <p><i class="fas fa-history" style="color:var(--gray-600); width:25px;"></i> <strong>Last Activity:</strong> ${student.lastPaidDate ? `${formatDate(student.lastPaidDate)} <span style="color:var(--primary); font-size: 0.85rem; font-weight: bold; background: var(--gray-100); padding: 2px 8px; border-radius: 10px; margin-left: 5px;">${student.lastPaymentMethod || 'Cash'}</span>` : 'No Record'}</p>
                ${student.lastClearedDueAmount ? `<p><i class="fas fa-handshake" style="color:var(--success); width:25px;"></i> <strong style="color:var(--success);">Past Due Cleared:</strong> ₹${student.lastClearedDueAmount} <span style="font-size:0.85rem; color:var(--gray-600);">on ${formatDate(student.lastClearedDueDate)}</span></p>` : ''}
                
                ${actionBtn}
                ${clearDueBtn}
            </div>
        `;
        detailsModal.classList.add('active');
        document.querySelectorAll('.dropdown.active').forEach(d => d.classList.remove('active'));
    }
}

window.deleteSir = function(sirName, event) {
    if(event) event.stopPropagation();
    if(confirm(`Are you sure you want to remove ${sirName}?`)) {
        sirs = sirs.filter(s => s.name !== sirName);
        saveData();
        renderAll();
    }
}

window.viewSir = function(sirName) {
    currentViewedSir = sirName;
    changeSection('sir-details');
}

function renderSirDetailsDOM(sirName) {
    const sirObj = sirs.find(s => s.name === sirName) || {name: sirName, phone: 'N/A', sport: 'General'};
    
    const titleDOM = document.getElementById('sirDetailsTitle');
    let prefix = currentBatchFilter ? `${currentBatchFilter} ` : "";
    if (titleDOM) {
        titleDOM.innerHTML = `${sirObj.name}'s ${prefix}Students <span style="font-size:0.95rem; font-weight:normal; color:var(--gray-600); margin-left:15px; display:inline-flex; gap:10px;"><span style="background:var(--gray-100); padding:4px 10px; border-radius:20px;"><i class="fas fa-phone-alt"></i> ${sirObj.phone || 'N/A'}</span> <span style="background:var(--gray-100); padding:4px 10px; border-radius:20px;"><i class="fas fa-table-tennis"></i> ${sirObj.sport || 'General'}</span></span>`;
    }
    
    let sirStudents = students.filter(s => s.sir === sirName);
    if (currentBatchFilter) {
        sirStudents = sirStudents.filter(s => s.batch === currentBatchFilter);
    }
    const paidCount = sirStudents.filter(s => !getStudentStatusInfo(s).isDue).length;
    const dueCount = sirStudents.filter(s => getStudentStatusInfo(s).isDue).length;
    
    document.getElementById('sirPaidCount').textContent = paidCount;
    document.getElementById('sirDueCount').textContent = dueCount;
    
    const detailsGrid = document.getElementById('sirDetailsGrid');
    if(sirStudents.length === 0) {
        detailsGrid.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 40px; color: #6c757d; background: var(--white); border-radius: var(--radius-lg); box-shadow: var(--shadow-sm);">No ${prefix}students assigned to ${sirName} yet.</div>`;
    } else {
        detailsGrid.innerHTML = sirStudents.map(s => createCard(s, 'sirdetail-')).join('');
    }
}

// Performance Upgrade: Targeted rendering specifically for active components based on tab state
function renderAll() {
    const visibleStudents = getFilteredStudents();
    updateStats(visibleStudents);
    
    const activeSection = document.querySelector('.page-section.active');
    const activeId = activeSection ? activeSection.id : 'dashboard';
    
    if (activeId === 'dashboard') {
        renderTable(visibleStudents);
    } else if (activeId === 'students') {
        renderAllStudentsTable(visibleStudents);
    } else if (activeId === 'due' || activeId === 'paid' || activeId === 'today-collection') {
        renderGrids(visibleStudents, activeId);
    } else if (activeId === 'sirs') {
        renderSirsGrid();
        renderBatchStudentsGrid();
    } else if (activeId === 'sir-details' && currentViewedSir) {
        renderSirDetailsDOM(currentViewedSir);
    }
}

function updateStats(visibleStudents) {
    const total = visibleStudents.length;
    const paid = visibleStudents.filter(s => !getStudentStatusInfo(s).isDue).length;
    const due = visibleStudents.filter(s => getStudentStatusInfo(s).isDue).length;
    
    document.getElementById('totalStudents').textContent = total;
    document.getElementById('paidStudents').textContent = paid;
    document.getElementById('dueStudents').textContent = due;
}

function renderTable(visibleStudents) {
    const tbody = document.querySelector('#recentStudentsTable tbody');
    if(!tbody) return;
    tbody.innerHTML = '';
    
    const recent = [...visibleStudents].sort((a,b) => b.id - a.id).slice(0, 7);
    
    if(recent.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding: 30px; color: #6c757d;">No matching students found.</td></tr>`;
        return;
    }
    
    recent.forEach(student => {
        const info = getStudentStatusInfo(student);
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td data-label="Name & Sir">
                <strong>${student.name}</strong>
                <div style="font-size:0.8rem; color:var(--gray-600); margin-top:4px;">Sir: ${student.sir || 'Unassigned'} • Batch: ${student.batch || 'Morning'}</div>
            </td>
            <td data-label="Join Date">${formatDate(student.joinDate)}</td>
            <td data-label="Next Fee Due"><strong>${formatDate(student.nextDueDate)}</strong></td>
            <td data-label="Fee">₹${student.fee}</td>
            <td data-label="Status"><span class="status-badge status-${info.class}">${info.text}</span></td>
            <td data-label="Actions">
                <div style="display:flex; gap:10px; align-items:center; justify-content: flex-end;">
                    <div class="dropdown" id="drop-t-${student.id}">
                        <button class="dropdown-btn" onclick="toggleDropdown('t-${student.id}', event)">
                            <i class="fas fa-ellipsis-v"></i>
                        </button>
                        <div class="dropdown-content">
                            <div class="dropdown-item" onclick="showStudentDetails('${student.id}')"><i class="fas fa-info-circle"></i> Details</div>
                            <div class="dropdown-item" onclick="editStudent('${student.id}')"><i class="fas fa-edit"></i> Edit</div>
                            <div class="dropdown-item danger" onclick="removeStudent('${student.id}')"><i class="fas fa-trash"></i> Delete</div>
                        </div>
                    </div>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function renderAllStudentsTable(visibleStudents) {
    const tbody = document.querySelector('#allStudentsTable tbody');
    if(!tbody) return;
    tbody.innerHTML = '';
    
    if(visibleStudents.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 30px; color: #6c757d;">No matching students found.</td></tr>`;
        return;
    }
    
    visibleStudents.forEach(student => {
        const info = getStudentStatusInfo(student);
        const actionBtn = info.isDue 
            ? `<button class="btn-success" onclick="promptPayment('${student.id}')" title="Pay Month">Pay Card</button>`
            : `<button class="btn-outline" onclick="markDue('${student.id}')" title="Undo Pay">Undo Pay</button>`;

        const tr = document.createElement('tr');
        tr.className = info.isDue ? 'row-due' : 'row-paid';
        tr.innerHTML = `
            <td data-label="Name & details">
                <strong>${student.name}</strong>
                <div style="font-size:0.8rem; color:var(--gray-600); margin-top:4px;">Sport: ${student.course || 'Unknown'} | Sir: ${student.sir || 'Unassigned'} | Batch: ${student.batch || 'Morning'}</div>
            </td>
            <td data-label="Contact Info">
                <div><i class="fas fa-phone-alt"></i> ${student.phone || 'N/A'}</div>
                <div style="font-size:0.8rem; color:var(--gray-600); margin-top:4px;"><i class="fas fa-envelope"></i> ${student.email || 'N/A'}</div>
            </td>
            <td data-label="Joining / Due">
                <div>Join: ${formatDate(student.joinDate)}</div>
                <div style="font-size:0.8rem; color:var(--dark); font-weight:600; margin-top:4px;">Due: ${formatDate(student.nextDueDate)}</div>
                ${student.lastPaidDate ? `<div style="font-size:0.75rem; color:var(--success); margin-top:4px;"><i class="fas fa-check"></i> Paid: ${formatDate(student.lastPaidDate)} <span style="font-weight: bold;">(${student.lastPaymentMethod || 'Cash'})</span></div>` : ''}
            </td>
            <td data-label="Fee & Status">
                <div style="font-weight:600;">₹${student.fee} / month</div>
                ${student.dueBalance ? `<div style="font-size:0.8rem; color:var(--danger); margin-top:4px; font-weight:600;">Due: ₹${student.dueBalance}</div>` : ''}
                <div style="margin-top:4px;"><span class="status-badge status-${info.class}">${info.text}</span></div>
            </td>
            <td data-label="Actions">
                <div style="display:flex; gap:10px; align-items:center; justify-content: flex-end;">
                    ${student.dueBalance > 0 ? `<button class="btn-outline" style="border-color:var(--danger); color:var(--danger); padding:6px 10px; font-size:0.8rem;" onclick="promptClearDue('${student.id}')" title="Clear Pending Due">Clear Info</button>` : ''}
                    ${actionBtn}
                    <div class="dropdown" id="drop-alltbl-${student.id}">
                        <button class="dropdown-btn" onclick="toggleDropdown('alltbl-${student.id}', event)">
                            <i class="fas fa-ellipsis-v"></i>
                        </button>
                        <div class="dropdown-content" style="right: 0;">
                            <div class="dropdown-item" onclick="showStudentDetails('${student.id}')"><i class="fas fa-info-circle"></i> Details</div>
                            <div class="dropdown-item" onclick="editStudent('${student.id}')"><i class="fas fa-edit"></i> Edit</div>
                            <div class="dropdown-item danger" onclick="removeStudent('${student.id}')"><i class="fas fa-trash"></i> Delete</div>
                        </div>
                    </div>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function createCard(student, prefix = '') {
    const info = getStudentStatusInfo(student);
    const actionBtn = info.isDue 
        ? `<button class="btn-success" onclick="promptPayment('${student.id}')">Pay Current</button>`
        : `<button class="btn-outline" onclick="markDue('${student.id}')">Undo Pay</button>`;

    return `
        <div class="student-card ${info.class}">
            <div class="card-header">
                <div class="card-title">
                    <h3>${student.name}</h3>
                    <p>${student.course} • Sir: ${student.sir || 'Unassigned'} • Batch: ${student.batch || 'Morning'}</p>
                </div>
                <span class="status-badge status-${info.class}">${info.text}</span>
            </div>
            <div class="card-body" style="flex-direction: column; align-items: flex-start;">
                <div style="display:flex; justify-content:space-between; width:100%; margin-bottom: ${student.lastPaidDate ? '4px' : '12px'}; font-size: 0.85rem; color: var(--gray-600);">
                    <div>Joined: ${formatDate(student.joinDate)}</div>
                    <div style="font-weight: 500; color: var(--dark);">Next: ${formatDate(student.nextDueDate)}</div>
                </div>
                ${student.lastPaidDate ? `<div style="font-size:0.8rem; color:var(--success); margin-bottom: 12px;"><i class="fas fa-check-circle"></i> Last Paid: ${formatDate(student.lastPaidDate)} <strong style="color:var(--primary); background:var(--gray-100); padding:2px 6px; border-radius:4px; margin-left:4px;">${student.lastPaymentMethod || 'Cash'}</strong></div>` : ''}
                <div style="display:flex; justify-content:space-between; width:100%; align-items: center;">
                    <div class="fee-info">
                        <p>Fee</p>
                        <h4>₹${student.fee}</h4>
                        ${student.dueBalance ? `<p style="color:var(--danger); font-weight:bold; margin-top:4px; font-size:0.85rem;">Pending: ₹${student.dueBalance}</p>` : ''}
                    </div>
                    <div class="actions" style="display: flex; gap: 8px; align-items: center;">
                        ${student.dueBalance > 0 ? `<button class="btn-outline" style="border-color:var(--danger); color:var(--danger); padding:6px 10px; font-size:0.8rem;" onclick="promptClearDue('${student.id}')" title="Clear Pending Due"><i class="fas fa-hand-holding-usd"></i></button>` : ''}
                        ${actionBtn}
                        <div class="dropdown" id="drop-${prefix}${student.id}">
                            <button class="dropdown-btn" onclick="toggleDropdown('${prefix}${student.id}', event)">
                                <i class="fas fa-ellipsis-v"></i>
                            </button>
                            <div class="dropdown-content">
                                <div class="dropdown-item" onclick="showStudentDetails('${student.id}')"><i class="fas fa-info-circle"></i> Details</div>
                                <div class="dropdown-item" onclick="editStudent('${student.id}')"><i class="fas fa-edit"></i> Edit</div>
                                <div class="dropdown-item danger" onclick="removeStudent('${student.id}')"><i class="fas fa-trash"></i> Delete</div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;
}

function renderGrids(visibleStudents, activeId) {
    const dueGrid = document.getElementById('dueStudentsGrid');
    const paidGrid = document.getElementById('paidStudentsGrid');
    const todayGrid = document.getElementById('todayCollectionGrid');
    const generateEmptyMessage = (msg) => `<div style="grid-column: 1/-1; text-align: center; padding: 40px; color: #6c757d; background: var(--white); border-radius: var(--radius-lg); box-shadow: var(--shadow-sm);">${msg}</div>`;
    
    const todayIso = new Date().toISOString().split('T')[0];
    let collectedTodayCount = 0;

    if(activeId === 'due' && dueGrid) {
        const dueStudents = visibleStudents.filter(s => getStudentStatusInfo(s).isDue);
        if(dueStudents.length === 0) {
            dueGrid.innerHTML = generateEmptyMessage('No due students match your search.');
        } else {
            dueGrid.innerHTML = dueStudents.map(s => createCard(s, 'due-')).join('');
        }
    }
    
    if(activeId === 'paid' && paidGrid) {
        const paidStudents = visibleStudents.filter(s => !getStudentStatusInfo(s).isDue);
        if(paidStudents.length === 0) {
            paidGrid.innerHTML = generateEmptyMessage('No paid students match your search.');
        } else {
            paidGrid.innerHTML = paidStudents.map(s => createCard(s, 'paid-')).join('');
        }
    }

    if(todayGrid) {
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const yesterday = new Date(today); yesterday.setDate(yesterday.getDate() - 1);
        const startOfWeek = new Date(today); startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
        const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);

        let amtToday = 0;
        let amtYesterday = 0;
        let amtWeek = 0;
        let amtMonth = 0;

        const processPayment = (dateStr, amt) => {
            if(!dateStr || !amt) return;
            const d = new Date(dateStr);
            if(isNaN(d.getTime())) return;
            const check = new Date(d.getFullYear(), d.getMonth(), d.getDate());
            
            if(check.getTime() === today.getTime()) amtToday += amt;
            if(check.getTime() === yesterday.getTime()) amtYesterday += amt;
            if(check >= startOfWeek) amtWeek += amt;
            if(check >= startOfMonth) amtMonth += amt;
        };

        const filteredStudents = [];
        visibleStudents.forEach(s => {
            let isToday = false;
            let isYesterday = false;
            let isWeek = false;
            let isMonth = false;
            
            const checkGridMatch = (dateStr) => {
                if(!dateStr) return;
                const d = new Date(dateStr);
                if(isNaN(d.getTime())) return;
                const check = new Date(d.getFullYear(), d.getMonth(), d.getDate());
                
                if(check.getTime() === today.getTime()) isToday = true;
                if(check.getTime() === yesterday.getTime()) isYesterday = true;
                if(check >= startOfWeek) isWeek = true;
                if(check >= startOfMonth) isMonth = true;
            };
            
            if (s.admissionFee > 0 && s.joinDate) {
                checkGridMatch(s.joinDate);
                processPayment(s.joinDate, s.admissionFee);
            }
            
            if (s.lastPaidDate && s.fee > 0) {
                checkGridMatch(s.lastPaidDate);
                processPayment(s.lastPaidDate, s.fee);
            }
            
            if (s.lastClearedDueDate && s.lastClearedDueAmount > 0) {
                checkGridMatch(s.lastClearedDueDate);
                processPayment(s.lastClearedDueDate, s.lastClearedDueAmount);
            }
            
            if (currentCollectionFilter === 'today' && isToday) filteredStudents.push(s);
            else if (currentCollectionFilter === 'yesterday' && isYesterday) filteredStudents.push(s);
            else if (currentCollectionFilter === 'week' && isWeek) filteredStudents.push(s);
            else if (currentCollectionFilter === 'month' && isMonth) filteredStudents.push(s);
        });
        
        const ct = document.getElementById('calcToday');
        if (ct) ct.textContent = `₹${amtToday}`;
        const cy = document.getElementById('calcYesterday');
        if (cy) cy.textContent = `₹${amtYesterday}`;
        const cw = document.getElementById('calcWeek');
        if (cw) cw.textContent = `₹${amtWeek}`;
        const cm = document.getElementById('calcMonth');
        if (cm) cm.textContent = `₹${amtMonth}`;

        collectedTodayCount = filteredStudents.length;
        if(collectedTodayCount === 0) {
            const msgs = {
                'today': 'No payments processed today.',
                'yesterday': 'No payments were processed yesterday.',
                'week': 'No payments processed this week.',
                'month': 'No payments processed this month.'
            };
            todayGrid.innerHTML = generateEmptyMessage(msgs[currentCollectionFilter] || msgs['today']);
        } else {
            todayGrid.innerHTML = filteredStudents.map(s => createCard(s, 'today-')).join('');
        }
    }
}

function renderSirsGrid() {
    const grid = document.getElementById('sirsGrid');
    if(!grid) return;
    
    if(sirs.length === 0) {
        grid.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 40px; color: #6c757d; background: var(--white); border-radius: var(--radius-lg); box-shadow: var(--shadow-sm);">No Sirs added yet.</div>`;
        return;
    }
    
    grid.innerHTML = sirs.map(sir => {
        let sirStudents = students.filter(s => s.sir === sir.name);
        if (currentBatchFilter) { sirStudents = sirStudents.filter(s => s.batch === currentBatchFilter); }
        const total = sirStudents.length;
        
        return `
            <div class="sir-card" onclick="viewSir('${sir.name}')">
                <div class="sir-header" style="margin-bottom:10px; padding-bottom:15px; border-bottom: 1px solid var(--gray-100);">
                    <div class="sir-info">
                        <div class="sir-avatar">
                            <i class="fas fa-medal"></i>
                        </div>
                        <div>
                            <h3>${sir.name}</h3>
                            <p>${sir.sport || 'General'}</p>
                        </div>
                    </div>
                    <div style="display:flex; gap: 8px;">
                        <button class="btn-icon" onclick="editSir('${sir.id}', event)" style="color:var(--gray-600);" title="Edit Sir">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button class="btn-icon" onclick="deleteSir('${sir.name}', event)" style="color:var(--danger);" title="Remove Sir">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>
                <div style="font-size: 0.85rem; color: var(--gray-600); display: flex; justify-content: space-between;">
                    <span><i class="fas fa-phone-alt"></i> ${sir.phone || 'N/A'}</span>
                    <span style="font-weight: 500; color: var(--dark);">${total} Student${total !== 1 ? 's' : ''}</span>
                </div>
            </div>
        `;
    }).join('');
}

function renderBatchStudentsGrid() {
    const container = document.getElementById('batchStudentsContainer');
    const grid = document.getElementById('batchStudentsGrid');
    const title = document.getElementById('batchStudentsTitle');
    
    if(!container || !grid) return;
    
    if(!currentBatchFilter) {
        container.style.display = 'none';
        return;
    }
    
    container.style.display = 'block';
    if(title) title.textContent = `All ${currentBatchFilter} Batch Students`;
    
    const batchStudents = students.filter(s => s.batch === currentBatchFilter);
    if(batchStudents.length === 0) {
        grid.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 40px; color: #6c757d; background: var(--white); border-radius: var(--radius-lg); box-shadow: var(--shadow-sm);">No students completely enrolled in the ${currentBatchFilter} batch yet.</div>`;
    } else {
        grid.innerHTML = batchStudents.map(s => createCard(s, 'batchgrid-')).join('');
    }
}

window.calculateInitialPayment = function() {
    const admitInput = document.getElementById('admissionFee');
    const feeInput = document.getElementById('monthlyFee');
    const methodInput = document.getElementById('initialPaymentMethod');
    const paidInput = document.getElementById('initialPaidAmount');
    const dueBadge = document.getElementById('dynamicDueBadge');
    const dueText = document.getElementById('dynamicDueAmountText');
    
    if(!feeInput || !methodInput || !paidInput || !dueBadge) return;
    
    const monthly = parseFloat(feeInput.value) || 0;
    const admission = admitInput ? (parseFloat(admitInput.value) || 0) : 0;
    const fee = monthly + admission;
    
    let paid = fee;
    if (methodInput.value === 'Unpaid') {
        paid = 0;
        paidInput.value = '';
        paidInput.disabled = true;
    } else {
        paidInput.disabled = false;
        if (paidInput.value !== '') {
            paid = parseFloat(paidInput.value) || 0;
        }
    }
    
    const due = fee - paid;
    if (due > 0) {
        dueBadge.style.display = 'block';
        dueText.textContent = due;
    } else {
        dueBadge.style.display = 'none';
    }
}

window.toggleSidebarMenu = function(id, event) {
    if(event) event.preventDefault();
    const menu = document.getElementById(id);
    if(menu) {
        menu.style.display = menu.style.display === 'none' ? 'flex' : 'none';
    }
}

// Mobile Menu Logic
const mobileMenuBtn = document.getElementById('mobileMenuBtn');
const sidebarOverlay = document.getElementById('sidebarOverlay');
const sidebar = document.getElementById('sidebar');

if (mobileMenuBtn && sidebar && sidebarOverlay) {
    mobileMenuBtn.addEventListener('click', () => {
        sidebar.classList.add('active');
        sidebarOverlay.classList.add('active');
    });

    sidebarOverlay.addEventListener('click', () => {
        sidebar.classList.remove('active');
        sidebarOverlay.classList.remove('active');
    });
}

window.setCollectionFilter = function(filter) {
    currentCollectionFilter = filter;
    
    // Update active styles on the cards
    ['today', 'yesterday', 'week', 'month'].forEach(f => {
        const card = document.getElementById(`filter-card-${f}`);
        if(card) {
            if(f === filter) {
                card.style.boxShadow = '0 0 0 2px var(--primary)';
            } else {
                card.style.boxShadow = 'var(--shadow-sm)';
            }
        }
    });
    
    // Update title
    const titles = {
        'today': 'Recent Transactions (Today)',
        'yesterday': 'Recent Transactions (Yesterday)',
        'week': 'Recent Transactions (This Week)',
        'month': 'Recent Transactions (This Month)'
    };
    
    const titleDOM = document.getElementById('collectionGridTitle');
    if (titleDOM) titleDOM.textContent = titles[filter] || titles['today'];
    
    renderAll();
}

window.resetAllData = function() {
    if(confirm('Are you absolutely sure you want to delete ALL students, sirs, and payment records? This CANNOT be undone!')) {
        localStorage.removeItem('academy_students');
        localStorage.removeItem('academy_sirs');
        alert('All data has been wiped. The application will now reload.');
        location.reload();
    }
}
