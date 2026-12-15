/* =========================================================
   HAL 工坊 · lab.js
   虚拟实验室页面：画布、连线、代码、仿真
   ========================================================= */
(function () {
  'use strict';
  const HAL = window.HAL;
  const ICONS = {
    led: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M11 18a7 7 0 1 1 10 0c-1 1-1.4 2-1.4 3H12.4c0-1-.4-2-1.4-3Z"/><path d="M13 25h6M14 28h4M13 9 9 5M19 9l4-4M4 14H1M7 20l-3 2"/></svg>',
    button: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="8" y="8" width="16" height="16" rx="8"/><circle cx="16" cy="16" r="5"/><path d="M2 16h6M24 16h6"/></svg>',
    pot: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="5" y="12" width="22" height="8" rx="3"/><path d="M16 12V7M12 7h8"/><circle cx="16" cy="6" r="2"/><path d="M9 20v5M16 20v5M23 20v5"/></svg>',
    buzzer: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M6 18v-4a10 10 0 0 1 20 0v4"/><circle cx="16" cy="20" r="7"/><path d="M13 6h6M9 26h14"/></svg>',
    servo: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="5" y="9" width="17" height="14" rx="2"/><circle cx="23" cy="16" r="3"/><path d="M23 16h7M5 16H2M9 23v5M17 23v5"/></svg>',
    uart: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="6" width="26" height="20" rx="2"/><path d="M7 12l4 3-4 3M14 19h6"/><path d="M7 26v3M25 26v3"/></svg>',
    tb6612: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="5" y="7" width="22" height="16" rx="2"/><path d="M9 23v5M13 23v5M17 23v5M21 23v5M25 23v5"/><path d="M9 13h14M9 17h8"/><circle cx="25" cy="17" r="1.3"/><path d="M9 7V4M15 7V4M21 7V4"/></svg>',
    motor: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="10" width="17" height="12" rx="2"/><circle cx="24" cy="16" r="4.5"/><path d="M24 11.5V8M7 22v6M16 22v6M3 16H1"/><circle cx="24" cy="16" r="1.2"/></svg>',
    encoder: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="16" cy="16" r="12"/><circle cx="16" cy="16" r="6"/><path d="M16 4v4M16 24v4M4 16h4M24 16h4M7.5 7.5l2.8 2.8M21.7 21.7l2.8 2.8M24.5 7.5l-2.8 2.8M10.3 21.7l-2.8 2.8"/></svg>'
  };

  const BOARD = { x: 470, y: 130, w: 300, h: 600 };
  const PIN_Y0 = 204, PIN_GAP = 26;
  const CANVAS_W = 1240, CANVAS_H = 860;
  const MIN_ZOOM = 0.75, MAX_ZOOM = 3;

  function pinCaps(name) {
    const caps = [];
    if (HAL.SIM_HELPERS.ADC_PINS.has(name)) caps.push('ADC');
    if (HAL.SIM_HELPERS.PWM_PINS[name]) caps.push('PWM');
    if (name === 'PA9') caps.push('USART1_TX');
    if (name === 'PA10') caps.push('USART1_RX');
    if (name === 'PB6') caps.push('I2C1_SCL');
    if (name === 'PB7') caps.push('I2C1_SDA');
    if (/^P[ABC]\d+$/.test(name)) caps.push('GPIO');
    return caps;
  }

  function isGroundPin(p) { return p === 'GND' || p === 'GND2'; }
  function isPowerPin(p) { return p === '3V3' || p === '5V'; }
  function isBoardPower(p) { return isGroundPin(p) || isPowerPin(p); }

  class LabPage {
    constructor(root, options) {
      this.root = root;
      this.options = options || {};
      this.templateId = 'led-blink';
      this.code = '';
      this.speed = 4;
      this.running = false;
      this.runToken = 0;
      this.soundOn = false;
      this.audioCtx = null;
      this.buzzerOsc = null;
      this.buzzerGain = null;
      this.selected = null;
      this.pendingWire = null;
      this.pointerDownPin = false;
      this.pointerMoved = false;
      this.pointerStart = null;
      this.dragComp = null;
      this.potDrag = null;
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this.zoomGroup = null;
      this.panDrag = null;
      this.report = [];
      this.logs = [];
      this.serialText = '';
      this.serialChunks = [];
      this.consolePane = 'serial';
      this.breadboard = { enabled: false };
      this._saveTimer = null;
      this._renderRAF = null;
      this._destroyed = false;
      this._handlers = {};
      this.buildBoardPins();
      this.buildShell();
      this.initSimulator();
      this.initPalette();
      this.initCanvasEvents();
      this.initToolbar();
      this.initEditor();
      this.initConsole();
      this.initSelection();
      this.loadInitialState();
      this.bindGlobal();
      this.startTicker();
      try { window.__halLab = this; } catch (e) { /* ignore */ }
    }

    /* =====================================================
       board pins
       ===================================================== */
    buildBoardPins() {
      const left = ['PA0', 'PA1', 'PA2', 'PA3', 'PA4', 'PA5', 'PA6', 'PA7', 'PB0', 'PB1', 'PB6', 'PB7', '3V3', 'GND'];
      const right = ['PA8', 'PA9', 'PA10', 'PA15', 'PB3', 'PB4', 'PB5', 'PB8', 'PB9', 'PB10', 'PB11', 'PB12', '5V', 'GND2'];
      this.boardPins = [];
      left.forEach((name) => {
        this.boardPins.push({
          name: name, side: 'left', x: 458, y: 0,
          caps: pinCaps(name), kind: isGroundPin(name) ? 'ground' : isPowerPin(name) ? 'power' : 'gpio',
          label: name, hole: null
        });
      });
      right.forEach((name) => {
        this.boardPins.push({
          name: name, side: 'right', x: 782, y: 0,
          caps: pinCaps(name), kind: isGroundPin(name) ? 'ground' : isPowerPin(name) ? 'power' : 'gpio',
          label: name, hole: null
        });
      });
      this.boardPinMap = {};
      this.boardPins.forEach(p => { this.boardPinMap[p.name] = p; });
      this.layoutBoard();
    }

    /* Recompute board pin coordinates for vertical / breadboard layout. */
    layoutBoard() {
      const wide = !!(this.breadboard && this.breadboard.enabled);
      const left = this.boardPins.filter(p => ['PA0', 'PA1', 'PA2', 'PA3', 'PA4', 'PA5', 'PA6', 'PA7', 'PB0', 'PB1', 'PB6', 'PB7', '3V3', 'GND'].indexOf(p.name) >= 0);
      const right = this.boardPins.filter(p => left.indexOf(p) < 0);
      if (!wide) {
        left.forEach((p, i) => { p.side = 'left'; p.x = 458; p.y = PIN_Y0 + i * PIN_GAP; p.hole = null; });
        right.forEach((p, i) => { p.side = 'right'; p.x = 782; p.y = PIN_Y0 + i * PIN_GAP; p.hole = null; });
        if (this.breadboard) this.breadboard.pinMap = {};
        return;
      }
      const bb = HAL.BREADBOARD;
      const m = bb.mcu;
      left.forEach((p, i) => {
        p.side = 'top';
        p.x = bb.colX(m.col0 + i);
        p.y = m.y;
        p.hole = { col: m.col0 + i, half: 'top', row: m.topRow };
      });
      right.forEach((p, i) => {
        p.side = 'bottom';
        p.x = bb.colX(m.col0 + i);
        p.y = m.y + m.h;
        p.hole = { col: m.col0 + i, half: 'bottom', row: m.bottomRow };
      });
      if (this.breadboard) {
        this.breadboard.pinMap = {};
        this.boardPins.forEach((p) => {
          if (p.hole) this.breadboard.pinMap[p.name] = { col: p.hole.col, half: p.hole.half, row: p.hole.row };
        });
      }
    }

    /* =====================================================
       shell
       ===================================================== */
    buildShell() {
      const templateOptions = HAL.LAB_TEMPLATE_ORDER.map(function (id) {
        const t = HAL.LAB_TEMPLATES[id];
        return '<option value="' + id + '">' + HAL.esc(t.name) + '</option>';
      }).join('');
      const compTiles = Object.keys(HAL.COMPONENT_DEFS).map(function (type) {
        const d = HAL.COMPONENT_DEFS[type];
        return '<button class="comp-tile" draggable="true" data-add-comp="' + type + '" title="' + HAL.attr(d.desc) + '">' +
          (ICONS[type] || '') + '<span class="ct-name">' + HAL.esc(d.name) + '</span><span class="ct-pin">拖入画布</span></button>';
      }).join('');
      const exampleBtns = HAL.LAB_TEMPLATE_ORDER.map(function (id) {
        const t = HAL.LAB_TEMPLATES[id];
        return '<button class="example-btn" data-example="' + id + '"><span class="ex-dot"></span><span>' + HAL.esc(t.name) + '</span><span class="ex-level">' + HAL.esc(t.level) + '</span></button>';
      }).join('');

      this.root.innerHTML =
        '<div class="lab-page">' +
          '<h1 class="sr-only">STM32 虚拟实验室</h1>' +
          '<div class="lab-commandbar">' +
            '<div class="lab-title-group">' +
              '<div class="lab-title">虚拟实验室 <span class="lab-badge">F103C8T6</span></div>' +
              '<div class="lab-subtitle"><span class="dot" id="lab-state-dot"></span><span id="lab-state-text">已停止</span><span>·</span><span>HAL 仿真</span></div>' +
            '</div>' +
            '<div class="lab-commandbar-spacer"></div>' +
            '<div class="lab-toolbar-group">' +
              '<div class="lab-select-wrap"><select class="lab-select" id="lab-template-select" aria-label="选择示例工程">' + templateOptions + '</select>' + HAL.icon('chevron-down') + '</div>' +
              '<div class="speed-seg" id="lab-speed" role="group" aria-label="仿真速度"><button data-speed="1">1×</button><button data-speed="4" class="is-active">4×</button><button data-speed="16">16×</button></div>' +
              '<div class="lab-divider"></div>' +
              '<button class="btn btn-sm btn-secondary" id="lab-check-btn">' + HAL.icon('check-circle') + '<span>检查电路</span></button>' +
              '<button class="icon-btn" id="lab-sound-btn" aria-label="开启声音" title="蜂鸣器声音">' + HAL.icon('volume-x') + '</button>' +
              '<button class="btn btn-primary lab-run-btn" id="lab-run-btn">' + HAL.icon('play') + '<span>运行</span></button>' +
            '</div>' +
          '</div>' +
          '<div class="lab-workbench">' +
            '<aside class="lab-panel lab-palette">' +
              '<div class="palette-scroll">' +
                '<div class="palette-sec"><div class="palette-label">元件 <span>拖入或点击</span></div><div class="comp-grid">' + compTiles + '</div>' +
                  '<div class="palette-hint"><b>怎么连线：</b>点击一个引脚，再点击另一个引脚（支持引脚 ↔ 引脚、引脚 ↔ 面包板孔）。电源和 GND 可接多根线。打开「面包板」后，元件拖到板上会自动插装。</div>' +
                '</div>' +
                '<div class="palette-sec examples-sec"><div class="palette-label">示例工程 <span>一键载入</span></div><div class="example-list">' + exampleBtns + '</div></div>' +
              '</div>' +
              '<div class="inspector" id="lab-inspector"></div>' +
            '</aside>' +
            '<section class="lab-canvas-wrap" id="lab-canvas-wrap">' +
              '<div class="drop-zone-overlay"></div>' +
              '<div class="canvas-topbar">' +
                '<span class="hint">' + HAL.icon('cursor') + '拖动元件 · 点击引脚连线 · 滚轮缩放 · 放大后右键/空白拖动平移 · Del 删除</span>' +
                '<span class="canvas-mobile-hint">' + HAL.icon('spline') + '点击 +/- 缩放画布</span>' +
                '<div class="canvas-actions">' +
                  '<div class="zoom-control" role="group" aria-label="画布缩放">' +
                    '<button class="canvas-tool" data-canvas-action="zoom-out" title="缩小画布" aria-label="缩小画布">' + HAL.icon('minus') + '</button>' +
                    '<button class="zoom-level" id="lab-zoom-level" data-canvas-action="zoom-reset" title="重置为 100%" aria-label="重置缩放">100%</button>' +
                    '<button class="canvas-tool" data-canvas-action="zoom-in" title="放大画布" aria-label="放大画布">' + HAL.icon('plus') + '</button>' +
                  '</div>' +
                  '<button class="canvas-tool canvas-tool-label" data-canvas-action="breadboard" id="lab-breadboard-btn" title="显示 / 隐藏面包板，并把 MCU 横放到面包板上">' + HAL.icon('breadboard') + '<span>面包板</span></button>' +
                  '<button class="canvas-tool" data-canvas-action="focus" title="专注画布（隐藏代码面板）">' + HAL.icon('expand') + '</button>' +
                  '<button class="canvas-tool" data-canvas-action="clear-wires" title="清空所有连线">' + HAL.icon('unlink') + '</button>' +
                  '<button class="canvas-tool" data-canvas-action="clear-all" title="清空画布">' + HAL.icon('trash') + '</button>' +
                  '<button class="canvas-tool" data-canvas-action="api" title="仿真 API 说明">' + HAL.icon('code') + '</button>' +
                '</div>' +
              '</div>' +
              '<div class="canvas-scroller" id="lab-canvas-scroller">' +
                '<svg class="lab-svg" id="lab-svg" viewBox="0 0 1240 860" preserveAspectRatio="xMidYMid meet" role="img" aria-label="虚拟电路画布"></svg>' +
                '<div class="canvas-empty-note" id="lab-empty-note">从左侧拖入元件开始搭建；板载 PC13 无需接线也能运行。</div>' +
              '</div>' +
              '<div class="canvas-statusbar">' +
                '<span class="cs-item">' + HAL.icon('link') + '连线 <b id="cs-wires">0</b></span>' +
                '<span class="cs-item cs-hide-mobile">' + HAL.icon('grid') + '元件 <b id="cs-comps">0</b></span>' +
                '<span class="cs-item" id="cs-report">' + HAL.icon('check-circle') + '<span>电路待检查</span></span>' +
                '<span class="cs-spacer"></span>' +
                '<span class="cs-item cs-hide-mobile">仿真时间 <b id="cs-time">0 ms</b></span>' +
                '<span class="cs-item">' + HAL.icon('gauge') + '<b id="cs-speed">4×</b></span>' +
              '</div>' +
            '</section>' +
            '<aside class="lab-right">' +
              '<div class="code-panel" id="lab-code-panel">' +
                '<div class="code-panel-head">' +
                  '<div class="file-tab"><span class="file-dot"></span>main.c</div>' +
                  '<div class="code-panel-actions">' +
                    '<button class="code-action" id="lab-api-btn" title="支持的仿真 API">' + HAL.icon('code') + 'API</button>' +
                    '<button class="code-action" id="lab-reset-code" title="恢复示例代码">' + HAL.icon('refresh') + '</button>' +
                    '<button class="code-action" id="lab-expand" title="全屏编辑">' + HAL.icon('expand') + '</button>' +
                  '</div>' +
                '</div>' +
                '<div class="editor-shell"><div class="editor-host" id="lab-editor"></div></div>' +
                '<div class="code-statusbar">' +
                  '<span title="网页内置教学用 C 子集解释器">HAL 仿真 · C 子集</span><span class="cs-dot"></span><span id="lab-cursor">Ln 1, Col 1</span><span class="cs-grow"></span><span class="code-kbd-hint" title="输入至少 2 个字符后按 Tab 补全；Tab 切换候选，Enter 确认，Esc 关闭"><kbd>Tab</kbd> 补全</span><span id="lab-code-meta">0 行</span>' +
                '</div>' +
              '</div>' +
              '<div class="lab-console" id="lab-console">' +
                '<div class="console-head">' +
                  '<button class="console-tab is-active" data-pane="serial">' + HAL.icon('terminal') + '串口终端</button>' +
                  '<button class="console-tab" data-pane="messages">' + HAL.icon('message') + '消息<span class="tab-badge" id="lab-msg-badge" style="display:none">0</span></button>' +
                  '<button class="console-tab" data-pane="vars">' + HAL.icon('activity') + '变量</button>' +
                  '<div class="console-head-actions"><button class="code-action" id="lab-clear-serial" title="清空">' + HAL.icon('trash') + '</button></div>' +
                '</div>' +
                '<div class="console-body">' +
                  '<div class="console-pane is-active" data-console-pane="serial">' +
                    '<pre class="serial-output" id="lab-serial-output" aria-live="polite"></pre>' +
                    '<div class="serial-input-row"><span class="prompt">&gt;</span><input class="serial-input" id="lab-serial-input" placeholder="输入文字，Enter 发送；命令示例：HELP" autocomplete="off"><button class="serial-send" id="lab-serial-send" aria-label="发送">' + HAL.icon('send') + '</button></div>' +
                  '</div>' +
                  '<div class="console-pane" data-console-pane="messages"><div class="message-log" id="lab-message-log"></div></div>' +
                  '<div class="console-pane" data-console-pane="vars"><div id="lab-vars-host" style="overflow:auto;flex:1"><div class="vars-empty">运行后，这里会显示全局变量。</div></div></div>' +
                '</div>' +
              '</div>' +
            '</aside>' +
          '</div>' +
        '</div>' +
        '<div class="lab-fullscreen-backdrop" id="lab-fullscreen-backdrop"></div>';

      this.$ = (sel) => this.root.querySelector(sel);
      this.svg = this.$('#lab-svg');
      this.scroller = this.$('#lab-canvas-scroller');
      this.canvasWrap = this.$('#lab-canvas-wrap');
      this.serialEl = this.$('#lab-serial-output');
      this.messageEl = this.$('#lab-message-log');
      this.inspectorEl = this.$('#lab-inspector');
      this.editorHost = this.$('#lab-editor');
      this.codePanel = this.$('#lab-code-panel');
      this.emptyNote = this.$('#lab-empty-note');
      this.templateSelect = this.$('#lab-template-select');
    }

    initSimulator() {
      const self = this;
      this.circuit = { components: [], wires: [], breadboard: this.breadboard };
      this.sim = new HAL.BoardSimulator({
        getCircuit: function () { return self.circuit; },
        onChange: function () { self.scheduleCanvas(); },
        onUart: function () {}
      });
    }

    /* =====================================================
       palette + inspector
       ===================================================== */
    initPalette() {
      this.root.querySelectorAll('[data-add-comp]').forEach((btn) => {
        btn.addEventListener('dragstart', (e) => {
          e.dataTransfer.setData('text/hal-component', btn.dataset.addComp);
          e.dataTransfer.effectAllowed = 'copy';
        });
        btn.addEventListener('click', () => this.addComponent(btn.dataset.addComp));
      });
      this.root.querySelectorAll('[data-example]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.requestTemplateLoad(btn.dataset.example);
        });
      });
      this.templateSelect.addEventListener('change', () => {
        const wanted = this.templateSelect.value;
        if (!this.requestTemplateLoad(wanted)) this.templateSelect.value = this.templateId;
      });
    }

    hasUnsavedTemplateChanges() {
      const t = HAL.LAB_TEMPLATES[this.templateId];
      if (!t) return true;
      const built = t.build();
      const defaultBB = !!(built && built.breadboard && built.breadboard.enabled);
      if (!!this.breadboard.enabled !== defaultBB) return true;
      return this.circuit.components.length > 0 || this.circuit.wires.length > 0 || this.code !== t.code;
    }

    requestTemplateLoad(id) {
      if (!HAL.LAB_TEMPLATES[id]) return false;
      if (!this.hasUnsavedTemplateChanges()) {
        this.loadTemplate(id);
        return true;
      }
      HAL.confirm({
        title: '载入示例会替换当前画布和代码',
        message: '你当前对电路或 main.c 的修改会被覆盖。需要保留的话，请先复制代码或记下连线。',
        confirmLabel: '仍然载入',
        danger: true
      }).then((ok) => {
        if (ok) this.loadTemplate(id);
        else this.templateSelect.value = this.templateId;
      });
      return false;
    }

    setActiveExample(id) {
      this.root.querySelectorAll('[data-example]').forEach(function (b) {
        b.classList.toggle('is-active', b.dataset.example === id);
      });
      this.templateSelect.value = id;
    }

    renderInspector() {
      const el = this.inspectorEl;
      if (!el) return;
      const sel = this.selected;
      if (!sel) {
        el.innerHTML = '<div class="inspector-head"><span class="inspector-title">检查器</span></div><div class="inspector-empty">选择一个元件、引脚或连线，查看它的属性。点击引脚两次即可连线。</div>';
        return;
      }
      if (sel.type === 'component') {
        const c = this.circuit.components.find(x => x.id === sel.id);
        if (!c) { this.selected = null; this.renderInspector(); return; }
        const def = HAL.COMPONENT_DEFS[c.type];
        let controls = '';
        if (c.type === 'led') {
          controls += '<div class="inspector-row"><label>颜色</label><select class="sel-input" id="insp-led-color"><option value="red"' + (c.props.color === 'red' ? ' selected' : '') + '>红色</option><option value="green"' + (c.props.color === 'green' ? ' selected' : '') + '>绿色</option><option value="blue"' + (c.props.color === 'blue' ? ' selected' : '') + '>蓝色</option><option value="yellow"' + (c.props.color === 'yellow' ? ' selected' : '') + '>黄色</option></select></div>';
        }
        if (c.type === 'button') {
          controls += '<div class="inspector-row"><label>EXTI 边沿</label><select class="sel-input" id="insp-edge"><option value="falling"' + (c.props.edge === 'falling' ? ' selected' : '') + '>下降沿</option><option value="rising"' + (c.props.edge === 'rising' ? ' selected' : '') + '>上升沿</option><option value="both"' + (c.props.edge === 'both' ? ' selected' : '') + '>双边沿</option></select></div>';
          controls += '<div class="inspector-actions"><button class="btn btn-sm btn-secondary" id="insp-press">' + (c.props.pressed ? '松开按键' : '模拟按下') + '</button></div>';
        }
        if (c.type === 'pot') {
          controls += '<div class="inspector-row"><label>位置</label><span class="mono" style="font-size:10px;color:var(--primary)">' + Math.round(c.props.value * 100) + '% · ' + (c.props.value * 3.3).toFixed(2) + 'V</span></div><input class="inspector-range" type="range" id="insp-pot" min="0" max="1000" value="' + Math.round(c.props.value * 1000) + '">';
        }
        if (c.type === 'uart') {
          const conn = this.sim.uartConnections();
          controls += '<div class="inspector-desc">TX→PA10：' + (conn.rx ? '已连接' : '未连接') + ' · RX→PA9：' + (conn.tx ? '已连接' : '未连接') + ' · GND：' + (conn.gnd ? '已连接' : '未连接') + '</div><div class="inspector-actions"><button class="btn btn-sm btn-primary" id="insp-serial">打开串口终端</button></div>';
        }
        if (c.type === 'servo') {
          const s = c.sim || {};
          controls += '<div class="inspector-row"><label>角度</label><span class="mono" style="font-size:10px;color:var(--primary)">' + (s.angle || 0).toFixed(1) + '°</span></div><div class="inspector-row"><label>脉宽</label><span class="mono" style="font-size:10px;color:var(--text-3)">' + (s.pulseUs || 0).toFixed(0) + ' μs</span></div><div class="inspector-desc">PWM 接 PA6（TIM3_CH1），电源接 5V，GND 共地。</div>';
        }
        if (c.type === 'buzzer') {
          controls += '<div class="inspector-row"><label>状态</label><span class="mono" style="font-size:10px;color:' + (c.sim && c.sim.on ? 'var(--primary)' : 'var(--text-4)') + '">' + (c.sim && c.sim.on ? '发声 · ' + Math.round(c.sim.freq) + ' Hz' : '静音') + '</span></div>';
        }
        if (c.type === 'tb6612') {
          const s = c.sim || {};
          controls += '<div class="inspector-row"><label>电源 / 使能</label><span class="mono" style="font-size:10px;color:' + (s.enabled ? 'var(--green)' : 'var(--red)') + '">' + (s.powered ? 'VM OK' : 'VM 未供电') + ' · ' + (s.enabled ? 'STBY ON' : 'STBY OFF') + '</span></div>' +
            '<div class="inspector-row"><label>A 路</label><span class="mono" style="font-size:10px;color:var(--text-3)">' + Math.round(Math.abs(s.speedA || 0) * 100) + '% · ' + ((s.dirA || 0) > 0 ? '正转' : (s.dirA || 0) < 0 ? '反转' : '停止') + '</span></div>' +
            '<div class="inspector-row"><label>B 路</label><span class="mono" style="font-size:10px;color:var(--text-3)">' + Math.round(Math.abs(s.speedB || 0) * 100) + '% · ' + ((s.dirB || 0) > 0 ? '正转' : (s.dirB || 0) < 0 ? '反转' : '停止') + '</span></div>' +
            '<div class="inspector-desc">VM→5V，VCC→3V3，GND 共地，STBY 接高使能；PWMA/B 接 PWM，AIN/BIN 接 GPIO，AO/BO 接电机。</div>';
        }
        if (c.type === 'motor') {
          const s = c.sim || {};
          controls += '<div class="inspector-row"><label>转速</label><span class="mono" style="font-size:10px;color:var(--primary)">' + Math.round((s.percent || 0)) + '% · ' + (s.direction > 0 ? '正转' : s.direction < 0 ? '反转' : '停止') + '</span></div>' +
            '<div class="inspector-row"><label>估算</label><span class="mono" style="font-size:10px;color:var(--text-3)">' + Math.round(s.rpm || 0) + ' rpm · ' + Number(s.voltage || 0).toFixed(2) + ' V</span></div>' +
            '<div class="inspector-desc">两根线接到 TB6612 的 AO1/AO2（A 路）或 BO1/BO2（B 路）。</div>';
        }
        if (c.type === 'encoder') {
          const s = c.sim || {};
          controls += '<div class="inspector-row"><label>角度</label><span class="mono" style="font-size:10px;color:var(--primary)">' + (s.angle || 0) + '° · A=' + (s.a ? 1 : 0) + ' B=' + (s.b ? 1 : 0) + '</span></div>' +
            '<input class="inspector-range" type="range" id="insp-enc" min="0" max="80" value="' + (c.props.steps || 0) + '">' +
            '<div class="inspector-actions">' +
              '<button class="btn btn-sm btn-secondary" id="insp-enc-ccw">↺ 逆时针</button>' +
              '<button class="btn btn-sm btn-secondary" id="insp-enc-cw">顺时针 ↻</button>' +
            '</div>' +
            '<div class="inspector-actions"><button class="btn btn-sm ' + (c.props.pressed ? 'btn-primary' : 'btn-secondary') + '" id="insp-enc-press">' + (c.props.pressed ? '松开按键' : '按下 SW') + '</button></div>' +
            '<div class="inspector-desc">A/B 相输出正交信号，SW 按下拉低；也可以直接拖动画面上的旋钮。</div>';
        }
        if (this.breadboard.enabled) {
          controls += '<div class="inspector-row"><label>面包板</label><span class="mono" style="font-size:10px;color:' + (c.plugged ? 'var(--green)' : 'var(--text-4)') + '">' + (c.plugged ? '已插入 · ' + this.describePlug(c) : '未插入') + '</span></div>';
        }
        el.innerHTML =
          '<div class="inspector-head"><span class="inspector-title">元件检查器</span><span class="mono" style="font-size:9px;color:var(--text-4)">' + HAL.esc(c.id) + '</span></div>' +
          '<div class="inspector-name">' + HAL.icon(def.icon || 'chip') + HAL.esc(def.name) + '</div>' +
          '<div class="inspector-desc">' + HAL.esc(def.desc) + '</div>' +
          '<div class="inspector-tags">' + def.pins.map(p => '<span>' + p.label + '</span>').join('') + '</div>' +
          controls +
          '<div class="inspector-actions">' +
            (this.breadboard.enabled ? '<button class="btn btn-sm btn-secondary" id="insp-plug">' + (c.plugged ? '拔出' : '插入面包板') + '</button>' : '') +
            '<button class="btn btn-sm btn-danger" id="insp-delete">' + HAL.icon('trash') + '删除元件</button>' +
          '</div>';
        this.bindInspector(c);
        HAL.bindRanges(el);
        return;
      }
      if (sel.type === 'pin') {
        const pin = this.boardPinMap[sel.name];
        if (!pin) { this.selected = null; this.renderInspector(); return; }
        const conn = this.sim.getConnection(sel.name);
        const caps = pin.caps.length ? pin.caps : ['电源'];
        let state = '输入 / 高阻';
        if (pin.kind === 'power') state = '电源 3.3V';
        else if (pin.kind === 'ground') state = 'GND';
        else if (this.sim.pinPwm[sel.name]) state = 'PWM 输出';
        else if (Object.prototype.hasOwnProperty.call(this.sim.outputPins, sel.name)) state = 'GPIO 输出 ' + (this.sim.outputPins[sel.name] ? '高' : '低');
        el.innerHTML =
          '<div class="inspector-head"><span class="inspector-title">引脚检查器</span><span class="mono" style="font-size:9px;color:var(--text-4)">' + HAL.esc(sel.name) + '</span></div>' +
          '<div class="inspector-name">' + HAL.icon('pin') + HAL.esc(sel.name) + '</div>' +
          '<div class="inspector-tags">' + caps.map(c => '<span>' + HAL.esc(c) + '</span>').join('') + '</div>' +
          '<div class="inspector-desc">当前状态：' + HAL.esc(state) + '<br>连接：' + (conn ? HAL.esc((HAL.COMPONENT_DEFS[conn.component.type] || {}).name + ' · ' + conn.pin) : '未连接') + (pin.hole ? '<br>面包板：第 ' + pin.hole.col + ' 列 · ' + (pin.hole.half === 'top' ? '上半区' : '下半区') : '') + '</div>' +
          '<div class="inspector-empty">点击另一个引脚或面包板孔位完成连线；再次点击可取消。GND / 3V3 / 5V 可以连接多条线。</div>';
        return;
      }
      if (sel.type === 'hole' || sel.type === 'rail') {
        const node = sel.type === 'rail'
          ? { kind: 'rail', rail: sel.rail, x: 0, y: 0 }
          : { kind: 'hole', col: sel.col, half: sel.half, row: sel.row, x: 0, y: 0 };
        const peers = this.sim.getPeers(node);
        const labels = peers.map(n => this.describeNode(n));
        const title = sel.type === 'rail' ? '电源轨 · ' + sel.rail : '面包板孔位 · 第 ' + sel.col + ' 列 · ' + (sel.half === 'top' ? '上半区 A-E' : '下半区 F-J');
        el.innerHTML =
          '<div class="inspector-head"><span class="inspector-title">面包板</span></div>' +
          '<div class="inspector-name">' + HAL.icon('breadboard') + HAL.esc(title) + '</div>' +
          '<div class="inspector-desc">' + (sel.type === 'rail'
            ? '整条电源轨是一个节点，已与开发板的 ' + (sel.rail === '3V3' ? '3V3' : sel.rail === '5V' ? '5V' : 'GND') + ' 相连。'
            : '同一列的上半区（A-E）或下半区（F-J）5 个孔内部相连；跨半区不连。') + '</div>' +
          '<div class="inspector-tags">' + (labels.length ? labels.map(t => '<span>' + HAL.esc(t) + '</span>').join('') : '<span>暂无连接</span>') + '</div>' +
          '<div class="inspector-empty">点击一个引脚或另一个孔位即可连一根跳线。</div>';
        return;
      }
      if (sel.type === 'wire') {
        const w = this.circuit.wires.find(x => x.id === sel.id);
        if (!w) { this.selected = null; this.renderInspector(); return; }
        el.innerHTML =
          '<div class="inspector-head"><span class="inspector-title">连线检查器</span></div>' +
          '<div class="inspector-name">' + HAL.icon('link') + '导线</div>' +
          '<div class="inspector-desc">' + HAL.esc(this.describeNode(w.from)) + ' ↔ ' + HAL.esc(this.describeNode(w.to)) + '</div>' +
          '<div class="inspector-actions"><button class="btn btn-sm btn-danger" id="insp-del-wire">' + HAL.icon('trash') + '删除连线</button></div>';
        this.$('#insp-del-wire').addEventListener('click', () => this.removeWire(w.id));
        return;
      }
    }

    bindInspector(c) {
      const color = this.$('#insp-led-color');
      if (color) color.addEventListener('change', () => { c.props.color = color.value; this.scheduleCanvas(); this.saveSoon(); });
      const edge = this.$('#insp-edge');
      if (edge) edge.addEventListener('change', () => { c.props.edge = edge.value; this.log('按键 EXTI 触发边沿改为 ' + edge.value, 'info'); this.saveSoon(); });
      const press = this.$('#insp-press');
      if (press) press.addEventListener('click', () => {
        this.sim.setButtonPressed(c.id, !c.props.pressed);
        this.renderInspector();
      });
      const pot = this.$('#insp-pot');
      if (pot) pot.addEventListener('input', () => {
        this.sim.setPotValue(c.id, Number(pot.value) / 1000);
        const label = pot.closest('.inspector').querySelector('.inspector-row span');
        if (label) label.textContent = Math.round(Number(pot.value) / 10) + '% · ' + (Number(pot.value) / 1000 * 3.3).toFixed(2) + 'V';
      });
      const enc = this.$('#insp-enc');
      if (enc) enc.addEventListener('input', () => {
        this.sim.setEncoderSteps(c.id, Number(enc.value));
        this.scheduleCanvas();
      });
      const encCcw = this.$('#insp-enc-ccw');
      if (encCcw) encCcw.addEventListener('click', () => { this.sim.nudgeEncoder(c.id, -1); this.scheduleCanvas(); this.renderInspector(); });
      const encCw = this.$('#insp-enc-cw');
      if (encCw) encCw.addEventListener('click', () => { this.sim.nudgeEncoder(c.id, 1); this.scheduleCanvas(); this.renderInspector(); });
      const encPress = this.$('#insp-enc-press');
      if (encPress) encPress.addEventListener('click', () => { this.sim.setEncoderPressed(c.id, !c.props.pressed); this.scheduleCanvas(); this.renderInspector(); });
      const serial = this.$('#insp-serial');
      if (serial) serial.addEventListener('click', () => this.switchConsole('serial'));
      const plug = this.$('#insp-plug');
      if (plug) plug.addEventListener('click', () => this.toggleComponentPlug(c));
      const del = this.$('#insp-delete');
      if (del) del.addEventListener('click', () => this.removeComponent(c.id));
    }

    describeNode(node) {
      if (!node) return '未知';
      if (node.kind === 'board') {
        const p = this.boardPinMap[node.pin];
        return '开发板 ' + node.pin + (p && p.kind === 'ground' ? '（GND）' : p && p.kind === 'power' ? '（电源）' : '');
      }
      if (node.kind === 'hole') return '面包板 · 第 ' + node.col + ' 列' + (node.half === 'top' ? '上半区' : '下半区');
      if (node.kind === 'rail') return '面包板 · 电源轨 ' + node.rail;
      const c = this.circuit.components.find(x => x.id === node.id);
      const def = c ? HAL.COMPONENT_DEFS[c.type] : null;
      const pin = def ? def.pins.find(p => p.id === node.pin) : null;
      return (def ? def.name : node.id) + ' · ' + (pin ? pin.label : node.pin);
    }

    /* =====================================================
       canvas events
       ===================================================== */
    initCanvasEvents() {
      const self = this;
      this._handlers.canvasDown = function (e) { self.onPointerDown(e); };
      this._handlers.windowMove = function (e) { self.onPointerMove(e); };
      this._handlers.windowUp = function (e) { self.onPointerUp(e); };
      this.svg.addEventListener('pointerdown', this._handlers.canvasDown);
      this._handlers.canvasClick = function (e) {
        const del = e.target.closest ? e.target.closest('[data-action="delete-comp"]') : null;
        if (del) {
          e.preventDefault();
          e.stopPropagation();
          const group = del.closest('[data-comp-id]');
          if (group) self.removeComponent(group.dataset.compId);
        }
      };
      this.svg.addEventListener('click', this._handlers.canvasClick);
      this.svg.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      window.addEventListener('pointermove', this._handlers.windowMove);
      window.addEventListener('pointerup', this._handlers.windowUp);
      this._handlers.wheel = function (e) {
        if (!self.svg) return;
        const dy = Number(e.deltaY) || 0;
        if (Math.abs(dy) < 1) return;
        e.preventDefault();
        const amount = Math.min(0.28, Math.max(0.06, Math.abs(dy) * 0.0015));
        self.zoomAt(e.clientX, e.clientY, self.zoom * (dy < 0 ? 1 + amount : 1 / (1 + amount)));
      };
      this.scroller.addEventListener('wheel', this._handlers.wheel, { passive: false });
      this.svg.addEventListener('pointerleave', function () {
        if (!self.pendingWire) return;
      });
      const wrap = this.canvasWrap;
      wrap.addEventListener('dragover', function (e) {
        if (!e.dataTransfer.types.includes('text/hal-component')) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        wrap.classList.add('is-drop-target');
      });
      wrap.addEventListener('dragleave', function (e) {
        if (e.target === wrap || !wrap.contains(e.relatedTarget)) wrap.classList.remove('is-drop-target');
      });
      wrap.addEventListener('drop', function (e) {
        e.preventDefault();
        wrap.classList.remove('is-drop-target');
        const type = e.dataTransfer.getData('text/hal-component');
        if (!type) return;
        const pt = self.clientToSvg(e.clientX, e.clientY);
        self.addComponent(type, pt.x - 60, pt.y - 45);
      });
    }

    clientToSvg(clientX, clientY) {
      const pt = this.svg.createSVGPoint();
      pt.x = clientX; pt.y = clientY;
      const target = this.zoomGroup || this.svg;
      const ctm = target.getScreenCTM();
      if (!ctm) return { x: clientX, y: clientY };
      return pt.matrixTransform(ctm.inverse());
    }

    /* =====================================================
       canvas zoom / pan
       ===================================================== */
    zoomAt(clientX, clientY, nextZoom) {
      if (!this.svg) return;
      const ctm = this.svg.getScreenCTM();
      if (!ctm) {
        this.setZoomAtView(nextZoom, CANVAS_W / 2, CANVAS_H / 2);
        return;
      }
      const pt = this.svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const view = pt.matrixTransform(ctm.inverse());
      this.setZoomAtView(nextZoom, view.x, view.y);
    }

    zoomBy(factor) {
      this.setZoomAtView(this.zoom * factor, CANVAS_W / 2, CANVAS_H / 2);
    }

    setZoomAtView(nextZoom, viewX, viewY) {
      const z = HAL.clamp(Number(nextZoom) || 1, MIN_ZOOM, MAX_ZOOM);
      const old = this.zoom || 1;
      const cx = (viewX - this.panX) / old;
      const cy = (viewY - this.panY) / old;
      this.zoom = z;
      this.panX = viewX - cx * z;
      this.panY = viewY - cy * z;
      this.clampPan();
      this.applyZoomTransform();
      this.updateZoomUI();
    }

    clampPan() {
      const z = this.zoom;
      if (z <= 1) {
        this.panX = (CANVAS_W - CANVAS_W * z) / 2;
        this.panY = (CANVAS_H - CANVAS_H * z) / 2;
      } else {
        this.panX = HAL.clamp(this.panX, CANVAS_W * (1 - z), 0);
        this.panY = HAL.clamp(this.panY, CANVAS_H * (1 - z), 0);
      }
    }

    applyZoomTransform() {
      if (this.zoomGroup) {
        this.zoomGroup.setAttribute('transform',
          'translate(' + this.panX.toFixed(2) + ' ' + this.panY.toFixed(2) + ') scale(' + this.zoom.toFixed(4) + ')');
      }
      if (this.svg) {
        this.svg.classList.toggle('is-zoomed', this.zoom > 1.001);
        this.svg.classList.toggle('is-zoomed-out', this.zoom < 0.999);
      }
    }

    updateZoomUI() {
      if (!this.$) return;
      const level = this.$('#lab-zoom-level');
      if (level) {
        level.textContent = Math.round(this.zoom * 100) + '%';
        level.title = '当前 ' + Math.round(this.zoom * 100) + '%，点击重置为 100%';
        level.setAttribute('aria-label', '当前缩放 ' + Math.round(this.zoom * 100) + '%，点击重置');
      }
      const out = this.$('[data-canvas-action="zoom-out"]');
      const inc = this.$('[data-canvas-action="zoom-in"]');
      if (out) out.disabled = this.zoom <= MIN_ZOOM + 0.001;
      if (inc) inc.disabled = this.zoom >= MAX_ZOOM - 0.001;
    }

    resetZoom() {
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this.panDrag = null;
      if (this.svg) this.svg.classList.remove('is-panning');
      this.applyZoomTransform();
      this.updateZoomUI();
    }

    nodeFromElement(el) {
      const g = el.closest ? el.closest('[data-pin-node]') : null;
      if (!g) return null;
      const kind = g.dataset.kind;
      if (kind === 'board') return { kind: 'board', pin: g.dataset.pin };
      return { kind: 'comp', id: g.dataset.id, pin: g.dataset.pin };
    }

    onPointerDown(e) {
      const wantPan = this.zoom > 1.001 && (e.button === 1 || e.button === 2 || (e.button === 0 && e.shiftKey));
      if (wantPan) {
        e.preventDefault();
        this.startPan(e);
        return;
      }
      if (e.button !== 0) return;
      const target = e.target;
      if (target.closest && target.closest('[data-action="delete-comp"]')) {
        e.preventDefault();
        return;
      }
      const pinEl = target.closest ? target.closest('[data-pin-node]') : null;
      if (pinEl) {
        e.preventDefault();
        const node = this.nodeFromElement(pinEl);
        if (this.pendingWire) {
          if (this.sameNode(this.pendingWire.start, node)) {
            this.cancelPending();
          } else {
            this.addWire(this.pendingWire.start, node);
            this.cancelPending();
          }
          return;
        }
        this.pointerDownPin = true;
        this.pointerMoved = false;
        this.pointerStart = { x: e.clientX, y: e.clientY };
        const pt = this.clientToSvg(e.clientX, e.clientY);
        this.pendingWire = { start: node, pointer: pt };
        this.selected = node.kind === 'board' ? { type: 'pin', name: node.pin } : { type: 'component', id: node.id };
        this.renderInspector();
        this.scheduleCanvas();
        return;
      }
      const bbEl = target.closest ? target.closest('[data-bb-hit]') : null;
      if (bbEl) {
        e.preventDefault();
        const pt = this.clientToSvg(e.clientX, e.clientY);
        const node = this.holeFromPoint(pt.x, pt.y);
        if (!node) {
          this.cancelPending();
          this.selected = null;
          this.renderInspector();
          this.scheduleCanvas();
          return;
        }
        if (this.pendingWire) {
          if (this.sameNode(this.pendingWire.start, node)) this.cancelPending();
          else { this.addWire(this.pendingWire.start, node); this.cancelPending(); }
          return;
        }
        this.pendingWire = { start: node, pointer: pt };
        this.selected = node.kind === 'rail' ? { type: 'rail', rail: node.rail } : { type: 'hole', col: node.col, half: node.half, row: node.row };
        this.renderInspector();
        this.scheduleCanvas();
        return;
      }
      const interact = target.closest ? target.closest('[data-comp-interact]') : null;
      if (interact) {
        const id = interact.dataset.compId || (interact.closest('[data-comp-id]') || {}).dataset?.compId;
        const comp = this.circuit.components.find(c => c.id === id);
        if (!comp) return;
        e.preventDefault();
        this._suppressCanvas = true;
        this.selectComponent(id);
        if (interact.dataset.compInteract === 'button') {
          this.sim.setButtonPressed(id, !comp.props.pressed);
          interact.classList.toggle('is-pressed', !!comp.props.pressed);
          const cap = interact.querySelector('.comp-button-cap');
          if (cap) cap.setAttribute('fill', comp.props.pressed ? 'var(--primary)' : '#d8cfbf');
        } else if (interact.dataset.compInteract === 'pot') {
          this.potDrag = { id: id };
          this.updatePotFromPointer(id, e.clientX);
        } else if (interact.dataset.compInteract === 'encoder') {
          this.encoderDrag = { id: id, lastAngle: this.encoderPointerAngle(comp, e.clientX, e.clientY), steps: Number(comp.props.steps) || 0 };
        } else if (interact.dataset.compInteract === 'uart') {
          this.switchConsole('serial');
        }
        this._suppressCanvas = false;
        setTimeout(() => {
          if (!this._destroyed) this.scheduleCanvas();
        }, 140);
        return;
      }
      if (target.closest && target.closest('[data-comp-body]')) {
        const g = target.closest('[data-comp-body]');
        const id = g.dataset.compId;
        const comp = this.circuit.components.find(c => c.id === id);
        if (!comp) return;
        e.preventDefault();
        const pt = this.clientToSvg(e.clientX, e.clientY);
        this.dragComp = { id: id, dx: pt.x - comp.x, dy: pt.y - comp.y, moved: false };
        this.pointerStart = { x: e.clientX, y: e.clientY };
        this.selectComponent(id);
        return;
      }
      const wireEl = target.closest ? target.closest('[data-wire-id]') : null;
      if (wireEl) {
        this.selected = { type: 'wire', id: wireEl.dataset.wireId };
        this.renderInspector();
        this.scheduleCanvas();
        return;
      }
      this.cancelPending();
      this.selected = null;
      this.renderInspector();
      this.scheduleCanvas();
      if (this.zoom > 1.001) this.startPan(e);
    }

    startPan(e) {
      if (!this.svg) return;
      const ctm = this.svg.getScreenCTM();
      this.panDrag = {
        startX: e.clientX,
        startY: e.clientY,
        panX: this.panX,
        panY: this.panY,
        scaleX: ctm && Math.abs(ctm.a) > 0.0001 ? Math.abs(ctm.a) : 1,
        scaleY: ctm && Math.abs(ctm.d) > 0.0001 ? Math.abs(ctm.d) : 1,
        moved: false
      };
      this.svg.classList.add('is-panning');
    }

    onPointerMove(e) {
      if (this.panDrag) {
        const dx = (e.clientX - this.panDrag.startX) / this.panDrag.scaleX;
        const dy = (e.clientY - this.panDrag.startY) / this.panDrag.scaleY;
        if (Math.abs(dx) + Math.abs(dy) > 1) this.panDrag.moved = true;
        this.panX = this.panDrag.panX + dx;
        this.panY = this.panDrag.panY + dy;
        this.clampPan();
        this.applyZoomTransform();
        return;
      }
      if (this.pointerStart) {
        const dx = e.clientX - this.pointerStart.x;
        const dy = e.clientY - this.pointerStart.y;
        if (Math.abs(dx) + Math.abs(dy) > 10) this.pointerMoved = true;
      }
      if (this.dragComp) {
        const pt = this.clientToSvg(e.clientX, e.clientY);
        const c = this.circuit.components.find(x => x.id === this.dragComp.id);
        if (c) {
          const def = HAL.COMPONENT_DEFS[c.type];
          if (!this.dragComp.moved && c.plugged) {
            c.plugged = false;
            c.holes = {};
            this.sim.invalidateNets();
            this.sim.updateDerived();
          }
          c.x = HAL.clamp(Math.round(pt.x - this.dragComp.dx), 20, 1240 - def.width - 20);
          c.y = HAL.clamp(Math.round(pt.y - this.dragComp.dy), 30, 860 - def.height - 20);
          this.dragComp.moved = true;
          this.scheduleCanvas();
        }
        return;
      }
      if (this.potDrag) {
        this.updatePotFromPointer(this.potDrag.id, e.clientX);
        return;
      }
      if (this.encoderDrag) {
        this.updateEncoderFromPointer(this.encoderDrag, e.clientX, e.clientY);
        return;
      }
      if (this.pendingWire) {
        const pt = this.clientToSvg(e.clientX, e.clientY);
        this.pendingWire.pointer = pt;
        this.scheduleCanvas();
      }
    }

    onPointerUp(e) {
      if (this.panDrag) {
        this.panDrag = null;
        this.svg.classList.remove('is-panning');
        this.pointerStart = null;
        return;
      }
      if (this.pendingWire && this.pointerDownPin) {
        if (this.pointerMoved) {
          const el = document.elementFromPoint(e.clientX, e.clientY);
          let node = null;
          const pinEl = el && el.closest ? el.closest('[data-pin-node]') : null;
          if (pinEl) node = this.nodeFromElement(pinEl);
          else if (el && el.closest && el.closest('[data-bb-hit]')) {
            const pt = this.clientToSvg(e.clientX, e.clientY);
            node = this.holeFromPoint(pt.x, pt.y);
          }
          if (node && !this.sameNode(node, this.pendingWire.start)) {
            this.addWire(this.pendingWire.start, node);
            this.cancelPending();
          } else if (this.pointerMoved) {
            this.cancelPending();
          }
        }
        this.pointerDownPin = false;
        this.pointerMoved = false;
        this.pointerStart = null;
      }
      if (this.dragComp) {
        if (this.dragComp.moved) {
          const c = this.circuit.components.find(x => x.id === this.dragComp.id);
          if (c) {
            this.updateComponentPlug(c, true);
            this.sim.invalidateNets();
            this.sim.updateDerived();
            this.renderInspector();
            if (c.plugged) this.log('插入面包板：' + HAL.COMPONENT_DEFS[c.type].name + ' · ' + this.describePlug(c), 'ok');
          }
          this.saveSoon();
        }
        this.dragComp = null;
        this.pointerStart = null;
      }
      if (this.potDrag) {
        this.potDrag = null;
        this.saveSoon();
        this.renderInspector();
      }
      if (this.encoderDrag) {
        this.encoderDrag = null;
        this.saveSoon();
        this.renderInspector();
      }
    }

    updatePotFromPointer(id, clientX) {
      const c = this.circuit.components.find(x => x.id === id);
      if (!c) return;
      const pt = this.clientToSvg(clientX, 0);
      const value = (pt.x - c.x - 24) / 92;
      this.sim.setPotValue(id, HAL.clamp(value, 0, 1));
    }

    encoderPointerAngle(c, clientX, clientY) {
      const pt = this.clientToSvg(clientX, clientY);
      const cx = c.x + 105, cy = c.y + 76;
      return Math.atan2(pt.y - cy, pt.x - cx) * 180 / Math.PI;
    }

    updateEncoderFromPointer(drag, clientX, clientY) {
      const c = this.circuit.components.find(x => x.id === drag.id);
      if (!c) return;
      const angle = this.encoderPointerAngle(c, clientX, clientY);
      let delta = angle - drag.lastAngle;
      while (delta > 180) delta -= 360;
      while (delta < -180) delta += 360;
      drag.lastAngle = angle;
      drag.steps = HAL.clamp(drag.steps + delta / 12, 0, 80);
      this.sim.setEncoderSteps(c.id, Math.round(drag.steps));
    }

    cancelPending() {
      if (!this.pendingWire) return;
      this.pendingWire = null;
      this.pointerDownPin = false;
      this.pointerMoved = false;
      this.pointerStart = null;
      this.scheduleCanvas();
    }

    sameNode(a, b) {
      return HAL.SIM_HELPERS.sameNode(a, b);
    }

    selectComponent(id) {
      this.selected = { type: 'component', id: id };
      this.renderInspector();
      this.scheduleCanvas();
    }
    /* =====================================================
       circuit mutation
       ===================================================== */
    addComponent(type, x, y) {
      const def = HAL.COMPONENT_DEFS[type];
      if (!def) return;
      if (x == null || y == null) {
        const slot = this.findSlot(def);
        x = slot.x; y = slot.y;
      }
      x = HAL.clamp(Math.round(x), 20, 1240 - def.width - 20);
      y = HAL.clamp(Math.round(y), 30, 860 - def.height - 20);
      const prefixes = { led: 'led', button: 'btn', pot: 'pot', buzzer: 'buzz', servo: 'servo', uart: 'uart', tb6612: 'tb', motor: 'moto', encoder: 'enc' };
      const id = (prefixes[type] || type) + '_' + Math.random().toString(36).slice(2, 6);
      const comp = { type: type, id: id, x: x, y: y, plugged: false, holes: {}, props: Object.assign({}, def.defaults || {}), sim: {} };
      this.circuit.components.push(comp);
      this.selected = { type: 'component', id: id };
      if (this.breadboard.enabled) this.updateComponentPlug(comp, true);
      this.sim.invalidateNets();
      this.sim.updateDerived();
      this.scheduleCanvas();
      this.renderInspector();
      this.saveSoon();
      this.log('添加元件：' + def.name + (comp.plugged ? '（已插入面包板 · ' + this.describePlug(comp) + '）' : ''), 'info');
    }

    findSlot(def) {
      let slots;
      if (this.breadboard.enabled) {
        slots = [
          { x: 780, y: 400 }, { x: 780, y: 560 }, { x: 780, y: 650 },
          { x: 80, y: 400 }, { x: 80, y: 560 }, { x: 80, y: 680 },
          { x: 300, y: 120 }, { x: 540, y: 120 }, { x: 780, y: 180 }
        ];
      } else {
        slots = [
          { x: 110, y: 190 }, { x: 110, y: 340 }, { x: 110, y: 490 }, { x: 110, y: 620 },
          { x: 920, y: 190 }, { x: 920, y: 340 }, { x: 920, y: 490 }, { x: 920, y: 640 },
          { x: 300, y: 80 }, { x: 760, y: 760 }
        ];
      }
      const overlaps = (s) => this.circuit.components.some((c) => {
        const d = HAL.COMPONENT_DEFS[c.type];
        if (!d) return false;
        return s.x < c.x + d.width + 6 && s.x + def.width + 6 > c.x && s.y < c.y + d.height + 6 && s.y + def.height + 6 > c.y;
      });
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        if (s.x + def.width > 1220 || s.y + def.height > 840) continue;
        if (this.breadboard.enabled) {
          const m = HAL.BREADBOARD.mcu;
          if (s.x < m.x + m.w && s.x + def.width > m.x && s.y < m.y + m.h && s.y + def.height > m.y) continue;
        }
        if (!overlaps(s)) return { x: s.x, y: s.y };
      }
      return { x: 80 + Math.random() * 200, y: 100 + Math.random() * 300 };
    }

    addWire(a, b) {
      if (!a || !b || this.sameNode(a, b)) return;
      if (a.kind === 'board' && b.kind === 'board') {
        HAL.toast('两个开发板引脚不需要直接相连；请通过元件或面包板孔位连接。', 'warn');
        return;
      }
      const exists = this.circuit.wires.some(w => (this.sameNode(w.from, a) && this.sameNode(w.to, b)) || (this.sameNode(w.from, b) && this.sameNode(w.to, a)));
      if (exists) { HAL.toast('这两个引脚已经连过了', 'warn'); return; }
      const wire = { id: 'wire_' + Math.random().toString(36).slice(2, 8), from: a, to: b };
      this.circuit.wires.push(wire);
      this.selected = { type: 'wire', id: wire.id };
      this.sim.invalidateNets();
      this.sim.updateDerived();
      this.scheduleCanvas();
      this.renderInspector();
      this.saveSoon();
      this.log('连接 ' + this.describeNode(a) + ' ↔ ' + this.describeNode(b), 'info');
    }

    removeWire(id) {
      const w = this.circuit.wires.find(x => x.id === id);
      if (!w) return;
      this.circuit.wires = this.circuit.wires.filter(x => x.id !== id);
      if (this.selected && this.selected.type === 'wire' && this.selected.id === id) this.selected = null;
      this.sim.invalidateNets();
      this.sim.updateDerived();
      this.scheduleCanvas();
      this.renderInspector();
      this.saveSoon();
      this.log('删除了一条连线', 'info');
    }

    removeComponent(id) {
      const c = this.circuit.components.find(x => x.id === id);
      if (!c) return;
      this.circuit.components = this.circuit.components.filter(x => x.id !== id);
      this.circuit.wires = this.circuit.wires.filter(w => {
        if (w.from.kind === 'comp' && w.from.id === id) return false;
        if (w.to.kind === 'comp' && w.to.id === id) return false;
        return true;
      });
      this.selected = null;
      this.sim.invalidateNets();
      this.sim.updateDerived();
      this.scheduleCanvas();
      this.renderInspector();
      this.saveSoon();
      this.log('删除元件：' + HAL.COMPONENT_DEFS[c.type].name, 'info');
    }

    deleteSelection() {
      if (!this.selected) return;
      if (this.selected.type === 'component') this.removeComponent(this.selected.id);
      else if (this.selected.type === 'wire') this.removeWire(this.selected.id);
      else if (this.selected.type === 'pin') { this.selected = null; this.renderInspector(); this.scheduleCanvas(); }
      else if (this.selected.type === 'hole' || this.selected.type === 'rail') { this.selected = null; this.renderInspector(); this.scheduleCanvas(); }
    }

    clearWires() {
      if (!this.circuit.wires.length) return;
      HAL.confirm({ title: '清空所有连线？', message: '元件会保留，但所有电气连接将被删除（面包板插装仍保留）。', confirmLabel: '清空连线', danger: true }).then((ok) => {
        if (!ok) return;
        this.circuit.wires = [];
        this.selected = null;
        this.sim.invalidateNets();
        this.sim.updateDerived();
        this.scheduleCanvas();
        this.renderInspector();
        this.saveSoon();
        this.log('已清空所有连线', 'warn');
      });
    }

    clearAll() {
      if (!this.circuit.components.length && !this.circuit.wires.length) return;
      HAL.confirm({ title: '清空画布？', message: '所有元件和连线将被删除。代码不会丢失。', confirmLabel: '清空画布', danger: true }).then((ok) => {
        if (!ok) return;
        this.circuit.components = [];
        this.circuit.wires = [];
        this.selected = null;
        this.sim.invalidateNets();
        this.sim.updateDerived();
        this.scheduleCanvas();
        this.renderInspector();
        this.saveSoon();
        this.log('画布已清空', 'warn');
      });
    }

    /* =====================================================
       rendering
       ===================================================== */
    scheduleCanvas() {
      if (this._destroyed) return;
      if (this._suppressCanvas) return;
      if (this._renderRAF) return;
      this._renderRAF = requestAnimationFrame(() => {
        this._renderRAF = null;
        this.renderCanvas();
      });
    }

    renderCanvas() {
      if (!this.svg) return;
      this.report = this.sim.validate();
      const connected = {};
      this.circuit.wires.forEach((w) => {
        if (w.from.kind === 'board') connected[w.from.pin] = true;
        if (w.to.kind === 'board') connected[w.to.pin] = true;
      });
      const wiresHTML = this.circuit.wires.map(w => this.renderWire(w)).join('');
      const pendingHTML = this.pendingWire ? this.renderPending() : '';
      const compsHTML = this.circuit.components.map(c => this.renderComponent(c)).join('');
      const breadboardHTML = this.breadboard.enabled ? this.renderBreadboard() : '';
      const contentHTML =
        breadboardHTML +
        '<g id="lab-wires">' + wiresHTML + '</g>' +
        this.renderBoard(connected) +
        '<g id="lab-components">' + compsHTML + '</g>' +
        pendingHTML;
      this.svg.classList.toggle('is-breadboard', !!this.breadboard.enabled);
      this.svg.innerHTML =
        '<defs>' +
          '<pattern id="labDots" width="22" height="22" patternUnits="userSpaceOnUse"><circle class="lab-grid-dot" cx="1" cy="1" r="1"/></pattern>' +
          '<linearGradient id="boardGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" class="boardGrad1"/><stop offset=".55" class="boardGrad2"/><stop offset="1" class="boardGrad3"/></linearGradient>' +
          '<filter id="glowCyan" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
          '<filter id="glowGold" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
          '<filter id="glowRed" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
        '</defs>' +
        '<rect class="lab-bg" x="0" y="0" width="1240" height="860"/>' +
        '<rect x="0" y="0" width="1240" height="860" fill="url(#labDots)" opacity=".7"/>' +
        '<text x="28" y="36" class="lab-caption" font-size="10" letter-spacing="2">HAL VIRTUAL LAB // F103C8T6</text>' +
        '<text x="1212" y="36" class="lab-caption" text-anchor="end" font-size="9">点击引脚，再点另一个引脚即可连线 · 滚轮缩放</text>' +
        '<g id="lab-zoom-root">' + contentHTML + '</g>' +
        '<text x="28" y="838" class="lab-footer" font-size="9">SIMPLIFIED ELECTRICAL MODEL · 仅用于学习 HAL 逻辑</text>';
      this.zoomGroup = this.svg.querySelector('#lab-zoom-root');
      this.applyZoomTransform();
      this.updateZoomUI();
      this.updateCanvasStatus();
      this.emptyNote.style.display = this.circuit.components.length ? 'none' : 'block';
      if (!this.circuit.components.length) {
        if (this.breadboard.enabled) {
          this.emptyNote.textContent = '面包板已打开：把左侧元件拖到板上松手即可自动插入，点击孔位可拉跳线。';
        } else {
          this.emptyNote.textContent = this.templateId === 'led-blink'
            ? '当前示例使用板载 PC13 LED，无需外部元件。直接点击“运行”即可。'
            : '从左侧拖入元件开始搭建；点击元件引脚，再点开发板引脚或面包板孔完成连线。';
        }
      }
    }

    pinNodeCoord(node) {
      if (!node) return null;
      if (node.kind === 'board') {
        const p = this.boardPinMap[node.pin];
        return p ? { x: p.x, y: p.y, side: p.side, kind: 'board' } : null;
      }
      if (node.kind === 'hole') return { x: node.x, y: node.y, side: undefined, kind: 'hole' };
      if (node.kind === 'rail') return { x: node.x, y: node.y, side: undefined, kind: 'rail' };
      const c = this.circuit.components.find(x => x.id === node.id);
      if (!c) return null;
      const def = HAL.COMPONENT_DEFS[c.type];
      const p = def.pins.find(x => x.id === node.pin);
      return p ? { x: c.x + p.x, y: c.y + p.y, side: p.side, kind: 'comp' } : null;
    }

    normalForSide(side) {
      if (side === 'left') return { x: -1, y: 0 };
      if (side === 'right') return { x: 1, y: 0 };
      if (side === 'top') return { x: 0, y: -1 };
      return { x: 0, y: 1 };
    }

    wireNormal(point, other) {
      if (point.kind === 'board') return this.normalForSide(point.side);
      const dx = other.x - point.x;
      const dy = other.y - point.y;
      if (Math.abs(dx) >= Math.abs(dy)) return { x: dx >= 0 ? 1 : -1, y: 0 };
      return { x: 0, y: dy >= 0 ? 1 : -1 };
    }

    bezierPath(a, b) {
      const n1 = this.wireNormal(a, b);
      const n2 = this.wireNormal(b, a);
      const dist = Math.max(45, Math.min(170, Math.hypot(b.x - a.x, b.y - a.y) * 0.4));
      const c1x = a.x + n1.x * dist;
      const c1y = a.y + n1.y * dist;
      const c2x = b.x + n2.x * dist;
      const c2y = b.y + n2.y * dist;
      return 'M' + a.x + ' ' + a.y + ' C' + c1x + ' ' + c1y + ', ' + c2x + ' ' + c2y + ', ' + b.x + ' ' + b.y;
    }

    wireClass(w) {
      const names = [];
      const addNode = (n) => {
        if (!n) return;
        if (n.kind === 'board') names.push(n.pin);
        if (n.kind === 'rail') names.push(n.rail);
      };
      addNode(w.from);
      addNode(w.to);
      let cls = '';
      if (names.some(isGroundPin) || names.indexOf('GND') >= 0) cls += ' ground';
      if (names.some(isPowerPin) || names.indexOf('3V3') >= 0 || names.indexOf('5V') >= 0) cls += ' power';
      return cls;
    }

    renderWire(w) {
      const a = this.pinNodeCoord(w.from);
      const b = this.pinNodeCoord(w.to);
      if (!a || !b) return '';
      const d = this.bezierPath(a, b);
      const cls = this.wireClass(w);
      const live = this.sim.wireIsActive(w) ? ' is-live' : '';
      const selected = this.selected && this.selected.type === 'wire' && this.selected.id === w.id ? ' is-selected' : '';
      return '<g class="wire-group' + selected + '" data-wire-id="' + w.id + '">' +
        '<title>' + HAL.esc(this.describeNode(w.from) + ' ↔ ' + this.describeNode(w.to)) + '</title>' +
        '<path class="wire-under" d="' + d + '"/>' +
        '<path class="wire' + cls + live + '" d="' + d + '"/>' +
        '<path class="wire-hit" d="' + d + '"/>' +
        '</g>';
    }

    renderPending() {
      if (!this.pendingWire) return '';
      const a = this.pinNodeCoord(this.pendingWire.start);
      if (!a) return '';
      const p = this.pendingWire.pointer || a;
      const b = { x: p.x, y: p.y, side: undefined, kind: 'free' };
      const n1 = this.wireNormal(a, b);
      const dist = Math.max(35, Math.min(120, Math.hypot(b.x - a.x, b.y - a.y) * 0.4));
      const d = 'M' + a.x + ' ' + a.y + ' C' + (a.x + n1.x * dist) + ' ' + (a.y + n1.y * dist) + ', ' + b.x + ' ' + b.y + ', ' + b.x + ' ' + b.y;
      return '<g class="wire-pending-group"><path class="wire-pending" d="' + d + '"/><circle class="wire-dot" cx="' + b.x + '" cy="' + b.y + '" r="3.4"/></g>';
    }

    renderBoard(connected) {
      return this.breadboard.enabled ? this.renderBoardWide(connected) : this.renderBoardTall(connected);
    }

    renderBoardPin(p, connected, staggerIndex) {
      const isConn = !!connected[p.name];
      const active = this.sim.pinPwm[p.name] || this.sim.outputPins[p.name];
      const target = this.pendingWire && this.pendingWire.start.kind === 'board' && this.pendingWire.start.pin === p.name;
      const cls = 'board-pin ' + p.kind + (isConn ? ' is-connected' : '') + (target ? ' is-target' : '');
      let lx = 0, ly = 2.6, anchor = 'middle';
      if (p.side === 'left') { lx = 31; anchor = 'start'; }
      else if (p.side === 'right') { lx = -31; anchor = 'end'; }
      else if (p.side === 'top') { ly = (staggerIndex >= 0 && staggerIndex % 2 === 1) ? -31 : -14; }
      else if (p.side === 'bottom') { ly = (staggerIndex >= 0 && staggerIndex % 2 === 1) ? 36 : 21; }
      return '<g class="' + cls + '" data-pin-node data-kind="board" data-pin="' + p.name + '" transform="translate(' + p.x + ',' + p.y + ')">' +
        '<title>' + HAL.esc(p.name + (p.caps.length ? ' · ' + p.caps.join(' / ') : '') + (p.hole ? ' · 面包板列 ' + p.hole.col : '')) + '</title>' +
        '<circle class="pin-hit" r="13"/>' +
        '<circle class="pin-ring" r="5.4"/>' +
        '<circle class="pin-hole" r="1.9"/>' +
        (active ? '<circle class="pin-mode-dot" cx="8" cy="-8" r="2"/>' : '') +
        '<text class="pin-name" x="' + lx + '" y="' + ly + '" text-anchor="' + anchor + '">' + p.name + '</text>' +
        '</g>';
    }

    renderBoardTall(connected) {
      const sx = BOARD.x, sy = BOARD.y, w = BOARD.w, h = BOARD.h;
      let s = '';
      s += '<g class="board-body">';
      s += '<rect class="board-shell" x="' + sx + '" y="' + sy + '" width="' + w + '" height="' + h + '" rx="18"/>';
      s += '<rect class="board-edge" x="' + (sx + 8) + '" y="' + (sy + 8) + '" width="' + (w - 16) + '" height="' + (h - 16) + '" rx="13"/>';
      // mounting holes
      [[sx + 20, sy + 20], [sx + w - 20, sy + 20], [sx + 20, sy + h - 20], [sx + w - 20, sy + h - 20]].forEach(function (p) {
        s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="6" fill="var(--lab-pcb-3)" stroke="var(--lab-pcb-edge)" stroke-width="1.2"/><circle cx="' + p[0] + '" cy="' + p[1] + '" r="2.4" fill="#0d120e"/>';
      });
      // USB
      s += '<rect class="board-usb" x="' + (sx + 120) + '" y="' + (sy + 12) + '" width="60" height="28" rx="4"/>';
      s += '<rect class="board-usb-inner" x="' + (sx + 130) + '" y="' + (sy + 20) + '" width="40" height="10" rx="2"/>';
      s += '<text x="' + (sx + w / 2) + '" y="' + (sy + 57) + '" text-anchor="middle" class="board-silk" font-size="8" font-family="monospace">USB 5V</text>';
      // title
      s += '<text x="' + (sx + w / 2) + '" y="' + (sy + 78) + '" text-anchor="middle" class="board-silk" font-size="12" font-weight="bold" font-family="monospace" letter-spacing="1">STM32F103C8T6</text>';
      s += '<text x="' + (sx + w / 2) + '" y="' + (sy + 92) + '" text-anchor="middle" class="board-silk-dim" font-size="7.5" font-family="monospace">HAL VIRTUAL LAB · 72MHz · 64KB / 20KB</text>';
      // headers
      s += '<rect class="board-header" x="' + (sx - 26) + '" y="' + (sy + 60) + '" width="32" height="' + (PIN_GAP * 14 + 12) + '" rx="4"/>';
      s += '<rect class="board-header" x="' + (sx + w - 6) + '" y="' + (sy + 60) + '" width="32" height="' + (PIN_GAP * 14 + 12) + '" rx="4"/>';
      // chip
      const chipX = sx + 86, chipY = sy + 215, chipW = 128, chipH = 128;
      s += '<rect class="board-chip" x="' + chipX + '" y="' + chipY + '" width="' + chipW + '" height="' + chipH + '" rx="6"/>';
      s += '<rect class="board-chip-die" x="' + (chipX + 14) + '" y="' + (chipY + 14) + '" width="' + (chipW - 28) + '" height="' + (chipH - 28) + '" rx="3"/>';
      for (let k = 0; k < 8; k++) {
        s += '<line class="board-chip-pin" x1="' + (chipX - 7) + '" y1="' + (chipY + 16 + k * 14) + '" x2="' + chipX + '" y2="' + (chipY + 16 + k * 14) + '"/>';
        s += '<line class="board-chip-pin" x1="' + (chipX + chipW) + '" y1="' + (chipY + 16 + k * 14) + '" x2="' + (chipX + chipW + 7) + '" y2="' + (chipY + 16 + k * 14) + '"/>';
      }
      s += '<circle cx="' + (chipX + 10) + '" cy="' + (chipY + 10) + '" r="2" fill="#556052"/>';
      s += '<text x="' + (chipX + chipW / 2) + '" y="' + (chipY + 57) + '" text-anchor="middle" class="board-silk" font-family="monospace" font-size="9" font-weight="bold">STM32</text>';
      s += '<text x="' + (chipX + chipW / 2) + '" y="' + (chipY + 71) + '" text-anchor="middle" class="board-silk" font-family="monospace" font-size="9">F103C8T6</text>';
      s += '<text x="' + (chipX + chipW / 2) + '" y="' + (chipY + 94) + '" text-anchor="middle" class="board-silk-dim" font-family="monospace" font-size="7">ARM Cortex-M3</text>';
      s += '<text x="' + (chipX + chipW / 2) + '" y="' + (chipY + 107) + '" text-anchor="middle" class="board-silk-dim" font-family="monospace" font-size="6.5">LQFP48 · 72MHz</text>';
      // onboard LEDs
      const pc13 = this.sim.pc13On();
      s += '<circle class="board-led-power" cx="' + (sx + 212) + '" cy="' + (sy + 530) + '" r="3.6"/>';
      s += '<text x="' + (sx + 224) + '" y="' + (sy + 533) + '" class="board-silk-dim" font-family="monospace" font-size="7">PWR</text>';
      s += '<circle class="board-led-pc13' + (pc13.on ? ' on' : '') + '" cx="' + (sx + 212) + '" cy="' + (sy + 551) + '" r="4.5"' + (pc13.on ? ' filter="url(#glowGold)"' : '') + '/>';
      s += '<text x="' + (sx + 224) + '" y="' + (sy + 554) + '" class="board-silk-dim" font-family="monospace" font-size="7">PC13</text>';
      // reset button
      s += '<circle class="board-btn" cx="' + (sx + 50) + '" cy="' + (sy + 545) + '" r="11"/>';
      s += '<circle class="board-btn-top" cx="' + (sx + 50) + '" cy="' + (sy + 543) + '" r="6"/>';
      s += '<text x="' + (sx + 50) + '" y="' + (sy + 572) + '" text-anchor="middle" class="board-silk-dim" font-family="monospace" font-size="7">RESET</text>';
      // boot jumpers
      s += '<rect x="' + (sx + 88) + '" y="' + (sy + 538) + '" width="24" height="14" rx="2" fill="var(--lab-pcb-3)" stroke="var(--lab-pcb-edge)"/>';
      s += '<rect x="' + (sx + 120) + '" y="' + (sy + 538) + '" width="24" height="14" rx="2" fill="var(--lab-pcb-3)" stroke="var(--lab-pcb-edge)"/>';
      s += '<text x="' + (sx + 100) + '" y="' + (sy + 565) + '" text-anchor="middle" class="board-silk-dim" font-family="monospace" font-size="6.5">BOOT1</text>';
      s += '<text x="' + (sx + 132) + '" y="' + (sy + 565) + '" text-anchor="middle" class="board-silk-dim" font-family="monospace" font-size="6.5">BOOT0</text>';
      s += '<text x="' + (sx + w / 2) + '" y="' + (sy + 594) + '" text-anchor="middle" class="board-silk-dim" font-family="monospace" font-size="6.5">仅展示常用引脚 · 完整 48 脚请查数据手册</text>';
      // pins
      this.boardPins.forEach((p) => { s += this.renderBoardPin(p, connected); });
      // header labels
      s += '<text x="' + (sx + w / 2) + '" y="' + (sy + h - 16) + '" text-anchor="middle" class="board-silk-cyan" font-family="monospace" font-size="7" letter-spacing="1">HAL · CUBEMX · LEARNING BY DOING</text>';
      s += '</g>';
      return s;
    }

    renderBoardWide(connected) {
      const bb = HAL.BREADBOARD;
      const m = bb.mcu;
      const sx = m.x, sy = m.y, w = m.w, h = m.h;
      const pc13 = this.sim.pc13On();
      let s = '<g class="board-body board-wide">';
      s += '<rect class="board-shell" x="' + sx + '" y="' + sy + '" width="' + w + '" height="' + h + '" rx="12"/>';
      s += '<rect class="board-edge" x="' + (sx + 7) + '" y="' + (sy + 7) + '" width="' + (w - 14) + '" height="' + (h - 14) + '" rx="8"/>';
      // mounting holes
      [[sx + 16, sy + 16], [sx + w - 16, sy + 16], [sx + 16, sy + h - 16], [sx + w - 16, sy + h - 16]].forEach(function (p) {
        s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="5" fill="var(--lab-pcb-3)" stroke="var(--lab-pcb-edge)" stroke-width="1.1"/><circle cx="' + p[0] + '" cy="' + p[1] + '" r="2" fill="#0d120e"/>';
      });
      // USB on the left edge
      s += '<rect class="board-usb" x="' + (sx + 18) + '" y="' + (sy + h / 2 - 11) + '" width="44" height="22" rx="4"/>';
      s += '<rect class="board-usb-inner" x="' + (sx + 25) + '" y="' + (sy + h / 2 - 6) + '" width="30" height="8" rx="2"/>';
      s += '<text x="' + (sx + 40) + '" y="' + (sy + h / 2 + 30) + '" text-anchor="middle" class="board-silk-dim" font-family="monospace" font-size="7">USB</text>';
      // title
      s += '<text x="' + (sx + 108) + '" y="' + (sy + 34) + '" text-anchor="start" class="board-silk" font-size="13" font-weight="bold" font-family="monospace" letter-spacing="1">STM32F103C8T6</text>';
      s += '<text x="' + (sx + 108) + '" y="' + (sy + 51) + '" text-anchor="start" class="board-silk-dim" font-family="monospace" font-size="8">BLUE PILL · ON BREADBOARD · 72MHz</text>';
      // chip
      const chipW = 104, chipH = 82;
      const chipX = sx + w / 2 - chipW / 2, chipY = sy + 68;
      s += '<rect class="board-chip" x="' + chipX + '" y="' + chipY + '" width="' + chipW + '" height="' + chipH + '" rx="5"/>';
      s += '<rect class="board-chip-die" x="' + (chipX + 10) + '" y="' + (chipY + 10) + '" width="' + (chipW - 20) + '" height="' + (chipH - 20) + '" rx="3"/>';
      for (let k = 0; k < 6; k++) {
        s += '<line class="board-chip-pin" x1="' + (chipX - 6) + '" y1="' + (chipY + 10 + k * 12) + '" x2="' + chipX + '" y2="' + (chipY + 10 + k * 12) + '"/>';
        s += '<line class="board-chip-pin" x1="' + (chipX + chipW) + '" y1="' + (chipY + 10 + k * 12) + '" x2="' + (chipX + chipW + 6) + '" y2="' + (chipY + 10 + k * 12) + '"/>';
      }
      s += '<text x="' + (chipX + chipW / 2) + '" y="' + (chipY + 38) + '" text-anchor="middle" class="board-silk" font-family="monospace" font-size="9" font-weight="bold">STM32</text>';
      s += '<text x="' + (chipX + chipW / 2) + '" y="' + (chipY + 51) + '" text-anchor="middle" class="board-silk" font-family="monospace" font-size="8">F103C8T6</text>';
      s += '<text x="' + (chipX + chipW / 2) + '" y="' + (chipY + 66) + '" text-anchor="middle" class="board-silk-dim" font-family="monospace" font-size="6.5">ARM CORTEX-M3</text>';
      // a few silkscreen details
      s += '<rect x="' + (sx + 82) + '" y="' + (sy + 150) + '" width="56" height="16" rx="3" fill="var(--lab-pcb-3)" stroke="var(--lab-pcb-edge)"/>';
      s += '<text x="' + (sx + 110) + '" y="' + (sy + 162) + '" text-anchor="middle" class="board-silk-dim" font-family="monospace" font-size="6.5">BOOT0/1</text>';
      s += '<circle class="board-btn" cx="' + (sx + 62) + '" cy="' + (sy + 150) + '" r="9"/>';
      s += '<circle class="board-btn-top" cx="' + (sx + 62) + '" cy="' + (sy + 148) + '" r="5"/>';
      s += '<text x="' + (sx + 62) + '" y="' + (sy + 170) + '" text-anchor="middle" class="board-silk-dim" font-family="monospace" font-size="6.5">RESET</text>';
      // power / PC13 LEDs
      s += '<circle class="board-led-power" cx="' + (sx + w - 48) + '" cy="' + (sy + 84) + '" r="4"/>';
      s += '<text x="' + (sx + w - 38) + '" y="' + (sy + 87) + '" class="board-silk-dim" font-family="monospace" font-size="7">PWR</text>';
      s += '<circle class="board-led-pc13' + (pc13.on ? ' on' : '') + '" cx="' + (sx + w - 48) + '" cy="' + (sy + 106) + '" r="5"' + (pc13.on ? ' filter="url(#glowGold)"' : '') + '/>';
      s += '<text x="' + (sx + w - 38) + '" y="' + (sy + 109) + '" class="board-silk-dim" font-family="monospace" font-size="7">PC13</text>';
      s += '<text x="' + (sx + w / 2) + '" y="' + (sy + h - 10) + '" text-anchor="middle" class="board-silk-cyan" font-family="monospace" font-size="6.5" letter-spacing="1">HAL VIRTUAL BOARD · 横放插在面包板上</text>';
      // pins last so they sit above the body
      this.boardPins.forEach((p, i) => { s += this.renderBoardPin(p, connected, i % 14); });
      s += '</g>';
      return s;
    }

    renderBreadboard() {
      const bb = HAL.BREADBOARD;
      const x = bb.x, y = bb.y, w = bb.w, h = bb.h;
      let s = '<g class="breadboard" id="lab-breadboard">';
      s += '<rect class="bb-body" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="14"/>';
      s += '<rect class="bb-inner" x="' + (x + 8) + '" y="' + (y + 8) + '" width="' + (w - 16) + '" height="' + (h - 16) + '" rx="10"/>';
      s += '<text x="' + (x + 12) + '" y="' + (y - 10) + '" class="bb-title">BREADBOARD · 504 孔 · 36 × 10</text>';
      s += '<text x="' + (x + w - 12) + '" y="' + (y - 10) + '" text-anchor="end" class="bb-title" opacity=".75">上下半区同列相连 · 电源轨已接 3V3 / 5V / GND</text>';

      // column strips: subtle background behind each 5-hole group
      for (let col = 0; col < bb.cols; col++) {
        const cx = bb.colX(col);
        s += '<rect class="bb-strip-bg" x="' + (cx - 7) + '" y="' + (bb.rowsTop[0] - 9) + '" width="14" height="' + (bb.rowsTop[4] - bb.rowsTop[0] + 18) + '" rx="7"/>';
        s += '<rect class="bb-strip-bg" x="' + (cx - 7) + '" y="' + (bb.rowsBottom[0] - 9) + '" width="14" height="' + (bb.rowsBottom[4] - bb.rowsBottom[0] + 18) + '" rx="7"/>';
      }

      // center channel
      s += '<rect class="bb-channel" x="' + (x + 16) + '" y="' + bb.channelTop + '" width="' + (w - 32) + '" height="' + (bb.channelBottom - bb.channelTop) + '" rx="6"/>';
      s += '<line class="bb-channel-line" x1="' + (x + 22) + '" y1="' + ((bb.channelTop + bb.channelBottom) / 2) + '" x2="' + (x + w - 22) + '" y2="' + ((bb.channelTop + bb.channelBottom) / 2) + '"/>';

      // power rails
      bb.railRows.forEach((r) => {
        const isPower = r.rail !== 'GND';
        s += '<line class="bb-rail-line ' + (isPower ? 'bb-rail-red' : 'bb-rail-blue') + '" x1="' + (bb.colX(0) - 16) + '" y1="' + r.y + '" x2="' + (bb.colX(bb.cols - 1) + 16) + '" y2="' + r.y + '"/>';
        const label = r.rail === 'GND' ? 'GND' : '+' + r.rail;
        s += '<text x="' + (x + 12) + '" y="' + (r.y + 3.2) + '" class="bb-rail-label">' + label + '</text>';
      });
      for (let col = 0; col < bb.cols; col++) {
        const cx = bb.colX(col);
        bb.railRows.forEach((r) => {
          s += '<circle class="bb-hole bb-rail-hole" cx="' + cx + '" cy="' + r.y + '" r="2.2"/>';
        });
      }

      // tie-point holes
      for (let col = 0; col < bb.cols; col++) {
        const cx = bb.colX(col);
        for (let row = 0; row < bb.rowsTop.length; row++) {
          s += '<circle class="bb-hole' + (bb.holeVisible(col, 'top', row) ? '' : ' is-hidden') + '" cx="' + cx + '" cy="' + bb.rowsTop[row] + '" r="2.3"/>';
          s += '<circle class="bb-hole' + (bb.holeVisible(col, 'bottom', row) ? '' : ' is-hidden') + '" cx="' + cx + '" cy="' + bb.rowsBottom[row] + '" r="2.3"/>';
        }
      }

      // row letters
      const letters = ['A', 'B', 'C', 'D', 'E'];
      for (let row = 0; row < 5; row++) {
        s += '<text x="' + (x + 18) + '" y="' + (bb.rowsTop[row] + 3.4) + '" class="bb-row-label">' + letters[row] + '</text>';
        s += '<text x="' + (x + w - 18) + '" y="' + (bb.rowsTop[row] + 3.4) + '" text-anchor="end" class="bb-row-label">' + letters[row] + '</text>';
        s += '<text x="' + (x + 18) + '" y="' + (bb.rowsBottom[row] + 3.4) + '" class="bb-row-label">' + letters[row] + '</text>';
        s += '<text x="' + (x + w - 18) + '" y="' + (bb.rowsBottom[row] + 3.4) + '" text-anchor="end" class="bb-row-label">' + letters[row] + '</text>';
      }

      // column labels
      for (let col = 0; col < bb.cols; col += 5) {
        s += '<text x="' + bb.colX(col) + '" y="' + (bb.rowsTop[0] - 15) + '" text-anchor="middle" class="bb-col-label">' + col + '</text>';
      }

      // highlight plugged holes
      this.circuit.components.forEach((c) => {
        if (!c.plugged || !c.holes) return;
        Object.keys(c.holes).forEach((pid) => {
          const hp = c.holes[pid];
          s += '<circle class="bb-hole is-plug" cx="' + hp.x + '" cy="' + hp.y + '" r="4.2"/>';
        });
      });

      // transparent hit layer; components / MCU are rendered above it
      s += '<rect class="bb-hit" data-bb-hit="1" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="14"/>';
      s += '</g>';
      return s;
    }

    renderComponent(c) {
      const def = HAL.COMPONENT_DEFS[c.type];
      if (!def) return '';
      const sim = c.sim || {};
      const selected = this.selected && this.selected.type === 'component' && this.selected.id === c.id;
      let body = '';
      if (c.type === 'led') {
        const color = c.props.color || 'red';
        const map = { red: '#e05a50', green: '#4f9b5b', blue: '#4f86b0', yellow: '#d9a441' };
        const col = map[color] || map.red;
        const glow = 0.12 + (sim.brightness || 0) * 0.9;
        body += '<line x1="10" y1="41" x2="54" y2="41" stroke="var(--lab-comp-pin-label)" stroke-width="1.6"/>';
        body += '<line x1="88" y1="41" x2="132" y2="41" stroke="var(--lab-comp-pin-label)" stroke-width="1.6"/>';
        body += '<circle cx="71" cy="41" r="23" fill="' + col + '" opacity="' + (glow * 0.28).toFixed(2) + '" filter="url(#glowRed)"/>';
        body += '<circle class="comp-led-glass" cx="71" cy="41" r="15" fill="' + col + '" stroke="' + col + '" opacity="' + (0.22 + (sim.brightness || 0) * 0.78).toFixed(2) + '"/>';
        body += '<circle cx="66" cy="36" r="4" fill="rgba(255,255,255,.45)"/>';
        body += '<path d="M62 55 L80 55 M63 59 L79 59" stroke="var(--lab-comp-sub)" stroke-width="1.3"/>';
        body += '<text x="71" y="74" text-anchor="middle" class="comp-sub">' + Math.round((sim.brightness || 0) * 100) + '%</text>';
      } else if (c.type === 'button') {
        const pressed = !!c.props.pressed;
        body += '<line x1="10" y1="52" x2="43" y2="52" stroke="var(--lab-comp-pin-label)" stroke-width="1.6"/>';
        body += '<line x1="107" y1="52" x2="140" y2="52" stroke="var(--lab-comp-pin-label)" stroke-width="1.6"/>';
        body += '<rect x="43" y="34" width="64" height="36" rx="6" fill="var(--lab-comp-bg-2)" stroke="var(--lab-comp-border)"/>';
        body += '<g class="comp-button' + (pressed ? ' is-pressed' : '') + '" data-comp-interact="button" data-comp-id="' + c.id + '" style="cursor:pointer">';
        body += '<circle cx="75" cy="50" r="17" fill="var(--lab-comp-bg)" stroke="var(--lab-comp-border)" stroke-width="1.2"/>';
        body += '<circle class="comp-button-cap" cx="75" cy="48" r="12" fill="' + (pressed ? 'var(--primary)' : '#d8cfbf') + '" stroke="' + (pressed ? 'var(--primary-strong)' : 'var(--lab-comp-border)') + '" stroke-width="1.2"/>';
        body += '<text x="75" y="51" text-anchor="middle" class="comp-sub" fill="' + (pressed ? '#fffaf2' : 'var(--lab-comp-sub)') + '">' + (pressed ? 'DOWN' : 'PRESS') + '</text>';
        body += '</g>';
      } else if (c.type === 'pot') {
        const v = c.props.value || 0;
        body += '<text x="70" y="24" text-anchor="middle" class="comp-sub">' + Math.round(v * 100) + '% · ' + (v * 3.3).toFixed(2) + 'V</text>';
        body += '<rect x="24" y="44" width="92" height="14" rx="7" fill="var(--lab-comp-bg-2)" stroke="var(--lab-comp-border)"/>';
        body += '<g data-comp-interact="pot" data-comp-id="' + c.id + '" style="cursor:ew-resize">';
        body += '<rect x="24" y="38" width="92" height="28" fill="transparent"/>';
        body += '<circle class="comp-pot-knob" cx="' + (24 + 6 + v * 80) + '" cy="51" r="11" fill="var(--primary)" stroke="var(--primary-strong)" stroke-width="1.4"/>';
        body += '<line x1="' + (24 + 6 + v * 80) + '" y1="45" x2="' + (24 + 6 + v * 80) + '" y2="57" stroke="var(--primary-ink)" stroke-width="1.4"/>';
        body += '</g>';
        body += '<text x="24" y="80" class="comp-sub">0</text><text x="116" y="80" text-anchor="end" class="comp-sub">100%</text>';
      } else if (c.type === 'buzzer') {
        const on = !!sim.on;
        body += '<g class="comp-buzzer' + (on ? ' on' : '') + '">';
        body += '<circle class="comp-buzzer-body" cx="66" cy="43" r="24" fill="var(--lab-comp-bg-2)" stroke="' + (on ? 'var(--accent)' : 'var(--lab-comp-border)') + '" stroke-width="1.5"/>';
        body += '<circle cx="66" cy="43" r="7" fill="var(--lab-comp-bg)" stroke="var(--lab-comp-border)"/>';
        body += '<path class="comp-buzzer-wave" d="M98 30 Q106 43 98 56 M105 24 Q116 43 105 62"/>';
        body += '</g>';
        body += '<text x="66" y="76" text-anchor="middle" class="comp-sub">' + (on ? Math.round(sim.freq || 2000) + ' Hz' : '静音') + '</text>';
      } else if (c.type === 'servo') {
        const angle = sim.angle || 0;
        body += '<rect x="44" y="30" width="80" height="62" rx="6" fill="var(--lab-comp-bg-2)" stroke="var(--lab-comp-border)"/>';
        body += '<circle cx="86" cy="52" r="15" fill="var(--lab-comp-bg)" stroke="var(--lab-comp-border)"/>';
        body += '<g transform="rotate(' + angle + ' 86 52)">';
        body += '<line x1="86" y1="52" x2="132" y2="52" stroke="var(--primary)" stroke-width="3" stroke-linecap="round"/>';
        body += '<circle cx="132" cy="52" r="3.4" fill="var(--primary)"/>';
        body += '</g>';
        body += '<circle cx="86" cy="52" r="4" fill="var(--primary)"/>';
        body += '<text x="86" y="22" text-anchor="middle" class="comp-sub">' + angle.toFixed(0) + '° · ' + Math.round(sim.pulseUs || 0) + ' μs</text>';
      } else if (c.type === 'uart') {
        const conn = this.sim.uartConnections();
        body += '<rect x="36" y="22" width="148" height="66" rx="5" class="comp-uart-screen"/>';
        body += '<rect x="36" y="22" width="148" height="15" rx="5" class="comp-uart-header"/>';
        body += '<text x="44" y="33" class="comp-uart-text" font-size="8">USART1 · 115200 8N1</text>';
        let text = (c.sim && c.sim.lastText) || '';
        text = text.replace(/\r/g, '');
        const lines = text.split('\n').filter(Boolean).slice(-2);
        lines.forEach(function (ln, i) {
          body += '<text x="44" y="' + (52 + i * 13) + '" class="comp-uart-text">' + HAL.esc(ln.slice(0, 26)) + '</text>';
        });
        body += '<text x="44" y="100" class="comp-sub">' + (conn.tx ? 'RX=PA9' : 'RX 未连接') + ' · ' + (conn.rx ? 'TX=PA10' : 'TX 未连接') + '</text>';
        body += '<g data-comp-interact="uart" data-comp-id="' + c.id + '" style="cursor:pointer"><rect x="36" y="22" width="148" height="66" fill="transparent"/></g>';
      } else if (c.type === 'tb6612') {
        const enabled = !!sim.enabled;
        const pctA = Math.round(Math.abs(sim.speedA || 0) * 100);
        const pctB = Math.round(Math.abs(sim.speedB || 0) * 100);
        const dirText = (d) => d > 0 ? '正转' : d < 0 ? '反转' : '停止';
        body += '<rect class="comp-tb-board" x="6" y="26" width="' + (def.width - 12) + '" height="' + (def.height - 38) + '" rx="7"/>';
        body += '<rect class="comp-tb-chip" x="146" y="54" width="92" height="84" rx="4"/>';
        body += '<text x="192" y="88" text-anchor="middle" class="board-silk" font-family="monospace" font-size="10" font-weight="bold">TB6612FNG</text>';
        body += '<text x="192" y="103" text-anchor="middle" class="board-silk-dim" font-family="monospace" font-size="7">DUAL H-BRIDGE</text>';
        body += '<text x="192" y="122" text-anchor="middle" class="board-silk-dim" font-family="monospace" font-size="7">1.2A / 3.2A peak</text>';
        body += '<text x="18" y="46" class="board-silk" font-family="monospace" font-size="9">VM 5V · VCC 3.3V</text>';
        // screw terminals for the two motors
        ['AO1', 'AO2', 'BO1', 'BO2'].forEach((id, i) => {
          const ty = 34 + i * 38;
          body += '<rect class="comp-tb-term" x="' + (def.width - 62) + '" y="' + ty + '" width="54" height="30" rx="4"/>';
          body += '<circle class="comp-tb-screw" cx="' + (def.width - 46) + '" cy="' + (ty + 15) + '" r="7"/>';
          body += '<line x1="' + (def.width - 51) + '" y1="' + (ty + 15) + '" x2="' + (def.width - 41) + '" y2="' + (ty + 15) + '" stroke="#8d7d60" stroke-width="1.4"/>';
          body += '<text x="' + (def.width - 30) + '" y="' + (ty + 19) + '" text-anchor="middle" class="board-silk" font-family="monospace" font-size="8">' + id + '</text>';
        });
        body += '<text x="18" y="72" class="comp-sub">A 路：' + (enabled ? pctA + '% · ' + dirText(sim.dirA) : '未使能') + '</text>';
        body += '<text x="18" y="92" class="comp-sub">B 路：' + (enabled ? pctB + '% · ' + dirText(sim.dirB) : '未使能') + '</text>';
        body += '<circle class="' + (enabled ? 'comp-tb-led' : 'comp-encoder-led') + '" cx="18" cy="112" r="4"/>';
        body += '<text x="28" y="116" class="comp-sub">STBY ' + (enabled ? 'ON' : 'OFF') + '</text>';
        body += '<text x="18" y="' + (def.height - 36) + '" class="comp-sub">PWM 调速 · 方向由 AIN/BIN 决定</text>';
      } else if (c.type === 'motor') {
        const speed = sim.speed || 0;
        const dir = sim.direction || 0;
        const dur = speed > 0.02 ? Math.max(0.2, 1.5 - speed * 1.25) : 1.5;
        const rotateStyle = 'animation-duration:' + dur.toFixed(2) + 's;animation-direction:' + (dir < 0 ? 'reverse' : 'normal');
        body += '<rect class="comp-motor-body" x="12" y="42" width="112" height="64" rx="9"/>';
        body += '<rect class="comp-motor-gear" x="124" y="46" width="56" height="56" rx="7"/>';
        body += '<path d="M20 50h96M20 98h96" stroke="var(--lab-comp-border)" stroke-width="1" opacity=".6"/>';
        body += '<text x="68" y="30" text-anchor="middle" class="comp-sub">' + (speed > 0.02 ? Math.round(speed * 100) + '% · ' + (dir > 0 ? '正转' : '反转') : '停止') + '</text>';
        body += '<text x="68" y="120" text-anchor="middle" class="comp-sub">M+ / M- → TB6612</text>';
        body += '<g class="comp-motor-rotor' + (speed > 0.02 ? '' : ' is-stopped') + '" style="' + rotateStyle + '">';
        body += '<circle class="comp-motor-wheel" cx="196" cy="74" r="18"/>';
        body += '<path d="M196 58v32M180 74h32M184 62l24 24M208 62l-24 24" stroke="var(--lab-comp-bg)" stroke-width="2" opacity=".65"/>';
        body += '<circle cx="196" cy="74" r="4" fill="var(--lab-comp-bg)"/>';
        body += '</g>';
        body += '<circle cx="152" cy="74" r="3" fill="var(--lab-comp-pin)"/>';
        body += '<text x="68" y="' + (def.height - 14) + '" text-anchor="middle" class="comp-sub">' + Math.round(sim.rpm || 0) + ' rpm</text>';
      } else if (c.type === 'encoder') {
        const angle = sim.angle || 0;
        body += '<circle class="comp-encoder-body" cx="105" cy="76" r="48"/>';
        body += '<circle cx="105" cy="76" r="39" fill="none" stroke="var(--lab-comp-border)" stroke-width="1" opacity=".6"/>';
        body += '<g class="comp-encoder-knob" data-comp-interact="encoder" data-comp-id="' + c.id + '" style="cursor:grab">';
        body += '<circle cx="105" cy="76" r="31" fill="var(--lab-comp-bg-2)" stroke="var(--lab-comp-border)" stroke-width="1.4"/>';
        body += '<g transform="rotate(' + angle + ' 105 76)">';
        body += '<circle cx="105" cy="76" r="24" fill="#5b5549" stroke="#8b816d"/>';
        body += '<line class="comp-encoder-mark" x1="105" y1="76" x2="105" y2="53"/>';
        body += '<circle cx="105" cy="65" r="3" fill="var(--primary)"/>';
        body += '</g>';
        body += '</g>';
        body += '<circle cx="105" cy="76" r="7" fill="var(--lab-comp-bg)" stroke="var(--lab-comp-border)"/>';
        body += '<circle class="comp-encoder-led' + (sim.a ? ' on' : '') + '" cx="28" cy="58" r="5"/>';
        body += '<text x="38" y="61" class="comp-sub">A</text>';
        body += '<circle class="comp-encoder-led' + (sim.b ? ' on' : '') + '" cx="28" cy="82" r="5"/>';
        body += '<text x="38" y="85" class="comp-sub">B</text>';
        body += '<text x="176" y="50" text-anchor="middle" class="comp-sub">' + sim.angle + '°</text>';
        body += '<text x="176" y="66" text-anchor="middle" class="comp-sub">' + (sim.pressed ? '按下' : '松开') + '</text>';
        body += '<text x="105" y="' + (def.height - 16) + '" text-anchor="middle" class="comp-sub">旋转 / 按下可仿真</text>';
      }

      // breadboard leads for plugged pins
      let leads = '';
      if (c.plugged && c.holes) {
        def.pins.forEach((p) => {
          const h = c.holes[p.id];
          if (!h) return;
          const dx = h.x - (c.x + p.x);
          const dy = h.y - (c.y + p.y);
          leads += '<line class="bb-lead" x1="' + p.x + '" y1="' + p.y + '" x2="' + (p.x + dx) + '" y2="' + (p.y + dy) + '"/>';
        });
      }

      let pins = '';
      def.pins.forEach((p) => {
        const target = this.pendingWire && this.pendingWire.start.kind === 'comp' && this.pendingWire.start.id === c.id && this.pendingWire.start.pin === p.id;
        const linked = (c.plugged && c.holes && c.holes[p.id]) || this.circuit.wires.some(w =>
          (w.from.kind === 'comp' && w.from.id === c.id && w.from.pin === p.id) ||
          (w.to.kind === 'comp' && w.to.id === c.id && w.to.pin === p.id)
        );
        const lx = p.side === 'left' ? 9 : p.side === 'right' ? -9 : 0;
        const ly = p.side === 'bottom' ? 17 : p.side === 'top' ? -8 : 2.8;
        const anchor = p.side === 'left' ? 'start' : p.side === 'right' ? 'end' : 'middle';
        pins += '<g class="comp-pin' + (target ? ' is-target' : '') + (linked ? ' is-connected' : '') + '" data-pin-node data-kind="comp" data-id="' + c.id + '" data-pin="' + p.id + '" transform="translate(' + p.x + ',' + p.y + ')">' +
          '<title>' + HAL.attr(def.name + ' · ' + p.label) + '</title>' +
          '<circle class="cp-hit" r="12"/>' +
          '<circle class="cp-ring" r="4.6"/>' +
          '<circle class="cp-hole" r="1.6"/>' +
          '<text class="cp-label" x="' + lx + '" y="' + ly + '" text-anchor="' + anchor + '">' + HAL.esc(p.id) + '</text>' +
          '</g>';
      });

      return '<g class="comp-group' + (selected ? ' is-selected' : '') + (c.plugged ? ' is-plugged' : '') + '" data-comp-body data-comp-id="' + c.id + '" transform="translate(' + c.x + ',' + c.y + ')">' +
        '<title>' + HAL.attr(def.name + '（拖动移动，点击选中' + (c.plugged ? '；已插入面包板' : '') + '）') + '</title>' +
        '<rect class="comp-outline" x="0" y="0" width="' + def.width + '" height="' + def.height + '" rx="8"/>' +
        '<text class="comp-title" x="10" y="16">' + HAL.esc(def.name) + '</text>' +
        (def.width >= 160 ? '<text class="comp-sub" x="' + (def.width - 10) + '" y="16" text-anchor="end">' + HAL.esc(c.id) + '</text>' : '') +
        body + leads + pins +
        (selected ? '<g class="comp-del" data-action="delete-comp" transform="translate(' + (def.width - 4) + ',4)"><circle r="8"/><path d="M-2.5 -2.5 L2.5 2.5 M2.5 -2.5 L-2.5 2.5"/></g>' : '') +
        '</g>';
    }

    updateCanvasStatus() {
      const errors = this.report.filter(i => i.level === 'error').length;
      const warns = this.report.filter(i => i.level === 'warn').length;
      const wEl = this.$('#cs-wires');
      if (wEl) wEl.textContent = this.circuit.wires.length;
      const cEl = this.$('#cs-comps');
      if (cEl) cEl.textContent = this.circuit.components.length;
      const rEl = this.$('#cs-report');
      if (rEl) {
        rEl.className = 'cs-item ' + (errors ? 'err' : warns ? 'warn' : 'ok');
        rEl.innerHTML = HAL.icon(errors ? 'warning' : warns ? 'warning' : 'check-circle') + '<span>' + (errors ? errors + ' 个错误' : warns ? warns + ' 个警告' : '电路正常') + '</span>';
      }
      const sEl = this.$('#cs-speed');
      if (sEl) sEl.textContent = this.speed + '×';
    }

    updateClockUI() {
      const el = this.$('#cs-time');
      if (el) el.textContent = (this.vm && (this.running || this.vm.running) ? Math.floor(this.vm.now) : 0) + ' ms';
    }

    /* =====================================================
       toolbar / run
       ===================================================== */
    initToolbar() {
      this.$('#lab-run-btn').addEventListener('click', () => {
        if (this.running) this.stopSim();
        else this.runSim();
      });
      this.$('#lab-check-btn').addEventListener('click', () => this.openCircuitReport());
      this.$('#lab-sound-btn').addEventListener('click', () => this.toggleSound());
      this.root.querySelectorAll('[data-speed]').forEach((b) => {
        b.addEventListener('click', () => this.setSpeed(Number(b.dataset.speed)));
      });
      this.root.querySelectorAll('[data-canvas-action]').forEach((b) => {
        b.addEventListener('click', () => {
          if (b.dataset.canvasAction === 'clear-wires') this.clearWires();
          if (b.dataset.canvasAction === 'clear-all') this.clearAll();
          if (b.dataset.canvasAction === 'api') this.openApi();
          if (b.dataset.canvasAction === 'focus') this.toggleCanvasFocus(b);
          if (b.dataset.canvasAction === 'breadboard') this.toggleBreadboard(b);
          if (b.dataset.canvasAction === 'zoom-in') this.zoomBy(1.2);
          if (b.dataset.canvasAction === 'zoom-out') this.zoomBy(1 / 1.2);
          if (b.dataset.canvasAction === 'zoom-reset') this.resetZoom();
        });
      });
      this.$('#lab-api-btn').addEventListener('click', () => this.openApi());
      this.$('#lab-reset-code').addEventListener('click', () => this.resetCode());
      this.$('#lab-expand').addEventListener('click', () => this.toggleEditorFullscreen());
      this.$('#lab-fullscreen-backdrop').addEventListener('click', () => this.toggleEditorFullscreen(false));
      this.$('#lab-clear-serial').addEventListener('click', () => {
        this.clearSerial();
      });
    }

    setSpeed(speed) {
      this.speed = speed;
      if (this.vm) this.vm.setSpeed(speed);
      this.root.querySelectorAll('[data-speed]').forEach((b) => b.classList.toggle('is-active', Number(b.dataset.speed) === speed));
      const el = this.$('#cs-speed');
      if (el) el.textContent = speed + '×';
      this.saveSoon();
    }

    toggleCanvasFocus(btn) {
      const wb = this.$('.lab-workbench');
      if (!wb) return;
      const on = !wb.classList.contains('canvas-focus');
      wb.classList.toggle('canvas-focus', on);
      if (btn) {
        btn.innerHTML = HAL.icon(on ? 'shrink' : 'expand');
        btn.title = on ? '退出专注画布' : '专注画布（隐藏代码面板）';
        btn.classList.toggle('is-on', on);
      }
      HAL.toast(on ? '专注画布：再次点击可恢复代码面板' : '已恢复代码面板', 'info', 1800);
      window.dispatchEvent(new Event('resize'));
    }

    /* =====================================================
       breadboard mode
       ===================================================== */
    toggleBreadboard(btn) {
      const on = !this.breadboard.enabled;
      this.setBreadboard(on);
      HAL.toast(on
        ? '面包板已打开：MCU 横放在板上；把元件拖到面包板会自动插入，孔位按列连通。'
        : '面包板已收起，恢复竖放的开发板。',
        'info', 3200);
      if (btn) btn.blur();
    }

    setBreadboard(on) {
      this.breadboard.enabled = !!on;
      if (!this.circuit.breadboard) this.circuit.breadboard = this.breadboard;
      if (!this.breadboard.enabled) {
        const before = this.circuit.wires.length;
        this.circuit.wires = this.circuit.wires.filter(w =>
          w.from.kind !== 'hole' && w.to.kind !== 'hole' && w.from.kind !== 'rail' && w.to.kind !== 'rail'
        );
        const removed = before - this.circuit.wires.length;
        if (removed > 0) this.log('已移除 ' + removed + ' 根面包板跳线', 'info');
        if (this.selected && (this.selected.type === 'hole' || this.selected.type === 'rail')) this.selected = null;
      }
      this.layoutBoard();
      this.recomputeAllHoles();
      this.sim.invalidateNets();
      this.sim.updateDerived();
      this.syncBreadboardButton();
      this.scheduleCanvas();
      this.renderInspector();
      this.saveSoon();
    }

    syncBreadboardButton() {
      const btn = this.$('#lab-breadboard-btn');
      if (!btn) return;
      btn.classList.toggle('is-on', !!this.breadboard.enabled);
      btn.setAttribute('aria-pressed', this.breadboard.enabled ? 'true' : 'false');
    }

    recomputeAllHoles() {
      this.circuit.components.forEach((c) => {
        if (c.plugged) this.updateComponentPlug(c, false);
        else if (!this.breadboard.enabled) { c.plugged = false; c.holes = {}; }
      });
    }

    /* Snap a component onto visible breadboard holes and mark it plugged. */
    updateComponentPlug(c, snap) {
      if (!this.breadboard.enabled) { c.plugged = false; c.holes = {}; return false; }
      const def = HAL.COMPONENT_DEFS[c.type];
      const bb = HAL.BREADBOARD;
      if (!def) return false;
      const plugPins = def.pins.filter(p => !p.terminal);
      if (!plugPins.length) { c.plugged = false; c.holes = {}; return false; }

      let centerX = c.x + def.width / 2;
      let centerY = c.y + def.height / 2;
      const nearBoard = centerX > bb.x - 90 && centerX < bb.x + bb.w + 90 && centerY > bb.y - 110 && centerY < bb.y + bb.h + 90;
      if (!nearBoard) { c.plugged = false; c.holes = {}; return false; }

      if (snap) {
        const p0 = plugPins[0];
        const h0 = bb.nearestHole(c.x + p0.x, c.y + p0.y, { threshold: 60, visibleOnly: true, avoidRail: !!p0.avoidRail });
        if (h0) {
          c.x += h0.x - (c.x + p0.x);
          c.y += h0.y - (c.y + p0.y);
          c.x = HAL.clamp(Math.round(c.x), 20, 1240 - def.width - 20);
          c.y = HAL.clamp(Math.round(c.y), 30, 860 - def.height - 20);
          centerX = c.x + def.width / 2;
          centerY = c.y + def.height / 2;
        }
      }

      const holes = {};
      plugPins.forEach((p) => {
        const h = bb.nearestHole(c.x + p.x, c.y + p.y, { threshold: 26, visibleOnly: true, avoidRail: !!p.avoidRail || c.type === 'motor' });
        if (!h) return;
        holes[p.id] = h.kind === 'rail'
          ? { kind: 'rail', rail: h.rail, col: h.col, x: h.x, y: h.y }
          : { kind: 'hole', col: h.col, half: h.half, row: h.row, x: h.x, y: h.y };
      });
      const mapped = Object.keys(holes).length;
      const need = Math.max(2, Math.ceil(plugPins.length * 0.6));
      const inside = centerX > bb.x && centerX < bb.x + bb.w && centerY > bb.y && centerY < bb.y + bb.h;
      if (inside && mapped >= Math.min(need, plugPins.length) && mapped >= 2) {
        c.plugged = true;
        c.holes = holes;
        return true;
      }
      c.plugged = false;
      c.holes = {};
      return false;
    }

    toggleComponentPlug(c) {
      if (!this.breadboard.enabled) {
        HAL.toast('先点击画布顶部的「面包板」，再插入元件。', 'warn');
        return;
      }
      if (c.plugged) {
        c.plugged = false;
        c.holes = {};
        this.sim.invalidateNets();
        this.sim.updateDerived();
        this.scheduleCanvas();
        this.renderInspector();
        this.saveSoon();
        this.log('从面包板拔出：' + HAL.COMPONENT_DEFS[c.type].name, 'info');
        return;
      }
      const ok = this.updateComponentPlug(c, true);
      if (ok) {
        this.sim.invalidateNets();
        this.sim.updateDerived();
        this.scheduleCanvas();
        this.renderInspector();
        this.saveSoon();
        this.log('插入面包板：' + HAL.COMPONENT_DEFS[c.type].name + ' · ' + this.describePlug(c), 'ok');
      } else {
        HAL.toast('把元件拖到面包板的空孔区域，再点「插入面包板」。', 'warn');
      }
    }

    describePlug(c) {
      if (!c || !c.holes) return '未插入';
      const cols = [];
      const rails = [];
      Object.keys(c.holes).forEach((pid) => {
        const h = c.holes[pid];
        if (h.kind === 'rail') { if (rails.indexOf(h.rail) < 0) rails.push(h.rail); }
        else if (cols.indexOf(h.col) < 0) cols.push(h.col);
      });
      cols.sort((a, b) => a - b);
      let text = '';
      if (cols.length) text += '列 ' + cols[0] + (cols.length > 1 ? '～' + cols[cols.length - 1] : '');
      if (rails.length) text += (text ? ' · ' : '') + '电源轨 ' + rails.join('/');
      return text || '未插入';
    }

    holeFromPoint(x, y) {
      const h = HAL.BREADBOARD.nearestHole(x, y, { threshold: 19, visibleOnly: true });
      if (!h) return null;
      if (h.kind === 'rail') return { kind: 'rail', rail: h.rail, col: h.col, x: h.x, y: h.y };
      return { kind: 'hole', col: h.col, half: h.half, row: h.row, x: h.x, y: h.y };
    }

    openCircuitReport() {
      this.updateReport();
      const issues = this.report;
      const rows = issues.map(function (i) {
        const icon = i.level === 'error' ? 'warning' : i.level === 'warn' ? 'warning' : 'check-circle';
        return '<div class="report-line ' + i.level + '">' + HAL.icon(icon) + '<span>' + HAL.esc(i.text) + '</span></div>';
      }).join('');
      HAL.openModal({
        title: '电路检查',
        body: '<div class="circuit-report">' + (rows || '<div class="report-line ok">' + HAL.icon('check-circle') + '<span>没有发现明显问题。</span></div>') + '</div>',
        actions: [{ label: '关闭', variant: 'secondary' }]
      });
    }

    updateReport() {
      this.report = this.sim.validate();
      this.updateCanvasStatus();
    }

    runSim() {
      this.stopCurrent(false);
      this.updateReport();
      const errors = this.report.filter(i => i.level === 'error');
      if (errors.length) {
        this.switchConsole('messages');
        this.log('电路检查发现 ' + errors.length + ' 个错误，先修正后再运行。', 'err');
        this.openCircuitReport();
        return;
      }
      this.editor.clearError();
      this.clearSerial();
      this.switchConsole('serial');
      this.appendSerial('\n── 仿真开始 · ' + HAL.nowTime() + ' ──\n', 'sys');
      this.log('开始编译代码…', 'info');
      this.running = true;
      this.updateRunningUI();
      const token = ++this.runToken;
      const self = this;
      this.vm = new HAL.VM({
        sim: this.sim,
        code: this.code,
        speed: this.speed,
        onLog: function (msg, type) { if (token === self.runToken) self.log(msg, type); },
        onSerial: function (text, dir) { if (token === self.runToken && dir !== 'rx') self.appendSerial(text, 'tx'); },
        onError: function (err) { if (token === self.runToken) self.handleRunError(err); },
        onEnd: function () { if (token === self.runToken) self.handleRunEnd(); }
      });
      this.sim.reset();
      this.sim.vm = this.vm;
      this.sim.updateDerived();
      if (this.circuit.components.some(c => c.type === 'buzzer')) this.ensureAudio();
      try { HAL.store.markLabRun(this.templateId); } catch (e) { /* ignore */ }
      this.vm.run();
      if (this.running) this.log('仿真运行中（' + this.speed + '×）', 'ok');
      this.updateSpeedButtons();
    }

    stopCurrent(logIt) {
      this.runToken++;
      if (this.vm) {
        this.vm.stop();
        this.vm = null;
      }
      this.sim.vm = null;
      this.running = false;
      this.sim.powerOff();
      this.updateRunningUI();
      if (logIt) this.log('仿真已停止', 'info');
    }

    stopSim() {
      this.stopCurrent(true);
      this.appendSerial('\n── 仿真停止 ──\n', 'sys');
      this.editor.clearError();
    }

    handleRunError(err) {
      this.running = false;
      this.sim.powerOff();
      this.updateRunningUI();
      const line = err && err.line ? err.line : 0;
      const msg = err && err.message ? err.message : String(err);
      this.log('运行错误：' + msg + (line ? '（第 ' + line + ' 行）' : ''), 'err');
      this.logLineLink(line);
      this.switchConsole('messages');
      this.$('#lab-state-dot').className = 'dot err';
      this.$('#lab-state-text').textContent = '运行错误';
      if (line) {
        this.editor.setError(line);
        this.editor.goToLine(line);
      }
      HAL.toast(msg, 'error', 4500);
      this.appendSerial('\n[错误] ' + msg + (line ? '（第 ' + line + ' 行）' : '') + '\n', 'err');
    }

    handleRunEnd() {
      this.running = false;
      this.sim.powerOff();
      this.updateRunningUI();
      const line = this.$('#lab-state-text');
      if (line) line.textContent = '已停止';
      this.appendSerial('\n── 仿真结束 ──\n', 'sys');
      this.log('main() 返回，仿真结束', 'info');
      this.updateVarsPane();
    }

    updateRunningUI() {
      const btn = this.$('#lab-run-btn');
      const dot = this.$('#lab-state-dot');
      const text = this.$('#lab-state-text');
      if (!btn) return;
      btn.classList.toggle('is-running', this.running);
      btn.innerHTML = this.running ? HAL.icon('stop') + '<span>停止</span>' : HAL.icon('play') + '<span>运行</span>';
      if (dot) dot.className = 'dot' + (this.running ? ' on' : '');
      if (text) text.textContent = this.running ? '运行中' : '已停止';
      this.updateClockUI();
    }

    updateSpeedButtons() {
      const el = this.$('#cs-speed');
      if (el) el.textContent = this.speed + '×';
    }

    toggleEditorFullscreen(force) {
      const on = force == null ? !this.codePanel.classList.contains('fullscreen') : force;
      this.codePanel.classList.toggle('fullscreen', on);
      this.$('#lab-fullscreen-backdrop').classList.toggle('is-open', on);
      window.dispatchEvent(new Event('resize'));
      if (on) this.editor.focus();
    }

    /* =====================================================
       code editor
       ===================================================== */
    initEditor() {
      const self = this;
      this.editor = new HAL.CodeEditor(this.editorHost, {
        value: '',
        onChange: function (value) {
          self.code = value;
          const lineCount = value.split('\n').length;
          self.$('#lab-code-meta').textContent = lineCount + ' 行';
          self.saveSoon();
        },        onCursor: function (c) {
          self.$('#lab-cursor').textContent = 'Ln ' + c.line + ', Col ' + c.column;
        },
        onRun: function () { if (self.running) self.stopSim(); else self.runSim(); },
        onSave: function () { self.saveProject(); HAL.toast('工程已保存到本地', 'success'); }
      });
    }

    resetCode() {
      const t = HAL.LAB_TEMPLATES[this.templateId] || HAL.LAB_TEMPLATES['free'];
      HAL.confirm({ title: '恢复示例代码？', message: '当前 main.c 将被示例代码覆盖。电路不会改变。', confirmLabel: '恢复代码' }).then((ok) => {
        if (!ok) return;
        this.code = t.code;
        this.editor.setValue(t.code, true);
        this.updateEditorMeta();
        this.log('已恢复示例代码', 'info');
        this.saveSoon();
      });
    }

    updateEditorMeta() {
      const el = this.$('#lab-code-meta');
      if (el) el.textContent = (this.code ? this.code.split('\n').length : 0) + ' 行';
    }

    centerCanvasView() {
      if (!this.scroller || window.innerWidth > 760) return;
      requestAnimationFrame(() => {
        if (!this.scroller) return;
        const max = this.scroller.scrollWidth - this.scroller.clientWidth;
        if (max > 0) this.scroller.scrollLeft = max / 2;
      });
    }

    /* =====================================================
       console / serial
       ===================================================== */
    initConsole() {
      this.root.querySelectorAll('[data-pane]').forEach((tab) => {
        tab.addEventListener('click', () => this.switchConsole(tab.dataset.pane));
      });
      this.$('#lab-serial-send').addEventListener('click', () => this.sendSerial());
      this.$('#lab-serial-input').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); this.sendSerial(); }
      });
      this.messageEl.addEventListener('click', (e) => {
        const link = e.target.closest('[data-goto-line]');
        if (link) this.editor.goToLine(Number(link.dataset.gotoLine));
      });
      this.appendLog('HAL 工坊虚拟实验室已就绪。', 'ok');
      this.appendLog('提示：内置教学用 C 子集解释器；点击代码面板的 API 查看支持范围。', 'info');
    }

    switchConsole(pane) {
      this.consolePane = pane;
      this.root.querySelectorAll('[data-pane]').forEach(t => t.classList.toggle('is-active', t.dataset.pane === pane));
      this.root.querySelectorAll('[data-console-pane]').forEach(p => p.classList.toggle('is-active', p.dataset.consolePane === pane));
      if (pane === 'vars') this.updateVarsPane();
    }

    sendSerial() {
      const input = this.$('#lab-serial-input');
      if (!input) return;
      let text = input.value;
      if (!text) return;
      if (!this.running || !this.sim.vm) {
        HAL.toast('请先点击“运行”，再向虚拟串口发送数据。', 'warn');
        return;
      }
      if (!/[\r\n]$/.test(text)) text += '\n';
      if (!this.sim.feedSerial(text)) {
        HAL.toast('串口未连接：请确认 UART 终端的 TX 接到 PA10，并点击运行。', 'warn');
        return;
      }
      this.appendSerial('» ' + input.value + '\n', 'rx');
      input.value = '';
      this.switchConsole('serial');
    }

    appendSerial(text, kind) {
      if (!this.serialEl) return;
      text = String(text == null ? '' : text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
      if (!text) return;
      const cls = kind === 'rx' ? 'rx' : kind === 'err' ? 'err' : kind === 'sys' ? 'sys' : 'tx';
      this.serialChunks.push({ text: text, cls: cls });
      let total = this.serialChunks.reduce(function (n, c) { return n + c.text.length; }, 0);
      while (total > 24000 && this.serialChunks.length > 1) {
        total -= this.serialChunks.shift().text.length;
      }
      this.serialText = this.serialChunks.map(function (c) { return c.text; }).join('');
      this.serialEl.innerHTML = this.serialChunks.map(function (c) {
        return '<span class="sx-' + c.cls + '">' + HAL.esc(c.text) + '</span>';
      }).join('');
      this.serialEl.scrollTop = this.serialEl.scrollHeight;
    }

    clearSerial() {
      this.serialChunks = [];
      this.serialText = '';
      if (this.serialEl) this.serialEl.textContent = '';
    }

    log(message, type) {
      this.appendLog(message, type);
    }

    appendLog(message, type) {
      if (!this.messageEl) return;
      type = type || 'info';
      const tagMap = { info: 'info', ok: 'ok', success: 'ok', warn: 'warn', err: 'err', error: 'err' };
      const tag = tagMap[type] || 'info';
      const line = document.createElement('div');
      line.className = 'log-line';
      line.innerHTML = '<span class="log-time">' + HAL.nowTime() + '</span><span class="log-tag ' + tag + '">' + tag.toUpperCase() + '</span><span class="log-msg">' + HAL.esc(message) + '</span>';
      this.messageEl.appendChild(line);
      while (this.messageEl.children.length > 260) this.messageEl.removeChild(this.messageEl.firstChild);
      this.messageEl.scrollTop = this.messageEl.scrollHeight;
    }

    logLineLink(line) {
      if (!line) return;
      const el = document.createElement('div');
      el.className = 'log-line';
      el.innerHTML = '<span class="log-time">' + HAL.nowTime() + '</span><span class="log-tag err">LINE</span><span class="log-msg"><span class="line-link" data-goto-line="' + line + '">跳转到第 ' + line + ' 行查看错误</span></span>';
      this.messageEl.appendChild(el);
      this.messageEl.scrollTop = this.messageEl.scrollHeight;
    }

    updateVarsPane() {
      const host = this.$('#lab-vars-host');
      if (!host) return;
      if (!this.vm || !this.vm.globals) {
        host.innerHTML = '<div class="vars-empty">运行后，这里会显示全局变量。</div>';
        return;
      }
      const vars = this.vm.getVariables();
      if (!vars.length) {
        host.innerHTML = '<div class="vars-empty">当前没有可显示的顶层变量。</div>';
        return;
      }
      host.innerHTML = '<table class="vars-table"><thead><tr><th>名称</th><th>类型</th><th>值</th></tr></thead><tbody>' +
        vars.map(v => '<tr><td>' + HAL.esc(v.name) + '</td><td>' + HAL.esc(v.type) + '</td><td>' + HAL.esc(v.value) + '</td></tr>').join('') +
        '</tbody></table>';
    }

    appendMessageBadge() {
      const badge = this.$('#lab-msg-badge');
      if (!badge) return;
      let count = Number(badge.textContent || 0) + 1;
      badge.style.display = 'inline-block';
      badge.textContent = count;
    }

    /* =====================================================
       templates / storage
       ===================================================== */
    parseInitialQuery() {
      const hash = location.hash || '';
      const qIndex = hash.indexOf('?');
      if (qIndex < 0) return {};
      const params = new URLSearchParams(hash.slice(qIndex + 1));
      return { template: params.get('template') };
    }

    loadInitialState() {
      const q = this.parseInitialQuery();
      let injected = null;
      try {
        const raw = sessionStorage.getItem('hal-inject-code');
        if (raw) {
          injected = JSON.parse(raw);
          sessionStorage.removeItem('hal-inject-code');
        }
      } catch (e) { /* ignore */ }
      if (!injected && HAL._injectedCode) {
        injected = HAL._injectedCode;
        HAL._injectedCode = null;
      }
      if (q.template && HAL.LAB_TEMPLATES[q.template]) {
        this.loadTemplate(q.template, injected);
        return;
      }
      if (injected && HAL.LAB_TEMPLATES[injected.template]) {
        this.loadTemplate(injected.template, injected);
        return;
      }
      let saved = null;
      try {
        const raw = localStorage.getItem('hal-lab-project-v1');
        if (raw) saved = JSON.parse(raw);
      } catch (e) { /* ignore */ }
      if (saved && saved.templateId && HAL.LAB_TEMPLATES[saved.templateId] && saved.circuit && Array.isArray(saved.circuit.components)) {
        this.templateId = saved.templateId;
        const savedBB = saved.circuit.breadboard || {};
        this.breadboard = { enabled: !!savedBB.enabled };
        this.circuit = {
          components: saved.circuit.components.map(c => ({
            type: c.type, id: c.id, x: c.x, y: c.y,
            plugged: !!c.plugged, holes: {},
            props: Object.assign({}, c.props || {}), sim: {}
          })),
          wires: (saved.circuit.wires || []).map(w => ({ id: w.id, from: w.from, to: w.to })),
          breadboard: this.breadboard
        };
        this.layoutBoard();
        this.circuit.components.forEach((c) => {
          if (c.plugged) this.updateComponentPlug(c, false);
        });
        this.syncBreadboardButton();
        this.resetZoom();
        this.sim.invalidateNets();
        this.code = typeof saved.code === 'string' ? saved.code : (HAL.LAB_TEMPLATES[this.templateId].code);
        if (typeof saved.speed === 'number') this.speed = [1, 4, 16].includes(saved.speed) ? saved.speed : 4;
        this.editor.setValue(this.code, true);
        this.updateEditorMeta();
        this.setActiveExample(this.templateId);
        this.setSpeed(this.speed);
        this.sim.reset();
        this.sim.updateDerived(true);
        this.scheduleCanvas();
        this.updateReport();
        this.renderInspector();
        this.updateEditorMeta();
        this.centerCanvasView();
        this.log('已恢复上次的工程', 'info');
        return;
      }
      this.loadTemplate('led-blink', injected);
    }

    loadTemplate(id, injected) {
      const t = HAL.LAB_TEMPLATES[id];
      if (!t) return;
      this.stopCurrent(false);
      this.templateId = id;
      const built = t.build() || { components: [], wires: [] };
      this.circuit = {
        components: built.components || [],
        wires: built.wires || [],
        breadboard: built.breadboard || { enabled: false }
      };
      this.breadboard = this.circuit.breadboard;
      this.circuit.components.forEach(c => {
        c.sim = {};
        if (!c.holes) c.holes = {};
      });
      this.layoutBoard();
      this.circuit.components.forEach((c) => {
        if (c.plugged) this.updateComponentPlug(c, true);
      });
      this.code = injected && injected.code ? injected.code : t.code;
      this.selected = null;
      this.pendingWire = null;
      this.syncBreadboardButton();
      this.resetZoom();
      this.editor.setValue(this.code, true);
      this.updateEditorMeta();
      this.setActiveExample(id);
      this.templateSelect.value = id;
      this.sim.vm = null;
      this.sim.invalidateNets();
      this.sim.reset();
      this.sim.updateDerived(true);
      this.scheduleCanvas();
      this.renderInspector();
      this.updateReport();
      this.updateRunningUI();
      this.log('载入示例：' + t.name + '。' + t.tips, 'ok');
      if (injected) HAL.toast('已载入课程代码，可直接运行或修改', 'info');
      this.updateEditorMeta();
      this.centerCanvasView();
      this.saveSoon();
    }

    saveSoon() {
      clearTimeout(this._saveTimer);
      this._saveTimer = setTimeout(() => this.saveProject(), 600);
    }

    saveProject() {
      if (this._destroyed) return;
      try {
        const data = {
          templateId: this.templateId,
          code: this.code,
          speed: this.speed,
          circuit: {
            breadboard: { enabled: !!this.breadboard.enabled },
            components: this.circuit.components.map(c => ({
              type: c.type, id: c.id, x: c.x, y: c.y,
              plugged: !!c.plugged,
              props: c.props
            })),
            wires: this.circuit.wires.map(w => ({ id: w.id, from: w.from, to: w.to }))
          }
        };
        localStorage.setItem('hal-lab-project-v1', JSON.stringify(data));
      } catch (e) { /* ignore */ }
    }

    /* =====================================================
       API modal / sound
       ===================================================== */
    openApi() {
      const api = [
        ['系统', [
          ['HAL_Init()', '初始化 HAL；仿真中为空操作。'],
          ['HAL_Delay(ms)', '按虚拟时间阻塞等待，中断中禁止使用。'],
          ['HAL_GetTick()', '返回当前虚拟毫秒数。'],
          ['printf(fmt, ...)', '通过 USART1 输出格式化文本。']
        ]],
        ['GPIO', [
          ['HAL_GPIO_WritePin(port, pin, state)', 'port 如 GPIOA；pin 如 GPIO_PIN_0；state 0/1。'],
          ['HAL_GPIO_ReadPin(port, pin)', '读按钮或引脚电平，返回 0/1。'],
          ['HAL_GPIO_TogglePin(port, pin)', '翻转输出引脚。']
        ]],
        ['TIM / PWM', [
          ['HAL_TIM_Base_Start_IT(&htim2)', '启动更新中断；htim2 默认 1ms 周期。'],
          ['HAL_TIM_PWM_Start(&htim2, TIM_CHANNEL_1)', 'PA0 输出 1kHz PWM；htim3 默认 50Hz，对应 PA6。'],
          ['HAL_TIM_PWM_Start(&htim1, TIM_CHANNEL_1)', 'PA8 输出 1kHz PWM；TIM1_CH2 对应 PA9。'],
          ['__HAL_TIM_SET_COMPARE(&htim2, ch, value)', '设置 CCR，控制占空比或舵机脉宽。'],
          ['HAL_TIM_PeriodElapsedCallback(htim)', '用户实现；回调中只做轻量操作。']
        ]],
        ['UART', [
          ['HAL_UART_Transmit(&huart1, data, len, timeout)', '发送到虚拟串口终端。'],
          ['HAL_UART_Receive(&huart1, &ch, 1, timeout)', '轮询接收；等待时可以在终端输入。'],
          ['HAL_UART_Receive_IT(&huart1, &ch, 1)', '中断接收，完成后调用 RxCpltCallback。']
        ]],
        ['ADC', [
          ['HAL_ADC_Start(&hadc1)', '启动 ADC。'],
          ['HAL_ADC_PollForConversion(&hadc1, timeout)', '等待转换完成。'],
          ['HAL_ADC_GetValue(&hadc1)', '读取 0～4095，对应电位器 0～3.3V。']
        ]],
        ['面包板 / 电机 / 编码器', [
          ['面包板插装', '打开「面包板」后，把元件拖到板上即可自动插入；同一列的上半区（A-E）或下半区（F-J）内部相连，跨半区不连。'],
          ['电源轨', '顶层 + 接 3.3V、- 接 GND；底层 + 接 5V、- 接 GND。点击孔位可拉跳线。'],
          ['TB6612', 'STBY 接高使能；PWMA/PWMB 接 PWM；AIN1/AIN2、BIN1/BIN2 决定方向；AO1/AO2、BO1/BO2 接电机。VM 接 5V，VCC 接 3.3V，GND 共地。'],
          ['编码器 A/B/SW', 'A/B 是正交输出，可用 HAL_GPIO_ReadPin 读取；SW 按下为低。拖动画面上的旋钮或在检查器里转动。']
        ]]
      ];
      let body = '';
      api.forEach(function (group) {
        body += '<div class="api-cat">' + group[0] + '</div><div class="api-list">';
        group[1].forEach(function (item) {
          body += '<div class="api-item"><code>' + HAL.esc(item[0]) + '</code><p>' + HAL.esc(item[1]) + '</p></div>';
        });
        body += '</div>';
      });
      body += '<div class="api-cat">仿真约定</div><div class="api-list">' +
        '<div class="api-item"><code>htim2</code><p>PSC=71，ARR=999，更新中断 1ms，PWM 1kHz。</p></div>' +
        '<div class="api-item"><code>htim3</code><p>PSC=71，ARR=19999，50Hz，适合舵机（PA6/TIM3_CH1）。</p></div>' +
        '<div class="api-item"><code>htim1</code><p>PSC=71，ARR=999，PWM 1kHz；CH1=PA8，CH2=PA9（供 TB6612 使用）。</p></div>' +
        '<div class="api-item"><code>USART1</code><p>PA9=TX，PA10=RX，115200 8N1。</p></div>' +
        '<div class="api-item"><code>PC13</code><p>板载 LED，低电平点亮，无需接线。</p></div>' +
        '<div class="api-item" style="border-color:rgba(255,111,126,.25)"><code>暂不支持</code><p>I2C、SPI、RTC、DMA、低功耗模式的真实时序，以及 TB6612 的电流/再生制动细节。请在真实硬件或后续实验中验证。</p></div>' +
        '<div class="api-item"><code>语言范围</code><p>教学用 C 子集解释器：支持 main、变量、数组、if/for/while/switch、函数、基础运算和常用 HAL 调用；不支持指针运算、复杂结构体定义、完整 CMSIS 头文件或内联汇编。它不是 ARM 编译器。</p></div>' +
        '</div>';
      HAL.openModal({ title: '仿真 API 速查', wide: true, body: body, actions: [{ label: '知道了', variant: 'primary' }] });
    }

    ensureAudio() {
      if (!this.soundOn) return;
      if (!this.audioCtx) {
        try {
          this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        } catch (e) { return; }
      }
      if (this.audioCtx.state === 'suspended') this.audioCtx.resume();
    }

    toggleSound() {
      this.soundOn = !this.soundOn;
      const btn = this.$('#lab-sound-btn');
      btn.innerHTML = this.soundOn ? HAL.icon('volume') : HAL.icon('volume-x');
      btn.setAttribute('aria-label', this.soundOn ? '关闭声音' : '开启声音');
      btn.classList.toggle('is-on', this.soundOn);
      if (this.soundOn) {
        this.ensureAudio();
        HAL.toast('蜂鸣器声音已开启', 'info');
      } else {
        this.stopBuzzer();
      }
    }

    updateBuzzer() {
      if (!this.soundOn || !this.audioCtx) return;
      const buzzer = this.circuit.components.find(c => c.type === 'buzzer' && c.sim && c.sim.on);
      if (!buzzer) { this.stopBuzzer(); return; }
      if (!this.buzzerOsc) {
        try {
          this.buzzerOsc = this.audioCtx.createOscillator();
          this.buzzerGain = this.audioCtx.createGain();
          this.buzzerGain.gain.value = 0.025;
          this.buzzerOsc.type = 'square';
          this.buzzerOsc.connect(this.buzzerGain);
          this.buzzerGain.connect(this.audioCtx.destination);
          this.buzzerOsc.start();
        } catch (e) { this.stopBuzzer(); return; }
      }
      if (this.buzzerOsc) this.buzzerOsc.frequency.setTargetAtTime(buzzer.sim.freq || 2000, this.audioCtx.currentTime, 0.01);
    }

    stopBuzzer() {
      if (this.buzzerOsc) {
        try { this.buzzerOsc.stop(); } catch (e) { /* ignore */ }
        this.buzzerOsc = null;
        this.buzzerGain = null;
      }
    }

    /* =====================================================
       init / lifecycle
       ===================================================== */
    initSelection() {
      this.renderInspector();
    }

    bindGlobal() {
      const self = this;
      this._handlers.keydown = function (e) {
        const tag = (e.target.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) return;
        if (e.key === 'Delete' || e.key === 'Backspace') {
          if (self.selected) { e.preventDefault(); self.deleteSelection(); }
        }
        if (e.key === 'Escape') {
          self.cancelPending();
          self.selected = null;
          self.renderInspector();
          self.scheduleCanvas();
        }
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          if (self.running) self.stopSim(); else self.runSim();
        }
      };
      window.addEventListener('keydown', this._handlers.keydown);
    }

    startTicker() {
      const self = this;
      this._ticker = setInterval(function () {
        if (self._destroyed) return;
        self.updateClockUI();
        if (self.consolePane === 'vars' && self.running) self.updateVarsPane();
        if (self.soundOn) self.updateBuzzer();
        // update sim time and running vars approximately twice a second
      }, 250);
    }

    destroy() {
      this._destroyed = true;
      this.stopCurrent(false);
      clearInterval(this._ticker);
      clearTimeout(this._saveTimer);
      if (this._renderRAF) cancelAnimationFrame(this._renderRAF);
      this.stopBuzzer();
      if (this.audioCtx) { try { this.audioCtx.close(); } catch (e) { /* ignore */ } }
      this.saveProject();
      if (this.editor) this.editor.destroy();
      window.removeEventListener('pointermove', this._handlers.windowMove);
      window.removeEventListener('pointerup', this._handlers.windowUp);
      window.removeEventListener('keydown', this._handlers.keydown);
      if (this.scroller) this.scroller.removeEventListener('wheel', this._handlers.wheel);
      this.root.innerHTML = '';
      try { if (window.__halLab === this) delete window.__halLab; } catch (e) { /* ignore */ }
    }
  }

  HAL.LabPage = LabPage;
})();
