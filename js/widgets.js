/* =========================================================
   HAL 工坊 · widgets.js
   课程内交互图解
   ========================================================= */
(function () {
  'use strict';
  const HAL = window.HAL;
  const icon = HAL.icon;
  const esc = HAL.esc;

  const WIDGETS = {};
  HAL.WIDGETS = WIDGETS;

  HAL.mountWidget = function (host, type) {
    const def = WIDGETS[type];
    if (!def) {
      host.innerHTML = '<div class="empty-state"><p>未知的交互组件：' + esc(type) + '</p></div>';
      return;
    }
    host.innerHTML =
      '<div class="widget-head"><div class="w-icon">' + icon(def.icon || 'sparkles') + '</div>' +
      '<h4>' + esc(def.title) + '</h4>' +
      (def.sub ? '<span class="w-sub">' + esc(def.sub) + '</span>' : '') + '</div>' +
      '<div class="widget-body"></div>' +
      (def.note ? '<div class="widget-foot">' + icon('info') + '<span>' + def.note + '</span></div>' : '');
    const body = host.querySelector('.widget-body');
    try { def.render(body); } catch (err) { body.innerHTML = '<p class="widget-note">交互组件加载失败：' + esc(err.message) + '</p>'; console.error(err); }
    HAL.bindRanges(host);
  };

  function stepPath(points, yHigh, yLow, width, height, pad) {
    // points: [[t, value 0/1], ...] with t in 0..1
    const x0 = pad || 8;
    const w = width - x0 * 2;
    let d = '';
    points.forEach(function (p, i) {
      const x = x0 + p[0] * w;
      const y = p[1] ? yHigh : yLow;
      if (i === 0) d += 'M' + x.toFixed(1) + ' ' + y;
      else {
        const prev = points[i - 1];
        const py = prev[1] ? yHigh : yLow;
        if (py !== y) d += ' L' + x.toFixed(1) + ' ' + py + ' L' + x.toFixed(1) + ' ' + y;
        else d += ' L' + x.toFixed(1) + ' ' + y;
      }
    });
    return d;
  }

  /* =========================================================
     1. GPIO 八种模式
     ========================================================= */
  const gpioModes = [
    { key: 'in-float', tab: '浮空输入', tabSub: 'INPUT + NOPULL', name: '输入浮空', pull: null, driver: null, input: 'digital',
      desc: '内部上拉和下拉都关闭，引脚只作为高阻输入，电平完全由外部电路决定。外部没有确定电平时，读数会随机变化。',
      use: '外部已有推挽驱动或明确电平的数字信号。', tags: ['高阻', '外部决定电平'] },
    { key: 'in-up', tab: '上拉输入', tabSub: 'INPUT + PULLUP', name: '输入上拉', pull: 'up', driver: null, input: 'digital',
      desc: '内部约 30～50kΩ 电阻把引脚拉向 3.3V。外部按键接 GND 时，松开读高、按下读低。',
      use: '接 GND 的按键、默认高电平的输入信号。', tags: ['默认高', '按键常用'] },
    { key: 'in-down', tab: '下拉输入', tabSub: 'INPUT + PULLDOWN', name: '输入下拉', pull: 'down', driver: null, input: 'digital',
      desc: '内部电阻把引脚拉向 GND。外部信号驱动高电平时读高，悬空时默认低。',
      use: '默认低电平、高电平有效的输入。', tags: ['默认低'] },
    { key: 'analog', tab: '模拟输入', tabSub: 'ANALOG', name: '模拟输入', pull: null, driver: null, input: 'analog',
      desc: '关闭数字输入通路，让引脚直接连接到 ADC。读到的不再是 0/1，而是连续电压对应的数字量。',
      use: '电位器、光敏电阻、电池分压、传感器模拟输出。', tags: ['ADC', '0～VDDA'] },
    { key: 'out-pp', tab: '推挽输出', tabSub: 'OUTPUT_PP', name: '推挽输出', pull: null, driver: 'pp', input: null,
      desc: '上管和下管交替导通，可以主动输出高电平和低电平，驱动能力较强。',
      use: 'LED、蜂鸣器、数字控制信号。', tags: ['主动高/低', '驱动较强'] },
    { key: 'out-od', tab: '开漏输出', tabSub: 'OUTPUT_OD', name: '开漏输出', pull: null, driver: 'od', input: null,
      desc: '只有下管，能主动拉低；释放时高阻。高电平必须靠外部上拉电阻，否则无法输出确定高电平。',
      use: 'I2C、共享信号线、电平转换。', tags: ['只能主动拉低', '需上拉'] },
    { key: 'af-pp', tab: '复用推挽', tabSub: 'AF_PP', name: '复用推挽输出', pull: null, driver: 'afpp', input: 'af',
      desc: '引脚交给 USART、SPI、TIM 等外设控制，由外设输出推挽信号。普通 GPIO 写操作通常不再生效。',
      use: 'USART TX、SPI SCK/MOSI、PWM 输出。', tags: ['外设控制', '推挽'] },
    { key: 'af-od', tab: '复用开漏', tabSub: 'AF_OD', name: '复用开漏输出', pull: null, driver: 'afod', input: 'af',
      desc: '外设控制的开漏输出，需要外部上拉。多个设备可以共享总线，不会出现推挽冲突。',
      use: 'I2C SCL/SDA、共享总线。', tags: ['外设控制', '开漏', '需上拉'] }
  ];

  function gpioModeSVG(m) {
    const C = '#c86745';
    const dim = '#2b4452';
    const txt = '#87a3b2';
    const txt2 = '#5d7a89';
    let s = '';
    // chip boundary
    s += '<rect x="12" y="16" width="196" height="170" rx="8" fill="rgba(10,26,32,.7)" stroke="' + dim + '" stroke-dasharray="4 4"/>';
    s += '<text x="22" y="32" fill="' + txt2 + '" font-family="monospace" font-size="7">MCU 内部</text>';
    // rails
    s += '<line x1="36" y1="48" x2="176" y2="48" stroke="#d66868" stroke-width="1.2"/>';
    s += '<text x="36" y="42" fill="#d18a8a" font-family="monospace" font-size="7">3.3V</text>';
    s += '<line x1="36" y1="158" x2="176" y2="158" stroke="#8299a4" stroke-width="1.2"/>';
    s += '<text x="36" y="169" fill="#8fa4ae" font-family="monospace" font-size="7">GND</text>';
    // pin
    s += '<line x1="176" y1="103" x2="244" y2="103" stroke="' + (m.driver || m.input ? C : dim) + '" stroke-width="1.6"/>';
    s += '<circle cx="248" cy="103" r="4.5" fill="#0a1922" stroke="#d6a647" stroke-width="1.5"/>';
    s += '<text x="216" y="96" fill="' + txt + '" font-family="monospace" font-size="7">引脚</text>';
    // pull resistor
    const pullActiveUp = m.pull === 'up';
    const pullActiveDown = m.pull === 'down';
    s += '<rect x="86" y="51" width="13" height="24" rx="2" fill="#0c1d24" stroke="' + (pullActiveUp ? C : dim) + '" stroke-width="1.2"/>';
    s += '<line x1="92.5" y1="48" x2="92.5" y2="51" stroke="' + (pullActiveUp ? C : dim) + '"/>';
    s += '<line x1="92.5" y1="75" x2="92.5" y2="103" stroke="' + (pullActiveUp ? C : dim) + '"/>';
    s += '<text x="61" y="66" fill="' + (pullActiveUp ? C : txt2) + '" font-family="monospace" font-size="6">Rup</text>';
    s += '<rect x="86" y="130" width="13" height="24" rx="2" fill="#0c1d24" stroke="' + (pullActiveDown ? C : dim) + '" stroke-width="1.2"/>';
    s += '<line x1="92.5" y1="103" x2="92.5" y2="130" stroke="' + (pullActiveDown ? C : dim) + '"/>';
    s += '<line x1="92.5" y1="154" x2="92.5" y2="158" stroke="' + (pullActiveDown ? C : dim) + '"/>';
    s += '<text x="61" y="145" fill="' + (pullActiveDown ? C : txt2) + '" font-family="monospace" font-size="6">Rdn</text>';
    // pin junction
    s += '<circle cx="92.5" cy="103" r="2.2" fill="' + (m.driver || m.input ? C : dim) + '"/>';
    s += '<line x1="92.5" y1="103" x2="176" y2="103" stroke="' + (m.driver || m.input ? C : dim) + '" stroke-width="1.2"/>';
    // output driver
    const isPP = m.driver === 'pp' || m.driver === 'afpp';
    const isOD = m.driver === 'od' || m.driver === 'afod';
    if (isPP || isOD) {
      // top transistor
      s += '<line x1="132" y1="48" x2="132" y2="70" stroke="' + (isPP ? C : dim) + '" stroke-width="1.2"/>';
      s += '<rect x="124" y="70" width="16" height="13" rx="2" fill="' + (isPP ? 'rgba(200,103,69,.13)' : '#0c1d24') + '" stroke="' + (isPP ? C : dim) + '"/>';
      s += '<text x="128" y="79" fill="' + (isPP ? C : txt2) + '" font-family="monospace" font-size="6">P</text>';
      s += '<line x1="132" y1="83" x2="132" y2="103" stroke="' + (isPP ? C : dim) + '"/>';
      // bottom transistor
      s += '<line x1="152" y1="158" x2="152" y2="136" stroke="' + (isPP || isOD ? C : dim) + '" stroke-width="1.2"/>';
      s += '<rect x="144" y="123" width="16" height="13" rx="2" fill="' + (isPP || isOD ? 'rgba(200,103,69,.13)' : '#0c1d24') + '" stroke="' + (isPP || isOD ? C : dim) + '"/>';
      s += '<text x="148" y="132" fill="' + (isPP || isOD ? C : txt2) + '" font-family="monospace" font-size="6">N</text>';
      s += '<line x1="152" y1="123" x2="152" y2="103" stroke="' + (isPP || isOD ? C : dim) + '"/>';
      // out label
      if (isPP) s += '<text x="112" y="100" fill="' + C + '" font-family="monospace" font-size="6">OUT</text>';
      if (isOD) s += '<text x="112" y="100" fill="' + C + '" font-family="monospace" font-size="6">OUT</text><text x="185" y="130" fill="' + C + '" font-family="monospace" font-size="6">需外部上拉</text>';
      if (m.driver === 'afpp' || m.driver === 'afod') {
        s += '<rect x="38" y="92" width="34" height="22" rx="3" fill="rgba(200,103,69,.08)" stroke="' + C + '"/>';
        s += '<text x="47" y="106" fill="' + C + '" font-family="monospace" font-size="6">外设 AF</text>';
        s += '<line x1="72" y1="103" x2="124" y2="103" stroke="' + C + '" stroke-dasharray="3 3"/>';
      }
    } else {
      s += '<text x="113" y="107" fill="' + txt2 + '" font-family="monospace" font-size="6">输出级关闭</text>';
    }
    // input path
    if (m.input === 'digital') {
      s += '<rect x="116" y="84" width="24" height="16" rx="2" fill="rgba(107,184,255,.08)" stroke="#6bb8ff"/>';
      s += '<text x="121" y="94" fill="#8dc8ff" font-family="monospace" font-size="6">IN</text>';
      s += '<line x1="140" y1="92" x2="158" y2="92" stroke="#6bb8ff" stroke-dasharray="2 2"/>';
      s += '<text x="160" y="92" fill="#8dc8ff" font-family="monospace" font-size="6">IDR</text>';
    } else if (m.input === 'analog') {
      s += '<rect x="118" y="74" width="30" height="18" rx="2" fill="rgba(255,179,92,.08)" stroke="#ffb35c"/>';
      s += '<text x="123" y="86" fill="#ffcf89" font-family="monospace" font-size="6">ADC</text>';
      s += '<line x1="148" y1="83" x2="168" y2="83" stroke="#ffb35c" stroke-dasharray="2 2"/>';
    } else if (m.input === 'af') {
      s += '<rect x="116" y="112" width="31" height="18" rx="2" fill="rgba(184,157,255,.08)" stroke="#b89dff"/>';
      s += '<text x="121" y="124" fill="#c8b6ff" font-family="monospace" font-size="6">外设输入</text>';
    }
    // labels
    s += '<text x="22" y="122" fill="' + C + '" font-family="monospace" font-size="7.5">' + esc(m.name) + '</text>';
    const state = m.driver ? '输出' : '输入';
    s += '<text x="22" y="136" fill="' + txt2 + '" font-family="monospace" font-size="6">' + state + '</text>';
    return '<svg viewBox="0 0 260 198" role="img" aria-label="' + esc(m.name) + '内部结构示意图">' + s + '</svg>';
  }

  WIDGETS['gpio-modes'] = {
    title: 'GPIO 内部结构 · 点击切换模式',
    icon: 'zap',
    sub: '交互图解',
    note: '示意图只保留关键通路，实际 GPIO 还包含保护二极管、施密特触发器和速度控制等细节。',
    render: function (body) {
      body.innerHTML =
        '<div class="gmode-tabs">' + gpioModes.map(function (m, i) {
          return '<button class="gmode-tab' + (i === 0 ? ' is-active' : '') + '" data-gmode="' + i + '">' + m.tab + '<span>' + m.tabSub + '</span></button>';
        }).join('') + '</div>' +
        '<div class="gmode-body"><div class="gmode-figure"></div><div class="gmode-copy"></div></div>';
      const fig = body.querySelector('.gmode-figure');
      const copy = body.querySelector('.gmode-copy');
      function show(i) {
        const m = gpioModes[i];
        body.querySelectorAll('[data-gmode]').forEach(function (b) { b.classList.toggle('is-active', Number(b.dataset.gmode) === i); });
        fig.innerHTML = gpioModeSVG(m);
        copy.innerHTML = '<h5>' + esc(m.name) + '</h5><p>' + esc(m.desc) + '</p>' +
          '<div class="gmode-use"><b>适用：</b>' + esc(m.use) + '</div>' +
          '<div class="gmode-state">' + m.tags.map(function (t) { return '<span class="hot">' + esc(t) + '</span>'; }).join('') + '</div>';
      }
      body.querySelectorAll('[data-gmode]').forEach(function (b) {
        b.addEventListener('click', function () { show(Number(b.dataset.gmode)); });
      });
      show(0);
    }
  };

  /* =========================================================
     2. LED 输出小实验
     ========================================================= */
  WIDGETS['led-output'] = {
    title: 'PC13 板载 LED · 低电平点亮',
    icon: 'zap',
    sub: '动手点击',
    note: '真实开发板上 PC13 常见接法为：3.3V → LED → 电阻 → PC13。写 RESET 时 PC13 为低，电流流过 LED，灯亮。',
    render: function (body) {
      let level = 1; // 1 high, 0 low
      body.innerHTML =
        '<div class="led-demo">' +
          '<div class="led-demo-board">' +
            '<div class="led-bulb red" id="led-demo-bulb"><div class="led-glass"></div><div class="led-legs"><i></i><i></i></div></div>' +
            '<div style="font-family:var(--font-mono);font-size:8px;color:#6a8796;line-height:1.7;text-align:left">PC13<br><span id="led-demo-level">HIGH</span><br><span id="led-demo-state" style="color:#ff9b9b">灭</span></div>' +
          '</div>' +
          '<div class="led-controls">' +
            '<div class="pin-code" style="margin-bottom:10px"><span>GPIOC</span><span>GPIO_PIN_13</span></div>' +
            '<div class="led-btn-row">' +
              '<button class="btn btn-sm btn-secondary" data-led-level="0">输出低电平</button>' +
              '<button class="btn btn-sm btn-secondary" data-led-level="1">输出高电平</button>' +
              '<button class="btn btn-sm btn-ghost" data-led-level="toggle">翻转</button>' +
            '</div>' +
            '<div class="led-state"><b id="led-demo-code">HAL_GPIO_WritePin(GPIOC, GPIO_PIN_13, GPIO_PIN_SET);</b><br><span id="led-demo-note">电平高 → LED 两端电压差不足 → 灯灭</span></div>' +
          '</div>' +
        '</div>';
      const bulb = body.querySelector('#led-demo-bulb');
      const levelEl = body.querySelector('#led-demo-level');
      const stateEl = body.querySelector('#led-demo-state');
      const codeEl = body.querySelector('#led-demo-code');
      const noteEl = body.querySelector('#led-demo-note');
      function render() {
        const low = level === 0;
        bulb.classList.toggle('on', low);
        levelEl.textContent = level ? 'HIGH (3.3V)' : 'LOW (0V)';
        stateEl.textContent = low ? '亮' : '灭';
        codeEl.textContent = 'HAL_GPIO_WritePin(GPIOC, GPIO_PIN_13, ' + (level ? 'GPIO_PIN_SET' : 'GPIO_PIN_RESET') + ');';
        noteEl.textContent = low ? 'PC13 被拉低 → 电流从 3.3V 流过 LED → 灯亮' : 'PC13 为高 → LED 两端几乎等电位 → 灯灭';
      }
      body.querySelectorAll('[data-led-level]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const v = btn.dataset.ledLevel;
          level = v === 'toggle' ? (level ? 0 : 1) : Number(v);
          render();
        });
      });
      render();
    }
  };

  /* =========================================================
     3. 按键抖动与消抖
     ========================================================= */
  WIDGETS.debounce = {
    title: '一次按键，为什么会产生多个边沿？',
    icon: 'activity',
    sub: '波形演示',
    note: '真实按键的抖动时间和次数并不固定。示例使用 1ms 采样与 20ms 稳定确认，实际参数要按器件和场景调整。',
    render: function (body) {
      let debounceOn = true;
      let pressed = false;
      body.innerHTML =
        '<div class="debounce-demo">' +
          '<div class="debounce-top">' +
            '<button class="big-push-btn" id="db-btn">模拟按下<br>并松开</button>' +
            '<label class="w-switch"><input type="checkbox" id="db-toggle" checked> 软件消抖（20ms）</label>' +
            '<div class="debounce-result">原始边沿：<b id="db-raw-count">0</b><span>消抖后事件：<b id="db-clean-count">0</b> 次按下</span></div>' +
          '</div>' +
          '<div class="debounce-wave"><svg class="scope-svg" viewBox="0 0 560 150" preserveAspectRatio="none" aria-label="按键抖动波形">' +
            '<defs><pattern id="dbgrid" width="28" height="25" patternUnits="userSpaceOnUse"><path d="M28 0H0V25" fill="none" stroke="rgba(110,160,180,.12)" stroke-width=".6"/></pattern></defs>' +
            '<rect width="560" height="150" fill="url(#dbgrid)"/>' +
            '<text x="10" y="26" fill="#5d7f90" font-family="monospace" font-size="8">原始电平</text>' +
            '<text x="10" y="118" fill="#5d7f90" font-family="monospace" font-size="8">消抖输出</text>' +
            '<path id="db-raw" fill="none" stroke="#ffb35c" stroke-width="1.8"/>' +
            '<path id="db-clean" fill="none" stroke="#c86745" stroke-width="1.8"/>' +
            '<line x1="8" y1="76" x2="552" y2="76" stroke="rgba(110,160,180,.2)" stroke-dasharray="3 4"/>' +
            '<text x="528" y="146" fill="#3f5d6c" font-family="monospace" font-size="7">时间 →</text>' +
          '</svg></div>' +
          '<div class="debounce-result"><span>黄色：原始触点电平</span><span>青色：消抖后的稳定状态</span><span>时间窗约 240ms</span></div>' +
        '</div>';
      const rawPath = body.querySelector('#db-raw');
      const cleanPath = body.querySelector('#db-clean');
      const rawCountEl = body.querySelector('#db-raw-count');
      const cleanCountEl = body.querySelector('#db-clean-count');
      const btn = body.querySelector('#db-btn');
      let cleanPresses = 0, rawEdges = 0;
      let seqRaw = [], seqClean = [];

      function gen() {
        // 240 samples, 1ms each; idle high -> press bounces -> release bounces -> idle high
        const raw = [];
        const clean = [];
        const bouncePattern = [0, 1, 0, 1, 1, 0, 0, 1, 0, 0, 0, 0, 0];
        for (let t = 0; t < 260; t++) {
          let v = 1;
          if (t >= 30 && t < 150) {
            const idx = t - 30;
            if (idx < bouncePattern.length) v = bouncePattern[idx];
            else v = 0;
          } else if (t >= 150 && t < 180) {
            const idx = t - 150;
            const rel = [1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 1];
            v = idx < rel.length ? rel[idx] : 1;
          } else {
            v = 1;
          }
          raw.push(v);
        }
        let stable = 1, lastChange = 0;
        for (let t = 0; t < raw.length; t++) {
          if (raw[t] !== stable) {
            if (t - lastChange >= 20) { /* candidate already handled */ }
          }
          if (raw[t] !== raw[t - 1] || t === 0) lastChange = t;
          if (t > 20) {
            // debounce: accept value after it has been stable for 20 consecutive samples
            let same = true;
            for (let k = t - 19; k <= t; k++) { if (raw[k] !== raw[t]) { same = false; break; } }
            if (same) stable = raw[t];
          }
          clean.push(stable);
        }
        return { raw: raw, clean: clean };
      }

      function draw() {
        const data = gen();
        seqRaw = data.raw; seqClean = data.clean;
        rawEdges = 0; cleanPresses = 0;
        for (let i = 1; i < data.raw.length; i++) {
          if (data.raw[i] !== data.raw[i - 1]) rawEdges++;
          if (data.clean[i] === 0 && data.clean[i - 1] === 1) cleanPresses++;
        }
        const mk = function (arr, highY, lowY) {
          let d = '';
          for (let i = 0; i < arr.length; i++) {
            const x = 8 + (i / (arr.length - 1)) * 544;
            const y = arr[i] ? highY : lowY;
            if (i === 0) d = 'M' + x + ' ' + y;
            else d += ' L' + x + ' ' + y;
          }
          return d;
        };
        rawPath.setAttribute('d', mk(data.raw, 30, 62));
        cleanPath.setAttribute('d', mk(data.clean, 90, 122));
        rawCountEl.textContent = rawEdges;
        cleanCountEl.textContent = debounceOn ? cleanPresses : '—';
      }

      function simulate() {
        btn.classList.add('is-down');
        setTimeout(function () { btn.classList.remove('is-down'); }, 110);
        draw();
      }
      btn.addEventListener('click', simulate);
      body.querySelector('#db-toggle').addEventListener('change', function (e) {
        debounceOn = e.target.checked;
        draw();
      });
      draw();
    }
  };

  /* =========================================================
     4. NVIC 抢占演示
     ========================================================= */
  WIDGETS['nvic-preempt'] = {
    title: '抢占优先级如何影响执行顺序',
    icon: 'activity',
    sub: '时间线演示',
    note: '子优先级只在多个中断同时挂起时决定先后，不能抢占。这里只演示抢占优先级。',
    render: function (body) {
      body.innerHTML =
        '<div class="preempt-demo">' +
          '<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:4px">' +
            '<label style="font-size:10px;color:var(--text-3)">中断 A 抢占级 <select class="sel-input" id="pa" style="width:56px;height:26px;margin-left:5px"><option>0</option><option selected>2</option><option>3</option></select></label>' +
            '<label style="font-size:10px;color:var(--text-3)">中断 B 抢占级 <select class="sel-input" id="pb" style="width:56px;height:26px;margin-left:5px"><option>0</option><option selected>1</option><option>3</option></select></label>' +
            '<button class="btn btn-sm btn-primary" id="play-preempt" style="margin-left:auto">' + icon('play') + '播放</button>' +
          '</div>' +
          '<div class="preempt-track">' +
            '<div class="preempt-row"><span class="preempt-label">主循环</span><div class="preempt-lane"><div class="preempt-block main" style="left:0;width:100%">main()</div></div></div>' +
            '<div class="preempt-row"><span class="preempt-label">ISR A</span><div class="preempt-lane" id="lane-a"></div></div>' +
            '<div class="preempt-row"><span class="preempt-label">ISR B</span><div class="preempt-lane" id="lane-b"></div></div>' +
          '</div>' +
          '<div class="preempt-legend"><span><i style="background:#ffb35c"></i>中断 A</span><span><i style="background:#ff7fa8"></i>中断 B</span><span><i style="background:#6d9ab4"></i>主循环</span></div>' +
          '<div class="widget-note" id="preempt-explain"></div>' +
        '</div>';
      const laneA = body.querySelector('#lane-a');
      const laneB = body.querySelector('#lane-b');
      const pa = body.querySelector('#pa');
      const pb = body.querySelector('#pb');
      const explain = body.querySelector('#preempt-explain');
      function render(animate) {
        const a = Number(pa.value), b = Number(pb.value);
        const bHigher = b < a;
        const startA = 8, durA = 58;
        let aBlocks, bStart, bDur = 26, note;
        if (bHigher) {
          const a1 = 34;
          aBlocks = [[startA, a1], [a1 + bDur, durA - a1]];
          bStart = a1;
          note = 'B 的抢占优先级为 ' + b + '，高于 A 的 ' + a + '。A 执行到一半时被 B 打断，B 返回后 A 继续。';
        } else {
          aBlocks = [[startA, durA]];
          bStart = startA + durA;
          note = 'B 的抢占优先级为 ' + b + '，低于或等于 A 的 ' + a + '。B 必须等 A 执行完才能开始，不能嵌套。';
        }
        laneA.innerHTML = aBlocks.map(function (blk, i) {
          return '<div class="preempt-block isr-a" style="left:' + blk[0] + '%;width:' + blk[1] + '%;' + (animate ? 'animation:fadeIn .25s ' + (i === 0 ? 0.05 : 0.55) + 's both' : '') + '">A</div>';
        }).join('');
        if (bStart + bDur > 100) bStart = 100 - bDur;
        laneB.innerHTML = '<div class="preempt-block isr-b" style="left:' + bStart + '%;width:' + bDur + '%;' + (animate ? 'animation:fadeIn .25s ' + (bHigher ? 0.55 : 1.05) + 's both' : '') + '">B</div>';
        explain.textContent = note;
      }
      pa.addEventListener('change', function () { render(false); });
      pb.addEventListener('change', function () { render(false); });
      body.querySelector('#play-preempt').addEventListener('click', function () { render(true); });
      render(false);
    }
  };

  /* =========================================================
     5. 定时器计算器
     ========================================================= */
  WIDGETS['timer-calc'] = {
    title: 'TIM 参数计算器',
    icon: 'clock',
    sub: 'PSC / ARR / CCR',
    note: 'F103 的 TIM2/3/4 为 16 位，ARR 和 PSC 都不能超过 65535。此处按向上计数、PWM 模式 1 计算。',
    render: function (body) {
      const state = { tab: 'base', clock: 72, psc: 71, arr: 999, ccr: 500 };
      body.innerHTML = '<div class="tcalc-tabs">' +
        '<button class="btn btn-sm btn-secondary is-active" data-tc-tab="base">定时中断</button>' +
        '<button class="btn btn-sm btn-ghost" data-tc-tab="pwm">PWM</button>' +
        '<button class="btn btn-sm btn-ghost" data-tc-tab="servo">舵机</button>' +
      '</div><div class="tcalc-host"></div>';
      const host = body.querySelector('.tcalc-host');
      function calc() {
        const clock = Math.max(1, Number(state.clock) || 72) * 1e6;
        const psc = HAL.clamp(Number(state.psc) || 0, 0, 65535);
        const arr = HAL.clamp(Number(state.arr) || 1, 1, 65535);
        const cnt = clock / (psc + 1);
        const period = (arr + 1) / cnt;
        const freq = 1 / period;
        return { clock: clock, psc: psc, arr: arr, cnt: cnt, period: period, freq: freq };
      }
      function fmtTime(s) {
        if (s >= 1) return (s).toFixed(3) + ' s';
        if (s >= 1e-3) return (s * 1e3).toFixed(3) + ' ms';
        return (s * 1e6).toFixed(2) + ' μs';
      }
      function fmtHz(f) {
        if (f >= 1e6) return (f / 1e6).toFixed(2) + ' MHz';
        if (f >= 1e3) return (f / 1e3).toFixed(2) + ' kHz';
        return f.toFixed(2) + ' Hz';
      }
      function render() {
        body.querySelectorAll('[data-tc-tab]').forEach(function (b) {
          const on = b.dataset.tcTab === state.tab;
          b.classList.toggle('is-active', on);
          b.classList.toggle('btn-secondary', on);
          b.classList.toggle('btn-ghost', !on);
        });
        if (state.tab === 'base') {
          host.innerHTML =
            '<div class="tcalc-grid">' +
              '<div>' +
                '<div class="range-row"><label class="range-label">TIM 时钟 <b>f_TIM</b></label><input class="num-input" id="tc-clock" type="number" min="1" max="200" value="' + state.clock + '"><span class="range-val">MHz</span></div>' +
                '<div class="range-row"><label class="range-label">预分频 <b>PSC</b></label><input class="num-input" id="tc-psc" type="number" min="0" max="65535" value="' + state.psc + '"><span class="range-val">÷' + (state.psc + 1) + '</span></div>' +
                '<div class="range-row"><label class="range-label">自动重装 <b>ARR</b></label><input class="num-input" id="tc-arr" type="number" min="1" max="65535" value="' + state.arr + '"><span class="range-val">' + (state.arr + 1) + ' 拍</span></div>' +
              '</div>' +
              '<div class="tcalc-result">' +
                '<div class="tcalc-big" id="tc-out">' + fmtTime(calc().period) + '</div>' +
                '<div class="tcalc-formula" id="tc-formula"></div>' +
                '<div class="tcalc-sub"><div>更新频率<b id="tc-freq">' + fmtHz(calc().freq) + '</b></div><div>计数频率<b>' + fmtHz(calc().cnt) + '</b></div></div>' +
              '</div>' +
            '</div>';
        } else if (state.tab === 'pwm') {
          const c = calc();
          state.ccr = HAL.clamp(state.ccr, 0, state.arr + 1);
          const duty = state.ccr / (state.arr + 1);
          host.innerHTML =
            '<div class="tcalc-grid">' +
              '<div>' +
                '<div class="range-row"><label class="range-label">TIM 时钟 <b>MHz</b></label><input class="num-input" id="tc-clock" type="number" value="' + state.clock + '"><span class="range-val">MHz</span></div>' +
                '<div class="range-row"><label class="range-label">预分频 <b>PSC</b></label><input class="num-input" id="tc-psc" type="number" min="0" max="65535" value="' + state.psc + '"><span class="range-val">' + (state.psc + 1) + '</span></div>' +
                '<div class="range-row"><label class="range-label">周期 <b>ARR</b></label><input class="num-input" id="tc-arr" type="number" min="1" max="65535" value="' + state.arr + '"><span class="range-val">' + (state.arr + 1) + '</span></div>' +
                '<div class="range-row"><label class="range-label">比较值 <b>CCR</b></label><input class="num-input" id="tc-ccr" type="number" min="0" max="' + (state.arr + 1) + '" value="' + state.ccr + '"><span class="range-val">' + (duty * 100).toFixed(1) + '%</span></div>' +
              '</div>' +
              '<div class="tcalc-result">' +
                '<div class="tcalc-big" id="tc-out">' + fmtHz(c.freq) + '</div>' +
                '<div class="tcalc-formula">f = f_TIM / ((PSC+1)(ARR+1))<br>Duty = CCR / (ARR+1) = ' + (duty * 100).toFixed(2) + '%<br>高电平时间 = ' + fmtTime(c.period * duty) + '</div>' +
              '</div>' +
            '</div>';
        } else {
          // servo fixed PSC 71 ARR 19999, CCR in microseconds
          state.clock = 72; state.psc = 71; state.arr = 19999;
          state.ccr = HAL.clamp(state.ccr, 500, 2500);
          const angle = HAL.clamp((state.ccr - 500) / 2000 * 180, 0, 180);
          host.innerHTML =
            '<div class="tcalc-grid">' +
              '<div>' +
                '<div class="range-row"><label class="range-label">计数频率</label><span class="range-val" style="border:0;background:none;text-align:left;padding-left:0">1 MHz（1μs）</span><span></span></div>' +
                '<div class="range-row"><label class="range-label">周期 ARR</label><span class="range-val" style="border:0;background:none;text-align:left;padding-left:0">19999 → 20ms</span><span></span></div>' +
                '<div class="range-row"><label class="range-label">脉宽 CCR</label><input class="num-input" id="tc-ccr" type="number" min="500" max="2500" step="10" value="' + state.ccr + '"><span class="range-val">μs</span></div>' +
                '<input type="range" id="tc-ccr-range" min="500" max="2500" step="10" value="' + state.ccr + '">' +
              '</div>' +
              '<div class="tcalc-result">' +
                '<div class="tcalc-big">' + angle.toFixed(1) + '°<span>估计角度</span></div>' +
                '<div class="tcalc-formula">角 度 = (脉宽 - 500) / 2000 × 180°<br>PSC=71, ARR=19999, f=50Hz<br>0.5ms → 0°，2.5ms → 180°</div>' +
              '</div>' +
            '</div>';
        }
        const formula = host.querySelector('#tc-formula');
        if (formula && state.tab !== 'servo') {
          const c = calc();
          formula.innerHTML = 'T = (PSC+1)(ARR+1)/f_TIM<br>' +
            'T = ' + (c.psc + 1) + ' × ' + (c.arr + 1) + ' / ' + (state.clock * 1e6).toExponential(2) +
            '<br>= ' + fmtTime(c.period);
        }
        const out = host.querySelector('#tc-out');
        if (out && state.tab === 'base') {
          out.textContent = fmtTime(calc().period);
          host.querySelector('#tc-freq').textContent = fmtHz(calc().freq);
        }
        HAL.bindRanges(host);
        bindInputs();
      }
      function bindInputs() {
        const clk = host.querySelector('#tc-clock');
        const psc = host.querySelector('#tc-psc');
        const arr = host.querySelector('#tc-arr');
        const ccr = host.querySelector('#tc-ccr');
        const range = host.querySelector('#tc-ccr-range');
        if (clk) clk.addEventListener('change', function () { state.clock = HAL.clamp(HAL.num(clk.value, 72), 1, 200); render(); });
        if (psc) psc.addEventListener('change', function () { state.psc = HAL.clamp(HAL.num(psc.value, 0), 0, 65535); render(); });
        if (arr) arr.addEventListener('change', function () { state.arr = HAL.clamp(HAL.num(arr.value, 999), 1, 65535); if (state.ccr > state.arr + 1) state.ccr = state.arr + 1; render(); });
        if (ccr) ccr.addEventListener('change', function () { state.ccr = HAL.clamp(HAL.num(ccr.value, 0), 0, state.tab === 'servo' ? 2500 : state.arr + 1); render(); });
        if (range) range.addEventListener('change', function () { state.ccr = Number(range.value); render(); });
      }
      body.querySelectorAll('[data-tc-tab]').forEach(function (b) {
        b.addEventListener('click', function () {
          state.tab = b.dataset.tcTab;
          if (state.tab === 'servo' && state.ccr > 2500) state.ccr = 1500;
          render();
        });
      });
      render();
    }
  };

  /* =========================================================
     6. PWM 波形与 LED
     ========================================================= */
  WIDGETS['pwm-wave'] = {
    title: 'PWM 波形与亮度',
    icon: 'activity',
    sub: '拖动参数',
    note: '示意图假设 PWM 模式 1、向上计数、高电平有效。实际 LED 亮度还受接法、限流电阻和人眼感知曲线影响。',
    render: function (body) {
      const state = { psc: 71, arr: 999, ccr: 250, clock: 72 };
      body.innerHTML =
        '<div class="pwm-widget-grid">' +
          '<div class="scope-panel">' +
            '<div class="scope-head"><span>PWM OUTPUT</span><span class="live" id="pwm-live">1.000 kHz</span></div>' +
            '<svg class="scope-svg" viewBox="0 0 380 150" preserveAspectRatio="none" id="pwm-scope">' +
              '<defs><pattern id="pwmGrid" width="25.33" height="25" patternUnits="userSpaceOnUse"><path d="M25.33 0H0V25" fill="none" stroke="rgba(110,160,180,.12)" stroke-width=".6"/></pattern></defs>' +
              '<rect width="380" height="150" fill="url(#pwmGrid)"/>' +
              '<line x1="8" y1="105" x2="372" y2="105" stroke="rgba(110,160,180,.25)"/>' +
              '<line x1="8" y1="35" x2="372" y2="35" stroke="rgba(110,160,180,.12)" stroke-dasharray="3 4"/>' +
              '<path id="pwm-wave" class="scope-wave"/>' +
              '<text x="10" y="31" fill="#5d7f90" font-family="monospace" font-size="7">3.3V</text>' +
              '<text x="10" y="118" fill="#5d7f90" font-family="monospace" font-size="7">0V</text>' +
              '<text x="330" y="145" fill="#3f5d6c" font-family="monospace" font-size="7">t →</text>' +
            '</svg>' +
            '<div class="scope-head" style="margin:6px 0 0"><span>TON</span><span id="pwm-ton">250 μs</span></div>' +
          '</div>' +
          '<div class="pwm-side">' +
            '<div class="pwm-led-preview"><div class="pwm-led-glow" id="pwm-glow"></div><div class="pwm-led-core"></div></div>' +
            '<div class="w-stat" style="margin-top:10px"><div class="ws-label">频率</div><div class="ws-value" id="pwm-freq">1.000 kHz</div></div>' +
            '<div class="w-stat" style="margin-top:6px"><div class="ws-label">占空比</div><div class="ws-value" id="pwm-duty">25.0%</div></div>' +
            '<div class="w-stat" style="margin-top:6px"><div class="ws-label">平均电压</div><div class="ws-value" id="pwm-vavg">0.825 V</div></div>' +
          '</div>' +
        '</div>' +
        '<div class="pwm-controls">' +
          '<div class="range-row"><label class="range-label">预分频 <b>PSC</b></label><input type="range" id="pwm-psc" min="0" max="720" step="1" value="71"><span class="range-val" id="pwm-psc-v">71</span></div>' +
          '<div class="range-row"><label class="range-label">周期 <b>ARR</b></label><input type="range" id="pwm-arr" min="9" max="20000" step="1" value="999"><span class="range-val" id="pwm-arr-v">999</span></div>' +
          '<div class="range-row"><label class="range-label">占空比 <b>CCR</b></label><input type="range" id="pwm-ccr" min="0" max="1000" step="1" value="250"><span class="range-val" id="pwm-ccr-v">250</span></div>' +
        '</div>' +
        '<div class="pwm-presets"><span>快速预设：</span><button class="badge" data-pwm-preset="1k">LED 1kHz</button><button class="badge" data-pwm-preset="servo">舵机 50Hz</button><button class="badge" data-pwm-preset="20k">电机 20kHz</button></div>';
      const $ = function (s) { return body.querySelector(s); };
      const psc = $('#pwm-psc'), arr = $('#pwm-arr'), ccr = $('#pwm-ccr');
      function calc() {
        const clock = state.clock * 1e6;
        const pscv = Number(psc.value), arrv = Number(arr.value), ccrv = Number(ccr.value);
        const f = clock / ((pscv + 1) * (arrv + 1));
        const period = 1 / f;
        const duty = ccrv / (arrv + 1);
        return { f: f, period: period, duty: duty, psc: pscv, arr: arrv, ccr: ccrv };
      }
      function draw() {
        const c = calc();
        const cycles = 3;
        let points = [];
        const x0 = 8, x1 = 372, w = x1 - x0;
        for (let i = 0; i < cycles; i++) {
          const s = x0 + (i / cycles) * w;
          const e = x0 + ((i + 1) / cycles) * w;
          const hi = s + c.duty * (e - s);
          points.push([s, 0], [s, 1]);
          if (c.duty > 0.001) { points.push([hi, 1], [hi, 0]); }
          if (i === cycles - 1) points.push([e, 0]);
          else points.push([e, 0], [e, 1]);
        }
        let d = '';
        points.forEach(function (p, i) {
          const y = p[1] ? 35 : 105;
          if (i === 0) d = 'M' + p[0] + ' ' + y;
          else {
            const prev = points[i - 1];
            const py = prev[1] ? 35 : 105;
            if (p[0] === prev[0]) d += ' L' + p[0] + ' ' + y;
            else d += ' L' + p[0] + ' ' + py + ' L' + p[0] + ' ' + y;
          }
        });
        $('#pwm-wave').setAttribute('d', d);
        const freq = c.f >= 1e6 ? (c.f / 1e6).toFixed(2) + ' MHz' : c.f >= 1e3 ? (c.f / 1e3).toFixed(3) + ' kHz' : c.f.toFixed(1) + ' Hz';
        const dutyPct = (c.duty * 100).toFixed(1);
        $('#pwm-live').textContent = freq;
        $('#pwm-freq').textContent = freq;
        $('#pwm-duty').textContent = dutyPct + '%';
        $('#pwm-psc-v').textContent = c.psc;
        $('#pwm-arr-v').textContent = c.arr;
        $('#pwm-ccr-v').textContent = c.ccr;
        $('#pwm-ton').textContent = (c.period * c.duty * 1e6).toFixed(1) + ' μs';
        $('#pwm-vavg').textContent = (3.3 * c.duty).toFixed(3) + ' V';
        ccr.max = c.arr + 1;
        if (Number(ccr.value) > c.arr + 1) ccr.value = c.arr + 1;
        const glow = $('#pwm-glow');
        glow.style.opacity = String(Math.min(1, 0.12 + c.duty * 1.1));
        glow.style.transform = 'scale(' + (0.75 + c.duty * 0.35) + ')';
        HAL.rangeFill(psc); HAL.rangeFill(arr); HAL.rangeFill(ccr);
      }
      [psc, arr, ccr].forEach(function (inp) { inp.addEventListener('input', draw); });
      body.querySelectorAll('[data-pwm-preset]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (b.dataset.pwmPreset === '1k') {
            psc.value = 71; arr.value = 999; ccr.value = 250;
            draw();
            HAL.toast('已应用 1kHz / 25%：适合 LED 调光', 'success');
          }
          if (b.dataset.pwmPreset === 'servo') {
            psc.value = 71; arr.value = 19999;
            draw();
            ccr.value = 1500;
            draw();
            HAL.toast('已应用 50Hz / 1.5ms：舵机中位', 'success');
          }
          if (b.dataset.pwmPreset === '20k') {
            psc.value = 39; arr.value = 89; ccr.value = 45;
            draw();
            HAL.toast('已应用约 20kHz / 50%：适合直流电机', 'success');
          }
        });
      });
      draw();
    }
  };

  /* =========================================================
     7. UART 帧格式
     ========================================================= */
  WIDGETS['uart-frame'] = {
    title: 'UART 帧格式生成器',
    icon: 'terminal',
    sub: '输入一个字符',
    note: '数据位按 LSB 先发送。图中 1 表示高电平，0 表示低电平；线路空闲时为高。实际传输还包括双方波特率误差和采样对齐。',
    render: function (body) {
      body.innerHTML =
        '<div class="uart-controls">' +
          '<div class="widget-panel">' +
            '<div class="range-row" style="grid-template-columns:72px 1fr"><label class="range-label">字符</label><input class="num-input" id="uf-char" maxlength="1" value="A" style="width:70px"><span class="range-val" id="uf-hex">0x41</span></div>' +
            '<div class="range-row" style="grid-template-columns:72px 1fr"><label class="range-label">波特率</label><select class="sel-input" id="uf-baud"><option>9600</option><option selected>115200</option><option>921600</option></select><span></span></div>' +
            '<div class="range-row" style="grid-template-columns:72px 1fr"><label class="range-label">校验</label><select class="sel-input" id="uf-parity"><option value="N">无 (N)</option><option value="E">偶校验 (E)</option><option value="O">奇校验 (O)</option></select><span></span></div>' +
            '<div class="range-row" style="grid-template-columns:72px 1fr"><label class="range-label">停止位</label><select class="sel-input" id="uf-stop"><option value="1">1 位</option><option value="2">2 位</option></select><span></span></div>' +
          '</div>' +
          '<div class="widget-panel" style="display:flex;flex-direction:column;justify-content:center">' +
            '<div class="w-stat"><div class="ws-label">帧总位数</div><div class="ws-value" id="uf-bits">10</div></div>' +
            '<div class="w-stat" style="margin-top:6px"><div class="ws-label">单帧时间</div><div class="ws-value" id="uf-time">86.8 μs</div></div>' +
            '<div class="w-stat" style="margin-top:6px"><div class="ws-label">理论吞吐</div><div class="ws-value" id="uf-throughput">11520 B/s</div></div>' +
          '</div>' +
        '</div>' +
        '<div class="uart-frame-wrap"><div class="uart-bits" id="uf-bits-row"></div></div>' +
        '<div class="uart-stats"><span>发送顺序：<b>起始位 → D0…D7 → 校验位 → 停止位</b></span><span>LSB First</span></div>';
      const $ = function (s) { return body.querySelector(s); };
      function render() {
        const ch = $('#uf-char').value || 'A';
        const code = ch.codePointAt(0) & 0xff;
        const baud = Number($('#uf-baud').value);
        const parity = $('#uf-parity').value;
        const stop = Number($('#uf-stop').value);
        const dataBits = [];
        for (let i = 0; i < 8; i++) dataBits.push((code >> i) & 1);
        let parityBit = null;
        if (parity !== 'N') {
          const ones = dataBits.reduce((a, b) => a + b, 0);
          parityBit = parity === 'E' ? (ones % 2) : (ones % 2 === 0 ? 1 : 0);
        }
        const bits = [{ v: 0, label: 'START' }];
        for (let i = 0; i < 8; i++) bits.push({ v: dataBits[i], label: 'D' + i });
        if (parityBit !== null) bits.push({ v: parityBit, label: 'PAR' });
        for (let i = 0; i < stop; i++) bits.push({ v: 1, label: 'STOP' + (stop > 1 ? (i + 1) : '') });
        const row = $('#uf-bits-row');
        row.innerHTML = bits.map(function (b) {
          return '<div class="ubit ' + (b.v ? 'high' : 'low') + '"><span class="bval">' + b.v + '</span><span class="bline"></span><span class="blabel">' + b.label + '</span></div>';
        }).join('');
        $('#uf-hex').textContent = '0x' + code.toString(16).toUpperCase().padStart(2, '0');
        $('#uf-bits').textContent = bits.length;
        const frameTime = bits.length / baud;
        $('#uf-time').textContent = (frameTime * 1e6).toFixed(1) + ' μs';
        $('#uf-throughput').textContent = Math.floor(baud / bits.length) + ' B/s';
      }
      ['#uf-char', '#uf-baud', '#uf-parity', '#uf-stop'].forEach(function (sel) {
        const el = body.querySelector(sel);
        el.addEventListener(el.tagName === 'INPUT' ? 'input' : 'change', render);
      });
      render();
    }
  };

  /* =========================================================
     8. ADC 采样
     ========================================================= */
  WIDGETS['adc-sampling'] = {
    title: 'ADC 换算：电压 → 原始值',
    icon: 'gauge',
    sub: '拖动电压',
    note: '假设参考电压 3.3V、单端输入、理想 ADC。实际读数还会受采样时间、参考电压噪声和电路阻抗影响。',
    render: function (body) {
      let bits = 12;
      let voltage = 1.65;
      body.innerHTML =
        '<div class="adc-demo">' +
          '<div>' +
            '<div class="range-row" style="grid-template-columns:70px 1fr 64px"><label class="range-label">输入电压</label><input type="range" id="adc-v" min="0" max="3.3" step="0.01" value="1.65"><span class="range-val" id="adc-v-val">1.65 V</span></div>' +
            '<div class="seg" id="adc-bits" style="display:inline-flex;margin:4px 0 10px"><button data-adc-bits="8">8 位</button><button data-adc-bits="10">10 位</button><button data-adc-bits="12" class="is-active">12 位</button></div>' +            '<div class="adc-meter"><div class="fill" id="adc-fill"></div><div class="ticks"></div></div>' +
            '<div class="adc-formula" id="adc-formula"></div>' +
            '<div class="adc-bitbar" id="adc-bitbar"></div>' +
          '</div>' +
          '<div class="adc-readouts">' +
            '<div class="w-stat"><div class="ws-label">原始值</div><div class="ws-value" id="adc-raw">2048</div></div>' +
            '<div class="w-stat"><div class="ws-label">电压</div><div class="ws-value" id="adc-voltage">1.650 V</div></div>' +
            '<div class="w-stat"><div class="ws-label">满量程</div><div class="ws-value" id="adc-max">4095</div></div>' +
            '<div class="w-stat"><div class="ws-label">最小刻度</div><div class="ws-value" id="adc-step">0.806 mV</div></div>' +
          '</div>' +
        '</div>';
      const $ = function (s) { return body.querySelector(s); };
      function render() {
        const max = Math.pow(2, bits) - 1;
        const raw = Math.round(voltage / 3.3 * max);
        const step = 3.3 / max;
        $('#adc-v-val').textContent = voltage.toFixed(2) + ' V';
        $('#adc-raw').textContent = raw;
        $('#adc-voltage').textContent = voltage.toFixed(3) + ' V';
        $('#adc-max').textContent = max;
        $('#adc-step').textContent = (step * 1000).toFixed(3) + ' mV';
        $('#adc-fill').style.width = (raw / max * 100) + '%';
        $('#adc-formula').textContent = 'RAW = V / 3.3 × ' + max + ' = ' + raw;
        const bar = $('#adc-bitbar');
        const bin = raw.toString(2).padStart(bits, '0');
        bar.innerHTML = bin.split('').map(function (b, i) {
          return '<span class="adc-bit' + (b === '1' ? ' on' : '') + '" title="bit ' + (bits - 1 - i) + '">' + b + '</span>';
        }).join('');
        body.querySelectorAll('[data-adc-bits]').forEach(function (b) { b.classList.toggle('is-active', Number(b.dataset.adcBits) === bits); });
        HAL.rangeFill($('#adc-v'));
      }
      $('#adc-v').addEventListener('input', function (e) { voltage = Number(e.target.value); render(); });
      body.querySelectorAll('[data-adc-bits]').forEach(function (b) {
        b.addEventListener('click', function () { bits = Number(b.dataset.adcBits); render(); });
      });
      render();
    }
  };

  /* =========================================================
     9. I2C 时序动画
     ========================================================= */
  WIDGETS['i2c-bus'] = {
    title: 'I2C 一次写传输',
    icon: 'link',
    sub: '地址 0x3C + 写',
    note: '示意图省略了具体的地址位和时钟拉伸细节，仅用于理解 START、地址、ACK、STOP 的先后关系。实际调试请用逻辑分析仪查看真实波形。',
    render: function (body) {
      body.innerHTML =
        '<div class="i2c-demo">' +
          '<div class="i2c-screen"><svg viewBox="0 0 600 150" id="i2c-svg">' +
            '<defs><pattern id="i2cGrid" width="20" height="25" patternUnits="userSpaceOnUse"><path d="M20 0H0V25" fill="none" stroke="rgba(110,160,180,.09)" stroke-width=".5"/></pattern></defs>' +
            '<rect width="600" height="150" fill="url(#i2cGrid)"/>' +
            '<text x="8" y="22" fill="#5d7f90" font-family="monospace" font-size="8">SCL</text>' +
            '<text x="8" y="92" fill="#5d7f90" font-family="monospace" font-size="8">SDA</text>' +
            '<path d="M60 38 H80 V22 H96 V38 H112 V22 H128 V38 H144 V22 H160 V38 H176 V22 H192 V38 H208 V22 H224 V38 H240 V22 H256 V38 H272 V22 H288 V38 H304 V22 H320 V38 H336 V22 H352 V38 H368 V22 H384 V38 H400 V22 H416 V38 H432 V22 H448 V38 H464 V22 H480 V38 H496 V22 H512 V38 H528 V22 H544 V38 H570" fill="none" stroke="#6bb8ff" stroke-width="1.6"/>' +
            '<path d="M60 92 H96 V110 H114 V92 H152 V110 H170 V92 H208 V110 H226 V92 H264 V110 H282 V92 H320 V110 H338 V92 H376 V110 H394 V92 H432 V110 H450 V92 H488 V110 H506 V92 H544 V110 H556 V92 H570" fill="none" stroke="#c86745" stroke-width="1.6"/>' +
            '<line id="i2c-marker" x1="60" y1="12" x2="60" y2="132" stroke="#ffb35c" stroke-width="1.4" stroke-dasharray="3 3" opacity="0"/>' +
            '<text x="58" y="144" fill="#5a7786" font-family="monospace" font-size="7">START</text>' +
            '<text x="160" y="144" fill="#5a7786" font-family="monospace" font-size="7">地址位</text>' +
            '<text x="410" y="144" fill="#5a7786" font-family="monospace" font-size="7">ACK</text>' +
            '<text x="548" y="144" fill="#5a7786" font-family="monospace" font-size="7">STOP</text>' +
          '</svg></div>' +
          '<div class="i2c-controls">' +
            '<button class="btn btn-sm btn-primary" id="i2c-play">' + icon('play') + '播放时序</button>' +
            '<button class="btn btn-sm btn-secondary" id="i2c-step">下一阶段</button>' +
            '<div class="i2c-stage" id="i2c-stages">' +
              '<span data-i2c-stage="0">START</span><span data-i2c-stage="1">地址 0x3C</span><span data-i2c-stage="2">写位 0</span><span data-i2c-stage="3">ACK</span><span data-i2c-stage="4">STOP</span>' +
            '</div>' +
          '</div>' +
          '<div class="widget-note" id="i2c-desc">点击“播放时序”或“下一阶段”，观察 START、地址、ACK 和 STOP 的位置。</div>' +
        '</div>';
      const marker = body.querySelector('#i2c-marker');
      const desc = body.querySelector('#i2c-desc');
      const stages = [
        { x: 60, name: 'START：SCL 高时，SDA 由高变低，通知总线开始。' },
        { x: 160, name: '地址：主机发送 7 位地址 0x3C，从机在总线上监听自己的地址。' },
        { x: 330, name: '写位：地址后跟 0 表示写操作（1 表示读）。' },
        { x: 410, name: 'ACK：从机拉低 SDA 一个时钟，表示“我收到了”。' },
        { x: 545, name: 'STOP：SCL 高时，SDA 由低变高，释放总线。' }
      ];
      let idx = -1, timer = null;
      function setStage(i) {
        idx = HAL.clamp(i, -1, stages.length - 1);
        if (idx < 0) { marker.setAttribute('opacity', '0'); body.querySelectorAll('[data-i2c-stage]').forEach(el => el.classList.remove('is-on')); desc.textContent = '点击“播放时序”或“下一阶段”，观察 START、地址、ACK 和 STOP 的位置。'; return; }
        marker.setAttribute('x1', stages[idx].x);
        marker.setAttribute('x2', stages[idx].x);
        marker.setAttribute('opacity', '1');
        body.querySelectorAll('[data-i2c-stage]').forEach(function (el) { el.classList.toggle('is-on', Number(el.dataset.i2cStage) === Math.min(idx, 4)); });
        desc.textContent = stages[idx].name;
      }
      function play() {
        if (timer) { clearInterval(timer); timer = null; }
        setStage(0);
        let i = 0;
        timer = setInterval(function () {
          if (!body.isConnected) { clearInterval(timer); timer = null; return; }
          i++;
          if (i >= stages.length) { clearInterval(timer); timer = null; return; }
          setStage(i);
        }, 1000);
      }
      body.querySelector('#i2c-play').addEventListener('click', play);
      body.querySelector('#i2c-step').addEventListener('click', function () { setStage(idx + 1 >= stages.length ? 0 : idx + 1); });
      setStage(-1);
    }
  };

  /* =========================================================
     10. 时钟树计算器
     ========================================================= */
  WIDGETS['clock-tree'] = {
    title: 'CubeMX 时钟树：从 8MHz 到 72MHz',
    icon: 'clock',
    sub: '拖动分频',
    note: 'F103 限制：SYSCLK/HCLK ≤ 72MHz，APB1 ≤ 36MHz，APB2 ≤ 72MHz。APB 分频 >1 时，定时器时钟为 APB 时钟 ×2。',
    render: function (body) {
      const state = { pll: 9, ahb: 1, apb1: 2, apb2: 1 };
      body.innerHTML =
        '<div class="clock-grid">' +
          '<div class="clock-tree-visual"><svg viewBox="0 0 330 300" aria-label="时钟树示意图">' +
            '<defs><marker id="arrowClock" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="#3cbfab"/></marker></defs>' +
            '<rect x="20" y="14" width="105" height="38" rx="5" class="clock-node-box"/><text x="32" y="30" class="clock-label">HSE</text><text x="32" y="43" class="clock-value">8 MHz</text>' +
            '<line x1="125" y1="33" x2="162" y2="33" class="clock-line active" marker-end="url(#arrowClock)"/>' +
            '<rect x="165" y="14" width="120" height="38" rx="5" class="clock-node-box"/><text x="177" y="30" class="clock-label">PLL × <tspan id="ct-pll-t">9</tspan></text><text x="177" y="43" class="clock-value" id="ct-pll-v">72 MHz</text>' +
            '<line x1="225" y1="52" x2="225" y2="80" class="clock-line active" marker-end="url(#arrowClock)"/>' +
            '<rect x="165" y="83" width="120" height="38" rx="5" class="clock-node-box active"/><text x="177" y="99" class="clock-label">SYSCLK</text><text x="177" y="112" class="clock-value" id="ct-sys-v">72 MHz</text>' +
            '<line x1="225" y1="121" x2="225" y2="148" class="clock-line active" marker-end="url(#arrowClock)"/>' +
            '<rect x="165" y="151" width="120" height="38" rx="5" class="clock-node-box"/><text x="177" y="167" class="clock-label">HCLK  AHB ÷ <tspan id="ct-ahb-t">1</tspan></text><text x="177" y="180" class="clock-value" id="ct-hclk-v">72 MHz</text>' +
            '<line x1="225" y1="189" x2="225" y2="208" class="clock-line active"/>' +
            '<line x1="80" y1="208" x2="285" y2="208" class="clock-line active"/>' +
            '<line x1="80" y1="208" x2="80" y2="228" class="clock-line active" marker-end="url(#arrowClock)"/>' +
            '<line x1="285" y1="208" x2="285" y2="228" class="clock-line active" marker-end="url(#arrowClock)"/>' +
            '<rect x="25" y="231" width="110" height="48" rx="5" class="clock-node-box"/><text x="37" y="247" class="clock-label">APB1 ÷ <tspan id="ct-apb1-t">2</tspan></text><text x="37" y="260" class="clock-value" id="ct-pclk1-v">36 MHz</text><text x="37" y="272" class="clock-label">TIM2/3/4</text>' +
            '<rect x="230" y="231" width="110" height="48" rx="5" class="clock-node-box"/><text x="242" y="247" class="clock-label">APB2 ÷ <tspan id="ct-apb2-t">1</tspan></text><text x="242" y="260" class="clock-value" id="ct-pclk2-v">72 MHz</text><text x="242" y="272" class="clock-label">TIM1</text>' +
            '<text x="155" y="265" class="clock-label">TIMx</text><text x="152" y="277" class="clock-value" id="ct-tim-v">72 MHz</text>' +
          '</svg></div>' +
          '<div class="clock-controls">' +
            '<div class="range-row"><label class="range-label">PLL 倍频</label><select class="sel-input" id="ct-pll"><option value="2">×2</option><option value="3">×3</option><option value="4">×4</option><option value="5">×5</option><option value="6">×6</option><option value="7">×7</option><option value="8">×8</option><option value="9" selected>×9</option></select><span></span></div>' +
            '<div class="range-row"><label class="range-label">AHB 分频</label><select class="sel-input" id="ct-ahb"><option value="1" selected>÷1</option><option value="2">÷2</option><option value="4">÷4</option><option value="8">÷8</option></select><span></span></div>' +
            '<div class="range-row"><label class="range-label">APB1 分频</label><select class="sel-input" id="ct-apb1"><option value="1">÷1</option><option value="2" selected>÷2</option><option value="4">÷4</option><option value="8">÷8</option></select><span></span></div>' +
            '<div class="range-row"><label class="range-label">APB2 分频</label><select class="sel-input" id="ct-apb2"><option value="1" selected>÷1</option><option value="2">÷2</option><option value="4">÷4</option><option value="8">÷8</option></select><span></span></div>' +
            '<div class="widget-result-grid" style="grid-template-columns:1fr 1fr;margin-top:12px">' +
              '<div class="w-stat"><div class="ws-label">SYSCLK</div><div class="ws-value" id="ct-sys">72 MHz</div></div>' +
              '<div class="w-stat"><div class="ws-label">HCLK</div><div class="ws-value" id="ct-hclk">72 MHz</div></div>' +
              '<div class="w-stat"><div class="ws-label">PCLK1</div><div class="ws-value" id="ct-pclk1">36 MHz</div></div>' +
              '<div class="w-stat"><div class="ws-label">PCLK2</div><div class="ws-value" id="ct-pclk2">72 MHz</div></div>' +
            '</div>' +
            '<div id="ct-warning"></div>' +
          '</div>' +
        '</div>';
      const $ = function (s) { return body.querySelector(s); };
      function fmt(mhz) { return (Math.round(mhz * 1000) / 1000) + ' MHz'; }
      function update() {
        state.pll = Number($('#ct-pll').value);
        state.ahb = Number($('#ct-ahb').value);
        state.apb1 = Number($('#ct-apb1').value);
        state.apb2 = Number($('#ct-apb2').value);
        const pll = 8 * state.pll;
        const hclk = pll / state.ahb;
        const pclk1 = hclk / state.apb1;
        const pclk2 = hclk / state.apb2;
        const tim1 = pclk2 * (state.apb2 > 1 ? 2 : 1);
        const tim234 = pclk1 * (state.apb1 > 1 ? 2 : 1);
        $('#ct-pll-t').textContent = state.pll;
        $('#ct-ahb-t').textContent = state.ahb;
        $('#ct-apb1-t').textContent = state.apb1;
        $('#ct-apb2-t').textContent = state.apb2;
        $('#ct-pll-v').textContent = fmt(pll);
        $('#ct-sys-v').textContent = fmt(pll);
        $('#ct-hclk-v').textContent = fmt(hclk);
        $('#ct-pclk1-v').textContent = fmt(pclk1);
        $('#ct-pclk2-v').textContent = fmt(pclk2);
        $('#ct-tim-v').textContent = fmt(tim234);
        $('#ct-sys').textContent = fmt(pll);
        $('#ct-hclk').textContent = fmt(hclk);
        $('#ct-pclk1').textContent = fmt(pclk1);
        $('#ct-pclk2').textContent = fmt(pclk2);
        let errs = [];
        if (pll > 72) errs.push('SYSCLK ' + fmt(pll) + ' 超过 F103 的 72MHz 上限。');
        if (hclk > 72) errs.push('HCLK 超过 72MHz。');
        if (pclk1 > 36) errs.push('APB1 超过 36MHz 上限。');
        if (pclk2 > 72) errs.push('APB2 超过 72MHz 上限。');
        const warn = $('#ct-warning');
        if (errs.length) {
          warn.innerHTML = '<div class="clock-warn">' + errs.join('<br>') + '</div>';
        } else if (pll === 72 && pclk1 === 36 && pclk2 === 72) {
          warn.innerHTML = '<div class="clock-ok">标准 72MHz 配置。注意 Flash 需要 2 个等待周期，ADC 预分频至少 /6。</div>';
        } else {
          warn.innerHTML = '<div class="clock-note" style="font-size:10px;color:var(--text-4);line-height:1.6;margin-top:8px">TIM1 时钟 ' + fmt(tim1) + '，TIM2/3/4 时钟 ' + fmt(tim234) + '。检查外设时钟需求。</div>';
        }
      }
      ['#ct-pll', '#ct-ahb', '#ct-apb1', '#ct-apb2'].forEach(function (s) { $(s).addEventListener('change', update); });
      update();
    }
  };

  /* =========================================================
     11. DMA 搬运演示
     ========================================================= */
  WIDGETS['dma-transfer'] = {
    title: 'DMA 如何搬运数据',
    icon: 'layers',
    sub: '对比 CPU / DMA',
    note: '演示忽略了总线仲裁和实际时序。真实 DMA 还要处理通道请求、优先级、数据宽度和传输完成中断。',
    render: function (body) {
      const bytes = ['H', 'E', 'L', 'L', 'O', '!', '\r', '\n'];
      let mode = 'dma';
      body.innerHTML =
        '<div class="dma-demo">' +
          '<div class="dma-visual">' +
            '<div class="dma-path">' +
              '<div class="dma-node"><b>USART1</b>数据寄存器</div>' +
              '<div class="dma-data" id="dma-bytes">' + bytes.map(function (b) { return '<span class="dma-byte">' + (b === '\r' ? '\\r' : b === '\n' ? '\\n' : b) + '</span>'; }).join('') + '</div>' +
              '<div class="dma-node dma" id="dma-node"><b>DMA1</b>通道 4</div>' +
              '<div class="dma-data"><span class="dma-byte" style="width:44px">SRAM</span></div>' +
            '</div>' +
          '</div>' +
          '<div class="dma-controls" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
            '<div class="seg" id="dma-mode"><button data-dma-mode="dma" class="is-active">DMA 搬运</button><button data-dma-mode="cpu">CPU 搬运</button></div>' +
            '<button class="btn btn-sm btn-primary" id="dma-start">' + icon('play') + '开始传输</button>' +
            '<span style="margin-left:auto;font-family:var(--font-mono);font-size:9px;color:var(--text-4)">CPU：<b id="dma-cpu" style="color:var(--green)">空闲</b></span>' +
          '</div>' +
          '<div class="dma-desc" id="dma-desc">DMA 模式下，CPU 配置好源地址、目标地址和长度后就可以去做别的事。</div>' +
        '</div>';
      let timer = null;
      const $ = function (s) { return body.querySelector(s); };
      function reset() {
        if (timer) { clearTimeout(timer); timer = null; }
        body.querySelectorAll('.dma-byte').forEach(function (b, i) { if (i < bytes.length) b.classList.remove('sent'); });
        $('#dma-cpu').textContent = '空闲';
        $('#dma-cpu').style.color = 'var(--green)';
        $('#dma-node').style.borderColor = 'var(--primary)';
      }
      function start() {
        reset();
        let i = 0;
        const cpuMode = mode === 'cpu';
        $('#dma-cpu').textContent = cpuMode ? '忙碌（逐字节搬运）' : '空闲（可执行其他任务）';
        $('#dma-cpu').style.color = cpuMode ? 'var(--accent)' : 'var(--green)';
        $('#dma-node').style.borderColor = cpuMode ? 'var(--dim, #2a4453)' : 'var(--primary)';
        $('#dma-desc').textContent = cpuMode
          ? 'CPU 模式下，CPU 需要自己读取每个字节并写入目标，期间无法处理其他任务。'
          : 'DMA 模式下，CPU 只需配置一次，数据由 DMA 自动搬到内存，传输完成后再通知 CPU。';
        function next() {
          if (!body.isConnected) return;
          if (i >= bytes.length) {
            $('#dma-cpu').textContent = '空闲';
            $('#dma-cpu').style.color = 'var(--green)';
            $('#dma-desc').textContent = '传输完成。DMA 模式下 CPU 几乎全程空闲；CPU 模式则被搬运任务占用。';
            return;
          }
          const els = body.querySelectorAll('.dma-byte');
          if (els[i]) els[i].classList.add('sent');
          i++;
          timer = setTimeout(next, 260);
        }
        next();
      }
      body.querySelectorAll('[data-dma-mode]').forEach(function (b) {
        b.addEventListener('click', function () {
          mode = b.dataset.dmaMode;
          body.querySelectorAll('[data-dma-mode]').forEach(x => x.classList.toggle('is-active', x === b));
          reset();
        });
      });
      $('#dma-start').addEventListener('click', start);
      reset();
    }
  };

  /* =========================================================
     12. IWDG 计算器
     ========================================================= */
  WIDGETS['iwdg-calc'] = {
    title: 'IWDG 超时计算器',
    icon: 'clock',
    sub: 'LSI ≈ 40kHz',
    note: 'LSI 的实际频率随温度和芯片个体变化（约 30～60kHz）。超时时间应按最坏情况留足余量，不能卡在临界值。',
    render: function (body) {
      let lsi = 40, pr = 3, rl = 1249;
      body.innerHTML =
        '<div class="tcalc-grid">' +
          '<div>' +
            '<div class="range-row"><label class="range-label">LSI 频率</label><input class="num-input" id="iw-lsi" type="number" min="30" max="60" step="1" value="40"><span class="range-val">kHz</span></div>' +
            '<div class="range-row"><label class="range-label">预分频 PR</label><select class="sel-input" id="iw-pr"><option value="0">÷4</option><option value="1">÷8</option><option value="2">÷16</option><option value="3" selected>÷32</option><option value="4">÷64</option><option value="5">÷128</option><option value="6">÷256</option></select><span class="range-val" id="iw-prv">÷32</span></div>' +
            '<div class="range-row" style="grid-template-columns:90px 1fr 64px"><label class="range-label">重装载 RL</label><input type="range" id="iw-rl" min="0" max="4095" step="1" value="1249"><span class="range-val" id="iw-rlv">1249</span></div>' +
          '</div>' +
          '<div class="tcalc-result">' +
            '<div class="tcalc-big" id="iw-out">1.000 s</div>' +
            '<div class="tcalc-formula" id="iw-formula"></div>' +
            '<div class="tcalc-sub"><div>计数周期<b id="iw-step">0.8 ms</b></div><div>最大超时<b id="iw-max">约 26.2 s</b></div></div>' +
          '</div>' +
        '</div>';
      const $ = function (s) { return body.querySelector(s); };
      function calc() {
        lsi = HAL.clamp(HAL.num($('#iw-lsi').value, 40), 1, 200);
        pr = Number($('#iw-pr').value);
        rl = HAL.clamp(HAL.num($('#iw-rl').value, 1249), 0, 4095);
        const prescaler = 4 * Math.pow(2, pr);
        const tick = prescaler / (lsi * 1000);
        const timeout = tick * (rl + 1);
        return { tick: tick, timeout: timeout, prescaler: prescaler, max: 4 * 256 * 4096 / (lsi * 1000) };
      }
      function update() {
        const c = calc();
        const timeoutEl = $('#iw-out');
        if (c.timeout >= 1) timeoutEl.textContent = c.timeout.toFixed(3) + ' s';
        else timeoutEl.textContent = (c.timeout * 1000).toFixed(2) + ' ms';
        $('#iw-formula').innerHTML = 'T = (4 × 2^' + pr + ') × (' + rl + ' + 1) / ' + (lsi * 1000) + ' Hz<br>= ' + c.prescaler + ' × ' + (rl + 1) + ' / ' + (lsi * 1000) + ' = ' + c.timeout.toFixed(4) + ' s';
        $('#iw-step').textContent = (c.tick * 1000).toFixed(3) + ' ms';
        $('#iw-max').textContent = '约 ' + c.max.toFixed(1) + ' s';
        $('#iw-prv').textContent = '÷' + c.prescaler;
        $('#iw-rlv').textContent = rl;
        HAL.rangeFill($('#iw-rl'));
        $('#iw-out').style.color = c.timeout < 0.01 ? 'var(--red)' : c.timeout > 60 ? 'var(--accent)' : 'var(--primary)';
      }
      ['#iw-lsi', '#iw-pr', '#iw-rl'].forEach(function (s) {
        const el = body.querySelector(s);
        el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', update);
      });
      update();
    }
  };

})();
