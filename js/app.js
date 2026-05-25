// ===== CONSTANTS =====
var DAILY_AMOUNT = 10;
var DEBT_START = new Date(2026, 5, 1);
var DEBT_END_REAL = new Date(2030, 11, 31);
var PREPAY_END = new Date(2030, 2, 1);
var ADMIN_CODE = 'Admin001';
var ADMIN_PASSWORD = '1234';

// ===== Default Users =====
var DEFAULT_USERS = [
    { id: 1, name: 'Admin', email: 'admin@local', password: '1234', avatar: 'A', registeredAt: new Date().toISOString(), isAdmin: true }
];

var DEFAULT_MEMBERS = [
    { id: 2, name: 'Phum', email: 'phum@trip', password: 'phum01', avatar: 'P', registeredAt: new Date().toISOString() },
    { id: 3, name: 'Kit', email: 'kit@trip', password: 'kit001', avatar: 'K', registeredAt: new Date().toISOString() },
    { id: 4, name: 'Ploy', email: 'ploy@trip', password: 'ploy001', avatar: 'P', registeredAt: new Date().toISOString() },
    { id: 5, name: 'Tum', email: 'tum@trip', password: 'tum001', avatar: 'T', registeredAt: new Date().toISOString() }
];

// ===== App State =====
var APP_STATE = {
    currentUser: null,
    currentRole: 'user',
    isAdminCodeLogin: false,
    users: [],
    slips: [],
    photos: [],
    bankInfo: { bankName: 'ธนาคารกรุงเทพ', accountNumber: '123-4-56789-0', accountName: 'นายสมชาย มหาสุข' },
    goalAmount: 50000,
    qrCode: null
};

var calCurrentDate = new Date();
var calSelectedDate = null;
var deleteTargetPhotoId = null;
var currentSlipId = null;
var pendingQRFile = null;
var deleteTargetUserId = null;
var pendingPrepayFile = null;

function $(id) { return document.getElementById(id); }

// ===== Init =====
function init() {
    try { setupEventListeners(); } catch(err) { console.error(err); }
    // Try Firebase first, fallback to localStorage
    if (typeof firebase !== 'undefined' && firebaseConfig.apiKey && firebaseConfig.apiKey !== 'AIzaSy...') {
        try {
            FB.initAuth();
            FB.loadAll().then(function() {
                ensureDefaultUsers();
                checkAuthState();
            }).catch(function() {
                loadFromStorage();
                ensureDefaultUsers();
                checkAuthState();
            });
        } catch(err) {
            loadFromStorage();
            ensureDefaultUsers();
            checkAuthState();
        }
    } else {
        loadFromStorage();
        ensureDefaultUsers();
        checkAuthState();
    }
}

// ===== Storage (localStorage fallback) =====
function loadFromStorage() {
    var ls = localStorage;
    try { if (ls.getItem('tripUsers')) { var u = JSON.parse(ls.getItem('tripUsers')); if (Array.isArray(u)) APP_STATE.users = u; } } catch(err) { ls.removeItem('tripUsers'); }
    try { if (ls.getItem('tripSlips')) { var s = JSON.parse(ls.getItem('tripSlips')); if (Array.isArray(s)) APP_STATE.slips = s; } } catch(err) { ls.removeItem('tripSlips'); }
    try { if (ls.getItem('tripPhotos')) { var p = JSON.parse(ls.getItem('tripPhotos')); if (Array.isArray(p)) APP_STATE.photos = p; } } catch(err) { ls.removeItem('tripPhotos'); }
    try { if (ls.getItem('tripBankInfo')) { var b = JSON.parse(ls.getItem('tripBankInfo')); if (b && b.bankName) APP_STATE.bankInfo = b; } } catch(err) { ls.removeItem('tripBankInfo'); }
    if (ls.getItem('tripQRCode')) APP_STATE.qrCode = ls.getItem('tripQRCode');
}

function save() {
    // Always save to localStorage as cache
    var ls = localStorage;
    ls.setItem('tripUsers', JSON.stringify(APP_STATE.users));
    ls.setItem('tripSlips', JSON.stringify(APP_STATE.slips));
    ls.setItem('tripPhotos', JSON.stringify(APP_STATE.photos));
    ls.setItem('tripBankInfo', JSON.stringify(APP_STATE.bankInfo));
    if (APP_STATE.qrCode) ls.setItem('tripQRCode', APP_STATE.qrCode);
    // Also save to Firebase if available
    if (typeof FB !== 'undefined' && FB.currentUser) {
        FB.saveAll().catch(function() {});
    }
}

// ===== Helpers =====
function fmt(n) { return '฿' + (Number(n) || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

function fdate(str) {
    if (!str) return '-';
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
        var parts = str.split('-').map(Number);
        return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString('th-TH', { year: 'numeric', month: 'short', day: 'numeric' });
    }
    return new Date(str).toLocaleDateString('th-TH', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function statusLabel(s) { return { pending: '⏳ รอ Admin ตรวจสอบ', approved: '✅ อนุมัติแล้ว', rejected: '❌ ไม่ผ่าน' }[s] || s; }

function dateStr2(y, m, d) { return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'); }

function getTodayStr() {
    var now = new Date();
    return dateStr2(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

function toast(msg, type) {
    type = type || 'success';
    var el = document.createElement('div');
    el.className = 'toast ' + type;
    var icon = type === 'success' ? 'check-circle' : 'exclamation-circle';
    el.innerHTML = '<i class="toast-icon fas fa-' + icon + '"></i><span class="toast-message">' + msg + '</span>';
    var container = $('toast-container');
    if (!container) return;
    container.appendChild(el);
    setTimeout(function() {
        el.style.opacity = '0';
        el.style.transform = 'translateX(50px)';
        setTimeout(function() { el.remove(); }, 300);
    }, 3000);
}

function safe(el, event, handler) { if (el) el.addEventListener(event, handler); }

function ensureDefaultUsers() {
    if (!APP_STATE.users || !Array.isArray(APP_STATE.users) || APP_STATE.users.length === 0) {
        var allDefaults = DEFAULT_USERS.concat(DEFAULT_MEMBERS);
        APP_STATE.users = allDefaults.map(function(u) { return Object.assign({}, u); });
        save();
    }
    var hasAdmin = APP_STATE.users.some(function(u) { return u.isAdmin && u.email === 'admin@local'; });
    if (!hasAdmin) {
        var newAdmin = Object.assign({}, DEFAULT_USERS[0], { id: Date.now() });
        APP_STATE.users.push(newAdmin);
        save();
    }
}

// ===== Admin: Add Member =====
function openAddMemberModal() {
    $('add-member-name').value = '';
    $('add-member-email').value = '';
    $('add-member-password').value = '';
    $('add-member-modal').classList.remove('hidden');
}
function closeAddMemberModal() { $('add-member-modal').classList.add('hidden'); }
function handleAddMemberSave(ev) {
    ev.preventDefault();
    var name = $('add-member-name').value.trim();
    var email = $('add-member-email').value.trim();
    var password = $('add-member-password').value;
    if (!name) { toast('กรุณากรอกชื่อ', 'error'); return; }
    if (!password) { toast('กรุณากรอกรหัสผ่าน', 'error'); return; }
    if (password.length < 4) { toast('รหัสผ่านต้องมีอย่างน้อย 4 ตัว', 'error'); return; }
    if (APP_STATE.users.find(function(u) { return u.name.toLowerCase() === name.toLowerCase(); })) {
        toast('ชื่อนี้มีอยู่แล้ว', 'error'); return;
    }
    var newUser = {
        id: Date.now(),
        name: name,
        email: email || name.toLowerCase() + '@trip',
        password: password,
        avatar: name.charAt(0).toUpperCase(),
        registeredAt: new Date().toISOString()
    };
    APP_STATE.users.push(newUser);
    save();
    toast('เพิ่มสมาชิก ' + name + ' แล้ว!');
    closeAddMemberModal();
    renderMembersList();
}

// ===== Auth =====
function handleLogin(ev) {
    ev.preventDefault();
    var name = $('login-name').value.trim();
    var password = $('login-password').value;
    if (!name) { toast('กรุณากรอกชื่อ', 'error'); return; }
    if (!password) { toast('กรุณากรอกรหัสผ่าน', 'error'); return; }
    ensureDefaultUsers();
    var user = APP_STATE.users.find(function(u) { return u.name.toLowerCase() === name.toLowerCase() && u.password === password; });
    if (!user) { toast('ชื่อหรือรหัสผ่านไม่ถูกต้อง', 'error'); return; }

    // Try Firebase Auth if available
    if (typeof FB !== 'undefined' && FB.login && user.email) {
        FB.login(user.email, password).then(function() {
            FB.currentUser = firebase.auth().currentUser;
        }).catch(function() {
            // Firebase login failed, use local only
        });
    }

    APP_STATE.currentUser = user;
    APP_STATE.currentRole = user.isAdmin ? 'admin' : 'user';
    APP_STATE.isAdminCodeLogin = false;
    localStorage.setItem('tripCurrentUser', JSON.stringify(user));
    localStorage.setItem('tripCurrentRole', APP_STATE.currentRole);
    toast('ยินดีต้อนรับ ' + user.name + '!');
    if (user.isAdmin) showAdminPanel(); else showUserApp();
}

function handleAdminLogin(ev) {
    ev.preventDefault();
    var code = $('admin-code').value;
    if (code !== ADMIN_CODE) { toast('รหัส Admin ไม่ถูกต้อง', 'error'); return; }
    ensureDefaultUsers();
    var adminUser = APP_STATE.users.find(function(u) { return u.email === 'admin@system.local'; });
    if (!adminUser) {
        adminUser = { id: Date.now(), name: 'Admin', email: 'admin@system.local', password: ADMIN_PASSWORD, avatar: 'A', registeredAt: new Date().toISOString(), isAdmin: true };
        APP_STATE.users.push(adminUser); save();
    }
    APP_STATE.currentUser = adminUser; APP_STATE.currentRole = 'admin'; APP_STATE.isAdminCodeLogin = true;
    localStorage.setItem('tripCurrentUser', JSON.stringify(adminUser)); localStorage.setItem('tripCurrentRole', 'admin');
    toast('Admin เข้าสู่ระบบ!'); showAdminPanel();
}

function handleLogout() {
    APP_STATE.currentUser = null; APP_STATE.currentRole = 'user'; APP_STATE.isAdminCodeLogin = false;
    localStorage.removeItem('tripCurrentUser'); localStorage.removeItem('tripCurrentRole');
    toast('ออกจากระบบแล้ว');
    if ($('app-container')) $('app-container').classList.add('hidden');
    if ($('admin-container')) $('admin-container').classList.add('hidden');
    if ($('auth-container')) $('auth-container').classList.remove('hidden');
    if ($('login-form')) $('login-form').classList.remove('hidden');
    if ($('admin-login-form')) $('admin-login-form').classList.add('hidden');
}

function checkAuthState() {
    ensureDefaultUsers();
    var saved = localStorage.getItem('tripCurrentUser');
    var role = localStorage.getItem('tripCurrentRole');
    if (saved) {
        try {
            var parsed = JSON.parse(saved);
            var exists = APP_STATE.users.some(function(u) { return u.id === parsed.id; });
            if (exists) {
                APP_STATE.currentUser = parsed; APP_STATE.currentRole = role || 'user';
                if (role === 'admin') showAdminPanel(); else showUserApp();
                return;
            }
        } catch(err) { }
        localStorage.removeItem('tripCurrentUser'); localStorage.removeItem('tripCurrentRole');
    }
}

// ===== Navigation =====
function navigateTo(section) {
    document.querySelectorAll('.section').forEach(function(el) { el.classList.remove('active'); });
    var secEl = $(section + '-section');
    if (secEl) secEl.classList.add('active');
    document.querySelectorAll('#bottom-nav .nav-item').forEach(function(el) { el.classList.toggle('active', el.dataset.section === section); });
    if (section === 'home') updateHome();
    if (section === 'savings') updateSavingsPage();
    if (section === 'gallery') { updateGallery(); updateUploadsList(); }
    if (section === 'calendar') { renderCalendar(); updateCalMonthSummary(); updateCalDetail(); updateDebtBanner(); }
    if (section === 'settings') populateSettings();
}

// ===== User App =====
function showUserApp() {
    if ($('auth-container')) $('auth-container').classList.add('hidden');
    if ($('app-container')) $('app-container').classList.remove('hidden');
    if ($('admin-container')) $('admin-container').classList.add('hidden');
    if (!APP_STATE.currentUser) return;
    if ($('welcome-name')) $('welcome-name').textContent = APP_STATE.currentUser.name;
    if ($('user-name-display')) $('user-name-display').textContent = APP_STATE.currentUser.name;
    var av = APP_STATE.currentUser.avatar || APP_STATE.currentUser.name.charAt(0).toUpperCase();
    if ($('user-avatar')) $('user-avatar').textContent = av;
    if (APP_STATE.currentRole === 'admin' || APP_STATE.isAdminCodeLogin) {
        var qa = $('admin-quick-access'); if (qa) qa.classList.remove('hidden');
        var nb = $('nav-admin-btn'); if (nb) nb.style.display = 'flex';
    } else {
        var qa2 = $('admin-quick-access'); if (qa2) qa2.classList.add('hidden');
        var nb2 = $('nav-admin-btn'); if (nb2) nb2.style.display = 'none';
    }
    if ($('slip-date')) $('slip-date').value = getTodayStr();
    updateBankDisplay(); updateHome();
}

function updateBankDisplay() {
    var b = APP_STATE.bankInfo;
    var bn = $('display-bank-name'); if (bn) bn.textContent = b.bankName;
    var bnum = $('display-bank-number'); if (bnum) bnum.textContent = b.accountNumber;
    var ba = $('display-bank-account'); if (ba) ba.textContent = b.accountName;
    var qrArea = $('qr-display-area');
    var qrImg = $('qr-code-img');
    if (qrArea && qrImg) {
        if (APP_STATE.qrCode) { qrArea.classList.remove('hidden'); qrImg.src = APP_STATE.qrCode; } else { qrArea.classList.add('hidden'); }
    }
}

function updateHome() {
    var total = APP_STATE.slips.filter(function(s) { return s.status === 'approved'; }).reduce(function(sum, x) { return sum + x.amount; }, 0);
    var ts = $('total-savings'); if (ts) ts.textContent = fmt(total);
    var tp = $('total-photos'); if (tp) tp.textContent = APP_STATE.photos.length;
    var pcb = $('pending-count-badge'); if (pcb) pcb.textContent = APP_STATE.slips.filter(function(s) { return s.status === 'pending'; }).length;
}

// ===== Settings =====
function populateSettings() {
    var u = APP_STATE.currentUser; if (!u) return;
    var sa = $('settings-avatar'); if (sa) sa.textContent = u.avatar || u.name.charAt(0).toUpperCase();
    var sn = $('settings-name'); if (sn) sn.textContent = u.name;
    var se = $('settings-email'); if (se) se.textContent = u.email;
    var nn = $('settings-new-name'); if (nn) nn.value = '';
    var ne = $('settings-new-email'); if (ne) ne.value = '';
    var np = $('settings-new-password'); if (np) np.value = '';
    var cp = $('settings-confirm-password'); if (cp) cp.value = '';
}

function handleSettingsSave(ev) {
    ev.preventDefault();
    var u = APP_STATE.currentUser; if (!u) return;
    var newName = $('settings-new-name') ? $('settings-new-name').value.trim() : '';
    var newEmail = $('settings-new-email') ? $('settings-new-email').value.trim() : '';
    var newPass = $('settings-new-password') ? $('settings-new-password').value : '';
    var confirmPass = $('settings-confirm-password') ? $('settings-confirm-password').value : '';
    if (newPass) {
        if (newPass !== confirmPass) { toast('รหัสผ่านใหม่ไม่ตรงกัน', 'error'); return; }
        if (newPass.length < 4) { toast('รหัสผ่านต้องมีอย่างน้อย 4 ตัวอักษร', 'error'); return; }
    }
    if (newEmail && APP_STATE.users.find(function(x) { return x.email.toLowerCase() === newEmail.toLowerCase() && x.id !== u.id; })) {
        toast('อีเมลนี้ถูกใช้งานแล้ว', 'error'); return;
    }
    var idx = APP_STATE.users.findIndex(function(x) { return x.id === u.id; });
    var oldName = u.name;
    if (newName) { APP_STATE.users[idx].name = newName; u.name = newName; }
    if (newEmail) { APP_STATE.users[idx].email = newEmail; u.email = newEmail; }
    if (newPass) { APP_STATE.users[idx].password = newPass; u.password = newPass; }
    if (newName) { APP_STATE.slips.forEach(function(slip) { if (slip.name === oldName) slip.name = newName; }); }
    save(); localStorage.setItem('tripCurrentUser', JSON.stringify(u)); APP_STATE.currentUser = u;
    toast('บันทึกการเปลี่ยนแปลงแล้ว!'); populateSettings(); showUserApp();
}

// ===== Savings =====
function updateSavingsPage() { updateSavingsOverview(); updateMyStatus(); updateMySlips(); updateHome(); }

function updateSavingsOverview() {
    var total = APP_STATE.slips.filter(function(s) { return s.status === 'approved'; }).reduce(function(sum, x) { return sum + x.amount; }, 0);
    var pct = Math.min((total / APP_STATE.goalAmount) * 100, 100);
    var st = $('savings-total'); if (st) st.textContent = fmt(total);
    var ga = $('goal-amount'); if (ga) ga.textContent = fmt(APP_STATE.goalAmount);
    var gp = $('goal-percent'); if (gp) gp.textContent = pct.toFixed(1) + '%';
    var pf = $('progress-fill'); if (pf) pf.style.width = pct + '%';
}

function updateMyStatus() {
    var me = APP_STATE.currentUser ? APP_STATE.currentUser.name : '';
    var mine = APP_STATE.slips.filter(function(s) { return s.name === me; });
    var a = mine.filter(function(s) { return s.status === 'approved'; });
    var p = mine.filter(function(s) { return s.status === 'pending'; });
    var r = mine.filter(function(s) { return s.status === 'rejected'; });
    var ma = $('my-approved'); if (ma) ma.textContent = a.length;
    var mp = $('my-pending'); if (mp) mp.textContent = p.length;
    var mr = $('my-rejected'); if (mr) mr.textContent = r.length;
    var maa = $('my-approved-amount'); if (maa) maa.textContent = fmt(a.reduce(function(sum, x) { return sum + x.amount; }, 0));
    var mpa = $('my-pending-amount'); if (mpa) mpa.textContent = fmt(p.reduce(function(sum, x) { return sum + x.amount; }, 0));
}

function updateMySlips() {
    var list = $('my-slips-list');
    var me = APP_STATE.currentUser ? APP_STATE.currentUser.name : '';
    var mine = APP_STATE.slips.filter(function(s) { return s.name === me; });
    if (!mine.length) { list.innerHTML = '<div class="empty-state"><i class="fas fa-receipt"></i><p>ยังไม่มีสลิป</p></div>'; return; }
    list.innerHTML = mine.map(function(s) {
        var dateDisplay = s.isPrepay ? (function() { var pp = s.date.split('|'); return pp.length === 2 ? fdate(pp[0]) + ' — ' + fdate(pp[1]) : fdate(s.date); })() : fdate(s.date);
        var calcAmt = s.isPrepay ? ((s.prepayDays || 0) * DAILY_AMOUNT) : (s.amount || DAILY_AMOUNT);
        if (!calcAmt || calcAmt === 0) calcAmt = s.isPrepay ? (s.prepayDays || 0) * DAILY_AMOUNT : DAILY_AMOUNT;
        var amountDisplay = fmt(calcAmt);
        var prepayTag = s.isPrepay ? ' <span style="font-size:11px;color:var(--gold);">(จ่ายล่วงหน้า)</span>' : '';
        var notePart = s.note ? ' • ' + s.note : '';
        return '<div class="slip-item" onclick="openSlipModal(' + s.id + ',false)">' +
            '<img class="slip-thumb" src="' + s.slipData + '" alt="">' +
            '<div class="slip-info"><h4>' + amountDisplay + prepayTag + '</h4>' +
            '<p>' + dateDisplay + notePart + '</p>' +
            '<span class="slip-status-badge badge-' + s.status + '">' + statusLabel(s.status) + '</span></div></div>';
    }).join('');
}

function handleSlipFile(file) {
    if (!file.type.startsWith('image/')) { toast('กรุณาเลือกรูปภาพ', 'error'); return; }
    var reader = new FileReader();
    reader.onload = function(ev) { $('slip-preview-container').classList.remove('hidden'); $('slip-preview').src = ev.target.result; };
    reader.readAsDataURL(file);
}

function handleSlipSubmit(ev) {
    ev.preventDefault();
    var name = $('slip-name').value.trim();
    var date = $('slip-date').value;
    var note = $('slip-note').value.trim();
    var fu = $('slip-upload');
    if (!name) { toast('กรุณากรอกชื่อ', 'error'); return; }
    if (!date) { toast('กรุณาเลือกวันที่', 'error'); return; }
    if (!fu.files.length) { toast('กรุณาแนบสลิป', 'error'); return; }
    var file = fu.files[0];
    var reader = new FileReader();
    reader.onload = function(ev2) {
        APP_STATE.slips.unshift({ id: Date.now(), name: name, date: date, note: note, slipData: ev2.target.result, amount: DAILY_AMOUNT, status: 'pending', rejectReason: '', reviewedAt: null });
        save(); updateSavingsPage(); toast('ส่งสลิปสำเร็จ! รอ Admin ตรวจ');
        ev.target.reset(); $('slip-preview-container').classList.add('hidden'); $('slip-date').value = getTodayStr();
    };
    reader.readAsDataURL(file);
}

// ===== Gallery =====
function handlePhotoFile(file) {
    if (!file.type.startsWith('image/')) { toast('กรุณาเลือกรูปภาพ', 'error'); return; }
    var reader = new FileReader();
    reader.onload = function(ev) { $('photo-preview-container').classList.remove('hidden'); $('photo-preview').src = ev.target.result; };
    reader.readAsDataURL(file);
}

function handleUploadPhoto(ev) {
    ev.preventDefault();
    var caption = $('photo-caption').value.trim();
    var fu = $('photo-upload');
    if (!fu.files.length) { toast('กรุณาเลือกรูปภาพ', 'error'); return; }
    var file = fu.files[0];
    var reader = new FileReader();
    reader.onload = function(ev2) {
        var imgData = ev2.target.result;
        var photoId = Date.now();
        APP_STATE.photos.unshift({ id: photoId, data: imgData, caption: caption, member: APP_STATE.currentUser.name, date: new Date().toISOString(), fileName: file.name });
        save(); updateGallery(); updateUploadsList();

        // Auto download image to user's Downloads folder
        var a = document.createElement('a');
        a.href = imgData;
        a.download = 'photo_' + photoId + '_' + file.name;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);

        toast('อัพโหลดรูปสำเร็จ! รูปถูกดาวน์โหลดไปโฟลเดอร์ Downloads');
        ev.target.reset();
        $('photo-preview-container').classList.add('hidden');
    };
    reader.readAsDataURL(file);
}

function updateUploadsList() {
    var list = $('uploads-list');
    if (!list) return;
    if (!APP_STATE.photos.length) {
        list.innerHTML = '<div class="empty-state"><i class="fas fa-folder-open"></i><p>ยังไม่มีรูปที่อัพโหลด</p></div>';
        return;
    }
    list.innerHTML = APP_STATE.photos.map(function(p) {
        var fileName = p.fileName || ('photo_' + p.id + '.jpg');
        var dateStr = fdate(p.date);
        return '<div class="upload-item">' +
            '<img class="upload-thumb" src="' + p.data + '" alt="">' +
            '<div class="upload-info">' +
                '<h4>' + fileName + '</h4>' +
                '<p>👤 ' + p.member + ' • ' + dateStr + '</p>' +
                (p.caption ? '<p style="color:var(--primary);">💬 ' + p.caption + '</p>' : '') +
            '</div>' +
            '<button class="btn btn-sm btn-primary" onclick="downloadPhoto(' + p.id + ',event)">' +
                '<i class="fas fa-download"></i> ดาวน์โหลด</button>' +
        '</div>';
    }).join('');
}

function updateGallery() {
    var grid = $('gallery-grid');
    if (!APP_STATE.photos.length) { grid.innerHTML = '<div class="gallery-empty"><i class="fas fa-images"></i><p>ยังไม่มีรูปภาพ</p></div>'; return; }
    var me = APP_STATE.currentUser ? APP_STATE.currentUser.name : '';
    var isAdmin = APP_STATE.currentRole === 'admin';
    grid.innerHTML = APP_STATE.photos.map(function(p) {
        var delBtn = (p.member === me || isAdmin) ? '<button class="delete-btn" onclick="openDeleteModal(' + p.id + ',event)" title="ลบรูป"><i class="fas fa-trash"></i></button>' : '';
        var fileName = p.fileName || 'photo_' + p.id + '.jpg';
        var downloadBtn = '<button class="download-btn" onclick="downloadPhoto(' + p.id + ',event)" title="ดาวน์โหลด"><i class="fas fa-download"></i></button>';
        var captionPart = p.caption ? '<br>' + p.caption : '';
        return '<div class="gallery-item"><img src="' + p.data + '" alt="' + (p.caption || '') + '" onclick="openImgModal(' + p.id + ')">' + delBtn + downloadBtn +
            '<div class="overlay" onclick="openImgModal(' + p.id + ')"><strong>' + p.member + '</strong>' + captionPart + '</div></div>';
    }).join('');
}

function downloadPhoto(id, ev) {
    ev.stopPropagation();
    var p = APP_STATE.photos.find(function(x) { return x.id === id; }); if (!p) return;
    var a = document.createElement('a');
    a.href = p.data;
    a.download = p.fileName || 'photo_' + p.id + '.jpg';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast('ดาวน์โหลดรูปแล้ว!');
}

function openImgModal(id) {
    var p = APP_STATE.photos.find(function(x) { return x.id === id; }); if (!p) return;
    $('modal-image').src = p.data;
    $('image-modal-caption').innerHTML = '<strong>' + p.member + '</strong><br>' + (p.caption || '') + '<br><small>' + fdate(p.date) + '</small>';
    $('image-modal').classList.remove('hidden');
}
function closeImageModal() { $('image-modal').classList.add('hidden'); }
function openDeleteModal(id, ev) { ev.stopPropagation(); deleteTargetPhotoId = id; $('delete-modal').classList.remove('hidden'); }
function closeDeleteModal() { deleteTargetPhotoId = null; $('delete-modal').classList.add('hidden'); }
function confirmDeletePhoto() {
    if (!deleteTargetPhotoId) return;
    APP_STATE.photos = APP_STATE.photos.filter(function(p) { return p.id !== deleteTargetPhotoId; });
    save(); closeDeleteModal(); updateGallery(); updateHome(); toast('ลบรูปแล้ว');
}

// ===== QR Code =====
function handleQRFile(file) {
    if (!file.type.startsWith('image/')) { toast('กรุณาเลือกรูปภาพ', 'error'); return; }
    pendingQRFile = file;
    var reader = new FileReader(); reader.onload = function(ev) { $('qr-preview-container').classList.remove('hidden'); $('qr-preview').src = ev.target.result; }; reader.readAsDataURL(file);
}
function handleQRSave() {
    if (!pendingQRFile) { toast('กรุณาเลือกรูป QR Code', 'error'); return; }
    var reader = new FileReader();
    reader.onload = function(ev) { APP_STATE.qrCode = ev.target.result; save(); toast('บันทึก QR Code แล้ว!'); updateQRDisplay(); updateBankDisplay(); $('qr-preview-container').classList.add('hidden'); pendingQRFile = null; };
    reader.readAsDataURL(pendingQRFile);
}
function handleQRDelete() { APP_STATE.qrCode = null; localStorage.removeItem('tripQRCode'); save(); toast('ลบ QR Code แล้ว'); updateQRDisplay(); updateBankDisplay(); }
function updateQRDisplay() { var ca = $('qr-current-area'); if (APP_STATE.qrCode) { if (ca) ca.classList.remove('hidden'); var qi = $('qr-current-img'); if (qi) qi.src = APP_STATE.qrCode; } else { if (ca) ca.classList.add('hidden'); } }

// ===== Admin =====
function showAdminPanel() {
    if (APP_STATE.currentRole !== 'admin' && !APP_STATE.isAdminCodeLogin) { toast('ไม่มีสิทธิ์', 'error'); return; }
    if ($('auth-container')) $('auth-container').classList.add('hidden');
    if ($('app-container')) $('app-container').classList.add('hidden');
    if ($('admin-container')) $('admin-container').classList.remove('hidden');
    updateAdmin();
}

function updateAdmin() {
    var p = APP_STATE.slips.filter(function(s) { return s.status === 'pending'; });
    var a = APP_STATE.slips.filter(function(s) { return s.status === 'approved'; });
    var r = APP_STATE.slips.filter(function(s) { return s.status === 'rejected'; });
    var ap = $('admin-pending-count'); if (ap) ap.textContent = p.length;
    var aa = $('admin-approved-count'); if (aa) aa.textContent = a.length;
    var ar = $('admin-rejected-count'); if (ar) ar.textContent = r.length;
    var am = $('admin-member-count'); if (am) am.textContent = APP_STATE.users.length;
    var aat = $('admin-approved-total'); if (aat) aat.textContent = fmt(a.reduce(function(sum, x) { return sum + x.amount; }, 0));
    var tb = $('tab-badge-pending'); if (tb) tb.textContent = p.length;
    renderAdminSlips('pending'); updateAdminMembers(); updateBankDisplayAdmin(); renderMembersList(); updateQRDisplay();
}

function updateAdminMembers() {
    var list = $('members-summary-list'); var map = {};
    APP_STATE.slips.filter(function(s) { return s.status === 'approved'; }).forEach(function(s) { if (!map[s.name]) map[s.name] = { amount: 0, count: 0 }; map[s.name].amount += s.amount; map[s.name].count++; });
    var sorted = Object.entries(map).sort(function(a, b) { return b[1].amount - a[1].amount; });
    if (!sorted.length) { list.innerHTML = '<div class="empty-state"><p>ยังไม่มีสลิปที่อนุมัติ</p></div>'; return; }
    list.innerHTML = sorted.map(function(entry) {
        var n = entry[0]; var d = entry[1];
        return '<div class="member-summary-item"><div><span class="member-summary-name">' + n + '</span><span class="member-summary-count">(' + d.count + ' ครั้ง)</span></div><span class="member-summary-amount">' + fmt(d.amount) + '</span></div>';
    }).join('');
}

function renderAdminSlips(filter) {
    var list = $('admin-slips-list');
    var slips = filter === 'all' ? APP_STATE.slips : APP_STATE.slips.filter(function(s) { return s.status === filter; });
    if (!slips.length) {
        var msg = { pending: 'ไม่มีสลิปรอตรวจ', approved: 'ยังไม่มีสลิปอนุมัติ', rejected: 'ยังไม่มีสลิปไม่ผ่าน', all: 'ยังไม่มีสลิป' };
        list.innerHTML = '<div class="empty-state"><i class="fas fa-inbox"></i><p>' + (msg[filter] || '') + '</p></div>'; return;
    }
    list.innerHTML = slips.map(function(s) {
        var dateDisplay = s.isPrepay ? (function() { var pp = s.date.split('|'); return pp.length === 2 ? fdate(pp[0]) + ' — ' + fdate(pp[1]) + ' (' + s.prepayDays + 'วัน)' : fdate(s.date); })() : fdate(s.date);
        var calcAmount = s.isPrepay ? ((s.prepayDays || 0) * DAILY_AMOUNT) : (s.amount || DAILY_AMOUNT);
        if (!calcAmount || calcAmount === 0) calcAmount = s.isPrepay ? (s.prepayDays || 0) * DAILY_AMOUNT : DAILY_AMOUNT;
        var amountDisplay = fmt(calcAmount);
        var prepayTag = s.isPrepay ? ' <span style="font-size:10px;color:var(--gold);">[จ่ายล่วงหน้า]</span>' : '';
        var notePart = s.note ? ' • ' + s.note : '';
        return '<div class="admin-slip-card status-' + s.status + '" onclick="openSlipModal(' + s.id + ',true)">' +
            '<img class="admin-slip-thumb" src="' + s.slipData + '" alt="">' +
            '<div class="admin-slip-info"><h4>' + s.name + prepayTag + '</h4><p>' + dateDisplay + notePart + '</p>' +
            '<span class="admin-slip-status badge-' + s.status + '">' + statusLabel(s.status) + '</span></div>' +
            '<div class="admin-slip-right"><div class="admin-slip-amount">' + amountDisplay + '</div></div></div>';
    }).join('');
}

function openSlipModal(id, isAdmin) {
    var s = APP_STATE.slips.find(function(x) { return x.id === id; }); if (!s) return; currentSlipId = id;
    var img = $('slip-review-img'); if (img) img.src = s.slipData;
    var nm = $('slip-review-name'); if (nm) nm.textContent = s.name;
    var displayAmount = s.amount;
    if (!displayAmount || displayAmount === 0) {
        if (s.isPrepay) {
            displayAmount = (s.prepayDays || 0) * DAILY_AMOUNT;
        } else {
            displayAmount = DAILY_AMOUNT;
        }
    }
    var am = $('slip-review-amount'); if (am) am.textContent = fmt(displayAmount);
    var dt = $('slip-review-date');
    if (dt) {
        if (s.isPrepay) { var parts = s.date.split('|'); dt.textContent = parts.length === 2 ? fdate(parts[0]) + ' — ' + fdate(parts[1]) + ' (' + s.prepayDays + ' วัน)' : fdate(s.date); }
        else { dt.textContent = fdate(s.date); }
    }
    var nt = $('slip-review-note'); if (nt) nt.textContent = s.note || '-';
    var st = $('slip-review-status');
    if (st) {
        st.textContent = statusLabel(s.status); st.style.cssText = 'padding:3px 10px;border-radius:12px;font-size:12px;font-weight:600;';
        if (s.status === 'approved') st.style.cssText += 'background:var(--success-light);color:var(--success);';
        else if (s.status === 'rejected') st.style.cssText += 'background:var(--danger-light);color:var(--danger);';
        else st.style.cssText += 'background:var(--warning-light);color:var(--warning);';
    }
    var rr = $('slip-review-reason-row'); var rrt = $('slip-review-reason');
    if (s.status === 'rejected' && s.rejectReason) { if (rr) rr.classList.remove('hidden'); if (rrt) rrt.textContent = s.rejectReason; } else { if (rr) rr.classList.add('hidden'); }
    var act = $('slip-review-actions'); var rj = $('reject-reason');
    if (isAdmin && s.status === 'pending') { if (act) act.classList.remove('hidden'); if (rj) rj.value = ''; } else { if (act) act.classList.add('hidden'); }
    var deleteBtn = $('btn-delete-slip');
    if (deleteBtn) { if (s.status === 'rejected' || s.status === 'approved') deleteBtn.classList.remove('hidden'); else deleteBtn.classList.add('hidden'); }
    $('slip-modal').classList.remove('hidden');
}

function closeSlipModal() { $('slip-modal').classList.add('hidden'); currentSlipId = null; }

function reviewSlip(id, status, reason) {
    var s = APP_STATE.slips.find(function(x) { return x.id === id; }); if (!s) return;
    s.status = status; s.rejectReason = status === 'rejected' ? reason : ''; s.reviewedAt = new Date().toISOString();
    if (status === 'approved') { s.amount = s.isPrepay ? (s.prepayDays || 0) * DAILY_AMOUNT : DAILY_AMOUNT; }
    save(); closeSlipModal(); updateAdmin();
    if (status === 'approved') toast('อนุมัติ ' + s.name + ''); else toast('ไม่อนุมัติ ' + s.name + '', 'error');
}

function updateBankDisplayAdmin() {
    var b = APP_STATE.bankInfo;
    var bn = $('bank-display-name'); if (bn) bn.textContent = b.bankName;
    var bnum = $('bank-display-number'); if (bnum) bnum.textContent = b.accountNumber;
    var ba = $('bank-display-account'); if (ba) ba.textContent = b.accountName;
}

function handleBankEdit(ev) {
    ev.preventDefault();
    APP_STATE.bankInfo = { bankName: $('edit-bank-name').value.trim(), accountNumber: $('edit-bank-number').value.trim(), accountName: $('edit-bank-account').value.trim() };
    save(); updateBankDisplayAdmin(); updateBankDisplay(); $('bank-edit-form').classList.add('hidden'); $('bank-display-view').classList.remove('hidden'); toast('บันทึกบัญชีธนาคารแล้ว!');
}

// ===== Admin: Edit Member =====
function openEditMemberModal(userId) {
    var user = APP_STATE.users.find(function(u) { return u.id === userId; }); if (!user) return;
    $('edit-member-id').value = user.id; $('edit-member-name').value = user.name; $('edit-member-email').value = user.email; $('edit-member-password').value = '';
    $('edit-member-modal').classList.remove('hidden');
}
function closeEditMemberModal() { $('edit-member-modal').classList.add('hidden'); }
function handleEditMemberSave(ev) {
    ev.preventDefault();
    var id = parseInt($('edit-member-id').value);
    var email = $('edit-member-email').value.trim();
    var password = $('edit-member-password').value;
    var idx = APP_STATE.users.findIndex(function(u) { return u.id === id; });
    if (idx === -1) { toast('ไม่พบสมาชิก', 'error'); return; }
    if (APP_STATE.users.find(function(u) { return u.email.toLowerCase() === email.toLowerCase() && u.id !== id; })) { toast('อีเมลนี้ถูกใช้งานแล้ว', 'error'); return; }
    APP_STATE.users[idx].email = email;
    if (password) APP_STATE.users[idx].password = password;
    save(); toast('แก้ไขข้อมูลสมาชิกแล้ว!'); closeEditMemberModal(); renderMembersList();
}

// ===== Admin: Delete Slip =====
function handleDeleteSlip() {
    if (!currentSlipId) return;
    var s = APP_STATE.slips.find(function(x) { return x.id === currentSlipId; }); if (!s) return;
    APP_STATE.slips = APP_STATE.slips.filter(function(x) { return x.id !== currentSlipId; });
    save(); closeSlipModal(); updateAdmin(); toast('ลบสลิปของ ' + s.name + ' แล้ว');
}

// ===== Admin: Delete User =====
function openDeleteUserModal(userId) {
    var user = APP_STATE.users.find(function(u) { return u.id === userId; }); if (!user) return;
    deleteTargetUserId = userId;
    var nel = $('delete-user-name'); if (nel) nel.textContent = user.name;
    var modal = $('delete-user-modal'); if (modal) modal.classList.remove('hidden');
}
function closeDeleteUserModal() { deleteTargetUserId = null; var modal = $('delete-user-modal'); if (modal) modal.classList.add('hidden'); }
function handleDeleteUser() {
    if (!deleteTargetUserId) return;
    var user = APP_STATE.users.find(function(u) { return u.id === deleteTargetUserId; });
    if (!user) { closeDeleteUserModal(); return; }
    APP_STATE.slips = APP_STATE.slips.filter(function(s) { return s.name !== user.name; });
    APP_STATE.photos = APP_STATE.photos.filter(function(p) { return p.member !== user.name; });
    APP_STATE.users = APP_STATE.users.filter(function(u) { return u.id !== deleteTargetUserId; });
    save(); closeDeleteUserModal(); updateAdmin(); toast('ลบสมาชิก ' + user.name + ' แล้ว');
}

// ===== Admin: Clear All Data =====
function handleClearAllData() {
    if (!confirm('ยืนยันล้างข้อมูลทั้งหมด?')) return;
    if (!confirm('คุณแน่ใจจริงๆ หรือไม่? การกระทำนี้ไม่สามารถย้อนกลับได้!')) return;
    APP_STATE.slips = [];
    APP_STATE.photos = [];
    APP_STATE.users = APP_STATE.users.filter(function(u) { return u.isAdmin; });
    save(); updateAdmin(); toast('ล้างข้อมูลทั้งหมดแล้ว!');
}

// ===== Export =====
function renderMembersList() {
    var list = $('members-list-display');
    if (!APP_STATE.users.length) { list.innerHTML = '<div class="empty-state"><p>ยังไม่มีสมาชิก</p></div>'; return; }
    list.innerHTML = APP_STATE.users.map(function(u) {
        var uSlips = APP_STATE.slips.filter(function(s) { return s.name === u.name && s.status === 'approved'; });
        var total = uSlips.reduce(function(sum, x) { return sum + x.amount; }, 0);
        var av = u.avatar || u.name.charAt(0).toUpperCase();
        var adminTag = u.isAdmin ? '<span style="font-size:11px;color:var(--gold);">[Admin]</span>' : '';
        var dateStr3 = u.registeredAt ? fdate(u.registeredAt) : '-';
        var actions = '';
        if (!u.isAdmin) {
            actions = '<button class="btn btn-sm btn-outline" onclick="openEditMemberModal(' + u.id + ')" title="แก้ไข"><i class="fas fa-edit"></i></button>' +
                '<button class="btn btn-sm btn-danger" onclick="openDeleteUserModal(' + u.id + ')" title="ลบสมาชิก"><i class="fas fa-trash"></i></button>';
        }
        return '<div class="member-list-item">' +
            '<div class="member-list-avatar">' + av + '</div>' +
            '<div class="member-list-info"><h4>' + u.name + ' ' + adminTag + '</h4><p>' + u.email + ' • จ่ายแล้ว ' + fmt(total) + '</p></div>' +
            '<div class="member-list-actions">' + actions + '</div>' +
            '<div class="member-list-date">' + dateStr3 + '</div></div>';
    }).join('');
}

function exportMembersJSON() {
    var data = {
        exportDate: new Date().toISOString(), totalMembers: APP_STATE.users.length,
        members: APP_STATE.users.map(function(u) {
            var uSlips = APP_STATE.slips.filter(function(s) { return s.name === u.name; });
            var approved = uSlips.filter(function(s) { return s.status === 'approved'; });
            return {
                id: u.id, name: u.name, email: u.email, registeredAt: u.registeredAt || null,
                paymentSummary: { totalPaid: approved.reduce(function(sum, x) { return sum + x.amount; }, 0), approvedCount: approved.length, pendingCount: uSlips.filter(function(s) { return s.status === 'pending'; }).length, rejectedCount: uSlips.filter(function(s) { return s.status === 'rejected'; }).length },
                slips: uSlips.map(function(s) { return { id: s.id, date: s.date, amount: s.amount, status: s.status, note: s.note || '', reviewedAt: s.reviewedAt || null }; })
            };
        })
    };
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob); var a = document.createElement('a');
    a.href = url; a.download = 'members_export_' + getTodayStr() + '.json'; a.click();
    URL.revokeObjectURL(url); toast('Export ไฟล์ JSON แล้ว!');
}

// ===== Prepay =====
function openPrepayModal() {
    var modal = $('prepay-modal'); if (!modal) return;
    var startInput = $('prepay-date-start');
    var endInput = $('prepay-date-end');
    var today = new Date();
    var minDate = today > DEBT_START ? today : DEBT_START;
    var minStr = dateStr2(minDate.getFullYear(), minDate.getMonth() + 1, minDate.getDate());
    var maxStr = dateStr2(PREPAY_END.getFullYear(), PREPAY_END.getMonth() + 1, PREPAY_END.getDate());
    if (startInput) { startInput.min = minStr; startInput.max = maxStr; startInput.value = minStr; }
    if (endInput) { endInput.min = minStr; endInput.max = maxStr; endInput.value = maxStr; }
    pendingPrepayFile = null;
    var preview = $('prepay-preview-container'); if (preview) preview.classList.add('hidden');
    var summary = $('prepay-summary'); if (summary) summary.innerHTML = '';
    updatePrepaySummary(); modal.classList.remove('hidden');
}
function closePrepayModal() { var modal = $('prepay-modal'); if (modal) modal.classList.add('hidden'); pendingPrepayFile = null; }
function handlePrepayFile(file) {
    if (!file.type.startsWith('image/')) { toast('กรุณาเลือกรูปภาพ', 'error'); return; }
    pendingPrepayFile = file;
    var reader = new FileReader(); reader.onload = function(ev) { var c = $('prepay-preview-container'); var i = $('prepay-preview'); if (c && i) { c.classList.remove('hidden'); i.src = ev.target.result; } }; reader.readAsDataURL(file);
}
function updatePrepaySummary() {
    var startInput = $('prepay-date-start'), endInput = $('prepay-date-end'), summary = $('prepay-summary');
    if (!startInput || !endInput || !summary) return;
    var start = startInput.value, end = endInput.value;
    if (!start || !end) { summary.innerHTML = ''; return; }
    if (end < start) { summary.innerHTML = '<div style="color:var(--danger);font-size:13px;">วันที่สิ้นสุดต้องไม่น้อยกว่าวันที่เริ่มต้น</div>'; return; }
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var s = new Date(start); var endDate = new Date(end);
    var count = 0; var d = new Date(s);
    while (d <= endDate) { if (d >= DEBT_START && d <= PREPAY_END && d >= today) count++; d.setDate(d.getDate() + 1); }
    var total = count * DAILY_AMOUNT;
    var startDisplay = fdate(start);
    var endDisplay = fdate(end);
    summary.innerHTML =
        '<div class="summary-row"><span class="summary-label">📅 วันที่เริ่ม</span><span class="summary-value">' + startDisplay + '</span></div>' +
        '<div class="summary-row"><span class="summary-label">📅 วันที่สิ้นสุด</span><span class="summary-value">' + endDisplay + '</span></div>' +
        '<div class="summary-row"><span class="summary-label">📆 จำนวนวัน</span><span class="summary-value">' + count + ' วัน</span></div>' +
        '<div class="summary-row"><span class="summary-label">💰 ค่าต่อวัน</span><span class="summary-value">฿' + DAILY_AMOUNT.toLocaleString() + '</span></div>' +
        '<div class="summary-row summary-total"><span class="summary-label">💵 รวมทั้งหมดที่ต้องจ่าย</span><span class="summary-value">' + fmt(total) + '</span></div>';
}
function handlePrepaySubmit(ev) {
    ev.preventDefault();
    var start = $('prepay-date-start').value, end = $('prepay-date-end').value;
    var note = $('prepay-note') ? $('prepay-note').value.trim() : '';
    if (!start || !end) { toast('กรุณาเลือกวันที่', 'error'); return; }
    if (end < start) { toast('วันที่สิ้นสุดไม่ถูกต้อง', 'error'); return; }
    if (!pendingPrepayFile) { toast('กรุณาแนบสลิป', 'error'); return; }
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var s = new Date(start); var endDate = new Date(end);
    var count = 0; var d = new Date(s);
    while (d <= endDate) { if (d >= DEBT_START && d <= PREPAY_END && d >= today) count++; d.setDate(d.getDate() + 1); }
    if (count <= 0) { toast('ไม่มีวันที่ถูกต้องในช่วงนี้', 'error'); return; }
    var file = pendingPrepayFile; var reader = new FileReader();
    reader.onload = function(ev2) {
        APP_STATE.slips.unshift({ id: Date.now(), name: APP_STATE.currentUser.name, date: start + '|' + end, note: note || 'จ่ายล่วงหน้า ' + count + ' วัน', slipData: ev2.target.result, amount: 0, status: 'pending', rejectReason: '', reviewedAt: null, isPrepay: true, prepayDays: count });
        save(); closePrepayModal(); toast('ส่งสลิปจ่ายล่วงหน้า ' + count + ' วัน รอ Admin ตรวจ'); updateSavingsPage();
    };
    reader.readAsDataURL(file);
}

// ===== Debt / Calendar =====
function debtDaysUpTo(dt) {
    var start = new Date(DEBT_START.getFullYear(), DEBT_START.getMonth(), DEBT_START.getDate());
    var end = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
    if (end < start) return 0;
    return Math.min(Math.floor((end - start) / 86400000) + 1, debtTotalDays());
}
function debtTotalDays() { return Math.floor((DEBT_END_REAL - DEBT_START) / 86400000) + 1; }
function debtAmountUpTo(dt) { return debtDaysUpTo(dt) * DAILY_AMOUNT; }

function isDayPaid(dateStr) {
    if (APP_STATE.slips.some(function(s) { return s.date === dateStr && s.status === 'approved'; })) return true;
    return APP_STATE.slips.some(function(s) { if (s.status !== 'approved' || !s.isPrepay) return false; var parts = s.date.split('|'); return parts.length === 2 && dateStr >= parts[0] && dateStr <= parts[1]; });
}

function updateDebtBanner() {
    var today = new Date(); var totalDebt = debtAmountUpTo(today);
    var paid = APP_STATE.slips.filter(function(s) { return s.status === 'approved'; }).reduce(function(sum, x) { return sum + x.amount; }, 0);
    var unpaid = Math.max(0, totalDebt - paid); var days = debtDaysUpTo(today);
    var todayStr = dateStr2(today.getFullYear(), today.getMonth() + 1, today.getDate());
    var bl = $('debt-banner-label'); if (bl) bl.textContent = 'หนี้สะสมถึงวันนี้ (' + fdate(todayStr) + ')';
    var ba = $('debt-banner-amount'); if (ba) ba.textContent = fmt(unpaid);
    var bs = $('debt-banner-sub'); if (bs) bs.textContent = 'รวม ' + days.toLocaleString() + ' วัน × ฿' + DAILY_AMOUNT + ' = ' + fmt(totalDebt) + ' • จ่ายแล้ว ' + fmt(paid) + ' • เหลือ ' + fmt(unpaid);
}

function renderCalendar() {
    var year = calCurrentDate.getFullYear(), month = calCurrentDate.getMonth();
    var monthNames = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
    var my = $('cal-month-year'); if (my) my.textContent = monthNames[month] + ' ' + (year + 543);
    var firstDay = new Date(year, month, 1).getDay();
    var daysInMonth = new Date(year, month + 1, 0).getDate();
    var daysInPrev = new Date(year, month, 0).getDate();
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var selStr = calSelectedDate;
    var html = '';
    for (var i = firstDay - 1; i >= 0; i--) html += '<div class="cal-day other-month"><span class="cal-day-num">' + (daysInPrev - i) + '</span></div>';
    for (var dd = 1; dd <= daysInMonth; dd++) {
        var ds = dateStr2(year, month + 1, dd);
        var dayDt = new Date(year, month, dd);
        var isToday = dayDt.getTime() === today.getTime();
        var isSel = selStr === ds;
        var isBeforeStart = dayDt < new Date(DEBT_START.getFullYear(), DEBT_START.getMonth(), DEBT_START.getDate());
        var isAfterEnd = dayDt > PREPAY_END;
        var paid = isDayPaid(ds);
        var cls = 'cal-day';
        if (isToday) cls += ' today';
        if (isSel) cls += ' selected';
        if (isBeforeStart || isAfterEnd) cls += ' other-month';
        else if (paid) cls += ' paid';
        else cls += ' unpaid';
        var dayDebt = (isBeforeStart || isAfterEnd) ? '' : '฿' + DAILY_AMOUNT;
        var clickable = (!isBeforeStart && !isAfterEnd);
        var onclick = clickable ? "selectCalDate('" + ds + "')" : '';
        html += '<div class="' + cls + '" onclick="' + onclick + '"><span class="cal-day-num">' + dd + '</span><span class="cal-day-debt">' + dayDebt + '</span></div>';
    }
    var totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7;
    for (var dd2 = 1; dd2 <= totalCells - firstDay - daysInMonth; dd2++) html += '<div class="cal-day other-month"><span class="cal-day-num">' + dd2 + '</span></div>';
    var cd = $('cal-days'); if (cd) cd.innerHTML = html;
}

function selectCalDate(ds) { calSelectedDate = ds; renderCalendar(); updateCalDetail(); }

function updateCalDetail() {
    var list = $('cal-detail-list');
    if (!calSelectedDate) { var cdd = $('cal-detail-date'); if (cdd) cdd.textContent = '-'; list.innerHTML = ''; var cdde = $('cal-detail-debt'); if (cdde) cdde.textContent = ''; return; }
    var cdd2 = $('cal-detail-date'); if (cdd2) cdd2.textContent = fdate(calSelectedDate);
    var daySlips = APP_STATE.slips.filter(function(s) { if (s.date === calSelectedDate) return true; if (s.isPrepay) { var parts = s.date.split('|'); if (parts.length === 2) return calSelectedDate >= parts[0] && calSelectedDate <= parts[1]; } return false; });
    var paid = isDayPaid(calSelectedDate);
    var cdde2 = $('cal-detail-debt'); if (cdde2) { cdde2.textContent = paid ? '✅ จ่ายแล้ว' : '❌ ยังไม่จ่าย (฿' + DAILY_AMOUNT + ')'; cdde2.className = 'cal-detail-debt ' + (paid ? 'badge-approved' : 'badge-rejected'); }
    if (!daySlips.length) { list.innerHTML = '<div class="empty-state"><p>ไม่มีสลิปในวันนี้</p></div>'; return; }
    list.innerHTML = daySlips.map(function(s) {
        return '<div class="cal-detail-item" onclick="openSlipModal(' + s.id + ',' + (APP_STATE.currentRole === 'admin') + ')"><img class="cal-detail-thumb" src="' + s.slipData + '" alt=""><div class="cal-detail-info"><h4>' + s.name + '</h4><p>' + statusLabel(s.status) + '</p></div><div class="cal-detail-amount">' + fmt(s.amount) + '</div></div>';
    }).join('');
}

function updateCalMonthSummary() {
    var year = calCurrentDate.getFullYear(), month = calCurrentDate.getMonth();
    var prefix = year + '-' + String(month + 1).padStart(2, '0');
    var monthSlips = APP_STATE.slips.filter(function(s) { return s.date.split('|')[0].startsWith(prefix); });
    var approved = monthSlips.filter(function(s) { return s.status === 'approved'; });
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var daysInMonth = new Date(year, month + 1, 0).getDate();
    var debtDays = 0;
    for (var dd = 1; dd <= daysInMonth; dd++) { var ddt = new Date(year, month, dd); if (ddt >= DEBT_START && ddt <= today && ddt <= DEBT_END_REAL) debtDays++; }
    var monthDebt = debtDays * DAILY_AMOUNT;
    var paidAmount = approved.reduce(function(sum, x) { return sum + x.amount; }, 0);
    var remaining = Math.max(0, monthDebt - paidAmount);
    var cmd = $('cal-month-debt'); if (cmd) cmd.textContent = fmt(monthDebt);
    var cmp = $('cal-month-paid'); if (cmp) cmp.textContent = fmt(paidAmount);
    var cmr = $('cal-month-remaining'); if (cmr) cmr.textContent = fmt(remaining);
    var cmc = $('cal-month-count'); if (cmc) cmc.textContent = monthSlips.length;
    var totalDebt = debtAmountUpTo(today);
    var totalPaid = APP_STATE.slips.filter(function(s) { return s.status === 'approved'; }).reduce(function(sum, x) { return sum + x.amount; }, 0);
    var totalUnpaid = Math.max(0, totalDebt - totalPaid);
    var ctd = $('cal-total-debt'); if (ctd) ctd.textContent = fmt(totalDebt);
    var ctdd = $('cal-total-debt-days'); if (ctdd) ctdd.textContent = debtDaysUpTo(today).toLocaleString() + ' วัน × ฿' + DAILY_AMOUNT;
    var ctp = $('cal-total-paid'); if (ctp) ctp.textContent = fmt(totalPaid);
    var ctu = $('cal-total-unpaid'); if (ctu) ctu.textContent = fmt(totalUnpaid);
}

// ===== Event Listeners =====
function setupFileZone(zoneId, inputId, handler) {
    var zone = $(zoneId), input = $(inputId);
    if (!zone || !input) return;
    zone.addEventListener('click', function() { input.click(); });
    zone.addEventListener('dragover', function(evt) { evt.preventDefault(); zone.style.borderColor = 'var(--primary)'; zone.style.background = 'var(--primary-light)'; });
    zone.addEventListener('dragleave', function() { zone.style.borderColor = ''; zone.style.background = ''; });
    zone.addEventListener('drop', function(evt) { evt.preventDefault(); zone.style.borderColor = ''; zone.style.background = ''; if (evt.dataTransfer.files.length) handler(evt.dataTransfer.files[0]); });
    input.addEventListener('change', function(evt) { if (evt.target.files.length) handler(evt.target.files[0]); });
}

function setupEventListeners() {
    safe($('show-admin-login'), 'click', function(ev) { ev.preventDefault(); $('login-form').classList.add('hidden'); $('admin-login-form').classList.remove('hidden'); });
    safe($('show-login-from-admin'), 'click', function(ev) { ev.preventDefault(); $('admin-login-form').classList.add('hidden'); $('login-form').classList.remove('hidden'); });

    safe($('login-form'), 'submit', handleLogin);
    safe($('admin-login-form'), 'submit', handleAdminLogin);

    safe($('logout-btn'), 'click', handleLogout);
    safe($('admin-logout-btn'), 'click', handleLogout);
    safe($('admin-back-btn'), 'click', function() { showUserApp(); });

    document.querySelectorAll('#bottom-nav .nav-item').forEach(function(item) { item.addEventListener('click', function() { var s = item.dataset.section; if (s === 'admin') showAdminPanel(); else navigateTo(s); }); });
    safe($('goto-savings'), 'click', function() { navigateTo('savings'); });
    safe($('goto-gallery'), 'click', function() { navigateTo('gallery'); });
    safe($('goto-calendar'), 'click', function() { navigateTo('calendar'); });
    safe($('goto-admin-dashboard'), 'click', function() { showAdminPanel(); });
    safe($('goto-settings'), 'click', function() { navigateTo('settings'); });
    safe($('goto-settings-card'), 'click', function() { navigateTo('settings'); });

    var sf = $('settings-form'); if (sf) sf.addEventListener('submit', handleSettingsSave);

    safe($('slip-form'), 'submit', handleSlipSubmit);
    setupFileZone('slip-drop-zone', 'slip-upload', function(f) { handleSlipFile(f); });
    setupFileZone('photo-drop-zone', 'photo-upload', function(f) { handlePhotoFile(f); });
    setupFileZone('qr-drop-zone', 'qr-upload', function(f) { handleQRFile(f); });
    safe($('upload-form'), 'submit', handleUploadPhoto);

    safe($('image-modal-close'), 'click', closeImageModal);
    safe($('image-modal'), 'click', function(ev) { if (ev.target.id === 'image-modal') closeImageModal(); });
    safe($('slip-modal-close'), 'click', closeSlipModal);
    safe($('slip-modal'), 'click', function(ev) { if (ev.target.id === 'slip-modal') closeSlipModal(); });
    safe($('btn-approve-slip'), 'click', function() { reviewSlip(currentSlipId, 'approved', ''); });
    safe($('btn-reject-slip'), 'click', function() { var rj = $('reject-reason'); reviewSlip(currentSlipId, 'rejected', rj ? rj.value : 'ไม่ระบุเหตุผล'); });

    safe($('cancel'), 'click', closeDeleteModal);
    safe($('confirm'), 'click', confirmDeletePhoto);
    safe($('delete-modal'), 'click', function(ev) { if (ev.target.id === 'delete-modal') closeDeleteModal(); });

    document.querySelectorAll('.admin-tab').forEach(function(tab) { tab.addEventListener('click', function() { document.querySelectorAll('.admin-tab').forEach(function(t) { t.classList.remove('active'); }); tab.classList.add('active'); renderAdminSlips(tab.dataset.filter); }); });

    safe($('toggle-bank-edit'), 'click', function() { $('bank-display-view').classList.add('hidden'); $('bank-edit-form').classList.remove('hidden'); $('edit-bank-name').value = APP_STATE.bankInfo.bankName; $('edit-bank-number').value = APP_STATE.bankInfo.accountNumber; $('edit-bank-account').value = APP_STATE.bankInfo.accountName; });
    safe($('cancel-bank-edit'), 'click', function() { $('bank-edit-form').classList.add('hidden'); $('bank-display-view').classList.remove('hidden'); });
    safe($('bank-edit-form'), 'submit', handleBankEdit);

    safe($('cal-prev'), 'click', function() { calCurrentDate.setMonth(calCurrentDate.getMonth() - 1); renderCalendar(); updateCalMonthSummary(); });
    safe($('cal-next'), 'click', function() { calCurrentDate.setMonth(calCurrentDate.getMonth() + 1); renderCalendar(); updateCalMonthSummary(); });

    var pb = $('prepay-btn'); if (pb) pb.addEventListener('click', openPrepayModal);
    var pmc = $('prepay-modal-close'); if (pmc) pmc.addEventListener('click', closePrepayModal);
    var pm = $('prepay-modal'); if (pm) pm.addEventListener('click', function(ev) { if (ev.target.id === 'prepay-modal') closePrepayModal(); });
    setupFileZone('prepay-drop-zone', 'prepay-upload', function(f) { handlePrepayFile(f); });
    var pf2 = $('prepay-form'); if (pf2) pf2.addEventListener('submit', handlePrepaySubmit);
    var pds = $('prepay-date-start'); var pde = $('prepay-date-end');
    if (pds) pds.addEventListener('change', updatePrepaySummary);
    if (pde) pde.addEventListener('change', updatePrepaySummary);

    safe($('export-json-btn'), 'click', exportMembersJSON);
    var cb = $('clear-data-btn'); if (cb) cb.addEventListener('click', handleClearAllData);
    var amb = $('add-member-btn'); if (amb) amb.addEventListener('click', openAddMemberModal);
    var amc = $('add-member-close'); if (amc) amc.addEventListener('click', closeAddMemberModal);
    var amca = $('add-member-cancel'); if (amca) amca.addEventListener('click', closeAddMemberModal);
    var amm = $('add-member-modal'); if (amm) amm.addEventListener('click', function(ev) { if (ev.target.id === 'add-member-modal') closeAddMemberModal(); });
    var amf = $('add-member-form'); if (amf) amf.addEventListener('submit', handleAddMemberSave);

    safe($('qr-save-btn'), 'click', handleQRSave);
    safe($('qr-delete-btn'), 'click', handleQRDelete);

    var emc = $('edit-member-close'); if (emc) emc.addEventListener('click', closeEditMemberModal);
    var emca = $('edit-member-cancel'); if (emca) emca.addEventListener('click', closeEditMemberModal);
    var emm = $('edit-member-modal'); if (emm) emm.addEventListener('click', function(ev) { if (ev.target.id === 'edit-member-modal') closeEditMemberModal(); });
    var emf = $('edit-member-form'); if (emf) emf.addEventListener('submit', handleEditMemberSave);

    var bds = $('btn-delete-slip'); if (bds) bds.addEventListener('click', handleDeleteSlip);

    var dum = $('delete-user-modal'); if (dum) dum.addEventListener('click', function(ev) { if (ev.target.id === 'delete-user-modal') closeDeleteUserModal(); });
    var duc = $('delete-user-cancel'); if (duc) duc.addEventListener('click', closeDeleteUserModal);
    var duconf = $('delete-user-confirm'); if (duconf) duconf.addEventListener('click', handleDeleteUser);
}

// ===== Start =====
document.addEventListener('DOMContentLoaded', init);
