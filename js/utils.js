/* =========================================================
   HAL 工坊 · utils.js
   命名空间、Markdown 渲染、C 语法高亮、存储、Toast、Modal
   ========================================================= */
(function () {
  'use strict';

  const HAL = window.HAL = window.HAL || {};
  HAL.snippets = {};

  /* ---------------- basic helpers ---------------- */
  HAL.esc = function (str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };
  HAL.attr = function (str) { return HAL.esc(str); };
  HAL.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  HAL.lerp = function (a, b, t) { return a + (b - a) * t; };
  HAL.uid = function (p) { return (p || 'id') + '-' + Math.random().toString(36).slice(2, 8); };
  HAL.escapeRegex = function (s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
  HAL.plural = function (n, one, many) { return n + (n === 1 ? one : many); };
  HAL.formatNumber = function (n) {
    if (!isFinite(n)) return '–';
    if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(2) + 'M';
    if (Math.abs(n) >= 1e3) return (n / 1e3).toFixed(1) + 'k';
    return (Math.round(n * 1000) / 1000).toString();
  };
  HAL.debounce = function (fn, ms) {
    let t; return function (...args) { clearTimeout(t); t = setTimeout(() => fn.apply(this, args), ms); };
  };
  HAL.throttle = function (fn, ms) {
    let last = 0, timer = null;
    return function (...args) {
      const now = Date.now();
      const remain = ms - (now - last);
      if (remain <= 0) { last = now; fn.apply(this, args); }
      else if (!timer) {
        timer = setTimeout(() => { timer = null; last = Date.now(); fn.apply(this, args); }, remain);
      }
    };
  };
  HAL.copy = async function (text, silent) {
    try {
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
      else {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      }
      if (!silent) HAL.toast('已复制到剪贴板', 'success');
      return true;
    } catch (e) {
      if (!silent) HAL.toast('复制失败，请手动选择文本', 'error');
      return false;
    }
  };
  HAL.download = function (filename, text, mime) {
    const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
  HAL.nowTime = function () {
    const d = new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0');
  };
  HAL.scrollToId = function (id, offset) {
    const el = document.getElementById(id);
    if (!el) return;
    const y = el.getBoundingClientRect().top + window.scrollY - (offset || 90);
    window.scrollTo({ top: y, behavior: 'smooth' });
  };

  /* ---------------- icon helper ---------------- */
  HAL.icon = function (name, cls) {
    return '<svg class="icon ' + (cls || '') + '" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  };

  /* ---------------- toast ---------------- */
  HAL.toast = function (message, type, duration) {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const el = document.createElement('div');
    const iconName = type === 'error' ? 'warning' : type === 'warn' ? 'warning' : type === 'success' ? 'check-circle' : 'info';
    el.className = 'toast' + (type === 'error' ? ' is-error' : type === 'warn' ? ' is-warn' : '');
    el.innerHTML = HAL.icon(iconName) + '<span>' + HAL.esc(message) + '</span>';
    root.appendChild(el);
    const life = duration || 2800;
    setTimeout(() => {
      el.classList.add('is-out');
      setTimeout(() => el.remove(), 220);
    }, life);
  };

  /* ---------------- modal ---------------- */
  let activeModal = null;
  HAL.closeModal = function () {
    if (!activeModal) return;
    activeModal.backdrop.remove();
    document.body.classList.remove('no-scroll');
    document.removeEventListener('keydown', activeModal.keyHandler);
    const after = activeModal.after;
    activeModal = null;
    if (after) after();
  };
  HAL.openModal = function (opts) {
    opts = opts || {};
    HAL.closeModal();
    const root = document.getElementById('modal-root');
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    const modalClass = 'modal' + (opts.wide ? ' wide' : '') + (opts.className ? ' ' + opts.className : '');
    const actions = (opts.actions || []).map(function (a, i) {
      return '<button class="btn ' + (a.variant ? 'btn-' + a.variant : 'btn-secondary') + (a.small ? ' btn-sm' : '') + '" data-action="' + i + '">' + (a.icon ? HAL.icon(a.icon) : '') + HAL.esc(a.label) + '</button>';
    }).join('');
    backdrop.innerHTML =
      '<div class="' + modalClass + '" role="dialog" aria-modal="true" aria-label="' + HAL.attr(opts.title || '对话框') + '">' +
        (opts.title ? '<div class="modal-head">' + (opts.headIcon || '') + '<h3>' + HAL.esc(opts.title) + '</h3><button class="icon-btn" data-close aria-label="关闭">' + HAL.icon('x') + '</button></div>' : '') +
        '<div class="modal-body">' + (opts.body || '') + '</div>' +
        (actions ? '<div class="modal-foot">' + actions + '</div>' : '') +
      '</div>';
    root.appendChild(backdrop);
    document.body.classList.add('no-scroll');
    const dialog = backdrop.querySelector('.modal');
    const close = function () { HAL.closeModal(); };
    const keyHandler = function (e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      if (e.key === 'Tab') {
        const nodes = Array.from(dialog.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter(el => !el.disabled && el.offsetParent !== null);
        if (!nodes.length) return;
        const first = nodes[0], last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop || e.target.closest('[data-close]')) close();
    });
    (opts.actions || []).forEach(function (a, i) {
      const btn = backdrop.querySelector('[data-action="' + i + '"]');
      if (btn) btn.addEventListener('click', function () { if (a.onClick) a.onClick(close, dialog); else close(); });
    });
    document.addEventListener('keydown', keyHandler);
    activeModal = { backdrop: backdrop, keyHandler: keyHandler, after: opts.onClose };
    if (opts.onMount) opts.onMount(dialog, close);
    setTimeout(function () {
      const focusable = dialog.querySelector('[autofocus], input, textarea, select, button');
      if (focusable) focusable.focus();
    }, 30);
    return close;
  };
  HAL.confirm = function (opts) {
    return new Promise(function (resolve) {
      let settled = false;
      HAL.openModal({
        title: opts.title || '确认操作',
        body: '<p style="font-size:13px;color:var(--text-2);line-height:1.8">' + (opts.message || '') + '</p>',
        actions: [
          { label: opts.cancelLabel || '取消', variant: 'secondary', onClick: function (close) { settled = true; close(); resolve(false); } },
          { label: opts.confirmLabel || '确定', variant: opts.danger ? 'danger' : 'primary', onClick: function (close) { settled = true; close(); resolve(true); } }
        ],
        onClose: function () { if (!settled) resolve(false); }
      });
    });
  };

  /* ---------------- storage ---------------- */
  const STORE_KEY = 'hal-lab-progress-v1';
  const defaultData = function () {
    return {
      version: 1,
      lessons: {},
      labs: {},
      lastLesson: null,
      lastLab: null,
      theme: null,
      achievements: [],
      createdAt: Date.now()
    };
  };
  function readStore() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return defaultData();
      const data = JSON.parse(raw);
      return Object.assign(defaultData(), data, { lessons: data.lessons || {}, labs: data.labs || {} });
    } catch (e) { return defaultData(); }
  }
  let storeData = readStore();
  HAL.store = {
    get: function () { return storeData; },
    save: function () {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(storeData)); } catch (e) { /* storage unavailable */ }
    },
    update: function (fn) {
      fn(storeData);
      HAL.store.save();
      window.dispatchEvent(new CustomEvent('hal:store'));
      return storeData;
    },
    reset: function () {
      storeData = defaultData();
      HAL.store.save();
      window.dispatchEvent(new CustomEvent('hal:store'));
    },
    lesson: function (id) {
      if (!storeData.lessons[id]) storeData.lessons[id] = { visited: 0, done: false, quiz: null };
      return storeData.lessons[id];
    },
    visitLesson: function (id) {
      const l = HAL.store.lesson(id);
      l.visited = (l.visited || 0) + 1;
      l.lastVisited = Date.now();
      storeData.lastLesson = id;
      HAL.store.save();
    },
    setLessonDone: function (id, done) {
      const l = HAL.store.lesson(id);
      l.done = !!done;
      l.doneAt = done ? Date.now() : null;
      if (done && !storeData.achievements.includes('first-lesson')) storeData.achievements.push('first-lesson');
      HAL.store.save();
      window.dispatchEvent(new CustomEvent('hal:store'));
    },
    setQuiz: function (id, correct, total) {
      const l = HAL.store.lesson(id);
      l.quiz = { correct: correct, total: total, at: Date.now() };
      HAL.store.save();
      window.dispatchEvent(new CustomEvent('hal:store'));
    },
    lab: function (template) {
      if (!storeData.labs[template]) storeData.labs[template] = { runs: 0, done: false };
      return storeData.labs[template];
    },
    markLabRun: function (template) {
      const l = HAL.store.lab(template || 'free');
      l.runs = (l.runs || 0) + 1;
      l.lastRun = Date.now();
      l.done = true;
      if (!storeData.achievements.includes('first-lab')) storeData.achievements.push('first-lab');
      storeData.lastLab = template;
      HAL.store.save();
      window.dispatchEvent(new CustomEvent('hal:store'));
    }
  };

  /* ---------------- constants for C highlighting ---------------- */
  const C_KEYWORDS = new Set(('if else while for do switch case default break continue return goto sizeof ' +
    'typedef struct union enum static extern const volatile register inline restrict auto signed unsigned ' +
    'void char short int long float double _Bool').split(' '));
  const C_TYPES = new Set(('uint8_t uint16_t uint32_t uint64_t int8_t int16_t int32_t int64_t size_t ' +
    'GPIO_TypeDef GPIO_InitTypeDef GPIO_PinState HAL_StatusTypeDef UART_HandleTypeDef TIM_HandleTypeDef ' +
    'ADC_HandleTypeDef I2C_HandleTypeDef SPI_HandleTypeDef DMA_HandleTypeDef TIM_TypeDef USART_TypeDef ' +
    'ADC_TypeDef I2C_TypeDef SPI_TypeDef RCC_ClkInitTypeDef RCC_OscInitTypeDef TIM_OC_InitTypeDef ' +
    'TIM_Base_InitTypeDef ADC_ChannelConfTypeDef I2C_HandleTypeDef IRQn_Type FunctionalState ITStatus ' +
    'FlagStatus uint8_t* uint16_t* uint32_t* char* void*').split(' '));
  const C_CONST_RE = /^(GPIO_[A-Z0-9_]+|TIM_[A-Z0-9_]+|USART[0-9]|ADC[0-9]|ADC_CHANNEL_[0-9]+|I2C[0-9]|SPI[0-9]|TIM[0-9]|DMA[0-9]|DMA[0-9]_Channel[0-9]|RCC_[A-Z0-9_]+|NVIC_[A-Z0-9_]+|EXTI_[A-Z0-9_]+|FLASH_[A-Z0-9_]+|PWR_[A-Z0-9_]+|HAL_[A-Z0-9_]+|IWDG_[A-Z0-9_]+|RTC_[A-Z0-9_]+|__HAL_[A-Z0-9_]+|ENABLE|DISABLE|SET|RESET|NULL|true|false|HIGH|LOW|BIT[A-Z0-9_]*)$/;

  function classifyIdent(word, isCall) {
    if (isCall) {
      if (/^(HAL_|__HAL_|MX_)/.test(word)) return 'tok-hal';
      if (C_KEYWORDS.has(word) || C_TYPES.has(word)) return '';
      return 'tok-fn';
    }
    if (C_TYPES.has(word)) return 'tok-type';
    if (C_KEYWORDS.has(word)) return 'tok-kw';
    if (C_CONST_RE.test(word) || /^[A-Z][A-Z0-9_]{2,}$/.test(word)) return 'tok-const';
    return '';
  }

  /* Core scanner: returns array of highlighted HTML lines */
  HAL.highlightC = function (code) {
    const src = String(code == null ? '' : code).replace(/\r\n?/g, '\n');
    const lines = [];
    let cur = '';
    let i = 0;
    let lineStart = true;

    function add(cls, text) {
      if (!text) return;
      const parts = text.split('\n');
      for (let p = 0; p < parts.length; p++) {
        if (p > 0) { lines.push(cur); cur = ''; lineStart = true; }
        if (!parts[p]) continue;
        const esc = HAL.esc(parts[p]);
        cur += cls ? '<span class="' + cls + '">' + esc + '</span>' : esc;
      }
    }
    function addRaw(html) { cur += html; }
    function atLineStart(pos) {
      let j = pos - 1;
      while (j >= 0 && src[j] !== '\n') {
        if (src[j] !== ' ' && src[j] !== '\t') return false;
        j--;
      }
      return true;
    }

    while (i < src.length) {
      const ch = src[i];
      const rest = src.slice(i);
      // newline
      if (ch === '\n') { lines.push(cur); cur = ''; i++; lineStart = true; continue; }
      // preprocessor (only at line start)
      if (ch === '#' && atLineStart(i)) {
        let end = src.indexOf('\n', i);
        if (end < 0) end = src.length;
        add('tok-pre', src.slice(i, end));
        i = end;
        lineStart = false;
        continue;
      }
      // comments
      if (rest.startsWith('//')) {
        let end = src.indexOf('\n', i);
        if (end < 0) end = src.length;
        add('tok-comment', src.slice(i, end));
        i = end;
        continue;
      }
      if (rest.startsWith('/*')) {
        let end = src.indexOf('*/', i + 2);
        end = end < 0 ? src.length : end + 2;
        add('tok-comment', src.slice(i, end));
        i = end;
        continue;
      }
      // strings
      if (ch === '"' || ch === "'") {
        const quote = ch;
        let j = i + 1;
        while (j < src.length) {
          if (src[j] === '\\') { j += 2; continue; }
          if (src[j] === quote) { j++; break; }
          if (src[j] === '\n') break;
          j++;
        }
        add(quote === '"' ? 'tok-str' : 'tok-char', src.slice(i, j));
        i = j;
        continue;
      }
      // numbers
      if (/[0-9]/.test(ch)) {
        const m = rest.match(/^(0[xX][0-9a-fA-F]+[uUlL]*|0[bB][01]+[uUlL]*|\d+(?:\.\d*)?(?:[eE][+-]?\d+)?[uUlLfF]*)/);
        if (m) { add('tok-num', m[0]); i += m[0].length; continue; }
      }
      // identifiers
      if (/[A-Za-z_]/.test(ch)) {
        const m = rest.match(/^[A-Za-z_][A-Za-z0-9_]*/);
        const word = m[0];
        let j = i + word.length;
        while (j < src.length && (src[j] === ' ' || src[j] === '\t')) j++;
        const isCall = src[j] === '(';
        add(classifyIdent(word, isCall), word);
        i += word.length;
        continue;
      }
      // operators
      if ('=+-*/%<>!&|^~?:'.includes(ch)) {
        let j = i + 1;
        while (j < src.length && '=+-*/%<>!&|^~?:'.includes(src[j]) && j - i < 3) j++;
        add('tok-op', src.slice(i, j));
        i = j;
        continue;
      }
      // whitespace / punctuation
      if (ch === ' ' || ch === '\t') {
        let j = i;
        while (j < src.length && (src[j] === ' ' || src[j] === '\t')) j++;
        addRaw(src.slice(i, j).replace(/&/g, '&amp;').replace(/</g, '&lt;'));
        i = j;
        continue;
      }
      addRaw(HAL.esc(ch));
      i++;
    }
    lines.push(cur);
    return lines;
  };

  HAL.highlightLines = function (code, lang) {
    if (!lang || lang === 'c' || lang === 'cpp' || lang === 'h') return HAL.highlightC(code);
    const escaped = HAL.esc(String(code == null ? '' : code).replace(/\r\n?/g, '\n'));
    return escaped.split('\n');
  };
  HAL.highlightToHTML = function (code, lang) {
    return HAL.highlightLines(code, lang).map(function (line) {
      return '<span class="code-line">' + (line || ' ') + '</span>';
    }).join('');
  };

  /* ---------------- code block renderer ---------------- */
  let snippetCounter = 0;
  HAL.renderCodeBlock = function (code, lang, meta) {
    meta = meta || {};
    lang = (lang || 'text').toLowerCase();
    const id = 'snip-' + (++snippetCounter);
    HAL.snippets[id] = { code: code, lang: lang, title: meta.title || '' };
    const title = meta.title || (lang === 'c' ? 'main.c' : lang === 'text' ? '配置' : lang);
    const linesHTML = HAL.highlightLines(code, lang).map(function (line) {
      return '<span class="code-line">' + (line || ' ') + '</span>';
    }).join('');
    let actions =
      (meta.lab ? '<button class="code-action try-lab" data-snippet="' + id + '" data-template="' + HAL.attr(meta.lab) + '" title="在虚拟实验室中运行">' + HAL.icon('flask', 'icon-sm') + '实验室验证</button>' : '') +
      '<button class="code-action copy-code" data-copy-snippet="' + id + '" title="复制代码">' + HAL.icon('copy', 'icon-sm') + '<span>复制</span></button>';
    return '<div class="code-block" data-code-id="' + id + '">' +
      '<div class="code-head"><div class="code-dots"><i></i><i></i><i></i></div>' +
      '<span class="code-title">' + HAL.esc(title) + '</span>' +
      '<div class="code-actions"><span class="code-lang">' + HAL.esc(lang) + '</span>' + actions + '</div></div>' +
      '<pre class="code-body" tabindex="0" aria-label="' + HAL.attr(title) + '"><code>' + linesHTML + '</code></pre>' +
      '</div>';
  };

  /* ---------------- markdown ---------------- */
  function inlineFormat(text) {
    if (!text) return '';
    let s = HAL.esc(text);
    const stash = [];
    function hold(html) { const key = '\u0000TOK' + stash.length + '\u0000'; stash.push(html); return key; }
    // inline code (`code` or %%code%% so lesson sources need no template-literal backticks)
    s = s.replace(/`([^`\n]+)`/g, function (_, code) { return hold('<code>' + code + '</code>'); });
    s = s.replace(/%%([^%\n]+)%%/g, function (_, code) { return hold('<code>' + code + '</code>'); });
    // images
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, function (_, alt, src) {
      return hold('<img src="' + HAL.attr(src) + '" alt="' + HAL.attr(alt) + '" loading="lazy">');
    });
    // links
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, label, href) {
      const external = /^https?:/i.test(href);
      return hold('<a href="' + HAL.attr(href) + '"' + (external ? ' target="_blank" rel="noopener"' : '') + '>' + label + '</a>');
    });
    // special lab link [[lab:id|label]]
    s = s.replace(/\[\[lab:([a-z0-9-]+)\|([^\]]+)\]\]/g, function (_, tmpl, label) {
      return hold('<a class="inline-lab" href="#/lab?template=' + HAL.attr(tmpl) + '">' + HAL.icon('flask', 'icon-sm') + label + '</a>');
    });
    // bold / highlight / strike / italic
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/==([^=\n]+)==/g, '<mark>$1</mark>');
    s = s.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
    // restore
    s = s.replace(/\u0000TOK(\d+)\u0000/g, function (_, n) { return stash[Number(n)] || ''; });
    // two-space line breaks
    s = s.replace(/ {2}\n/g, '<br>');
    return s;
  }
  HAL.inline = inlineFormat;

  function parseCodeFenceMeta(info) {
    const lang = (info.trim().split(/\s+/)[0] || 'text').toLowerCase();
    const meta = {};
    const re = /(\w+)="([^"]*)"/g;
    let m;
    while ((m = re.exec(info))) meta[m[1]] = m[2];
    if (/\bplain\b/.test(info)) meta.plain = 'true';
    return { lang: lang, meta: meta };
  }

  function parseTableRow(line) {
    let s = line.trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|')) s = s.slice(0, -1);
    return s.split('|').map(c => c.trim());
  }

  HAL.renderMarkdown = function (md) {
    if (!md) return '';
    const lines = String(md).replace(/\r\n?/g, '\n').split('\n');
    let out = [];
    let i = 0;
    const isSpecialLine = function (line, next) {
      if (!line.trim()) return true;
      if (/^```|^~~~/.test(line)) return true;
      if (/^:::/.test(line)) return true;
      if (/^#{1,6}\s+/.test(line)) return true;
      if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) return true;
      if (/^>\s?/.test(line)) return true;
      if (/^\s*([-*+]|\d+\.)\s+/.test(line)) return true;
      if (line.includes('|') && next && /^\s*\|?[\s:|-]+\|[\s:|-]*\s*$/.test(next)) return true;
      if (/^<(div|figure|svg|table|details|section|aside|p|ul|ol|blockquote)\b/i.test(line)) return true;
      return false;
    };

    while (i < lines.length) {
      let line = lines[i];
      if (!line.trim()) { i++; continue; }

      // fenced code (``` or ~~~, so lesson sources avoid backticks)
      if (/^```|^~~~/.test(line)) {
        const fence = line.slice(0, 3);
        const info = line.slice(3);
        const lang = (info.trim().split(/\s+/)[0] || 'text').toLowerCase();
        const meta = {};
        const re = /(\w+)="([^"]*)"/g;
        let mm;
        while ((mm = re.exec(info))) meta[mm[1]] = mm[2];
        i++;
        const codeLines = [];
        while (i < lines.length && lines[i].slice(0, 3) !== fence) { codeLines.push(lines[i]); i++; }
        i++; // closing fence
        out.push(HAL.renderCodeBlock(codeLines.join('\n'), lang, meta));
        continue;
      }

      // widget placeholder
      if (/^:::widget\s+/.test(line)) {
        const type = line.replace(/^:::widget\s+/, '').trim().split(/\s+/)[0];
        out.push('<div class="widget" data-widget="' + HAL.attr(type) + '"></div>');
        i++;
        if (i < lines.length && /^:::\s*$/.test(lines[i])) i++;
        continue;
      }

      // raw html fence
      if (/^:::html\s*$/.test(line)) {
        i++;
        const raw = [];
        while (i < lines.length && !/^:::\s*$/.test(lines[i])) { raw.push(lines[i]); i++; }
        i++;
        out.push(raw.join('\n'));
        continue;
      }

      // headings
      let hm = line.match(/^(#{1,6})\s+(.*)$/);
      if (hm) {
        const level = hm[1].length;
        const txt = hm[2].replace(/\s*\{#[^}]+\}\s*$/, '');
        const tag = level <= 2 ? 'h3' : level === 3 ? 'h3' : 'h4';
        out.push('<' + tag + '>' + inlineFormat(txt) + '</' + tag + '>');
        i++;
        continue;
      }

      // horizontal rule
      if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { out.push('<hr>'); i++; continue; }

      // blockquote / callout
      if (/^>\s?/.test(line)) {
        const quote = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) {
          quote.push(lines[i].replace(/^>\s?/, ''));
          i++;
        }
        const first = quote[0] || '';
        const cm = first.match(/^\[!([A-Z]+)\]\s*(.*)$/);
        if (cm) {
          const type = cm[1].toLowerCase();
          const customTitle = cm[2].trim();
          const body = quote.slice(1).join('\n').trim();
          const titles = { note: '提示', tip: '小技巧', warning: '注意', danger: '警告', key: '核心记忆' };
          const icons = { note: 'info', tip: 'lightbulb', warning: 'warning', danger: 'warning', key: 'target' };
          const cls = ['note', 'tip', 'warning', 'danger'].includes(type) ? type : 'key';
          out.push('<div class="callout callout-' + cls + '"><div class="callout-icon">' + HAL.icon(icons[type] || 'info') + '</div><div class="callout-inner"><span class="callout-title">' + HAL.esc(customTitle || titles[type] || '提示') + '</span>' + HAL.renderMarkdown(body) + '</div></div>');
        } else {
          out.push('<blockquote>' + HAL.renderMarkdown(quote.join('\n')) + '</blockquote>');
        }
        continue;
      }

      // tables
      if (line.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:|-]+\|[\s:|-]*\s*$/.test(lines[i + 1]) && /-/.test(lines[i + 1])) {
        const header = parseTableRow(line);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
          rows.push(parseTableRow(lines[i]));
          i++;
        }
        let table = '<div class="table-wrap"><table><thead><tr>' + header.map(h => '<th>' + inlineFormat(h) + '</th>').join('') + '</tr></thead><tbody>';
        rows.forEach(r => {
          table += '<tr>' + header.map((_, idx) => '<td>' + inlineFormat(r[idx] || '') + '</td>').join('') + '</tr>';
        });
        table += '</tbody></table></div>';
        out.push(table);
        continue;
      }

      // list
      if (/^\s*([-*+]|\d+\.)\s+/.test(line)) {
        const res = parseList(lines, i, (line.match(/^\s*/) || [''])[0].length);
        out.push(res.html);
        i = res.index;
        continue;
      }

      // raw html block
      if (/^<(div|figure|svg|table|details|section|aside|ul|ol|blockquote)\b/i.test(line)) {
        const raw = [];
        while (i < lines.length && lines[i].trim()) { raw.push(lines[i]); i++; }
        out.push(raw.join('\n'));
        continue;
      }

      // paragraph
      const para = [line];
      i++;
      while (i < lines.length && lines[i].trim() && !isSpecialLine(lines[i], lines[i + 1])) {
        para.push(lines[i]); i++;
      }
      out.push('<p>' + inlineFormat(para.join(' ')) + '</p>');
    }
    return out.join('\n');
  };

  function parseList(lines, start, indent) {
    let i = start;
    let ordered = /^\s*\d+\.\s+/.test(lines[i]);
    let html = ordered ? '<ol>' : '<ul>';
    let count = 0;
    while (i < lines.length) {
      const line = lines[i];
      const m = line.match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
      if (!m) break;
      const ind = m[1].length;
      if (ind < indent) break;
      if (ind > indent) {
        // nested list belongs to previous item
        const nested = parseList(lines, i, ind);
        html = html.replace(/<\/li>$/, nested.html + '</li>');
        i = nested.index;
        continue;
      }
      const itemOrdered = /^\d+\.$/.test(m[2]);
      if (count === 0) { ordered = itemOrdered; html = ordered ? '<ol>' : '<ul>'; }
      // collect continuation lines (indented, not new item)
      let content = m[3];
      i++;
      let nestedHtml = '';
      while (i < lines.length) {
        const nm = lines[i].match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
        if (nm && nm[1].length > indent) {
          const nested = parseList(lines, i, nm[1].length);
          nestedHtml += nested.html;
          i = nested.index;
          continue;
        }
        if (nm) break;
        // continuation text with indent or not, until blank/new block
        if (lines[i].trim() && /^\s{2,}/.test(lines[i]) && !/^```/.test(lines[i].trim())) {
          content += ' ' + lines[i].trim();
          i++;
          continue;
        }
        break;
      }
      html += '<li>' + inlineFormat(content) + nestedHtml + '</li>';
      count++;
    }
    html += ordered ? '</ol>' : '</ul>';
    return { html: html, index: i };
  }

  /* ---------------- delegation for copy / lab buttons ---------------- */
  document.addEventListener('click', function (e) {
    const copyBtn = e.target.closest('[data-copy-snippet]');
    if (copyBtn) {
      const snip = HAL.snippets[copyBtn.getAttribute('data-copy-snippet')];
      if (snip) HAL.copy(snip.code);
      return;
    }
    const tryBtn = e.target.closest('[data-snippet]');
    if (tryBtn) {
      const snip = HAL.snippets[tryBtn.getAttribute('data-snippet')];
      const tmpl = tryBtn.getAttribute('data-template') || 'free';
      if (snip) {
        try {
          sessionStorage.setItem('hal-inject-code', JSON.stringify({ code: snip.code, title: snip.title, template: tmpl }));
        } catch (err) {
          HAL._injectedCode = { code: snip.code, title: snip.title, template: tmpl };
        }
        location.hash = '#/lab?template=' + encodeURIComponent(tmpl);
      }
      return;
    }
    const inlineLab = e.target.closest('.inline-lab');
    if (inlineLab) { /* default anchor handles routing */ }
  });

  /* ---------------- misc ---------------- */
  HAL.hex = function (n, digits) {
    return '0x' + Math.max(0, Math.floor(n)).toString(16).toUpperCase().padStart(digits || 2, '0');
  };
  HAL.bits = function (value, width) {
    return Math.max(0, Math.floor(value)).toString(2).padStart(width || 8, '0');
  };
  HAL.rangeFill = function (input) {
    const min = parseFloat(input.min || '0');
    const max = parseFloat(input.max || '100');
    const val = parseFloat(input.value || '0');
    const pct = ((val - min) / (max - min)) * 100;
    input.style.setProperty('--fill', pct + '%');
  };
  HAL.bindRanges = function (root) {
    (root || document).querySelectorAll('input[type="range"]').forEach(function (r) {
      HAL.rangeFill(r);
      r.addEventListener('input', function () { HAL.rangeFill(r); });
    });
  };
  HAL.num = function (v, fallback) {
    const n = Number(v);
    return isFinite(n) ? n : (fallback == null ? 0 : fallback);
  };
})();
