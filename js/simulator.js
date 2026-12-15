/* =========================================================
   HAL 工坊 · simulator.js
   虚拟 F103C8T6 板级电学模型（简化）
   ========================================================= */
(function () {
  'use strict';
  const HAL = window.HAL;

  /* =========================================================
     元件定义
     ========================================================= */
  const COMPONENT_DEFS = {
    led: {
      name: 'LED', short: 'LED', icon: 'led', width: 142, height: 82,
      desc: '发光二极管 + 内置限流电阻',
      pins: [
        { id: 'A', label: 'A 阳极', x: 10, y: 41, side: 'left' },
        { id: 'K', label: 'K 阴极', x: 132, y: 41, side: 'right' }
      ],
      required: ['A', 'K'],
      props: { color: 'red' },
      defaults: { color: 'red' }
    },
    button: {
      name: '按键', short: '按键', icon: 'button', width: 150, height: 100,
      desc: '轻触按键，默认接 GND / 内部上拉',
      pins: [
        { id: '1', label: '1', x: 10, y: 52, side: 'left' },
        { id: '2', label: '2', x: 140, y: 52, side: 'right' }
      ],
      required: ['1', '2'],
      props: { pressed: false, edge: 'falling' },
      defaults: { pressed: false, edge: 'falling' }
    },
    pot: {
      name: '电位器', short: '电位器', icon: 'pot', width: 140, height: 118,
      desc: '三端可调电阻，输出 0～3.3V',
      pins: [
        { id: 'VCC', label: 'VCC', x: 24, y: 108, side: 'bottom' },
        { id: 'OUT', label: 'OUT', x: 70, y: 108, side: 'bottom' },
        { id: 'GND', label: 'GND', x: 116, y: 108, side: 'bottom' }
      ],
      required: ['VCC', 'OUT', 'GND'],
      props: { value: 0.5 },
      defaults: { value: 0.5 }
    },
    buzzer: {
      name: '有源蜂鸣器', short: '蜂鸣器', icon: 'buzzer', width: 132, height: 104,
      desc: '高电平触发，仿真声音可选',
      pins: [
        { id: '+', label: '+', x: 32, y: 94, side: 'bottom' },
        { id: '-', label: '-', x: 100, y: 94, side: 'bottom' }
      ],
      required: ['+', '-'],
      props: {},
      defaults: {}
    },
    servo: {
      name: '舵机 SG90', short: '舵机', icon: 'servo', width: 158, height: 128,
      desc: '50Hz PWM，脉宽 0.5～2.5ms',
      pins: [
        { id: 'PWM', label: 'PWM', x: 39, y: 108, side: 'bottom' },
        { id: 'V+', label: 'V+', x: 79, y: 108, side: 'bottom' },
        { id: 'G', label: 'G', x: 119, y: 108, side: 'bottom' }
      ],
      required: ['PWM', 'V+', 'G'],
      props: { minAngle: 0, maxAngle: 180 },
      defaults: {}
    },
    uart: {
      name: 'UART 终端', short: 'UART', icon: 'uart', width: 194, height: 130,
      desc: '虚拟串口终端，TX/RX 交叉连接',
      pins: [
        { id: 'TX', label: 'TX', x: 40, y: 110, side: 'bottom' },
        { id: 'RX', label: 'RX', x: 97, y: 110, side: 'bottom' },
        { id: 'GND', label: 'GND', x: 154, y: 110, side: 'bottom' }
      ],
      required: ['TX', 'RX', 'GND'],
      props: {},
      defaults: {}
    },
    tb6612: {
      name: 'TB6612 电机驱动', short: 'TB6612', icon: 'tb6612', width: 370, height: 215,
      desc: '双路 H 桥：VM 5V、VCC 3.3V、STBY 使能；PWM + AIN/BIN 控制两台直流电机',
      pins: [
        { id: 'VM', label: 'VM', x: 30, y: 207, side: 'bottom' },
        { id: 'VCC', label: 'VCC', x: 60, y: 207, side: 'bottom' },
        { id: 'GND', label: 'GND', x: 90, y: 207, side: 'bottom' },
        { id: 'STBY', label: 'STBY', x: 120, y: 207, side: 'bottom' },
        { id: 'PWMA', label: 'PWMA', x: 150, y: 207, side: 'bottom' },
        { id: 'AIN1', label: 'AIN1', x: 180, y: 207, side: 'bottom' },
        { id: 'AIN2', label: 'AIN2', x: 210, y: 207, side: 'bottom' },
        { id: 'PWMB', label: 'PWMB', x: 240, y: 207, side: 'bottom' },
        { id: 'BIN1', label: 'BIN1', x: 270, y: 207, side: 'bottom' },
        { id: 'BIN2', label: 'BIN2', x: 300, y: 207, side: 'bottom' },
        { id: 'GND2', label: 'GND', x: 330, y: 207, side: 'bottom' },
        { id: 'AO1', label: 'AO1', x: 364, y: 48, side: 'right', terminal: true, motor: 'A' },
        { id: 'AO2', label: 'AO2', x: 364, y: 86, side: 'right', terminal: true, motor: 'A' },
        { id: 'BO1', label: 'BO1', x: 364, y: 124, side: 'right', terminal: true, motor: 'B' },
        { id: 'BO2', label: 'BO2', x: 364, y: 162, side: 'right', terminal: true, motor: 'B' }
      ],
      required: [],
      props: {},
      defaults: {}
    },
    motor: {
      name: '直流减速电机', short: '减速电机', icon: 'motor', width: 210, height: 140,
      desc: '3～6V 直流减速电机，两根线接 TB6612 的 AO1/AO2 或 BO1/BO2',
      pins: [
        { id: 'M+', label: 'M+', x: 90, y: 132, side: 'bottom', avoidRail: true },
        { id: 'M-', label: 'M-', x: 120, y: 132, side: 'bottom', avoidRail: true }
      ],
      required: ['M+', 'M-'],
      props: {},
      defaults: {}
    },
    encoder: {
      name: '旋转编码器', short: '编码器', icon: 'encoder', width: 210, height: 165,
      desc: 'EC11 型旋转编码器：A/B 正交输出 + 按下开关，可模拟转动',
      pins: [
        { id: 'VCC', label: 'VCC', x: 33, y: 157, side: 'bottom' },
        { id: 'GND', label: 'GND', x: 63, y: 157, side: 'bottom' },
        { id: 'A', label: 'A', x: 93, y: 157, side: 'bottom' },
        { id: 'B', label: 'B', x: 123, y: 157, side: 'bottom' },
        { id: 'SW', label: 'SW', x: 153, y: 157, side: 'bottom' }
      ],
      required: ['VCC', 'GND', 'A', 'B'],
      props: { steps: 0, pressed: false },
      defaults: { steps: 0, pressed: false }
    }
  };
  HAL.COMPONENT_DEFS = COMPONENT_DEFS;

  /* =========================================================
     面包板几何：36 列 × 上下半区 × 5 行 + 电源轨
     ========================================================= */
  const BREADBOARD = {
    x: 70, y: 400, w: 1110, h: 420,
    cols: 36, pitch: 30, colX0: 102,
    rowsTop: [468, 495, 522, 549, 576],
    rowsBottom: [664, 691, 718, 745, 772],
    channelTop: 595, channelBottom: 645,
    railTopPlus: 428, railTopMinus: 444,
    railBottomPlus: 786, railBottomMinus: 802,
    mcu: { x: 228, y: 522, w: 500, h: 223, col0: 6, cols: 14, topRow: 2, bottomRow: 3 },
    railMap: { topPlus: '3V3', topMinus: 'GND', bottomPlus: '5V', bottomMinus: 'GND' }
  };
  BREADBOARD.colX = function (col) { return BREADBOARD.colX0 + col * BREADBOARD.pitch; };
  BREADBOARD.holeY = function (half, row) {
    return half === 'top' ? BREADBOARD.rowsTop[row] : BREADBOARD.rowsBottom[row];
  };
  BREADBOARD.holeVisible = function (col, half, row) {
    const m = BREADBOARD.mcu;
    if (col < m.col0 || col >= m.col0 + m.cols) return true;
    // MCU 本体覆盖了 C～H 行，只在没有被遮住的 A/B 与 J 行留出插孔
    if (half === 'top') return row <= 1;
    return row >= 4;
  };
  BREADBOARD.railForY = function (y) {
    const d = 9;
    if (Math.abs(y - BREADBOARD.railTopPlus) <= d) return '3V3';
    if (Math.abs(y - BREADBOARD.railTopMinus) <= d) return 'GND';
    if (Math.abs(y - BREADBOARD.railBottomPlus) <= d) return '5V';
    if (Math.abs(y - BREADBOARD.railBottomMinus) <= d) return 'GND';
    return null;
  };
  BREADBOARD.railRows = [
    { rail: '3V3', y: BREADBOARD.railTopPlus },
    { rail: 'GND', y: BREADBOARD.railTopMinus },
    { rail: '5V', y: BREADBOARD.railBottomPlus },
    { rail: 'GND', y: BREADBOARD.railBottomMinus }
  ];
  BREADBOARD.nearestHole = function (x, y, options) {
    options = options || {};
    const threshold = options.threshold == null ? 26 : options.threshold;
    if (x < BREADBOARD.x + 4 || x > BREADBOARD.x + BREADBOARD.w - 4) return null;
    if (y < BREADBOARD.y + 4 || y > BREADBOARD.y + BREADBOARD.h - 4) return null;

    const rail = BREADBOARD.railForY(y);
    if (rail && !options.avoidRail) {
      const col = Math.max(0, Math.min(BREADBOARD.cols - 1, Math.round((x - BREADBOARD.colX0) / BREADBOARD.pitch)));
      return { kind: 'rail', rail: rail, col: col, x: BREADBOARD.colX(col), y: y };
    }

    const half = y < (BREADBOARD.channelTop + BREADBOARD.channelBottom) / 2 ? 'top' : 'bottom';
    const rows = half === 'top' ? BREADBOARD.rowsTop : BREADBOARD.rowsBottom;
    let best = null;
    for (let row = 0; row < rows.length; row++) {
      const hy = rows[row];
      const dist = Math.abs(hy - y);
      if (dist > threshold) continue;
      const col = Math.max(0, Math.min(BREADBOARD.cols - 1, Math.round((x - BREADBOARD.colX0) / BREADBOARD.pitch)));
      if (options.visibleOnly && !BREADBOARD.holeVisible(col, half, row)) continue;
      const hx = BREADBOARD.colX(col);
      const dx = Math.abs(hx - x);
      if (dx > threshold) continue;
      const score = dist + dx;
      if (!best || score < best.score) best = { kind: 'hole', col: col, half: half, row: row, x: hx, y: hy, score: score };
    }
    return best;
  };
  HAL.BREADBOARD = BREADBOARD;

  function isGroundName(pin) { return !!pin && pin.indexOf('GND') === 0; }
  function isPowerName(pin) { return pin === '3V3' || pin === '5V'; }
  function isGpioName(pin) { return /^P[ABC]\d+$/.test(pin || ''); }

  const ADC_PINS = new Set(['PA0', 'PA1', 'PA2', 'PA3', 'PA4', 'PA5', 'PA6', 'PA7', 'PB0', 'PB1']);
  const PWM_PINS = {
    PA0: 'TIM2_CH1', PA1: 'TIM2_CH2', PA2: 'TIM2_CH3', PA3: 'TIM2_CH4',
    PA6: 'TIM3_CH1', PA7: 'TIM3_CH2', PB0: 'TIM3_CH3', PB1: 'TIM3_CH4',
    PA8: 'TIM1_CH1', PA9: 'TIM1_CH2', PA10: 'TIM1_CH3'
  };
  const UART_TX_PIN = 'PA9';
  const UART_RX_PIN = 'PA10';
  HAL.BOARD_CAPS = { ADC_PINS: ADC_PINS, PWM_PINS: PWM_PINS, UART_TX_PIN: UART_TX_PIN, UART_RX_PIN: UART_RX_PIN };

  /* ---------- node identity ---------- */
  function nodeKey(node) {
    if (!node) return '';
    if (node.kind === 'board') return 'b:' + node.pin;
    if (node.kind === 'comp') return 'c:' + node.id + ':' + node.pin;
    if (node.kind === 'hole') return 'h:' + node.half + ':' + node.col;
    if (node.kind === 'rail') return 'r:' + node.rail;
    return '';
  }
  function sameNode(a, b) {
    if (!a || !b || a.kind !== b.kind) return false;
    if (a.kind === 'board') return a.pin === b.pin;
    if (a.kind === 'comp') return a.id === b.id && a.pin === b.pin;
    if (a.kind === 'hole') return a.col === b.col && a.half === b.half;
    if (a.kind === 'rail') return a.rail === b.rail;
    return false;
  }
  function otherEnd(wire, node) {
    if (sameNode(wire.from, node)) return wire.to;
    if (sameNode(wire.to, node)) return wire.from;
    return null;
  }
  function holeNode(hole) {
    return { kind: 'hole', col: hole.col, half: hole.half, row: hole.row, x: hole.x, y: hole.y };
  }
  function railNode(rail, x, y) {
    return { kind: 'rail', rail: rail, x: x, y: y };
  }

  /* =========================================================
     板级仿真
     ========================================================= */
  class BoardSimulator {
    constructor(options) {
      options = options || {};
      this.getCircuit = options.getCircuit || function () { return { components: [], wires: [] }; };
      this.onChange = options.onChange || function () {};
      this.onUart = options.onUart || function () {};
      this.vm = null;
      this._nets = null;
      this._netsDirty = true;
      this._tbBusy = false;
      this.reset();
    }

    reset() {
      this.outputPins = Object.create(null);
      this.pinPwm = Object.create(null);
      this.pc13 = null;
      this._lastGpio = Object.create(null);
      this.invalidateNets();
      this.updateDerived(true);
    }

    powerOff() {
      this.outputPins = Object.create(null);
      this.pinPwm = Object.create(null);
      this.updateDerived(true);
    }

    invalidateNets() {
      this._nets = null;
      this._netsDirty = true;
    }

    circuit() { return this.getCircuit(); }

    /* ---------- wire helpers ---------- */
    wires() { return this.circuit().wires || []; }
    components() { return this.circuit().components || []; }

    nodeBoardPin(node) {
      return node && node.kind === 'board' ? node.pin : null;
    }

    /* Build electrical nets from wires + breadboard strips + plugged pins. */
    ensureNets() {
      if (this._nets && !this._netsDirty) return this._nets;
      const parent = new Map();
      const keyNode = new Map();
      const add = (node) => {
        const k = nodeKey(node);
        if (!k) return '';
        if (!parent.has(k)) { parent.set(k, k); keyNode.set(k, node); }
        return k;
      };
      const find = (k) => {
        let root = k;
        while (parent.get(root) !== root) root = parent.get(root);
        while (parent.get(k) !== root) { const next = parent.get(k); parent.set(k, root); k = next; }
        return root;
      };
      const union = (a, b) => {
        const ka = add(a), kb = add(b);
        if (!ka || !kb) return;
        const ra = find(ka), rb = find(kb);
        if (ra !== rb) parent.set(ra, rb);
      };

      this.wires().forEach((w) => union(w.from, w.to));

      const bb = this.circuit().breadboard;
      if (bb && bb.enabled) {
        if (bb.pinMap) {
          Object.keys(bb.pinMap).forEach((pin) => {
            const h = bb.pinMap[pin];
            if (h) union({ kind: 'board', pin: pin }, { kind: 'hole', col: h.col, half: h.half });
          });
        }
        this.components().forEach((c) => {
          if (!c.holes) return;
          Object.keys(c.holes).forEach((pid) => {
            const h = c.holes[pid];
            if (!h) return;
            if (h.kind === 'rail') union({ kind: 'comp', id: c.id, pin: pid }, { kind: 'rail', rail: h.rail });
            else union({ kind: 'comp', id: c.id, pin: pid }, { kind: 'hole', col: h.col, half: h.half });
          });
        });
        union({ kind: 'rail', rail: '3V3' }, { kind: 'board', pin: '3V3' });
        union({ kind: 'rail', rail: '5V' }, { kind: 'board', pin: '5V' });
        union({ kind: 'rail', rail: 'GND' }, { kind: 'board', pin: 'GND' });
        union({ kind: 'rail', rail: 'GND' }, { kind: 'board', pin: 'GND2' });
      }

      const groups = new Map();
      parent.forEach((_, k) => {
        const root = find(k);
        if (!groups.has(root)) groups.set(root, []);
        groups.get(root).push(keyNode.get(k));
      });
      const index = new Map();
      groups.forEach((nodes) => {
        nodes.forEach((n) => index.set(nodeKey(n), nodes));
      });
      this._nets = { index: index, groups: Array.from(groups.values()) };
      this._netsDirty = false;
      return this._nets;
    }

    getPeer(node) {
      const peers = this.getPeers(node);
      return peers.length ? peers[0] : null;
    }

    getPeers(node) {
      const key = nodeKey(node);
      if (!key) return [];
      const nets = this.ensureNets();
      const group = nets.index.get(key);
      if (!group) {
        // no topological connection — fall back to a direct wire peer
        const wires = this.wires();
        for (let i = 0; i < wires.length; i++) {
          const peer = otherEnd(wires[i], node);
          if (peer) return [peer];
        }
        return [];
      }
      const out = [];
      group.forEach((n) => {
        if (nodeKey(n) === key) return;
        if (n.kind === 'board' || n.kind === 'comp') out.push(n);
      });
      return out;
    }

    component(id) {
      return this.components().find(function (c) { return c.id === id; });
    }

    compPin(id, pin) {
      return { kind: 'comp', id: id, pin: pin };
    }

    boardPin(pin) { return { kind: 'board', pin: pin }; }

    compPinConnected(id, pin) {
      return this.getPeers(this.compPin(id, pin)).length > 0;
    }

    boardPinConnected(pin) {
      return this.getPeers(this.boardPin(pin)).length > 0;
    }

    getConnectedBoardPin(compId, pinId) {
      const peers = this.getPeers(this.compPin(compId, pinId));
      for (let i = 0; i < peers.length; i++) if (peers[i].kind === 'board') return peers[i].pin;
      return null;
    }

    getConnectedComponent(compId, pinId) {
      const peers = this.getPeers(this.compPin(compId, pinId));
      for (let i = 0; i < peers.length; i++) if (peers[i].kind === 'comp') return peers[i];
      return null;
    }

    getConnection(pinName) {
      const peers = this.getPeers(this.boardPin(pinName));
      if (!peers.length) return null;
      const p = peers.find(n => n.kind === 'comp') || peers[0];
      if (p.kind === 'comp') {
        const c = this.component(p.id);
        return { component: c, pin: p.pin };
      }
      return null;
    }

    /* ---------- electrical levels ---------- */
    boardPinInfo(pin) {
      if (!pin) return { driven: false, level: 0, floating: true };
      if (isGroundName(pin)) return { driven: true, level: 0, kind: 'ground' };
      if (pin === '3V3') return { driven: true, level: 1, kind: 'power', voltage: 3.3 };
      if (pin === '5V') return { driven: true, level: 1, kind: 'power', voltage: 5 };
      if (this.pinPwm[pin]) {
        const p = this.pinPwm[pin];
        return { driven: true, level: p.duty, pwm: true, freq: p.freq, duty: p.duty, pulseUs: p.pulseUs, periodUs: p.periodUs, kind: 'pwm' };
      }
      if (Object.prototype.hasOwnProperty.call(this.outputPins, pin)) {
        return { driven: true, level: this.outputPins[pin] ? 1 : 0, kind: 'output', value: this.outputPins[pin] ? 1 : 0 };
      }
      if (!/^P[ABC]\d+$/.test(pin)) return { driven: false, level: 0, floating: true, kind: 'input' };
      return { driven: false, level: this.readPin('GPIO' + pin.slice(1, 2), Number(pin.slice(2))), floating: true, kind: 'input' };
    }

    pinInfo(pin) {
      if (!pin) return null;
      if (this.pinPwm[pin]) return this.pinPwm[pin];
      if (Object.prototype.hasOwnProperty.call(this.outputPins, pin)) return { value: this.outputPins[pin] ? 1 : 0 };
      return null;
    }

    /* An internal source, e.g. a TB6612 motor output pin. */
    componentSource(id, pin) {
      const c = this.component(id);
      if (!c || c.type !== 'tb6612') return null;
      if (pin !== 'AO1' && pin !== 'AO2' && pin !== 'BO1' && pin !== 'BO2') return null;
      if (this._tbBusy) return null;
      this._tbBusy = true;
      let st;
      try { st = this.tb6612State(c); } finally { this._tbBusy = false; }
      if (!st || !st.enabled) return null;
      return { driven: true, level: st.out[pin] || 0, kind: 'driver' };
    }

    netInfo(node, visited) {
      visited = visited || {};
      if (!node) return { driven: false, floating: true, level: 0 };
      const key = nodeKey(node);
      if (visited[key]) return { driven: false, floating: true, level: 0 };
      visited[key] = true;
      if (node.kind === 'board') return this.boardPinInfo(node.pin);
      if (node.kind === 'hole' || node.kind === 'rail') {
        const peers = this.getPeers(node);
        for (let i = 0; i < peers.length; i++) {
          if (peers[i].kind === 'board') return this.boardPinInfo(peers[i].pin);
        }
        for (let i = 0; i < peers.length; i++) {
          const info = this.netInfo(peers[i], visited);
          if (info.driven) return info;
        }
        return { driven: false, floating: true, level: 0 };
      }
      if (node.kind === 'comp') {
        const src = this.componentSource(node.id, node.pin);
        if (src) return src;
      }
      const peers = this.getPeers(node);
      if (!peers.length) return { driven: false, floating: true, level: 0 };
      // prefer a direct board connection
      for (let i = 0; i < peers.length; i++) {
        if (peers[i].kind === 'board') return this.boardPinInfo(peers[i].pin);
        if (peers[i].kind === 'comp') {
          const src = this.componentSource(peers[i].id, peers[i].pin);
          if (src) return src;
        }
      }
      for (let i = 0; i < peers.length; i++) {
        const info = this.netInfo(peers[i], visited);
        if (info.driven) return info;
      }
      return { driven: false, floating: true, level: 0 };
    }

    /* ---------- GPIO ---------- */
    writePin(port, bit, value) {
      const pin = (port || '').replace(/^GPIO/, 'P') + bit;
      if (!/^P[ABC]\d+$/.test(pin)) return;
      delete this.pinPwm[pin];
      this.outputPins[pin] = value ? 1 : 0;
      if (pin === 'PC13') this.pc13 = value ? 1 : 0;
      this.updateDerived();
    }

    readOutputPin(port, bit) {
      const pin = (port || '').replace(/^GPIO/, 'P') + bit;
      return this.outputPins[pin] || 0;
    }

    readPin(port, bit) {
      const pin = (port || '').replace(/^GPIO/, 'P') + bit;
      if (pin === 'PC13') return this.pc13 == null ? 1 : this.pc13;
      // output pin reads back its own level
      if (Object.prototype.hasOwnProperty.call(this.outputPins, pin) && !this.connectionIsButton(pin)) {
        return this.outputPins[pin];
      }
      const comps = this.components();
      for (let i = 0; i < comps.length; i++) {
        const c = comps[i];
        if (c.type !== 'button') continue;
        const pins = ['1', '2'];
        for (let k = 0; k < pins.length; k++) {
          if (this.getConnectedBoardPin(c.id, pins[k]) === pin) {
            const other = pins[1 - k];
            const otherInfo = this.netInfo(this.compPin(c.id, other));
            if (otherInfo.driven) {
              const pressed = !!c.props.pressed;
              if (otherInfo.level < 0.3) return pressed ? 0 : 1;
              if (otherInfo.level > 0.7) return pressed ? 1 : 0;
            }
            return c.props.pressed ? 0 : 1;
          }
        }
      }
      // Rotary encoder A/B/SW
      for (let i = 0; i < comps.length; i++) {
        const c = comps[i];
        if (c.type !== 'encoder') continue;
        const st = this.encoderState(c);
        const map = { A: st.a, B: st.b, SW: st.sw };
        const ids = Object.keys(map);
        for (let k = 0; k < ids.length; k++) {
          if (this.getConnectedBoardPin(c.id, ids[k]) === pin) return map[ids[k]];
        }
      }
      // A UART terminal TX line idles high
      const u = this.findUart();
      if (u && this.getConnectedBoardPin(u.id, 'TX') === pin) return 1;
      return 0;
    }

    connectionIsButton(pin) {
      const c = this.getConnection(pin);
      return !!(c && c.component && c.component.type === 'button');
    }

    setPwm(pin, info) {
      if (!pin) return;
      delete this.outputPins[pin];
      this.pinPwm[pin] = info;
      if (pin === 'PC13') this.pc13 = null;
      this.updateDerived();
    }

    clearPwm(pin) {
      if (!pin) return;
      delete this.pinPwm[pin];
      this.updateDerived();
    }

    hasPin(pin) {
      return this.boardPinConnected(pin);
    }

    /* ---------- component interaction ---------- */
    setButtonPressed(id, pressed) {
      const c = this.component(id);
      if (!c || c.type !== 'button') return;
      const was = !!c.props.pressed;
      c.props.pressed = !!pressed;
      if (was !== !!pressed) this.triggerButtonEdge(c, !!pressed);
      this.updateDerived();
    }

    triggerButtonEdge(button, pressed) {
      // determine the connected GPIO and the other-side reference
      let boardPin = this.getConnectedBoardPin(button.id, '1');
      let otherPin = '2';
      if (!boardPin) { boardPin = this.getConnectedBoardPin(button.id, '2'); otherPin = '1'; }
      if (!boardPin) return;
      const otherInfo = this.netInfo(this.compPin(button.id, otherPin));
      let edge;
      if (otherInfo.driven && otherInfo.level < 0.3) edge = pressed ? 'falling' : 'rising';
      else if (otherInfo.driven && otherInfo.level > 0.7) edge = pressed ? 'rising' : 'falling';
      else return;
      const cfg = button.props.edge || 'falling';
      const match = cfg === 'both' || cfg === edge;
      if (match && this.vm && this.vm.functions && this.vm.functions['HAL_GPIO_EXTI_Callback']) {
        try { this.vm.signalEXTI(boardPin); } catch (e) { /* vm likely stopped */ }
      }
    }

    setPotValue(id, value) {
      const c = this.component(id);
      if (!c || c.type !== 'pot') return;
      c.props.value = Math.max(0, Math.min(1, Number(value) || 0));
      this.updateDerived();
    }

    setEncoderSteps(id, steps) {
      const c = this.component(id);
      if (!c || c.type !== 'encoder') return;
      const raw = Number(steps);
      if (!isFinite(raw)) return;
      c.props.steps = Math.max(0, Math.min(80, Math.round(raw)));
      this.updateDerived();
    }

    nudgeEncoder(id, delta) {
      const c = this.component(id);
      if (!c || c.type !== 'encoder') return;
      this.setEncoderSteps(id, (Number(c.props.steps) || 0) + (Number(delta) || 0));
    }

    setEncoderPressed(id, pressed) {
      const c = this.component(id);
      if (!c || c.type !== 'encoder') return;
      c.props.pressed = !!pressed;
      this.updateDerived();
    }

    uartText(id, text) {
      const c = this.component(id);
      if (!c) return;
      c.sim = c.sim || {};
      c.sim.lastText = text;
    }

    findUart() {
      return this.components().find(function (c) { return c.type === 'uart'; }) || null;
    }

    uartConnections() {
      const u = this.findUart();
      if (!u) return { tx: false, rx: false, gnd: false, id: null };
      return {
        id: u.id,
        tx: this.getConnectedBoardPin(u.id, 'RX') === UART_TX_PIN,
        rx: this.getConnectedBoardPin(u.id, 'TX') === UART_RX_PIN,
        gnd: isGroundName(this.getConnectedBoardPin(u.id, 'GND'))
      };
    }

    uartTransmit(text) {
      const u = this.findUart();
      if (!u) return false;
      const conn = this.uartConnections();
      if (!conn.tx) return false;
      u.sim = u.sim || {};
      u.sim.lastText = (u.sim.lastText || '') + text;
      if (u.sim.lastText.length > 80) u.sim.lastText = u.sim.lastText.slice(-80);
      this.onUart(text, 'mcu');
      this.onChange();
      return true;
    }

    feedSerial(text) {
      const u = this.findUart();
      if (!u) return false;
      const conn = this.uartConnections();
      if (!conn.rx) return false;
      if (this.vm) this.vm.feedSerial(text);
      u.sim = u.sim || {};
      u.sim.lastInput = text;
      this.onUart(text, 'user');
      return true;
    }

    serialInputEnabled() {
      const conn = this.uartConnections();
      return conn.rx;
    }

    getAdcValue() {
      const comps = this.components();
      for (let i = 0; i < comps.length; i++) {
        const c = comps[i];
        if (c.type !== 'pot') continue;
        const board = this.getConnectedBoardPin(c.id, 'OUT');
        if (board && ADC_PINS.has(board)) {
          return Math.round((c.props.value || 0) * 4095);
        }
      }
      return null;
    }

    getAdcPinValue(pin) {
      const comps = this.components();
      for (let i = 0; i < comps.length; i++) {
        const c = comps[i];
        if (c.type !== 'pot') continue;
        if (this.getConnectedBoardPin(c.id, 'OUT') === pin) return Math.round((c.props.value || 0) * 4095);
      }
      return null;
    }

    /* ---------- derived states for visualization ---------- */
    ledState(c) {
      const a = this.netInfo(this.compPin(c.id, 'A'));
      const k = this.netInfo(this.compPin(c.id, 'K'));
      let brightness = 0;
      if (a.driven && k.driven) brightness = HAL.clamp(a.level - k.level, 0, 1);
      return { brightness: brightness, on: brightness > 0.02 };
    }

    buzzerState(c) {
      const p = this.netInfo(this.compPin(c.id, '+'));
      const n = this.netInfo(this.compPin(c.id, '-'));
      let v = 0;
      if (p.driven && n.driven) v = p.level - n.level;
      let freq = 0;
      if (p.pwm) freq = p.freq;
      else if (v > 0.5 && p.freq) freq = p.freq;
      else if (v > 0.5) freq = 2000;
      const on = v > 0.35;
      return { on: on, voltage: v, freq: on ? Math.max(40, Math.min(20000, freq || 2000)) : 0 };
    }

    servoState(c) {
      const p = this.netInfo(this.compPin(c.id, 'PWM'));
      const v = this.netInfo(this.compPin(c.id, 'V+'));
      const g = this.netInfo(this.compPin(c.id, 'G'));
      const pulseUs = p.pwm ? p.pulseUs : 0;
      let angle = 0;
      if (p.driven && pulseUs) angle = HAL.clamp((pulseUs - 500) / 2000 * 180, 0, 180);
      return {
        angle: angle,
        pulseUs: pulseUs,
        powered: !!(v.driven && g.driven && v.level > 0.3 && g.level < 0.3),
        pwm: !!p.pwm,
        freq: p.freq || 0
      };
    }

    tb6612State(c) {
      const level = (pin) => {
        const info = this.netInfo(this.compPin(c.id, pin));
        if (!info || !info.driven) return null;
        return info.level;
      };
      const duty = (pin) => {
        const info = this.netInfo(this.compPin(c.id, pin));
        if (!info || !info.driven) return 0;
        return info.pwm ? info.duty : info.level;
      };
      const vm = this.netInfo(this.compPin(c.id, 'VM'));
      const vcc = this.netInfo(this.compPin(c.id, 'VCC'));
      const gnd = this.netInfo(this.compPin(c.id, 'GND'));
      const gnd2 = this.netInfo(this.compPin(c.id, 'GND2'));
      const groundOk = (gnd.driven && gnd.level < 0.3) || (gnd2.driven && gnd2.level < 0.3);
      const powered = !!(vm.driven && vm.level > 0.25 && vcc.driven && vcc.level > 0.25 && groundOk);
      const stby = level('STBY');
      const enabled = !!(powered && stby != null && stby > 0.5);

      const dirOf = (a, b) => {
        const hiA = level(a), hiB = level(b);
        if (hiA == null || hiB == null) return 0;
        if (hiA > 0.5 && hiB <= 0.5) return 1;
        if (hiA <= 0.5 && hiB > 0.5) return -1;
        return 0;
      };
      const pwmA = Math.max(0, Math.min(1, duty('PWMA')));
      const pwmB = Math.max(0, Math.min(1, duty('PWMB')));
      const dirA = dirOf('AIN1', 'AIN2');
      const dirB = dirOf('BIN1', 'BIN2');

      const out = { AO1: 0, AO2: 0, BO1: 0, BO2: 0 };
      let speedA = 0, speedB = 0;
      if (enabled) {
        if (dirA > 0) { out.AO1 = pwmA; speedA = pwmA; }
        else if (dirA < 0) { out.AO2 = pwmA; speedA = -pwmA; }
        if (dirB > 0) { out.BO1 = pwmB; speedB = pwmB; }
        else if (dirB < 0) { out.BO2 = pwmB; speedB = -pwmB; }
      }
      return {
        powered: powered, enabled: enabled, out: out,
        dirA: dirA, dirB: dirB, speedA: speedA, speedB: speedB,
        pwmA: pwmA, pwmB: pwmB, stby: stby
      };
    }

    motorState(c) {
      const p = this.netInfo(this.compPin(c.id, 'M+'));
      const n = this.netInfo(this.compPin(c.id, 'M-'));
      let v = 0;
      if (p.driven && n.driven) v = p.level - n.level;
      else if (p.driven) v = p.level;
      else if (n.driven) v = -n.level;
      const speed = Math.min(1, Math.abs(v));
      return {
        voltage: v,
        speed: speed,
        percent: Math.round(speed * 100),
        direction: v > 0.02 ? 1 : v < -0.02 ? -1 : 0,
        rpm: Math.round(speed * 300),
        powered: !!(p.driven || n.driven)
      };
    }

    encoderState(c) {
      const steps = Math.max(0, Math.min(80, Math.round(Number(c.props.steps) || 0)));
      const phase = ((steps % 4) + 4) % 4;
      const a = (phase === 0 || phase === 1) ? 1 : 0;
      const b = (phase === 1 || phase === 2) ? 1 : 0;
      return {
        steps: steps,
        angle: steps * 12,
        a: a, b: b,
        sw: c.props.pressed ? 0 : 1,
        pressed: !!c.props.pressed
      };
    }

    updateDerived(silent) {
      const comps = this.components();
      // drivers first: motors read their outputs
      for (let i = 0; i < comps.length; i++) {
        const c = comps[i];
        if (c.type !== 'tb6612') continue;
        c.sim = c.sim || {};
        const st = this.tb6612State(c);
        c.sim.enabled = st.enabled;
        c.sim.powered = st.powered;
        c.sim.out = st.out;
        c.sim.dirA = st.dirA;
        c.sim.dirB = st.dirB;
        c.sim.speedA = st.speedA;
        c.sim.speedB = st.speedB;
        c.sim.pwmA = st.pwmA;
        c.sim.pwmB = st.pwmB;
        c.sim.stby = st.stby;
      }
      for (let i = 0; i < comps.length; i++) {
        const c = comps[i];
        c.sim = c.sim || {};
        if (c.type === 'led') {
          const s = this.ledState(c);
          c.sim.brightness = s.brightness;
          c.sim.on = s.on;
        } else if (c.type === 'buzzer') {
          const s = this.buzzerState(c);
          c.sim.on = s.on;
          c.sim.freq = s.freq;
          c.sim.voltage = s.voltage;
        } else if (c.type === 'servo') {
          const s = this.servoState(c);
          c.sim.angle = s.angle;
          c.sim.pulseUs = s.pulseUs;
          c.sim.powered = s.powered;
          c.sim.pwm = s.pwm;
          c.sim.freq = s.freq;
        } else if (c.type === 'button') {
          c.sim.pressed = !!c.props.pressed;
        } else if (c.type === 'pot') {
          c.sim.value = c.props.value;
          c.sim.voltage = c.props.value * 3.3;
        } else if (c.type === 'motor') {
          const s = this.motorState(c);
          c.sim.voltage = s.voltage;
          c.sim.speed = s.speed;
          c.sim.percent = s.percent;
          c.sim.direction = s.direction;
          c.sim.rpm = s.rpm;
          c.sim.powered = s.powered;
        } else if (c.type === 'encoder') {
          const s = this.encoderState(c);
          c.sim.steps = s.steps;
          c.sim.angle = s.angle;
          c.sim.a = s.a;
          c.sim.b = s.b;
          c.sim.sw = s.sw;
          c.sim.pressed = s.pressed;
        }
      }
      if (!silent) this.onChange();
    }

    pc13On() {
      if (this.pinPwm['PC13']) return { on: true, brightness: 1 - this.pinPwm['PC13'].duty };
      if (this.pc13 === 0) return { on: true, brightness: 1 };
      return { on: false, brightness: 0 };
    }

    wireIsActive(wire) {
      if (!wire) return false;
      const a = this.netInfo(wire.from);
      const b = this.netInfo(wire.to);
      return (a.driven && a.level > 0.08) || (b.driven && b.level > 0.08);
    }

    boardPinVisual(pin) {
      if (isGroundName(pin)) return { mode: 'gnd', active: false };
      if (pin === '3V3' || pin === '5V') return { mode: 'power', active: true };
      if (this.pinPwm[pin]) return { mode: 'pwm', active: true, duty: this.pinPwm[pin].duty, freq: this.pinPwm[pin].freq };
      if (Object.prototype.hasOwnProperty.call(this.outputPins, pin)) return { mode: 'out', active: !!this.outputPins[pin], value: this.outputPins[pin] };
      return { mode: 'in', active: false };
    }

    /* ---------- validation ---------- */
    validate() {
      const issues = [];
      const comps = this.components();
      const bb = this.circuit().breadboard;
      if (!comps.length) {
        issues.push({ level: 'warn', text: '画布上还没有元件。从左侧拖一个 LED 或按键进来开始。' });
      }
      if (!bb || !bb.enabled) {
        // direct power ↔ ground short
        this.wires().forEach(function (w) {
          const ps = [w.from, w.to].filter(n => n.kind === 'board').map(n => n.pin);
          if (ps.some(isGroundName) && ps.some(isPowerName)) {
            issues.push({ level: 'error', text: '电源与 GND 被直接短接。请删除这条连线。' });
          }
        });
      }

      // electrical net checks (also catches rail jumpers on the breadboard)
      const nets = this.ensureNets();
      const reported = {};
      nets.groups.forEach((nodes) => {
        const boardPins = nodes.filter(n => n.kind === 'board').map(n => n.pin);
        const powerPins = boardPins.filter(isPowerName);
        const groundPins = boardPins.filter(isGroundName);
        const gpioPins = boardPins.filter(isGpioName);
        const uniq = (arr) => Array.from(new Set(arr));
        const powers = uniq(powerPins), grounds = uniq(groundPins), gpios = uniq(gpioPins);
        if (powers.length && grounds.length) {
          const key = powers.join(',') + '|' + grounds.join(',');
          if (!reported[key]) {
            reported[key] = true;
            issues.push({ level: 'error', text: powers.join(' / ') + ' 与 ' + grounds.join(' / ') + ' 被连在同一个网络里，电源被短路了。' });
          }
        }
        if (powers.indexOf('3V3') >= 0 && powers.indexOf('5V') >= 0) {
          issues.push({ level: 'error', text: '3.3V 与 5V 被直接连在一起，请检查电源轨或连线。' });
        }
        if (gpios.length > 1) {
          issues.push({ level: 'error', text: gpios.join(' / ') + ' 两个 GPIO 被连在同一个网络里，输出会互相冲突。' });
        }
      });

      // breadboard plugged-pin conflicts
      const plugged = comps.filter(c => c.plugged && c.holes && Object.keys(c.holes).length);
      plugged.forEach((c) => {
        const seen = {};
        Object.keys(c.holes).forEach((pid) => {
          const h = c.holes[pid];
          const key = h.kind === 'rail' ? 'r:' + h.rail : 'h:' + h.half + ':' + h.col;
          if (seen[key]) {
            const def = COMPONENT_DEFS[c.type];
            const where = h.kind === 'rail' ? '电源轨 ' + h.rail : '同一列';
            issues.push({ level: 'error', text: (def ? def.name : c.type) + ' 的 ' + seen[key] + ' 与 ' + pid + ' 插在' + where + '，形成了短路。' });
          } else {
            seen[key] = pid;
          }
        });
      });

      comps.forEach(function (c) {
        const def = COMPONENT_DEFS[c.type];
        if (!def) return;
        const generic = def.pins.length <= 6;
        if (generic) {
          def.pins.forEach(function (p) {
            if (p.optional) return;
            if (!this.compPinConnected(c.id, p.id)) {
              issues.push({ level: 'warn', text: def.name + ' 的 ' + p.label + ' 还没有接线。' });
            }
          }, this);
        }
        if (c.type === 'led') {
          const a = this.getConnectedBoardPin(c.id, 'A');
          const k = this.getConnectedBoardPin(c.id, 'K');
          const isGpio = p => !!p && isGpioName(p);
          if (a && k) {
            const valid = (isGpio(a) || isGpio(k)) && !(isPowerName(a) && isGroundName(k)) && !(isGroundName(a) && isPowerName(k));
            if (!valid) issues.push({ level: 'warn', text: 'LED 的回流路径不完整：请让一端接 GPIO，另一端接 GND（或按低电平点亮接 3.3V）。' });
          }
        }
        if (c.type === 'button') {
          const b1 = this.getConnectedBoardPin(c.id, '1');
          const b2 = this.getConnectedBoardPin(c.id, '2');
          if (!b1 && !b2) issues.push({ level: 'warn', text: '按键没有接到 GPIO。' });
          const gpio = b1 || b2;
          if (gpio && !isGpioName(gpio)) issues.push({ level: 'error', text: '按键应接到一个 GPIO，而不是 ' + gpio + '。' });
          const otherId = b1 ? '2' : '1';
          const otherInfo = this.netInfo(this.compPin(c.id, otherId));
          if (!otherInfo.driven) issues.push({ level: 'warn', text: '按键另一端没有接 GND 或 3.3V，读取值不确定。' });
        }
        if (c.type === 'pot') {
          const out = this.getConnectedBoardPin(c.id, 'OUT');
          const vcc = this.getConnectedBoardPin(c.id, 'VCC');
          const gnd = this.getConnectedBoardPin(c.id, 'GND');
          if (out && !ADC_PINS.has(out)) issues.push({ level: 'error', text: out + ' 不支持 ADC，请把电位器 OUT 接到 PA0～PA7 或 PB0/PB1。' });
          if (vcc && vcc !== '3V3') issues.push({ level: 'warn', text: '电位器 VCC 建议接 3.3V，当前接的是 ' + vcc + '。' });
          if (gnd && !isGroundName(gnd)) issues.push({ level: 'warn', text: '电位器 GND 应接 GND。' });
        }
        if (c.type === 'servo') {
          const pwmPin = this.getConnectedBoardPin(c.id, 'PWM');
          const v = this.getConnectedBoardPin(c.id, 'V+');
          const g = this.getConnectedBoardPin(c.id, 'G');
          if (pwmPin && !PWM_PINS[pwmPin]) issues.push({ level: 'error', text: pwmPin + ' 不是可用的 PWM 引脚。建议 PA6（TIM3_CH1）。' });
          if (v && v !== '5V') issues.push({ level: 'warn', text: '舵机电源建议接 5V，当前接的是 ' + v + '。' });
          if (g && !isGroundName(g)) issues.push({ level: 'error', text: '舵机 GND 必须接 GND。' });
        }
        if (c.type === 'uart') {
          const conn = this.uartConnections();
          if (c.id === conn.id) {
            if (!conn.tx) issues.push({ level: 'error', text: 'UART 终端的 RX 应接 MCU 的 PA9（USART1_TX 发送）。' });
            if (!conn.rx) issues.push({ level: 'error', text: 'UART 终端的 TX 应接 MCU 的 PA10（USART1_RX 接收）。' });
            if (!conn.gnd) issues.push({ level: 'warn', text: 'UART 终端 GND 建议与板子共地。' });
          }
        }
        if (c.type === 'tb6612') {
          const vm = this.getConnectedBoardPin(c.id, 'VM');
          const vcc = this.getConnectedBoardPin(c.id, 'VCC');
          const gnd = this.getConnectedBoardPin(c.id, 'GND') || this.getConnectedBoardPin(c.id, 'GND2');
          const stby = this.getConnectedBoardPin(c.id, 'STBY');
          if (!vm || vm !== '5V') issues.push({ level: 'warn', text: 'TB6612 的 VM 接 5V（电机电源），当前：' + (vm || '未连接') + '。' });
          if (!vcc || vcc !== '3V3') issues.push({ level: 'warn', text: 'TB6612 的 VCC 接 3.3V（逻辑电源），当前：' + (vcc || '未连接') + '。' });
          if (!gnd || !isGroundName(gnd)) issues.push({ level: 'warn', text: 'TB6612 的 GND 必须与板子共地。' });
          if (!stby) issues.push({ level: 'warn', text: 'TB6612 的 STBY 未连接，驱动默认关闭；请接 3.3V 使能。' });
          ['PWMA', 'PWMB'].forEach((pid) => {
            const p = this.getConnectedBoardPin(c.id, pid);
            if (p && !PWM_PINS[p]) issues.push({ level: 'warn', text: 'TB6612 ' + pid + ' 建议接 PWM 引脚，当前 ' + p + ' 只能做开关控制。' });
          });
          ['AIN1', 'AIN2', 'BIN1', 'BIN2'].forEach((pid) => {
            const p = this.getConnectedBoardPin(c.id, pid);
            if (p && !isGpioName(p)) issues.push({ level: 'warn', text: 'TB6612 ' + pid + ' 应接普通 GPIO，当前 ' + p + '。' });
          });
          const ao1 = this.getConnectedComponent(c.id, 'AO1');
          const ao2 = this.getConnectedComponent(c.id, 'AO2');
          const bo1 = this.getConnectedComponent(c.id, 'BO1');
          const bo2 = this.getConnectedComponent(c.id, 'BO2');
          if (!ao1 && !ao2) issues.push({ level: 'warn', text: 'TB6612 的 A 路输出 AO1/AO2 还没有接电机。' });
          if (!bo1 && !bo2) issues.push({ level: 'info', text: 'TB6612 的 B 路输出 BO1/BO2 空着；只驱动一台电机可以忽略。' });
        }
        if (c.type === 'motor') {
          const p = this.getConnectedComponent(c.id, 'M+');
          const n = this.getConnectedComponent(c.id, 'M-');
          const driver = (p && (p.id || '').indexOf('tb') >= 0) || (n && (n.id || '').indexOf('tb') >= 0);
          if (!p && !n) issues.push({ level: 'warn', text: '电机 M+/M- 还没有接到 TB6612 的输出端。' });
          else if (!driver) issues.push({ level: 'warn', text: '电机通常接 TB6612 的 AO1/AO2（或 BO1/BO2）。' });
        }
        if (c.type === 'encoder') {
          const vcc = this.getConnectedBoardPin(c.id, 'VCC');
          const gnd = this.getConnectedBoardPin(c.id, 'GND');
          const a = this.getConnectedBoardPin(c.id, 'A');
          const b = this.getConnectedBoardPin(c.id, 'B');
          if (vcc && vcc !== '3V3') issues.push({ level: 'warn', text: '编码器 VCC 建议接 3.3V，当前接的是 ' + vcc + '。' });
          if (gnd && !isGroundName(gnd)) issues.push({ level: 'warn', text: '编码器 GND 应接 GND。' });
          if (a && !isGpioName(a)) issues.push({ level: 'warn', text: '编码器 A 相应接 GPIO。' });
          if (b && !isGpioName(b)) issues.push({ level: 'warn', text: '编码器 B 相应接 GPIO。' });
          if (!a || !b) issues.push({ level: 'warn', text: '编码器 A/B 两相都接上才能判断方向。' });
        }
      }, this);

      // EXTI line conflicts
      const exti = {};
      comps.filter(c => c.type === 'button').forEach(function (btn) {
        const pin = this.getConnectedBoardPin(btn.id, '1') || this.getConnectedBoardPin(btn.id, '2');
        if (pin) {
          if (exti[pin]) issues.push({ level: 'warn', text: '多个按键连接到同一个 GPIO。' });
          exti[pin] = true;
        }
      }, this);

      if (comps.length && !issues.some(i => i.level === 'error')) {
        issues.push({ level: 'ok', text: '电路检查通过，可以运行仿真。' });
      }
      return issues;
    }
  }

  HAL.BoardSimulator = BoardSimulator;
  HAL.SIM_HELPERS = {
    nodeKey: nodeKey,
    sameNode: sameNode,
    holeNode: holeNode,
    railNode: railNode,
    ADC_PINS: ADC_PINS,
    PWM_PINS: PWM_PINS,
    UART_TX_PIN: UART_TX_PIN,
    UART_RX_PIN: UART_RX_PIN,
    isGroundName: isGroundName
  };
})();
