/* =========================================================
   HAL 工坊 · app.js
   SPA 外壳、路由、首页、课程、速查、CubeMX、进度
   ========================================================= */
(function () {
  'use strict';
  const HAL = window.HAL;
  const icon = HAL.icon;
  const esc = HAL.esc;

  function logoMarkup() {
    return '<svg viewBox="0 0 40 40" fill="none" aria-hidden="true">' +
      '<rect x="4.5" y="4.5" width="31" height="31" rx="9" fill="rgba(200,103,69,.10)" stroke="rgba(200,103,69,.55)"/>' +
      '<path d="M11 25.5 16.2 14l4.1 8.2L26 12.5l3 13" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="11" cy="25.5" r="1.8" fill="currentColor"/><circle cx="29" cy="25.5" r="1.8" fill="#b8862f"/>' +
      '</svg>';
  }

  class App {
    constructor() {
      this.app = document.getElementById('app');
      this.openChapters = new Set(['start']);
      this.pageCleanup = null;
      this.currentLesson = null;
      this.currentRoute = null;
      this.libFilter = 'all';
      this._toastTimer = null;
      this.initTheme();
      this.renderShell();
      this.bindShellEvents();
      this.route();
      window.addEventListener('hashchange', () => this.route());
      window.addEventListener('hal:store', () => this.updateSidebarProgress());
    }

    /* =========================================================
       theme
       ========================================================= */
    initTheme() {
      let theme = 'light';
      try { theme = localStorage.getItem('hal-theme-v2') || 'light'; } catch (e) { /* ignore */ }
      document.documentElement.setAttribute('data-theme', theme);
      this.theme = theme;
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', theme === 'light' ? '#f7f3ea' : '#1b1916');
    }
    toggleTheme() {
      this.theme = this.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', this.theme);
      try { localStorage.setItem('hal-theme-v2', this.theme); } catch (e) { /* ignore */ }
      const btn = document.getElementById('theme-btn');
      if (btn) {
        btn.innerHTML = icon(this.theme === 'dark' ? 'sun' : 'moon');
        btn.setAttribute('aria-label', this.theme === 'dark' ? '切换到浅色模式' : '切换到深色模式');
      }
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', this.theme === 'light' ? '#f7f3ea' : '#1b1916');
    }

    /* =========================================================
       shell
       ========================================================= */
    renderShell() {
      const navItems = [
        { id: 'home', href: '#/', icon: 'home', label: '首页', routes: ['home'] },
        { id: 'learn', href: '#/learn', icon: 'book', label: '课程库', routes: ['learn', 'lesson'] },
        { id: 'lab', href: '#/lab', icon: 'flask', label: '虚拟实验室', routes: ['lab'] },
        { id: 'reference', href: '#/reference', icon: 'code', label: 'HAL 速查', routes: ['reference'] },
        { id: 'cubemx', href: '#/cubemx', icon: 'sliders', label: 'CubeMX 指南', routes: ['cubemx'] },
        { id: 'progress', href: '#/progress', icon: 'trophy', label: '学习进度', routes: ['progress'] }
      ];
      this.app.innerHTML =
        '<div class="app-shell">' +
          '<aside class="sidebar" id="sidebar" aria-label="主导航">' +
            '<a class="brand" href="#/" aria-label="HAL 工坊首页">' +
              '<span class="brand-mark">' + logoMarkup() + '</span>' +
              '<span class="brand-text"><span class="brand-name">HAL <em>工坊</em></span><span class="brand-sub">STM32 interactive lab</span></span>' +
            '</a>' +
            '<div class="sidebar-scroll">' +
              '<div class="nav-section">' +
                '<div class="nav-label">学习空间</div>' +
                '<nav class="nav-list" aria-label="页面导航">' +
                  navItems.map(n => '<a class="nav-item" data-nav="' + n.id + '" href="' + n.href + '">' + icon(n.icon) + '<span>' + n.label + '</span></a>').join('') +
                '</nav>' +
              '</div>' +
              '<div class="nav-section">' +
                '<div class="nav-label">课程目录 <span id="course-count"></span></div>' +
                '<div class="course-tree" id="course-tree"></div>' +
              '</div>' +
            '</div>' +
            '<div class="sidebar-footer">' +
              '<a class="sidebar-progress" href="#/progress" style="display:block">' +
                '<div class="sidebar-progress-top"><span>总进度</span><strong id="sidebar-percent">0%</strong></div>' +
                '<div class="mini-bar"><span id="sidebar-bar" style="width:0%"></span></div>' +
                '<div class="sidebar-progress-note"><b id="sidebar-done">0</b> / <span id="sidebar-total">0</span> 节课完成 · 继续加油</div>' +
              '</a>' +
            '</div>' +
          '</aside>' +
          '<div class="sidebar-backdrop" id="sidebar-backdrop"></div>' +
          '<div class="main-shell">' +
            '<header class="topbar">' +
              '<div class="topbar-left">' +
                '<button class="icon-btn mobile-menu-btn" id="mobile-menu" aria-label="打开导航">' + icon('menu') + '</button>' +
                '<div class="breadcrumbs" id="breadcrumbs"></div>' +
              '</div>' +
              '<div class="topbar-actions">' +
                '<button class="search-trigger" id="search-trigger" aria-label="搜索课程与函数">' + icon('search') + '<span>搜索课程与函数</span><kbd>Ctrl K</kbd></button>' +
                '<button class="icon-btn" id="theme-btn" aria-label="切换主题">' + icon(this.theme === 'dark' ? 'sun' : 'moon') + '</button>' +
                '<a class="btn btn-sm btn-primary topbar-lab-btn" id="topbar-cta" href="#/lab">' + icon('flask') + '<span>开始实验</span></a>' +
              '</div>' +
            '</header>' +
            '<main class="page" id="main-content"></main>' +
          '</div>' +
        '</div>';
      this.main = document.getElementById('main-content');
      this.sidebar = document.getElementById('sidebar');
      this.renderCourseTree();
      this.updateSidebarProgress();
      this.updateTopbarCTA();
      // remove boot screen remnants
      const boot = document.querySelector('.boot-screen');
      if (boot) boot.remove();
    }

    bindShellEvents() {
      document.getElementById('mobile-menu').addEventListener('click', () => {
        document.body.classList.toggle('nav-open');
      });
      document.getElementById('sidebar-backdrop').addEventListener('click', () => {
        document.body.classList.remove('nav-open');
      });
      document.getElementById('theme-btn').addEventListener('click', () => this.toggleTheme());
      document.getElementById('search-trigger').addEventListener('click', () => this.openSearch());
      const tree = document.getElementById('course-tree');
      tree.addEventListener('click', (e) => {
        const btn = e.target.closest('.tree-chapter-btn');
        if (!btn) return;
        e.preventDefault();
        const id = btn.dataset.chapter;
        if (this.openChapters.has(id)) this.openChapters.delete(id);
        else this.openChapters.add(id);
        this.renderCourseTree();
      });
      this.sidebar.addEventListener('click', (e) => {
        const link = e.target.closest('a[href^="#/"]');
        if (link && window.innerWidth <= 860) document.body.classList.remove('nav-open');
      });
      this.main.addEventListener('click', (e) => {
        const link = e.target.closest('a[href^="#/"]');
        if (link && window.innerWidth <= 860) document.body.classList.remove('nav-open');
      });
      document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
          e.preventDefault();
          this.openSearch();
        }
        if (e.key === 'Escape') document.body.classList.remove('nav-open');
      });
    }

    updateTopbarCTA() {
      const cta = document.getElementById('topbar-cta');
      if (!cta) return;
      const onLab = this.currentRoute && this.currentRoute.name === 'lab';
      cta.href = onLab ? '#/learn' : '#/lab';
      cta.innerHTML = onLab ? icon('book') + '<span>回到课程</span>' : icon('flask') + '<span>开始实验</span>';
    }

    updateBreadcrumbs(items) {
      const el = document.getElementById('breadcrumbs');
      if (!el) return;
      el.innerHTML = items.map(function (item, i) {
        const last = i === items.length - 1;
        const content = item.href && !last ? '<a class="crumb-parent" href="' + item.href + '">' + esc(item.label) + '</a>' : '<span class="current">' + esc(item.label) + '</span>';
        return content + (last ? '' : icon('chevron-right'));
      }).join('');
    }

    navActive(id) {
      document.querySelectorAll('.nav-item').forEach(function (el) {
        el.classList.toggle('is-active', el.dataset.nav === id);
      });
    }

    renderCourseTree() {
      const host = document.getElementById('course-tree');
      if (!host) return;
      const store = HAL.store.get();
      host.innerHTML = HAL.CHAPTERS.map(function (ch) {
        const total = ch.lessons.length;
        const done = ch.lessons.filter(function (id) {
          return store.lessons[id] && store.lessons[id].done;
        }).length;
        const pct = total ? Math.round(done / total * 100) : 0;
        const open = this.openChapters.has(ch.id);
        return '<div class="tree-chapter' + (open ? ' is-open' : '') + '" style="--chapter-color:' + ch.color + '">' +
          '<button class="tree-chapter-btn" data-chapter="' + ch.id + '" aria-expanded="' + open + '">' +
            '<span class="ch-dot"></span><span class="tree-chapter-name">' + esc(ch.name) + '</span>' +
            '<span class="mono" style="font-size:9px;color:var(--text-4)">' + done + '/' + total + '</span>' +
            icon('chevron-down') +
          '</button>' +
          '<div class="tree-lessons">' +
            ch.lessons.map(function (id) {
              const l = HAL.getLesson(id);
              if (!l) return '';
              const rec = store.lessons[id] || {};
              const active = this.currentLesson === id;
              return '<a class="tree-lesson' + (active ? ' is-active' : '') + (rec.done ? ' is-done' : '') + '" href="#/lesson/' + encodeURIComponent(id) + '"' + (active ? ' aria-current="page"' : '') + '>' +
                '<span class="les-idx">' + HAL.lessonNo(id) + '</span><span>' + esc(l.title) + '</span>' + icon('check', 'les-check') + '</a>';
            }, this).join('') +
          '</div>' +
          '<div class="tree-progress"><span style="width:' + pct + '%"></span></div>' +
        '</div>';
      }, this).join('');
      const count = document.getElementById('course-count');
      if (count) count.textContent = HAL.orderedLessons().length + ' 课';
    }

    updateSidebarProgress() {
      const stats = HAL.getProgressStats();
      const percentEl = document.getElementById('sidebar-percent');
      if (!percentEl) return;
      percentEl.textContent = stats.percent + '%';
      document.getElementById('sidebar-bar').style.width = stats.percent + '%';
      document.getElementById('sidebar-done').textContent = stats.done;
      document.getElementById('sidebar-total').textContent = stats.total;
      this.renderCourseTree();
    }

    /* =========================================================
       routing
       ========================================================= */
    parseHash() {
      const raw = (location.hash || '#/').replace(/^#/, '') || '/';
      const qIndex = raw.indexOf('?');
      const path = qIndex >= 0 ? raw.slice(0, qIndex) : raw;
      const query = {};
      if (qIndex >= 0) {
        const params = new URLSearchParams(raw.slice(qIndex + 1));
        params.forEach(function (v, k) { query[k] = v; });
      }
      const segs = path.split('/').filter(Boolean);
      if (!segs.length) return { name: 'home', path: path, segs: segs, query: query };
      if (segs[0] === 'lesson' && segs[1]) return { name: 'lesson', id: decodeURIComponent(segs[1]), path: path, segs: segs, query: query };
      if (['learn', 'lab', 'reference', 'cubemx', 'progress'].includes(segs[0])) return { name: segs[0], path: path, segs: segs, query: query };
      return { name: 'notfound', path: path, segs: segs, query: query };
    }

    route() {
      if (this.pageCleanup) {
        try { this.pageCleanup(); } catch (e) { console.error(e); }
        this.pageCleanup = null;
      }
      const route = this.parseHash();
      this.currentRoute = route;
      const onLab = route.name === 'lab';
      document.body.classList.toggle('lab-mode', onLab);
      document.body.classList.remove('nav-open');
      this.currentLesson = route.name === 'lesson' ? route.id : null;
      this.navActive(route.name === 'lesson' ? 'learn' : route.name);
      this.updateTopbarCTA();
      this.main.className = 'page' + (onLab ? ' lab-page-host' : '');
      this.main.innerHTML = '';
      window.scrollTo(0, 0);

      switch (route.name) {
        case 'home':
          this.updateBreadcrumbs([{ label: '首页' }]);
          document.title = 'HAL 工坊 · STM32 交互实验室';
          this.renderHome(route);
          break;
        case 'learn':
          this.updateBreadcrumbs([{ label: '课程', href: '#/learn' }, { label: '课程库' }]);
          document.title = '课程库 · HAL 工坊';
          this.renderLibrary(route);
          break;
        case 'lesson': {
          const lesson = HAL.getLesson(route.id);
          if (!lesson) { this.renderNotFound(route); break; }
          const ch = HAL.getChapterByLesson(route.id);
          this.openChapters.add(ch ? ch.id : 'start');
          this.updateBreadcrumbs([{ label: '课程', href: '#/learn' }, { label: ch ? ch.name : '课程' , href: '#/learn' }, { label: lesson.title }]);
          document.title = lesson.title + ' · HAL 工坊';
          this.renderLesson(lesson, route);
          break;
        }
        case 'lab':
          this.updateBreadcrumbs([{ label: '虚拟实验室' }]);
          document.title = '虚拟实验室 · HAL 工坊';
          this.renderLab(route);
          break;
        case 'reference':
          this.updateBreadcrumbs([{ label: 'HAL 速查' }]);
          document.title = 'HAL 函数速查 · HAL 工坊';
          this.renderReference(route);
          break;
        case 'cubemx':
          this.updateBreadcrumbs([{ label: 'CubeMX 指南' }]);
          document.title = 'CubeMX 指南 · HAL 工坊';
          this.renderCubeMX(route);
          break;
        case 'progress':
          this.updateBreadcrumbs([{ label: '学习进度' }]);
          document.title = '学习进度 · HAL 工坊';
          this.renderProgress(route);
          break;
        default:
          this.renderNotFound(route);
      }
      // update course tree after currentLesson may have changed
      this.renderCourseTree();
      this.updateSidebarProgress();
    }

    navigate(hash) {
      if (location.hash === hash) {
        this.route();
      } else {
        location.hash = hash;
      }
    }

    /* =========================================================
       home
       ========================================================= */
    heroBoardSVG() {
      const pin = function (x, y, side) {
        return '<circle cx="' + x + '" cy="' + y + '" r="4" fill="#0a1922" stroke="#d6a647" stroke-width="1.2"/><circle cx="' + x + '" cy="' + y + '" r="1.4" fill="#071018"/>';
      };
      let pins = '';
      for (let i = 0; i < 11; i++) {
        pins += pin(92, 130 + i * 22, 'l');
        pins += pin(348, 130 + i * 22, 'r');
      }
      return '<svg class="hero-board" viewBox="0 0 440 520" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
        '<defs>' +
          '<linearGradient id="heroBoardGrad" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#124873"/><stop offset=".55" stop-color="#0b2c51"/><stop offset="1" stop-color="#08213c"/></linearGradient>' +
          '<filter id="heroChipGlow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="9" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
          '<linearGradient id="heroTrace" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#c86745" stop-opacity=".1"/><stop offset=".5" stop-color="#c86745" stop-opacity=".75"/><stop offset="1" stop-color="#6bb8ff" stop-opacity=".1"/></linearGradient>' +
        '</defs>' +
        '<g transform="rotate(-3 220 260)">' +
          '<rect x="60" y="40" width="320" height="440" rx="20" fill="#071019" opacity=".65" transform="translate(8,14)"/>' +
          '<rect x="60" y="40" width="320" height="440" rx="20" fill="url(#heroBoardGrad)" stroke="#2770a6"/>' +
          '<rect x="72" y="52" width="296" height="416" rx="14" stroke="#4a8db9" stroke-opacity=".35"/>' +
          '<rect x="70" y="96" width="28" height="300" rx="5" fill="#071a28" stroke="#1d3d50"/>' +
          '<rect x="342" y="96" width="28" height="300" rx="5" fill="#071a28" stroke="#1d3d50"/>' +
          pins +
          '<rect x="192" y="52" width="56" height="26" rx="4" fill="#a9b6be" stroke="#d7e0e5"/>' +
          '<rect x="201" y="59" width="38" height="10" rx="2" fill="#63727d"/>' +
          '<text x="220" y="94" text-anchor="middle" fill="#b9d4e3" font-family="monospace" font-size="9" letter-spacing="1.6">STM32F103C8T6</text>' +
          '<text x="220" y="106" text-anchor="middle" fill="#6f96b1" font-family="monospace" font-size="5.5" letter-spacing="1">HAL INTERACTIVE LAB</text>' +
          '<rect x="153" y="172" width="134" height="134" rx="7" fill="#0b0f13" stroke="#3d4a53"/>' +
          '<rect x="169" y="188" width="102" height="102" rx="4" fill="#151c22"/>' +
          '<path d="M169 200h-14M169 218h-14M169 236h-14M169 254h-14M169 272h-14M285 200h14M285 218h14M285 236h14M285 254h14M285 272h14" stroke="#86939c" stroke-width="1.6"/>' +
          '<circle cx="165" cy="184" r="2" fill="#3d4a53"/>' +
          '<text x="220" y="230" text-anchor="middle" fill="#dcecf4" font-family="monospace" font-size="9" font-weight="bold">STM32</text>' +
          '<text x="220" y="245" text-anchor="middle" fill="#a8c3d2" font-family="monospace" font-size="9">F103C8T6</text>' +
          '<text x="220" y="262" text-anchor="middle" fill="#5f8197" font-family="monospace" font-size="5.5">ARM CORTEX-M3</text>' +
          '<circle cx="194" cy="276" r="1.6" fill="#c86745" opacity=".8"/>' +
          '<path class="hero-trace" d="M153 210 C120 210, 115 160, 92 160" stroke="url(#heroTrace)" stroke-width="1.2"/>' +
          '<path class="hero-trace hero-trace-2" d="M287 250 C320 250, 325 300, 348 300" stroke="url(#heroTrace)" stroke-width="1.2"/>' +
          '<path class="hero-trace" d="M180 306 C180 340, 150 344, 100 344" stroke="url(#heroTrace)" stroke-width="1.1"/>' +
          '<path class="hero-trace hero-trace-2" d="M260 306 C260 336, 300 350, 348 350" stroke="url(#heroTrace)" stroke-width="1.1"/>' +
          '<circle cx="322" cy="146" r="4" fill="#ff5864" filter="url(#heroChipGlow)"/>' +
          '<text x="332" y="149" fill="#8eb2c8" font-family="monospace" font-size="6">PWR</text>' +
          '<circle cx="322" cy="164" r="4.5" fill="#83eaff" filter="url(#heroChipGlow)"/>' +
          '<text x="332" y="167" fill="#8eb2c8" font-family="monospace" font-size="6">PC13</text>' +
          '<circle cx="102" cy="426" r="12" fill="#282c2f" stroke="#4a5156"/>' +
          '<circle cx="102" cy="424" r="6.5" fill="#3b4044"/>' +
          '<text x="102" y="450" text-anchor="middle" fill="#7493a8" font-family="monospace" font-size="5.5">RESET</text>' +
          '<rect x="150" y="422" width="24" height="14" rx="2" fill="#0e2a3b" stroke="#3d6175"/>' +
          '<rect x="186" y="422" width="24" height="14" rx="2" fill="#0e2a3b" stroke="#3d6175"/>' +
          '<text x="162" y="448" text-anchor="middle" fill="#6d8ea2" font-family="monospace" font-size="5">BOOT1</text>' +
          '<text x="198" y="448" text-anchor="middle" fill="#6d8ea2" font-family="monospace" font-size="5">BOOT0</text>' +
          '<text x="220" y="466" text-anchor="middle" fill="#5f829a" font-family="monospace" font-size="5">DESIGNED FOR LEARNING</text>' +
        '</g>' +
      '</svg>';
    }

    bannerSVG() {
      return '<svg viewBox="0 0 430 250" fill="none" aria-hidden="true">' +
        '<defs><linearGradient id="bannerBoard" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#124b77"/><stop offset="1" stop-color="#092844"/></linearGradient>' +
        '<filter id="bannerGlow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>' +
        '<g transform="rotate(-4 215 125)">' +
          '<rect x="78" y="38" width="274" height="172" rx="14" fill="url(#bannerBoard)" stroke="#2e7aac"/>' +
          '<rect x="92" y="52" width="246" height="144" rx="9" stroke="#4b8db4" stroke-opacity=".35"/>' +
          '<rect x="160" y="89" width="110" height="78" rx="5" fill="#0a1015" stroke="#3c4b55"/>' +
          '<rect x="174" y="102" width="82" height="52" rx="3" fill="#171f25"/>' +
          '<text x="215" y="128" text-anchor="middle" fill="#d6edf5" font-family="monospace" font-size="7">STM32F103</text>' +
          '<text x="215" y="140" text-anchor="middle" fill="#6d9aae" font-family="monospace" font-size="5">C8T6</text>' +
          '<path d="M160 102H145M160 118H145M160 134H145M270 102H285M270 118H285M270 134H285" stroke="#8998a1" stroke-width="1.2"/>' +
          '<circle cx="120" cy="86" r="4" fill="#0a1922" stroke="#d6a647"/><circle cx="120" cy="116" r="4" fill="#0a1922" stroke="#d6a647"/><circle cx="120" cy="146" r="4" fill="#0a1922" stroke="#d6a647"/>' +
          '<circle cx="306" cy="86" r="4" fill="#0a1922" stroke="#d6a647"/><circle cx="306" cy="116" r="4" fill="#0a1922" stroke="#d6a647"/><circle cx="306" cy="146" r="4" fill="#0a1922" stroke="#d6a647"/>' +
          '<path d="M306 116 C350 116, 344 170, 371 170" stroke="#c86745" stroke-width="1.4" stroke-dasharray="4 4"/>' +
          '<circle cx="371" cy="170" r="8" fill="#ff5964" opacity=".9" filter="url(#bannerGlow)"/>' +
          '<circle cx="371" cy="170" r="17" fill="#ff5964" opacity=".15"/>' +
          '<path d="M120 146 C84 146, 92 198, 62 198" stroke="#ffb35c" stroke-width="1.2" stroke-dasharray="3 4"/>' +
          '<circle cx="62" cy="198" r="9" fill="#18272f" stroke="#ffb35c"/>' +
          '<text x="215" y="190" text-anchor="middle" fill="#6f95aa" font-family="monospace" font-size="5.5">VIRTUAL LAB · CLICK · WIRE · CODE</text>' +
        '</g>' +
      '</svg>';
    }

    renderHome() {
      const lessons = HAL.orderedLessons();
      const store = HAL.store.get();
      const stats = HAL.getProgressStats();
      const totalFunctions = (window.HAL_REFERENCE || []).length;
      const nextLesson = (function () {
        if (store.lastLesson) {
          const l = HAL.getLesson(store.lastLesson);
          if (l && !(store.lessons[store.lastLesson] || {}).done) return l;
        }
        return lessons.find(l => !(store.lessons[l.id] || {}).done) || lessons[0];
      })();
      const lastLab = store.lastLab && HAL.LAB_TEMPLATES[store.lastLab] ? HAL.LAB_TEMPLATES[store.lastLab] : null;
      this.main.innerHTML =
        '<div class="home">' +
          '<section class="hero">' +
            '<div class="hero-copy fade-up">' +
              '<div class="eyebrow">STM32F103C8T6 · HAL + CUBEMX</div>' +
              '<h1><span class="line">把 HAL 库，</span><span class="line"><span class="hl">接上电。</span></span></h1>' +
              '<p class="hero-lede">从 CubeMX 点下第一颗 LED，到看懂句柄、中断和时钟树。这里用<strong>图解 + 可运行代码 + 虚拟电路</strong>，把 STM32 的 HAL 库讲成你能亲手玩起来的东西。</p>' +
              '<div class="hero-actions">' +
                '<a class="btn btn-primary btn-lg" href="#/lesson/meet-f103">' + icon('play') + '从第一课开始</a>' +
                '<a class="btn btn-secondary btn-lg" href="#/lab">' + icon('flask') + '进入虚拟实验室</a>' +
              '</div>' +
              '<div class="hero-meta">' +
                '<span>' + icon('book') + '<b>' + lessons.length + '</b> 节交互课程</span>' +
                '<span>' + icon('flask') + '<b>' + HAL.LAB_TEMPLATE_ORDER.length + '</b> 个实验模板</span>' +
                '<span>' + icon('code') + '<b>' + totalFunctions + '</b> 个 HAL 函数</span>' +
                '<span>' + icon('check-circle') + '无需安装，浏览器直接用</span>' +
              '</div>' +
            '</div>' +
            '<div class="hero-visual">' +
              '<div class="hero-board-wrap">' + this.heroBoardSVG() + '</div>' +
              '<div class="float-card float-code">' +
                '<div class="fc-head"><i></i><i></i><i></i><span>main.c</span></div>' +
                '<div><span class="kw">HAL_GPIO_WritePin</span>(GPIOC,</div>' +
                '<div>&nbsp;&nbsp;GPIO_PIN_13, <span class="const">GPIO_PIN_RESET</span>);</div>' +
                '<div><span class="kw">HAL_Delay</span>(<span class="num">500</span>);</div>' +
                '<div class="cm">// 低电平点亮 PC13</div>' +
              '</div>' +
              '<div class="float-card float-scope">' +
                '<div class="fs-head"><span>PWM OUTPUT</span><span>1.000 kHz</span></div>' +
                '<svg viewBox="0 0 220 66" preserveAspectRatio="none">' +
                  '<defs><pattern id="heroScopeGrid" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M22 0H0V22" fill="none" stroke="rgba(110,160,180,.12)" stroke-width=".5"/></pattern></defs>' +
                  '<rect width="220" height="66" fill="url(#heroScopeGrid)"/>' +
                  '<path d="M0 48 H10 V18 H35 V48 H45 V18 H70 V48 H80 V18 H105 V48 H115 V18 H140 V48 H150 V18 H175 V48 H185 V18 H210 V48 H220" fill="none" stroke="#c86745" stroke-width="1.5"/>' +
                '</svg>' +
                '<div class="fs-stat"><span>Duty</span><b>25.0%</b><span>CCR</span><b>250</b></div>' +
              '</div>' +
            '</div>' +
          '</section>' +
          '<div class="stat-strip">' +
            '<div class="stat-item"><div class="stat-value">' + stats.done + '<em>/ ' + stats.total + '</em></div><div class="stat-label">已完成课程</div></div>' +
            '<div class="stat-item"><div class="stat-value">' + stats.percent + '<em>%</em></div><div class="stat-label">学习总进度</div></div>' +
            '<div class="stat-item"><div class="stat-value">' + stats.quizCorrect + '<em> 题</em></div><div class="stat-label">测验答对</div></div>' +
            '<div class="stat-item"><div class="stat-value">' + stats.labDone + '<em> 次</em></div><div class="stat-label">完成实验</div></div>' +
          '</div>' +
          '<section class="home-section tight"><div class="inner">' +
            '<div class="continue-row">' +
              '<a class="continue-card" href="#/lesson/' + encodeURIComponent(nextLesson.id) + '">' +
                '<div class="continue-icon">' + icon('book') + '</div>' +
                '<div class="continue-copy"><div class="kicker">继续学习</div><h3>' + esc(nextLesson.title) + '</h3><p>' + esc(nextLesson.subtitle) + '</p></div>' +
                icon('arrow-right', 'icon-sm') +
              '</a>' +
              '<a class="continue-card" href="#/lab' + (lastLab ? '?template=' + encodeURIComponent(store.lastLab) : '') + '">' +
                '<div class="continue-icon">' + icon('flask') + '</div>' +
                '<div class="continue-copy"><div class="kicker">虚拟实验室</div><h3>' + (lastLab ? esc(lastLab.name) : '从一个电路开始') + '</h3><p>' + (lastLab ? '继续上次的实验，或换一个模板' : '拖入元件，接上线，让代码跑起来') + '</p></div>' +
                icon('arrow-right', 'icon-sm') +
              '</a>' +
            '</div>' +
          '</div></section>' +
          '<section class="home-section" id="chapters"><div class="inner">' +
            '<div class="section-head">' +
              '<div><div class="eyebrow">LEARNING PATH</div><h2>一条从“点灯”到“做项目”的路</h2><p>八个章节，按真实开发流程组织。每一课都有原理、CubeMX 配置、HAL 函数和可以动手验证的代码。</p></div>' +
              '<div class="section-head-side"><a class="link-arrow" href="#/learn">查看完整课程库 ' + icon('arrow-right') + '</a></div>' +
            '</div>' +
            '<div class="chapter-grid">' +
              HAL.CHAPTERS.map((ch) => {
                const done = ch.lessons.filter(id => (store.lessons[id] || {}).done).length;
                const first = ch.lessons.find(id => !(store.lessons[id] || {}).done) || ch.lessons[0];
                const pct = Math.round(done / ch.lessons.length * 100);
                return '<a class="chapter-card" style="--ch:' + ch.color + '" href="#/lesson/' + encodeURIComponent(first) + '">' +
                  '<div class="chapter-top"><div class="chapter-icon">' + icon(ch.icon) + '</div><span class="chapter-num">CH ' + ch.no + '</span></div>' +
                  '<h3>' + esc(ch.name) + ' · ' + esc(ch.title) + '</h3>' +
                  '<p>' + esc(ch.desc) + '</p>' +
                  '<div class="chapter-foot"><span class="chapter-lessons">' + done + ' / ' + ch.lessons.length + ' 课</span><span class="chapter-progress"><span style="width:' + pct + '%"></span></span><span class="go-arrow">' + icon('arrow-right') + '</span></div>' +
                '</a>';
              }).join('') +
            '</div>' +
          '</div></section>' +
          '<section class="home-section tight"><div class="inner">' +
            '<div class="lab-banner">' +
              '<div>' +
                '<div class="eyebrow">VIRTUAL LAB · F103C8T6</div>' +
                '<h2>不接线，也能看懂电路。</h2>' +
                '<p>拖入 LED、按键、电位器、舵机、TB6612 电机驱动和旋转编码器，甚至打开面包板把 MCU 横过来插上去。为它们接线，再写 HAL 代码。虚拟 MCU 会真的执行你的程序：GPIO 会翻转，PWM 会调光，电机和编码器也会响应。</p>' +
                '<div class="lab-banner-actions">' +
                  '<a class="btn btn-primary" href="#/lab">' + icon('flask') + '进入实验室</a>' +
                  '<a class="btn btn-outline" href="#/lesson/gpio-output">' + icon('book') + '先学 GPIO 输出</a>' +
                '</div>' +
              '</div>' +
              '<div class="banner-board">' + this.bannerSVG() + '</div>' +
            '</div>' +
          '</div></section>' +
          '<section class="home-section"><div class="inner">' +
            '<div class="section-head"><div><div class="eyebrow">WHY THIS LAB</div><h2>不是又一份“函数说明”，而是可以动手的课堂</h2></div></div>' +
            '<div class="feature-grid">' +
              '<div class="feature-card"><div class="feature-icon">' + icon('activity') + '</div><h3>原理先行的交互图解</h3><p>PWM 波形、时钟树、UART 帧、I2C 时序、ADC 量化，都可以拖动参数观察变化。</p></div>' +
              '<div class="feature-card"><div class="feature-icon">' + icon('code') + '</div><h3>网页里的 C 代码仿真</h3><p>写贴近 HAL 的 C 代码，直接运行。无需装 Keil、CubeMX 或买板子。</p></div>' +
              '<div class="feature-card"><div class="feature-icon">' + icon('flask') + '</div><h3>可自由搭建的虚拟电路</h3><p>元件拖放、引脚连线、电路检查。板载 PC13 LED 也一直在线。</p></div>' +
              '<div class="feature-card"><div class="feature-icon">' + icon('check-circle') + '</div><h3>进度与测验跟着你</h3><p>自动记录完成课程和测验分数，浏览器本地保存，不上传任何数据。</p></div>' +
            '</div>' +
          '</div></section>' +
          '<footer class="site-footer"><div class="inner"><div class="sf-brand">' + logoMarkup() + '<span>HAL 工坊</span></div><p>为 STM32F103C8T6 初学者设计的 HAL + CubeMX 交互课堂。仿真用于理解逻辑，真实硬件与数据手册永远是最终依据。</p><div class="sf-links"><a href="#/learn">课程</a><a href="#/lab">实验室</a><a href="#/reference">函数速查</a><a href="#/cubemx">CubeMX</a></div></div></footer>' +
        '</div>';
    }

    /* =========================================================
       library
       ========================================================= */
    renderLibrary() {
      const store = HAL.store.get();
      const total = HAL.orderedLessons().length;
      const done = HAL.orderedLessons().filter(l => (store.lessons[l.id] || {}).done).length;
      const filters = [{ id: 'all', name: '全部', color: 'var(--primary)' }].concat(HAL.CHAPTERS.map(function (c) {
        return { id: c.id, name: c.name, color: c.color };
      }));
      this.main.innerHTML =
        '<div class="page-pad"><div class="container">' +
          '<div class="page-head page-head-row"><div><div class="eyebrow">CURRICULUM</div><h1>课程库</h1><p>从认识芯片到综合实战，20 节课覆盖 GPIO、中断、定时器、PWM、串口、ADC、I2C、SPI、DMA 和系统设计。建议按章节顺序学习，也可以直接跳到你需要的主题。</p></div>' +
            '<div class="page-head-actions"><a class="btn btn-secondary" href="#/progress">' + icon('trophy') + '学习进度 ' + done + '/' + total + '</a><a class="btn btn-primary" href="#/lab">' + icon('flask') + '打开实验室</a></div>' +
          '</div>' +
          '<div class="filter-bar" id="library-filters">' +
            '<span class="filter-label">章节</span>' +
            filters.map(function (f) {
              return '<button class="filter-chip' + (f.id === this.libFilter ? ' is-active' : '') + '" data-filter="' + f.id + '">' + esc(f.name) + '</button>';
            }, this).join('') +
          '</div>' +
          '<div class="library-list" id="library-list">' +
            HAL.CHAPTERS.map((ch) => {
              const chLessons = ch.lessons.map(id => HAL.getLesson(id)).filter(Boolean);
              const chDone = chLessons.filter(l => (store.lessons[l.id] || {}).done).length;
              return '<section class="library-chapter" data-chapter="' + ch.id + '">' +
                '<div class="library-chapter-head"><span class="ch-dot" style="width:7px;height:7px;border-radius:50%;background:' + ch.color + ';box-shadow:0 0 9px ' + ch.color + '"></span><h2>' + esc(ch.name) + ' · ' + esc(ch.title) + '</h2><span class="chapter-badge">' + chDone + '/' + chLessons.length + '</span><span class="ch-line"></span></div>' +
                '<div class="library-list">' +
                  chLessons.map(function (l) {
                    const rec = store.lessons[l.id] || {};
                    return '<a class="lesson-row' + (rec.done ? ' is-done' : '') + '" href="#/lesson/' + encodeURIComponent(l.id) + '">' +
                      '<span class="lesson-row-num">' + (rec.done ? icon('check-circle') : HAL.lessonNo(l.id)) + '</span>' +
                      '<div><h3>' + esc(l.title) + (rec.done ? ' ' + icon('check', 'done-tick') : '') + '</h3><p>' + esc(l.subtitle) + '</p></div>' +
                      '<div class="lesson-row-meta"><span>' + icon('target') + esc(l.difficulty) + '</span><span>' + icon('clock') + l.duration + ' 分钟</span></div>' +
                      '<span class="row-arrow">' + icon('arrow-right') + '</span>' +
                    '</a>';
                  }).join('') +
                '</div>' +
              '</section>';
            }).join('') +
          '</div>' +
        '</div></div>';
      const list = document.getElementById('library-list');
      const buttons = this.main.querySelectorAll('[data-filter]');
      buttons.forEach((b) => {
        b.addEventListener('click', () => {
          this.libFilter = b.dataset.filter;
          buttons.forEach(x => x.classList.toggle('is-active', x === b));
          list.querySelectorAll('[data-chapter]').forEach(function (section) {
            section.style.display = this.libFilter === 'all' || section.dataset.chapter === this.libFilter ? '' : 'none';
          }, this);
        });
      });
      if (this.libFilter !== 'all') {
        buttons.forEach(b => b.classList.toggle('is-active', b.dataset.filter === this.libFilter));
        list.querySelectorAll('[data-chapter]').forEach((section) => {
          section.style.display = section.dataset.chapter === this.libFilter ? '' : 'none';
        });
      }
    }

    /* =========================================================
       lesson
       ========================================================= */
    renderLesson(lesson, route) {
      const chapter = HAL.getChapterByLesson(lesson.id);
      const color = chapter ? chapter.color : 'var(--primary)';
      const store = HAL.store.get();
      const rec = store.lessons[lesson.id] || {};
      HAL.store.visitLesson(lesson.id);
      const all = HAL.orderedLessons();
      const idx = all.findIndex(l => l.id === lesson.id);
      const prev = idx > 0 ? all[idx - 1] : null;
      const next = idx >= 0 && idx < all.length - 1 ? all[idx + 1] : null;
      const toc = lesson.sections.map((s, i) => ({ id: s.id || ('sec-' + i), title: s.title }));
      if (lesson.functions && lesson.functions.length) toc.push({ id: 'functions', title: 'HAL 函数速查' });
      if (lesson.pitfalls && lesson.pitfalls.length) toc.push({ id: 'pitfalls', title: '常见坑' });
      if (lesson.quiz && lesson.quiz.length) toc.push({ id: 'quiz', title: '随堂测验' });
      const savedQuiz = rec.quiz;
      let sectionsHTML = lesson.sections.map((s, i) => {
        const id = s.id || ('sec-' + i);
        return '<section class="lesson-section" id="' + id + '" data-toc-target="' + id + '">' +
          '<div class="section-kicker">' + String(i + 1).padStart(2, '0') + ' · ' + (i === 0 ? '理解' : i === lesson.sections.length - 1 ? '应用' : '深入') + '</div>' +
          '<h2>' + esc(s.title) + '</h2>' +
          '<div class="prose">' + HAL.renderMarkdown(s.body) + '</div>' +
        '</section>';
      }).join('');

      const fnHTML = (lesson.functions && lesson.functions.length) ?
        '<section class="lesson-section" id="functions" data-toc-target="functions">' +
          '<div class="section-kicker">REFERENCE · HAL</div><h2>本课 HAL 函数速查</h2>' +
          '<p class="text-muted" style="font-size:12px;margin-bottom:4px">点击函数展开细节。参数、返回值和常见用法都在这里。</p>' +
          '<div class="fn-grid">' + lesson.functions.map(function (f) {
            return '<div class="fn-card"><button type="button" class="fn-head" aria-expanded="false"><span class="fn-sig"><span class="fn-ret">' + esc(f.signature.split(' ')[0]) + '</span> ' + esc(f.signature.split(' ').slice(1).join(' ')) + '</span><span class="fn-toggle">' + icon('chevron-down') + '</span></button>' +
              '<div class="fn-body"><div class="fn-desc">' + esc(f.brief) + '</div><div class="fn-detail">' + esc(f.detail) + '</div>' + (f.note ? '<div class="fn-note">' + icon('warning') + '<span>' + esc(f.note) + '</span></div>' : '') + '</div></div>';
          }).join('') + '</div>' +
        '</section>' : '';

      const pitfallsHTML = (lesson.pitfalls && lesson.pitfalls.length) ?
        '<section class="lesson-section" id="pitfalls" data-toc-target="pitfalls">' +
          '<div class="section-kicker">COMMON MISTAKES</div><h2>容易踩的坑</h2>' +
          '<div class="pitfall-list">' + lesson.pitfalls.map(function (p, i) {
            return '<div class="pitfall-item"><span class="num">' + String(i + 1).padStart(2, '0') + '</span><div><b>' + esc(p.title) + '</b><p>' + esc(p.text) + '</p></div></div>';
          }).join('') + '</div>' +
        '</section>' : '';

      const quizHTML = (lesson.quiz && lesson.quiz.length) ?
        '<section class="lesson-section" id="quiz" data-toc-target="quiz">' +
          '<div class="section-kicker">CHECK YOURSELF</div><h2>随堂测验</h2>' +
          '<p class="text-muted" style="font-size:12px">点击选项立即判分。答完所有题目后会自动保存成绩。</p>' +
          '<div class="quiz-wrap">' + lesson.quiz.map(function (q, qi) {
            return '<div class="quiz" data-quiz-index="' + qi + '">' +
              '<div class="quiz-head"><span class="quiz-index">Q' + (qi + 1) + '</span><div class="quiz-q">' + esc(q.q) + '</div></div>' +
              '<div class="quiz-options">' + q.options.map(function (o, oi) {
                return '<button class="quiz-option" data-opt="' + oi + '"><span class="opt-key">' + 'ABCD'[oi] + '</span><span>' + esc(o) + '</span></button>';
              }).join('') + '</div>' +
              '<div class="quiz-explain"></div>' +
            '</div>';
          }).join('') +
          '<div class="quiz-score" id="lesson-quiz-score"><span>答题进度</span><strong id="quiz-result">0 / ' + lesson.quiz.length + '</strong>' + (savedQuiz ? '<span style="margin-left:auto;font-size:10px;color:var(--text-4)">上次得分：' + savedQuiz.correct + ' / ' + savedQuiz.total + '</span>' : '') + '</div>' +
        '</section>' : '';

      const labCard = lesson.lab ? '<div class="aside-lab-card"><div class="alc-icon">' + icon('flask') + '</div><b>' + esc(lesson.lab.title) + '</b><p>' + esc(lesson.lab.desc) + '</p><a class="btn btn-primary btn-sm" href="#/lab?template=' + encodeURIComponent(lesson.lab.template) + '">' + icon('play') + '在实验室验证</a></div>' : '';

      this.main.innerHTML =
        '<div class="lesson-page" style="--lesson-color:' + color + '">' +
          '<div class="reading-progress"><span id="reading-bar"></span></div>' +
          '<div class="lesson-layout">' +
            '<div class="lesson-main">' +
              '<header class="lesson-hero">' +
                '<a class="lesson-back" href="#/learn">' + icon('chevron-left') + '返回课程库</a>' +
                '<div class="lesson-hero-top"><span class="lesson-chapter-badge"><span class="dot"></span>' + esc(chapter ? chapter.name + ' · ' + chapter.title : 'STM32 HAL') + '</span><span class="badge">' + esc(lesson.difficulty) + '</span>' + (rec.done ? '<span class="badge badge-green">' + icon('check') + '已完成</span>' : '') + '</div>' +
                '<h1>' + esc(lesson.title) + '</h1>' +
                '<p class="lesson-lead">' + esc(lesson.lead) + '</p>' +
                '<div class="lesson-meta"><span>' + icon('clock') + lesson.duration + ' 分钟</span><span class="sep"></span><span>' + icon('book') + '第 ' + HAL.lessonNo(lesson.id) + ' 课</span><span class="sep"></span><span>' + icon('target') + lesson.objectives.length + ' 个目标</span><span class="sep"></span><span>' + icon('code') + lesson.tags.slice(0, 2).join(' · ') + '</span>' + (savedQuiz ? '<span class="sep"></span><span class="meta-done">上次测验 ' + savedQuiz.correct + '/' + savedQuiz.total + '</span>' : '') + '</div>' +
                '<div class="lesson-objectives"><h3>学完这一课，你应该能够</h3><ul>' + lesson.objectives.map(o => '<li>' + esc(o) + '</li>').join('') + '</ul></div>' +
              '</header>' +
              '<details class="lesson-mobile-toc"><summary>本课目录 ' + icon('chevron-down') + '</summary><div class="toc-list">' + toc.map(t => '<button type="button" class="toc-link" data-scroll-to="' + t.id + '" data-toc="' + t.id + '">' + esc(t.title) + '</button>').join('') + '</div></details>' +
              '<article class="lesson-article" id="lesson-article">' + sectionsHTML + fnHTML + pitfallsHTML + quizHTML + '</article>' +
              '<div class="lesson-done-panel' + (rec.done ? ' is-done' : '') + '" id="lesson-done-panel">' +
                '<div class="done-icon">' + icon(rec.done ? 'check-circle' : 'target') + '</div>' +
                '<div><h3>' + (rec.done ? '这一课已经完成' : '学完了吗？标记一下进度') + '</h3><p>' + (rec.done ? '可以继续下一课，或去实验室验证。' : '完成课程会同步到侧边栏和学习进度页。') + '</p></div>' +
                '<button class="btn ' + (rec.done ? 'btn-secondary' : 'btn-primary') + '" id="lesson-done-btn">' + icon(rec.done ? 'check' : 'check-circle') + (rec.done ? '取消完成' : '标记为已完成') + '</button>' +
              '</div>' +
              '<nav class="lesson-pagenav" aria-label="课程导航">' +
                (prev ? '<a class="pagenav-link prev" href="#/lesson/' + encodeURIComponent(prev.id) + '"><span class="pn-label">' + icon('chevron-left') + '上一课</span><span class="pn-title">' + esc(prev.title) + '</span></a>' : '<span class="pagenav-placeholder">已经是第一课</span>') +
                (next ? '<a class="pagenav-link next" href="#/lesson/' + encodeURIComponent(next.id) + '"><span class="pn-label">下一课' + icon('chevron-right') + '</span><span class="pn-title">' + esc(next.title) + '</span></a>' : '<span class="pagenav-placeholder">课程结束 · 去实验室试试</span>') +
              '</nav>' +
            '</div>' +
            '<aside class="lesson-aside">' +
              '<div class="toc-box"><div class="toc-label">本课目录</div><div class="toc-list">' + toc.map(t => '<button type="button" class="toc-link" data-scroll-to="' + t.id + '" data-toc="' + t.id + '">' + esc(t.title) + '</button>').join('') + '</div></div>' +
              labCard +
              '<div class="aside-tip">阅读提示：代码块右上角可以直接复制；带“实验室验证”的代码可以一键送入虚拟实验室。<br><br><kbd>Ctrl</kbd> + <kbd>K</kbd> 打开全局搜索。</div>' +
            '</aside>' +
          '</div>' +
        '</div>';

      mountWidgets(this.main);
      this.bindLesson(lesson, toc);
    }

    bindLesson(lesson, toc) {
      const article = document.getElementById('lesson-article');
      // function cards
      article.querySelectorAll('.fn-head').forEach(function (head) {
        head.addEventListener('click', function () {
          const card = head.closest('.fn-card');
          card.classList.toggle('is-open');
          head.setAttribute('aria-expanded', card.classList.contains('is-open') ? 'true' : 'false');
        });
      });
      // quiz
      const quizScore = document.getElementById('lesson-quiz-score');
      let answered = 0;
      let correct = 0;
      let saved = false;
      const total = lesson.quiz.length;
      article.querySelectorAll('.quiz').forEach(function (quizEl, qi) {
        const q = lesson.quiz[qi];
        let done = false;
        quizEl.querySelectorAll('.quiz-option').forEach(function (btn) {
          btn.addEventListener('click', function () {
            if (done) return;
            done = true;
            const selected = Number(btn.dataset.opt);
            const isCorrect = selected === q.answer;
            if (isCorrect) correct++;
            answered++;
            quizEl.querySelectorAll('.quiz-option').forEach(function (b) {
              b.disabled = true;
              if (Number(b.dataset.opt) === q.answer) b.classList.add('is-correct');
              else if (b === btn) b.classList.add('is-wrong');
            });
            const explain = quizEl.querySelector('.quiz-explain');
            explain.classList.add('is-visible');
            explain.classList.toggle('is-wrong', !isCorrect);
            explain.innerHTML = '<b>' + (isCorrect ? '回答正确' : '再想一想') + '：</b>' + esc(q.explanation);
            const result = document.getElementById('quiz-result');
            if (result) result.textContent = answered + ' / ' + total + ' 已作答';
            if (answered === total) {
              saved = true;
              const res = document.getElementById('quiz-result');
              if (res) res.textContent = correct + ' / ' + total + ' 正确';
              HAL.store.setQuiz(lesson.id, correct, total);
              HAL.toast('测验完成：' + correct + ' / ' + total, correct === total ? 'success' : 'info');
            }
          });
        });
      });
      // completion
      const btn = document.getElementById('lesson-done-btn');
      const panel = document.getElementById('lesson-done-panel');
      if (btn) {
        btn.addEventListener('click', function () {
          const rec = HAL.store.lesson(lesson.id);
          const newDone = !rec.done;
          HAL.store.setLessonDone(lesson.id, newDone);
          panel.classList.toggle('is-done', newDone);
          panel.querySelector('.done-icon').innerHTML = icon(newDone ? 'check-circle' : 'target');
          panel.querySelector('h3').textContent = newDone ? '这一课已经完成' : '学完了吗？标记一下进度';
          panel.querySelector('p').textContent = newDone ? '可以继续下一课，或去实验室验证。' : '完成课程会同步到侧边栏和学习进度页。';
          btn.className = 'btn ' + (newDone ? 'btn-secondary' : 'btn-primary');
          btn.innerHTML = icon(newDone ? 'check' : 'check-circle') + (newDone ? '取消完成' : '标记为已完成');
          HAL.toast(newDone ? '已标记完成，继续保持！' : '已取消完成', newDone ? 'success' : 'info');
        });
      }
      // active TOC and reading progress
      const sectionEls = Array.from(article.querySelectorAll('[data-toc-target]'));
      const tocLinks = Array.from(document.querySelectorAll('.toc-link[data-toc]'));
      function onScroll() {
        const top = window.scrollY;
        const articleTop = article.offsetTop;
        const articleHeight = article.offsetHeight;
        const vh = window.innerHeight;
        const start = Math.max(1, articleTop - 80);
        const end = Math.max(start + 1, articleTop + articleHeight - vh * 0.55);
        const pct = HAL.clamp((top - start) / (end - start) * 100, 0, 100);
        const bar = document.getElementById('reading-bar');
        if (bar) bar.style.width = pct + '%';
        let active = sectionEls.length ? sectionEls[0].id : null;
        sectionEls.forEach(function (s) {
          if (s.getBoundingClientRect().top <= 130) active = s.id;
        });
        tocLinks.forEach(function (l) { l.classList.toggle('is-active', l.dataset.toc === active); });
      }
      this.pageCleanup = function () {
        window.removeEventListener('scroll', onScroll);
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
      document.querySelectorAll('[data-scroll-to]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const target = document.getElementById(btn.dataset.scrollTo);
          if (target) {
            const y = target.getBoundingClientRect().top + window.scrollY - 88;
            window.scrollTo({ top: y, behavior: 'smooth' });
          }
          const details = btn.closest('details');
          if (details) details.open = false;
        });
      });
    }

    /* =========================================================
       reference
       ========================================================= */
    renderReference() {
      const cats = window.HAL_REF_CATEGORIES || [];
      const funcs = window.HAL_REFERENCE || [];
      this.main.innerHTML =
        '<div class="page-pad"><div class="container">' +
          '<div class="page-head"><div class="eyebrow">QUICK REFERENCE</div><h1>HAL 函数速查</h1><p>按外设分类，快速找到函数签名、作用与关键细节。搜索支持函数名、说明和分类；所有内容都按 STM32F1 HAL 的常见用法整理。</p></div>' +
          '<div class="ref-toolbar">' +
            '<div class="search-field">' + icon('search') + '<input class="input" id="ref-search" placeholder="搜索函数名、作用，例如 UART、PWM、回调…" autocomplete="off"></div>' +
            '<span class="text-xs text-dim" id="ref-count">' + funcs.length + ' 个函数</span>' +
          '</div>' +
          '<div class="filter-bar" id="ref-cats">' +
            '<span class="filter-label">分类</span>' +
            cats.map(function (c, i) { return '<button class="filter-chip' + (i === 0 ? ' is-active' : '') + '" data-cat="' + c.id + '">' + esc(c.name) + '</button>'; }).join('') +
          '</div>' +
          '<div class="ref-grid" id="ref-grid"></div>' +
        '</div></div>';
      let activeCat = 'all';
      const search = document.getElementById('ref-search');
      const grid = document.getElementById('ref-grid');
      const count = document.getElementById('ref-count');
      const chipEls = this.main.querySelectorAll('[data-cat]');
      const catName = {};
      cats.forEach(function (c) { catName[c.id] = c.name; });
      function update() {
        const q = search.value.trim().toLowerCase();
        const list = funcs.filter(function (f) {
          if (activeCat !== 'all' && f.cat !== activeCat) return false;
          if (!q) return true;
          return (f.name + ' ' + f.desc + ' ' + f.detail + ' ' + (catName[f.cat] || '')).toLowerCase().includes(q);
        });
        count.textContent = list.length + ' 个函数';
        if (!list.length) {
          grid.innerHTML = '<div class="ref-empty" style="grid-column:1/-1">没有找到匹配的函数。试试更短的关键词，或切换分类。</div>';
          return;
        }
        grid.innerHTML = list.map(function (f) {
          return '<div class="ref-card"><div class="ref-card-top"><span class="ref-name">' + esc(f.name) + '</span><span class="ref-cat">' + esc(catName[f.cat] || f.cat) + '</span></div>' +
            '<div class="ref-sig">' + esc(f.sig) + '</div><div class="ref-desc">' + esc(f.desc) + '</div>' +
            '<div class="ref-desc" style="color:var(--text-4);margin-top:4px">' + esc(f.detail) + '</div></div>';
        }).join('');
      }
      chipEls.forEach(function (b) {
        b.addEventListener('click', function () {
          activeCat = b.dataset.cat;
          chipEls.forEach(x => x.classList.toggle('is-active', x === b));
          update();
        });
      });
      search.addEventListener('input', update);
      update();
    }

    /* =========================================================
       CubeMX guide
       ========================================================= */
    renderCubeMX() {
      const checklistKey = 'hal-cubemx-checks-v1';
      let checks = {};
      try { checks = JSON.parse(localStorage.getItem(checklistKey) || '{}'); } catch (e) { checks = {}; }
      const checklist = [
        ['芯片选择', '确认型号为 STM32F103C8Tx，封装 LQFP48。'],
        ['调试接口', 'SYS → Debug 选择 Serial Wire，保留 PA13/PA14。'],
        ['时钟源', 'RCC → HSE 选择 Crystal/Ceramic Resonator，输入实际晶振频率。'],
        ['时钟树', 'HCLK=72MHz，APB1=36MHz，APB2=72MHz，检查红色警告。'],
        ['引脚功能', '在芯片图上点击引脚选择功能，检查冲突。'],
        ['外设参数', 'USART 波特率、TIM PSC/ARR、ADC 预分频和采样时间。'],
        ['代码生成', '工程名/路径/工具链；勾选生成 .c/.h 对（可选）。'],
        ['编译下载', '生成代码 → 编译 → ST-Link 下载 → 复位运行。']
      ];
      const c1 = HAL.CHAPTERS[1];
      this.main.innerHTML =
        '<div class="page-pad"><div class="container">' +
          '<div class="page-head page-head-row"><div><div class="eyebrow">CUBEMX PLAYBOOK</div><h1>STM32CubeMX 实战指南</h1><p>CubeMX 不是“点几下就自动写好程序”的魔法，它负责把时钟、引脚和外设初始化变成可视化配置。理解每一步在做什么，生成代码才不会变成黑箱。</p></div><div class="page-head-actions"><a class="btn btn-secondary" href="https://www.st.com/en/development-tools/stm32cubemx.html" target="_blank" rel="noopener">' + icon('external') + 'ST 官网下载</a><a class="btn btn-primary" href="#/lesson/cubemx-first">' + icon('book') + '配套课程</a></div></div>' +
          '<div class="cubemx-grid">' +
            '<div>' +
              '<div class="card card-pad" style="margin-bottom:14px">' +
                '<div class="eyebrow">01 · 工作流</div><h2 style="font-size:22px;margin:9px 0 12px">从空白到可运行工程</h2>' +
                '<div class="flow-diagram"><span class="flow-node">选芯片</span><span class="flow-arrow">→</span><span class="flow-node">配时钟/引脚</span><span class="flow-arrow">→</span><span class="flow-node">配外设</span><span class="flow-arrow">→</span><span class="flow-node hl">生成代码</span><span class="flow-arrow">→</span><span class="flow-node">编译下载</span></div>' +
                '<p class="text-sm text-muted" style="margin-top:14px;line-height:1.8">建议顺序：先让芯片“能跑”（SYS、RCC、时钟），再配调试串口和第一个 GPIO，最后添加定时器、ADC 等复杂外设。每加一个外设都编译下载验证一次，比一次性配完再排查容易得多。</p>' +
              '</div>' +
              '<div class="card card-pad" style="margin-bottom:14px">' +
                '<div class="eyebrow">02 · 检查清单</div><h2 style="font-size:22px;margin:9px 0 12px">生成代码前，逐项确认</h2>' +
                '<div class="mx-checklist" id="mx-checklist">' + checklist.map(function (item, i) {
                  return '<label class="mx-check"><input type="checkbox" data-check="' + i + '"' + (checks[i] ? ' checked' : '') + '><span class="mx-check-box">' + icon('check') + '</span><span><b>' + esc(item[0]) + '</b><small>' + esc(item[1]) + '</small></span></label>';
                }).join('') + '</div>' +
                '<div class="mx-check-progress"><span id="mx-check-text">0 / ' + checklist.length + ' 项完成</span><div class="mini-bar" style="flex:1"><span id="mx-check-bar" style="width:0%"></span></div></div>' +
              '</div>' +
              '<div class="card card-pad" style="margin-bottom:14px">' +
                '<div class="eyebrow">03 · 时钟树</div><h2 style="font-size:22px;margin:9px 0 12px">先看频率，再看外设</h2>' +
                '<p class="text-sm text-muted" style="margin-bottom:14px">拖动下面的参数。F103 的 SYSCLK/HCLK 不能超过 72MHz，APB1 不能超过 36MHz。注意 APB 分频大于 1 时，定时器时钟会 ×2。</p>' +
                '<div class="widget" data-widget="clock-tree"></div>' +
              '</div>' +
              '<div class="card card-pad" style="margin-bottom:14px">' +
                '<div class="eyebrow">04 · 代码生成</div><h2 style="font-size:22px;margin:9px 0 12px">目录和 USER CODE</h2>' +
                '<p class="text-sm text-muted" style="margin-bottom:12px">Application Structure 推荐 Advanced，把外设初始化分到独立文件。重新生成时只保护 USER CODE 区域。</p>' +
                '<div class="cubemx-tree"><pre>Core/Inc/main.h\nCore/Src/main.c\nCore/Src/stm32f1xx_it.c\nCore/Src/stm32f1xx_hal_msp.c\nDrivers/STM32F1xx_HAL_Driver/\nMDK-ARM/ 或 STM32CubeIDE/</pre></div>' +
                '<p class="text-xs text-dim" style="margin-top:10px">把业务代码放到 App/ 与 Drivers/ 目录，CubeMX 不会碰它们。</p>' +
              '</div>' +
            '</div>' +
            '<aside class="cubemx-aside">' +
              '<div class="card card-pad"><div class="eyebrow">PIN NOTES</div><h3 style="font-size:15px;margin:9px 0 12px">C8T6 常用引脚</h3>' +
                '<div class="table-wrap"><table><thead><tr><th>引脚</th><th>常用功能</th></tr></thead><tbody>' +
                  '<tr><td>PA0～PA7</td><td>ADC、TIM2、GPIO</td></tr>' +
                  '<tr><td>PA9 / PA10</td><td>USART1 TX / RX</td></tr>' +
                  '<tr><td>PB6 / PB7</td><td>I2C1 SCL / SDA</td></tr>' +
                  '<tr><td>PA5 / PA6 / PA7</td><td>SPI1 SCK / MISO / MOSI</td></tr>' +
                  '<tr><td>PA13 / PA14</td><td>SWDIO / SWCLK（保留）</td></tr>' +
                  '<tr><td>PC13</td><td>板载 LED（低电平亮）</td></tr>' +
                '</tbody></table></div>' +
              '</div>' +
              '<div class="card card-pad" style="margin-top:14px"><div class="eyebrow">SAVE TIME</div><h3 style="font-size:15px;margin:9px 0 10px">生成前的三个习惯</h3>' +
                '<ul class="cubemx-tips"><li>先提交 Git，再点 GENERATE CODE。</li><li>给引脚设置 User Label，代码可读性更高。</li><li>每个外设单独验证，不要一次配太多。</li></ul>' +
              '</div>' +
              '<div class="card card-pad" style="margin-top:14px"><div class="eyebrow">NEXT</div><h3 style="font-size:15px;margin:9px 0 10px">配套课程</h3>' +
                '<a class="ref-card" href="#/lesson/cubemx-first" style="display:block">' + icon('book') + ' <b style="font-size:12px;margin-left:6px">CubeMX 第一个工程</b><p class="ref-desc">从新建工程到 LED 闪烁，完整走一遍。</p></a>' +
                '<a class="ref-card" href="#/lesson/clock-system" style="display:block;margin-top:8px">' + icon('clock') + ' <b style="font-size:12px;margin-left:6px">时钟系统与时钟树</b><p class="ref-desc">把 72MHz 和 APB 分频彻底算清。</p></a>' +
              '</div>' +
            '</aside>' +
          '</div>' +
        '</div></div>';
      mountWidgets(this.main);
      const boxes = this.main.querySelectorAll('[data-check]');
      function updateChecks() {
        let n = 0;
        boxes.forEach(function (b) {
          if (b.checked) n++;
          checks[b.dataset.check] = b.checked;
        });
        try { localStorage.setItem(checklistKey, JSON.stringify(checks)); } catch (e) { /* ignore */ }
        document.getElementById('mx-check-text').textContent = n + ' / ' + checklist.length + ' 项完成';
        document.getElementById('mx-check-bar').style.width = Math.round(n / checklist.length * 100) + '%';
      }
      boxes.forEach(b => b.addEventListener('change', updateChecks));
      updateChecks();
    }

    /* =========================================================
       progress
       ========================================================= */
    renderProgress() {
      const stats = HAL.getProgressStats();
      const store = HAL.store.get();
      const circ = 2 * Math.PI * 70;
      const dash = stats.percent / 100 * circ;
      const achievements = [
        { id: 'first-lesson', icon: 'book', name: '迈出第一步', desc: '完成任意一节课', unlocked: stats.done >= 1 },
        { id: 'first-lab', icon: 'flask', name: '第一次通电', desc: '运行任意虚拟实验', unlocked: stats.labDone >= 1 },
        { id: 'quiz-whiz', icon: 'target', name: '测验达人', desc: '累计答对 10 道题', unlocked: stats.quizCorrect >= 10 },
        { id: 'explorer', icon: 'zap', name: '实验探索者', desc: '运行至少 3 个实验模板', unlocked: stats.labDone >= 3 },
        { id: 'halfway', icon: 'activity', name: '过半旅程', desc: '完成 50% 的课程', unlocked: stats.percent >= 50 },
        { id: 'finisher', icon: 'trophy', name: 'HAL 工坊毕业', desc: '完成全部课程', unlocked: stats.total > 0 && stats.done === stats.total }
      ];
      const last = store.lastLesson ? HAL.getLesson(store.lastLesson) : null;
      this.main.innerHTML =
        '<div class="page-pad"><div class="container">' +
          '<div class="page-head"><div class="eyebrow">YOUR PROGRESS</div><h1>学习进度</h1><p>进度保存在当前浏览器的 localStorage 里，不会上传。换浏览器或清除站点数据会重新开始。</p></div>' +
          '<div class="progress-hero">' +
            '<div class="progress-ring">' +
              '<svg viewBox="0 0 180 180"><defs><linearGradient id="progressGradient" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#c86745"/><stop offset="1" stop-color="#6bb8ff"/></linearGradient></defs><circle class="track" cx="90" cy="90" r="70"/><circle class="value" id="progress-ring-value" cx="90" cy="90" r="70" stroke-dasharray="0 ' + circ + '"/></svg>' +
              '<div class="progress-ring-label"><strong id="progress-big">' + stats.percent + '%</strong><span>课程完成度</span></div>' +
            '</div>' +
            '<div class="progress-copy"><h2>' + (stats.done === stats.total && stats.total ? '全部课程完成，去实验室做点东西吧。' : '继续把知识变成手感。') + '</h2><p>' + (last ? '上次学习：<b style="color:var(--text)">' + esc(last.title) + '</b>' : '从第一课开始，建立完整的地图。') + '</p>' +
              '<div class="progress-stats">' +
                '<div class="progress-stat"><b>' + stats.done + '/' + stats.total + '</b><span>课程完成</span></div>' +
                '<div class="progress-stat"><b>' + stats.quizCorrect + '</b><span>测验答对</span></div>' +
                '<div class="progress-stat"><b>' + stats.labDone + '</b><span>实验运行</span></div>' +
                '<div class="progress-stat"><b>' + (last ? HAL.lessonNo(last.id) : '—') + '</b><span>上次课号</span></div>' +
              '</div>' +
              '<div style="display:flex;gap:9px;flex-wrap:wrap;margin-top:20px"><a class="btn btn-primary" href="#/' + (last ? 'lesson/' + encodeURIComponent(last.id) : 'lesson/meet-f103') + '">' + icon('play') + '继续学习</a><a class="btn btn-secondary" href="#/lab">' + icon('flask') + '去实验室</a></div>' +
            '</div>' +
          '</div>' +
          '<div class="section-head" style="margin-top:36px"><div><div class="eyebrow">ACHIEVEMENTS</div><h2>里程碑</h2></div></div>' +
          '<div class="badge-wall">' + achievements.map(function (a) {
            return '<div class="achievement' + (a.unlocked ? ' is-unlocked' : '') + '"><div class="achievement-icon">' + icon(a.icon) + '</div><div><b>' + esc(a.name) + '</b><span>' + esc(a.desc) + '</span></div></div>';
          }).join('') + '</div>' +
          '<div class="section-head" style="margin-top:38px"><div><div class="eyebrow">BY CHAPTER</div><h2>章节进度</h2></div><a class="link-arrow" href="#/learn">课程库 ' + icon('arrow-right') + '</a></div>' +
          '<div class="chapter-progress-list">' + HAL.CHAPTERS.map(function (ch) {
            const done = ch.lessons.filter(id => (store.lessons[id] || {}).done).length;
            const pct = Math.round(done / ch.lessons.length * 100);
            return '<a class="chapter-progress-row" href="#/lesson/' + encodeURIComponent(ch.lessons[0]) + '" style="--ch:' + ch.color + '"><div class="cpr-icon">' + icon(ch.icon) + '</div><div class="cpr-main"><div class="cpr-top"><b>' + esc(ch.name) + ' · ' + esc(ch.title) + '</b><span>' + done + '/' + ch.lessons.length + '</span></div><div class="mini-bar"><span style="width:' + pct + '%"></span></div></div><span class="row-arrow">' + icon('chevron-right') + '</span></a>';
          }).join('') + '</div>' +
          '<div class="progress-danger"><div><b>需要重新开始？</b><p>清空所有课程完成状态、测验成绩和实验记录。这个操作不可撤销。</p></div><button class="btn btn-sm btn-danger" id="reset-progress">' + icon('trash') + '重置学习进度</button></div>' +
        '</div></div>';
      const ring = document.getElementById('progress-ring-value');
      requestAnimationFrame(function () { if (ring) ring.setAttribute('stroke-dasharray', dash + ' ' + circ); });
      document.getElementById('reset-progress').addEventListener('click', () => {
        HAL.confirm({ title: '重置所有学习进度？', message: '课程完成状态、测验成绩和实验记录都会清空。虚拟实验室的电路代码不受影响。', confirmLabel: '确认重置', danger: true }).then((ok) => {
          if (!ok) return;
          HAL.store.reset();
          HAL.toast('学习进度已重置', 'info');
          this.route();
        });
      });
    }

    /* =========================================================
       lab
       ========================================================= */
    renderLab(route) {
      this.main.innerHTML = '<div id="lab-root" style="height:100%"></div>';
      const root = document.getElementById('lab-root');
      const lab = new HAL.LabPage(root, { query: route.query || {} });
      this.currentLab = lab;
      this.pageCleanup = function () { lab.destroy(); this.currentLab = null; }.bind(this);
    }

    renderNotFound() {
      this.updateBreadcrumbs([{ label: '找不到页面' }]);
      document.title = '找不到页面 · HAL 工坊';
      this.main.innerHTML = '<div class="page-pad"><div class="container"><div class="empty-state" style="padding:110px 20px">' + icon('warning') + '<h1 style="font-size:28px;color:var(--text);margin-bottom:10px">页面走丢了</h1><p style="margin-bottom:20px">地址可能写错了，或者这个页面还没有被创建。</p><a class="btn btn-primary" href="#/">回到首页</a></div></div></div>';
    }

    /* =========================================================
       search
       ========================================================= */
    buildSearchIndex() {
      if (this._searchIndex) return this._searchIndex;
      const entries = [];
      HAL.orderedLessons().forEach(function (l) {
        const ch = HAL.getChapterByLesson(l.id);
        const text = [l.title, l.subtitle, l.lead, (l.tags || []).join(' '), l.objectives.join(' '), l.sections.map(s => s.title + ' ' + s.body).join(' ')].join(' ').replace(/[#*>~`|]/g, ' ').replace(/\s+/g, ' ');
        entries.push({ type: 'lesson', title: l.title, sub: ch ? ch.name + ' · ' + l.subtitle : l.subtitle, href: '#/lesson/' + encodeURIComponent(l.id), icon: 'book', text: text });
      });
      (window.HAL_REFERENCE || []).forEach(function (f) {
        entries.push({ type: 'function', title: f.name, sub: 'HAL 函数 · ' + f.desc, href: '#/reference', icon: 'code', text: (f.name + ' ' + f.desc + ' ' + f.detail).toLowerCase() });
      });
      HAL.LAB_TEMPLATE_ORDER.forEach(function (id) {
        const t = HAL.LAB_TEMPLATES[id];
        entries.push({ type: 'lab', title: t.name, sub: '实验模板 · ' + t.desc, href: '#/lab?template=' + encodeURIComponent(id), icon: 'flask', text: (t.name + ' ' + t.desc + ' ' + t.tips).toLowerCase() });
      });
      [
        { title: '课程库', sub: '浏览全部章节与课程', href: '#/learn', icon: 'book' },
        { title: '虚拟实验室', sub: '搭建电路并运行 HAL 代码', href: '#/lab', icon: 'flask' },
        { title: 'HAL 函数速查', sub: '按外设搜索常用 HAL API', href: '#/reference', icon: 'code' },
        { title: 'CubeMX 实战指南', sub: '从新建工程到生成代码', href: '#/cubemx', icon: 'sliders' },
        { title: '学习进度', sub: '查看完成度、测验和里程碑', href: '#/progress', icon: 'trophy' }
      ].forEach(function (p) {
        entries.push({ type: 'page', title: p.title, sub: p.sub, href: p.href, icon: p.icon, text: p.title + ' ' + p.sub });
      });
      this._searchIndex = entries;
      return entries;
    }

    openSearch(initial) {
      const self = this;
      const close = HAL.openModal({
        className: 'search-modal',
        body: '<div class="search-box">' + icon('search') + '<input id="global-search-input" placeholder="搜索课程、函数、实验..." autocomplete="off" aria-label="搜索"><span class="badge">ESC</span><button class="icon-btn" data-close aria-label="关闭搜索" style="width:28px;height:28px;margin-left:2px">' + icon('x') + '</button></div>' +
          '<div class="search-results" id="global-search-results"></div>' +
          '<div class="search-foot"><span><kbd>↑</kbd><kbd>↓</kbd> 选择</span><span><kbd>Enter</kbd> 打开</span><span style="margin-left:auto">共 ' + this.buildSearchIndex().length + ' 条索引</span></div>',
        onMount: function (dialog) {
          const input = dialog.querySelector('#global-search-input');
          const results = dialog.querySelector('#global-search-results');
          let selected = 0;
          let current = [];
          function highlight(text, q) {
            const safe = esc(text);
            if (!q) return safe;
            try {
              return safe.replace(new RegExp('(' + HAL.escapeRegex(esc(q)) + ')', 'ig'), '<mark>$1</mark>');
            } catch (e) { return safe; }
          }
          function render(q) {
            q = (q || '').trim().toLowerCase();
            let list;
            if (!q) {
              list = self.buildSearchIndex().filter(e => e.type === 'page' || e.type === 'lab').slice(0, 8);
            } else {
              list = self.buildSearchIndex().filter(function (e) {
                return (e.title + ' ' + e.sub + ' ' + (e.text || '')).toLowerCase().includes(q);
              });
              list.sort(function (a, b) {
                const at = a.title.toLowerCase().indexOf(q), bt = b.title.toLowerCase().indexOf(q);
                if (at >= 0 && bt < 0) return -1;
                if (bt >= 0 && at < 0) return 1;
                return at - bt;
              });
              list = list.slice(0, 16);
            }
            current = list;
            selected = 0;
            if (!list.length) {
              results.innerHTML = '<div class="search-empty">没有找到 “' + esc(q) + '”。试试“GPIO”“串口”“中断”或“PWM”。</div>';
              return;
            }
            const groups = { page: '页面', lesson: '课程', function: 'HAL 函数', lab: '实验' };
            let html = '';
            let lastType = null;
            list.forEach(function (e, i) {
              if (e.type !== lastType) { html += '<div class="search-group-label">' + groups[e.type] + '</div>'; lastType = e.type; }
              html += '<a class="search-result' + (i === selected ? ' is-selected' : '') + '" data-index="' + i + '" href="' + e.href + '"><span class="search-result-icon">' + icon(e.icon) + '</span><span style="min-width:0"><b>' + highlight(e.title, q) + '</b><span>' + esc(e.sub) + '</span></span><span class="search-result-kbd">' + (e.type === 'function' ? 'API' : e.type === 'lesson' ? '课程' : e.type === 'lab' ? '实验' : '页面') + '</span></a>';
            });
            results.innerHTML = html;
            results.querySelectorAll('.search-result').forEach(function (el) {
              el.addEventListener('click', function () {
                HAL.closeModal();
                location.hash = el.getAttribute('href').replace(/^#/, '');
              });
            });
          }
          function setSelected(i) {
            if (!current.length) return;
            selected = (i + current.length) % current.length;
            results.querySelectorAll('.search-result').forEach(function (el) {
              el.classList.toggle('is-selected', Number(el.dataset.index) === selected);
            });
            const el = results.querySelector('.search-result[data-index="' + selected + '"]');
            if (el) el.scrollIntoView({ block: 'nearest' });
          }
          input.addEventListener('input', function () { render(input.value); });
          input.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSelected(selected + 1); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setSelected(selected - 1); }
            else if (e.key === 'Enter') {
              e.preventDefault();
              const item = current[selected];
              if (item) { HAL.closeModal(); location.hash = item.href.replace(/^#/, ''); }
            }
          });
          setTimeout(function () { input.focus(); if (initial) { input.value = initial; render(initial); } else { render(''); } }, 40);
        }
      });
    }
  }

  function mountWidgets(root) {
    root.querySelectorAll('[data-widget]').forEach(function (el) {
      if (el.dataset.widgetMounted) return;
      el.dataset.widgetMounted = '1';
      HAL.mountWidget(el, el.dataset.widget);
    });
  }

  // boot
  function boot() {
    HAL.app = new App();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
