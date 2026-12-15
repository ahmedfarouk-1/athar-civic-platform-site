const select = (selector) => document.querySelector(selector),
  readData = (k) => JSON.parse(localStorage.getItem(k) || "null"),
  saveData = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const hashPassword = async (s) =>
  [
    ...new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
  ]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
const escapeHtml = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const today = () => new Date().toLocaleDateString("ar-EG"),
  createLogEntry = (s, by) => ({ s, by, t: today() });
const getReports = () => readData("r") || [],
  getCamps = () => readData("c") || [],
  getUsers = () => readData("u") || [];
let currentUser = null;
const statusLabels = {
  submitted: ["تم الإرسال", "#6F5C5F"],
  verified: ["تمت المراجعة", "#2B6CB0"],
  assigned: ["تم الإسناد", "#6B46C1"],
  in_progress: ["جاري الإصلاح", "#9C5B00"],
  resolved: ["تم الحل", "#2E7D4F"],
  closed: ["مغلق", "#2E7D4F"],
  reopened: ["أُعيد فتحه", "#C05621"],
  rejected: ["مرفوض", "#C53030"],
  duplicate: ["مكرر", "#6F5C5F"],
  proposed: ["مقترحة", "#6F5C5F"],
  approved: ["معتمدة", "#2B6CB0"],
  open: ["التسجيل مفتوح", "#9C5B00"],
  completed: ["اكتملت", "#2E7D4F"],
};
const categories = {
  road: "حفرة أو طريق",
  light: "إنارة",
  wire: "أسلاك مكشوفة",
  trash: "قمامة",
  water: "مياه وصرف",
  other: "أخرى",
};
// الانتقالات المسموحة: [مين يقدر, الحالة الجديدة, اسم الزر]
const allowedTransitions = {
  report: {
    submitted: [
      ["admin", "verified", "تأكيد البلاغ"],
      ["admin", "rejected", "رفض"],
      ["admin", "duplicate", "تعليم كمكرر"],
    ],
    verified: [["admin", "assigned", "إسناد للجهة"]],
    assigned: [["authority", "in_progress", "بدء الإصلاح"]],
    in_progress: [["authority", "resolved", "تم الحل"]],
    resolved: [
      ["owner", "closed", "أؤكد إن المشكلة اتحلت"],
      ["owner", "reopened", "المشكلة لسه موجودة"],
    ],
    reopened: [["admin", "assigned", "إعادة الإسناد"]],
  },
  camp: {
    proposed: [
      ["admin", "approved", "اعتماد"],
      ["admin", "rejected", "رفض"],
    ],
    approved: [["owner", "open", "فتح التسجيل"]],
    open: [["owner", "completed", "إنهاء الحملة"]],
  },
};
const iconPaths = {
  h: "M3 11l9-8 9 8v10h-6v-6H9v6H3z",
  p: "M12 5v14M5 12h14",
  l: "M4 6h16M4 12h16M4 18h16",
  g: "M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 10c0 6-8 11-8 11z",
  s: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  u: "M20 21v-2a8 8 0 0 0-16 0v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
};
const roleCodes = { citizen: "c", authority: "t", admin: "a" },
  roleLabels = {
    citizen: "بلاغاتي",
    authority: "المهام المسندة",
    admin: "كل البلاغات",
  };
const navigationItems = [
  ["/", "الرئيسية", iconPaths.h, "cta"],
  ["/new", "بلاغ جديد", iconPaths.p, "c"],
  ["/reports", 0, iconPaths.l, "cta"],
  ["/admin", "الإدارة", iconPaths.s, "a"],
  ["/settings", "حسابي", iconPaths.u, "cta"],
];
const LEVELS = [
  { min: 0, next: 10, name: "مبتدئ", icon: "fa-seedling" },
  { min: 10, next: 25, name: "مشارك", icon: "fa-leaf" },
  { min: 25, next: 50, name: "مساهم", icon: "fa-tree" },
  { min: 50, next: null, name: "صانع أثر", icon: "fa-trophy" },
];
const getLevelDetails = (value) => {
  const points = Math.max(0, Number(value) || 0);
  let level = LEVELS[0];
  for (const item of LEVELS) {
    if (points >= item.min) level = item;
    else break;
  }
  return {
    ...level,
    points,
    remaining: level.next === null ? 0 : Math.max(0, level.next - points),
    progress:
      level.next === null
        ? 100
        : Math.min(
            100,
            Math.round(((points - level.min) / (level.next - level.min)) * 100),
          ),
  };
};
const renderAvatar = (user, cls = "account-avatar") =>
  `<span class="${cls}">${user.avatar ? `<img src="${escapeHtml(user.avatar)}" alt="صورة ${escapeHtml(user.name)}">` : escapeHtml(user.name.trim().charAt(0))}</span>`;
const savedAppearance = localStorage.getItem("appearance");
document.documentElement.classList.toggle(
  "dark",
  savedAppearance === "dark" ||
    (savedAppearance === null &&
      matchMedia("(prefers-color-scheme: dark)").matches),
);

async function seedDemoData() {
  const existing = getUsers();
  if (existing.length) {
    const cleaned = existing.map((user) => {
      const { nid, ...safe } = user;
      return {
        ...safe,
        points: Number(safe.points) || 0,
        st: safe.st === "pending" ? "verified" : safe.st,
      };
    });
    saveData("u", cleaned);
    return;
  }
  const p = await hashPassword("123456"),
    createdAt = new Date().toISOString();
  saveData("u", [
    {
      id: 1,
      name: "منى أحمد",
      email: "mona@demo.com",
      phone: "01012345678",
      pw: p,
      role: "citizen",
      st: "verified",
      points: 0,
      createdAt,
    },
    {
      id: 2,
      name: "وحدة الصيانة المحلية",
      email: "auth@demo.com",
      phone: "01000000002",
      pw: p,
      role: "authority",
      st: "verified",
      points: 0,
      createdAt,
    },
    {
      id: 3,
      name: "مدير المنصة",
      email: "admin@demo.com",
      phone: "01000000003",
      pw: p,
      role: "admin",
      st: "verified",
      points: 0,
      createdAt,
    },
  ]);
  saveData("r", [
    {
      id: 1,
      uid: 1,
      title: "حفرة عميقة أمام المدرسة",
      cat: "road",
      desc: "حفرة قطرها حوالي متر وبتعطل السيارات والأطفال.",
      addr: "شارع المدرسة الابتدائية",
      lat: "",
      lng: "",
      img: "",
      st: "in_progress",
      at: today(),
      log: [
        createLogEntry("submitted", "منى أحمد"),
        createLogEntry("verified", "مدير المنصة"),
        createLogEntry("assigned", "مدير المنصة"),
        createLogEntry("in_progress", "وحدة الصيانة المحلية"),
      ],
    },
    {
      id: 2,
      uid: 1,
      title: "أسلاك كهرباء مكشوفة بجوار الجامع",
      cat: "wire",
      desc: "سلك مكشوف على الأرض بعد المطر، خطر على المارة.",
      addr: "شارع الجامع الكبير",
      lat: "",
      lng: "",
      img: "",
      st: "submitted",
      at: today(),
      log: [createLogEntry("submitted", "منى أحمد")],
    },
    {
      id: 3,
      uid: 1,
      title: "تراكم قمامة عند ناصية الشارع",
      cat: "trash",
      desc: "القمامة متراكمة بقالها أسبوع.",
      addr: "ناصية شارع السوق",
      lat: "",
      lng: "",
      img: "",
      st: "resolved",
      at: today(),
      log: [
        createLogEntry("submitted", "منى أحمد"),
        createLogEntry("verified", "مدير المنصة"),
        createLogEntry("assigned", "مدير المنصة"),
        createLogEntry("in_progress", "وحدة الصيانة المحلية"),
        createLogEntry("resolved", "وحدة الصيانة المحلية"),
      ],
    },
  ]);
  saveData("c", [
    {
      id: 1,
      uid: 1,
      title: "حملة تنظيف شارع المدرسة",
      place: "شارع المدرسة الابتدائية",
      date: "2026-12-25",
      need: 15,
      vol: [],
      st: "open",
      log: [
        createLogEntry("proposed", "منى أحمد"),
        createLogEntry("approved", "مدير المنصة"),
        createLogEntry("open", "منى أحمد"),
      ],
    },
  ]);
}
const isRemembered = () => localStorage.getItem("currentUser") !== null;
const saveCurrentUser = (id, remember) => {
  if (remember) {
    saveData("currentUser", id);
    sessionStorage.removeItem("currentUser");
  } else {
    localStorage.removeItem("currentUser");
    sessionStorage.setItem("currentUser", String(id));
  }
};
const accountSession = new URLSearchParams(location.search);
if (accountSession.has("session")) {
  try {
    const identity = JSON.parse(accountSession.readData("session"));
    if (identity?.id != null)
      saveCurrentUser(identity.id, accountSession.readData("remember") === "1");
  } catch {}
  try {
    history.replaceState(null, "", location.pathname + location.hash);
  } catch {}
}
const getCurrentUser = () => {
  const id =
    readData("currentUser") ??
    (sessionStorage.getItem("currentUser") === null
      ? null
      : Number(sessionStorage.getItem("currentUser")));
  return getUsers().find((u) => u.id === id);
};
const navigateHome = (user, remember = true) => {
  if (user) {
    const profile = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      points: Number(user.points) || 0,
      avatar: user.avatar || "",
    };
    location.href = `../Athar.html?session=${encodeURIComponent(JSON.stringify(profile))}&remember=${remember ? "1" : "0"}#top`;
  } else location.href = "../Athar.html?loggedout=1#top";
};
const renderStatusBadge = (s) =>
  `<span class="bd" style="--c:${statusLabels[s][1]}">${statusLabels[s][0]}</span>`;
const getVisibleReports = () =>
  getReports().filter(
    (r) =>
      currentUser.role === "admin" ||
      (currentUser.role === "citizen" && r.uid === currentUser.id) ||
      (currentUser.role === "authority" &&
        ["assigned", "in_progress", "resolved", "closed"].includes(r.st)),
  );
const isResolved = (r) => ["resolved", "closed"].includes(r.st);
const addPoints = (uid, amount) => {
  const users = getUsers(),
    user = users.find((x) => x.id === uid);
  if (!user) return;
  user.points = (Number(user.points) || 0) + amount;
  saveData("u", users);
  if (currentUser?.id === uid) currentUser = user;
};
const row = (r) =>
  `<a class="row" href="#/report/${r.id}"><div class="th">${r.img ? `<img src="${r.img}" alt="">` : `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${iconPaths.g}"/></svg>`}</div><div><b>${escapeHtml(r.title)}</b><small>${categories[r.cat]}، ${escapeHtml(r.addr || "موقع محدد بالـ GPS")}</small></div>${renderStatusBadge(r.st)}</a>`;
const fld = (n, l, a = "") =>
  `<label>${l}${/type=password/.test(a) ? `<span class="password-field"><input name="${n}" ${a}><button class="password-toggle" type="button" aria-label="إظهار كلمة السر" aria-pressed="false" title="إظهار كلمة السر"><i class="fa-solid fa-eye" aria-hidden="true"></i><span>إظهار كلمة السر</span></button></span>` : `<input name="${n}" ${a}`}<small class="err" data-e="${n}"></small></label>`;
const showErrors = (f, e) => {
  f.querySelectorAll("[data-e]").forEach(
    (s) => (s.textContent = e[s.dataset.e] || ""),
  );
  return Object.keys(e).length;
};
const renderActions = (k, o) =>
  (allowedTransitions[k][o.st] || [])
    .filter(
      ([w]) =>
        w === currentUser.role || (w === "owner" && o.uid === currentUser.id),
    )
    .map(
      ([, n, l]) =>
        `<button class="btn ${/rejected|reopened|duplicate/.test(n) ? "ghost" : ""}" data-a="mv:${k}:${o.id}:${n}">${l}</button>`,
    )
    .join(" ");
const resizeImage = (f) =>
  new Promise((res) => {
    const r = new FileReader();
    r.onload = () => {
      const i = new Image();
      i.onload = () => {
        const k = Math.min(1, 640 / i.width),
          c = document.createElement("canvas");
        c.width = i.width * k;
        c.height = i.height * k;
        c.getContext("2d").drawImage(i, 0, 0, c.width, c.height);
        res(c.toDataURL("image/jpeg", 0.7));
      };
      i.src = r.result;
    };
    r.readAsDataURL(f);
  });
function toast(m) {
  const t = select("#toast");
  t.textContent = m;
  t.className = "showErrors";
  setTimeout(() => (t.className = ""), 2600);
}

/* ---------- الصفحات ---------- */
const loginV =
  () => `<div class="auth-page"><div class="auth-egypt-bg" aria-hidden="true"><span>𓂀</span><span>☥</span><span>𓆣</span><span>𓇳</span><span>𓅓</span><span>𓊃</span><span>𓋹</span><span>𓉐</span></div><button class="appearance-toggle" data-a="theme" aria-label="تبديل المظهر">◐</button><div class="auth-layout auth-single">
  <section class="auth-column"><a class="auth-brand" href="../Athar.html"><img class="auth-brand-image" src="../ather-icon.svg?v=3" alt="أثر" /></a>
    <div class="auth-heading"><span class="auth-kicker">أهلًا بيك تاني</span><h1>تسجيل الدخول</h1><p>اكتب بياناتك عشان تتابع بلاغاتك وتشارك في تحسين منطقتك.</p></div>
    <section class="auth-card"><form data-f="login" class="form auth-form" novalidate>${fld("email", "البريد الإلكتروني", "type=email autocomplete=email")}${fld("pw", "كلمة المرور", "type=password autocomplete=current-password")}<label class="remember-row"><input name="remember" type="checkbox"><span>تذكرني</span></label><button class="btn auth-submit">تسجيل الدخول <span aria-hidden="true">←</span></button></form>
      <p class="auth-switch">ليس لديك حساب؟ <a href="#/register">إنشاء حساب جديد</a></p>
    </section><a class="back-home" href="../Athar.html">العودة للصفحة الرئيسية</a>
  </section></div></div>`;
const regV =
  () => `<div class="auth-page"><div class="auth-egypt-bg" aria-hidden="true"><span>𓂀</span><span>☥</span><span>𓆣</span><span>𓇳</span><span>𓅓</span><span>𓊃</span><span>𓋹</span><span>𓉐</span></div><button class="appearance-toggle" data-a="theme" aria-label="تبديل المظهر">◐</button><div class="auth-layout auth-single">
  <section class="auth-column"><a class="auth-brand" href="../Athar.html"><img class="auth-brand-image" src="../ather-icon.svg?v=3" alt="أثر" /></a>
    <div class="auth-heading"><span class="auth-kicker">مشاركة موثوقة</span><h1>إنشاء حساب جديد</h1><p>خطوة بسيطة لتشارك في تحسين منطقتك.</p></div>
    <section class="auth-card"><form data-f="reg" class="form auth-form" novalidate>${fld("name", "اسمك الكامل", "autocomplete=name")}${fld("email", "البريد الإلكتروني", "type=email autocomplete=email")}${fld("phone", "رقم الموبايل (اختياري)", "inputmode=numeric maxlength=11 placeholder=01xxxxxxxxx")}${fld("pw", "كلمة السر (6 حروف على الأقل)", "type=password autocomplete=new-password")}${fld("pwConfirm", "أكد كلمة السر", "type=password autocomplete=new-password")}<button class="btn auth-submit">إنشاء حساب <span aria-hidden="true">←</span></button></form>
      <p class="auth-switch">لديك حساب بالفعل؟ <a href="#/">تسجيل الدخول</a></p>
    </section><a class="back-home" href="../Athar.html">العودة للصفحة الرئيسية</a>
  </section></div></div>`;
const shell = (c, p) => {
  const q = p === "report" ? "reports" : p;
  const bottomRoutes =
    currentUser.role === "citizen"
      ? [
          ["/reports", "بلاغاتي", iconPaths.l],
          ["/new", "بلاغ جديد", iconPaths.p],
          ["/settings", "حسابي", iconPaths.u],
        ]
      : currentUser.role === "admin"
        ? [
            ["/reports", "البلاغات", iconPaths.l],
            ["/admin", "الإدارة", iconPaths.s],
            ["/settings", "حسابي", iconPaths.u],
          ]
        : [
            ["/reports", "مهامي", iconPaths.l],
            ["/camps", "الحملات", iconPaths.g],
            ["/settings", "حسابي", iconPaths.u],
          ];
  const navItems = bottomRoutes
    .map(
      (n) =>
        `<a href="#${n[0]}" class="${"/" + q === n[0] ? "on" : ""}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${n[2]}"/></svg><span>${n[1]}</span></a>`,
    )
    .join("");
  const level = getLevelDetails(currentUser.points);
  const menuLinks = `${currentUser.role === "admin" ? '<a href="#/admin">الإدارة</a>' : ""}<a href="#/settings">إعدادات الحساب</a>`;
  return `<div class="shell"><div class="main"><header class="app-header"><div class="app-header-inner"><a class="app-brand" href="#/" data-a="landing" aria-label="أثر - الرئيسية"><img class="app-brand-image" src="../ather-icon.svg?v=3" alt="أثر" /></a><span class="sp"></span><div class="account-wrap"><button class="account-trigger" data-a="account" aria-haspopup="true" aria-expanded="false">${renderAvatar(currentUser)}<span class="account-name">${escapeHtml(currentUser.name)}</span><span class="account-chevron">⌄</span></button><div class="account-menu"><div class="account-menu-head"><div class="account-menu-person">${renderAvatar(currentUser)}<div><b>${escapeHtml(currentUser.name)}</b><small>${escapeHtml(currentUser.email)}</small></div></div><div class="account-level-row"><span><i class="fa-solid ${level.icon}" aria-hidden="true"></i> ${level.name}</span><b>${level.points} نقطة</b></div><div class="account-level-track"><i style="width:${level.progress}%"></i></div><small class="next-level-note">${level.next === null ? "وصلت لأعلى مستوى!" : `فاضلك ${level.remaining} نقطة للمستوى اللي جاي`}</small></div>${menuLinks}<button class="logout-action" data-a="out"><i class="fa-solid fa-arrow-right-from-bracket" aria-hidden="true"></i> تسجيل الخروج</button></div></div><button class="ic theme-action" data-a="theme" aria-label="غيّر المظهر"><i class="fa-solid ${document.documentElement.classList.contains("dark") ? "fa-sun" : "fa-moon"}" aria-hidden="true"></i></button></div></header><main>${c}</main><nav class="mobile-nav" aria-label="التنقل">${navItems}</nav></div></div>`;
};
function home() {
  const v = getVisibleReports(),
    open = v.filter(
      (x) => !isResolved(x) && !["rejected", "duplicate"].includes(x.st),
    ).length,
    solved = v.filter(isResolved).length,
    featured =
      v.find(
        (x) => !isResolved(x) && !["rejected", "duplicate"].includes(x.st),
      ) || v[0];
  const lead =
    currentUser.role === "admin"
      ? "تابع البلاغات والحسابات من مكان واحد."
      : currentUser.role === "authority"
        ? "راجع البلاغات اللي عند فريقك وحدّث حالة الإصلاح."
        : "كل بلاغ واضح بيقرّبنا من حل أسرع.";
  const latest =
    v.slice(0, 3).map(row).join("") ||
    `<div class="empty-state compact"><span class="empty-icon">${currentUser.role === "citizen" ? "⌖" : "✓"}</span><div><b>${currentUser.role === "citizen" ? "ابدأ بأول بلاغ في منطقتك" : "مفيش بلاغات للعرض دلوقتي"}</b><p>${currentUser.role === "citizen" ? "ضيف مكان المشكلة وتفاصيلها، وتابع اللي بيحصل فيها من هنا." : "أي بلاغ جديد هتلاقيه هنا."}</p></div>${currentUser.role === "citizen" ? '<a class="btn sm" href="#/new">قدّم بلاغ</a>' : ""}</div>`;
  const level = getLevelDetails(currentUser.points);
  return `<section class="dash-hero"><div class="dash-intro"><span class="eyebrow"><i></i> لوحة أثر بتاعتك</span><h1>أهلًا ${escapeHtml(currentUser.name.split(" ")[0])}</h1><p>${lead}</p><div class="dash-actions">${currentUser.role === "citizen" ? '<a class="btn" href="#/new"><span>＋</span> بلاغ جديد</a>' : ""}<a class="btn ghost" href="#/reports">شوف البلاغات <span>←</span></a></div></div><div class="dash-visual" aria-label="خريطة توضيحية للبلاغات"><svg viewBox="0 0 440 250" role="img" aria-label="شوارع الحي ومواقع البلاغات"><path class="map-block" d="M18 24h112l38 36H48zM203 25h103l-35 36h-99zM332 24h89v48h-89zM30 93h108l27 35H21zM207 95h93l-34 37h-95zM339 100h74v44h-74zM29 162h109l28 35H48zM212 165h93l-36 36h-95zM336 170h83v49h-83z"/><path class="map-road" d="M-8 85c70-15 124 16 189 6s126-27 267-4M-10 151c78 20 138-12 210 3s151 27 245 5M179-5c-12 65 15 102 3 155s-11 81 9 117M318-8c-20 56 5 103-11 152s-8 79 6 111"/><path class="map-road-center" d="M-8 85c70-15 124 16 189 6s126-27 267-4M-10 151c78 20 138-12 210 3s151 27 245 5M179-5c-12 65 15 102 3 155s-11 81 9 117M318-8c-20 56 5 103-11 152s-8 79 6 111"/><g class="map-pin" transform="translate(110 53)"><path d="M18 0a18 18 0 0 0-18 18c0 14 18 36 18 36s18-22 18-36A18 18 0 0 0 18 0Z"/><circle cx="18" cy="18" r="6"/></g><g class="map-pin second" transform="translate(286 141)"><path d="M14 0A14 14 0 0 0 0 14c0 11 14 28 14 28s14-17 14-28A14 14 0 0 0 14 0Z"/><circle cx="14" cy="14" r="5"/></g></svg><div class="map-note">${featured ? `<span class="live-dot"></span><span><small>${escapeHtml(categories[featured.cat])} · ${escapeHtml(featured.addr || "مكان البلاغ")}</small><b>${escapeHtml(featured.title)}</b></span><strong>${escapeHtml(statusLabels[featured.st][0])}</strong>` : '<span class="live-dot"></span><span><small>خريطة البلاغات</small><b>النقط هتظهر أول ما البلاغات تتسجل</b></span>'}</div><div class="map-caption"><span>⌖</span> توزيع توضيحي للبلاغات</div></div></section>
  <section class="dashboard-stats"><article class="stat-card"><span class="stat-symbol">▤</span><div><small>إجمالي البلاغات</small><b>${v.length}</b></div><span class="stat-foot">بلاغ مسجل</span></article><article class="stat-card warm"><span class="stat-symbol">◷</span><div><small>قيد المتابعة</small><b>${open}</b></div><span class="stat-foot">تحديث مستمر</span></article><article class="stat-card green"><span class="stat-symbol">✓</span><div><small>تم حلها</small><b>${solved}</b></div><span class="stat-foot">أثر واضح</span></article></section>
  <section class="dash-columns"><div class="dash-panel"><div class="panel-heading"><div><span class="eyebrow">آخر اللي حصل</span><h2>بلاغاتك الأخيرة</h2></div><a href="#/reports">شوف الكل ←</a></div>${latest}</div><aside class="dash-side"><div class="points-card"><div class="points-card-top">${renderAvatar(currentUser, "points-avatar")}<div><small>مستواك دلوقتي</small><b><i class="fa-solid ${level.icon}" aria-hidden="true"></i> ${level.name}</b></div><strong><i class="fa-solid fa-star" aria-hidden="true"></i> ${level.points} نقطة</strong></div><div class="account-level-track"><i style="width:${level.progress}%"></i></div><small>${level.next === null ? "وصلت لأعلى مستوى" : `فاضلك ${level.remaining} نقطة عشان توصل للمستوى اللي جاي`}</small></div><div class="guide-card"><span class="guide-mark">𓂀</span><small>نصيحة سريعة</small><h2>بلاغ واضح، حل أسرع</h2><p>اكتب اللي حصل وحدد المكان وارفع صورة تساعد فريق الصيانة يوصل للمشكلة.</p><a href="#/new">يلا قدّم بلاغ <span>←</span></a></div><div class="privacy-note"><span>♧</span><p><b>خصوصيتك محفوظة</b><br>موقعك مش هيتطلب غير لما تختار تستخدمه.</p></div></aside></section>`;
}
function form() {
  if (currentUser.st !== "verified")
    return '<div class="card"><h2>حسابك قيد المراجعة</h2><p>بنراجع بطاقتك. هتقدر تبلّغ أول ما الإدارة تأكد حسابك.</p></div>';
  return `<h1>بلاغ جديد</h1><p class="mu">كل البيانات دي بتساعد الجهة توصل للمشكلة أسرع.</p><form data-f="rep" class="card form" novalidate><label>نوع المشكلة<select name="cat">${Object.entries(
    categories,
  )
    .map(([k, v]) => `<option value="${k}">${v}</option>`)
    .join(
      "",
    )}</select></label>${fld("title", "عنوان قصير", "maxlength=60")}<label>وصف المشكلة<textarea name="desc" rows="3"></textarea><small class="err" data-e="desc"></small></label><label>صورة للمشكلة<input name="photo" type="file" accept="image/*" capture="environment"><small class="err" data-e="photo"></small></label><div><button type="button" class="btn ghost" data-a="geo">حدد موقعي تلقائيًا</button><div id="geo" class="mu" aria-live="polite"></div><input type="hidden" name="lat"><input type="hidden" name="lng"></div><br>${fld("addr", "أو اكتب العنوان / أقرب علامة", "")}<small class="err" data-e="loc"></small><button class="btn">إرسال البلاغ</button></form>`;
}
const fil = () => {
  const q = (select("#q")?.value || "").trim(),
    s = select("#fs")?.value,
    c = select("#fc")?.value;
  return getVisibleReports().filter(
    (r) =>
      (!q || (r.title + r.addr + r.desc).includes(q)) &&
      (!s || r.st === s) &&
      (!c || r.cat === c),
  );
};
const rows = () =>
  fil().map(row).join("") ||
  '<div class="empty-state"><span class="empty-icon">⌕</span><div><b>مفيش بلاغات مطابقة</b><p>جرّب تغيّر البحث أو الفلتر، أو أضف بلاغًا جديدًا.</p></div><a class="btn sm" href="#/new">بلاغ جديد</a></div>';
const list = () =>
  `<h1>${roleLabels[currentUser.role]}</h1><div class="bar"><input id="q" type="search" placeholder="ابحث بالعنوان أو المكان" aria-label="بحث"><select id="fs" aria-label="فلتر الحالة"><option value="">كل الحالات</option>${["submitted", "verified", "assigned", "in_progress", "resolved", "closed", "reopened", "rejected", "duplicate"].map((k) => `<option value="${k}">${statusLabels[k][0]}</option>`).join("")}</select><select id="fc" aria-label="فلتر النوع"><option value="">كل الأنواع</option>${Object.entries(
    categories,
  )
    .map(([k, v]) => `<option value="${k}">${v}</option>`)
    .join(
      "",
    )}</select><button class="btn ghost" data-a="xl">تصدير Excel</button></div><div id="rows">${rows()}</div>`;
function detail(id) {
  const r = getReports().find((x) => x.id == id);
  if (!r)
    return '<div class="card"><h2>الصفحة مش موجودة</h2><a href="#/">ارجع للرئيسية</a></div>';
  const map = r.lat
    ? `<iframe title="موقع البلاغ" src="https://www.openstreetmap.org/export/embed.html?bbox=${+r.lng - 0.003},${+r.lat - 0.002},${+r.lng + 0.003},${+r.lat + 0.002}&marker=${r.lat},${r.lng}"></iframe>`
    : "";
  const canDel =
    currentUser.role === "admin" ||
    (r.uid === currentUser.id && r.st === "submitted");
  return `<a href="#/reports">رجوع للقائمة</a><div class="card" style="margin-top:12px"><h1>${escapeHtml(r.title)}</h1>${renderStatusBadge(r.st)}<p>${escapeHtml(r.desc)}</p><small class="mu">${categories[r.cat]}، ${escapeHtml(r.addr || "موقع GPS")}، ${r.at}</small>${r.img ? `<img class="pic" src="${r.img}" alt="صورة المشكلة">` : ""}${map}</div><div class="card"><h2>تتبع الحالة</h2><ul class="tl">${r.log.map((l) => `<li><b>${statusLabels[l.s][0]}</b><small>${escapeHtml(l.by)}، ${l.t}</small></li>`).join("")}</ul>${renderActions("report", r)} ${canDel ? `<button class="btn ghost" data-a="del:${r.id}">حذف البلاغ</button>` : ""}</div>`;
}
function camps() {
  const campForm =
    currentUser.role === "citizen" && currentUser.st === "verified"
      ? `<details class="card"><summary>اقترح حملة جديدة</summary><form data-f="camp" class="form" novalidate>${fld("title", "اسم الحملة")}${fld("place", "المكان")}${fld("date", "التاريخ", "type=date")}${fld("need", "عدد المتطوعين المطلوب", "type=number min=1")}<button class="btn">إرسال للاعتماد</button></form></details>`
      : "";
  return `<h1>الحملات المجتمعية</h1><p class="mu">اقترح حملة تنظيف أو إصلاح بسيطة وشارك مع جيرانك.</p>${campForm}${
    getCamps()
      .filter(
        (c) =>
          currentUser.role === "admin" ||
          c.st !== "proposed" ||
          c.uid === currentUser.id,
      )
      .map(
        (c) =>
          `<div class="card"><h2>${escapeHtml(c.title)}</h2>${renderStatusBadge(c.st)}<p>${escapeHtml(c.place)}، ${escapeHtml(c.date)}<br>المتطوعين: ${c.vol.length} من ${c.need}</p>${c.st === "open" && currentUser.role === "citizen" && c.uid !== currentUser.id && !c.vol.includes(currentUser.id) ? `<button class="btn" data-a="join:${c.id}">أنا هشارك</button> ` : ""}${c.vol.includes(currentUser.id) ? '<small class="mu">إنت مسجل في الحملة دي. </small>' : ""}${renderActions("camp", c)}</div>`,
      )
      .join("") || '<div class="card">مفيش حملات لسه.</div>'
  }`;
}
function settings() {
  const level = getLevelDetails(currentUser.points),
    since = currentUser.createdAt
      ? `بقالك معانا من ${new Date(currentUser.createdAt).toLocaleDateString("ar-EG")}`
      : "إنت جزء من أثر";
  return `<section class="profile-settings"><div class="settings-head"><span class="eyebrow">حسابك في أثر</span><h1>حسابك وإعداداتك</h1><p class="mu">عدّل بياناتك واختار صورة تميز حسابك.</p></div><div class="profile-summary"><label class="profile-photo-control" for="profile-photo-input" title="غيّر صورتك">${renderAvatar(currentUser, "profile-avatar")}<span><i class="fa-solid fa-pen" aria-hidden="true"></i></span><input id="profile-photo-input" type="file" accept="image/*" hidden></label><small class="photo-hint">دوس على الصورة عشان تغيّرها، وهتتحفظ لوحدها</small><h2>${escapeHtml(currentUser.name)}</h2><p>${escapeHtml(currentUser.email)}</p><div class="profile-rank"><span><i class="fa-solid ${level.icon}" aria-hidden="true"></i> ${level.name}</span><b><i class="fa-solid fa-star" aria-hidden="true"></i> ${level.points} نقطة</b></div><small class="member-since">${since}</small></div><div class="settings-tabs" role="tablist"><button type="button" class="active" data-a="settingsTab:info" role="tab" aria-selected="true">بياناتك</button><button type="button" data-a="settingsTab:password" role="tab" aria-selected="false">كلمة السر</button></div><form data-f="settings" data-settings-panel="info" class="card form settings-form" novalidate><label>اسمك الكامل<input name="name" autocomplete="name" value="${escapeHtml(currentUser.name)}"><small class="err" data-e="name"></small></label><label>البريد الإلكتروني<input value="${escapeHtml(currentUser.email)}" disabled><small>البريد ده مينفعش يتغير.</small></label><label>رقم الموبايل<input name="phone" inputmode="numeric" maxlength="11" value="${escapeHtml(currentUser.phone || "")}" placeholder="01xxxxxxxxx"><small class="err" data-e="phone"></small></label><button class="btn">احفظ التغييرات</button></form><form data-f="password" data-settings-panel="password" class="card form settings-form" hidden novalidate>${fld("currentPw", "كلمة السر الحالية", "type=password autocomplete=current-password")}${fld("newPw", "كلمة السر الجديدة (8 حروف على الأقل)", "type=password autocomplete=new-password")}${fld("confirmPw", "أكد كلمة السر الجديدة", "type=password autocomplete=new-password")}<button class="btn">حدّث كلمة السر</button><div class="password-tips"><b>نصيحة لكلمة سر قوية</b><span>• خليها 8 حروف على الأقل</span><span>• اخلط حروف وأرقام ورموز</span><span>• متستخدمش معلومات شخصية</span></div></form></section>`;
}
function admin() {
  const r = getReports(),
    u = getUsers(),
    mx = Math.max(
      1,
      ...Object.keys(categories).map(
        (k) => r.filter((x) => x.cat === k).length,
      ),
    );
  return `<h1>لوحة الإدارة</h1><div class="grid">${[
    ["إجمالي البلاغات", r.length],
    [
      "نسبة الحل",
      (r.length
        ? Math.round((r.filter(isResolved).length / r.length) * 100)
        : 0) + "%",
    ],
    ["المستخدمين", u.length],
    ["الحملات", getCamps().length],
  ]
    .map(([l, v]) => `<div class="card kpi"><b>${v}</b>${l}</div>`)
    .join(
      "",
    )}</div><div class="card"><h2>البلاغات حسب النوع</h2>${Object.entries(
    categories,
  )
    .map(([k, v]) => {
      const n = r.filter((x) => x.cat === k).length;
      return `<div class="cat"><span>${v}</span><i style="width:${(n / mx) * 50}%"></i>${n}</div>`;
    })
    .join(
      "",
    )}</div><div class="card"><h2>المستخدمون</h2>${u.map((x) => `<div class="cat"><span>${escapeHtml(x.name)} (${x.role})</span>${x.id !== currentUser.id ? `<button class="btn sm ghost" data-a="du:${x.id}">حذف</button>` : ""}</div>`).join("")}</div>`;
}

/* ---------- الراوتر ---------- */
function render() {
  const [, p, id] = (location.hash.slice(1) || "/").split("/");
  if (p === "logout") {
    localStorage.removeItem("currentUser");
    sessionStorage.removeItem("currentUser");
    navigateHome(null);
    return;
  }
  currentUser = getCurrentUser();
  if (currentUser && !p) {
    navigateHome(currentUser, isRemembered());
    return;
  }
  if (!currentUser) {
    select("#app").innerHTML = p === "register" ? regV() : loginV();
    return;
  }
  const V = {
    "": home,
    reports: list,
    report: () => detail(id),
    new: form,
    camps,
    admin,
    settings,
  };
  const v =
    p === "admin" && currentUser.role !== "admin" ? home : V[p || ""] || home;
  select("#app").innerHTML = shell(v(), p || "");
}
/* ---------- الأحداث ---------- */
const actionHandlers = {
  out() {
    localStorage.removeItem("currentUser");
    sessionStorage.removeItem("currentUser");
    navigateHome(null);
  },
  landing() {
    navigateHome(getCurrentUser(), isRemembered());
  },
  menu() {
    select("#sb").classList.toggle("open");
  },
  account() {
    const m = select(".account-menu"),
      b = select(".account-trigger"),
      open = m?.classList.toggle("open") || false;
    b?.setAttribute("aria-expanded", String(open));
  },
  theme() {
    const dark = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("appearance", dark ? "dark" : "light");
    const icon = select(".theme-action i");
    if (icon) icon.className = `fa-solid ${dark ? "fa-sun" : "fa-moon"}`;
  },
  settingsTab(which) {
    document
      .querySelectorAll("[data-settings-panel]")
      .forEach(
        (panel) => (panel.hidden = panel.dataset.settingsPanel !== which),
      );
    document.querySelectorAll(".settings-tabs [role=tab]").forEach((tab) => {
      const active = tab.dataset.a.endsWith(which);
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
    });
  },
  big() {
    document.body.classList.toggle("big");
  },
  demo(e) {
    const user = getUsers().find((u) => u.email === e);
    if (!user) return;
    saveCurrentUser(user.id, true);
    navigateHome(user, true);
  },
  mv(k, id, n) {
    const key = k === "report" ? "r" : "c",
      L = readData(key),
      o = L.find((x) => x.id == id);
    if (!o) return;
    o.st = n;
    o.log.push(createLogEntry(n, currentUser.name));
    if (k === "report" && n === "verified" && !o.pointsAwarded) {
      o.pointsAwarded = true;
      addPoints(o.uid, 10);
    }
    saveData(key, L);
    toast(
      k === "report" && n === "verified"
        ? "اتراجع البلاغ واتضافت 10 نقط لصاحبه"
        : "اتحدّثت حالة البلاغ",
    );
    render();
  },
  join(id) {
    const L = getCamps(),
      c = L.find((x) => x.id == id);
    if (!c || c.vol.includes(currentUser.id)) return;
    c.vol.push(currentUser.id);
    saveData("c", L);
    addPoints(currentUser.id, 5);
    toast("سجلناك في الحملة، وكسبت 5 نقط");
    render();
  },
  del(id) {
    saveData(
      "r",
      getReports().filter((x) => x.id != id),
    );
    toast("تم حذف البلاغ");
    location.hash = "/reports";
  },
  du(id) {
    saveData(
      "u",
      getUsers().filter((u) => u.id != id),
    );
    render();
  },
  xl() {
    if (!window.XLSX) return toast("تصدير Excel محتاج اتصال بالإنترنت");
    const d = fil().map((r) => ({
        رقم: r.id,
        العنوان: r.title,
        النوع: categories[r.cat],
        الحالة: statusLabels[r.st][0],
        المكان: r.addr,
        التاريخ: r.at,
      })),
      w = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(w, XLSX.utils.json_to_sheet(d), "Reports");
    XLSX.writeFile(w, "reports.xlsx");
  },
  geo() {
    const o = select("#geo");
    if (!navigator.geolocation) {
      o.textContent = "المتصفح مش بيدعم تحديد الموقع. اكتب العنوان.";
      return;
    }
    o.textContent = "بنحدد موقعك...";
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const a = p.coords.latitude,
          b = p.coords.longitude;
        select("[name=lat]").value = a;
        select("[name=lng]").value = b;
        o.innerHTML = `تم تحديد موقعك بنجاح.<iframe title="موقعك على الخريطة" src="https://www.openstreetmap.org/export/embed.html?bbox=${b - 0.003},${a - 0.002},${b + 0.003},${a + 0.002}&marker=${a},${b}"></iframe>`;
      },
      () => {
        o.textContent =
          "مقدرناش نوصل لموقعك. اسمح بالوصول للموقع من إعدادات المتصفح أو اكتب العنوان.";
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  },
};
const formHandlers = {
  async login(f) {
    const d = Object.fromEntries(new FormData(f)),
      u = getUsers().find((x) => x.email === d.email.trim()),
      e = {};
    if (!u || u.pw !== (await hashPassword(d.pw)))
      e.pw = "البريد أو كلمة المرور مش مظبوطين";
    if (showErrors(f, e)) return;
    const remember = f.elements.remember.checked;
    saveCurrentUser(u.id, remember);
    navigateHome(u, remember);
  },
  async reg(f) {
    const d = Object.fromEntries(new FormData(f)),
      e = {};
    if (d.name.trim().length < 3) e.name = "اكتب اسمك الكامل";
    if (!/^\S+@\S+\.\S+$/.test(d.email)) e.email = "البريد الإلكتروني مش صحيح";
    else if (getUsers().some((u) => u.email === d.email))
      e.email = "البريد ده مسجل قبل كده";
    if (d.phone && !/^01\d{9}$/.test(d.phone))
      e.phone = "رقم الموبايل 11 رقم ويبدأ بـ 01";
    if (d.pw.length < 6) e.pw = "كلمة المرور 6 أحرف على الأقل";
    if (d.pwConfirm !== d.pw) e.pwConfirm = "كلمتا المرور غير متطابقتين";
    if (showErrors(f, e)) return;
    const L = getUsers(),
      u = {
        id: Math.max(0, ...L.map((x) => x.id)) + 1,
        name: d.name.trim(),
        email: d.email,
        phone: d.phone,
        pw: await hashPassword(d.pw),
        role: "citizen",
        st: "verified",
        points: 0,
        createdAt: new Date().toISOString(),
      };
    L.push(u);
    saveData("u", L);
    saveCurrentUser(u.id, true);
    navigateHome(u, true);
  },
  async rep(f) {
    const d = Object.fromEntries(new FormData(f)),
      e = {};
    if (d.title.trim().length < 5) e.title = "اكتب عنوان من 5 حروف على الأقل";
    if (d.desc.trim().length < 10) e.desc = "اوصف المشكلة في جملة أو اتنين";
    if (!d.photo.size) e.photo = "ضيف صورة للمشكلة";
    if (!d.lat && d.addr.trim().length < 4)
      e.loc = "حدد موقعك تلقائيًا أو اكتب العنوان";
    if (showErrors(f, e)) return;
    const L = getReports(),
      id = Math.max(0, ...L.map((x) => x.id)) + 1;
    L.unshift({
      id,
      uid: currentUser.id,
      title: d.title.trim(),
      cat: d.cat,
      desc: d.desc.trim(),
      addr: d.addr.trim(),
      lat: d.lat,
      lng: d.lng,
      img: await resizeImage(d.photo),
      st: "submitted",
      at: today(),
      log: [createLogEntry("submitted", currentUser.name)],
    });
    saveData("r", L);
    toast("تم إرسال البلاغ");
    location.hash = "/report/" + id;
  },
  async settings(f) {
    const d = Object.fromEntries(new FormData(f)),
      e = {};
    if (d.name.trim().length < 3) e.name = "اكتب اسمك بشكل أوضح";
    if (d.phone && !/^01\d{9}$/.test(d.phone))
      e.phone = "رقم الموبايل لازم يبقى 11 رقم ويبدأ بـ 01";
    if (showErrors(f, e)) return;
    const L = getUsers(),
      u = L.find((x) => x.id === currentUser.id),
      photo = select("#profile-photo-input")?.files?.[0];
    u.name = d.name.trim();
    u.phone = (d.phone || "").trim();
    if (photo) u.avatar = await resizeImage(photo);
    saveData("u", L);
    currentUser = u;
    toast("حفظنا التغييرات بتاعتك");
    render();
  },
  async password(f) {
    const d = Object.fromEntries(new FormData(f)),
      e = {};
    if ((await hashPassword(d.currentPw)) !== currentUser.pw)
      e.currentPw = "كلمة السر الحالية مش مظبوطة";
    if ((d.newPw || "").length < 8) e.newPw = "خلي كلمة السر 8 حروف على الأقل";
    if (d.confirmPw !== d.newPw) e.confirmPw = "كلمتا السر مش زي بعض";
    if (showErrors(f, e)) return;
    const L = getUsers(),
      u = L.find((x) => x.id === currentUser.id);
    u.pw = await hashPassword(d.newPw);
    saveData("u", L);
    currentUser = u;
    toast("اتحدّثت كلمة السر");
    render();
  },
  camp(f) {
    const d = Object.fromEntries(new FormData(f)),
      e = {};
    if (d.title.trim().length < 4) e.title = "اكتب اسم الحملة";
    if (!d.place.trim()) e.place = "اكتب المكان";
    if (!d.date) e.date = "اختار التاريخ";
    if (!(+d.need > 0)) e.need = "اكتب عدد صحيح";
    if (showErrors(f, e)) return;
    const L = getCamps();
    L.push({
      id: Math.max(0, ...L.map((x) => x.id)) + 1,
      uid: currentUser.id,
      title: d.title.trim(),
      place: d.place.trim(),
      date: d.date,
      need: +d.need,
      vol: [],
      st: "proposed",
      log: [createLogEntry("proposed", currentUser.name)],
    });
    saveData("c", L);
    toast("تم إرسال الحملة للاعتماد");
    render();
  },
};
document.addEventListener("click", (e) => {
  const toggle = e.target.closest(".password-toggle");
  if (toggle) {
    const input = toggle.parentElement.querySelector("input"),
      visible = input.type === "password";
    input.type = visible ? "text" : "password";
    toggle.setAttribute(
      "aria-label",
      visible ? "إخفاء كلمة السر" : "إظهار كلمة السر",
    );
    toggle.setAttribute(
      "title",
      visible ? "إخفاء كلمة السر" : "إظهار كلمة السر",
    );
    toggle.setAttribute("aria-pressed", String(visible));
    toggle.innerHTML = `<i class="fa-solid ${visible ? "fa-eye-slash" : "fa-eye"}" aria-hidden="true"></i><span>${visible ? "إخفاء كلمة السر" : "إظهار كلمة السر"}</span>`;
  }
  const a = e.target.closest("[data-a]");
  if (a) {
    const [fn, ...x] = a.dataset.a.split(":");
    if (fn === "landing") e.preventDefault();
    actionHandlers[fn]?.(...x);
  }
  if (!e.target.closest(".account-wrap")) {
    select(".account-menu")?.classList.remove("open");
    select(".account-trigger")?.setAttribute("aria-expanded", "false");
  }
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  formHandlers[e.target.dataset.f]?.(e.target);
});
document.addEventListener("input", (e) => {
  if (e.target.matches("#q,#fs,#fc")) select("#rows").innerHTML = rows();
});
document.addEventListener("change", async (e) => {
  if (e.target.matches("#profile-photo-input") && e.target.files?.[0]) {
    const img = await resizeImage(e.target.files[0]),
      users = getUsers(),
      user = users.find((x) => x.id === currentUser.id);
    if (!user) return;
    user.avatar = img;
    saveData("u", users);
    currentUser = user;
    document
      .querySelectorAll(".profile-avatar,.account-avatar,.points-avatar")
      .forEach(
        (avatar) =>
          (avatar.innerHTML = `<img src="${img}" alt="صورتك الشخصية">`),
      );
    toast("اتحدّثت صورتك");
  }
});
window.addEventListener("hashchange", render);
seedDemoData().then(render);

