/**
 * Main Application Controller (GROSIR BERKAH ABADI)
 * Handles Tab Navigation, Authentication (Role Switcher with Google OAuth & Password Security),
 * Store Settings, Modals, Toasts, and Initialization
 */

const App = {
  currentTab: "shop", // Default tab is "shop"

    init: function() {
    this.updateHeaderUI();
    this.bindGlobalEvents();

    // Check remembered session (Requirement 9)
    if (!Storage.hasActiveSession()) {
      this.showWelcomeLoginScreen();
    } else {
      const sess = Storage.getSession();
      Storage.setRole(sess.role);
      this.hideWelcomeLoginScreen();
      this.updateHeaderUI();
      this.switchTab("shop");
    }

    // Inisialisasi Supabase Realtime & Sinkronisasi Cloud
    if (typeof Storage !== 'undefined' && Storage.initSupabase) {
      try {
        Storage.initSupabase();
        if (Storage.isSupabaseConfigured()) {
          Storage.fetchFromCloud().then(() => {
            this.updateHeaderUI();
            if (this.currentTab === "shop" && typeof Shop !== 'undefined') Shop.render();
            else if (this.currentTab === "tracking" && typeof Orders !== 'undefined') Orders.renderTrackingPanel();
          }).catch(err => console.warn("Supabase initial cloud fetch:", err));
        }
      } catch (e) {
        console.warn("Storage initSupabase error:", e);
      }
    }
  },


  // WELCOME LOGIN SCREEN CONTROLLERS (REQUIREMENT 9)
  showWelcomeLoginScreen: function() {
    const el = document.getElementById("welcome-login-screen");
    if (el) {
      el.classList.remove("hidden");
    }
  },

  hideWelcomeLoginScreen: function() {
    const el = document.getElementById("welcome-login-screen");
    if (el) {
      el.classList.add("hidden");
    }
  },

  handleCustomerQuickLogin: function() {
    Storage.setSession("customer", { name: "Pelanggan Grosir UMKM", type: "guest" });
    Storage.setRole("customer");
    this.hideWelcomeLoginScreen();
    this.updateHeaderUI();
    this.switchTab("shop");
    this.showToast("Selamat datang di Katalog Produk Digital TIMELESS.GO X ABADI GROSIR!", "success");
  },

  bindGlobalEvents: function() {
    // Close modal on escape
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        const modals = document.querySelectorAll(".modal-backdrop");
        if (modals.length > 0) {
          modals[modals.length - 1].remove();
        }
      }
    });

    // Request notification permission on first user interaction
    if (typeof document !== "undefined") {
      document.addEventListener("click", () => {
        this.requestNotificationPermission();
      }, { once: true });
    }

    // Cross-Tab & Cross-Device Notification Listener via BroadcastChannel
    if (typeof BroadcastChannel !== "undefined") {
      try {
        if (!this._orderBroadcastChannel) {
          this._orderBroadcastChannel = new BroadcastChannel("gba_admin_order_channel");
          this._orderBroadcastChannel.onmessage = (event) => {
            if (event.data && event.data.type === "NEW_ORDER" && event.data.order) {
              this.handleIncomingAdminOrderNotification(event.data.order);
            }
          };
        }
      } catch (e) {
        console.warn("BroadcastChannel error:", e);
      }
    }

    // Cross-Tab Notification Listener via Storage Event
    if (typeof window !== "undefined") {
      window.addEventListener("storage", (e) => {
        if (e.key === "GBA_ADMIN_NEW_ORDER_ALERT" && e.newValue) {
          try {
            const alertObj = JSON.parse(e.newValue);
            if (alertObj && (alertObj.orderId || alertObj.id)) {
              this.handleIncomingAdminOrderNotification(alertObj);
            }
          } catch (err) {}
        }
      });
    }
  },

  // SWITCH NAVIGATION TABS
  // SWITCH NAVIGATION TABS
  switchTab: function(tabName) {
    const isEmployee = Storage.isEmployee();

    // Check if customer is trying to access protected tabs (only shop and tracking are public)
    if (!isEmployee && tabName !== "shop" && tabName !== "tracking") {
      this.openLoginModal(tabName);
      return;
    }

    this.currentTab = tabName;

    // Update active state in nav buttons
    const navButtons = document.querySelectorAll(".nav-tab-btn");
    navButtons.forEach(btn => {
      if (!btn || typeof btn.getAttribute !== 'function') return;
      const target = btn.getAttribute("data-tab");
      if (target === tabName) {
        if (btn.classList && typeof btn.classList.add === 'function') {
          btn.classList.add("bg-blue-600", "text-white", "shadow-sm");
          btn.classList.remove("text-slate-600", "hover:bg-slate-100", "bg-transparent");
        }
      } else {
        if (btn.classList && typeof btn.classList.remove === 'function') {
          btn.classList.remove("bg-blue-600", "text-white", "shadow-sm");
          btn.classList.add("text-slate-600", "hover:bg-slate-100");
        }
      }
    });

    // Hide all tab panels
    document.querySelectorAll(".tab-pane").forEach(pane => {
      if (pane && pane.classList && typeof pane.classList.add === 'function') {
        pane.classList.add("hidden");
      }
    });

    // Show target panel & initialize module
    const activePane = document.getElementById(`${tabName}-panel`);
    if (activePane && activePane.classList && typeof activePane.classList.remove === 'function') {
      activePane.classList.remove("hidden");
    }

    if (tabName === "shop") {
      Shop.render();
    } else if (tabName === "tracking") {
      Orders.renderTrackingPanel();
    } else if (tabName === "wms") {
      WMS.render();
    } else if (tabName === "docs") {
      Documents.render();
    } else if (tabName === "inventory") {
      Inventory.render();
    }

    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  },

  // UPDATE HEADER & ROLE BADGES
  updateHeaderUI: function() {
    const isEmployee = Storage.isEmployee();
    const data = Storage.getData();
    const profile = data.profile || {};

    // Update store branding
    const nameEls = document.querySelectorAll(".store-brand-name");
    nameEls.forEach(el => el.textContent = profile.name || "GROSIR BERKAH ABADI");

    const taglineEls = document.querySelectorAll(".store-brand-tagline");
    taglineEls.forEach(el => el.textContent = profile.tagline || "Pusat Grosir & Sembako");

    const logoImg = document.getElementById("header-logo-img");
    if (logoImg && profile.logoUrl) {
      logoImg.src = profile.logoUrl;
    }

    
    // Dynamic Tab 1 Label & Icon: "1. ONLINE SHOP" for Buyers vs "1. PRODUCT CATALOG" for Admins
    const tab1Btn = document.querySelector('.nav-tab-btn[data-tab="shop"]');
    if (tab1Btn) {
      if (isEmployee) {
        tab1Btn.innerHTML = `
          <i class="fa-solid fa-book-open text-sm"></i>
          <span>1. PRODUCT CATALOG</span>
          <span class="px-1.5 py-0.2 rounded text-[10px] bg-blue-100 text-blue-700 font-bold">Monitor Stok</span>
        `;
        tab1Btn.title = "Product Catalog (Read-Only Monitoring Stok untuk Admin)";
      } else {
        tab1Btn.innerHTML = `
          <i class="fa-solid fa-store text-sm"></i>
          <span>1. ONLINE SHOP</span>
          <span class="px-1.5 py-0.2 rounded text-[10px] bg-emerald-500/20 text-emerald-200 font-bold">Belanja Online</span>
        `;
        tab1Btn.title = "Online Shop (Beli hingga 250 Produk Grosir UMKM)";
      }
    }

    // Role & Customer Indicator elements
    const customerBadge = document.getElementById("customer-account-badge");
    const roleBadge = document.getElementById("current-role-badge");
    const roleActionBtn = document.getElementById("role-action-btn");
    const lockIcons = document.querySelectorAll(".tab-lock-icon");
    const navOrdersBtn = document.getElementById("nav-employee-orders-btn");
    const navOrderBadge = document.getElementById("nav-order-count-badge");
    const activeOrdersCount = (data.orders || []).filter(o => o.status !== "Selesai").length;

    if (isEmployee) {
      if (customerBadge) {
        customerBadge.innerHTML = '';
      }
      const googleAcc = Storage.getGoogleAccount();
      if (roleBadge) {
        roleBadge.innerHTML = `
          <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-900 border border-emerald-300">
            <img src="${googleAcc ? googleAcc.avatar : 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100'}" class="w-5 h-5 rounded-full object-cover border border-emerald-400" />
            <span class="flex items-center gap-1 font-bold">
              <i class="fa-brands fa-google text-red-500 text-[11px]"></i> ${googleAcc ? Util.escapeHtml(googleAcc.name) : 'Admin Toko'}
            </span>
            <span class="px-1.5 py-0.2 rounded text-[10px] bg-emerald-200 text-emerald-900 font-mono">Akses Penuh</span>
          </div>
        `;
      }
      if (roleActionBtn) {
        roleActionBtn.innerHTML = `
          <button onclick="App.logout()" class="px-3.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5">
            <i class="fa-solid fa-arrow-right-from-bracket"></i> Keluar (Mode Pelanggan)
          </button>
        `;
      }
      if (navOrdersBtn) {
        navOrdersBtn.classList.remove("hidden");
      }
      if (navOrderBadge) {
        navOrderBadge.textContent = activeOrdersCount;
      }
      // Hide lock icons
      lockIcons.forEach(icon => {
        if (icon && icon.classList && typeof icon.classList.add === 'function') {
          icon.classList.add("hidden");
        }
      });
    } else {
      const custAcc = Storage.getCustomerAccount();
      if (customerBadge) {
        if (custAcc && custAcc.googleEmail) {
          customerBadge.innerHTML = `
            <div class="flex items-center gap-1.5">
              <button 
                onclick="App.openCustomerProfileModal()" 
                class="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold bg-white text-slate-800 border border-slate-300 hover:border-blue-500 hover:bg-blue-50/50 shadow-xs transition"
                title="Profil Pembeli: ${Util.escapeHtml(custAcc.name)} (${Util.escapeHtml(custAcc.googleEmail)})"
              >
                <img src="${custAcc.avatar || 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100'}" class="w-5 h-5 rounded-full object-cover border border-blue-400" />
                <span class="max-w-[120px] sm:max-w-[160px] truncate flex items-center gap-1 font-semibold">
                  <i class="fa-brands fa-google text-red-500 text-[11px]"></i> ${Util.escapeHtml(custAcc.name)}
                </span>
                <span class="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 font-mono">Pembeli</span>
              </button>
              <button 
                onclick="App.logoutBuyer()" 
                class="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition" 
                title="Keluar dari akun pembeli ini"
              >
                <i class="fa-solid fa-arrow-right-from-bracket text-xs"></i>
              </button>
            </div>
          `;
        } else {
          customerBadge.innerHTML = `
            <button 
              onclick="App.openGoogleAuthModal('CUSTOMER_LOGIN')" 
              class="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 hover:border-blue-500 transition shadow-xs"
              title="Masuk dengan Akun Google untuk berbelanja (1 Akun per Perangkat)"
            >
              <svg class="w-3.5 h-3.5" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/></svg>
              <span>Login Google (Pembeli)</span>
            </button>
          `;
        }
      }

      if (roleBadge) {
        roleBadge.innerHTML = `
          <span class="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
            <i class="fa-solid fa-user text-blue-600"></i> Mode: Pelanggan
          </span>
        `;
      }
      if (roleActionBtn) {
        roleActionBtn.innerHTML = `
          <button onclick="App.openLoginModal()" class="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-sm transition flex items-center gap-1.5">
            <i class="fa-solid fa-key"></i> Login Admin
          </button>
        `;
      }
      if (navOrdersBtn) {
        navOrdersBtn.classList.add("hidden");
      }
      // Show lock icons
      lockIcons.forEach(icon => {
        if (icon && icon.classList && typeof icon.classList.remove === 'function') {
          icon.classList.remove("hidden");
        }
      });
    }

    // Perbarui indikator koneksi Cloud Supabase
    if (typeof Storage !== 'undefined' && Storage.updateSyncBadge) {
      Storage.updateSyncBadge();
    }

    // Perbarui lonceng notifikasi admin
    this.updateAdminNotificationBadge();
  },

  // ============================================================================
  // NOTIFIKASI OTOMATIS KE PERANGKAT ADMINISTRATOR ATAS PESANAN BARU PELANGGAN
  // ============================================================================
  requestNotificationPermission: function() {
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      try {
        Notification.requestPermission().then(perm => {
          console.log("Status izin notifikasi sistem:", perm);
        }).catch(() => {});
      } catch (e) {}
    }
  },

  notifyAdminOfNewOrder: function(order) {
    if (!order) return;

    // 1. Bunyikan Chime Audio di Perangkat Admin
    if (typeof Storage !== 'undefined' && Storage.playOrderChime) {
      Storage.playOrderChime();
    }

    // 2. Kirim Notifikasi Native Browser (Desktop / Mobile Push Notification)
    if (typeof Notification !== "undefined") {
      if (Notification.permission === "granted") {
        try {
          const notif = new Notification(`🔔 Pesanan Baru Masuk! #${order.id}`, {
            body: `Pembeli: ${order.customerName}\nTotal: ${Util.formatRupiah(order.totalAmount)}\nMetode: ${order.paymentMethod}\nAlamat: ${order.customerAddress}`,
            icon: "images/logo.jpg",
            tag: "new-order-" + order.id,
            requireInteraction: true
          });
          notif.onclick = () => {
            window.focus();
            if (this.switchTab) this.switchTab('tracking');
            if (typeof Orders !== 'undefined' && Orders.openRouteMapModal) {
              Orders.openRouteMapModal(order);
            }
          };
        } catch (err) {
          console.warn("Native Notification trigger error:", err);
        }
      } else if (Notification.permission !== "denied") {
        this.requestNotificationPermission();
      }
    }

    // 3. Broadcast Real-Time Antar-Tab / Antar-Jendela Browser
    try {
      if (typeof BroadcastChannel !== "undefined") {
        if (!this._orderBroadcastChannel) {
          this._orderBroadcastChannel = new BroadcastChannel("gba_admin_order_channel");
        }
        this._orderBroadcastChannel.postMessage({
          type: "NEW_ORDER",
          order: order,
          timestamp: Date.now()
        });
      }
      if (typeof localStorage !== "undefined") {
        localStorage.setItem("GBA_ADMIN_NEW_ORDER_ALERT", JSON.stringify({
          orderId: order.id,
          customerName: order.customerName,
          customerPhone: order.customerPhone || "-",
          customerAddress: order.customerAddress || "-",
          totalAmount: order.totalAmount,
          paymentMethod: order.paymentMethod,
          orderDate: order.orderDate || new Date().toISOString().replace('T', ' ').slice(0, 16),
          time: Date.now()
        }));
      }
    } catch (bcErr) {
      console.warn("Broadcast error:", bcErr);
    }

    // 4. Catat ke Antrean Notifikasi Admin di Database Lokal
    const data = Storage.getData();
    if (!data.adminNotifications) data.adminNotifications = [];
    const existingNotif = data.adminNotifications.find(n => n.orderId === order.id);
    if (!existingNotif) {
      data.adminNotifications.unshift({
        id: "NOTIF-" + Date.now().toString().slice(-6),
        orderId: order.id,
        customerName: order.customerName,
        customerPhone: order.customerPhone || "-",
        customerAddress: order.customerAddress || "-",
        totalAmount: order.totalAmount,
        paymentMethod: order.paymentMethod,
        date: order.orderDate || new Date().toISOString().replace('T', ' ').slice(0, 16),
        itemsCount: (order.items || []).length,
        read: false
      });
      Storage.saveData(data);
    }

    // 5. Tampilkan Notifikasi Visual di Layar Admin
    this.updateAdminNotificationBadge();
    const isEmployee = Storage.isEmployee();
    if (isEmployee) {
      this.showToast(`🔔 [NOTIFIKASI ADMIN] Pesanan #${order.id} diterima dari ${order.customerName} senilai ${Util.formatRupiah(order.totalAmount)}!`, "success", 7000);
    }
  },

  handleIncomingAdminOrderNotification: function(order) {
    if (!order || (!order.id && !order.orderId)) return;
    const orderId = order.id || order.orderId;

    // Pastikan tidak menduplikasi notifikasi jika sudah pernah diproses di session ini
    if (this._lastNotifiedOrderId === orderId) return;
    this._lastNotifiedOrderId = orderId;

    // Bunyikan chime & kirim push notifikasi jika perangkat admin
    if (typeof Storage !== 'undefined' && Storage.playOrderChime) {
      Storage.playOrderChime();
    }

    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      try {
        new Notification(`🔔 Pesanan Baru Masuk! #${orderId}`, {
          body: `Pembeli: ${order.customerName}\nTotal: ${Util.formatRupiah(order.totalAmount)}\nAlamat: ${order.customerAddress || '-'}`,
          icon: "images/logo.jpg",
          tag: "incoming-order-" + orderId
        });
      } catch (e) {}
    }

    // Simpan ke antrean notifikasi admin
    const data = Storage.getData();
    if (!data.adminNotifications) data.adminNotifications = [];
    if (!data.adminNotifications.some(n => n.orderId === orderId)) {
      data.adminNotifications.unshift({
        id: "NOTIF-" + Date.now().toString().slice(-6),
        orderId: orderId,
        customerName: order.customerName,
        customerPhone: order.customerPhone || "-",
        customerAddress: order.customerAddress || "-",
        totalAmount: order.totalAmount,
        paymentMethod: order.paymentMethod || "Transfer / COD",
        date: order.orderDate || new Date().toISOString().replace('T', ' ').slice(0, 16),
        itemsCount: (order.items || []).length,
        read: false
      });
      Storage.saveData(data);
    }

    this.updateAdminNotificationBadge();
    if (Storage.isEmployee()) {
      this.showToast(`🔔 [PESANAN BARU MASUK] #${orderId} dari ${order.customerName}!`, "success", 8000);
      Storage._cachedData = null;
      if (this.currentTab === 'shop' && typeof Shop !== 'undefined') Shop.render();
      if (this.currentTab === 'wms' && typeof WMS !== 'undefined') WMS.render();
      if (this.currentTab === 'orders' && typeof Orders !== 'undefined') Orders.render();
      if (this.currentTab === 'tracking' && typeof Orders !== 'undefined') Orders.renderTrackingPanel();
      if (this.currentTab === 'docs' && typeof Documents !== 'undefined') Documents.render();
    }
  },

  updateAdminNotificationBadge: function() {
    const container = document.getElementById("admin-notif-bell-container");
    if (!container) return;

    const isEmployee = Storage.isEmployee();
    if (!isEmployee) {
      container.classList.add("hidden");
      return;
    }

    const data = Storage.getData();
    const unreadCount = (data.adminNotifications || []).filter(n => !n.read).length;

    container.classList.remove("hidden");
    container.innerHTML = `
      <button 
        onclick="App.openAdminNotificationsModal()" 
        class="relative p-2 text-slate-600 hover:text-blue-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
        title="Pusat Notifikasi Pesanan Masuk (Admin)"
      >
        <i class="fa-solid fa-bell text-lg ${unreadCount > 0 ? 'text-amber-500 animate-bounce' : 'text-slate-600'}"></i>
        ${unreadCount > 0 ? `
          <span id="admin-notif-count-badge" class="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 bg-rose-600 text-white rounded-full text-[10px] font-black flex items-center justify-center animate-pulse shadow-sm border-2 border-white">
            ${unreadCount > 9 ? '9+' : unreadCount}
          </span>
        ` : ''}
      </button>
    `;
  },

  openAdminNotificationsModal: function() {
    const data = Storage.getData();
    const notifs = data.adminNotifications || [];
    const unreadCount = notifs.filter(n => !n.read).length;

    const modalHtml = `
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop" id="admin-notif-modal">
        <div class="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden modal-content-scale max-h-[92vh] flex flex-col">
          <div class="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
            <div class="flex items-center gap-2.5">
              <div class="w-8 h-8 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center text-sm font-bold">
                <i class="fa-solid fa-bell"></i>
              </div>
              <div>
                <h3 class="text-base font-bold">Notifikasi Pesanan Masuk Pelanggan</h3>
                <p class="text-xs text-slate-400">Peringatan otomatis real-time ke perangkat administrator saat pembeli berbelanja</p>
              </div>
            </div>
            <button onclick="App.closeModal('admin-notif-modal')" class="text-white/80 hover:text-white text-lg">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>

          <div class="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
            <span class="font-bold text-slate-700">
              Total ${notifs.length} Notifikasi (${unreadCount} Belum Dibaca)
            </span>
            ${unreadCount > 0 ? `
              <button onclick="App.markAllNotificationsRead()" class="text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1">
                <i class="fa-solid fa-check-double"></i> Tandai Semua Terbaca
              </button>
            ` : ''}
          </div>

          <div class="p-6 overflow-y-auto space-y-3 flex-1 divide-y divide-slate-100">
            ${notifs.length === 0 ? `
              <div class="text-center py-12 text-slate-400 space-y-2">
                <i class="fa-solid fa-bell-slash text-4xl text-slate-300"></i>
                <p class="text-sm font-semibold">Belum ada notifikasi pesanan baru.</p>
                <p class="text-xs text-slate-400">Setiap ada pelanggan yang melakukan checkout di Online Shop, notifikasi akan langsung muncul di sini.</p>
              </div>
            ` : notifs.map(n => `
              <div class="pt-3 first:pt-0 ${n.read ? 'opacity-85' : 'bg-blue-50/40 p-3 rounded-xl border border-blue-200'}">
                <div class="flex items-start justify-between gap-3">
                  <div class="space-y-1 min-w-0">
                    <div class="flex items-center gap-2">
                      <span class="font-mono font-bold text-xs text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">${n.orderId}</span>
                      <span class="text-[11px] text-slate-400">${n.date}</span>
                      ${!n.read ? '<span class="px-1.5 py-0.2 rounded text-[9px] font-black bg-rose-500 text-white uppercase">Baru</span>' : ''}
                    </div>
                    <h4 class="font-bold text-sm text-slate-900">${Util.escapeHtml(n.customerName)}</h4>
                    <p class="text-xs text-slate-600 flex items-center gap-1">
                      <i class="fa-solid fa-location-dot text-rose-500 text-[10px]"></i> ${Util.escapeHtml(n.customerAddress)}
                    </p>
                    <p class="text-xs text-slate-500">
                      Total Belanja: <strong class="text-emerald-700 font-mono">${Util.formatRupiah(n.totalAmount)}</strong> • Metode: <span class="font-semibold text-slate-700">${n.paymentMethod}</span>
                    </p>
                  </div>
                  <div class="flex flex-col gap-1.5 flex-shrink-0">
                    <button 
                      onclick="App.closeModal('admin-notif-modal'); Shop.directEmployeeProcess('${n.orderId}');" 
                      class="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-xs flex items-center gap-1"
                    >
                      <i class="fa-solid fa-clipboard-check"></i> Proses
                    </button>
                    <button 
                      onclick="App.closeModal('admin-notif-modal'); Documents.previewInvoice('${n.orderId}');" 
                      class="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1 border border-slate-300"
                    >
                      <i class="fa-solid fa-print"></i> Nota
                    </button>
                  </div>
                </div>
              </div>
            `).join('')}
          </div>

          <div class="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
            <button type="button" onclick="App.requestNotificationPermission()" class="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1">
              <i class="fa-solid fa-gear"></i> Izin Notifikasi Web
            </button>
            <button type="button" onclick="App.closeModal('admin-notif-modal')" class="px-4 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-bold">
              Tutup
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
  },

  markAllNotificationsRead: function() {
    const data = Storage.getData();
    if (data.adminNotifications) {
      data.adminNotifications.forEach(n => n.read = true);
      Storage.saveData(data);
    }
    this.updateAdminNotificationBadge();
    this.closeModal('admin-notif-modal');
    this.openAdminNotificationsModal();
    this.showToast("Semua notifikasi ditandai telah dibaca.", "info");
  },

  // LOGIN MODAL (GOOGLE AUTH + PASSWORD T1MELESS, PASSWORD NEVER SHOWN)
  openLoginModal: function(intendedTab = null) {
    const googleAcc = Storage.getGoogleAccount();
    const modalHtml = `
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop" id="auth-login-modal">
        <div class="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden modal-content-scale">
          <div class="px-6 py-4 bg-gradient-to-r from-blue-700 to-indigo-800 text-white flex items-center justify-between">
            <h3 class="text-base font-bold flex items-center gap-2">
              <i class="fa-solid fa-shield-halved text-amber-400"></i> Autentikasi Admin Toko
            </h3>
            <button onclick="App.closeModal('auth-login-modal')" class="text-white/80 hover:text-white text-lg">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>

          <form onsubmit="App.handleLogin(event, '${intendedTab || ''}')" class="p-6 space-y-4">
            <div class="text-center mb-1">
              <div class="w-14 h-14 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center text-2xl mx-auto mb-2 border border-blue-200 shadow-xs">
                <i class="fa-solid fa-user-lock"></i>
              </div>
              <h4 class="font-bold text-slate-800 text-base">Akses Khusus Admin & Staff</h4>
              <p class="text-xs text-slate-500 mt-0.5">
                Masuk dengan akun Google terdaftar dan masukkan password keamanan admin untuk membuka akses penuh manajemen toko.
              </p>
            </div>

            <!-- STEP 1: GOOGLE ACCOUNT (REQUIRED) -->
            <div class="rounded-xl border p-3.5 ${googleAcc ? 'bg-emerald-50/70 border-emerald-300' : 'bg-slate-50 border-slate-200'}">
              <div class="flex items-center justify-between mb-2">
                <label class="block text-xs font-bold uppercase text-slate-700 flex items-center gap-1.5">
                  <i class="fa-brands fa-google text-red-500"></i> 1. Akun Google Admin *
                </label>
                ${googleAcc ? `
                  <span class="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full flex items-center gap-1">
                    <i class="fa-solid fa-circle-check text-emerald-600"></i> Terverifikasi
                  </span>
                ` : `
                  <span class="text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                    Wajib Terhubung
                  </span>
                `}
              </div>

              ${googleAcc ? `
                <div class="flex items-center justify-between gap-3 bg-white p-2.5 rounded-lg border border-emerald-200 shadow-xs">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <img src="${googleAcc.avatar}" class="w-9 h-9 rounded-full object-cover border border-emerald-300 flex-shrink-0" />
                    <div class="min-w-0">
                      <p class="text-xs font-bold text-slate-900 truncate">${Util.escapeHtml(googleAcc.name)}</p>
                      <p class="text-[11px] text-slate-500 font-mono truncate">${Util.escapeHtml(googleAcc.email)}</p>
                    </div>
                  </div>
                  <button 
                    type="button" 
                    onclick="App.openGoogleAuthModal('${intendedTab || ''}')" 
                    class="text-xs text-blue-600 hover:text-blue-800 font-bold whitespace-nowrap px-2 py-1 bg-blue-50 hover:bg-blue-100 rounded-lg transition"
                  >
                    Ganti Akun
                  </button>
                </div>
              ` : `
                <button 
                  type="button" 
                  onclick="App.openGoogleAuthModal('${intendedTab || ''}')" 
                  class="w-full py-2.5 px-4 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl font-bold text-xs shadow-xs transition flex items-center justify-center gap-2.5 group"
                >
                  <svg class="w-4 h-4 group-hover:scale-110 transition" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/></svg>
                  <span>Daftar atau Login dengan Akun Google</span>
                </button>
              `}
            </div>

            <!-- STEP 2: PASSWORD KEAMANAN (NO PLAIN TEXT PASSWORD DISPLAYED) -->
            <div>
              <label class="block text-xs font-bold uppercase text-slate-700 mb-1.5 flex items-center gap-1.5">
                <i class="fa-solid fa-key text-blue-600"></i> 2. Password Keamanan Admin *
              </label>
              <div class="relative">
                <input 
                  type="password" 
                  id="login-password-input" 
                  required 
                  placeholder="Masukkan Password Keamanan Admin..." 
                  class="w-full text-sm px-3.5 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none pr-10 font-mono tracking-wider"
                />
                <button type="button" onclick="App.togglePasswordVisibility()" class="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600">
                  <i class="fa-solid fa-eye" id="pwd-eye-icon"></i>
                </button>
              </div>
            </div>

            <div class="pt-2 flex items-center justify-end gap-2">
              <button type="button" onclick="App.closeModal('auth-login-modal')" class="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl font-medium">
                Batal
              </button>
              <button type="submit" class="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-sm shadow-md transition flex items-center gap-2">
                <i class="fa-solid fa-shield-halved"></i> Verifikasi & Masuk
              </button>
            </div>
          </form>
        </div>
      </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalHtml);
    setTimeout(() => {
      document.getElementById('login-password-input')?.focus();
    }, 100);
  },

  togglePasswordVisibility: function() {
    const input = document.getElementById("login-password-input");
    const icon = document.getElementById("pwd-eye-icon");
    if (!input) return;
    if (input.type === "password") {
      input.type = "text";
      icon.className = "fa-solid fa-eye-slash";
    } else {
      input.type = "password";
      icon.className = "fa-solid fa-eye";
    }
  },

  handleLogin: function(event, targetTab) {
    event.preventDefault();
    const input = document.getElementById("login-password-input");
    const entered = input ? input.value.trim() : "";

    // 1. Enforce Google Account requirement
    if (!Storage.isGoogleConnected()) {
      this.showToast("Wajib mendaftar atau login dengan Akun Google terlebih dahulu!", "warning");
      this.openGoogleAuthModal(targetTab);
      return;
    }

    // 2. Enforce Password T1MELESS requirement without revealing it
    if (Storage.checkPassword(entered)) {
      const acc = Storage.getGoogleAccount() || { name: 'Admin Toko', email: 'admin@toko.com' };
      Storage.setSession("admin", acc);
      Storage.setRole("admin");
      this.closeModal("auth-login-modal");
      this.hideWelcomeLoginScreen();
      this.updateHeaderUI();
      this.showToast(`Autentikasi Admin Berhasil! Selamat bekerja, ${acc.name}.`, "success");

      if (targetTab && targetTab.startsWith("PROCESS_ORDER_")) {
        const orderId = targetTab.replace("PROCESS_ORDER_", "");
        this.switchTab("tracking");
        setTimeout(() => Orders.openProcessOrderModal(orderId), 250);
      } else if (targetTab && targetTab !== "null" && targetTab !== "" && targetTab !== "CUSTOMER_LOGIN") {
        this.switchTab(targetTab);
      } else {
        this.switchTab(this.currentTab || "shop");
      }
    } else {
      this.showToast("Password keamanan admin tidak sesuai! Akses ditolak.", "error");
      if (input) {
        input.value = "";
        input.focus();
      }
    }
  },

  // GOOGLE AUTH MODAL (SELECTION & REGISTRATION FOR BUYERS & ADMINS)
  openGoogleAuthModal: function(targetTab = null, errorNotice = null) {
    const isBuyer = (targetTab === 'CUSTOMER_LOGIN');
    const defaultAccounts = isBuyer ? Storage.DEFAULT_CUSTOMER_ACCOUNTS : Storage.DEFAULT_GOOGLE_ACCOUNTS;
    const currentBuyer = Storage.getCustomerAccount();

    const modalHtml = `
      <div class="fixed inset-0 z-[60] flex items-center justify-center p-4 modal-backdrop" id="google-auth-modal">
        <div class="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden modal-content-scale">
          <!-- Google Header -->
          <div class="p-6 border-b border-slate-100 flex flex-col items-center text-center">
            <svg class="w-10 h-10 mb-2" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/></svg>
            <h3 class="text-base font-bold text-slate-800">
              ${isBuyer ? 'Login Pembeli dengan Google' : 'Autentikasi Akun Google Admin'}
            </h3>
            <p class="text-xs text-slate-500 mt-1">
              ${isBuyer 
                ? 'Masuk dengan Akun Google Anda untuk memesan barang. Dibatasi 1 akun pembeli aktif per perangkat.' 
                : 'Masuk dengan Akun Google admin, lalu masukkan password keamanan admin.'}
            </p>
            ${isBuyer && currentBuyer ? `
              <div class="mt-2.5 p-2.5 bg-blue-50 border border-blue-200 rounded-xl text-blue-900 text-xs text-left flex items-start gap-2">
                <i class="fa-solid fa-mobile-screen text-blue-600 mt-0.5"></i>
                <div class="flex-1 min-w-0">
                  <p class="font-bold">1 Akun Aktif di Perangkat Ini:</p>
                  <p class="truncate text-[11px] text-blue-800">${Util.escapeHtml(currentBuyer.name)} (${Util.escapeHtml(currentBuyer.googleEmail)})</p>
                  <button type="button" onclick="App.logoutBuyer(); App.closeModal('google-auth-modal');" class="mt-1 text-[11px] font-bold text-rose-600 hover:text-rose-800 underline">
                    Keluar dari Akun Ini Terlebih Dahulu
                  </button>
                </div>
              </div>
            ` : ''}
            ${errorNotice ? `
              <div class="mt-3 p-3 bg-amber-50 border border-amber-300 rounded-xl text-amber-900 text-xs text-left leading-relaxed">
                <div class="font-bold flex items-center gap-1.5 text-amber-800 mb-1">
                  <i class="fa-solid fa-circle-exclamation text-amber-600"></i> Info Provider Google Supabase
                </div>
                <p class="text-[11px] text-amber-800">${Util.escapeHtml(errorNotice)}</p>
                <div class="mt-2 pt-2 border-t border-amber-200 text-[10px] text-slate-600">
                  <span class="font-bold text-slate-800">Solusi Cepat:</span> Anda dapat langsung masuk dengan memasukkan akun Google Anda di bagian <em>"Gunakan Akun Google Asli Anda"</em> di bawah ini tanpa perlu konfigurasi OAuth di Supabase.
                </div>
              </div>
            ` : ''}
          </div>

          <!-- Account Selection -->
          <div class="p-6 space-y-4 max-h-[60vh] overflow-y-auto">
            <!-- Direct OAuth Button -->
            <button 
              type="button" 
              id="direct-oauth-btn"
              onclick="App.triggerDirectOAuth('${isBuyer ? 'buyer' : 'admin'}')" 
              class="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs shadow-sm transition flex items-center justify-center gap-2"
            >
              <i class="fa-brands fa-google text-white text-sm"></i>
              <span>Login via Google OAuth (Browser)</span>
            </button>

            <div class="relative flex py-1 items-center">
              <div class="flex-grow border-t border-slate-200"></div>
              <span class="flex-shrink mx-3 text-slate-400 text-[10px] uppercase font-bold tracking-wider">Atau Pilih / Masukkan Akun</span>
              <div class="flex-grow border-t border-slate-200"></div>
            </div>

            <span class="text-[11px] font-bold uppercase text-slate-400 tracking-wider block">Pilih Akun Tersedia:</span>
            
            <div class="space-y-2">
              ${defaultAccounts.map(acc => {
                const email = isBuyer ? acc.googleEmail : acc.email;
                const name = acc.name;
                const role = isBuyer ? 'Akun Pembeli' : acc.role;
                const avatar = acc.avatar;
                return `
                  <div 
                    onclick="App.selectGoogleAccount('${email}', '${name.replace(/'/g, "\\'")}', '${role}', '${avatar}', '${targetTab || ''}')"
                    class="p-3 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50/50 cursor-pointer transition flex items-center justify-between group"
                  >
                    <div class="flex items-center gap-3">
                      <img src="${avatar}" class="w-10 h-10 rounded-full object-cover border border-slate-300 group-hover:border-blue-500" />
                      <div>
                        <p class="text-xs font-bold text-slate-900 group-hover:text-blue-700">${name}</p>
                        <p class="text-[11px] text-slate-500 font-mono">${email}</p>
                        <span class="text-[10px] text-slate-400">${role}</span>
                      </div>
                    </div>
                    <i class="fa-solid fa-chevron-right text-xs text-slate-300 group-hover:text-blue-600 transition"></i>
                  </div>
                `;
              }).join('')}
            </div>

            <!-- Custom Account Register / Input -->
            <div class="pt-3 border-t border-slate-100">
              <span class="text-[11px] font-bold uppercase text-slate-400 tracking-wider block mb-2">Gunakan Akun Google Asli Anda:</span>
              <form onsubmit="App.registerGoogleAccount(event, '${targetTab || ''}')" class="space-y-2.5">
                <div>
                  <input 
                    type="email" 
                    id="custom-google-email" 
                    required 
                    placeholder="nama.anda@gmail.com" 
                    class="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-blue-500 font-mono" 
                  />
                </div>
                <div>
                  <input 
                    type="text" 
                    id="custom-google-name" 
                    required 
                    placeholder="Nama Lengkap Anda..." 
                    class="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-blue-500 font-semibold" 
                  />
                </div>
                ${isBuyer ? `
                <div>
                  <input 
                    type="text" 
                    id="custom-google-phone" 
                    placeholder="Nomor WhatsApp (Contoh: 0812-3456-7890)" 
                    class="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-blue-500 font-mono" 
                  />
                </div>
                <div>
                  <textarea 
                    id="custom-google-address" 
                    rows="2"
                    placeholder="Alamat Lengkap Pengiriman di Malang / Sekitarnya..." 
                    class="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-blue-500 leading-relaxed" 
                  ></textarea>
                </div>
                ` : ''}
                <button type="submit" class="w-full py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-sm">
                  <i class="fa-brands fa-google text-red-400"></i> Masuk dengan Akun Ini
                </button>
              </form>
            </div>
          </div>

          <div class="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end">
            <button type="button" onclick="App.closeModal('google-auth-modal')" class="px-4 py-1.5 text-xs text-slate-600 hover:bg-slate-200 rounded-lg font-bold">
              Batal
            </button>
          </div>
        </div>
      </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalHtml);
  },

  triggerDirectOAuth: async function(roleType) {
    const btn = document.getElementById("direct-oauth-btn");
    const originalText = btn ? btn.innerHTML : "";
    if (btn) {
      btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Memeriksa Google OAuth...`;
      btn.disabled = true;
    }
    const res = await Storage.signInWithGoogle(roleType);
    if (!res || !res.success) {
      if (btn) {
        btn.innerHTML = originalText || `<i class="fa-brands fa-google text-white text-sm"></i> <span>Login via Google OAuth (Browser)</span>`;
        btn.disabled = false;
      }
    }
  },

  selectGoogleAccount: function(email, name, role, avatar, targetTab) {
    const isBuyer = (targetTab === 'CUSTOMER_LOGIN');
    if (isBuyer) {
      const check = Storage.canLoginBuyerOnDevice(email);
      if (!check.allowed) {
        this.showToast(check.message, "warning");
        return;
      }
      const existing = Storage.getCustomerAccount() || {};
      const def = (Storage.DEFAULT_CUSTOMER_ACCOUNTS || []).find(a => a.googleEmail.toLowerCase() === String(email).toLowerCase()) || {};
      const targetAddress = def.address || existing.address || "Jl. Kolonel Sugiono No. 45 RT 03/RW 04, Gadang, Sukun, Kota Malang, Jawa Timur 65149";
      const targetCoords = def.coords || existing.coords || [-7.9948, 112.6325];

      const saved = Storage.setCustomerAccount({
        googleEmail: email,
        name: name,
        phone: def.phone || existing.phone || "0812-9876-5432",
        address: targetAddress,
        coords: targetCoords,
        destinationCoords: targetCoords,
        avatar: avatar,
        connectedAt: new Date().toISOString()
      });
      if (!saved) {
        this.showToast("Gagal: Perangkat ini sudah memiliki 1 akun pembeli aktif lain. Harap logout akun lama terlebih dahulu!", "error", 6000);
        return;
      }
      Storage.setRole("customer");
      this.closeModal('google-auth-modal');
      this.showToast(`Selamat datang, ${name}! Login Pembeli via Google berhasil.`, "success");
      this.updateHeaderUI();
    } else {
      Storage.setGoogleAccount({ email, name, role, avatar, connectedAt: new Date().toISOString() });
      this.closeModal('google-auth-modal');
      this.closeModal('auth-login-modal');
      this.showToast(`Akun Google Admin "${name}" (${email}) berhasil terhubung!`, "info");
      this.openLoginModal(targetTab);
    }
  },

  registerGoogleAccount: async function(event, targetTab) {
    event.preventDefault();
    const email = document.getElementById("custom-google-email")?.value.trim();
    const name = document.getElementById("custom-google-name")?.value.trim();
    if (!email || !name) return;

    const avatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=2563eb&color=fff&bold=true`;
    const isBuyer = (targetTab === 'CUSTOMER_LOGIN');

    if (isBuyer) {
      const check = Storage.canLoginBuyerOnDevice(email);
      if (!check.allowed) {
        this.showToast(check.message, "warning");
        return;
      }
      const existing = Storage.getCustomerAccount() || {};
      const phoneInput = document.getElementById("custom-google-phone")?.value.trim();
      const addressInput = document.getElementById("custom-google-address")?.value.trim();
      const targetAddress = addressInput || existing.address || "Jl. Kolonel Sugiono No. 45 RT 03/RW 04, Gadang, Sukun, Kota Malang, Jawa Timur 65149";
      
      let targetCoords = existing.coords || [-7.9948, 112.6325];
      if (typeof MapService !== 'undefined' && targetAddress) {
        targetCoords = await MapService.resolveDestinationCoords(targetAddress);
      }

      const saved = Storage.setCustomerAccount({
        googleEmail: email,
        name: name,
        phone: phoneInput || existing.phone || "0812-9876-5432",
        address: targetAddress,
        coords: targetCoords,
        destinationCoords: targetCoords,
        avatar: avatar,
        connectedAt: new Date().toISOString()
      });
      if (!saved) {
        const activeBuyer = Storage.getCustomerAccount();
        const activeEmail = activeBuyer ? activeBuyer.googleEmail : "akun lain";
        this.showToast(`Gagal: Perangkat ini dibatasi untuk 1 akun pembeli aktif (${activeEmail}). Harap logout akun lama terlebih dahulu!`, "error", 6000);
        return;
      }
      Storage.setRole("customer");
      this.closeModal('google-auth-modal');
      this.showToast(`Selamat datang, ${name}! Login Pembeli via Google berhasil.`, "success");
      this.updateHeaderUI();
    } else {
      Storage.setGoogleAccount({ email, name, role: "Staff Admin Toko", avatar, connectedAt: new Date().toISOString() });
      this.closeModal('google-auth-modal');
      this.closeModal('auth-login-modal');
      this.showToast(`Akun Google "${name}" terdaftar & terhubung!`, "info");
      this.openLoginModal(targetTab);
    }
  },

  logoutBuyer: function() {
    Storage.clearCustomerAccount();
    this.updateHeaderUI();
    this.showToast("Anda telah keluar dari akun pembeli. Perangkat ini siap digunakan akun lain.", "info");
    this.switchTab("shop");
  },

  logout: function() {
    Storage.setRole("customer");
    this.showToast("Anda telah beralih ke Mode Pelanggan (Customer). Fitur internal gudang, dokumen, dan inventaris dikunci.", "info");
    this.updateHeaderUI();
    this.switchTab("shop");
  },

  // CUSTOMER ACCOUNT MANAGEMENT MODAL (GOOGLE ACCOUNT, FULL NAME, COMPLETE ADDRESS)
  openCustomerProfileModal: function(callbackOnSuccess = null) {
    const cust = Storage.getCustomerAccount() || {};
    const defaultAccounts = Storage.DEFAULT_CUSTOMER_ACCOUNTS || [];
    window._pendingCustomerCallback = callbackOnSuccess;

    const modalHtml = `
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop" id="customer-profile-modal">
        <div class="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden modal-content-scale max-h-[92vh] flex flex-col">
          
          <!-- Header -->
          <div class="px-6 py-4 bg-gradient-to-r from-blue-600 via-indigo-600 to-slate-900 text-white flex items-center justify-between">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-xl text-amber-300 border border-white/20">
                <i class="fa-solid fa-address-card"></i>
              </div>
              <div>
                <h3 class="text-base font-bold flex items-center gap-2">
                  Akun Pembeli (Customer)
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-400 text-slate-950 uppercase tracking-wide">Wajib Belanja</span>
                </h3>
                <p class="text-xs text-slate-200">Data akun Google, nama lengkap, dan alamat pengiriman pesanan grosir.</p>
              </div>
            </div>
            <button onclick="App.closeModal('customer-profile-modal')" class="text-white/80 hover:text-white text-lg">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>

          <!-- Body Form -->
          <form onsubmit="App.saveCustomerProfile(event)" class="p-6 overflow-y-auto space-y-4 flex-1">
            
            <!-- Device Restriction Indicator -->
            <div class="p-3 bg-blue-50/70 border border-blue-200 rounded-xl flex items-center justify-between text-xs">
              <div class="flex items-center gap-2.5">
                <div class="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center text-xs">
                  <i class="fa-solid fa-mobile-screen-button"></i>
                </div>
                <div>
                  <span class="font-bold text-slate-800">Proteksi Perangkat: 1 Akun Pembeli Aktif</span>
                  <p class="text-[11px] text-slate-500">ID Perangkat: <span class="font-mono text-[10px] text-slate-700 font-bold">${Storage.getDeviceId()}</span></p>
                </div>
              </div>
              <span class="px-2.5 py-1 rounded-full text-[10px] font-bold ${cust.googleEmail ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-amber-100 text-amber-800 border border-amber-300'}">
                ${cust.googleEmail ? 'Aktif: ' + Util.escapeHtml(cust.googleEmail.split('@')[0]) : 'Siap Ditautkan'}
              </span>
            </div>

            <!-- Quick Preset Customer Selection -->
            <div class="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <span class="text-[11px] font-bold uppercase text-slate-500 tracking-wider block mb-2">Pilih Cepat Akun Contoh Terdaftar:</span>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                ${defaultAccounts.map((acc, idx) => `
                  <button 
                    type="button" 
                    onclick="App.selectDefaultCustomer(${idx})"
                    class="p-2.5 rounded-xl border bg-white hover:bg-blue-50/50 hover:border-blue-400 text-left transition text-xs group"
                  >
                    <div class="flex items-center gap-2 mb-1">
                      <img src="${acc.avatar}" class="w-6 h-6 rounded-full object-cover border border-slate-200 group-hover:border-blue-500" />
                      <span class="font-bold text-slate-900 truncate group-hover:text-blue-700">${acc.name.split('(')[0].trim()}</span>
                    </div>
                    <p class="text-[10px] text-slate-500 font-mono truncate">${acc.googleEmail}</p>
                  </button>
                `).join('')}
              </div>
            </div>

            <!-- 1. Google Account Input -->
            <div class="bg-blue-50/60 p-4 rounded-xl border border-blue-200 space-y-2">
              <label class="block text-xs font-bold uppercase text-slate-800 flex items-center justify-between">
                <span class="flex items-center gap-1.5"><i class="fa-brands fa-google text-red-500 text-sm"></i> 1. Akun Google Pembeli *</span>
                <span class="text-[10px] text-blue-700 font-bold bg-white px-2 py-0.5 rounded border border-blue-200">Wajib Terhubung</span>
              </label>
              <div class="relative">
                <input 
                  type="email" 
                  id="cust-google-email" 
                  required 
                  value="${Util.escapeHtml(cust.googleEmail || '')}" 
                  placeholder="nama.pembeli@gmail.com" 
                  class="w-full text-xs px-3.5 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 bg-white font-mono" 
                />
              </div>
              <p class="text-[11px] text-slate-500">Notifikasi pesanan dan faktur digital akan dikirimkan ke alamat email Google ini.</p>
            </div>

            <!-- 2. Full Name Input -->
            <div>
              <label class="block text-xs font-bold uppercase text-slate-700 mb-1.5 flex items-center gap-1.5">
                <i class="fa-solid fa-user text-blue-600"></i> 2. Nama Lengkap Pemesan / Nama Toko Grosir *
              </label>
              <input 
                type="text" 
                id="cust-full-name" 
                required 
                value="${Util.escapeHtml(cust.name || '')}" 
                placeholder="Contoh: Bpk. Budi Santoso / Toko Berkah Jaya" 
                class="w-full text-xs px-3.5 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 bg-white font-semibold" 
              />
            </div>

            <!-- 3. Phone / WhatsApp Input -->
            <div>
              <label class="block text-xs font-bold uppercase text-slate-700 mb-1.5 flex items-center gap-1.5">
                <i class="fa-brands fa-whatsapp text-emerald-600"></i> 3. Nomor WhatsApp / Kontak Pengantaran *
              </label>
              <input 
                type="text" 
                id="cust-phone-input" 
                required 
                value="${Util.escapeHtml(cust.phone || '')}" 
                placeholder="Contoh: 0812-9876-5432" 
                class="w-full text-xs px-3.5 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 bg-white font-mono" 
              />
            </div>

            <!-- 4. Complete Address Input with Real-Time High-Accuracy GPS Detection -->
            <div>
              <div class="flex items-center justify-between mb-1.5">
                <label class="text-xs font-bold uppercase text-slate-700 flex items-center gap-1.5">
                  <i class="fa-solid fa-location-dot text-rose-500"></i> 4. Alamat Lengkap Pengiriman / Lokasi Toko *
                </label>
                <button 
                  type="button" 
                  onclick="App.detectUserExactLocation()"
                  id="btn-detect-gps"
                  class="px-2.5 py-1 text-[11px] font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition flex items-center gap-1.5 shadow-xs active:scale-95 cursor-pointer"
                  title="Deteksi lokasi koordinat GPS presisi tinggi dari perangkat Anda"
                >
                  <i class="fa-solid fa-crosshairs text-sky-200"></i>
                  <span>Gunakan Lokasi GPS Presisi</span>
                </button>
              </div>

              <div id="profile-gps-accuracy-badge" class="hidden text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1.5 rounded-xl items-center gap-2 mb-2"></div>

              <textarea 
                id="cust-address-input" 
                required 
                rows="3" 
                oninput="App.debounceSyncProfileMap()"
                placeholder="Contoh: Jl. Raya Kendalpayak No. 1A, Segaran, Kendalpayak, Kec. Pakisaji, Kabupaten Malang, Jawa Timur 65162 (Patokan depan Masjid Jami)" 
                class="w-full text-xs px-3.5 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 bg-white leading-relaxed"
              >${Util.escapeHtml(cust.address || '')}</textarea>
              <p class="text-[11px] text-slate-500 mt-1">Alamat ini akan otomatis dijadikan titik tujuan (Pin 2) rute armada pengiriman live GPS.</p>
            </div>

            <!-- 5. Interactive Synchronized Route Map (Store Origin -> Customer Destination) -->
            <div class="bg-slate-900 rounded-2xl p-4 text-white border border-slate-700 shadow-md space-y-2.5">
              <div class="flex items-center justify-between text-xs pb-2 border-b border-slate-800">
                <span class="font-bold flex items-center gap-1.5 text-blue-300">
                  <i class="fa-solid fa-map-location-dot"></i> Peta Rute Pengiriman Tersinkronisasi
                </span>
                <span class="text-[11px] text-amber-300 font-mono font-bold" id="profile-map-distance-badge">
                  Menghubungkan rute...
                </span>
              </div>
              <div class="relative rounded-xl overflow-hidden border border-slate-700 shadow-inner">
                <div id="profile-route-leaflet-map" style="height: 220px; width: 100%;"></div>
                <div class="absolute bottom-2 left-2 z-[400] bg-slate-950/90 text-[10px] px-2.5 py-1 rounded-lg text-slate-300 border border-slate-700 pointer-events-none flex items-center gap-2">
                  <span class="text-blue-400 font-bold flex items-center gap-1"><i class="fa-solid fa-warehouse"></i> Toko Kendalpayak</span>
                  <span class="text-slate-500">➔</span>
                  <span class="text-rose-400 font-bold flex items-center gap-1"><i class="fa-solid fa-store"></i> Tujuan</span>
                </div>
              </div>
              <div class="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
                <span>💡 Geser pin merah atau ketik alamat untuk sinkronisasi rute otomatis.</span>
                <button type="button" onclick="Orders.openRouteMapModal({ name: document.getElementById('cust-full-name')?.value || 'Pelanggan', address: document.getElementById('cust-address-input')?.value || '', phone: document.getElementById('cust-phone-input')?.value || '', destinationCoords: window._profileCurrentCoords || null })" class="text-blue-400 hover:text-blue-300 font-bold underline flex items-center gap-1">
                  <i class="fa-solid fa-maximize text-[10px]"></i> Perbesar Peta
                </button>
              </div>
            </div>

            <!-- Form Actions -->
            <div class="pt-3 border-t border-slate-200 flex items-center justify-between">
              <button 
                type="button" 
                onclick="App.clearCustomerAccountData()"
                class="text-xs text-rose-600 hover:text-rose-800 font-semibold"
              >
                Hapus Akun Pembeli
              </button>
              <div class="flex items-center gap-2">
                <button type="button" onclick="App.closeModal('customer-profile-modal')" class="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-xl font-medium">
                  Batal
                </button>
                <button type="submit" class="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs shadow-md transition flex items-center gap-1.5">
                  <i class="fa-solid fa-check"></i> Simpan Data Akun Pembeli
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    `;

    this.closeModal('customer-profile-modal');
    document.body.insertAdjacentHTML('beforeend', modalHtml);

    setTimeout(() => {
      this.syncProfileMap();
    }, 180);
  },

  selectDefaultCustomer: function(index) {
    const acc = Storage.DEFAULT_CUSTOMER_ACCOUNTS[index];
    if (!acc) return;
    document.getElementById("cust-google-email").value = acc.googleEmail;
    document.getElementById("cust-full-name").value = acc.name;
    document.getElementById("cust-phone-input").value = acc.phone;
    document.getElementById("cust-address-input").value = acc.address;
    this.syncProfileMap();
  },

  debounceSyncProfileMap: function() {
    clearTimeout(this._profileMapDebounce);
    this._profileMapDebounce = setTimeout(() => {
      this.syncProfileMap();
    }, 450);
  },

  syncProfileMap: async function(explicitCoords = null) {
    const addressInput = document.getElementById("cust-address-input");
    const nameInput = document.getElementById("cust-full-name");
    const addr = addressInput ? addressInput.value.trim() : "";
    const name = nameInput ? nameInput.value.trim() : "Pelanggan";

    if (typeof MapService === "undefined") return;

    const coordsToUse = explicitCoords || window._profileCurrentCoords || null;

    const syncResult = await MapService.renderSynchronizedMap("profile-route-leaflet-map", {
      customerAddress: addr,
      customerName: name,
      destinationCoords: coordsToUse,
      isLiveTracking: false,
      allowDragDestination: true,
      onDestinationMoved: (info) => {
        window._profileCurrentCoords = info.coords;
        const badge = document.getElementById("profile-map-distance-badge");
        if (badge) {
          badge.textContent = `Jarak: ${info.distanceKm} km (±${info.durationMinutes} mnt)`;
        }
      }
    });

    if (syncResult) {
      window._profileCurrentCoords = syncResult.destCoords;
      const badge = document.getElementById("profile-map-distance-badge");
      if (badge) {
        badge.textContent = `Jarak: ${syncResult.routeInfo.distanceKm} km (±${syncResult.routeInfo.durationMinutes} mnt)`;
      }
    }
  },

  detectUserExactLocation: async function() {
    const btn = document.getElementById("btn-detect-gps");
    const badge = document.getElementById("profile-gps-accuracy-badge");
    const addrInput = document.getElementById("cust-address-input");

    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin text-sky-200"></i> <span>Mendeteksi GPS...</span>`;
    }

    try {
      if (typeof MapService === "undefined" || !MapService.getUserExactLocation) {
        throw new Error("Layanan Geolocation belum siap.");
      }

      const loc = await MapService.getUserExactLocation();
      window._profileCurrentCoords = loc.coords;

      // Update badge akurasi GPS
      if (badge) {
        badge.classList.remove("hidden");
        badge.classList.add("flex");
        badge.innerHTML = `
          <i class="fa-solid fa-circle-check text-emerald-600 text-sm"></i>
          <span><b>GPS Presisi Aktif:</b> ${loc.coords[0].toFixed(5)}, ${loc.coords[1].toFixed(5)} (Akurasi: ±${Math.round(loc.accuracy || 10)} meter)</span>
        `;
      }

      // Reverse geocode ke alamat jalan jika online / tersedia
      if (typeof MapService.reverseGeocode === "function") {
        const rev = await MapService.reverseGeocode(loc.coords[0], loc.coords[1]);
        if (rev && rev.address && addrInput) {
          addrInput.value = rev.address;
        }
      }

      // Sinkronkan peta profil dengan koordinat presisi tinggi
      await this.syncProfileMap(loc.coords);

      this.showToast(`Lokasi GPS presisi terhubung (Akurasi: ±${Math.round(loc.accuracy || 10)}m)`, "success");
    } catch (err) {
      console.warn("Gagal mendeteksi lokasi GPS:", err);
      this.showToast("Gagal mendeteksi lokasi GPS otomatis: " + (err.message || "Izin lokasi diperlukan"), "warning");
      if (badge) {
        badge.classList.remove("hidden");
        badge.classList.add("flex");
        badge.innerHTML = `
          <i class="fa-solid fa-triangle-exclamation text-amber-500"></i>
          <span class="text-amber-800">GPS perangkat tidak dapat diakses (${err.message || "Izin ditolak"}). Anda tetap dapat menggeser pin merah di peta.</span>
        `;
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `<i class="fa-solid fa-crosshairs text-sky-200"></i> <span>Gunakan Lokasi GPS Presisi</span>`;
      }
    }
  },

  saveCustomerProfile: async function(event) {
    event.preventDefault();
    const googleEmail = document.getElementById("cust-google-email")?.value.trim();
    const name = document.getElementById("cust-full-name")?.value.trim();
    const phone = document.getElementById("cust-phone-input")?.value.trim();
    const address = document.getElementById("cust-address-input")?.value.trim();

    if (!googleEmail || !name || !address) {
      this.showToast("Wajib mengisi Akun Google, Nama Lengkap, dan Alamat Lengkap!", "warning");
      return;
    }

    // Validasi kelengkapan alamat melalui MapService
    if (typeof MapService !== "undefined" && MapService.validateAddress) {
      const val = MapService.validateAddress(address);
      if (!val.valid) {
        this.showToast(val.message, "warning");
        return;
      }
    }

    const currentAcc = Storage.getCustomerAccount() || {};
    const avatar = currentAcc.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=0284c7&color=fff&bold=true`;

    // Selesaikan koordinat akurat untuk alamat pelanggan
    let resolvedCoords = window._profileCurrentCoords;
    if (!resolvedCoords || (currentAcc.address && currentAcc.address.trim() !== address.trim())) {
      if (typeof MapService !== "undefined") {
        resolvedCoords = await MapService.resolveDestinationCoords(address);
      }
    }
    if (!resolvedCoords && currentAcc.coords) {
      resolvedCoords = currentAcc.coords;
    }

    const accountObj = {
      googleEmail,
      name,
      phone: phone || "0812-0000-0000",
      address,
      coords: resolvedCoords,
      destinationCoords: resolvedCoords,
      exactGps: Boolean(window._profileCurrentCoords),
      avatar,
      updatedAt: new Date().toISOString()
    };

    const saved = Storage.setCustomerAccount(accountObj);
    if (!saved) {
      const activeBuyer = Storage.getCustomerAccount();
      const activeEmail = activeBuyer ? activeBuyer.googleEmail : "akun lain";
      this.showToast(`Gagal: Perangkat ini dibatasi untuk 1 akun pembeli. Saat ini aktif akun "${activeEmail}". Harap logout akun lama terlebih dahulu!`, "error", 6000);
      return;
    }

    // Sinkronisasi otomatis alamat & pin ke seluruh pesanan aktif pembeli ini di database
    const storeData = Storage.getData();
    let ordersUpdated = false;
    if (storeData.orders && Array.isArray(storeData.orders)) {
      storeData.orders.forEach(ord => {
        const isCustomerOrder = (ord.customerGoogleEmail && ord.customerGoogleEmail.toLowerCase() === googleEmail.toLowerCase()) ||
          (ord.customerName && ord.customerName.toLowerCase().includes(name.toLowerCase())) ||
          (ord.customerPhone && phone && ord.customerPhone === phone);
        if (isCustomerOrder) {
          ord.customerAddress = address;
          if (resolvedCoords) {
            ord.destinationCoords = resolvedCoords;
          }
          ordersUpdated = true;
        }
      });
      if (ordersUpdated) {
        Storage.saveData(storeData);
      }
    }

    this.closeModal('customer-profile-modal');
    this.showToast(`Akun Pembeli "${name}" (${googleEmail}) & titik lokasi peta berhasil diperbarui!`, "success");
    this.updateHeaderUI();

    // Re-render simulator pelacakan pesanan atau panel rute yang sedang aktif
    if (typeof Orders !== "undefined" && Orders.renderTrackingPanel) {
      Orders.renderTrackingPanel();
    }

    if (window._pendingCustomerCallback && typeof window._pendingCustomerCallback === 'function') {
      const cb = window._pendingCustomerCallback;
      window._pendingCustomerCallback = null;
      cb();
    }
  },

  clearCustomerAccountData: function() {
    if (confirm("Hapus data akun pembeli di perangkat ini?")) {
      Storage.clearCustomerAccount();
      this.closeModal('customer-profile-modal');
      this.showToast("Data akun pembeli telah dibersihkan.", "info");
      this.updateHeaderUI();
    }
  },

  // STORE SETTINGS & LOGO / TEXT / IMAGE CUSTOMIZER
  openStoreSettingsModal: function() {
    if (!Storage.isEmployee()) {
      this.openLoginModal();
      return;
    }

    const data = Storage.getData();
    const p = data.profile || {};

    const modalHtml = `
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop" id="store-settings-modal">
        <div class="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden modal-content-scale max-h-[92vh] flex flex-col">
          <div class="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
            <h3 class="text-base font-bold flex items-center gap-2">
              <i class="fa-solid fa-sliders text-blue-400"></i> Pengaturan Toko & Edit Branding Visual
            </h3>
            <button onclick="App.closeModal('store-settings-modal')" class="text-white/80 hover:text-white text-lg">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>

          <form onsubmit="App.saveStoreSettings(event)" class="p-6 overflow-y-auto space-y-4">
            <!-- Logo Section -->
            <div class="bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div class="flex items-center justify-between mb-2">
                <label class="block text-xs font-bold uppercase text-slate-700">Logo Toko Grosir (Gambar & Teks)</label>
                <div class="flex items-center gap-1.5">
                  <button type="button" onclick="App.pasteFromClipboard('setting-logo-url', 'store-logo-preview')" class="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-md text-xs font-bold border border-blue-200 flex items-center gap-1 transition" title="Tempel link yang disalin dari Chrome atau Google">
                    <i class="fa-solid fa-paste"></i> Tempel Link (Chrome / Web)
                  </button>
                  <button type="button" onclick="App.copyToClipboard(document.getElementById('setting-logo-url').value)" class="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-md text-xs font-semibold border border-slate-300" title="Salin link logo saat ini">
                    <i class="fa-solid fa-copy"></i>
                  </button>
                </div>
              </div>
              <div class="flex items-center gap-4">
                <img id="store-logo-preview" src="${p.logoUrl || 'https://via.placeholder.com/80'}" class="w-16 h-16 rounded-xl object-cover border border-slate-300 shadow-sm" onerror="this.src='https://via.placeholder.com/80?text=Logo'" />
                <div class="flex-1 space-y-2">
                  <div class="flex items-center gap-2">
                    <input type="file" accept="image/*" onchange="App.handleLogoUpload(event)" class="text-xs text-slate-500 file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer" />
                  </div>
                  <div class="flex items-center gap-2">
                    <span class="text-xs text-slate-500 font-medium whitespace-nowrap"><i class="fa-solid fa-link text-blue-500"></i> Link URL:</span>
                    <input 
                      type="text" 
                      id="setting-logo-url" 
                      value="${Util.escapeHtml(p.logoUrl || '')}" 
                      oninput="App.handleImageUrlInput(this, 'store-logo-preview')" 
                      placeholder="Tempel link gambar dari Chrome, Google, atau situs web lain..." 
                      class="flex-1 text-xs px-2.5 py-1.5 border border-slate-300 rounded-lg focus:ring-1 focus:ring-blue-500" 
                    />
                  </div>
                </div>
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">Nama Toko Grosir *</label>
                <input type="text" id="setting-store-name" required value="${Util.escapeHtml(p.name || '')}" class="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg font-bold" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">Singkatan / Logo Text</label>
                <input type="text" id="setting-logo-text" value="${Util.escapeHtml(p.logoText || 'GBA')}" class="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg uppercase font-bold" />
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Slogan / Tagline Usaha</label>
              <input type="text" id="setting-store-tagline" value="${Util.escapeHtml(p.tagline || '')}" class="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg" />
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">No. Kontak / WhatsApp *</label>
                <input type="text" id="setting-store-phone" required value="${Util.escapeHtml(p.phone || '')}" class="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">Alamat Email Toko</label>
                <input type="email" id="setting-store-email" value="${Util.escapeHtml(p.email || '')}" class="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Alamat Gudang & Lokasi Toko</label>
              <textarea id="setting-store-address" rows="2" class="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg">${Util.escapeHtml(p.address || '')}</textarea>
            </div>

            <!-- Cloud Database (Supabase Real-Time) Section -->
            <div class="bg-gradient-to-br from-slate-900 to-blue-950 p-4 rounded-xl text-white border border-blue-900 shadow-xs space-y-3">
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-2">
                  <div class="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-sm font-bold">
                    <i class="fa-solid fa-cloud"></i>
                  </div>
                  <div>
                    <h4 class="text-xs font-bold uppercase tracking-wide">Database Cloud & Sinkronisasi Real-Time (Supabase)</h4>
                    <p class="text-[11px] text-slate-300">Menghubungkan multi-perangkat (Admin, Kasir, Gudang, & Pembeli Netlify)</p>
                  </div>
                </div>
                <span class="px-2 py-0.5 rounded text-[10px] font-bold ${Storage.cloudConnected && Storage.isSupabaseConfigured() ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'}">
                  ${Storage.cloudConnected && Storage.isSupabaseConfigured() ? '● Terhubung Real-Time' : '○ Mode Lokal / Offline'}
                </span>
              </div>

              <div class="grid grid-cols-1 gap-2 pt-1">
                <div>
                  <label class="block text-[11px] font-medium text-slate-300 mb-1">Supabase Project URL</label>
                  <input 
                    type="text" 
                    id="setting-supabase-url" 
                    value="${Util.escapeHtml((Storage.getSupabaseConfig && Storage.getSupabaseConfig().url) || '')}" 
                    placeholder="https://xyzcompany.supabase.co" 
                    class="w-full text-xs px-3 py-2 bg-slate-800/90 border border-slate-700 text-white rounded-lg focus:ring-1 focus:ring-blue-400 font-mono"
                  />
                </div>
                <div>
                  <label class="block text-[11px] font-medium text-slate-300 mb-1">Supabase Anon Public API Key</label>
                  <div class="relative">
                    <input 
                      type="password" 
                      id="setting-supabase-key" 
                      value="${Util.escapeHtml((Storage.getSupabaseConfig && Storage.getSupabaseConfig().anonKey) || '')}" 
                      placeholder="eyJhbGciOi..." 
                      class="w-full text-xs px-3 py-2 bg-slate-800/90 border border-slate-700 text-white rounded-lg focus:ring-1 focus:ring-blue-400 font-mono pr-10"
                    />
                    <button 
                      type="button" 
                      onclick="App.toggleSupabaseKeyVisibility()" 
                      class="absolute right-2.5 top-2 text-slate-400 hover:text-white text-xs"
                      title="Lihat / Sembunyikan Key"
                    >
                      <i class="fa-solid fa-eye" id="toggle-key-eye"></i>
                    </button>
                  </div>
                </div>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
                <div class="flex items-center gap-2">
                  <button 
                    type="button" 
                    onclick="App.testSupabaseConnection()" 
                    class="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-xs"
                  >
                    <i class="fa-solid fa-plug-circle-check"></i> Tes Koneksi Cloud
                  </button>
                  <button 
                    type="button" 
                    onclick="App.seedSupabaseData()" 
                    class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-xs"
                    title="Unggah 250 master produk dan data awal ke Supabase"
                  >
                    <i class="fa-solid fa-cloud-arrow-up"></i> Unggah Data Awal ke Cloud
                  </button>
                </div>
                <div id="supabase-status-msg" class="text-xs text-slate-300"></div>
              </div>

              <!-- Migration Progress Bar -->
              <div id="supabase-migration-progress" class="hidden space-y-1 pt-1">
                <div class="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
                  <div id="supabase-migration-bar" class="bg-gradient-to-r from-emerald-500 to-teal-400 h-2 rounded-full transition-all duration-200" style="width: 0%"></div>
                </div>
                <p id="supabase-migration-text" class="text-[11px] text-emerald-300 font-mono truncate">Menyiapkan pengunggahan...</p>
              </div>
            </div>

            <!-- Backup & Restore Data -->
            <div class="pt-3 border-t border-slate-200">
              <label class="block text-xs font-bold uppercase text-slate-700 mb-2">Manajemen & Cadangan Data Sistem</label>
              <div class="flex flex-wrap items-center gap-2">
                <button type="button" onclick="Storage.exportJSON()" class="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold border border-slate-300 flex items-center gap-1.5">
                  <i class="fa-solid fa-download"></i> Ekspor Cadangan JSON
                </button>
                <label class="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold border border-slate-300 cursor-pointer flex items-center gap-1.5">
                  <i class="fa-solid fa-upload"></i> Impor JSON
                  <input type="file" accept=".json" onchange="Storage.importJSON(this)" class="hidden" />
                </label>
                <button type="button" onclick="Storage.resetToDefault()" class="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-bold border border-rose-200 flex items-center gap-1.5 ml-auto">
                  <i class="fa-solid fa-rotate-left"></i> Reset ke Data Default
                </button>
              </div>
            </div>

            <div class="flex items-center justify-end gap-2 pt-4 border-t border-slate-200">
              <button type="button" onclick="App.closeModal('store-settings-modal')" class="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg">Batal</button>
              <button type="submit" class="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-sm shadow-sm transition">
                Simpan Pengaturan
              </button>
            </div>
          </form>
        </div>
      </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalHtml);
  },

  toggleSupabaseKeyVisibility: function() {
    const input = document.getElementById("setting-supabase-key");
    const eye = document.getElementById("toggle-key-eye");
    if (!input || !eye) return;
    if (input.type === "password") {
      input.type = "text";
      eye.classList.remove("fa-eye");
      eye.classList.add("fa-eye-slash");
    } else {
      input.type = "password";
      eye.classList.remove("fa-eye-slash");
      eye.classList.add("fa-eye");
    }
  },

  testSupabaseConnection: async function() {
    const url = document.getElementById("setting-supabase-url").value.trim();
    const key = document.getElementById("setting-supabase-key").value.trim();
    const statusMsg = document.getElementById("supabase-status-msg");
    if (statusMsg) statusMsg.innerHTML = '<span class="text-blue-400"><i class="fa-solid fa-spinner fa-spin"></i> Menghubungkan ke Supabase...</span>';

    const result = await Storage.testSupabaseConnection(url, key);
    if (result.success) {
      if (statusMsg) statusMsg.innerHTML = `<span class="text-emerald-400 font-bold"><i class="fa-solid fa-circle-check"></i> ${result.message}</span>`;
      this.showToast(result.message, "success");
      Storage.setSupabaseConfig(url, key);
    } else {
      if (statusMsg) statusMsg.innerHTML = `<span class="text-rose-400 font-bold"><i class="fa-solid fa-circle-xmark"></i> ${result.message}</span>`;
      this.showToast(result.message, "error");
    }
  },

  seedSupabaseData: async function() {
    if (!confirm("Unggah seluruh master produk (250 items), WMS, dokumen, dan pesanan ke database Supabase sekarang? Proses ini akan menyinkronkan data katalog toko.")) return;
    const progressContainer = document.getElementById("supabase-migration-progress");
    const progressBar = document.getElementById("supabase-migration-bar");
    const progressText = document.getElementById("supabase-migration-text");
    if (progressContainer) progressContainer.classList.remove("hidden");

    try {
      await Storage.seedInitialData((pct, msg) => {
        if (progressBar) progressBar.style.width = pct + "%";
        if (progressText) progressText.textContent = `${pct}% - ${msg}`;
      });
      this.showToast("Berhasil! Seluruh data awal telah termigrasi ke Supabase.", "success");
      if (progressText) progressText.textContent = "100% - Migrasi data berhasil selesai!";
      Storage.updateSyncBadge();
    } catch (e) {
      this.showToast("Gagal migrasi: " + e.message, "error");
      if (progressText) progressText.textContent = "Gagal: " + e.message;
    }
  },

  handleLogoUpload: async function(event) {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const base64 = await Storage.fileToBase64(file, 400, 400, 0.85);
      document.getElementById('store-logo-preview').src = base64;
      document.getElementById('setting-logo-url').value = base64;
      App.showToast("Logo berhasil dimuat!", "info");
    } catch (e) {
      App.showToast("Gagal memuat logo: " + e.message, "error");
    }
  },

  saveStoreSettings: async function(event) {
    event.preventDefault();
    const data = Storage.getData();
    if (!data.profile) data.profile = {};

    const newName = document.getElementById("setting-store-name").value.trim();
    const newAddress = document.getElementById("setting-store-address").value.trim();
    const newPhone = document.getElementById("setting-store-phone").value.trim();

    data.profile.name = newName;
    data.profile.logoText = document.getElementById("setting-logo-text").value.trim();
    data.profile.tagline = document.getElementById("setting-store-tagline").value.trim();
    data.profile.phone = newPhone;
    data.profile.email = document.getElementById("setting-store-email").value.trim();
    data.profile.address = newAddress;
    data.profile.logoUrl = document.getElementById("setting-logo-url").value.trim();

    // Selesaikan koordinat baru toko asal jika alamat toko diubah
    if (newAddress && typeof MapService !== "undefined") {
      try {
        const storeCoords = await MapService.resolveDestinationCoords(newAddress);
        if (storeCoords) {
          data.profile.coords = storeCoords;
          MapService.updateStoreOrigin(newAddress, storeCoords, newName, newPhone);
        }
      } catch (err) {
        console.warn("Geocoding store address error:", err);
      }
    }

    // Simpan Konfigurasi Supabase
    const supaUrlEl = document.getElementById("setting-supabase-url");
    const supaKeyEl = document.getElementById("setting-supabase-key");
    if (supaUrlEl && supaKeyEl) {
      const url = supaUrlEl.value.trim();
      const key = supaKeyEl.value.trim();
      Storage.setSupabaseConfig(url, key);
    }

    Storage.saveData(data);
    this.closeModal("store-settings-modal");
    this.showToast("Profil, alamat toko, dan titik peta origin berhasil diperbarui & disimpan!", "success");
    this.updateHeaderUI();
    this.switchTab(this.currentTab);

    // Re-render simulator pelacakan pesanan atau panel rute yang sedang aktif
    if (typeof Orders !== "undefined" && Orders.renderTrackingPanel) {
      Orders.renderTrackingPanel();
    }
  },

  // IMAGE PREVIEW LIGHTBOX
  previewImage: function(url, title = "Foto") {
    if (!url) return;
    const modalHtml = `
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop" id="img-lightbox-modal" onclick="App.closeModal('img-lightbox-modal')">
        <div class="bg-white rounded-2xl max-w-2xl w-full p-4 shadow-2xl modal-content-scale" onclick="event.stopPropagation()">
          <div class="flex items-center justify-between mb-3">
            <h4 class="font-bold text-slate-800 text-sm">${Util.escapeHtml(title)}</h4>
            <button onclick="App.closeModal('img-lightbox-modal')" class="text-slate-400 hover:text-slate-600 p-1">
              <i class="fa-solid fa-xmark text-lg"></i>
            </button>
          </div>
          <div class="max-h-[75vh] overflow-hidden rounded-xl bg-slate-100 flex items-center justify-center">
            <img src="${url}" class="max-w-full max-h-[75vh] object-contain" />
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
  },

  // COPY TO CLIPBOARD HELPER
  copyToClipboard: async function(text, successMsg = "Link gambar berhasil disalin ke clipboard!") {
    if (!text) {
      this.showToast("Tidak ada link gambar untuk disalin.", "warning");
      return;
    }
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        // Fallback for non-https or restricted contexts
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        if (typeof textarea.focus === 'function') textarea.focus();
        if (typeof textarea.select === 'function') textarea.select();
        if (typeof document.execCommand === 'function') document.execCommand("copy");
        if (typeof document.body.removeChild === 'function') document.body.removeChild(textarea);
      }
      this.showToast(successMsg, "success");
    } catch (err) {
      console.error("Clipboard copy failed:", err);
      // Last resort prompt
      prompt("Salin link gambar berikut:", text);
    }
  },

  // PASTE IMAGE URL FROM BROWSER / CHROME / GOOGLE CLIPBOARD
  pasteFromClipboard: async function(inputId, previewImgId) {
    try {
      let text = "";
      if (navigator.clipboard && navigator.clipboard.readText) {
        text = await navigator.clipboard.readText();
      }
      
      if (text) {
        const clean = Util.cleanImageUrl(text);
        const inputEl = document.getElementById(inputId);
        if (inputEl) {
          inputEl.value = clean;
          this.handleImageUrlInput(inputEl, previewImgId);
        }
        this.showToast("Link gambar dari Chrome/Google berhasil ditempel!", "success");
      } else {
        const inputEl = document.getElementById(inputId);
        if (inputEl) {
          inputEl.focus();
          inputEl.select();
          this.showToast("Silakan tekan Ctrl+V pada kolom URL untuk menempelkan link.", "info");
        }
      }
    } catch (e) {
      console.warn("Clipboard read permission:", e);
      const inputEl = document.getElementById(inputId);
      if (inputEl) {
        inputEl.focus();
        inputEl.select();
        this.showToast("Izin clipboard browser dibatasi. Silakan klik kolom URL dan tekan Ctrl+V.", "info");
      }
    }
  },

  // HANDLE LIVE URL TYPING / PASTING & PREVIEW
  handleImageUrlInput: function(inputEl, previewImgId) {
    if (!inputEl) return;
    const rawVal = inputEl.value;
    const cleaned = Util.cleanImageUrl(rawVal);
    if (cleaned !== rawVal) {
      inputEl.value = cleaned;
    }

    if (previewImgId) {
      const previewImg = document.getElementById(previewImgId);
      if (previewImg) {
        if (cleaned) {
          previewImg.onerror = function() {
            this.onerror = null;
            this.src = "https://via.placeholder.com/300?text=Gambar+Gagal+Dimuat";
          };
          previewImg.src = cleaned;
        } else {
          previewImg.src = "https://via.placeholder.com/100?text=Preview";
        }
      }
    }
  },

  // CLOSE MODAL HELPER
  closeModal: function(modalId) {
    const el = document.getElementById(modalId);
    if (el) el.remove();
  },

  // TOAST NOTIFICATIONS
  showToast: function(message, type = "info") {
    let container = document.getElementById("toast-container");
    if (!container) {
      container = document.createElement("div");
      container.id = "toast-container";
      document.body.appendChild(container);
    }

    let bg = "bg-slate-800 text-white";
    let icon = "fa-circle-info text-blue-400";
    if (type === "success") {
      bg = "bg-emerald-700 text-white";
      icon = "fa-circle-check text-emerald-300";
    } else if (type === "error") {
      bg = "bg-rose-700 text-white";
      icon = "fa-circle-exclamation text-rose-300";
    } else if (type === "warning") {
      bg = "bg-amber-600 text-white";
      icon = "fa-triangle-exclamation text-amber-200";
    }

    const toast = document.createElement("div");
    toast.className = `p-3.5 rounded-xl shadow-xl flex items-start gap-2.5 text-xs font-semibold ${bg} toast-animate-in border border-white/20`;
    toast.innerHTML = `
      <i class="fa-solid ${icon} text-base mt-0.5 flex-shrink-0"></i>
      <span class="flex-1 leading-snug">${Util.escapeHtml(message)}</span>
      <button onclick="this.parentElement.remove()" class="text-white/70 hover:text-white ml-2 text-sm">
        <i class="fa-solid fa-xmark"></i>
      </button>
    `;

    container.appendChild(toast);

    setTimeout(() => {
      toast.classList.remove("toast-animate-in");
      toast.classList.add("toast-animate-out");
      setTimeout(() => toast.remove(), 300);
    }, 4000);
  },

  previewImageModal: function(imageUrl, title = "Foto / Bukti Gambar") {
    if (!imageUrl) return;
    const modalHtml = `
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop bg-black/70 backdrop-blur-xs" id="img-preview-modal" onclick="App.closeModal('img-preview-modal')">
        <div class="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden modal-content-scale p-4" onclick="event.stopPropagation()">
          <div class="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
            <h4 class="text-sm font-bold text-slate-800 flex items-center gap-2">
              <i class="fa-solid fa-image text-blue-600"></i> ${Util.escapeHtml(title)}
            </h4>
            <button onclick="App.closeModal('img-preview-modal')" class="text-slate-400 hover:text-slate-700 text-lg">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>
          <div class="rounded-xl overflow-hidden bg-slate-900 flex items-center justify-center min-h-[220px]">
            <img src="${imageUrl}" class="w-full max-h-[70vh] object-contain" />
          </div>
        </div>
      </div>
    `;
    App.closeModal('img-preview-modal');
    document.body.insertAdjacentHTML('beforeend', modalHtml);
  }
};

if (typeof window !== 'undefined') {
  window.App = App;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { App };
}

// Initialize when DOM ready
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener("DOMContentLoaded", () => {
    App.init();
  });
}
