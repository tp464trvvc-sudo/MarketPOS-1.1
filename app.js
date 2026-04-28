// ========== FIREBASE YAPILANDIRMASI ==========
const firebaseConfig = {
  apiKey: "AIzaSyCigrKL_a2YgqSUGkWguPkZMGhu-GJOLNA",
  authDomain: "marketpos-1-0.firebaseapp.com",
  databaseURL: "https://marketpos-1-0-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "marketpos-1-0",
  storageBucket: "marketpos-1-0.firebasestorage.app",
  messagingSenderId: "819557992137",
  appId: "1:819557992137:web:b82e79511331c3f24caf18"
};

let database = null;
let fbReady = false;

// ========== VARSAYILAN VERİLER ==========
const DEFAULT_PRODUCTS = [
  { id: 1, name: "Bira", category: "alkol", variants: [
    { id: "v1", size: "33cl", price: 35, stock: 20, barcode: "8691234567001" },
    { id: "v2", size: "50cl", price: 50, stock: 15, barcode: "8691234567002" }
  ]},
  { id: 2, name: "Viski", category: "alkol", variants: [
    { id: "v3", size: "35cl", price: 400, stock: 10, barcode: "8691234567003" },
    { id: "v4", size: "70cl", price: 750, stock: 5, barcode: "8691234567004" }
  ]},
  { id: 3, name: "Marlboro", category: "sigara", variants: [
    { id: "v5", size: "Paket", price: 60, stock: 30, barcode: "8691234567005" }
  ]},
  { id: 4, name: "Coca Cola", category: "icecek", variants: [
    { id: "v6", size: "33cl", price: 15, stock: 50, barcode: "8691234567006" }
  ]}
];

const DEFAULT_CATEGORIES = [
  { name: "alkol", icon: "🍺" }, { name: "sigara", icon: "🚬" }, { name: "paketli", icon: "🍫" },
  { name: "icecek", icon: "🥤" }, { name: "temel", icon: "🥫" }
];

const DEFAULT_USERS = [
  { username: "admin", password: "1234", role: "admin" },
  { username: "kasiyer", password: "1234", role: "user" }
];

// ========== DEĞİŞKENLER ==========
let currentUser = null;
let products = [], categories = [], cart = [];
let kasa = 0, toplamCiro = 0, toplamGider = 0, gunlukCiro = 0, gunlukGider = 0;
let currentCategory = "alkol";
let editingCategoryName = null;
let editingProductId = null;
let editingVariantProductId = null, editingVariantId = null, pendingNewProduct = null;
let currentCountOrder = null, selectedCountOrderId = null;

// ========== FIREBASE BAĞLANTISI ==========
function initFirebase() {
  return new Promise((resolve) => {
    console.log('🔄 Firebase başlatılıyor...');
    
    const script1 = document.createElement('script');
    script1.src = 'https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js';
    
    script1.onload = function() {
      const script2 = document.createElement('script');
      script2.src = 'https://www.gstatic.com/firebasejs/10.7.1/firebase-database-compat.js';
      
      script2.onload = function() {
        try {
          firebase.initializeApp(firebaseConfig);
          database = firebase.database();
          fbReady = true;
          console.log('✅ Firebase ONLINE!');
          
          // Varsayılan verileri kontrol et ve yükle
          checkAndLoadDefaults();
          
          // Gerçek zamanlı dinleme
          listenToFirebase();
          resolve(true);
        } catch(e) {
          console.error('Firebase başlatma hatası:', e);
          fbReady = false;
          resolve(false);
        }
      };
      
      script2.onerror = function() {
        console.warn('Database script yüklenemedi');
        fbReady = false;
        resolve(false);
      };
      
      document.head.appendChild(script2);
    };
    
    script1.onerror = function() {
      console.warn('Firebase script yüklenemedi');
      fbReady = false;
      resolve(false);
    };
    
    document.head.appendChild(script1);
    
    setTimeout(() => {
      if (!fbReady) {
        console.warn('Firebase zaman aşımı');
        resolve(false);
      }
    }, 8000);
  });
}

async function checkAndLoadDefaults() {
  if (!database) return;
  
  // Kategorileri kontrol et
  const catSnapshot = await database.ref('categories').once('value');
  if (!catSnapshot.exists()) {
    await database.ref('categories').set(DEFAULT_CATEGORIES);
  }
  
  // Ürünleri kontrol et
  const prodSnapshot = await database.ref('products').once('value');
  if (!prodSnapshot.exists()) {
    await database.ref('products').set(DEFAULT_PRODUCTS);
  }
  
  // Kasayı kontrol et
  const kasaSnapshot = await database.ref('kasa').once('value');
  if (!kasaSnapshot.exists()) {
    await database.ref('kasa').set({
      balance: 0, total_income: 0, total_expense: 0,
      daily_income: 0, daily_expense: 0
    });
  }
  
  // Kullanıcıları kontrol et
  const userSnapshot = await database.ref('users').once('value');
  if (!userSnapshot.exists()) {
    await database.ref('users').set(DEFAULT_USERS);
  }
}

function listenToFirebase() {
  if (!database) return;
  
  database.ref('products').on('value', (snap) => {
    const data = snap.val();
    if (data) { products = data; localStorage.setItem('mpos_products', JSON.stringify(data)); }
    if (document.getElementById('pos-screen')?.style.display !== 'none') renderAll();
    if (document.getElementById('admin-screen')?.style.display !== 'none') {
      updateProductListDisplay();
      updateProductSelects();
    }
  });
  
  database.ref('categories').on('value', (snap) => {
    const data = snap.val();
    if (data) { categories = data; localStorage.setItem('mpos_categories', JSON.stringify(data)); }
    updateCategoryMenu();
    updateCategorySelects();
    if (document.getElementById('admin-screen')?.style.display !== 'none') displayCategoryList();
  });
  
  database.ref('kasa').on('value', (snap) => {
    const data = snap.val();
    if (data) {
      kasa = data.balance || 0;
      toplamCiro = data.total_income || 0;
      toplamGider = data.total_expense || 0;
      gunlukCiro = data.daily_income || 0;
      gunlukGider = data.daily_expense || 0;
      localStorage.setItem('mpos_kasa', JSON.stringify(data));
      if (document.getElementById('pos-screen')?.style.display !== 'none') renderAll();
      if (document.getElementById('admin-screen')?.style.display !== 'none') updateAdminStats();
    }
  });
  
  database.ref('count_orders').on('value', (snap) => {
    const data = snap.val();
    if (data) localStorage.setItem('mpos_count_orders', JSON.stringify(data));
    if (document.getElementById('admin-screen')?.style.display !== 'none') updateCountOrdersList();
  });
  
  database.ref('users').on('value', (snap) => {
    const data = snap.val();
    if (data) localStorage.setItem('mpos_users', JSON.stringify(data));
    if (document.getElementById('admin-screen')?.style.display !== 'none') updateUserList();
  });
}

// ========== VERİ KAYDETME ==========
function saveData(path, data) {
  localStorage.setItem('mpos_' + path, JSON.stringify(data));
  if (fbReady && database) {
    database.ref(path).set(data);
  }
}

function loadData(path, defaultValue) {
  const data = localStorage.getItem('mpos_' + path);
  return data ? JSON.parse(data) : defaultValue;
}

// ========== YARDIMCI ==========
function showModal(id) {
  document.getElementById(id).style.display = 'block';
  document.getElementById('modal-overlay').style.display = 'block';
}

function closeModal(id) {
  document.getElementById(id).style.display = 'none';
  document.getElementById('modal-overlay').style.display = 'none';
}

function showToast(message, type = 'info') {
  const colors = { success: '#27ae60', error: '#e74c3c', warning: '#f39c12', info: '#667eea' };
  const icons = { success: '✅', error: '❌', warning: '⚠️', info: '🔔' };
  const toast = document.createElement('div');
  toast.style.cssText = `position:fixed; bottom:20px; right:20px; background:${colors[type]}; color:white; padding:12px 20px; border-radius:10px; z-index:10001; max-width:350px;`;
  toast.innerHTML = `<span>${icons[type]}</span> ${message}`;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

// ========== LOGIN ==========
async function login() {
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;
  
  if (!username || !password) {
    document.getElementById('login-error').textContent = 'Kullanıcı adı ve şifre girin!';
    return;
  }
  
  if (!fbReady) {
    document.getElementById('login-error').textContent = 'Bağlanıyor...';
    await initFirebase();
    document.getElementById('login-error').textContent = '';
  }
  
  const users = loadData('users', DEFAULT_USERS);
  const user = users.find(u => u.username === username && u.password === password);
  
  if (!user) {
    document.getElementById('login-error').textContent = 'Hatalı kullanıcı adı veya şifre!';
    return;
  }
  
  currentUser = user;
  console.log('✅ Giriş başarılı:', user.username, user.role);
  
  // Verileri yükle
  products = loadData('products', DEFAULT_PRODUCTS);
  categories = loadData('categories', DEFAULT_CATEGORIES);
  const kasaData = loadData('kasa', { balance: 0, total_income: 0, total_expense: 0, daily_income: 0, daily_expense: 0 });
  kasa = kasaData.balance || 0;
  toplamCiro = kasaData.total_income || 0;
  toplamGider = kasaData.total_expense || 0;
  gunlukCiro = kasaData.daily_income || 0;
  gunlukGider = kasaData.daily_expense || 0;
  
  document.getElementById('login-screen').style.display = 'none';
  document.getElementById('pos-screen').style.display = 'block';
  document.getElementById('user-name-display').textContent = ` ${currentUser.username}`;
  document.getElementById('user-role-badge').textContent = user.role === 'admin' ? '👑 Admin' : '👤 Kasiyer';
  document.getElementById('adminPanelBtn').style.display = user.role === 'admin' ? 'inline-block' : 'none';
  document.getElementById('countOrderBtn').style.display = user.role === 'admin' ? 'none' : 'inline-block';
  
  renderAll();
  updateCategoryMenu();
  updateCategorySelects();
  if (user.role === 'admin') {
    displayCategoryList();
    updateProductListDisplay();
    updateProductSelects();
    updateUserList();
    updateCountOrdersList();
  }
  
  showToast(`Hoş geldin ${currentUser.username}!`, 'success');
}

function logout() {
  currentUser = null;
  document.getElementById('pos-screen').style.display = 'none';
  document.getElementById('admin-screen').style.display = 'none';
  document.getElementById('count-screen').style.display = 'none';
  document.getElementById('login-screen').style.display = 'flex';
  document.getElementById('login-username').value = '';
  document.getElementById('login-password').value = '';
  document.getElementById('login-error').textContent = '';
}

// ========== KATEGORİ MENÜ ==========
function updateCategoryMenu() {
  const m = document.getElementById('category-menu');
  if (!m) return;
  m.innerHTML = categories.map(c => 
    `<button data-cat="${c.name}">${c.icon || '📦'} ${c.name}</button>`
  ).join('');
  m.querySelectorAll('button').forEach(btn => {
    btn.onclick = () => { currentCategory = btn.dataset.cat; renderProducts(); };
  });
}

function updateCategorySelects() {
  ['new-product-category', 'edit-product-category'].forEach(id => {
    const s = document.getElementById(id);
    if (s) s.innerHTML = categories.map(c => 
      `<option value="${c.name}">${c.icon || '📦'} ${c.name}</option>`
    ).join('');
  });
}

function displayCategoryList() {
  if (currentUser?.role !== 'admin') return;
  const c = document.getElementById('category-list-container');
  if (!c) return;
  c.innerHTML = '<h4>📋 Kategoriler</h4>' + categories.map(cat => `
    <div class="category-card">
      <div><span>${cat.icon || '📦'}</span> <strong>${cat.name}</strong></div>
      <div>
        <button class="btn-warning" data-edit="${cat.name}">✏️</button>
        <button class="btn-danger" data-del="${cat.name}">🗑️</button>
      </div>
    </div>
  `).join('');
  c.querySelectorAll('[data-edit]').forEach(btn => { btn.onclick = () => openEditCategoryModal(btn.dataset.edit); });
  c.querySelectorAll('[data-del]').forEach(btn => { btn.onclick = () => deleteCategory(btn.dataset.del); });
}

async function addCategory() {
  if (currentUser?.role !== 'admin') return;
  const name = document.getElementById('new-category-name').value.trim().toLowerCase();
  const icon = document.getElementById('new-category-icon').value.trim();
  if (!name) { alert('Kategori adı girin!'); return; }
  if (categories.find(c => c.name === name)) { alert('Bu kategori zaten var!'); return; }
  categories.push({ name, icon: icon || '📦' });
  saveData('categories', categories);
  document.getElementById('new-category-name').value = '';
  document.getElementById('new-category-icon').value = '';
  updateCategoryMenu();
  updateCategorySelects();
  displayCategoryList();
  showToast(`"${name}" eklendi!`, 'success');
}

function openEditCategoryModal(name) {
  const cat = categories.find(c => c.name === name);
  if (!cat) return;
  editingCategoryName = name;
  document.getElementById('edit-category-name').value = cat.name;
  document.getElementById('edit-category-icon').value = cat.icon || '';
  showModal('edit-category-modal');
}

async function saveCategoryEdit() {
  const newName = document.getElementById('edit-category-name').value.trim().toLowerCase();
  const newIcon = document.getElementById('edit-category-icon').value.trim();
  if (!newName) return;
  const cat = categories.find(c => c.name === editingCategoryName);
  const oldName = editingCategoryName;
  cat.name = newName;
  cat.icon = newIcon || '📦';
  products.forEach(p => { if (p.category === oldName) p.category = newName; });
  if (currentCategory === oldName) currentCategory = newName;
  saveData('categories', categories);
  saveData('products', products);
  updateCategoryMenu();
  updateCategorySelects();
  displayCategoryList();
  renderAll();
  closeModal('edit-category-modal');
  showToast('Kategori güncellendi!', 'success');
}

async function deleteCategory(name) {
  if (currentUser?.role !== 'admin') return;
  if (!confirm(`${name} kategorisini silmek istediğinize emin misiniz?`)) return;
  products = products.filter(p => p.category !== name);
  categories = categories.filter(c => c.name !== name);
  if (currentCategory === name && categories.length) currentCategory = categories[0].name;
  saveData('categories', categories);
  saveData('products', products);
  updateCategoryMenu();
  updateCategorySelects();
  displayCategoryList();
  updateProductListDisplay();
  renderAll();
  showToast(`"${name}" silindi!`, 'success');
}

// ========== ÜRÜN YÖNETİMİ ==========
function updateProductListDisplay() {
  if (currentUser?.role !== 'admin') return;
  const c = document.getElementById('product-list-container');
  if (!c) return;
  c.innerHTML = '<h4>📋 Ürünler</h4>' + products.map(p => `
    <div class="product-admin-card">
      <div><strong>${p.name}</strong> (${p.category})</div>
      <div>
        <button class="btn-warning" data-edit="${p.id}">✏️</button>
        <button class="btn-danger" data-del="${p.id}">🗑️</button>
      </div>
      <div style="width:100%">
        ${p.variants.map(v => `
          <span class="variant-tag">
            ${v.size} - ${v.price}₺ (${v.stock})
            <button class="btn-warning" data-var-edit="${p.id}|${v.id}">✏️</button>
            <button class="btn-danger" data-var-del="${p.id}|${v.id}">🗑️</button>
          </span>
        `).join('')}
        <button class="add-variant" data-pid="${p.id}">+ Varyant</button>
      </div>
    </div>
  `).join('');
  c.querySelectorAll('[data-edit]').forEach(btn => { btn.onclick = () => openEditProductModal(parseInt(btn.dataset.edit)); });
  c.querySelectorAll('[data-del]').forEach(btn => { btn.onclick = () => deleteProduct(parseInt(btn.dataset.del)); });
  c.querySelectorAll('[data-var-edit]').forEach(btn => {
    const [pid, vid] = btn.dataset.varEdit.split('|');
    btn.onclick = () => editVariant(parseInt(pid), vid);
  });
  c.querySelectorAll('[data-var-del]').forEach(btn => {
    const [pid, vid] = btn.dataset.varDel.split('|');
    btn.onclick = () => deleteVariant(parseInt(pid), vid);
  });
  c.querySelectorAll('.add-variant').forEach(btn => { btn.onclick = () => addVariantToProduct(parseInt(btn.dataset.pid)); });
}

function updateProductSelects() {
  const s = document.getElementById('stock-product');
  if (s) s.innerHTML = products.flatMap(p => p.variants.map((v, i) => 
    `<option value="${p.id}-${i}">${p.name} (${v.size}) - ${v.stock} adet</option>`
  )).join('');
}

function openEditProductModal(id) {
  const p = products.find(p => p.id === id);
  if (!p) return;
  editingProductId = id;
  document.getElementById('edit-product-name').value = p.name;
  document.getElementById('edit-product-category').value = p.category;
  showModal('edit-product-modal');
}

async function saveProductEdit() {
  const newName = document.getElementById('edit-product-name').value.trim();
  const newCat = document.getElementById('edit-product-category').value;
  if (!newName) return;
  const p = products.find(p => p.id === editingProductId);
  p.name = newName;
  p.category = newCat;
  saveData('products', products);
  updateProductListDisplay();
  updateProductSelects();
  renderAll();
  closeModal('edit-product-modal');
  showToast('Ürün güncellendi!', 'success');
}

async function deleteProduct(id) {
  if (!confirm('Ürünü silmek istediğinize emin misiniz?')) return;
  products = products.filter(p => p.id !== id);
  saveData('products', products);
  updateProductListDisplay();
  updateProductSelects();
  renderAll();
  showToast('Ürün silindi!', 'success');
}

// ========== VARYANT İŞLEMLERİ ==========
function addVariantToProduct(id) {
  editingVariantProductId = id;
  editingVariantId = null;
  document.getElementById('modal-title').textContent = products.find(p => p.id === id).name + ' - Yeni Varyant';
  document.getElementById('variant-size').value = '';
  document.getElementById('variant-price').value = '';
  document.getElementById('variant-stock').value = '';
  document.getElementById('variant-barcode').value = '';
  showModal('variant-modal');
}

function editVariant(pid, vid) {
  editingVariantProductId = pid;
  editingVariantId = vid;
  const p = products.find(p => p.id === pid);
  const v = p.variants.find(v => v.id === vid);
  document.getElementById('modal-title').textContent = p.name + ' - Varyant Düzenle';
  document.getElementById('variant-size').value = v.size;
  document.getElementById('variant-price').value = v.price;
  document.getElementById('variant-stock').value = v.stock;
  document.getElementById('variant-barcode').value = v.barcode || '';
  showModal('variant-modal');
}

async function deleteVariant(pid, vid) {
  if (!confirm('Bu varyantı silmek istediğinize emin misiniz?')) return;
  const p = products.find(p => p.id === pid);
  p.variants = p.variants.filter(v => v.id !== vid);
  if (!p.variants.length) products = products.filter(p => p.id !== pid);
  saveData('products', products);
  updateProductListDisplay();
  updateProductSelects();
  renderAll();
  showToast('Varyant silindi!', 'success');
}

async function saveVariant() {
  const size = document.getElementById('variant-size').value.trim();
  const price = parseFloat(document.getElementById('variant-price').value);
  const stock = parseInt(document.getElementById('variant-stock').value);
  const barcode = document.getElementById('variant-barcode')?.value.trim() || '';
  
  if (!size || isNaN(price) || isNaN(stock)) { alert('Tüm alanları doldurun!'); return; }
  
  if (pendingNewProduct) {
    const newId = Math.max(...products.map(p => p.id), 0) + 1;
    products.push({
      id: newId,
      name: pendingNewProduct.name,
      category: pendingNewProduct.category,
      variants: [{ id: 'v' + Date.now(), size, price, stock, barcode }]
    });
    pendingNewProduct = null;
    document.getElementById('new-product-name').value = '';
    document.getElementById('new-product-category').value = '';
  } else if (editingVariantId) {
    const p = products.find(p => p.id === editingVariantProductId);
    const v = p.variants.find(v => v.id === editingVariantId);
    if (v) { v.size = size; v.price = price; v.stock = stock; v.barcode = barcode; }
    editingVariantProductId = null;
    editingVariantId = null;
  } else {
    const p = products.find(p => p.id === editingVariantProductId);
    p.variants.push({ id: 'v' + Date.now(), size, price, stock, barcode });
    editingVariantProductId = null;
  }
  
  saveData('products', products);
  closeModal('variant-modal');
  updateProductSelects();
  updateProductListDisplay();
  updateCategoryMenu();
  renderAll();
  showToast('Varyant kaydedildi!', 'success');
}

function showAddVariantModal() {
  const name = document.getElementById('new-product-name').value.trim();
  const cat = document.getElementById('new-product-category').value;
  if (!name || !cat) { alert('Ürün adı ve kategori seçin!'); return; }
  pendingNewProduct = { name, category: cat };
  document.getElementById('modal-title').textContent = name + ' - İlk Varyant';
  document.getElementById('variant-size').value = '';
  document.getElementById('variant-price').value = '';
  document.getElementById('variant-stock').value = '';
  document.getElementById('variant-barcode').value = '';
  showModal('variant-modal');
}

// ========== KASA İŞLEMLERİ ==========
function renderProducts() {
  const list = document.getElementById('product-list');
  if (!list) return;
  const filtered = products.filter(p => p.category === currentCategory);
  if (!filtered.length) { list.innerHTML = '<p style="text-align:center;color:#999;padding:20px;">Bu kategoride ürün yok</p>'; return; }
  list.innerHTML = filtered.flatMap(p => p.variants.map((v, i) => `
    <div class="product">
      <div class="product-info">
        <div class="product-name">${p.name}</div>
        <div class="product-details">${v.size} ${v.barcode ? '📊' + v.barcode : ''}</div>
        <div class="product-stock ${v.stock <= 5 ? 'stock-low' : ''}">Stok: ${v.stock}</div>
      </div>
      <div>
        <div class="product-price">${v.price} ₺</div>
        <button class="add-to-cart" data-pid="${p.id}" data-vidx="${i}" ${v.stock <= 0 ? 'disabled' : ''}>Ekle</button>
      </div>
    </div>
  `).join(''));
  document.querySelectorAll('.add-to-cart').forEach(btn => {
    btn.onclick = () => addToCart(parseInt(btn.dataset.pid), parseInt(btn.dataset.vidx));
  });
}

function addToCart(pid, vidx) {
  const p = products.find(p => p.id === pid);
  const v = p.variants[vidx];
  if (v.stock <= 0) { alert('Stok yok!'); return; }
  const existing = cart.find(i => i.productId === pid && i.variantIndex === vidx);
  if (existing) existing.qty++;
  else cart.push({ productId: pid, variantIndex: vidx, name: p.name, size: v.size, price: v.price, qty: 1 });
  v.stock--;
  saveData('products', products);
  renderAll();
}

function renderCart() {
  const list = document.getElementById('cart-list');
  if (!list) return;
  let total = 0;
  list.innerHTML = cart.map((item, idx) => {
    total += item.price * item.qty;
    return `<div class="cart-item">
      <div><strong>${item.name}</strong> (${item.size})<br>${item.price}₺ x ${item.qty} = ${item.price * item.qty}₺</div>
      <button class="remove-from-cart" data-idx="${idx}">🗑️</button>
    </div>`;
  }).join('');
  document.getElementById('total').textContent = total;
  document.querySelectorAll('.remove-from-cart').forEach(btn => {
    btn.onclick = () => removeFromCart(parseInt(btn.dataset.idx));
  });
}

function removeFromCart(idx) {
  const item = cart[idx];
  const p = products.find(p => p.id === item.productId);
  p.variants[item.variantIndex].stock += item.qty;
  cart.splice(idx, 1);
  saveData('products', products);
  renderAll();
}

function openPaymentModal() {
  if (!cart.length) { alert('Sepet boş!'); return; }
  const total = cart.reduce((s, i) => s + i.price * i.qty, 0);
  document.getElementById('modal-total').textContent = total;
  document.getElementById('payment-amount').value = total;
  document.getElementById('payment-note').value = '';
  showModal('payment-modal');
}

async function processPayment() {
  const total = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const paid = parseFloat(document.getElementById('payment-amount').value);
  const note = document.getElementById('payment-note').value.trim();
  if (!note) { alert('Açıklama zorunlu!'); return; }
  if (isNaN(paid) || paid < total) { alert('Geçersiz tutar!'); return; }
  const change = paid - total;
  kasa += total;
  toplamCiro += total;
  gunlukCiro += total;
  cart = [];
  saveData('kasa', { balance: kasa, total_income: toplamCiro, total_expense: toplamGider, daily_income: gunlukCiro, daily_expense: gunlukGider });
  saveData('products', products);
  closeModal('payment-modal');
  renderAll();
  alert(`Ödeme alındı!\nParaüstü: ${change}₺\n${note}`);
}

function openExpenseModal() {
  document.getElementById('expense-amount').value = '';
  document.getElementById('expense-note').value = '';
  showModal('expense-modal');
}

async function processExpense() {
  const amount = parseFloat(document.getElementById('expense-amount').value);
  const note = document.getElementById('expense-note').value.trim();
  if (!note) { alert('Açıklama zorunlu!'); return; }
  if (isNaN(amount) || amount <= 0) { alert('Geçerli tutar girin!'); return; }
  kasa -= amount;
  toplamGider += amount;
  gunlukGider += amount;
  saveData('kasa', { balance: kasa, total_income: toplamCiro, total_expense: toplamGider, daily_income: gunlukCiro, daily_expense: gunlukGider });
  closeModal('expense-modal');
  renderAll();
  alert(`Gider kaydedildi!\n${amount}₺\n${note}`);
}

// ========== ARAMA VE BARKOD ==========
let searchTimeout;

function setupSearchAndBarcode() {
  const searchInput = document.getElementById('searchProduct');
  const barcodeInput = document.getElementById('barcodeInput');
  
  if (searchInput) {
    searchInput.addEventListener('input', function() {
      clearTimeout(searchTimeout);
      searchTimeout = setTimeout(() => searchProducts(this.value), 300);
    });
  }
  
  if (barcodeInput) {
    document.getElementById('barcodeSearchBtn').onclick = () => searchByBarcode(barcodeInput.value.trim());
    barcodeInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') searchByBarcode(barcodeInput.value.trim());
    });
  }
}

function searchProducts(query) {
  const searchTerm = query.toLowerCase().trim();
  const list = document.getElementById('product-list');
  const resultCount = document.getElementById('searchResultCount');
  
  if (!list) return;
  
  if (!searchTerm) {
    renderProducts();
    if (resultCount) resultCount.textContent = '';
    return;
  }
  
  const results = [];
  products.forEach(p => {
    p.variants.forEach((v, i) => {
      if (p.name.toLowerCase().includes(searchTerm) ||
          p.category.toLowerCase().includes(searchTerm) ||
          (v.size && v.size.toLowerCase().includes(searchTerm)) ||
          (v.barcode && v.barcode.includes(searchTerm))) {
        results.push({ product: p, variant: v, variantIndex: i });
      }
    });
  });
  
  if (resultCount) resultCount.textContent = `(${results.length} sonuç)`;
  
  if (!results.length) {
    list.innerHTML = '<p style="text-align:center;color:#999;padding:20px;">🔍 Ürün bulunamadı</p>';
    return;
  }
  
  list.innerHTML = results.map(item => `
    <div class="product">
      <div class="product-info">
        <div class="product-name">${item.product.name} <span style="color:#667eea;font-size:0.8rem;">${item.product.category}</span></div>
        <div class="product-details">${item.variant.size} ${item.variant.barcode ? '📊' + item.variant.barcode : ''}</div>
        <div class="product-stock ${item.variant.stock <= 5 ? 'stock-low' : ''}">Stok: ${item.variant.stock}</div>
      </div>
      <div>
        <div class="product-price">${item.variant.price} ₺</div>
        <button class="add-to-cart" data-pid="${item.product.id}" data-vidx="${item.variantIndex}" ${item.variant.stock <= 0 ? 'disabled' : ''}>Ekle</button>
      </div>
    </div>
  `).join('');
  
  document.querySelectorAll('.add-to-cart').forEach(btn => {
    btn.onclick = () => addToCart(parseInt(btn.dataset.pid), parseInt(btn.dataset.vidx));
  });
}

function searchByBarcode(barcode) {
  if (!barcode) { showToast('Barkod girin!', 'warning'); return; }
  
  let found = false;
  for (const p of products) {
    for (let i = 0; i < p.variants.length; i++) {
      if (p.variants[i].barcode === barcode) {
        if (p.variants[i].stock <= 0) {
          showToast(`${p.name} stokta yok!`, 'error');
          return;
        }
        addToCart(p.id, i);
        document.getElementById('barcodeInput').value = '';
        document.getElementById('barcodeInput').focus();
        showToast(`${p.name} sepete eklendi! 📊`, 'success');
        found = true;
        return;
      }
    }
  }
  
  if (!found) {
    showToast(`Barkod bulunamadı: ${barcode}`, 'error');
    document.getElementById('barcodeInput').select();
  }
}

// ========== SAYIM EMİRLERİ ==========
async function openCountOrders() {
  const orders = loadData('count_orders', []);
  const pending = orders.filter(o => o.status === 'pending' && o.targetUser === currentUser.username);
  if (!pending.length) { showToast('Bekleyen sayım emri yok.', 'warning'); return; }
  currentCountOrder = pending[0];
  document.getElementById('pos-screen').style.display = 'none';
  document.getElementById('count-screen').style.display = 'block';
  document.getElementById('count-id').textContent = currentCountOrder.id;
  document.getElementById('count-products-list').innerHTML = currentCountOrder.items.map((item, idx) => `
    <div class="count-item">
      <div class="count-item-info">
        <div class="count-item-name">${item.productName}</div>
        <div class="count-item-size">${item.size}</div>
      </div>
      <div class="count-item-input">
        <input type="number" id="count-input-${idx}" placeholder="Sayı" value="${item.counted || ''}">
      </div>
    </div>
  `).join('');
}

async function submitCountOrder() {
  let error = false;
  currentCountOrder.items.forEach((item, idx) => {
    const val = parseInt(document.getElementById(`count-input-${idx}`).value);
    if (isNaN(val) || val < 0) { alert(`${item.productName} için geçerli sayı girin!`); error = true; }
    else item.counted = val;
  });
  if (error) return;
  currentCountOrder.status = 'completed';
  currentCountOrder.completedAt = new Date().toISOString();
  currentCountOrder.completedBy = currentUser.username;
  let orders = loadData('count_orders', []);
  const idx = orders.findIndex(o => o.id === currentCountOrder.id);
  if (idx !== -1) orders[idx] = currentCountOrder;
  saveData('count_orders', orders);
  document.getElementById('count-screen').style.display = 'none';
  document.getElementById('pos-screen').style.display = 'block';
  renderAll();
  showToast('Sayım tamamlandı!', 'success');
}

function backToPos() {
  document.getElementById('count-screen').style.display = 'none';
  document.getElementById('pos-screen').style.display = 'block';
  renderAll();
}

async function createCountOrder() {
  if (currentUser?.role !== 'admin') return;
  const target = document.getElementById('count-target-user').value;
  if (!target) { alert('Kasiyer seçin!'); return; }
  const items = [];
  products.forEach(p => {
    p.variants.forEach(v => {
      items.push({ productId: p.id, productName: p.name, size: v.size, theoreticalStock: v.stock, counted: null });
    });
  });
  const newOrder = {
    id: Date.now(),
    createdAt: new Date().toISOString(),
    createdBy: currentUser.username,
    targetUser: target,
    status: 'pending',
    items
  };
  let orders = loadData('count_orders', []);
  orders.push(newOrder);
  saveData('count_orders', orders);
  updateCountOrdersList();
  showToast('Sayım emri oluşturuldu!', 'success');
}

function updateCountOrdersList() {
  if (currentUser?.role !== 'admin') return;
  const container = document.getElementById('count-orders-list');
  if (!container) return;
  const orders = loadData('count_orders', []);
  if (!orders.length) { container.innerHTML = '<p>Sayım emri yok</p>'; return; }
  container.innerHTML = '<h4>📋 Sayım Emirleri</h4>' + orders.map(o => {
    let cls = '', txt = '';
    if (o.status === 'pending') { cls = 'count-status-pending'; txt = '⏳ Beklemede'; }
    else if (o.status === 'completed') { cls = 'count-status-completed'; txt = '✅ Tamamlandı'; }
    else { cls = 'count-status-approved'; txt = '✓ Onaylandı'; }
    return `<div class="count-card">
      <div><strong>#${o.id}</strong> <span class="${cls}">${txt}</span></div>
      <div><small>Kasiyer: ${o.targetUser}</small></div>
      <div>
        <button class="btn-warning" data-detail="${o.id}">📊 Detay</button>
        ${o.status === 'completed' ? `<button class="btn-success" data-approve="${o.id}">✅ Onayla</button>` : ''}
      </div>
    </div>`;
  }).join('');
  container.querySelectorAll('[data-detail]').forEach(btn => { btn.onclick = () => viewCountOrderDetail(parseInt(btn.dataset.detail)); });
  container.querySelectorAll('[data-approve]').forEach(btn => { btn.onclick = () => { selectedCountOrderId = parseInt(btn.dataset.approve); viewCountOrderDetail(selectedCountOrderId); }; });
}

async function viewCountOrderDetail(id) {
  const orders = loadData('count_orders', []);
  const order = orders.find(o => o.id === id);
  if (!order) return;
  selectedCountOrderId = id;
  document.getElementById('count-detail-content').innerHTML = `
    <p><strong>Kasiyer:</strong> ${order.targetUser}</p>
    <p><strong>Durum:</strong> ${order.status}</p>
    <table class="count-detail-table">
      <thead><tr><th>Ürün</th><th>Teorik Stok</th><th>Sayılan</th><th>Fark</th></tr></thead>
      <tbody>${order.items.map(item => `
        <tr>
          <td>${item.productName} (${item.size})</td>
          <td>${item.theoreticalStock}</td>
          <td>${item.counted !== null ? item.counted : '?'}</td>
          <td style="color:${item.counted !== null && item.counted !== item.theoreticalStock ? '#e74c3c' : '#27ae60'}">
            ${item.counted !== null ? (item.counted - item.theoreticalStock) : '-'}
          </td>
        </tr>
      `).join('')}</tbody>
    </table>
  `;
  showModal('count-detail-modal');
}

async function approveCountOrder() {
  let orders = loadData('count_orders', []);
  const order = orders.find(o => o.id === selectedCountOrderId);
  if (!order || order.status !== 'completed') { closeModal('count-detail-modal'); return; }
  order.items.forEach(item => {
    if (item.counted !== null) {
      const p = products.find(p => p.id === item.productId);
      if (p) {
        const v = p.variants.find(v => v.size === item.size);
        if (v) v.stock = item.counted;
      }
    }
  });
  order.status = 'approved';
  const idx = orders.findIndex(o => o.id === selectedCountOrderId);
  if (idx !== -1) orders[idx] = order;
  saveData('count_orders', orders);
  saveData('products', products);
  updateCountOrdersList();
  updateProductSelects();
  updateProductListDisplay();
  renderAll();
  closeModal('count-detail-modal');
  showToast('Sayım onaylandı!', 'success');
}

async function rejectCountOrder() {
  let orders = loadData('count_orders', []);
  const order = orders.find(o => o.id === selectedCountOrderId);
  if (!order) { closeModal('count-detail-modal'); return; }
  order.status = 'pending';
  order.items.forEach(item => item.counted = null);
  const idx = orders.findIndex(o => o.id === selectedCountOrderId);
  if (idx !== -1) orders[idx] = order;
  saveData('count_orders', orders);
  updateCountOrdersList();
  closeModal('count-detail-modal');
  showToast('Sayım reddedildi!', 'warning');
}

// ========== STOK ==========
async function secureAddStock() {
  if (currentUser?.role !== 'admin') return;
  const pass = prompt('Stok ekleme şifresi:');
  if (pass !== '1234') { alert('Hatalı şifre!'); return; }
  const val = document.getElementById('stock-product').value;
  const amount = parseInt(document.getElementById('stock-amount').value);
  if (!val || !amount) { alert('Ürün ve miktar seçin!'); return; }
  const [id, idx] = val.split('-').map(Number);
  const p = products.find(p => p.id === id);
  p.variants[idx].stock += amount;
  saveData('products', products);
  renderAll();
  updateProductSelects();
  updateProductListDisplay();
  document.getElementById('stock-amount').value = '';
  showToast(`${p.name} stok +${amount}`, 'success');
}

// ========== KULLANICI YÖNETİMİ ==========
function updateUserList() {
  if (currentUser?.role !== 'admin') return;
  const users = loadData('users', DEFAULT_USERS);
  const container = document.getElementById('user-list-container');
  if (!container) return;
  
  const targetSelect = document.getElementById('count-target-user');
  if (targetSelect) {
    targetSelect.innerHTML = '<option value="">Kasiyer Seçin</option>' +
      users.filter(u => u.role === 'user').map(u => `<option value="${u.username}">👤 ${u.username}</option>`).join('');
  }
  
  container.innerHTML = '<h4>📋 Kullanıcılar</h4>' + users.map(user => `
    <div class="user-card">
      <div>
        <strong>${user.username}</strong>
        <span class="${user.role === 'admin' ? 'user-role-admin' : 'user-role-user'}">
          ${user.role === 'admin' ? '👑 Admin' : '👤 Kasiyer'}
        </span>
      </div>
      <div>
        <button class="btn-warning" data-change="${user.username}">🔑</button>
        ${user.username !== currentUser.username ? `<button class="btn-danger" data-del="${user.username}">🗑️</button>` : ''}
      </div>
    </div>
  `).join('');
  
  container.querySelectorAll('[data-change]').forEach(btn => { btn.onclick = () => changeUserPassword(btn.dataset.change); });
  container.querySelectorAll('[data-del]').forEach(btn => { btn.onclick = () => deleteUser(btn.dataset.del); });
}

async function addUser() {
  const username = document.getElementById('new-username').value.trim();
  const password = document.getElementById('new-user-password').value;
  const role = document.getElementById('new-user-role').value;
  if (!username || !password) { alert('Tüm alanları doldurun!'); return; }
  const users = loadData('users', DEFAULT_USERS);
  if (users.find(u => u.username === username)) { alert('Bu kullanıcı zaten var!'); return; }
  users.push({ username, password, role });
  saveData('users', users);
  document.getElementById('new-username').value = '';
  document.getElementById('new-user-password').value = '';
  updateUserList();
  showToast(`${username} eklendi!`, 'success');
}

async function changeUserPassword(username) {
  const newPass = prompt(`"${username}" için yeni şifre:`);
  if (!newPass) return;
  const users = loadData('users', DEFAULT_USERS);
  const user = users.find(u => u.username === username);
  if (user) user.password = newPass;
  saveData('users', users);
  updateUserList();
  showToast('Şifre güncellendi!', 'success');
}

async function deleteUser(username) {
  if (!confirm(`${username} silinsin mi?`)) return;
  const users = loadData('users', DEFAULT_USERS);
  saveData('users', users.filter(u => u.username !== username));
  updateUserList();
  showToast(`${username} silindi!`, 'success');
}

// ========== ADMIN ==========
function openAdmin() {
  if (currentUser?.role !== 'admin') return;
  document.getElementById('pos-screen').style.display = 'none';
  document.getElementById('admin-screen').style.display = 'block';
  updateCategorySelects();
  displayCategoryList();
  updateProductListDisplay();
  updateProductSelects();
  updateAdminStats();
  updateUserList();
  updateCountOrdersList();
}

function closeAdmin() {
  document.getElementById('admin-screen').style.display = 'none';
  document.getElementById('pos-screen').style.display = 'block';
  renderAll();
}

function updateAdminStats() {
  document.getElementById('admin-kasa').textContent = kasa.toFixed(2) + ' ₺';
  document.getElementById('admin-ciro').textContent = toplamCiro.toFixed(2) + ' ₺';
  document.getElementById('admin-gider').textContent = toplamGider.toFixed(2) + ' ₺';
}

function showDailyReport() {
  const net = gunlukCiro - gunlukGider;
  alert(`📊 GÜNLÜK RAPOR\n━━━━━━━━━━━━\n📈 Ciro: ${gunlukCiro.toFixed(2)}₺\n📉 Gider: ${gunlukGider.toFixed(2)}₺\n${net >= 0 ? '🟢 KAR' : '🔴 ZARAR'}: ${Math.abs(net).toFixed(2)}₺\n━━━━━━━━━━━━\n💰 Kasa: ${kasa.toFixed(2)}₺`);
}

async function resetKasa() {
  if (currentUser?.role !== 'admin') return;
  if (prompt('Şifre:') !== '1234') { alert('Hatalı!'); return; }
  if (!confirm('Gün sonu yapılsın mı?\nKasa, günlük ciro ve gider sıfırlanır.')) return;
  kasa = 0; toplamCiro = 0; toplamGider = 0; gunlukCiro = 0; gunlukGider = 0;
  saveData('kasa', { balance: 0, total_income: 0, total_expense: 0, daily_income: 0, daily_expense: 0 });
  renderAll();
  updateAdminStats();
  showToast('Gün sonu yapıldı!', 'success');
}

async function resetToDefault() {
  if (currentUser?.role !== 'admin') return;
  if (prompt('Şifre:') !== '1234') { alert('Hatalı!'); return; }
  if (!confirm('TÜM VERİLER SİLİNECEK! Emin misiniz?')) return;
  products = JSON.parse(JSON.stringify(DEFAULT_PRODUCTS));
  categories = JSON.parse(JSON.stringify(DEFAULT_CATEGORIES));
  kasa = 0; toplamCiro = 0; toplamGider = 0; gunlukCiro = 0; gunlukGider = 0;
  cart = [];
  currentCategory = 'alkol';
  saveData('products', products);
  saveData('categories', categories);
  saveData('kasa', { balance: 0, total_income: 0, total_expense: 0, daily_income: 0, daily_expense: 0 });
  saveData('count_orders', []);
  saveData('users', DEFAULT_USERS);
  updateCategoryMenu();
  updateCategorySelects();
  displayCategoryList();
  updateProductListDisplay();
  updateProductSelects();
  renderAll();
  updateUserList();
  updateCountOrdersList();
  closeAdmin();
  showToast('Sıfırlandı!', 'success');
}

function renderAll() {
  renderProducts();
  renderCart();
  document.getElementById('kasa').textContent = kasa.toFixed(2);
  document.getElementById('today-ciro').textContent = gunlukCiro.toFixed(2);
  document.getElementById('today-gider').textContent = gunlukGider.toFixed(2);
}

// ========== EVENT LISTENERS ==========
document.addEventListener('DOMContentLoaded', async () => {
  console.log('🚀 MarketPOS 1.1 başlatılıyor...');
  
  await initFirebase();
  setupSearchAndBarcode();
  
  document.getElementById('loginBtn').onclick = login;
  document.getElementById('logoutBtn').onclick = logout;
  document.getElementById('adminPanelBtn').onclick = openAdmin;
  document.getElementById('closeAdminBtn').onclick = closeAdmin;
  document.getElementById('resetDefaultBtn').onclick = resetToDefault;
  document.getElementById('paymentBtn').onclick = openPaymentModal;
  document.getElementById('expenseBtn').onclick = openExpenseModal;
  document.getElementById('countOrderBtn').onclick = openCountOrders;
  document.getElementById('backToPosBtn').onclick = backToPos;
  document.getElementById('submitCountBtn').onclick = submitCountOrder;
  document.getElementById('cancelCountBtn').onclick = backToPos;
  document.getElementById('addUserBtn').onclick = addUser;
  document.getElementById('createCountBtn').onclick = createCountOrder;
  document.getElementById('dailyReportBtn').onclick = showDailyReport;
  document.getElementById('resetKasaBtn').onclick = resetKasa;
  document.getElementById('addCategoryBtn').onclick = addCategory;
  document.getElementById('createProductBtn').onclick = showAddVariantModal;
  document.getElementById('addStockBtn').onclick = secureAddStock;
  document.getElementById('paymentConfirmBtn').onclick = processPayment;
  document.getElementById('paymentCloseBtn').onclick = () => closeModal('payment-modal');
  document.getElementById('expenseConfirmBtn').onclick = processExpense;
  document.getElementById('expenseCloseBtn').onclick = () => closeModal('expense-modal');
  document.getElementById('saveCategoryBtn').onclick = saveCategoryEdit;
  document.getElementById('cancelCategoryBtn').onclick = () => closeModal('edit-category-modal');
  document.getElementById('saveProductBtn').onclick = saveProductEdit;
  document.getElementById('cancelProductBtn').onclick = () => closeModal('edit-product-modal');
  document.getElementById('saveVariantBtn').onclick = saveVariant;
  document.getElementById('cancelVariantBtn').onclick = () => closeModal('variant-modal');
  document.getElementById('approveCountBtn').onclick = approveCountOrder;
  document.getElementById('rejectCountBtn').onclick = rejectCountOrder;
  document.getElementById('closeDetailBtn').onclick = () => closeModal('count-detail-modal');
  
  document.getElementById('dailyReportBtn').onclick = showDailyReport;
  document.getElementById('resetKasaBtn').onclick = resetKasa
  document.getElementById('login-username').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') document.getElementById('login-password').focus();
  });
  document.getElementById('login-password').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') login();
  });

  document.getElementById('login-screen').style.display = 'flex';
  document.getElementById('pos-screen').style.display = 'none';
  document.getElementById('admin-screen').style.display = 'none';
  document.getElementById('count-screen').style.display = 'none';
  
  console.log('✅ MarketPOS 1.1 hazır!');
});