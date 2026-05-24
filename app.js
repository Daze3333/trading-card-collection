// 球星卡收藏管理应用 - 云同步版

// ==================== 全局状态 ====================
let cards = JSON.parse(localStorage.getItem('cardCollection')) || [];
let currentView = 'grid';
let currentImage = null;
let currentUser = null;
let db = null;
let isFirebaseReady = false;

// ==================== 映射表 ====================
const sportLabels = {
    'basketball': '篮球',
    'football': '足球',
    'baseball': '棒球',
    'other': '其他'
};

const sportIcons = {
    'basketball': 'fa-basketball-ball',
    'football': 'fa-football-ball',
    'baseball': 'fa-baseball-ball',
    'other': 'fa-trophy'
};

// ==================== Firebase 初始化 ====================
async function initFirebase() {
    try {
        const config = typeof firebaseConfig !== 'undefined' && firebaseConfig.apiKey;
        if (!config) {
            console.log('Firebase 未配置，使用本地存储模式');
            updateSyncStatus('local');
            return false;
        }

        await loadScript('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
        await loadScript('https://www.gstatic.com/firebasejs/10.12.0/firebase-auth-compat.js');
        await loadScript('https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore-compat.js');

        firebase.initializeApp(firebaseConfig);
        db = firebase.firestore();

        try {
            await db.enablePersistence({ synchronizeTabs: true });
        } catch (err) {
            console.log('离线持久化已启用或不可用:', err.message);
        }

        firebase.auth().onAuthStateChanged(async (user) => {
            if (user) {
                currentUser = user;
                updateAuthUI(user);
                setTimeout(() => startSync(), 500);
            } else {
                currentUser = null;
                updateAuthUI(null);
                stopSync();
                updateSyncStatus('local');
            }
        });

        isFirebaseReady = true;
        return true;
    } catch (err) {
        console.error('Firebase 初始化失败:', err);
        updateSyncStatus('error');
        return false;
    }
}

function loadScript(src) {
    return new Promise((resolve, reject) => {
        if (document.querySelector(`script[src="${src}"]`)) {
            resolve();
            return;
        }
        const script = document.createElement('script');
        script.src = src;
        script.onload = resolve;
        script.onerror = reject;
        document.head.appendChild(script);
    });
}

// ==================== 云同步（手动模式，无实时监听） ====================
async function startSync() {
    if (!db || !currentUser) {
        console.log('数据库或用户未就绪，跳过同步');
        return;
    }

    try {
        updateSyncStatus('syncing');

        // 从云端拉取数据（一次性读取，不建立长连接）
        const snapshot = await db.collection('users')
            .doc(currentUser.uid)
            .collection('cards')
            .orderBy('createdAt', 'desc')
            .get();

        const cloudCards = [];
        snapshot.forEach(doc => {
            cloudCards.push(doc.data());
        });

        if (cloudCards.length > 0) {
            // 云端有数据，以云端为准
            cards = cloudCards;
            saveToStorage();
            renderCards();
            updateStats();
            updateFilterOptions();
        } else if (cards.length > 0) {
            // 云端无数据但本地有，上传本地数据
            await uploadLocalToCloud();
        }

        updateSyncStatus('synced');
    } catch (err) {
        console.error('同步失败:', err);
        if (err.code === 'permission-denied') {
            updateSyncStatus('error');
            alert('数据库权限不足，请检查 Firestore 安全规则');
        } else {
            updateSyncStatus('error');
        }
    }
}

function stopSync() {
    // 手动模式无需停止
}

async function uploadLocalToCloud() {
    if (!db || !currentUser || cards.length === 0) return;

    try {
        const batch = db.batch();
        const ref = db.collection('users').doc(currentUser.uid).collection('cards');

        cards.forEach(card => {
            batch.set(ref.doc(card.id), card);
        });

        await batch.commit();
        console.log(`已上传 ${cards.length} 张卡片到云端`);
    } catch (err) {
        console.error('上传失败:', err);
        throw err;
    }
}

async function saveCardToCloud(cardData) {
    if (!db || !currentUser) return;
    try {
        await db.collection('users')
            .doc(currentUser.uid)
            .collection('cards')
            .doc(cardData.id)
            .set(cardData);
    } catch (err) {
        console.error('云端保存失败:', err);
    }
}

async function deleteCardFromCloud(cardId) {
    if (!db || !currentUser) return;
    try {
        await db.collection('users')
            .doc(currentUser.uid)
            .collection('cards')
            .doc(cardId)
            .delete();
    } catch (err) {
        console.error('云端删除失败:', err);
    }
}

// ==================== 认证 ====================
async function handleLogin(email, password) {
    if (!isFirebaseReady) {
        alert('Firebase 未配置，请先完成配置');
        return;
    }

    const loginBtn = document.getElementById('loginBtn');
    const loginError = document.getElementById('loginError');

    loginBtn.disabled = true;
    loginBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 登录中...';
    loginError.style.display = 'none';

    try {
        await firebase.auth().signInWithEmailAndPassword(email, password);
        closeAuthModal();
    } catch (err) {
        let msg = '登录失败';
        switch (err.code) {
            case 'auth/user-not-found':
                msg = '账号不存在，请先注册'; break;
            case 'auth/wrong-password':
                msg = '密码错误'; break;
            case 'auth/invalid-email':
                msg = '邮箱格式不正确'; break;
            case 'auth/too-many-requests':
                msg = '尝试次数过多，请稍后再试'; break;
            case 'auth/network-request-failed':
                msg = '网络连接失败，请检查网络'; break;
            default:
                msg = err.message;
        }
        loginError.textContent = msg;
        loginError.style.display = 'block';
    } finally {
        loginBtn.disabled = false;
        loginBtn.innerHTML = '登录';
    }
}

async function handleRegister(email, password, confirmPassword) {
    if (!isFirebaseReady) {
        alert('Firebase 未配置，请先完成配置');
        return;
    }

    if (password !== confirmPassword) {
        document.getElementById('registerError').textContent = '两次密码不一致';
        document.getElementById('registerError').style.display = 'block';
        return;
    }

    if (password.length < 6) {
        document.getElementById('registerError').textContent = '密码至少 6 位';
        document.getElementById('registerError').style.display = 'block';
        return;
    }

    const registerBtn = document.getElementById('registerBtn');
    const registerError = document.getElementById('registerError');

    registerBtn.disabled = true;
    registerBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 注册中...';
    registerError.style.display = 'none';

    try {
        await firebase.auth().createUserWithEmailAndPassword(email, password);
        closeAuthModal();
    } catch (err) {
        let msg = '注册失败';
        switch (err.code) {
            case 'auth/email-already-in-use':
                msg = '该邮箱已被注册'; break;
            case 'auth/invalid-email':
                msg = '邮箱格式不正确'; break;
            case 'auth/weak-password':
                msg = '密码强度不够'; break;
            case 'auth/network-request-failed':
                msg = '网络连接失败'; break;
            default:
                msg = err.message;
        }
        registerError.textContent = msg;
        registerError.style.display = 'block';
    } finally {
        registerBtn.disabled = false;
        registerBtn.innerHTML = '注册';
    }
}

async function handleLogout() {
    if (!isFirebaseReady) return;
    try {
        stopSync();
        await firebase.auth().signOut();
        updateSyncStatus('local');
    } catch (err) {
        console.error('登出失败:', err);
    }
}

// ==================== UI 更新 ====================
function updateAuthUI(user) {
    const authBtn = document.getElementById('authBtn');
    if (user) {
        const email = user.email || '';
        const short = email.split('@')[0];
        authBtn.innerHTML = `<i class="fas fa-user-circle"></i> <span class="user-email">${short}</span>`;
        authBtn.onclick = () => {
            if (confirm('确定要退出登录吗？\n退出后数据仍保存在云端，下次登录可恢复。')) {
                handleLogout();
            }
        };
        authBtn.title = '点击退出登录';
    } else {
        authBtn.innerHTML = '<i class="fas fa-sign-in-alt"></i> <span class="btn-text">登录</span>';
        authBtn.onclick = () => openAuthModal();
        authBtn.title = '登录以同步数据';
    }
}

function updateSyncStatus(status) {
    const indicator = document.getElementById('syncIndicator');
    if (!indicator) return;

    const statusMap = {
        'local':    { icon: 'fa-database',     text: '本地模式', cls: 'sync-local' },
        'syncing':  { icon: 'fa-sync fa-spin',  text: '同步中...', cls: 'sync-syncing' },
        'synced':   { icon: 'fa-cloud-check',   text: '已同步',   cls: 'sync-synced' },
        'error':    { icon: 'fa-exclamation-triangle', text: '同步失败', cls: 'sync-error' }
    };

    const s = statusMap[status] || statusMap['local'];
    indicator.className = `sync-indicator ${s.cls}`;
    indicator.innerHTML = `<i class="fas ${s.icon}"></i> <span>${s.text}</span>`;
}

function openAuthModal() {
    document.getElementById('authModal').classList.add('active');
    switchAuthTab('login');
}

function closeAuthModal() {
    document.getElementById('authModal').classList.remove('active');
    document.getElementById('loginForm').reset();
    document.getElementById('registerForm').reset();
    document.getElementById('loginError').style.display = 'none';
    document.getElementById('registerError').style.display = 'none';
}

function switchAuthTab(tab) {
    document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.auth-panel').forEach(p => p.style.display = 'none');

    if (tab === 'login') {
        document.getElementById('loginTab').classList.add('active');
        document.getElementById('loginPanel').style.display = 'block';
    } else {
        document.getElementById('registerTab').classList.add('active');
        document.getElementById('registerPanel').style.display = 'block';
    }
}

// ==================== 初始化 ====================
async function init() {
    renderCards();
    updateStats();
    updateFilterOptions();
    setupEventListeners();
    await initFirebase();
}

function setupEventListeners() {
    document.getElementById('searchInput').addEventListener('input', debounce(renderCards, 300));
    document.getElementById('sportFilter').addEventListener('change', renderCards);
    document.getElementById('yearFilter').addEventListener('change', renderCards);
    document.getElementById('seriesFilter').addEventListener('change', renderCards);
    document.getElementById('teamFilter').addEventListener('change', renderCards);
}

function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => { clearTimeout(timeout); func(...args); };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// ==================== 筛选 & 渲染 ====================
function getFilteredCards() {
    let filtered = [...cards];

    const searchTerm = document.getElementById('searchInput').value.toLowerCase();
    if (searchTerm) {
        filtered = filtered.filter(card =>
            card.playerName.toLowerCase().includes(searchTerm) ||
            card.team.toLowerCase().includes(searchTerm) ||
            card.series.toLowerCase().includes(searchTerm)
        );
    }

    const sport = document.getElementById('sportFilter').value;
    if (sport) filtered = filtered.filter(card => card.sport === sport);

    const year = document.getElementById('yearFilter').value;
    if (year) filtered = filtered.filter(card => card.year.toString() === year);

    const series = document.getElementById('seriesFilter').value;
    if (series) filtered = filtered.filter(card => card.series === series);

    const team = document.getElementById('teamFilter').value;
    if (team) filtered = filtered.filter(card => card.team === team);

    const sortBy = document.getElementById('sortBy').value;
    filtered.sort((a, b) => {
        switch (sortBy) {
            case 'date-desc': return new Date(b.createdAt) - new Date(a.createdAt);
            case 'date-asc':  return new Date(a.createdAt) - new Date(b.createdAt);
            case 'value-desc': return (parseFloat(b.currentValue) || 0) - (parseFloat(a.currentValue) || 0);
            case 'value-asc':  return (parseFloat(a.currentValue) || 0) - (parseFloat(b.currentValue) || 0);
            case 'year-desc':  return b.year - a.year;
            case 'year-asc':   return a.year - b.year;
            case 'name-asc':   return a.playerName.localeCompare(b.playerName, 'zh-CN');
            default: return 0;
        }
    });

    return filtered;
}

function renderCards() {
    const container = document.getElementById('cardsContainer');
    const emptyState = document.getElementById('emptyState');
    const filteredCards = getFilteredCards();

    if (filteredCards.length === 0) {
        container.innerHTML = '';
        container.classList.remove('grid-view', 'list-view');
        emptyState.style.display = 'block';
        return;
    }

    emptyState.style.display = 'none';
    container.className = `cards-container ${currentView}-view`;
    container.innerHTML = filteredCards.map(card => createCardHTML(card)).join('');
}

function createCardHTML(card) {
    const sportIcon = sportIcons[card.sport] || 'fa-trophy';
    const imageHtml = card.image
        ? `<img src="${card.image}" alt="${card.playerName}">`
        : `<i class="fas ${sportIcon}"></i>`;

    const currentValue = parseFloat(card.currentValue) || 0;
    const purchasePrice = parseFloat(card.purchasePrice) || 0;

    if (currentView === 'grid') {
        return `
            <div class="card-item" onclick="showCardDetail('${card.id}')">
                <div class="card-image">${imageHtml}</div>
                <div class="card-content">
                    <div class="card-header">
                        <div>
                            <div class="card-title">${card.playerName}</div>
                            <div class="card-subtitle">${card.team} · ${card.year}</div>
                        </div>
                    </div>
                    <div class="card-details">
                        <div class="detail-item">
                            <span class="detail-label">系列</span>
                            <span class="detail-value">${card.series}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-label">编号</span>
                            <span class="detail-value">${card.cardNumber || '-'}</span>
                        </div>
                        <div class="detail-item">
                            <span class="detail-label">限量</span>
                            <span class="detail-value">${card.limitedNumber || '-'}</span>
                        </div>
                    </div>
                    <div class="card-footer">
                        <span class="card-value">¥${currentValue.toLocaleString()}</span>
                        <div class="card-actions" onclick="event.stopPropagation()">
                            <button class="action-btn" onclick="editCard('${card.id}')" title="编辑"><i class="fas fa-edit"></i></button>
                            <button class="action-btn delete" onclick="deleteCard('${card.id}')" title="删除"><i class="fas fa-trash"></i></button>
                        </div>
                    </div>
                </div>
            </div>`;
    } else {
        return `
            <div class="card-item" onclick="showCardDetail('${card.id}')">
                <div class="card-image">${imageHtml}</div>
                <div class="card-info">
                    <div>
                        <div class="card-title">${card.playerName}</div>
                        <div class="card-subtitle">${card.team} · ${card.year}</div>
                    </div>
                    <div class="detail-item">
                        <span class="detail-label">系列</span>
                        <span class="detail-value">${card.series}</span>
                    </div>
                    <div class="detail-item">
                        <span class="detail-label">限量</span>
                        <span class="detail-value">${card.limitedNumber || '-'}</span>
                    </div>
                    <div class="detail-item">
                        <span class="detail-label">入手价</span>
                        <span class="detail-value">¥${purchasePrice.toLocaleString()}</span>
                    </div>
                    <div class="detail-item">
                        <span class="detail-label">当前估值</span>
                        <span class="detail-value" style="color: var(--success-color);">¥${currentValue.toLocaleString()}</span>
                    </div>
                </div>
                <div class="card-actions" onclick="event.stopPropagation()">
                    <button class="action-btn" onclick="editCard('${card.id}')" title="编辑"><i class="fas fa-edit"></i></button>
                    <button class="action-btn delete" onclick="deleteCard('${card.id}')" title="删除"><i class="fas fa-trash"></i></button>
                </div>
            </div>`;
    }
}

// ==================== 统计 & 筛选 ====================
function updateStats() {
    document.getElementById('totalCards').textContent = cards.length;
    const totalValue = cards.reduce((sum, card) => sum + (parseFloat(card.currentValue) || 0), 0);
    document.getElementById('totalValue').textContent = `¥${totalValue.toLocaleString()}`;
}

function updateFilterOptions() {
    const years = [...new Set(cards.map(c => c.year))].sort((a, b) => b - a);
    document.getElementById('yearFilter').innerHTML = '<option value="">全部</option>' +
        years.map(y => `<option value="${y}">${y}</option>`).join('');

    const series = [...new Set(cards.map(c => c.series))].sort();
    document.getElementById('seriesFilter').innerHTML = '<option value="">全部</option>' +
        series.map(s => `<option value="${s}">${s}</option>`).join('');

    const teams = [...new Set(cards.map(c => c.team))].sort();
    document.getElementById('teamFilter').innerHTML = '<option value="">全部</option>' +
        teams.map(t => `<option value="${t}">${t}</option>`).join('');
}

function switchView(view) {
    currentView = view;
    document.querySelectorAll('.view-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.view === view));
    renderCards();
}

function sortCards() { renderCards(); }

function clearFilters() {
    document.getElementById('searchInput').value = '';
    document.getElementById('sportFilter').value = '';
    document.getElementById('yearFilter').value = '';
    document.getElementById('seriesFilter').value = '';
    document.getElementById('teamFilter').value = '';
    renderCards();
}

// ==================== CRUD 操作 ====================
function openModal(cardId = null) {
    const modal = document.getElementById('cardModal');
    const form = document.getElementById('cardForm');
    const title = document.getElementById('modalTitle');

    form.reset();
    currentImage = null;
    document.getElementById('imagePreview').innerHTML = '';
    document.getElementById('imagePreview').classList.remove('active');

    if (cardId) {
        const card = cards.find(c => c.id === cardId);
        if (card) {
            title.textContent = '编辑卡片';
            document.getElementById('cardId').value = card.id;
            document.getElementById('playerName').value = card.playerName;
            document.getElementById('sport').value = card.sport;
            document.getElementById('team').value = card.team;
            document.getElementById('year').value = card.year;
            document.getElementById('series').value = card.series;
            document.getElementById('cardNumber').value = card.cardNumber || '';
            document.getElementById('limitedNumber').value = card.limitedNumber || '';
            document.getElementById('purchasePrice').value = card.purchasePrice || '';
            document.getElementById('currentValue').value = card.currentValue || '';
            document.getElementById('notes').value = card.notes || '';
            if (card.image) { 
                currentImageCompressed = card.image;
                currentImageOriginal = card.imageOriginal || card.image;
                showImagePreview(card.image); 
            }
        }
    } else {
        title.textContent = '添加卡片';
        document.getElementById('cardId').value = '';
    }

    modal.classList.add('active');
}

function closeModal() {
    document.getElementById('cardModal').classList.remove('active');
}

async function saveCard(event) {
    event.preventDefault();

    const cardId = document.getElementById('cardId').value;
    
    // 使用压缩图作为卡片主图（用于列表展示），原图单独存储
    const imageToSave = currentImageCompressed || currentImageOriginal;
    const originalImageToSave = currentImageOriginal;
    
    const cardData = {
        id: cardId || generateId(),
        playerName: document.getElementById('playerName').value.trim(),
        sport: document.getElementById('sport').value,
        team: document.getElementById('team').value.trim(),
        year: parseInt(document.getElementById('year').value),
        series: document.getElementById('series').value.trim(),
        cardNumber: document.getElementById('cardNumber').value.trim(),
        limitedNumber: document.getElementById('limitedNumber').value,
        purchasePrice: document.getElementById('purchasePrice').value,
        currentValue: document.getElementById('currentValue').value,
        notes: document.getElementById('notes').value.trim(),
        image: imageToSave,           // 压缩图（列表展示用）
        imageOriginal: originalImageToSave,  // 原图（详情查看用）
        updatedAt: new Date().toISOString()
    };

    if (!cardId) {
        cardData.createdAt = new Date().toISOString();
        cards.push(cardData);
    } else {
        const index = cards.findIndex(c => c.id === cardId);
        if (index !== -1) {
            cardData.createdAt = cards[index].createdAt;
            cards[index] = cardData;
        }
    }

    saveToStorage();
    renderCards();
    updateStats();
    updateFilterOptions();
    closeModal();

    await saveCardToCloud(cardData);
}

async function deleteCard(cardId) {
    if (confirm('确定要删除这张卡片吗？')) {
        cards = cards.filter(c => c.id !== cardId);
        saveToStorage();
        renderCards();
        updateStats();
        updateFilterOptions();
        await deleteCardFromCloud(cardId);
    }
}

function editCard(cardId) { openModal(cardId); }

// ==================== 详情 ====================
function showCardDetail(cardId) {
    const card = cards.find(c => c.id === cardId);
    if (!card) return;

    const modal = document.getElementById('detailModal');
    const content = document.getElementById('detailContent');
    const sportIcon = sportIcons[card.sport] || 'fa-trophy';
    const sportLabel = sportLabels[card.sport] || '其他';
    const currentValue = parseFloat(card.currentValue) || 0;
    const purchasePrice = parseFloat(card.purchasePrice) || 0;
    const profit = currentValue - purchasePrice;
    const profitPercent = purchasePrice > 0 ? ((profit / purchasePrice) * 100).toFixed(1) : 0;

    // 详情页显示高清原图，如果没有原图则显示压缩图
    const detailImage = card.imageOriginal || card.image;
    const imageHtml = detailImage
        ? `<img src="${detailImage}" alt="${card.playerName}" class="detail-image-high">`
        : `<div class="placeholder"><i class="fas ${sportIcon}"></i></div>`;

    content.innerHTML = `
        <div class="detail-layout">
            <div class="detail-image">${imageHtml}</div>
            <div class="detail-info">
                <h3>${card.playerName}</h3>
                <p class="subtitle">
                    <span class="sport-icon sport-${card.sport}"><i class="fas ${sportIcon}"></i></span>
                    ${sportLabel} · ${card.team} · ${card.year}
                </p>
                <div class="detail-section">
                    <h4>卡片信息</h4>
                    <div class="detail-grid">
                        <div class="detail-item"><span class="detail-label">系列</span><span class="detail-value">${card.series}</span></div>
                        <div class="detail-item"><span class="detail-label">卡片编号</span><span class="detail-value">${card.cardNumber || '-'}</span></div>
                        <div class="detail-item"><span class="detail-label">限量编号</span><span class="detail-value">${card.limitedNumber || '-'}</span></div>
                    </div>
                </div>
                <div class="detail-section">
                    <h4>价值信息</h4>
                    <div class="detail-grid">
                        <div class="detail-item"><span class="detail-label">入手价格</span><span class="detail-value">¥${purchasePrice.toLocaleString()}</span></div>
                        <div class="detail-item detail-item-full"><span class="detail-label">当前估值</span><span class="value-highlight">¥${currentValue.toLocaleString()}</span></div>
                        ${purchasePrice > 0 ? `
                        <div class="detail-item"><span class="detail-label">盈亏</span><span class="detail-value" style="color: ${profit >= 0 ? 'var(--success-color)' : 'var(--danger-color)'}">${profit >= 0 ? '+' : ''}¥${profit.toLocaleString()} (${profit >= 0 ? '+' : ''}${profitPercent}%)</span></div>` : ''}
                    </div>
                </div>
                ${card.notes ? `<div class="detail-section"><h4>备注</h4><p>${card.notes}</p></div>` : ''}
                <div class="form-actions">
                    <button class="btn btn-secondary" onclick="closeDetailModal()">关闭</button>
                    <button class="btn btn-primary" onclick="closeDetailModal(); editCard('${card.id}')"><i class="fas fa-edit"></i> 编辑</button>
                </div>
            </div>
        </div>`;

    modal.classList.add('active');
}

function closeDetailModal() {
    document.getElementById('detailModal').classList.remove('active');
}

// ==================== 图片 ====================
// 存储原图和压缩图
let currentImageOriginal = null;  // 原图（高清）
let currentImageCompressed = null; // 压缩图（用于列表展示）

function previewImage(event) {
    const file = event.target.files[0];
    if (!file) return;

    // 先读取原图
    const reader = new FileReader();
    reader.onload = (e) => {
        currentImageOriginal = e.target.result;
        
        // 如果文件大于 500KB，生成压缩图用于展示
        if (file.size > 500 * 1024) {
            compressImage(file, 800, 0.7).then(compressedDataUrl => {
                currentImageCompressed = compressedDataUrl;
                showImagePreview(currentImageCompressed);
            }).catch(err => {
                console.error('图片压缩失败:', err);
                currentImageCompressed = currentImageOriginal;
                showImagePreview(currentImageCompressed);
            });
        } else {
            currentImageCompressed = currentImageOriginal;
            showImagePreview(currentImageCompressed);
        }
    };
    reader.readAsDataURL(file);
}

// 图片压缩函数
function compressImage(file, maxWidth, quality) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const reader = new FileReader();

        reader.onload = (e) => {
            img.src = e.target.result;
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let width = img.width;
                let height = img.height;

                // 按比例缩放
                if (width > maxWidth) {
                    height = Math.round(height * maxWidth / width);
                    width = maxWidth;
                }

                canvas.width = width;
                canvas.height = height;

                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);

                // 转换为 JPEG 并压缩
                const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
                resolve(compressedDataUrl);
            };
            img.onerror = reject;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

function showImagePreview(src) {
    const preview = document.getElementById('imagePreview');
    preview.innerHTML = `<img src="${src}" alt="预览"><button type="button" class="remove-image" onclick="removeImage()"><i class="fas fa-times"></i></button>`;
    preview.classList.add('active');
}

function removeImage() {
    currentImageOriginal = null;
    currentImageCompressed = null;
    document.getElementById('cardImage').value = '';
    document.getElementById('imagePreview').innerHTML = '';
    document.getElementById('imagePreview').classList.remove('active');
}

// ==================== 工具函数 ====================
function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

function saveToStorage() {
    localStorage.setItem('cardCollection', JSON.stringify(cards));
}

function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    sidebar.classList.toggle('active');
    overlay.classList.toggle('active');
    document.body.style.overflow = sidebar.classList.contains('active') ? 'hidden' : '';
}

window.onclick = function(event) {
    if (event.target.classList.contains('modal')) {
        event.target.classList.remove('active');
    }
};

document.addEventListener('DOMContentLoaded', init);
