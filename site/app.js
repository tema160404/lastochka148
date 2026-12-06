/* Varm Russia — логика форума (хэш-роутер + localStorage).
   Демо: регистрация/вход и сообщения хранятся только в браузере. */
(function () {
  "use strict";
  var LS_DATA = "vr_forum_data_v1";
  var LS_USER = "vr_forum_user_v1";

  // --- хранилище -----------------------------------------------------------
  function loadData() {
    try {
      var raw = localStorage.getItem(LS_DATA);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    var seed = JSON.parse(JSON.stringify(window.VR_SEED));
    saveData(seed);
    return seed;
  }
  function saveData(d) { try { localStorage.setItem(LS_DATA, JSON.stringify(d)); } catch (e) {} }

  function getUser() { try { return JSON.parse(localStorage.getItem(LS_USER) || "null"); } catch (e) { return null; } }
  function setUser(u) { try { u ? localStorage.setItem(LS_USER, JSON.stringify(u)) : localStorage.removeItem(LS_USER); } catch (e) {} }

  var DATA = loadData();

  // --- утилиты -------------------------------------------------------------
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function initials(name) { return esc((name || "?").trim().slice(0, 2).toUpperCase()); }
  function boardById(id) {
    for (var i = 0; i < DATA.categories.length; i++) {
      var b = DATA.categories[i].boards.filter(function (x) { return x.id === id; })[0];
      if (b) return b;
    }
    return null;
  }
  function threadById(bid, tid) {
    return (DATA.threads[bid] || []).filter(function (t) { return t.id === tid; })[0];
  }
  function countThreads(bid) { return (DATA.threads[bid] || []).length; }
  function countPosts(bid) {
    return (DATA.threads[bid] || []).reduce(function (n, t) { return n + t.posts.length; }, 0);
  }

  var view = document.getElementById("view");

  // --- рендеры -------------------------------------------------------------
  function renderHome() {
    var u = getUser();
    var cats = DATA.categories.map(function (cat) {
      var boards = cat.boards.map(function (b) {
        return '<a class="board" href="#/b/' + b.id + '">' +
          '<div class="board__icon">' + b.icon + '</div>' +
          '<div class="board__main"><h3>' + esc(b.name) + '</h3><p>' + esc(b.desc) + '</p></div>' +
          '<div class="board__meta"><b>' + countThreads(b.id) + '</b> тем<br>' + countPosts(b.id) + ' сообщ.</div>' +
          '</a>';
      }).join("");
      return '<div class="cat"><div class="cat__title">' + esc(cat.title) + '</div>' + boards + '</div>';
    }).join("");

    var s = DATA.stats;
    view.innerHTML =
      '<section class="hero"><h1>Форум сообщества Varm&nbsp;Russia</h1>' +
      '<p>Обсуждения, гайды, заявки и новости игрового проекта.</p>' +
      '<div class="hero__stats">' +
        '<div><b>' + s.users + '</b><span>участников</span></div>' +
        '<div><b>' + s.topics + '</b><span>тем</span></div>' +
        '<div><b>' + s.posts + '</b><span>сообщений</span></div>' +
      '</div></section>' + cats;
  }

  function renderRules() {
    view.innerHTML =
      '<div class="crumbs"><a href="#/">Разделы</a> › Правила</div>' +
      '<section class="hero"><h1>Правила форума</h1>' +
      '<p>Коротко о главном для комфортного общения.</p></section>' +
      '<div class="post"><div class="post__body"><div class="post__text">' +
      '1. Уважайте участников — без оскорблений и провокаций.\n' +
      '2. Без спама, рекламы и флуда.\n' +
      '3. Пишите в профильные разделы.\n' +
      '4. Запрещены мошенничество и обман других игроков.\n' +
      '5. Администрация оставляет за собой право модерации.' +
      '</div></div></div>';
  }

  function renderBoard(bid) {
    var b = boardById(bid);
    if (!b) return renderNotFound();
    var u = getUser();
    var list = (DATA.threads[bid] || []).slice().sort(function (a, c) {
      return (c.pin ? 1 : 0) - (a.pin ? 1 : 0);
    });
    var rows = list.length ? list.map(function (t) {
      var badges = (t.pin ? '<span class="badge pin">закреплено</span>' : "") +
                   (t.hot ? '<span class="badge hot">популярно</span>' : "");
      return '<a class="thread' + (t.pin ? " pin" : "") + '" href="#/t/' + bid + '/' + t.id + '">' +
        '<div class="thread__av">' + initials(t.author) + '</div>' +
        '<div class="thread__main"><h3>' + esc(t.title) + ' ' + badges + '</h3>' +
        '<p>Автор: ' + esc(t.author) + ' · ' + t.posts.length + ' сообщ.</p></div>' +
        '<div class="thread__meta">' + esc(t.posts[t.posts.length - 1].ts) + '</div></a>';
    }).join("") : '<div class="empty">В этом разделе пока нет тем. Создайте первую!</div>';

    var newBtn = u
      ? '<button class="btn btn--primary" id="newThreadBtn">+ Новая тема</button>'
      : '<button class="btn" data-auth>Войдите, чтобы создать тему</button>';

    view.innerHTML =
      '<div class="crumbs"><a href="#/">Разделы</a> › ' + esc(b.name) + '</div>' +
      '<div class="toolbar"><h1>' + b.icon + ' ' + esc(b.name) + '</h1>' + newBtn + '</div>' +
      '<div class="threads">' + rows + '</div>';

    var nb = document.getElementById("newThreadBtn");
    if (nb) nb.addEventListener("click", function () { showNewThreadForm(bid); });
  }

  function showNewThreadForm(bid) {
    if (document.getElementById("ntForm")) return;
    var host = document.querySelector(".threads");
    if (!host) return;
    var box = document.createElement("div");
    box.className = "reply ntform";
    box.id = "ntForm";
    box.innerHTML =
      '<input id="ntTitle" placeholder="Заголовок темы" maxlength="120">' +
      '<textarea id="ntText" placeholder="Первое сообщение…"></textarea>' +
      '<div class="reply__row"><span>Новая тема</span>' +
      '<span class="btnrow"><button class="btn" id="ntCancel">Отмена</button>' +
      '<button class="btn btn--primary" id="ntCreate">Создать</button></span></div>';
    host.parentNode.insertBefore(box, host);
    document.getElementById("ntCancel").addEventListener("click", function () { box.remove(); });
    document.getElementById("ntCreate").addEventListener("click", function () {
      var title = document.getElementById("ntTitle").value.trim();
      var text = document.getElementById("ntText").value.trim();
      if (title.length < 3 || text.length < 2) return;
      var u = getUser();
      var t = { id: "u" + Date.now(), title: title, author: u.name, role: "Игрок",
        posts: [{ author: u.name, role: "Игрок", text: text, ts: "только что" }] };
      (DATA.threads[bid] = DATA.threads[bid] || []).unshift(t);
      saveData(DATA);
      location.hash = "#/t/" + bid + "/" + t.id;
    });
  }

  function renderThread(bid, tid) {
    var t = threadById(bid, tid);
    var b = boardById(bid);
    if (!t || !b) return renderNotFound();
    var u = getUser();
    var posts = t.posts.map(function (p) {
      return '<div class="post"><div class="post__side">' +
        '<div class="post__av">' + initials(p.author) + '</div>' +
        '<div class="post__author">' + esc(p.author) + '</div>' +
        '<div class="post__role">' + esc(p.role || "Игрок") + '</div></div>' +
        '<div class="post__body"><div class="post__top"><span>' + esc(p.author) +
        '</span><span>' + esc(p.ts) + '</span></div>' +
        '<div class="post__text">' + esc(p.text) + '</div></div></div>';
    }).join("");

    var replyBox = u
      ? '<div class="reply"><textarea id="replyText" placeholder="Напишите ответ…"></textarea>' +
        '<div class="reply__row"><span>Вы вошли как <b>' + esc(u.name) + '</b></span>' +
        '<button class="btn btn--primary" id="replyBtn">Ответить</button></div></div>'
      : '<div class="reply"><div class="reply__row"><span>Чтобы ответить, войдите в аккаунт.</span>' +
        '<button class="btn btn--primary" data-auth>Вход</button></div></div>';

    view.innerHTML =
      '<div class="crumbs"><a href="#/">Разделы</a> › <a href="#/b/' + bid + '">' + esc(b.name) + '</a> › Тема</div>' +
      '<div class="toolbar"><h1>' + esc(t.title) + '</h1></div>' + posts + replyBox;

    var rb = document.getElementById("replyBtn");
    if (rb) rb.addEventListener("click", function () {
      var ta = document.getElementById("replyText");
      var txt = (ta.value || "").trim();
      if (!txt) return;
      t.posts.push({ author: u.name, role: "Игрок", text: txt, ts: "только что" });
      saveData(DATA);
      renderThread(bid, tid);
    });
  }

  function renderSearch(q) {
    var ql = q.toLowerCase(), hits = [];
    Object.keys(DATA.threads).forEach(function (bid) {
      DATA.threads[bid].forEach(function (t) {
        var hay = (t.title + " " + t.posts.map(function (p) { return p.text; }).join(" ")).toLowerCase();
        if (hay.indexOf(ql) >= 0) hits.push({ bid: bid, t: t });
      });
    });
    var rows = hits.length ? hits.map(function (h) {
      return '<a class="thread" href="#/t/' + h.bid + '/' + h.t.id + '">' +
        '<div class="thread__av">' + initials(h.t.author) + '</div>' +
        '<div class="thread__main"><h3>' + esc(h.t.title) + '</h3>' +
        '<p>в разделе «' + esc((boardById(h.bid) || {}).name || "") + '»</p></div></a>';
    }).join("") : '<div class="empty">Ничего не найдено по запросу «' + esc(q) + '».</div>';
    view.innerHTML = '<div class="crumbs"><a href="#/">Разделы</a> › Поиск</div>' +
      '<div class="toolbar"><h1>Результаты: «' + esc(q) + '»</h1></div><div class="threads">' + rows + '</div>';
  }

  function renderNotFound() {
    view.innerHTML = '<div class="empty">Страница не найдена. <a href="#/" style="color:var(--accent2)">На главную</a></div>';
  }

  // --- авторизация (демо) --------------------------------------------------
  var modal = document.getElementById("authModal");
  var authMode = "login";
  function openAuth() { var el = document.getElementById("authErr"); if (el) { el.hidden = true; el.textContent = ""; } modal.hidden = false; }
  function closeAuth() { modal.hidden = true; }
  document.getElementById("authClose").addEventListener("click", closeAuth);
  modal.addEventListener("click", function (e) { if (e.target === modal) closeAuth(); });

  Array.prototype.forEach.call(document.querySelectorAll(".tab"), function (tab) {
    tab.addEventListener("click", function () {
      authMode = tab.getAttribute("data-mode");
      document.querySelectorAll(".tab").forEach(function (x) { x.classList.remove("is-active"); });
      tab.classList.add("is-active");
      document.getElementById("authTitle").textContent = authMode === "login" ? "Вход" : "Регистрация";
      document.getElementById("authSubmit").textContent = authMode === "login" ? "Войти" : "Зарегистрироваться";
    });
  });

  function showAuthErr(msg) {
    var el = document.getElementById("authErr");
    el.textContent = msg; el.hidden = false;
  }
  function clearAuthErr() { var el = document.getElementById("authErr"); el.hidden = true; el.textContent = ""; }

  document.getElementById("authForm").addEventListener("submit", function (e) {
    e.preventDefault();
    clearAuthErr();
    var name = document.getElementById("authName").value.trim();
    var pass = document.getElementById("authPass").value;
    if (name.length < 2 || pass.length < 4) { showAuthErr("Ник — от 2 символов, пароль — от 4."); return; }
    // ДЕМО: учётки хранятся только локально в браузере; сервера/передачи нет.
    var accounts = {};
    try { accounts = JSON.parse(localStorage.getItem("vr_accounts_v1") || "{}"); } catch (e2) {}
    if (authMode === "register") {
      if (accounts[name]) { showAuthErr("Такой ник уже занят в этом браузере."); return; }
      accounts[name] = { pass: pass };
      localStorage.setItem("vr_accounts_v1", JSON.stringify(accounts));
    } else {
      if (!accounts[name] || accounts[name].pass !== pass) { showAuthErr("Неверный ник или пароль (демо-аккаунт в этом браузере)."); return; }
    }
    setUser({ name: name });
    document.getElementById("authForm").reset();
    closeAuth();
    renderAuthSlot();
    route();
  });

  function renderAuthSlot() {
    var slot = document.getElementById("authSlot");
    var u = getUser();
    if (u) {
      slot.innerHTML = '<span class="user-chip"><span class="user-chip__av">' + initials(u.name) +
        '</span>' + esc(u.name) + '</span><button class="btn btn--ghost" id="logoutBtn">Выйти</button>';
      document.getElementById("logoutBtn").addEventListener("click", function () {
        setUser(null); renderAuthSlot(); route();
      });
    } else {
      slot.innerHTML = '<button class="btn btn--primary" data-auth>Вход</button>';
    }
  }

  document.addEventListener("click", function (e) {
    var el = e.target.closest ? e.target.closest("[data-auth]") : null;
    if (el) { e.preventDefault(); openAuth(); }
  });

  // --- поиск ---------------------------------------------------------------
  document.getElementById("searchForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var q = document.getElementById("searchInput").value.trim();
    if (q) location.hash = "#/search/" + encodeURIComponent(q);
  });

  // --- роутер --------------------------------------------------------------
  function route() {
    var h = location.hash.replace(/^#/, "") || "/";
    var p = h.split("/").filter(Boolean); // ["b","news"] и т.п.
    if (p.length === 0) return renderHome();
    if (p[0] === "rules") return renderRules();
    if (p[0] === "b" && p[1]) return renderBoard(p[1]);
    if (p[0] === "t" && p[1] && p[2]) return renderThread(p[1], p[2]);
    if (p[0] === "search" && p[1]) return renderSearch(decodeURIComponent(p[1]));
    return renderHome();
  }

  window.addEventListener("hashchange", route);
  document.getElementById("year").textContent = new Date().getFullYear();
  renderAuthSlot();
  route();
})();
