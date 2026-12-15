/* Single-page interactions for أثر. Report and profile examples stay on this device. */
(() => {
  const query = (selector, root = document) => root.querySelector(selector);
  const queryAll = (selector, root = document) => [
    ...root.querySelectorAll(selector),
  ];
  const readStorage = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  };
  const saveStorage = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  };

  // Keep the public landing page as the same entry point after signing in.
  const sessionKey = "ather-auth-session";
  const params = new URLSearchParams(location.search);
  let authUser = null;
  let rememberAuth = true;
  if (params.has("loggedout")) {
    rememberAuth = false;
    localStorage.removeItem(sessionKey);
    sessionStorage.removeItem(sessionKey);
  } else if (params.has("session")) {
    try {
      const user = JSON.parse(params.get("session"));
      if (user && user.id != null && user.name) {
        rememberAuth = params.get("remember") !== "0";
        authUser = {
          id: user.id,
          name: String(user.name),
          email: String(user.email || ""),
          role: String(user.role || "citizen"),
          points: Math.max(0, Number(user.points) || 0),
          avatar: typeof user.avatar === "string" ? user.avatar : "",
        };
        if (!rememberAuth) {
          localStorage.removeItem(sessionKey);
          sessionStorage.setItem(sessionKey, JSON.stringify(authUser));
        } else {
          sessionStorage.removeItem(sessionKey);
          saveStorage(sessionKey, authUser);
        }
      }
    } catch {}
  } else {
    const persistentUser = readStorage(sessionKey, null);
    const temporaryUser = (() => {
      try {
        return JSON.parse(sessionStorage.getItem(sessionKey) || "null");
      } catch {
        return null;
      }
    })();
    authUser = persistentUser || temporaryUser;
    rememberAuth = Boolean(persistentUser);
    if (!authUser) {
      const currentId = readStorage("me", null);
      const users = readStorage("u", []);
      if (currentId != null && Array.isArray(users)) {
        const user = users.find((item) => item.id === currentId);
        if (user) {
          authUser = {
            id: user.id,
            name: String(user.name || ""),
            email: String(user.email || ""),
            role: String(user.role || "citizen"),
            points: Math.max(0, Number(user.points) || 0),
            avatar: typeof user.avatar === "string" ? user.avatar : "",
          };
          rememberAuth = true;
        }
      }
    }
  }
  if (params.has("session") || params.has("loggedout"))
    history.replaceState(
      null,
      "",
      `${location.pathname}${location.hash || "#top"}`,
    );

  const appLink = (route) => {
    const identity = encodeURIComponent(JSON.stringify({ id: authUser.id }));
    return (
      "files/index.html?session=" +
      identity +
      "&remember=" +
      (rememberAuth ? "1" : "0") +
      "#" +
      route
    );
  };
  const syncAccount = () => {
    const account = query("#ather-account");
    const trigger = query("#ather-account-trigger");
    const login = query(".nav-login-btn");
    const signup = query(".nav-signup-btn");
    if (!authUser) {
      account?.style.removeProperty("display");
      if (account) account.style.display = "none";
      const sidebarLogout = query("#ather-sidebar-logout");
      if (sidebarLogout) sidebarLogout.hidden = true;
      if (login) login.style.display = "";
      if (signup) signup.style.display = "";
      return;
    }
    const sidebarLogout = query("#ather-sidebar-logout");
    if (sidebarLogout) sidebarLogout.hidden = false;
    if (account) account.style.display = "flex";
    if (login) login.style.display = "none";
    if (signup) signup.style.display = "none";
    if (trigger) {
      trigger.replaceChildren();
      const avatar = document.createElement("span");
      avatar.className = "landing-account-avatar";
      if (authUser.avatar) {
        const image = document.createElement("img");
        image.src = authUser.avatar;
        image.alt = "";
        avatar.append(image);
      } else avatar.textContent = authUser.name.trim().charAt(0) || "أ";
      const name = document.createElement("span");
      name.className = "landing-account-name";
      name.textContent = authUser.name;
      const chevron = document.createElement("span");
      chevron.className = "landing-account-chevron";
      chevron.setAttribute("aria-hidden", "true");
      chevron.textContent = "⌄";
      trigger.append(avatar, name, chevron);
      trigger.setAttribute("aria-label", `قائمة الحساب: ${authUser.name}`);
      trigger.title = authUser.name;
    }
    const accountName = query("#ather-account-name");
    const accountEmail = query("#ather-account-email");
    if (accountName) accountName.textContent = `أهلًا، ${authUser.name}`;
    if (accountEmail) accountEmail.textContent = authUser.email;
    const points = Math.max(0, Number(authUser.points) || 0);
    const levels = [
      { min: 0, next: 10, name: "مبتدئ" },
      { min: 10, next: 25, name: "مشارك" },
      { min: 25, next: 50, name: "مساهم" },
      { min: 50, next: null, name: "صانع أثر" },
    ];
    const level =
      [...levels].reverse().find((item) => points >= item.min) || levels[0];
    const pointsNode = query("#ather-account-points");
    if (pointsNode) {
      pointsNode.hidden = false;
      pointsNode.textContent = `${points} نقطة · ${level.name}`;
    }
    const progress = query("#ather-account-progress");
    if (progress) {
      progress.hidden = false;
      const track = document.createElement("span");
      track.className = "account-progress-track";
      const fill = document.createElement("i");
      fill.style.width =
        level.next === null
          ? "100%"
          : `${Math.min(100, Math.round(((points - level.min) / (level.next - level.min)) * 100))}%`;
      track.append(fill);
      const note = document.createElement("small");
      note.textContent =
        level.next === null
          ? "وصلت لأعلى مستوى"
          : `فاضلك ${level.next - points} نقطة للمستوى اللي جاي`;
      progress.replaceChildren(track, note);
    }
    const reportsLink = query('#ather-account-menu a[href="#reports"]');
    if (reportsLink) reportsLink.href = appLink("/reports");
    const sidebarReportLinks = queryAll('#ather-sidebar a[href="#reports"]');
    if (sidebarReportLinks[0]) sidebarReportLinks[0].href = appLink("/reports");
    if (sidebarReportLinks[1]) sidebarReportLinks[1].href = appLink("/new");
    const heroAction = query("#hero-main-cta");
    if (heroAction) {
      heroAction.href = appLink("/new");
      heroAction.setAttribute("aria-label", "قدّم بلاغ جديد");
      heroAction.childNodes.forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE && node.textContent.trim())
          node.textContent =
            "\n                                قدّم بلاغ جديد\n                                ";
      });
    }
    const footerAction = query("#footer-main-cta");
    if (footerAction) {
      footerAction.href = appLink("/new");
      footerAction.setAttribute("aria-label", "قدّم بلاغ جديد");
      footerAction.childNodes.forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE && node.textContent.trim())
          node.textContent =
            "\n                                    قدّم بلاغ جديد\n                                ";
      });
    }
    const footerSecondary = query("#footer-secondary-cta");
    if (footerSecondary) {
      footerSecondary.href = appLink("/reports");
      footerSecondary.textContent = "تابع بلاغاتي";
    }
    if (signup) signup.href = appLink("/new");
  };
  syncAccount();
  query("#ather-profile-edit")?.addEventListener("click", () => {
    location.href = appLink("/settings");
  });
  const logout = () => {
    localStorage.removeItem(sessionKey);
    sessionStorage.removeItem(sessionKey);
    location.href = "files/index.html#/logout";
  };
  query("#ather-logout")?.addEventListener("click", logout);
  query("#ather-sidebar-logout")?.addEventListener("click", logout);

  const darkIcon = query("#theme-toggle-dark-icon");
  const lightIcon = query("#theme-toggle-light-icon");
  const themeButton = query("#theme-toggle");
  const useDark =
    localStorage.getItem("appearance") === "dark" ||
    (localStorage.getItem("appearance") !== "light" &&
      matchMedia("(prefers-color-scheme: dark)").matches);
  const setTheme = (dark) => {
    document.documentElement.classList.toggle("dark", dark);
    darkIcon?.classList.toggle("hidden", !dark);
    lightIcon?.classList.toggle("hidden", dark);
    localStorage.setItem("appearance", dark ? "dark" : "light");
    document.cookie = `appearance=${dark ? "dark" : "light"};path=/;max-age=31536000;SameSite=Lax`;
  };
  setTheme(useDark);
  themeButton?.addEventListener("click", () =>
    setTheme(!document.documentElement.classList.contains("dark")),
  );
  query("#ather-theme-menu")?.addEventListener("click", () => {
    setTheme(!document.documentElement.classList.contains("dark"));
    query("#ather-account-menu")?.classList.remove("open");
    query("#ather-account-trigger")?.setAttribute("aria-expanded", "false");
  });

  const sidebar = query("#ather-sidebar");
  const backdrop = query("#ather-backdrop");
  const closeSidebar = () => {
    sidebar?.classList.remove("open");
    if (backdrop) backdrop.style.display = "none";
  };
  query("#ather-mobile-menu")?.addEventListener("click", () => {
    sidebar?.classList.add("open");
    if (backdrop) backdrop.style.display = "block";
  });
  backdrop?.addEventListener("click", closeSidebar);
  queryAll("#ather-sidebar a").forEach((link) =>
    link.addEventListener("click", closeSidebar),
  );

  const accountMenu = query("#ather-account-menu");
  query("#ather-account-trigger")?.addEventListener("click", (event) => {
    event.stopPropagation();
    const isOpen = accountMenu?.classList.toggle("open") ?? false;
    event.currentTarget.setAttribute("aria-expanded", String(isOpen));
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".ather-account")) {
      accountMenu?.classList.remove("open");
      query("#ather-account-trigger")?.setAttribute("aria-expanded", "false");
    }
  });

  const result = query("#report-result");
  const showResult = (message, title = "أثر") => {
    if (!result) return;
    result.classList.remove("has-report");
    result.dataset.state = title === "لا توجد نتيجة" ? "error" : "notice";
    result.replaceChildren();
    const icon = document.createElement("div");
    icon.className = "result-symbol";
    icon.innerHTML =
      '<i class="fa-regular fa-folder-open" aria-hidden="true"></i>';
    const heading = document.createElement("strong");
    heading.textContent = title;
    const copy = document.createElement("p");
    copy.textContent = message;
    result.append(icon, heading, copy);
  };
  const showReport = (report) => {
    if (!result) return;
    result.classList.add("has-report");
    const status = report.status || "قيد المراجعة";
    const statusKey = status.includes("حل")
      ? "resolved"
      : status.includes("تنفيذ")
        ? "progress"
        : status.includes("مراجعة")
          ? "review"
          : "other";
    const date =
      report.createdAt && !Number.isNaN(Date.parse(report.createdAt))
        ? new Intl.DateTimeFormat("ar-EG", { dateStyle: "long" }).format(
            new Date(report.createdAt),
          )
        : "التاريخ غير متاح";
    result.dataset.state = statusKey;
    result.replaceChildren();

    const header = document.createElement("div");
    header.className = "result-head";
    const mark = document.createElement("span");
    mark.className = "result-mark";
    mark.innerHTML =
      '<i class="fa-solid fa-clipboard-check" aria-hidden="true"></i>';
    const heading = document.createElement("div");
    heading.className = "result-heading";
    const eyebrow = document.createElement("small");
    eyebrow.textContent = "تفاصيل البلاغ";
    const id = document.createElement("strong");
    id.className = "result-id";
    id.textContent = report.id;
    heading.append(eyebrow, id);
    const badge = document.createElement("span");
    badge.className = "result-status";
    badge.textContent = status;
    header.append(mark, heading, badge);

    const title = document.createElement("h4");
    title.className = "result-title";
    title.textContent = report.title || "بلاغ بدون عنوان";
    const meta = document.createElement("div");
    meta.className = "result-meta";
    [
      ["نوع المشكلة", report.category || "مش متسجل"],
      ["تاريخ التسجيل", date],
    ].forEach(([label, value]) => {
      const cell = document.createElement("div");
      cell.className = "result-meta-cell";
      const name = document.createElement("small");
      name.textContent = label;
      const detail = document.createElement("strong");
      detail.textContent = value;
      cell.append(name, detail);
      meta.append(cell);
    });

    const place = document.createElement("div");
    place.className = "result-section";
    const placeLabel = document.createElement("small");
    placeLabel.innerHTML =
      '<i class="fa-solid fa-location-dot" aria-hidden="true"></i> المكان';
    const placeText = document.createElement("p");
    placeText.textContent = report.location || "المكان مش متسجل";
    place.append(placeLabel, placeText);

    const details = document.createElement("div");
    details.className = "result-section result-description";
    const detailsLabel = document.createElement("small");
    detailsLabel.textContent = "تفاصيل المشكلة";
    const detailsText = document.createElement("p");
    detailsText.textContent = report.details || "مفيش تفاصيل إضافية للبلاغ ده.";
    details.append(detailsLabel, detailsText);
    result.append(header, title, meta, place, details);
  };
  const locationField = query("#report-location");
  const locationStatus = query("#location-status");
  const locationButton = query("#use-my-location");
  locationButton?.addEventListener("click", () => {
    if (!navigator.geolocation) {
      if (locationStatus)
        locationStatus.textContent =
          "المتصفح لا يدعم تحديد الموقع. اكتب العنوان أو اختر نقطة توضيحية على الخريطة.";
      return;
    }
    locationButton.disabled = true;
    if (locationStatus)
      locationStatus.textContent = "بانتظار إذن الموقع من المتصفح…";
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        locationField.value = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
        locationField.dispatchEvent(new Event("input", { bubbles: true }));
        if (locationStatus)
          locationStatus.textContent =
            "تم تحديد موقعك. الإحداثيات هتتسجل مع البلاغ على الجهاز ده.";
        locationButton.disabled = false;
      },
      (error) => {
        const message =
          error.code === 1
            ? "مسمحتش بالوصول للموقع. اكتب العنوان أو استخدم الخريطة التوضيحية."
            : "تعذر تحديد الموقع الآن. اكتب العنوان أو جرّب مرة أخرى.";
        if (locationStatus) locationStatus.textContent = message;
        locationButton.disabled = false;
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  });
  const mapPicker = query("#map-picker");
  const mapOpen = query("#map-open");
  const mapSvg = query(".picker-map");
  const mapPin = query("#picker-pin");
  let pickedMapPoint = null;
  mapOpen?.addEventListener("click", () => {
    const isOpen = mapPicker?.classList.toggle("open") ?? false;
    mapOpen.setAttribute("aria-expanded", String(isOpen));
  });
  mapSvg?.addEventListener("click", (event) => {
    const box = mapSvg.getBoundingClientRect();
    const x = Math.max(
      0,
      Math.min(420, ((event.clientX - box.left) / box.width) * 420),
    );
    const y = Math.max(
      0,
      Math.min(190, ((event.clientY - box.top) / box.height) * 190),
    );
    pickedMapPoint = { x, y };
    mapPin?.setAttribute("cx", String(x));
    mapPin?.setAttribute("cy", String(y));
    mapPicker?.classList.add("has-point");
  });
  query("#map-pick-confirm")?.addEventListener("click", () => {
    if (!locationField) return;
    const point = pickedMapPoint || { x: 210, y: 95 };
    const east = Math.round((point.x / 420) * 100);
    const north = Math.round((point.y / 190) * 100);
    locationField.value = `نقطة على الخريطة (${east}٪ شرقًا، ${north}٪ شمالًا)`;
    locationField.dispatchEvent(new Event("input", { bubbles: true }));
    mapPicker?.classList.remove("open");
    mapOpen?.setAttribute("aria-expanded", "false");
  });

  const reports = readStorage("ather-reports", []);
  const reportForm = query("#report-form");
  reportForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!reportForm.checkValidity()) {
      reportForm.reportValidity();
      return;
    }
    const data = new FormData(reportForm);
    const id = `ATH-${Math.floor(100000 + Math.random() * 900000)}`;
    const record = {
      id,
      title: String(data.get("title")).trim(),
      category: String(data.get("category")),
      location: String(data.get("location")).trim(),
      details: String(data.get("details") || "").trim(),
      status: "قيد المراجعة",
      createdAt: new Date().toISOString(),
    };
    reports.unshift(record);
    saveStorage("ather-reports", reports);
    showReport(record);
    reportForm.reset();
  });
  query("#track-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const id = String(new FormData(event.currentTarget).get("reportId") || "")
      .trim()
      .toUpperCase();
    const found = readStorage("ather-reports", []).find(
      (report) => report.id === id,
    );
    if (found) showReport(found);
    else
      showResult(
        "اتأكد من الرقم وجرب تاني. البلاغات بتتسجل على الجهاز ده بس.",
        "لا توجد نتيجة",
      );
  });

  const sections = queryAll("section[id]");
  if ("IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            revealObserver.unobserve(entry.target);
          }
        }),
      { threshold: 0.12 },
    );
    queryAll("section,footer").forEach((section) => {
      section.classList.add("reveal");
      revealObserver.observe(section);
    });
    const activeObserver = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            queryAll("#ather-sidebar a").forEach((link) =>
              link.classList.toggle(
                "active",
                link.hash === `#${entry.target.id}`,
              ),
            );
          }
        }),
      { rootMargin: "-25% 0px -60% 0px" },
    );
    sections.forEach((section) => activeObserver.observe(section));
  }
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeSidebar();
      accountMenu?.classList.remove("open");
    }
  });
})();
