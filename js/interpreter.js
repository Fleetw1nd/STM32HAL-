/* =========================================================
   HAL 工坊 · interpreter.js
   受限制的 C 子集：预处理、词法分析、语法分析
   ========================================================= */
(function () {
  'use strict';
  const HAL = window.HAL;

  class CError extends Error {
    constructor(message, line, column) {
      super(message);
      this.name = 'CError';
      this.line = line || 0;
      this.column = column || 0;
    }
  }
  HAL.CError = CError;

  /* ---------------------------------------------------------
     预处理：去掉 #include，处理对象宏和简单条件编译
     --------------------------------------------------------- */
  function preprocess(source) {
    const rawLines = String(source == null ? '' : source).replace(/\r\n?/g, '\n').split('\n');
    const lines = [];
    const macros = Object.create(null);
    const warnings = [];
    const condStack = []; // { parentActive, active, taken }
    let active = true;

    function isActive() {
      return condStack.every(function (c) { return c.active; });
    }
    function conditionValue(expr) {
      let e = expr.trim();
      e = e.replace(/defined\s*\(\s*([A-Za-z_][A-Za-z0-9_]*)\s*\)/g, function (_, name) { return macros[name] ? '1' : '0'; });
      e = e.replace(/defined\s+([A-Za-z_][A-Za-z0-9_]*)/g, function (_, name) { return macros[name] ? '1' : '0'; });
      // replace simple object macros recursively
      e = e.replace(/[A-Za-z_][A-Za-z0-9_]*/g, function (name) {
        if (macros[name] && /^[0-9xXa-fA-F\s+\-*/()!&|<>==.]+$/.test(macros[name])) return '(' + macros[name] + ')';
        return '0';
      });
      if (/^\s*0\s*$/.test(e)) return false;
      if (/^\s*1\s*$/.test(e)) return true;
      if (/^\s*!\s*0\s*$/.test(e)) return true;
      if (/^\s*!\s*1\s*$/.test(e)) return false;
      // Only simple expressions are evaluated; unknown = false
      return false;
    }

    for (let lineNo = 0; lineNo < rawLines.length; lineNo++) {
      let line = rawLines[lineNo];
      let trimmed = line.trim();
      if (trimmed.startsWith('#')) {
        const m = trimmed.match(/^#\s*([A-Za-z_]+)\s*(.*)$/);
        const cmd = m ? m[1] : '';
        const rest = m ? m[2] : '';
        const nowActive = isActive();
        if (cmd === 'if' || cmd === 'ifdef' || cmd === 'ifndef') {
          let cond;
          if (cmd === 'ifdef') cond = !!macros[rest.trim().split(/\s+/)[0]];
          else if (cmd === 'ifndef') cond = !macros[rest.trim().split(/\s+/)[0]];
          else cond = conditionValue(rest);
          condStack.push({ parentActive: nowActive, active: cond, taken: cond });
          active = nowActive && cond;
          lines.push('');
          continue;
        }
        if (cmd === 'elif') {
          const top = condStack[condStack.length - 1];
          if (top) {
            const cond = !top.taken && conditionValue(rest);
            top.active = cond;
            top.taken = top.taken || cond;
            active = top.parentActive && cond;
          }
          lines.push('');
          continue;
        }
        if (cmd === 'else') {
          const top = condStack[condStack.length - 1];
          if (top) {
            top.active = !top.taken;
            top.taken = true;
            active = top.parentActive && top.active;
          }
          lines.push('');
          continue;
        }
        if (cmd === 'endif') {
          condStack.pop();
          active = isActive();
          lines.push('');
          continue;
        }
        if (nowActive) {
          if (cmd === 'define') {
            const dm = rest.match(/^([A-Za-z_][A-Za-z0-9_]*)(\()?([\s\S]*)$/);
            if (dm) {
              if (dm[2]) {
                macros[dm[1]] = { fn: true, value: dm[3].trim() };
              } else {
                macros[dm[1]] = { fn: false, value: dm[3].trim() || '1' };
              }
            }
          } else if (cmd === 'undef') {
            delete macros[rest.trim().split(/\s+/)[0]];
          }
        }
        lines.push('');
        continue;
      }
      lines.push(isActive() ? line : '');
    }
    return { code: lines.join('\n'), macros: macros, warnings: warnings };
  }

  /* ---------------------------------------------------------
     词法分析
     --------------------------------------------------------- */
  const MULTI_OPS = ['<<=', '>>=', '...', '->', '++', '--', '==', '!=', '<=', '>=', '&&', '||', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '>>'];

  function decodeEscapes(raw) {
    let out = '';
    for (let i = 0; i < raw.length; i++) {
      if (raw[i] !== '\\') { out += raw[i]; continue; }
      i++;
      if (i >= raw.length) break;
      const c = raw[i];
      switch (c) {
        case 'n': out += '\n'; break;
        case 'r': out += '\r'; break;
        case 't': out += '\t'; break;
        case '0': out += '\0'; break;
        case 'a': out += '\x07'; break;
        case 'b': out += '\b'; break;
        case 'f': out += '\f'; break;
        case 'v': out += '\v'; break;
        case '\\': out += '\\'; break;
        case '"': out += '"'; break;
        case "'": out += "'"; break;
        case 'x': {
          const hex = raw.slice(i + 1).match(/^[0-9a-fA-F]{1,2}/);
          if (hex) { out += String.fromCharCode(parseInt(hex[0], 16)); i += hex[0].length; }
          break;
        }
        default: out += c;
      }
    }
    return out;
  }

  function tokenize(code) {
    const tokens = [];
    let i = 0, line = 1, col = 1;
    function push(type, value, extra) {
      const t = { type: type, value: value, line: line, col: col };
      if (extra) Object.assign(t, extra);
      tokens.push(t);
      return t;
    }
    function advance(n) {
      for (let k = 0; k < n; k++) {
        if (code[i] === '\n') { line++; col = 1; } else { col++; }
        i++;
      }
    }
    while (i < code.length) {
      const ch = code[i];
      if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') { advance(1); continue; }
      // comments
      if (code.startsWith('//', i)) {
        while (i < code.length && code[i] !== '\n') advance(1);
        continue;
      }
      if (code.startsWith('/*', i)) {
        const startLine = line;
        advance(2);
        while (i < code.length && !code.startsWith('*/', i)) advance(1);
        if (i < code.length) advance(2);
        else throw new CError('块注释没有结束（缺少 */）', startLine);
        continue;
      }
      // strings
      if (ch === '"') {
        const startLine = line, startCol = col;
        advance(1);
        let raw = '';
        while (i < code.length && code[i] !== '"') {
          if (code[i] === '\\') { raw += code[i]; advance(1); if (i < code.length) { raw += code[i]; advance(1); } continue; }
          if (code[i] === '\n') throw new CError('字符串不能跨行（除非使用续行）', startLine, startCol);
          raw += code[i]; advance(1);
        }
        if (i >= code.length) throw new CError('字符串缺少结束引号', startLine, startCol);
        advance(1);
        push('str', decodeEscapes(raw), { raw: raw });
        continue;
      }
      // char
      if (ch === "'") {
        const startLine = line, startCol = col;
        advance(1);
        let raw = '';
        while (i < code.length && code[i] !== "'") {
          if (code[i] === '\\') { raw += code[i]; advance(1); if (i < code.length) { raw += code[i]; advance(1); } continue; }
          if (code[i] === '\n') throw new CError('字符字面量不能跨行', startLine, startCol);
          raw += code[i]; advance(1);
        }
        if (i >= code.length) throw new CError('字符字面量缺少结束引号', startLine, startCol);
        advance(1);
        const decoded = decodeEscapes(raw);
        push('char', decoded.length ? decoded.charCodeAt(0) : 0, { raw: raw });
        continue;
      }
      // numbers
      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(code[i + 1] || ''))) {
        const startLine = line, startCol = col;
        const m = code.slice(i).match(/^(0[xX][0-9a-fA-F]+[uUlL]*|0[bB][01]+[uUlL]*|(?:\d+\.\d*|\.\d+|\d+)(?:[eE][+-]?\d+)?[fFuUlL]*)/);
        if (m) {
          const raw = m[0];
          let num;
          if (/^0[xX]/.test(raw)) num = parseInt(raw.replace(/[uUlL]+$/, ''), 16);
          else if (/^0[bB]/.test(raw)) num = parseInt(raw.replace(/[uUlL]+$/, '').slice(2), 2);
          else if (/[.eEfF]/.test(raw)) num = parseFloat(raw.replace(/[fF]$/, ''));
          else num = parseInt(raw.replace(/[uUlL]+$/, ''), 10);
          if (!isFinite(num)) throw new CError('无法解析数字：' + raw, startLine, startCol);
          push('num', num, { raw: raw });
          advance(raw.length);
          continue;
        }
      }
      // identifiers
      if (/[A-Za-z_]/.test(ch)) {
        const m = code.slice(i).match(/^[A-Za-z_][A-Za-z0-9_]*/);
        push('ident', m[0]);
        advance(m[0].length);
        continue;
      }
      // multi-char operators
      let matched = null;
      for (let k = 0; k < MULTI_OPS.length; k++) {
        if (code.startsWith(MULTI_OPS[k], i)) { matched = MULTI_OPS[k]; break; }
      }
      if (matched) { push('op', matched); advance(matched.length); continue; }
      if ('{}[]();,.:?~+-*/%&|^!<>=@'.includes(ch)) { push('op', ch); advance(1); continue; }
      throw new CError('无法识别的字符：' + ch, line, col);
    }
    tokens.push({ type: 'eof', value: '<EOF>', line: line, col: col });
    return tokens;
  }

  /* ---------------------------------------------------------
     宏展开（仅对象宏）
     --------------------------------------------------------- */
  function expandMacros(tokens, macros) {
    const out = [];
    function expandOne(tok, active) {
      if (tok.type !== 'ident') { out.push(tok); return; }
      const m = macros[tok.value];
      if (!m || m.fn) { out.push(tok); return; }
      if (active.indexOf(tok.value) >= 0) { out.push(tok); return; }
      let replTokens;
      try {
        replTokens = tokenize(m.value || '1');
      } catch (err) {
        throw new CError('宏 ' + tok.value + ' 的替换文本无法解析：' + err.message, tok.line);
      }
      replTokens.pop(); // eof
      const nextActive = active.concat(tok.value);
      replTokens.forEach(function (rt) {
        rt.line = tok.line;
        rt.col = tok.col;
        expandOne(rt, nextActive);
      });
    }
    tokens.forEach(function (t) {
      if (t.type === 'eof') return;
      expandOne(t, []);
    });
    out.push({ type: 'eof', value: '<EOF>', line: tokens.length ? tokens[tokens.length - 1].line : 1, col: 1 });
    return out;
  }

  /* ---------------------------------------------------------
     类型工具
     --------------------------------------------------------- */
  function numType(name, bits, signed) {
    return { kind: 'number', name: name, bits: bits, signed: !!signed };
  }
  const BUILTIN_TYPES = {
    'void': { kind: 'void', name: 'void' },
    'char': numType('char', 8, false),
    'signed char': numType('int8_t', 8, true),
    'unsigned char': numType('uint8_t', 8, false),
    'short': numType('int16_t', 16, true),
    'unsigned short': numType('uint16_t', 16, false),
    'int': numType('int', 32, true),
    'unsigned int': numType('unsigned int', 32, false),
    'unsigned': numType('unsigned int', 32, false),
    'long': numType('int32_t', 32, true),
    'unsigned long': numType('uint32_t', 32, false),
    'float': { kind: 'float', name: 'float', bits: 32 },
    'double': { kind: 'float', name: 'double', bits: 64 },
    'uint8_t': numType('uint8_t', 8, false),
    'int8_t': numType('int8_t', 8, true),
    'uint16_t': numType('uint16_t', 16, false),
    'int16_t': numType('int16_t', 16, true),
    'uint32_t': numType('uint32_t', 32, false),
    'int32_t': numType('int32_t', 32, true),
    'uint64_t': numType('uint64_t', 64, false),
    'int64_t': numType('int64_t', 64, true),
    'size_t': numType('size_t', 32, false),
    'bool': numType('bool', 8, false),
    '_Bool': numType('_Bool', 8, false),
    'HAL_StatusTypeDef': numType('HAL_StatusTypeDef', 32, true),
    'GPIO_PinState': numType('GPIO_PinState', 32, true),
    'ITStatus': numType('ITStatus', 32, true),
    'FlagStatus': numType('FlagStatus', 32, true),
    'FunctionalState': numType('FunctionalState', 32, true)
  };
  const OBJECT_TYPES = [
    'GPIO_InitTypeDef', 'UART_HandleTypeDef', 'TIM_HandleTypeDef', 'ADC_HandleTypeDef',
    'I2C_HandleTypeDef', 'SPI_HandleTypeDef', 'IWDG_HandleTypeDef', 'RTC_HandleTypeDef',
    'DMA_HandleTypeDef', 'TIM_OC_InitTypeDef', 'TIM_IC_InitTypeDef', 'TIM_Base_InitTypeDef',
    'ADC_ChannelConfTypeDef', 'RTC_TimeTypeDef', 'RTC_DateTypeDef', 'RCC_OscInitTypeDef',
    'RCC_ClkInitTypeDef', 'DMA_InitTypeDef', 'GPIO_TypeDef', 'UART_InitTypeDef',
    'I2C_InitTypeDef', 'SPI_InitTypeDef', 'IWDG_InitTypeDef'
  ];
  const TYPE_ALIASES = Object.create(null);
  Object.keys(BUILTIN_TYPES).forEach(function (k) { TYPE_ALIASES[k] = BUILTIN_TYPES[k]; });
  OBJECT_TYPES.forEach(function (name) { TYPE_ALIASES[name] = { kind: 'object', name: name }; });
  TYPE_ALIASES['FILE'] = { kind: 'object', name: 'FILE' };

  const QUALIFIERS = new Set(['const', 'volatile', 'static', 'extern', 'register', 'inline', '__weak', '__IO', '__I', '__O', '__STATIC_INLINE', 'restrict', 'auto']);
  const BASE_WORDS = new Set(['void', 'char', 'short', 'int', 'long', 'float', 'double', 'signed', 'unsigned', 'struct', 'union', 'enum', '_Bool', 'bool']);
  const STORAGE = new Set(['typedef', 'static', 'extern', 'register', 'inline', 'auto', '__weak']);

  HAL.CTypes = { builtins: BUILTIN_TYPES, objects: OBJECT_TYPES };

  /* ---------------------------------------------------------
     语法分析
     --------------------------------------------------------- */
  class Parser {
    constructor(tokens) {
      this.tokens = tokens;
      this.pos = 0;
      this.typeAliases = Object.assign(Object.create(null), TYPE_ALIASES);
      this.structs = Object.create(null);
      this.warnings = [];
    }
    peek(offset) { return this.tokens[this.pos + (offset || 0)] || this.tokens[this.tokens.length - 1]; }
    next() { return this.tokens[this.pos++]; }
    at(value) { return this.peek().value === value; }
    match(value) { if (this.at(value)) { this.pos++; return true; } return false; }
    expect(value, msg) {
      if (!this.at(value)) {
        const t = this.peek();
        throw new CError(msg || ('期望 “' + value + '”，但遇到 “' + t.value + '”'), t.line, t.col);
      }
      return this.next();
    }
    atEnd() { return this.peek().type === 'eof'; }
    error(msg) { const t = this.peek(); throw new CError(msg, t.line, t.col); }

    parseProgram() {
      const nodes = [];
      while (!this.atEnd()) {
        if (this.match(';')) continue;
        if (this.at('typedef')) { this.parseTypedef(); continue; }
        if (this.at('enum') || this.at('struct') || this.at('union')) {
          // standalone enum/struct definition
          if (this.at('enum') && this.peek(1).value === '{') {
            nodes.push(this.parseEnumDef());
            continue;
          }
          if (this.at('struct') || this.at('union')) {
            const saved = this.pos;
            try {
              this.parseTypeBase();
              this.match(';');
              continue;
            } catch (e) { this.pos = saved; }
          }
        }
        if (this.isTypeStart()) {
          const decl = this.parseExternal();
          if (decl) nodes.push(decl);
          continue;
        }
        const t = this.peek();
        throw new CError('无法解析的顶层内容：“' + t.value + '”。lab 只支持函数和全局变量声明。', t.line, t.col);
      }
      return nodes;
    }

    isTypeStart(tok) {
      const t = tok || this.peek();
      if (!t || t.type !== 'ident') return false;
      if (QUALIFIERS.has(t.value) || BASE_WORDS.has(t.value)) return true;
      return !!this.typeAliases[t.value];
    }

    parseTypedef() {
      const startLine = this.peek().line;
      this.expect('typedef');
      if (this.at('enum')) {
        const enumDef = this.parseEnumDef();
        let aliasName = '';
        if (this.peek().type === 'ident') aliasName = this.next().value;
        this.expect(';');
        if (aliasName) {
          enumDef.name = aliasName;
          this.typeAliases[aliasName] = numType(aliasName, 32, true);
        }
        this.enumDefs = this.enumDefs || [];
        this.enumDefs.push(enumDef);
        return;
      }
      if (this.at('struct') || this.at('union')) {
        this.next();
        const tag = this.peek().type === 'ident' ? this.next().value : '';
        if (this.match('{')) this.skipBalancedBraces();
        const alias = this.peek();
        if (alias.type === 'ident') {
          this.next();
          this.typeAliases[alias.value] = { kind: 'object', name: alias.value };
        }
        this.expect(';');
        return;
      }
      const base = this.parseTypeBase();
      const stars = this.consumeStars(base);
      const name = this.expectIdent('typedef 缺少别名');
      this.typeAliases[name] = stars;
      this.expect(';');
    }

    parseEnumDef() {
      const line = this.peek().line;
      this.expect('enum');
      let name = '';
      if (this.peek().type === 'ident') name = this.next().value;
      const entries = [];
      if (this.match('{')) {
        while (!this.at('}') && !this.atEnd()) {
          const id = this.expectIdent('枚举成员应为标识符');
          let init = null;
          if (this.match('=')) init = this.parseAssign();
          entries.push({ name: id, init: init, line: this.peek().line });
          if (!this.match(',')) break;
        }
        this.expect('}');
      }
      return { k: 'enumdef', name: name, entries: entries, line: line };
    }

    skipBalancedBraces() {
      let depth = 1;
      while (!this.atEnd() && depth > 0) {
        const t = this.next();
        if (t.value === '{') depth++;
        else if (t.value === '}') depth--;
      }
    }

    looksLikeFunction() {
      let i = this.pos;
      while (this.tokens[i] && this.tokens[i].value === '*') i++;
      if (!this.tokens[i] || this.tokens[i].type !== 'ident') return false;
      i++;
      // optional pointer stars before name already handled; check '('
      return this.tokens[i] && this.tokens[i].value === '(';
    }

    parseExternal() {
      const line = this.peek().line;
      const base = this.parseTypeBase();
      // function return pointer
      if (this.looksLikeFunction()) {
        let retType = this.consumeStars(base);
        const name = this.expectIdent('函数缺少名字').value;
        this.expect('(');
        const params = this.parseParams();
        if (this.match(';')) return { k: 'prototype', name: name, line: line };
        const body = this.parseBlock();
        return { k: 'function', name: name, retType: retType, params: params, body: body, line: line };
      }
      // global variable declaration(s)
      const decls = [];
      while (true) {
        const decl = this.parseDeclarator(base, true);
        decls.push(decl);
        if (!this.match(',')) break;
      }
      this.expect(';');
      return { k: 'globals', decls: decls, line: line };
    }

    parseTypeBase() {
      while (this.peek().type === 'ident' && QUALIFIERS.has(this.peek().value)) this.next();
      if (this.at('typedef')) this.next();
      while (this.peek().type === 'ident' && QUALIFIERS.has(this.peek().value)) this.next();
      if (this.at('struct') || this.at('union')) {
        this.next();
        let name = '';
        if (this.peek().type === 'ident') name = this.next().value;
        if (this.match('{')) this.skipBalancedBraces();
        return { kind: 'object', name: name || 'anonymous' };
      }
      if (this.at('enum')) {
        this.next();
        let name = '';
        if (this.peek().type === 'ident') name = this.next().value;
        if (this.match('{')) this.skipBalancedBraces();
        return numType(name || 'enum', 32, true);
      }
      let unsigned = false, signed = false, longCount = 0, shortFlag = false;
      let unsupported = false;
      while (this.peek().type === 'ident' && ['unsigned', 'signed', 'long', 'short'].includes(this.peek().value)) {
        const w = this.next().value;
        if (w === 'unsigned') unsigned = true;
        else if (w === 'signed') signed = true;
        else if (w === 'long') longCount++;
        else shortFlag = true;
      }
      let baseName = '';
      if (this.peek().type === 'ident' && (BASE_WORDS.has(this.peek().value) || this.typeAliases[this.peek().value])) {
        baseName = this.next().value;
      }
      if (!baseName) {
        if (unsigned || signed || longCount || shortFlag) {
          // unsigned / signed alone => int
          baseName = 'int';
        } else {
          const t = this.peek();
          throw new CError('期望一个类型，但遇到 “' + t.value + '”', t.line, t.col);
        }
      }
      if (BASE_WORDS.has(baseName)) {
        if (baseName === 'void') return { kind: 'void', name: 'void' };
        if (baseName === 'float') return { kind: 'float', name: 'float', bits: 32 };
        if (baseName === 'double') return { kind: 'float', name: 'double', bits: 64 };
        if (baseName === 'char') return unsigned ? numType('uint8_t', 8, false) : numType('char', 8, false);
        if (baseName === 'short') return unsigned ? numType('uint16_t', 16, false) : numType('int16_t', 16, true);
        if (baseName === 'long') return unsigned ? numType('uint32_t', 32, false) : numType('int32_t', 32, true);
        return unsigned ? numType('unsigned int', 32, false) : numType('int', 32, true);
      }
      const alias = this.typeAliases[baseName];
      if (!alias) throw new CError('未知类型：' + baseName, line);
      return Object.assign({}, alias);
    }

    consumeStars(base) {
      let type = Object.assign({}, base);
      let stars = 0;
      while (this.match('*')) {
        while (this.peek().type === 'ident' && QUALIFIERS.has(this.peek().value)) this.next();
        stars++;
      }
      if (stars) type = { kind: 'pointer', to: base, stars: stars, name: base.name + ' ' + '*'.repeat(stars) };
      return type;
    }

    parseDeclarator(base, allowBraceInit) {
      const line = this.peek().line;
      let type = Object.assign({}, base);
      let stars = 0;
      while (this.match('*')) {
        while (this.peek().type === 'ident' && QUALIFIERS.has(this.peek().value)) this.next();
        stars++;
      }
      if (stars) type = { kind: 'pointer', to: base, stars: stars, name: base.name + ' ' + '*'.repeat(stars) };
      const id = this.expectIdent('声明缺少变量名');
      let dims = [];
      let isArray = false;
      while (this.match('[')) {
        isArray = true;
        if (this.match(']')) dims.push(null);
        else {
          const dimExpr = this.parseAssign();
          dims.push(dimExpr);
          this.expect(']');
        }
      }
      let init = null;
      if (this.match('=')) {
        if (this.at('{')) init = this.parseInitList();
        else init = this.parseAssign();
      }
      const arrayType = isArray ? { kind: 'array', to: type, dims: dims, name: type.name + '[' + dims.length + ']' } : type;
      return { name: id.value, type: arrayType, dims: dims, isArray: isArray, init: init, line: line };
    }

    parseInitList() {
      this.expect('{');
      const items = [];
      while (!this.at('}') && !this.atEnd()) {
        if (this.at('{')) items.push(this.parseInitList());
        else items.push(this.parseAssign());
        if (!this.match(',')) break;
      }
      this.expect('}');
      return { k: 'initlist', items: items, line: this.peek().line };
    }

    parseParams() {
      const params = [];
      if (this.match(')')) return params;
      if (this.at('void') && this.peek(1).value === ')') { this.next(); this.next(); return params; }
      while (!this.at(')') && !this.atEnd()) {
        if (this.match('...')) { this.match(')'); break; }
        const base = this.parseTypeBase();
        let type = this.consumeStars(base);
        let name = '';
        if (this.peek().type === 'ident' && !this.at(')') && !this.at(',')) {
          name = this.next().value;
        }
        // array parameter decays to pointer
        if (this.match('[')) {
          while (!this.at(']') && !this.atEnd()) this.next();
          this.expect(']');
          type = { kind: 'pointer', to: base, stars: 1, name: base.name + ' *' };
        }
        params.push({ name: name || ('arg' + params.length), type: type });
        if (!this.match(',')) break;
      }
      this.expect(')');
      return params;
    }

    expectIdent(msg) {
      const t = this.peek();
      if (t.type !== 'ident') throw new CError(msg || '期望标识符，但遇到 “' + t.value + '”', t.line, t.col);
      this.next();
      return t;
    }

    parseBlock() {
      const line = this.peek().line;
      this.expect('{');
      const stmts = [];
      while (!this.at('}') && !this.atEnd()) stmts.push(this.parseStatement());
      this.expect('}');
      return { k: 'block', stmts: stmts, line: line };
    }

    parseStatement() {
      const t = this.peek();
      const line = t.line;
      if (this.at('{')) return this.parseBlock();
      if (this.match(';')) return { k: 'empty', line: line };
      if (this.at('if')) {
        this.next(); this.expect('(');
        const test = this.parseExpression();
        this.expect(')');
        const cons = this.parseStatement();
        let alt = null;
        if (this.match('else')) alt = this.parseStatement();
        return { k: 'if', test: test, cons: cons, alt: alt, line: line };
      }
      if (this.at('while')) {
        this.next(); this.expect('(');
        const test = this.parseExpression(); this.expect(')');
        const body = this.parseStatement();
        return { k: 'while', test: test, body: body, line: line };
      }
      if (this.at('do')) {
        this.next();
        const body = this.parseStatement();
        this.expect('while'); this.expect('(');
        const test = this.parseExpression(); this.expect(')'); this.match(';');
        return { k: 'do', test: test, body: body, line: line };
      }
      if (this.at('for')) {
        this.next(); this.expect('(');
        let init = null;
        if (this.match(';')) init = null;
        else if (this.isTypeStart()) {
          init = this.parseDeclaration(false);
          this.expect(';');
        } else {
          init = { k: 'expr', expr: this.parseExpression(), line: line };
          this.expect(';');
        }
        let test = null;
        if (!this.at(';')) test = this.parseExpression();
        this.expect(';');
        let update = null;
        if (!this.at(')')) update = this.parseExpression();
        this.expect(')');
        const body = this.parseStatement();
        return { k: 'for', init: init, test: test, update: update, body: body, line: line };
      }
      if (this.at('switch')) {
        this.next(); this.expect('(');
        const test = this.parseExpression(); this.expect(')'); this.expect('{');
        const body = [];
        while (!this.at('}') && !this.atEnd()) {
          if (this.match('case')) {
            const caseExpr = this.parseExpression();
            this.expect(':');
            body.push({ k: 'case', test: caseExpr, line: line });
          } else if (this.match('default')) {
            this.expect(':');
            body.push({ k: 'default', line: line });
          } else {
            body.push(this.parseStatement());
          }
        }
        this.expect('}');
        return { k: 'switch', test: test, body: body, line: line };
      }
      if (this.at('break')) { this.next(); this.match(';'); return { k: 'break', line: line }; }
      if (this.at('continue')) { this.next(); this.match(';'); return { k: 'continue', line: line }; }
      if (this.at('return')) {
        this.next();
        let expr = null;
        if (!this.at(';')) expr = this.parseExpression();
        this.match(';');
        return { k: 'return', expr: expr, line: line };
      }
      if (this.at('case') || this.at('default')) this.error('case/default 只能出现在 switch 中');
      if (this.isTypeStart()) {
        const decl = this.parseDeclaration(true);
        return decl;
      }
      const expr = this.parseExpression();
      this.expect(';');
      return { k: 'expr', expr: expr, line: line };
    }

    parseDeclaration(expectSemi) {
      const line = this.peek().line;
      const base = this.parseTypeBase();
      const decls = [];
      if (this.at(';')) { if (expectSemi) this.next(); return { k: 'decl', decls: [], line: line }; }
      while (true) {
        decls.push(this.parseDeclarator(base, true));
        if (!this.match(',')) break;
      }
      if (expectSemi) this.expect(';');
      return { k: 'decl', decls: decls, line: line };
    }

    /* ---------- expressions ---------- */
    parseExpression() { return this.parseAssign(); }

    parseAssign() {
      const left = this.parseConditional();
      const t = this.peek();
      if (['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>='].includes(t.value)) {
        this.next();
        const right = this.parseAssign();
        return { k: 'assign', op: t.value, left: left, right: right, line: t.line };
      }
      return left;
    }

    parseConditional() {
      const test = this.parseBinary(1);
      if (this.match('?')) {
        const cons = this.parseAssign();
        this.expect(':');
        const alt = this.parseAssign();
        return { k: 'cond', test: test, cons: cons, alt: alt, line: test.line };
      }
      return test;
    }

    parseBinary(minPrec) {
      let left = this.parseUnary();
      const prec = { '||': 1, '&&': 2, '|': 3, '^': 4, '&': 5, '==': 6, '!=': 6, '<': 7, '>': 7, '<=': 7, '>=': 7, '<<': 8, '>>': 8, '+': 9, '-': 9, '*': 10, '/': 10, '%': 10 };
      while (true) {
        const t = this.peek();
        const p = prec[t.value];
        if (!p || p < minPrec) break;
        this.next();
        const right = this.parseBinary(p + 1);
        left = { k: 'binary', op: t.value, left: left, right: right, line: t.line };
      }
      return left;
    }

    parseUnary() {
      const t = this.peek();
      if (t.value === '++' || t.value === '--') {
        this.next();
        const expr = this.parseUnary();
        return { k: 'update', op: t.value, expr: expr, prefix: true, line: t.line };
      }
      if (['!', '~', '-', '+', '*', '&'].includes(t.value)) {
        this.next();
        const expr = this.parseUnary();
        return { k: 'unary', op: t.value, expr: expr, line: t.line };
      }
      if (t.value === 'sizeof') {
        this.next();
        if (this.at('(')) {
          const save = this.pos;
          this.next();
          try {
            const type = this.parseTypeName();
            if (this.match(')')) return { k: 'sizeofType', type: type, line: t.line };
            this.pos = save;
          } catch (e) { this.pos = save; }
        }
        const expr = this.parseUnary();
        return { k: 'sizeof', expr: expr, line: t.line };
      }
      // cast
      if (this.at('(') && this.isCastAhead()) {
        this.next();
        const type = this.parseTypeName();
        this.expect(')');
        const expr = this.parseUnary();
        return { k: 'cast', type: type, expr: expr, line: t.line };
      }
      return this.parsePostfix();
    }

    isCastAhead() {
      if (!this.at('(')) return false;
      const save = this.pos;
      this.next();
      if (!this.isTypeStart()) { this.pos = save; return false; }
      let ok = false;
      try {
        this.parseTypeName();
        ok = this.at(')');
      } catch (e) { ok = false; }
      this.pos = save;
      return ok;
    }

    parseTypeName() {
      const base = this.parseTypeBase();
      return this.consumeStars(base);
    }

    parsePostfix() {
      let expr = this.parsePrimary();
      while (true) {
        if (this.match('(')) {
          const args = [];
          if (!this.at(')')) {
            while (!this.at(')') && !this.atEnd()) {
              args.push(this.parseAssign());
              if (!this.match(',')) break;
            }
          }
          this.expect(')');
          expr = { k: 'call', callee: expr, args: args, line: expr.line };
          continue;
        }
        if (this.match('[')) {
          const idx = this.parseExpression();
          this.expect(']');
          expr = { k: 'index', base: expr, index: idx, line: expr.line };
          continue;
        }
        if (this.match('.') || this.match('->')) {
          const op = this.tokens[this.pos - 1].value;
          const name = this.expectIdent('成员访问缺少字段名').value;
          expr = { k: 'member', base: expr, name: name, arrow: op === '->', line: expr.line };
          continue;
        }
        if (this.at('++') || this.at('--')) {
          const op = this.next().value;
          expr = { k: 'update', op: op, expr: expr, prefix: false, line: expr.line };
          continue;
        }
        break;
      }
      return expr;
    }

    parsePrimary() {
      const t = this.peek();
      if (t.type === 'num') { this.next(); return { k: 'num', v: t.value, line: t.line }; }
      if (t.type === 'str') {
        this.next();
        let value = t.value;
        while (this.peek().type === 'str') value += this.next().value;
        return { k: 'str', v: value, line: t.line };
      }
      if (t.type === 'char') { this.next(); return { k: 'num', v: t.value, line: t.line }; }
      if (t.type === 'ident') {
        this.next();
        return { k: 'ident', name: t.value, line: t.line };
      }
      if (this.match('(')) {
        const expr = this.parseExpression();
        this.expect(')');
        return { k: 'paren', expr: expr, line: t.line };
      }
      this.error('表达式中出现意外的 “' + t.value + '”');
    }
  }

  function parse(source) {
    const pp = preprocess(source);
    let tokens = tokenize(pp.code);
    tokens = expandMacros(tokens, pp.macros);
    const parser = new Parser(tokens);
    const program = parser.parseProgram();
    return {
      program: program,
      macros: pp.macros,
      warnings: parser.warnings,
      enumDefs: parser.enumDefs || [],
      typeAliases: parser.typeAliases
    };
  }

  HAL.CParser = { parse: parse, tokenize: tokenize, preprocess: preprocess, expandMacros: expandMacros, TYPE_ALIASES: TYPE_ALIASES };
})();
