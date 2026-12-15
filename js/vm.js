/* =========================================================
   HAL 工坊 · vm.js
   受限 C 子集的运行时 + HAL 外设仿真
   ========================================================= */
(function () {
  'use strict';
  const HAL = window.HAL;
  const CError = HAL.CError;

  const STOP = { __stop: true };

  class Env {
    constructor(parent) { this.parent = parent || null; this.vars = new Map(); }
    define(name, cell) { this.vars.set(name, cell); return cell; }
    lookupCell(name) {
      let e = this;
      while (e) {
        if (e.vars.has(name)) return e.vars.get(name);
        e = e.parent;
      }
      return null;
    }
    has(name) { return !!this.lookupCell(name); }
  }

  function isRef(v) { return v && typeof v === 'object' && v.__ref === true; }
  function unwrap(v) {
    if (isRef(v)) return v.get();
    return v;
  }
  function truthy(v) {
    v = unwrap(v);
    if (Array.isArray(v)) return v.length > 0;
    if (typeof v === 'string') return v.length > 0;
    return !!v;
  }
  function toInt(v) {
    v = unwrap(v);
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (typeof v === 'string') return v.length ? v.charCodeAt(0) : 0;
    const n = Number(v);
    return isFinite(n) ? Math.trunc(n) : 0;
  }
  function toNum(v) {
    v = unwrap(v);
    if (typeof v === 'string') return v.length ? v.charCodeAt(0) : 0;
    const n = Number(v);
    return isFinite(n) ? n : 0;
  }
  function toStr(v) {
    v = unwrap(v);
    if (v == null) return '';
    if (typeof v === 'string') return v;
    if (Array.isArray(v)) {
      let s = '';
      for (let i = 0; i < v.length; i++) { const c = toInt(v[i]); if (c === 0) break; s += String.fromCharCode(c & 0xff); }
      return s;
    }
    if (isRef(v)) return toStr(v.get());
    return String(v);
  }

  class VM {
    constructor(options) {
      options = options || {};
      this.sim = options.sim || null;
      this.onLog = options.onLog || function () {};
      this.onError = options.onError || function () {};
      this.onEnd = options.onEnd || function () {};
      this.onTick = options.onTick || function () {};
      this.onSerial = options.onSerial || function () {};
      this.speed = options.speed || 1;
      this.code = options.code || '';
      this.parsed = null;
      this.functions = Object.create(null);
      this.globals = new Env(null);
      this.running = false;
      this.stopped = false;
      this.paused = false;
      this.depth = 0;
      this.stepCount = 0;
      this.currentLine = 0;
      this.frames = [];
      this.outputPins = Object.create(null);
      this.timers = Object.create(null);
      this.pendingEvents = [];
      this.uartRx = [];
      this.uartIt = null;
      this.uartTxCallbacks = [];
      this.adcStarted = false;
      this.warned = Object.create(null);
      this.now = 0;
      this.lastWall = this.wallNow();
      this.lastSync = this.lastWall;
      this.lastYield = this.lastWall;
      this._dispatching = false;
      this._timerFires = 0;
      this._serialConnected = false;
      this._hasMain = false;
      this.inInterrupt = false;
      this.initBuiltins();
    }

    wallNow() {
      return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    }

    log(message, type) {
      this.onLog(String(message), type || 'info');
    }

    warnOnce(key, message) {
      if (this.warned[key]) return;
      this.warned[key] = true;
      this.log(message, 'warn');
    }

    setSpeed(speed) {
      this.speed = Math.max(0.1, Number(speed) || 1);
      this.lastWall = this.wallNow();
      this.lastSync = this.lastWall;
    }

    load(code) {
      this.code = code;
      this.parsed = HAL.CParser.parse(code);
      this.functions = Object.create(null);
      const program = this.parsed.program;
      for (let i = 0; i < program.length; i++) {
        const node = program[i];
        if (node.k === 'function') {
          if (this.functions[node.name]) this.warnOnce('dupfn-' + node.name, '重复定义函数 ' + node.name + '，使用后者');
          this.functions[node.name] = node;
        }
      }
      this._hasMain = !!this.functions['main'];
      return this.parsed;
    }

    /* ---------------- runtime setup ---------------- */
    defineConst(name, value) {
      this.globals.define(name, { name: name, value: value, type: null, internal: true, constant: true });
    }
    defineInternalHandle(name, value) {
      this.globals.define(name, { name: name, value: value, type: { kind: 'object', name: 'handle' }, internal: true });
    }

    seedConstants() {
      const ports = ['GPIOA', 'GPIOB', 'GPIOC'];
      ports.forEach(function (p) { this.defineConst(p, p); }, this);
      for (let i = 0; i < 16; i++) this.defineConst('GPIO_PIN_' + i, 1 << i);
      this.defineConst('GPIO_PIN_SET', 1);
      this.defineConst('GPIO_PIN_RESET', 0);
      this.defineConst('GPIO_MODE_INPUT', 0x00);
      this.defineConst('GPIO_MODE_OUTPUT_PP', 0x01);
      this.defineConst('GPIO_MODE_OUTPUT_OD', 0x11);
      this.defineConst('GPIO_MODE_AF_PP', 0x02);
      this.defineConst('GPIO_MODE_AF_OD', 0x12);
      this.defineConst('GPIO_MODE_ANALOG', 0x03);
      this.defineConst('GPIO_MODE_IT_RISING', 0x10110000);
      this.defineConst('GPIO_MODE_IT_FALLING', 0x10210000);
      this.defineConst('GPIO_MODE_IT_RISING_FALLING', 0x10310000);
      this.defineConst('GPIO_NOPULL', 0);
      this.defineConst('GPIO_PULLUP', 1);
      this.defineConst('GPIO_PULLDOWN', 2);
      this.defineConst('GPIO_SPEED_FREQ_LOW', 0);
      this.defineConst('GPIO_SPEED_FREQ_MEDIUM', 1);
      this.defineConst('GPIO_SPEED_FREQ_HIGH', 2);
      ['TIM1', 'TIM2', 'TIM3', 'TIM4'].forEach(function (t) { this.defineConst(t, t); }, this);
      this.defineConst('TIM_CHANNEL_1', 1);
      this.defineConst('TIM_CHANNEL_2', 2);
      this.defineConst('TIM_CHANNEL_3', 3);
      this.defineConst('TIM_CHANNEL_4', 4);
      this.defineConst('TIM_COUNTERMODE_UP', 0);
      this.defineConst('TIM_COUNTERMODE_DOWN', 1);
      this.defineConst('TIM_COUNTERMODE_CENTERALIGNED1', 2);
      this.defineConst('TIM_CLOCKDIVISION_DIV1', 0);
      this.defineConst('TIM_AUTORELOAD_PRELOAD_ENABLE', 1);
      this.defineConst('TIM_AUTORELOAD_PRELOAD_DISABLE', 0);
      this.defineConst('TIM_OCMODE_PWM1', 0x60);
      this.defineConst('TIM_OCMODE_PWM2', 0x70);
      this.defineConst('TIM_OCPOLARITY_HIGH', 0);
      this.defineConst('TIM_OCPOLARITY_LOW', 2);
      this.defineConst('TIM_OCFAST_DISABLE', 0);
      this.defineConst('TIM_OCFAST_ENABLE', 1);
      this.defineConst('USART1', 'USART1');
      this.defineConst('USART2', 'USART2');
      this.defineConst('USART3', 'USART3');
      this.defineConst('UART_WORDLENGTH_8B', 0);
      this.defineConst('UART_WORDLENGTH_9B', 1);
      this.defineConst('UART_STOPBITS_1', 0);
      this.defineConst('UART_STOPBITS_2', 2);
      this.defineConst('UART_PARITY_NONE', 0);
      this.defineConst('UART_PARITY_EVEN', 1);
      this.defineConst('UART_PARITY_ODD', 2);
      this.defineConst('UART_MODE_TX_RX', 12);
      this.defineConst('UART_HWCONTROL_NONE', 0);
      this.defineConst('UART_OVERSAMPLING_16', 0);
      this.defineConst('ADC1', 'ADC1');
      this.defineConst('ADC2', 'ADC2');
      this.defineConst('ADC_CHANNEL_0', 0);
      this.defineConst('ADC_CHANNEL_1', 1);
      this.defineConst('I2C1', 'I2C1');
      this.defineConst('I2C2', 'I2C2');
      this.defineConst('SPI1', 'SPI1');
      this.defineConst('SPI2', 'SPI2');
      this.defineConst('HAL_OK', 0);
      this.defineConst('HAL_ERROR', 1);
      this.defineConst('HAL_BUSY', 2);
      this.defineConst('HAL_TIMEOUT', 3);
      this.defineConst('HAL_MAX_DELAY', 0xFFFFFFFF);
      this.defineConst('ENABLE', 1);
      this.defineConst('DISABLE', 0);
      this.defineConst('SET', 1);
      this.defineConst('RESET', 0);
      this.defineConst('NULL', 0);
      this.defineConst('true', 1);
      this.defineConst('false', 0);
      this.defineConst('RTC_FORMAT_BIN', 0);
      this.defineConst('RTC_FORMAT_BCD', 1);
      // handles often used by CubeMX-generated names
      this.defineInternalHandle('huart1', this.makeHandle('UART_HandleTypeDef', 'huart1'));
      this.defineInternalHandle('huart2', this.makeHandle('UART_HandleTypeDef', 'huart2'));
      this.defineInternalHandle('htim1', this.makeHandle('TIM_HandleTypeDef', 'htim1'));
      this.defineInternalHandle('htim2', this.makeHandle('TIM_HandleTypeDef', 'htim2'));
      this.defineInternalHandle('htim3', this.makeHandle('TIM_HandleTypeDef', 'htim3'));
      this.defineInternalHandle('htim4', this.makeHandle('TIM_HandleTypeDef', 'htim4'));
      this.defineInternalHandle('hadc1', this.makeHandle('ADC_HandleTypeDef', 'hadc1'));
      this.defineInternalHandle('hi2c1', this.makeHandle('I2C_HandleTypeDef', 'hi2c1'));
      this.defineInternalHandle('hspi1', this.makeHandle('SPI_HandleTypeDef', 'hspi1'));
      this.defineInternalHandle('hiwdg', this.makeHandle('IWDG_HandleTypeDef', 'hiwdg'));
      this.defineInternalHandle('hrtc', this.makeHandle('RTC_HandleTypeDef', 'hrtc'));
    }

    makeHandle(typeName, varName) {
      const t = String(typeName || '');
      const name = String(varName || '');
      let instance = '';
      let m;
      if (/UART/.test(t)) { m = /huart(\d+)/.exec(name); instance = m ? 'USART' + m[1] : 'USART1'; }
      if (/TIM/.test(t)) { m = /htim(\d+)/.exec(name); instance = m ? 'TIM' + m[1] : 'TIM2'; }
      if (/ADC/.test(t)) { m = /hadc(\d+)/.exec(name); instance = m ? 'ADC' + m[1] : 'ADC1'; }
      if (/I2C/.test(t)) { m = /hi2c(\d+)/.exec(name); instance = m ? 'I2C' + m[1] : 'I2C1'; }
      if (/SPI/.test(t)) { m = /hspi(\d+)/.exec(name); instance = m ? 'SPI' + m[1] : 'SPI1'; }
      if (/IWDG/.test(t)) instance = 'IWDG';
      if (/RTC/.test(t)) instance = 'RTC';
      if (instance) {
        let psc = 71, arr = 999;
        if (instance === 'TIM3') arr = 19999;
        const h = {
          __kind: 'handle', __type: t,
          Instance: instance,
          Init: {
            Prescaler: psc,
            Period: arr,
            CounterMode: 0,
            AutoReloadPreload: 1,
            BaudRate: 115200
          },
          __ccr: { 1: 0, 2: 0, 3: 0, 4: 0 },
          __pwm: { 1: false, 2: false, 3: false, 4: false },
          __itStarted: false,
          gState: 0,
          RxState: 0,
          ErrorCode: 0
        };
        return h;
      }
      return { __kind: 'handle', __type: t, Instance: 'UNKNOWN', Init: {} };
    }

    defaultValue(type, varName, env) {
      if (!type) return 0;
      if (type.kind === 'array') {
        const base = type.to;
        const n = 0;
        return [];
      }
      if (type.kind === 'pointer') return 0;
      if (type.kind === 'object') {
        if (/_HandleTypeDef$/.test(type.name)) return this.makeHandle(type.name, varName);
        return {};
      }
      if (type.kind === 'void') return undefined;
      if (type.kind === 'float') return 0;
      return 0;
    }

    coerce(value, type) {
      if (value === undefined || value === null) return value;
      if (isRef(value)) value = value.get();
      if (!type || type.kind === 'pointer' || type.kind === 'object' || type.kind === 'array' || type.kind === 'void') return value;
      if (type.kind === 'float') return Number(value) || 0;
      if (type.kind !== 'number') return value;
      let n = Number(value);
      if (!isFinite(n)) n = 0;
      n = Math.trunc(n);
      const bits = type.bits || 32;
      if (bits === 64) return type.signed ? n : (n >>> 0);
      if (bits < 32) {
        const mod = Math.pow(2, bits);
        n = ((n % mod) + mod) % mod;
        if (type.signed && n >= mod / 2) n -= mod;
        return n;
      }
      return type.signed ? (n | 0) : (n >>> 0);
    }

    async prepare() {
      this.globals = new Env(null);
      this.outputPins = Object.create(null);
      this.timers = Object.create(null);
      this.pendingEvents = [];
      this.uartRx = [];
      this.uartIt = null;
      this.warned = Object.create(null);
      this.seedConstants();
      const program = this.parsed.program;
      // enum definitions must be processed first
      const enumDefs = (this.parsed.enumDefs || []).slice();
      program.forEach(node => { if (node.k === 'enumdef') enumDefs.push(node); });
      for (let i = 0; i < enumDefs.length; i++) await this.processEnum(enumDefs[i]);
      // execute global declarations in order
      for (let i = 0; i < program.length; i++) {
        const node = program[i];
        if (node.k === 'globals') {
          for (let j = 0; j < node.decls.length; j++) await this.declareVar(node.decls[j], this.globals, true);
        }
      }
      this._hasMain = !!this.functions['main'];
    }

    async processEnum(def) {
      let next = 0;
      for (let i = 0; i < def.entries.length; i++) {
        const entry = def.entries[i];
        let val = next;
        if (entry.init) {
          this.currentLine = entry.line || 0;
          val = toInt(await this.evalExpr(entry.init, this.globals));
        }
        this.defineConst(entry.name, val);
        next = toInt(val) + 1;
      }
    }

    async run() {
      if (this.running) return;
      try {
        this.load(this.code);
      } catch (err) {
        this.onError(err);
        return;
      }
      this.running = true;
      this.stopped = false;
      this.stepCount = 0;
      this.now = 0;
      this.lastWall = this.wallNow();
      this.lastSync = this.lastWall;
      this.lastYield = this.lastWall;
      this._timerFires = 0;
      this.currentLine = 0;
      this.log('编译成功，开始执行 main()', 'ok');
      try {
        await this.prepare();
        if (!this.functions['main']) throw new CError('没有找到 int main(void) 入口函数', 1);
        await this.callFunction(this.functions['main'], [], this.globals);
        this.log('main() 已返回，仿真结束', 'ok');
        this.onEnd({ reason: 'return' });
      } catch (err) {
        if (err === STOP) {
          this.log('仿真已停止', 'info');
        } else if (err && err.__reset) {
          this.log('芯片复位', 'warn');
          this.onEnd({ reason: 'reset' });
        } else {
          this.onError(err);
        }
      } finally {
        this.running = false;
      }
    }

    stop() {
      this.stopped = true;
    }

    async sleep(ms) {
      await new Promise(resolve => setTimeout(resolve, ms));
      if (this.stopped) throw STOP;
    }

    syncClock() {
      const w = this.wallNow();
      let delta = w - this.lastWall;
      if (delta < 0) delta = 0;
      if (delta > 250) delta = 250;
      this.now += delta * this.speed;
      this.lastWall = w;
    }

    async checkpoint() {
      if (this.stopped) throw STOP;
      this.stepCount++;
      if (this.stepCount % 8 !== 0) return;
      const w = this.wallNow();
      if (w - this.lastSync >= 4) {
        this.syncClock();
        this.lastSync = w;
        await this.dispatchEvents();
      }
      if (this.stopped) throw STOP;
      if (w - this.lastYield >= 16) {
        this.lastYield = this.wallNow();
        await new Promise(resolve => setTimeout(resolve, 0));
        if (this.stopped) throw STOP;
      }
    }

    async dispatchEvents() {
      if (this._dispatching || this.stopped) return;
      if (!this.pendingEvents.length && !Object.keys(this.timers).length) return;
      this._dispatching = true;
      try {
        let guard = 0;
        while (!this.stopped && guard++ < 120) {
          // 1. external events (EXTI, UART IT)
          if (this.pendingEvents.length) {
            const evt = this.pendingEvents.shift();
            await this.invokeEvent(evt);
            continue;
          }
          // 2. due timers
          let due = null;
          const now = this.now;
          const names = Object.keys(this.timers);
          for (let i = 0; i < names.length; i++) {
            const t = this.timers[names[i]];
            if (t && t.next <= now) { due = t; break; }
          }
          if (!due) break;
          due.next += due.period;
          await this.invokeUser('HAL_TIM_PeriodElapsedCallback', [due.handle], true);
        }
      } finally {
        this._dispatching = false;
      }
    }

    async invokeEvent(evt) {
      if (evt.type === 'callback') {
        await this.invokeUser(evt.name, evt.args, true);
      }
    }

    async invokeUser(name, args, interrupt) {
      const fn = this.functions[name];
      if (!fn) return;
      const prev = this.inInterrupt;
      this.inInterrupt = !!interrupt;
      try {
        await this.callFunction(fn, args, this.globals);
      } finally {
        this.inInterrupt = prev;
      }
    }

    queueCallback(name, args) {
      this.pendingEvents.push({ type: 'callback', name: name, args: args || [] });
    }

    /* ---------------- scopes and calls ---------------- */
    async callFunction(fn, args, callerEnv) {
      if (this.depth > 48) throw new CError('函数调用层数过深（可能是无限递归）', this.currentLine);
      const env = new Env(this.globals);
      for (let i = 0; i < fn.params.length; i++) {
        const p = fn.params[i];
        const raw = i < args.length ? args[i] : 0;
        const value = this.coerce(unwrap(raw), p.type);
        env.define(p.name, { name: p.name, value: value, type: p.type });
      }
      this.depth++;
      this.frames.push(fn.name);
      try {
        const result = await this.execBlock(fn.body, env, true);
        if (result && result.flow === 'return') {
          return this.coerce(result.value, fn.retType);
        }
        if (result && (result.flow === 'break' || result.flow === 'continue')) {
          throw new CError('break/continue 出现在了循环之外', this.currentLine);
        }
        return fn.retType && fn.retType.kind === 'void' ? undefined : 0;
      } finally {
        this.depth--;
        this.frames.pop();
      }
    }

    async execBlock(block, env, useSameEnv) {
      const scope = useSameEnv ? env : new Env(env);
      for (let i = 0; i < block.stmts.length; i++) {
        const result = await this.execStmt(block.stmts[i], scope);
        if (result) return result;
      }
      return null;
    }

    async execStmt(node, env) {
      this.currentLine = node.line || this.currentLine;
      switch (node.k) {
        case 'empty': return null;
        case 'block': return this.execBlock(node, env, false);
        case 'expr':
          await this.evalExpr(node.expr, env);
          return null;
        case 'decl':
          for (let i = 0; i < node.decls.length; i++) await this.declareVar(node.decls[i], env, false);
          return null;
        case 'if': {
          const cond = truthy(await this.evalExpr(node.test, env));
          if (cond) return this.execStmt(node.cons, env);
          if (node.alt) return this.execStmt(node.alt, env);
          return null;
        }
        case 'while': {
          while (truthy(await this.evalExpr(node.test, env))) {
            await this.checkpoint();
            const r = await this.execStmt(node.body, env);
            if (r) {
              if (r.flow === 'break') break;
              if (r.flow === 'continue') continue;
              return r;
            }
          }
          return null;
        }
        case 'do': {
          while (true) {
            await this.checkpoint();
            const r = await this.execStmt(node.body, env);
            if (r) {
              if (r.flow === 'break') break;
              if (r.flow === 'continue') { /* still test */ }
              else return r;
            }
            if (!truthy(await this.evalExpr(node.test, env))) break;
          }
          return null;
        }
        case 'for': {
          const loopEnv = new Env(env);
          if (node.init) {
            if (node.init.k === 'decl') {
              for (let i = 0; i < node.init.decls.length; i++) await this.declareVar(node.init.decls[i], loopEnv, false);
            } else if (node.init.k === 'expr') {
              await this.evalExpr(node.init.expr, loopEnv);
            }
          }
          while (true) {
            if (node.test && !truthy(await this.evalExpr(node.test, loopEnv))) break;
            await this.checkpoint();
            const r = await this.execStmt(node.body, loopEnv);
            if (r) {
              if (r.flow === 'break') break;
              if (r.flow === 'return') return r;
              if (r.flow !== 'continue') return r;
            }
            if (node.update) await this.evalExpr(node.update, loopEnv);
          }
          return null;
        }
        case 'switch': {
          const val = await this.evalExpr(node.test, env);
          let start = -1, defaultIdx = -1;
          for (let i = 0; i < node.body.length; i++) {
            const s = node.body[i];
            if (s.k === 'case') {
              const cv = await this.evalExpr(s.test, env);
              if (start < 0 && cv === val) start = i;
            } else if (s.k === 'default') {
              defaultIdx = i;
            }
          }
          if (start < 0) start = defaultIdx;
          if (start < 0) return null;
          const scope = new Env(env);
          for (let i = start; i < node.body.length; i++) {
            const s = node.body[i];
            if (s.k === 'case' || s.k === 'default') continue;
            const r = await this.execStmt(s, scope);
            if (r) {
              if (r.flow === 'break') return null;
              return r;
            }
          }
          return null;
        }
        case 'break': return { flow: 'break' };
        case 'continue': return { flow: 'continue' };
        case 'return': {
          let value = undefined;
          if (node.expr) value = await this.evalExpr(node.expr, env);
          return { flow: 'return', value: unwrap(value) };
        }
        default:
          throw new CError('未知语句类型：' + node.k, node.line);
      }
    }

    async declareVar(decl, env, global) {
      let type = decl.type;
      let value;
      if (type.kind === 'array') {
        const baseType = type.to;
        let size = null;
        if (decl.dims && decl.dims[0]) {
          size = toInt(await this.evalExpr(decl.dims[0], env));
          if (size < 0) throw new CError('数组长度不能为负数', decl.line);
          size = Math.min(Math.max(size, 0), 4096);
        }
        let bytes = null;
        if (decl.init) {
          if (decl.init.k === 'str' && this.isCharType(baseType)) {
            bytes = [];
            for (let i = 0; i < decl.init.v.length; i++) bytes.push(decl.init.v.charCodeAt(i) & 0xff);
            bytes.push(0);
          } else if (decl.init.k === 'initlist') {
            bytes = [];
            for (let i = 0; i < decl.init.items.length; i++) {
              const item = decl.init.items[i];
              if (item.k === 'initlist') bytes.push(0);
              else bytes.push(this.coerce(await this.evalExpr(item, env), baseType));
            }
          } else {
            const v = unwrap(await this.evalExpr(decl.init, env));
            if (typeof v === 'string') {
              bytes = [];
              for (let i = 0; i < v.length; i++) bytes.push(v.charCodeAt(i) & 0xff);
              bytes.push(0);
            } else if (Array.isArray(v)) {
              bytes = v.map(x => this.coerce(x, baseType));
            }
          }
        }
        const len = size != null ? size : (bytes ? bytes.length : 0);
        const arr = new Array(len).fill(0);
        if (bytes) for (let i = 0; i < Math.min(len, bytes.length); i++) arr[i] = bytes[i];
        const cell = { name: decl.name, value: arr, type: type };
        env.define(decl.name, cell);
        return cell;
      }
      // scalar / pointer / struct
      if (decl.init) {
        if (decl.init.k === 'initlist') {
          if (type.kind === 'object') {
            value = this.defaultValue(type, decl.name, env);
            const first = decl.init.items[0];
            if (!first || (first.k === 'num' && first.v === 0)) {
              // zero-initialize an object; known fields get defaults
            }
          } else {
            value = 0;
          }
        } else {
          value = await this.evalExpr(decl.init, env);
          value = unwrap(value);
        }
      } else {
        value = this.defaultValue(type, decl.name, env);
      }
      const cell = {
        name: decl.name,
        value: this.coerce(value, type),
        type: type
      };
      env.define(decl.name, cell);
      return cell;
    }

    isCharType(type) {
      return type && (type.name === 'char' || type.name === 'uint8_t' || type.name === 'int8_t' || type.name === 'unsigned char');
    }

    async evalExpr(node, env) {
      switch (node.k) {
        case 'num': return node.v;
        case 'str': return node.v;
        case 'paren': return this.evalExpr(node.expr, env);
        case 'ident': {
          const cell = env.lookupCell(node.name);
          if (cell) return cell.value;
          // function names as values are not first-class
          if (this.functions[node.name] || this.builtinExists(node.name)) return node.name;
          throw new CError('未定义的标识符 “' + node.name + '”。检查变量名、拼写和是否包含了对应头文件。', node.line);
        }
        case 'unary': {
          if (node.op === '&') return this.getRef(node.expr, env);
          if (node.op === '*') {
            const v = await this.evalExpr(node.expr, env);
            if (isRef(v)) return v.get();
            throw new CError('对非指针值使用了 * 解引用', node.line);
          }
          const v = await this.evalExpr(node.expr, env);
          if (node.op === '!') return truthy(v) ? 0 : 1;
          if (node.op === '~') return ~toInt(v);
          if (node.op === '-') return -toNum(v);
          if (node.op === '+') return toNum(v);
          throw new CError('不支持的运算符 ' + node.op, node.line);
        }
        case 'update': {
          const ref = await this.getRef(node.expr, env);
          const old = toNum(ref.get());
          const val = this.coerce(node.op === '++' ? old + 1 : old - 1, ref.type);
          ref.set(val);
          return node.prefix ? val : old;
        }
        case 'binary': {
          if (node.op === '&&') {
            if (!truthy(await this.evalExpr(node.left, env))) return 0;
            return truthy(await this.evalExpr(node.right, env)) ? 1 : 0;
          }
          if (node.op === '||') {
            if (truthy(await this.evalExpr(node.left, env))) return 1;
            return truthy(await this.evalExpr(node.right, env)) ? 1 : 0;
          }
          const l = unwrap(await this.evalExpr(node.left, env));
          const r = unwrap(await this.evalExpr(node.right, env));
          switch (node.op) {
            case '+': return toNum(l) + toNum(r);
            case '-': return toNum(l) - toNum(r);
            case '*': return toNum(l) * toNum(r);
            case '/':
              if (toNum(r) === 0) throw new CError('除以零', node.line);
              if (Number.isInteger(l) && Number.isInteger(r)) return Math.trunc(l / r);
              return l / r;
            case '%':
              if (toInt(r) === 0) throw new CError('对零取模', node.line);
              return toInt(l) % toInt(r);
            case '<<': return toInt(l) << (toInt(r) & 31);
            case '>>': return toInt(l) >> (toInt(r) & 31);
            case '&': return toInt(l) & toInt(r);
            case '|': return toInt(l) | toInt(r);
            case '^': return toInt(l) ^ toInt(r);
            case '==': return l === r ? 1 : 0;
            case '!=': return l !== r ? 1 : 0;
            case '<': return l < r ? 1 : 0;
            case '>': return l > r ? 1 : 0;
            case '<=': return l <= r ? 1 : 0;
            case '>=': return l >= r ? 1 : 0;
            default: throw new CError('不支持的二元运算符 ' + node.op, node.line);
          }
        }
        case 'assign': {
          const ref = await this.getRef(node.left, env);
          let rhs = await this.evalExpr(node.right, env);
          if (node.op !== '=') {
            const old = unwrap(ref.get());
            const b = unwrap(rhs);
            switch (node.op) {
              case '+=': rhs = toNum(old) + toNum(b); break;
              case '-=': rhs = toNum(old) - toNum(b); break;
              case '*=': rhs = toNum(old) * toNum(b); break;
              case '/=': rhs = toNum(b) === 0 ? 0 : Math.trunc(toNum(old) / toNum(b)); break;
              case '%=': rhs = toNum(b) === 0 ? 0 : toInt(old) % toInt(b); break;
              case '&=': rhs = toInt(old) & toInt(b); break;
              case '|=': rhs = toInt(old) | toInt(b); break;
              case '^=': rhs = toInt(old) ^ toInt(b); break;
              case '<<=': rhs = toInt(old) << (toInt(b) & 31); break;
              case '>>=': rhs = toInt(old) >> (toInt(b) & 31); break;
            }
          }
          ref.set(this.coerce(unwrap(rhs), ref.type));
          return ref.get();
        }
        case 'cond':
          return truthy(await this.evalExpr(node.test, env)) ? this.evalExpr(node.cons, env) : this.evalExpr(node.alt, env);
        case 'call': {
          if (node.callee.k !== 'ident') throw new CError('只支持直接调用函数', node.line);
          const name = node.callee.name;
          const args = [];
          for (let i = 0; i < node.args.length; i++) args.push(await this.evalExpr(node.args[i], env));
          if (this.functions[name]) return this.callFunction(this.functions[name], args, env);
          return this.callBuiltin(name, args, node.line);
        }
        case 'member': {
          let base = await this.evalExpr(node.base, env);
          if (isRef(base)) base = base.get();
          if (base == null) throw new CError('试图访问空对象的成员 “' + node.name + '”', node.line);
          if (typeof base !== 'object' && typeof base !== 'string') return 0;
          const v = base[node.name];
          return v === undefined ? 0 : v;
        }
        case 'index': {
          let base = await this.evalExpr(node.base, env);
          if (isRef(base)) base = base.get();
          const idx = toInt(await this.evalExpr(node.index, env));
          if (Array.isArray(base)) {
            if (idx < 0 || idx >= base.length) return 0;
            return base[idx];
          }
          if (typeof base === 'string') {
            if (idx < 0 || idx >= base.length) return 0;
            return base.charCodeAt(idx);
          }
          return 0;
        }
        case 'cast': {
          const v = await this.evalExpr(node.expr, env);
          return this.coerce(unwrap(v), node.type);
        }
        case 'sizeofType': return this.typeSize(node.type);
        case 'sizeof': {
          const v = await this.evalExpr(node.expr, env);
          return this.valueSize(v);
        }
        case 'initlist': {
          const arr = [];
          for (let i = 0; i < node.items.length; i++) arr.push(unwrap(await this.evalExpr(node.items[i], env)));
          return arr;
        }
        default:
          throw new CError('未知表达式类型：' + node.k, node.line || this.currentLine);
      }
    }

    typeSize(type) {
      if (!type) return 4;
      if (type.kind === 'void') return 1;
      if (type.kind === 'pointer') return 4;
      if (type.kind === 'object') return 4;
      if (type.kind === 'array') return 4;
      if (type.kind === 'float') return type.bits === 64 ? 8 : 4;
      return (type.bits || 32) / 8;
    }
    valueSize(v) {
      v = unwrap(v);
      if (Array.isArray(v)) return v.length;
      if (typeof v === 'string') return v.length + 1;
      return 4;
    }

    async getRef(node, env) {
      if (node.k === 'ident') {
        const cell = env.lookupCell(node.name);
        if (!cell) throw new CError('未定义的变量 “' + node.name + '”', node.line);
        return {
          __ref: true, type: cell.type, name: node.name,
          get: () => cell.value,
          set: (v) => { cell.value = this.coerce(unwrap(v), cell.type); }
        };
      }
      if (node.k === 'member') {
        let base = await this.evalExpr(node.base, env);
        if (isRef(base)) base = base.get();
        if (base == null || (typeof base !== 'object' && typeof base !== 'string')) {
          throw new CError('不能修改非对象值的成员', node.line);
        }
        return {
          __ref: true, type: null, name: node.name,
          get: () => base[node.name] === undefined ? 0 : base[node.name],
          set: (v) => { base[node.name] = unwrap(v); }
        };
      }
      if (node.k === 'index') {
        let base = await this.evalExpr(node.base, env);
        if (isRef(base)) base = base.get();
        const idx = toInt(await this.evalExpr(node.index, env));
        if (!Array.isArray(base)) throw new CError('只能对数组元素赋值', node.line);
        return {
          __ref: true, type: null, name: 'index',
          get: () => base[idx] === undefined ? 0 : base[idx],
          set: (v) => { if (idx >= 0 && idx < base.length) base[idx] = unwrap(v); }
        };
      }
      if (node.k === 'unary' && node.op === '*') {
        const v = await this.evalExpr(node.expr, env);
        if (!isRef(v)) throw new CError('对非指针值解引用赋值', node.line);
        return v;
      }
      throw new CError('左侧不是可赋值的变量', node.line);
    }

    /* ---------------- HAL builtins ---------------- */
    builtinExists(name) {
      if (this.builtins && this.builtins[name]) return true;
      if (/^MX_/.test(name)) return true;
      if (/^__HAL_(RCC|GPIO)_/.test(name)) return true;
      return false;
    }

    async callBuiltin(name, args, line) {
      this.currentLine = line;
      const builtin = this.builtins[name];
      if (builtin) return builtin.apply(this, [args, line]);
      if (/^MX_/.test(name) || /^__HAL_(RCC|GPIO)_/.test(name)) return 0;
      if (this.noopFunctions.has(name)) return 0;
      throw new CError('仿真器暂不支持函数 ' + name + '()。可在实验室的“API”面板查看支持范围。', line);
    }

    arg(args, i, def) { return i < args.length ? unwrap(args[i]) : def; }
    argRaw(args, i) { return i < args.length ? args[i] : undefined; }
    handle(args, i) {
      let h = this.arg(args, i);
      if (isRef(h)) h = h.get();
      if (!h || typeof h !== 'object') throw new CError('需要传入外设句柄，例如 &huart1', this.currentLine);
      return h;
    }
    pinNumber(mask) {
      const n = toInt(mask);
      if (!n) return -1;
      const low = n & -n;
      return Math.round(Math.log2(low));
    }
    pinList(mask) {
      const n = toInt(mask);
      const out = [];
      for (let i = 0; i < 16; i++) if (n & (1 << i)) out.push(i);
      return out;
    }
    portName(v) {
      v = unwrap(v);
      if (typeof v === 'string') return v;
      if (v && v.name) return v.name;
      return String(v);
    }
    writeGpio(port, mask, value) {
      const pins = this.pinList(mask);
      for (let i = 0; i < pins.length; i++) {
        if (this.sim && this.sim.writePin) this.sim.writePin(port, pins[i], value ? 1 : 0);
        this.outputPins[port + pins[i]] = value ? 1 : 0;
      }
    }

    timerClock(instance) { return 72e6; }
    timerPeriodMs(handle) {
      const psc = Number(handle.Init && handle.Init.Prescaler);
      const arr = Number(handle.Init && handle.Init.Period);
      const p = isFinite(psc) ? psc : 71;
      const a = isFinite(arr) ? arr : 999;
      return ((p + 1) * (a + 1)) / this.timerClock(handle.Instance) * 1000;
    }
    timerPin(instance, channel) {
      const map = {
        TIM2: { 1: 'PA0', 2: 'PA1', 3: 'PA2', 4: 'PA3' },
        TIM3: { 1: 'PA6', 2: 'PA7', 3: 'PB0', 4: 'PB1' },
        TIM1: { 1: 'PA8', 2: 'PA9', 3: 'PA10', 4: 'PA11' }
      };
      return (map[instance] || {})[channel] || null;
    }
    updatePwm(handle, channel) {
      const instance = handle.Instance;
      const pin = this.timerPin(instance, channel);
      if (!pin) return;
      const psc = toInt(handle.Init.Prescaler);
      const arr = toInt(handle.Init.Period);
      const ccr = toInt((handle.__ccr || {})[channel] || 0);
      const freq = 72e6 / ((psc + 1) * (arr + 1));
      const duty = Math.max(0, Math.min(1, ccr / (arr + 1)));
      if (this.sim && this.sim.setPwm) {
        this.sim.setPwm(pin, {
          freq: freq, duty: duty, ccr: ccr, arr: arr,
          periodUs: (arr + 1) * (psc + 1) / 72,
          pulseUs: ccr * (psc + 1) / 72
        });
      }
    }

    formatString(fmt, args) {
      let ai = 0;
      let out = '';
      for (let i = 0; i < fmt.length; i++) {
        const ch = fmt[i];
        if (ch !== '%') { out += ch; continue; }
        i++;
        if (i >= fmt.length) break;
        if (fmt[i] === '%') { out += '%'; continue; }
        let flags = '';
        while (i < fmt.length && '-+0 #'.includes(fmt[i])) { flags += fmt[i++]; }
        let width = '';
        while (i < fmt.length && /[0-9]/.test(fmt[i])) width += fmt[i++];
        let prec = null;
        if (fmt[i] === '.') {
          i++; let p = '';
          while (i < fmt.length && /[0-9]/.test(fmt[i])) p += fmt[i++];
          prec = parseInt(p || '0', 10);
        }
        while (i < fmt.length && /[lh]/.test(fmt[i])) i++;
        const spec = fmt[i];
        let val = args[ai++];
        val = unwrap(val);
        let str = '';
        if (spec === 'd' || spec === 'i') str = String(toInt(val));
        else if (spec === 'u') str = String(toInt(val) >>> 0);
        else if (spec === 'x') str = (toInt(val) >>> 0).toString(16);
        else if (spec === 'X') str = (toInt(val) >>> 0).toString(16).toUpperCase();
        else if (spec === 'o') str = (toInt(val) >>> 0).toString(8);
        else if (spec === 'b') str = (toInt(val) >>> 0).toString(2);
        else if (spec === 'c') str = String.fromCharCode(toInt(val) & 0xff);
        else if (spec === 's') str = toStr(val);
        else if (spec === 'f' || spec === 'F') str = Number(val).toFixed(prec == null ? 6 : prec);
        else if (spec === 'e' || spec === 'E') str = Number(val).toExponential(prec == null ? 6 : prec);
        else if (spec === 'g' || spec === 'G') str = String(Number(val));
        else if (spec === 'p') str = '0x' + (toInt(val) >>> 0).toString(16);
        else { out += '%' + spec; continue; }
        if (prec != null && 'diuxXo'.includes(spec)) {
          while (str.length < prec) str = '0' + str;
        }
        if (str.length < Number(width || 0)) {
          const pad = Number(width) - str.length;
          if (flags.includes('-')) str = str + ' '.repeat(pad);
          else if (flags.includes('0') && !'cs'.includes(spec)) str = '0'.repeat(pad) + str;
          else str = ' '.repeat(pad) + str;
        }
        out += str;
      }
      return out;
    }

    async waitSerial(count, timeout) {
      const start = this.now;
      const timeoutMs = (typeof timeout === 'number' && timeout < 0xFFFFFFFF) ? timeout : null;
      while (true) {
        if (this.uartRx.length >= count) return true;
        if (timeoutMs != null && this.now - start >= timeoutMs) return false;
        this.syncClock();
        await this.dispatchEvents();
        if (this.stopped) throw STOP;
        await new Promise(resolve => setTimeout(resolve, 3));
      }
    }

    readUartBytes(count) {
      return this.uartRx.splice(0, count).map(function (b) { return b & 0xff; });
    }

    writeBuffer(target, bytes) {
      if (isRef(target)) {
        const cur = target.get();
        if (Array.isArray(cur)) {
          for (let i = 0; i < bytes.length; i++) if (i < cur.length) cur[i] = bytes[i];
        } else if (typeof cur === 'object' && cur !== null) {
          // struct not supported
        } else {
          target.set(bytes[0] || 0);
        }
        return;
      }
      if (Array.isArray(target)) {
        for (let i = 0; i < bytes.length; i++) if (i < target.length) target[i] = bytes[i];
        return;
      }
      throw new CError('接收缓冲区必须是数组或使用 &变量 传入', this.currentLine);
    }

    feedSerial(text) {
      if (!text) return;
      for (let i = 0; i < text.length; i++) this.uartRx.push(text.charCodeAt(i) & 0xff);
      this.tryDeliverUartIt();
    }

    tryDeliverUartIt() {
      if (!this.uartIt) return;
      if (this.uartRx.length < this.uartIt.count) return;
      const it = this.uartIt;
      this.uartIt = null;
      const bytes = this.readUartBytes(it.count);
      this.writeBuffer(it.target, bytes);
      this.queueCallback('HAL_UART_RxCpltCallback', [it.handle]);
      this.onSerial(bytes.map(b => String.fromCharCode(b)).join(''), 'rx');
    }

    initBuiltins() {
      const self = this;
      const B = {};
      this.builtins = B;
      this.noopFunctions = new Set([
        'HAL_Init', 'HAL_DeInit', 'HAL_IncTick', 'HAL_InitTick', 'SystemClock_Config',
        'HAL_GPIO_Init', 'HAL_GPIO_DeInit', 'HAL_NVIC_SetPriority', 'HAL_NVIC_EnableIRQ',
        'HAL_NVIC_DisableIRQ', 'HAL_NVIC_SetPriorityGrouping', 'HAL_NVIC_ClearPendingIRQ',
        'HAL_UART_Init', 'HAL_UART_DeInit', 'HAL_TIM_Base_Init', 'HAL_TIM_PWM_Init',
        'HAL_TIM_PWM_ConfigChannel', 'HAL_TIM_MspPostInit', 'HAL_TIM_Base_DeInit',
        'HAL_ADC_Init', 'HAL_ADC_ConfigChannel', 'HAL_ADC_DeInit', 'HAL_I2C_Init',
        'HAL_SPI_Init', 'HAL_RCC_OscConfig', 'HAL_RCC_ClockConfig', 'HAL_TIM_IC_Init',
        'HAL_TIM_Encoder_Init', 'HAL_TIM_IC_ConfigChannel', 'HAL_ADCEx_Calibration_Start',
        'HAL_IWDG_Init', 'HAL_RTC_Init', 'HAL_PWR_EnterSTOPMode', 'HAL_PWR_EnterSTANDBYMode',
        'HAL_GPIO_EXTI_IRQHandler', 'HAL_TIM_IRQHandler'
      ]);

      B['HAL_GetTick'] = function () { return Math.floor(self.now); };
      B['HAL_Delay'] = async function (args) {
        const ms = Math.max(0, toInt(self.arg(args, 0, 0)));
        if (self.inInterrupt) throw new CError('不要在中断回调中调用 HAL_Delay()，主循环会失去响应', self.currentLine);
        const target = self.now + ms;
        const startWall = self.wallNow();
        while (self.now < target) {
          self.syncClock();
          await self.dispatchEvents();
          if (self.stopped) throw STOP;
          if (self.wallNow() - startWall > 60000) throw new CError('HAL_Delay 等待时间过长，已中止', self.currentLine);
          await new Promise(resolve => setTimeout(resolve, 3));
        }
        return undefined;
      };
      B['HAL_GPIO_WritePin'] = function (args) {
        const port = self.portName(self.arg(args, 0));
        const mask = self.arg(args, 1, 0);
        const state = toInt(self.arg(args, 2, 0));
        self.writeGpio(port, mask, state);
        return undefined;
      };
      B['HAL_GPIO_ReadPin'] = function (args) {
        const port = self.portName(self.arg(args, 0));
        const pin = self.pinNumber(self.arg(args, 1, 0));
        if (self.sim && self.sim.readPin) return self.sim.readPin(port, pin) ? 1 : 0;
        return 0;
      };
      B['HAL_GPIO_TogglePin'] = function (args) {
        const port = self.portName(self.arg(args, 0));
        const pins = self.pinList(self.arg(args, 1, 0));
        for (let i = 0; i < pins.length; i++) {
          const key = port + pins[i];
          const old = self.sim && self.sim.readOutputPin ? self.sim.readOutputPin(port, pins[i]) : (self.outputPins[key] || 0);
          self.writeGpio(port, 1 << pins[i], old ? 0 : 1);
        }
        return undefined;
      };
      B['__HAL_TIM_SET_COMPARE'] = function (args) {
        const h = self.handle(args, 0);
        const ch = toInt(self.arg(args, 1, 1));
        const val = toInt(self.arg(args, 2, 0));
        if (!h.__ccr) h.__ccr = { 1: 0, 2: 0, 3: 0, 4: 0 };
        h.__ccr[ch] = val;
        if (h.__pwm && h.__pwm[ch]) self.updatePwm(h, ch);
        return val;
      };
      B['__HAL_TIM_GET_COMPARE'] = function (args) {
        const h = self.handle(args, 0);
        const ch = toInt(self.arg(args, 1, 1));
        return (h.__ccr && h.__ccr[ch]) || 0;
      };
      B['__HAL_TIM_SET_AUTORELOAD'] = function (args) {
        const h = self.handle(args, 0);
        h.Init.Period = toInt(self.arg(args, 1, 999));
        const inst = h.Instance;
        if (self.timers[inst]) {
          self.timers[inst].period = Math.max(0.01, self.timerPeriodMs(h));
          self.timers[inst].next = self.now + self.timers[inst].period;
        }
        for (let ch = 1; ch <= 4; ch++) if (h.__pwm && h.__pwm[ch]) self.updatePwm(h, ch);
        return h.Init.Period;
      };
      B['__HAL_TIM_SET_PRESCALER'] = function (args) {
        const h = self.handle(args, 0);
        h.Init.Prescaler = toInt(self.arg(args, 1, 71));
        const inst = h.Instance;
        if (self.timers[inst]) {
          self.timers[inst].period = Math.max(0.01, self.timerPeriodMs(h));
          self.timers[inst].next = self.now + self.timers[inst].period;
        }
        for (let ch = 1; ch <= 4; ch++) if (h.__pwm && h.__pwm[ch]) self.updatePwm(h, ch);
        return h.Init.Prescaler;
      };
      B['__HAL_TIM_SET_COUNTER'] = function () { return 0; };
      B['__HAL_TIM_GET_COUNTER'] = function (args) {
        const h = self.handle(args, 0);
        const arr = (h.Init && h.Init.Period) || 999;
        return Math.floor((self.now * 1000) % (arr + 1));
      };
      B['HAL_TIM_Base_Start_IT'] = function (args) {
        const h = self.handle(args, 0);
        const period = self.timerPeriodMs(h);
        if (!isFinite(period) || period <= 0) throw new CError('定时器周期无效，请检查 PSC/ARR', self.currentLine);
        h.__itStarted = true;
        self.timers[h.Instance] = { handle: h, period: period, next: self.now + period };
        self.log('启动 ' + h.Instance + ' 更新中断，周期约 ' + period.toFixed(3) + ' ms', 'info');
        return 0;
      };
      B['HAL_TIM_Base_Start'] = function (args) {
        const h = self.handle(args, 0);
        h.__itStarted = true;
        return 0;
      };
      B['HAL_TIM_Base_Stop_IT'] = function (args) {
        const h = self.handle(args, 0);
        delete self.timers[h.Instance];
        h.__itStarted = false;
        return 0;
      };
      B['HAL_TIM_PWM_Start'] = function (args) {
        const h = self.handle(args, 0);
        const ch = toInt(self.arg(args, 1, 1));
        if (!h.__pwm) h.__pwm = { 1: false, 2: false, 3: false, 4: false };
        h.__pwm[ch] = true;
        self.updatePwm(h, ch);
        const pin = self.timerPin(h.Instance, ch);
        if (!pin) self.warnOnce('pwm-' + h.Instance + ch, h.Instance + ' CH' + ch + ' 没有仿真引脚映射');
        else if (!(self.sim && self.sim.hasPin && self.sim.hasPin(pin))) self.warnOnce('pwmconn-' + pin, pin + ' 未连接 LED/舵机等执行器');
        return 0;
      };
      B['HAL_TIM_PWM_Stop'] = function (args) {
        const h = self.handle(args, 0);
        const ch = toInt(self.arg(args, 1, 1));
        if (h.__pwm) h.__pwm[ch] = false;
        const pin = self.timerPin(h.Instance, ch);
        if (pin && self.sim && self.sim.clearPwm) self.sim.clearPwm(pin);
        return 0;
      };
      B['HAL_TIM_PWM_Start_IT'] = B['HAL_TIM_PWM_Start'];
      B['HAL_TIM_PWM_Stop_IT'] = B['HAL_TIM_PWM_Stop'];
      B['HAL_ADC_Start'] = function () { self.adcStarted = true; return 0; };
      B['HAL_ADC_Stop'] = function () { self.adcStarted = false; return 0; };
      B['HAL_ADC_Start_DMA'] = function () { self.adcStarted = true; return 0; };
      B['HAL_ADC_Stop_DMA'] = function () { self.adcStarted = false; return 0; };
      B['HAL_ADC_PollForConversion'] = function () {
        if (!self.adcStarted) { self.adcStarted = true; }
        if (self.sim && self.sim.getAdcValue && self.sim.getAdcValue() == null) return 3;
        return 0;
      };
      B['HAL_ADC_GetValue'] = function () {
        if (self.sim && self.sim.getAdcValue) {
          const v = self.sim.getAdcValue();
          if (v == null) { self.warnOnce('adc-none', '没有连接电位器，ADC 读到 0'); return 0; }
          return v;
        }
        return 0;
      };
      B['HAL_UART_Transmit'] = function (args) {
        const h = self.handle(args, 0);
        const data = self.arg(args, 1);
        const size = toInt(self.arg(args, 2, 0));
        let text = toStr(data);
        if (size > 0) text = text.slice(0, size);
        self.simUartWrite(text);
        return 0;
      };
      B['HAL_UART_Transmit_IT'] = function (args) {
        const h = self.handle(args, 0);
        let text = toStr(self.arg(args, 1));
        const size = toInt(self.arg(args, 2, text.length));
        if (size > 0) text = text.slice(0, size);
        self.simUartWrite(text);
        self.queueCallback('HAL_UART_TxCpltCallback', [h]);
        return 0;
      };
      B['HAL_UART_Transmit_DMA'] = B['HAL_UART_Transmit_IT'];
      B['HAL_UART_Receive'] = async function (args) {
        const h = self.handle(args, 0);
        const target = self.argRaw(args, 1);
        const size = toInt(self.arg(args, 2, 1));
        const timeout = toInt(self.arg(args, 3, 100));
        if (size <= 0) return 0;
        const ok = await self.waitSerial(size, timeout);
        if (!ok) return 3;
        const bytes = self.readUartBytes(size);
        self.writeBuffer(target, bytes);
        self.onSerial(bytes.map(b => String.fromCharCode(b)).join(''), 'rx');
        return 0;
      };
      B['HAL_UART_Receive_IT'] = function (args) {
        const h = self.handle(args, 0);
        const target = self.argRaw(args, 1);
        const size = Math.max(1, toInt(self.arg(args, 2, 1)));
        self.uartIt = { handle: h, target: target, count: size };
        self.tryDeliverUartIt();
        return 0;
      };
      B['HAL_UART_Receive_DMA'] = B['HAL_UART_Receive_IT'];
      B['HAL_UART_Abort'] = function () { self.uartIt = null; return 0; };
      B['HAL_UARTEx_ReceiveToIdle_DMA'] = function () {
        throw new CError('虚拟实验室暂不支持 HAL_UARTEx_ReceiveToIdle_DMA，请使用轮询或 HAL_UART_Receive_IT 体验串口接收。', self.currentLine);
      };
      B['printf'] = function (args) {
        if (args.length === 0) return 0;
        const fmt = toStr(args[0]);
        const text = self.formatString(fmt, args.slice(1));
        self.simUartWrite(text);
        return text.length;
      };
      B['puts'] = function (args) {
        const text = toStr(args[0]) + '\n';
        self.simUartWrite(text);
        return 0;
      };
      B['putchar'] = function (args) {
        const c = String.fromCharCode(toInt(args[0]) & 0xff);
        self.simUartWrite(c);
        return toInt(args[0]);
      };
      B['snprintf'] = function (args) {
        const target = self.argRaw(args, 0);
        const size = toInt(self.arg(args, 1, 0));
        const fmt = toStr(self.arg(args, 2));
        let text = self.formatString(fmt, args.slice(3));
        if (size > 0) text = text.slice(0, Math.max(0, size - 1));
        if (Array.isArray(unwrap(target))) {
          const arr = unwrap(target);
          for (let i = 0; i < text.length && i < arr.length; i++) arr[i] = text.charCodeAt(i) & 0xff;
          const nul = Math.min(text.length, arr.length - 1);
          if (nul >= 0 && nul < arr.length) arr[nul] = 0;
        }
        return text.length;
      };
      B['sprintf'] = function (args) {
        const target = self.argRaw(args, 0);
        const text = self.formatString(toStr(self.arg(args, 1)), args.slice(2));
        if (Array.isArray(unwrap(target))) {
          const arr = unwrap(target);
          for (let i = 0; i < text.length && i < arr.length; i++) arr[i] = text.charCodeAt(i) & 0xff;
          if (text.length < arr.length) arr[text.length] = 0;
        }
        return text.length;
      };
      B['strlen'] = function (args) { return toStr(args[0]).length; };
      B['strcmp'] = function (args) { const a = toStr(args[0]), b = toStr(args[1]); return a < b ? -1 : a > b ? 1 : 0; };
      B['strncmp'] = function (args) { const n = toInt(args[2]); const a = toStr(args[0]).slice(0, n), b = toStr(args[1]).slice(0, n); return a < b ? -1 : a > b ? 1 : 0; };
      B['strcpy'] = function (args) {
        const target = self.argRaw(args, 0);
        const text = toStr(args[1]);
        if (Array.isArray(unwrap(target))) {
          const arr = unwrap(target);
          for (let i = 0; i < text.length && i < arr.length; i++) arr[i] = text.charCodeAt(i) & 0xff;
          if (text.length < arr.length) arr[text.length] = 0;
        }
        return target;
      };
      B['strncpy'] = B['strcpy'];
      B['memset'] = function (args) {
        const target = self.argRaw(args, 0);
        const val = toInt(args[1]) & 0xff;
        const n = toInt(args[2]);
        const arr = unwrap(target);
        if (Array.isArray(arr)) for (let i = 0; i < Math.min(n, arr.length); i++) arr[i] = val;
        return target;
      };
      B['atoi'] = function (args) { const n = parseInt(toStr(args[0]).trim(), 10); return isFinite(n) ? n : 0; };
      B['toupper'] = function (args) { const c = toInt(args[0]); return c >= 97 && c <= 122 ? c - 32 : c; };
      B['tolower'] = function (args) { const c = toInt(args[0]); return c >= 65 && c <= 90 ? c + 32 : c; };
      B['abs'] = function (args) { return Math.abs(toInt(args[0])); };
      B['min'] = function (args) { return Math.min(toInt(args[0]), toInt(args[1])); };
      B['max'] = function (args) { return Math.max(toInt(args[0]), toInt(args[1])); };
      B['__disable_irq'] = function () { return undefined; };
      B['__enable_irq'] = function () { return undefined; };
      B['__WFI'] = function () { return undefined; };
      B['Error_Handler'] = function () { throw new CError('程序进入了 Error_Handler()，通常是初始化失败或参数错误', self.currentLine); };
      B['assert_failed'] = B['Error_Handler'];
      B['HAL_NVIC_SystemReset'] = function () { const e = new Error('reset'); e.__reset = true; throw e; };
      B['HAL_GPIO_EXTI_Callback'] = function () { return undefined; };
      ['HAL_I2C_Master_Transmit', 'HAL_I2C_Master_Receive', 'HAL_I2C_Mem_Write', 'HAL_I2C_Mem_Read',
        'HAL_SPI_Transmit', 'HAL_SPI_Receive', 'HAL_SPI_TransmitReceive',
        'HAL_RTC_GetTime', 'HAL_RTC_GetDate', 'HAL_RTC_SetTime', 'HAL_RTC_SetDate'].forEach(function (name) {
        B[name] = function () {
          throw new CError('虚拟实验室暂不支持 ' + name + '()。本实验室聚焦 GPIO / EXTI / TIM / PWM / UART / ADC；I2C、SPI、RTC 请在真实硬件上验证。', self.currentLine);
        };
      });
    }

    simUartWrite(text) {
      if (!text) return;
      let ok = false;
      if (this.sim && this.sim.uartTransmit) ok = this.sim.uartTransmit(text);
      this.onSerial(text, 'tx');
      if (!ok) this.warnOnce('uart-noconn', '串口还没有连接到虚拟终端：请在电路中放置 UART 终端并连接 TX/RX/GND。数据已显示在监视器。');
    }

    signalEXTI(pinName) {
      const m = /^P([ABC])(\d+)$/.exec(pinName);
      if (!m) return;
      const port = 'GPIO' + m[1];
      const pin = Number(m[2]);
      this.pendingEvents.push({ type: 'callback', name: 'HAL_GPIO_EXTI_Callback', args: [1 << pin] });
      this.log('EXTI' + pin + ' 触发（' + pinName + '）', 'info');
    }

    getVariables() {
      const out = [];
      if (!this.globals) return out;
      this.globals.vars.forEach(function (cell) {
        if (cell.internal || cell.constant) return;
        let value = cell.value;
        if (value && value.__kind === 'handle') {
          out.push({ name: cell.name, type: displayType(cell.type), value: '句柄 → ' + value.Instance });
          return;
        }
        if (Array.isArray(value)) {
          const preview = value.slice(0, 8).map(function (v) { return typeof v === 'number' ? v : String(v); }).join(', ');
          out.push({ name: cell.name, type: displayType(cell.type), value: '[' + preview + (value.length > 8 ? ', …' : '') + ']' });
          return;
        }
        if (typeof value === 'string') {
          out.push({ name: cell.name, type: displayType(cell.type), value: JSON.stringify(value) });
          return;
        }
        if (value && typeof value === 'object') {
          out.push({ name: cell.name, type: displayType(cell.type), value: '{…}' });
          return;
        }
        out.push({ name: cell.name, type: displayType(cell.type), value: String(value) });
      });
      return out;
    }
  }

  function displayType(type) {
    if (!type) return '?';
    if (type.kind === 'array') return (type.to ? type.to.name : '?') + '[]';
    if (type.kind === 'pointer') return (type.to ? type.to.name : '?') + ' *';
    return type.name || '?';
  }

  HAL.VM = VM;
  HAL.vmInternals = { Env: Env, isRef: isRef, unwrap: unwrap, toInt: toInt, toStr: toStr };
})();
