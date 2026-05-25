// ===== FIREBASE CONFIG =====
// สร้าง project ที่ https://console.firebase.google.com/
// เปิด Realtime Database + Authentication (Email/Password)
// คัดลอก config ของคุณมาวางที่นี่

var firebaseConfig = {
    apiKey: "AIzaSyBxcdPO5Mj_H4VcCwagA7H92LLaJho3X-Q",
    authDomain: "friendmoney-9f62a.firebaseapp.com",
    databaseURL: "https://friendmoney-9f62a-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "friendmoney-9f62a",
    storageBucket: "friendmoney-9f62a.firebasestorage.app",
    messagingSenderId: "310470017509",
    appId: "1:310470017509:web:5ce98194049c214ef56f0c"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
var database = firebase.database();
var auth = firebase.auth();

// ===== FIREBASE HELPERS =====
var FB = {
    // --- Auth ---
    currentUser: null,

    initAuth: function() {
        auth.onAuthStateChanged(function(user) {
            if (user) {
                FB.currentUser = user;
                // Get user data from database
                database.ref('users/' + user.uid).once('value').then(function(snapshot) {
                    var userData = snapshot.val();
                    if (userData) {
                        APP_STATE.currentUser = userData;
                        APP_STATE.currentRole = userData.isAdmin ? 'admin' : 'user';
                        if (userData.isAdmin) showAdminPanel(); else showUserApp();
                    }
                });
            } else {
                FB.currentUser = null;
                APP_STATE.currentUser = null;
                // Show login
                if ($('app-container')) $('app-container').classList.add('hidden');
                if ($('admin-container')) $('admin-container').classList.add('hidden');
                if ($('auth-container')) $('auth-container').classList.remove('hidden');
            }
        });
    },

    login: function(email, password) {
        return auth.signInWithEmailAndPassword(email, password).catch(function(error) {
            toast(error.message, 'error');
        });
    },

    register: function(email, password, name, isAdmin) {
        return auth.createUserWithEmailAndPassword(email, password).then(function(userCredential) {
            var user = userCredential.user;
            var userData = {
                id: user.uid,
                name: name,
                email: email,
                password: password,
                avatar: name.charAt(0).toUpperCase(),
                registeredAt: new Date().toISOString(),
                isAdmin: isAdmin || false
            };
            return database.ref('users/' + user.uid).set(userData);
        }).catch(function(error) {
            toast(error.message, 'error');
        });
    },

    logout: function() {
        return auth.signOut();
    },

    // --- Data ---
    saveUsers: function() {
        return database.ref('appData/users').set(APP_STATE.users);
    },

    loadUsers: function() {
        return database.ref('appData/users').once('value').then(function(snapshot) {
            var data = snapshot.val();
            if (data) APP_STATE.users = data;
        });
    },

    saveSlips: function() {
        return database.ref('appData/slips').set(APP_STATE.slips);
    },

    loadSlips: function() {
        return database.ref('appData/slips').once('value').then(function(snapshot) {
            var data = snapshot.val();
            if (data) APP_STATE.slips = data;
        });
    },

    savePhotos: function() {
        return database.ref('appData/photos').set(APP_STATE.photos);
    },

    loadPhotos: function() {
        return database.ref('appData/photos').once('value').then(function(snapshot) {
            var data = snapshot.val();
            if (data) APP_STATE.photos = data;
        });
    },

    saveBankInfo: function() {
        return database.ref('appData/bankInfo').set(APP_STATE.bankInfo);
    },

    loadBankInfo: function() {
        return database.ref('appData/bankInfo').once('value').then(function(snapshot) {
            var data = snapshot.val();
            if (data) APP_STATE.bankInfo = data;
        });
    },

    saveQRCode: function() {
        if (APP_STATE.qrCode) {
            return database.ref('appData/qrCode').set(APP_STATE.qrCode);
        }
    },

    loadQRCode: function() {
        return database.ref('appData/qrCode').once('value').then(function(snapshot) {
            var data = snapshot.val();
            if (data) APP_STATE.qrCode = data;
        });
    },

    // Load all data
    loadAll: function() {
        return Promise.all([
            FB.loadUsers(),
            FB.loadSlips(),
            FB.loadPhotos(),
            FB.loadBankInfo(),
            FB.loadQRCode()
        ]);
    },

    // Save all data
    saveAll: function() {
        return Promise.all([
            FB.saveUsers(),
            FB.saveSlips(),
            FB.savePhotos(),
            FB.saveBankInfo(),
            FB.saveQRCode()
        ]);
    }
};
