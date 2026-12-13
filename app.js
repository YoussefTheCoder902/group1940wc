(function () {
  'use strict';
  if (window.top !== window.self) {
    document.documentElement.style.display = 'none';
    return;
  }
  var config = window.SITE_CONFIG || {};
  var API = String(config.API_URL || '').replace(/\/+$/, '');
  var TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
  var ERRORS = {
    auth_cancelled: 'تم إلغاء تسجيل الدخول.',
    bad_state: 'انتهت صلاحية محاولة الدخول، أعد المحاولة.',
    auth_failed: 'فشل تسجيل الدخول، أعد المحاولة.',
  };
  var $ = function (id) {
    return document.getElementById(id);
  };
  var views = { loading: $('view-loading'), login: $('view-login'), app: $('view-app') };
  function show(name) {
    Object.keys(views).forEach(function (name) {
      views[name].classList.toggle('hidden', name !== name);
    });
    $('btn-logout').classList.toggle('hidden', name !== 'app');
    document.body.classList.toggle('is-app', name === 'app');
  }
  var toastTimer = null;
  function toast(text) {
    var toastEl = $('toast');
    toastEl.textContent = text;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.add('hidden');
    }, 4500);
  }
  var gate = (window.GATE = { API, invites: 0, defaultRequired: 0, maxRequired: 0, wantFiles: false });
  gate.loadFiles = function () {
    gate.wantFiles = true;
  };
  var RING_C = 326.73;
  gate.updateRing = function () {
    var need = gate.maxRequired > 0 ? gate.maxRequired : gate.defaultRequired;
    var ratio = need > 0 ? Math.min(1, gate.invites / need) : 1;
    var ringProgress = $('ring-fg');
    ringProgress.style.strokeDasharray = String(RING_C);
    requestAnimationFrame(function () {
      ringProgress.style.strokeDashoffset = String(RING_C * (1 - ratio));
    });
  };
  function getToken() {
    try {
      return sessionStorage.getItem('gate_token');
    } catch (e) {
      return null;
    }
  }
  function setToken(value) {
    try {
      value ? sessionStorage.setItem('gate_token', value) : sessionStorage.removeItem('gate_token');
    } catch (e) {}
  }
  function api(path, method, body) {
    var headers = { Authorization: 'Bearer ' + getToken() };
    if (body !== void 0) headers['Content-Type'] = 'application/json';
    return fetch(API + path, {
      method: method || 'GET',
      headers,
      body: body !== void 0 ? JSON.stringify(body) : void 0,
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      credentials: 'omit',
    }).then(function (response) {
      return response
        .json()
        .catch(function () {
          return {};
        })
        .then(function (body) {
          return { status: response.status, body: body };
        });
    });
  }
  function countUp(element, target) {
    var from = Number(element.textContent) || 0;
    if (from === target) {
      element.textContent = String(target);
      return;
    }
    var start = performance.now(),
      duration = 900;
    function tick(now) {
      var p = Math.min(1, (now - start) / duration);
      element.textContent = String(Math.round(from + (target - from) * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
  function render(data) {
    var url = data.user && data.user.avatarUrl;
    $('avatar').src = typeof url === 'string' && url.indexOf('https://cdn.discordapp.com/') === 0 ? url : '';
    $('uname').textContent = data.user.username;
    countUp($('count'), data.stats.total);
    $('s-real').textContent = String(data.stats.real);
    $('s-joined').textContent = String(data.stats.joined);
    $('s-left').textContent = String(data.stats.left);
    $('s-fake').textContent = String(data.stats.fake);
    gate.invites = data.stats.total;
    gate.defaultRequired = data.required;
    gate.updateRing();
    var join = $('join-link');
    var inviteUrl = String(config.SERVER_INVITE || '');
    var showJoin = !data.inGuild && /^https:\/\//.test(inviteUrl);
    join.classList.toggle('hidden', !showJoin);
    if (showJoin) join.href = inviteUrl;
  }
  function loadMe(quiet) {
    return api('/api/me')
      .then(function (response) {
        if (response.status === 401) {
          setToken(null);
          show('login');
          if (!quiet) toast('انتهت الجلسة، سجّل الدخول من جديد.');
          return;
        }
        if (response.status !== 200) {
          toast('تعذر الاتصال بالخادم، حاول لاحقا.');
          show(getToken() ? 'app' : 'login');
          return;
        }
        render(response.body);
        show('app');
        gate.loadFiles();
        if (window.playIntro) window.playIntro(response.body.user && response.body.user.username);
      })
      .catch(function () {
        toast('تعذر الاتصال بالخادم، حاول لاحقا.');
        show('login');
      });
  }
  function confetti() {
    var canvas = $('fx'),
      ctx = canvas.getContext('2d');
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    var cols = ['#ff2a3d', '#d9dde3', '#6b7280', '#ff2a3d'];
    var particles = [];
    for (var i = 0; i < 70; i++) {
      particles.push({
        x: innerWidth / 2,
        y: innerHeight * 0.6,
        vx: (Math.random() - 0.5) * 16,
        vy: -Math.random() * 16 - 4,
        s: Math.random() * 7 + 3,
        c: cols[i % cols.length],
        r: Math.random() * 6,
        vr: (Math.random() - 0.5) * 0.4,
      });
    }
    var startTime = performance.now();
    (function frame(now) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles.forEach(function (p) {
        p.vy += 0.35;
        p.x += p.vx;
        p.y += p.vy;
        p.r += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6);
        ctx.restore();
      });
      if (now - startTime < 2600) requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, canvas.width, canvas.height);
    })(startTime);
  }
  gate.api = api;
  gate.toast = toast;
  gate.getToken = getToken;
  gate.setToken = setToken;
  gate.show = show;
  gate.confetti = confetti;
  gate.loadMe = loadMe;
  $('btn-login').addEventListener('click', function () {
    window.location.href = API + '/auth/login';
  });
  $('btn-logout').addEventListener('click', function () {
    var token = getToken();
    setToken(null);
    if (token)
      fetch(API + '/api/logout', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token },
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      }).catch(function () {});
    show('login');
  });
  $('btn-refresh').addEventListener('click', function () {
    loadMe(true).then(function () {
      toast('تم تحديث الحالة.');
    });
  });
  function rain() {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var canvas = $('bg'),
      ctx = canvas.getContext('2d'),
      width,
      height,
      cols,
      drops,
      fontSize = 16;
    var chars = '01<>/{}#$%&*+=';
    function size() {
      width = canvas.width = innerWidth;
      height = canvas.height = innerHeight;
      cols = Math.min(36, Math.floor(width / (fontSize * 1.6)));
      drops = [];
      for (var i = 0; i < cols; i++) drops.push(Math.random() * -40);
      ctx.font = fontSize + 'px monospace';
    }
    size();
    addEventListener('resize', size);
    var last = 0;
    (function loop(now) {
      requestAnimationFrame(loop);
      if (now - last < 83) return;
      last = now;
      ctx.fillStyle = 'rgba(7,8,11,0.16)';
      ctx.fillRect(0, 0, width, height);
      var gap = width / cols;
      for (var i = 0; i < cols; i++) {
        var char = chars.charAt((Math.random() * chars.length) | 0);
        ctx.fillStyle = Math.random() < 0.04 ? '#ff2a3d' : 'rgba(150,160,180,0.55)';
        ctx.fillText(char, i * gap + 4, drops[i] * fontSize);
        if (drops[i] * fontSize > height && Math.random() > 0.975) drops[i] = 0;
        drops[i] += 1;
      }
    })(0);
  }
  function init() {
    $('brand').textContent = 'Group.#1940';
    $('title').textContent = config.TITLE || 'مركز التحميل';
    $('title').setAttribute('data-t', $('title').textContent);
    $('subtitle').textContent = config.SUBTITLE || '';
    document.title = 'Group.#1940';
    rain();
    var hash = location.hash.replace(/^#/, '');
    if (hash) {
      var params = new URLSearchParams(hash);
      var token = params.get('token');
      var err = params.get('error');
      history.replaceState(null, '', location.pathname + location.search);
      if (token && TOKEN_RE.test(token)) {
        setToken(token);
        try {
          sessionStorage.setItem('gate_intro', '1');
        } catch (e) {}
      } else if (err) toast(ERRORS[err] || 'حدث خطأ أثناء تسجيل الدخول.');
    }
    if (!/^https:\/\//.test(API) && !/^http:\/\/localhost/.test(API)) {
      show('login');
      toast('لم يتم ضبط عنوان الـAPI في ملف config.js');
      return;
    }
    if (getToken()) loadMe(true);
    else show('login');
  }
  init();
})();
