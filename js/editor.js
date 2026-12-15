/* =========================================================
   HAL 工坊 · editor.js
   轻量 C 代码编辑器：行号、语法高亮、缩进、Tab、注释
   ========================================================= */
(function () {
  'use strict';
  const HAL = window.HAL;

  const KIND_LABELS = { fn: '函数', const: '常量', type: '类型', kw: '关键字', var: '变量', field: '字段' };

  const STATIC_COMPLETIONS = [];
  function addCompletion(label, kind, signature, doc, weight) {
    STATIC_COMPLETIONS.push({ label: label, insert: label, kind: kind, signature: signature, doc: doc, weight: weight });
  }
  function api(name, args, doc) { addCompletion(name, 'fn', name + '(' + args + ')', doc, 100); }
  function constant(name, doc) { addCompletion(name, 'const', name, doc, 70); }
  function type(name, doc) { addCompletion(name, 'type', name, doc, 60); }
  function keyword(name, doc) { addCompletion(name, 'kw', name, doc, 30); }
  function handle(name, doc) { addCompletion(name, 'var', name, doc, 50); }

  /* ---------- HAL 仿真 API ---------- */
  api('HAL_Init', 'void', '初始化 HAL 库');
  api('HAL_DeInit', 'void', '复位 HAL 库');
  api('HAL_Delay', 'uint32_t Delay', '毫秒级阻塞延时');
  api('HAL_GetTick', 'void', '返回开机以来的毫秒数');
  api('HAL_IncTick', 'void', '推进 HAL 毫秒计数');
  api('SystemClock_Config', 'void', '配置系统时钟');
  api('HAL_GPIO_Init', 'GPIO_TypeDef *GPIOx, GPIO_InitTypeDef *GPIO_Init', '初始化 GPIO');
  api('HAL_GPIO_DeInit', 'GPIO_TypeDef *GPIOx, uint32_t GPIO_Pin', '复位 GPIO 配置');
  api('HAL_GPIO_WritePin', 'GPIO_TypeDef *GPIOx, uint16_t GPIO_Pin, GPIO_PinState PinState', '写 GPIO 引脚电平');
  api('HAL_GPIO_ReadPin', 'GPIO_TypeDef *GPIOx, uint16_t GPIO_Pin', '读 GPIO 引脚电平');
  api('HAL_GPIO_TogglePin', 'GPIO_TypeDef *GPIOx, uint16_t GPIO_Pin', '翻转 GPIO 引脚电平');
  api('HAL_GPIO_EXTI_IRQHandler', 'uint16_t GPIO_Pin', 'EXTI 中断入口');
  api('HAL_GPIO_EXTI_Callback', 'uint16_t GPIO_Pin', 'EXTI 回调，需要自己实现');
  api('HAL_NVIC_SetPriority', 'IRQn_Type IRQn, uint32_t PreemptPriority, uint32_t SubPriority', '设置中断优先级');
  api('HAL_NVIC_EnableIRQ', 'IRQn_Type IRQn', '使能中断');
  api('HAL_NVIC_DisableIRQ', 'IRQn_Type IRQn', '关闭中断');
  api('HAL_NVIC_SystemReset', 'void', '软件复位 MCU');
  api('HAL_TIM_PWM_Start', 'TIM_HandleTypeDef *htim, uint32_t Channel', '启动 PWM 输出');
  api('HAL_TIM_PWM_Stop', 'TIM_HandleTypeDef *htim, uint32_t Channel', '停止 PWM 输出');
  api('HAL_TIM_PWM_Start_IT', 'TIM_HandleTypeDef *htim, uint32_t Channel', '启动 PWM 并开启中断');
  api('HAL_TIM_PWM_Stop_IT', 'TIM_HandleTypeDef *htim, uint32_t Channel', '停止 PWM 与中断');
  api('HAL_TIM_Base_Start', 'TIM_HandleTypeDef *htim', '启动定时器');
  api('HAL_TIM_Base_Start_IT', 'TIM_HandleTypeDef *htim', '启动定时器更新中断');
  api('HAL_TIM_Base_Stop_IT', 'TIM_HandleTypeDef *htim', '停止定时器更新中断');
  api('__HAL_TIM_SET_COMPARE', 'TIM_HandleTypeDef *htim, uint32_t Channel, uint32_t Compare', '设置 PWM 比较值 CCR');
  api('__HAL_TIM_GET_COMPARE', 'TIM_HandleTypeDef *htim, uint32_t Channel', '读取 PWM 比较值 CCR');
  api('__HAL_TIM_SET_AUTORELOAD', 'TIM_HandleTypeDef *htim, uint32_t Autoreload', '设置自动重装值 ARR');
  api('__HAL_TIM_SET_PRESCALER', 'TIM_HandleTypeDef *htim, uint32_t Prescaler', '设置预分频器 PSC');
  api('__HAL_TIM_SET_COUNTER', 'TIM_HandleTypeDef *htim, uint32_t Counter', '设置定时器计数器');
  api('__HAL_TIM_GET_COUNTER', 'TIM_HandleTypeDef *htim', '读取定时器计数器');
  api('HAL_TIM_PeriodElapsedCallback', 'TIM_HandleTypeDef *htim', '定时器更新中断回调，需要自己实现');
  api('HAL_ADC_Start', 'ADC_HandleTypeDef *hadc', '启动 ADC');
  api('HAL_ADC_Stop', 'ADC_HandleTypeDef *hadc', '停止 ADC');
  api('HAL_ADC_Start_DMA', 'ADC_HandleTypeDef *hadc, uint32_t *pData, uint32_t Length', '以 DMA 启动 ADC');
  api('HAL_ADC_Stop_DMA', 'ADC_HandleTypeDef *hadc', '停止 ADC DMA');
  api('HAL_ADC_PollForConversion', 'ADC_HandleTypeDef *hadc, uint32_t Timeout', '等待 ADC 转换完成');
  api('HAL_ADC_GetValue', 'ADC_HandleTypeDef *hadc', '读取 ADC 转换结果');
  api('HAL_UART_Transmit', 'UART_HandleTypeDef *huart, uint8_t *pData, uint16_t Size, uint32_t Timeout', '串口阻塞发送');
  api('HAL_UART_Transmit_IT', 'UART_HandleTypeDef *huart, uint8_t *pData, uint16_t Size', '串口中断发送');
  api('HAL_UART_Transmit_DMA', 'UART_HandleTypeDef *huart, uint8_t *pData, uint16_t Size', '串口 DMA 发送');
  api('HAL_UART_Receive', 'UART_HandleTypeDef *huart, uint8_t *pData, uint16_t Size, uint32_t Timeout', '串口阻塞接收');
  api('HAL_UART_Receive_IT', 'UART_HandleTypeDef *huart, uint8_t *pData, uint16_t Size', '串口中断接收');
  api('HAL_UART_Receive_DMA', 'UART_HandleTypeDef *huart, uint8_t *pData, uint16_t Size', '串口 DMA 接收');
  api('HAL_UART_Abort', 'UART_HandleTypeDef *huart', '中止串口传输');
  api('HAL_UART_RxCpltCallback', 'UART_HandleTypeDef *huart', '串口接收完成回调，需要自己实现');
  api('HAL_UART_TxCpltCallback', 'UART_HandleTypeDef *huart', '串口发送完成回调，需要自己实现');
  api('printf', 'const char *fmt, ...', '格式化输出到串口');
  api('puts', 'const char *s', '输出字符串到串口');
  api('putchar', 'int c', '输出单个字符到串口');
  api('snprintf', 'char *buf, size_t size, const char *fmt, ...', '格式化到指定缓冲区');
  api('sprintf', 'char *buf, const char *fmt, ...', '格式化到缓冲区');
  api('strlen', 'const char *s', '计算字符串长度');
  api('strcmp', 'const char *a, const char *b', '比较两个字符串');
  api('strncmp', 'const char *a, const char *b, size_t n', '比较字符串前 n 个字符');
  api('strcpy', 'char *dst, const char *src', '复制字符串');
  api('strncpy', 'char *dst, const char *src, size_t n', '复制字符串前 n 个字符');
  api('memset', 'void *s, int c, size_t n', '按字节填充内存');
  api('atoi', 'const char *s', '字符串转整数');
  api('abs', 'int x', '取绝对值');
  api('min', 'int a, int b', '取较小值');
  api('max', 'int a, int b', '取较大值');
  api('Error_Handler', 'void', '错误处理入口');
  api('__disable_irq', 'void', '关闭全局中断');
  api('__enable_irq', 'void', '开启全局中断');
  api('__WFI', 'void', '等待中断');
  api('MX_GPIO_Init', 'void', 'CubeMX 生成的 GPIO 初始化函数');
  api('MX_TIM1_Init', 'void', 'CubeMX 生成的 TIM1 初始化函数');
  api('MX_TIM2_Init', 'void', 'CubeMX 生成的 TIM2 初始化函数');
  api('MX_TIM3_Init', 'void', 'CubeMX 生成的 TIM3 初始化函数');
  api('MX_USART1_UART_Init', 'void', 'CubeMX 生成的 USART1 初始化函数');
  api('MX_ADC1_Init', 'void', 'CubeMX 生成的 ADC1 初始化函数');

  /* ---------- 端口、引脚与常量 ---------- */
  ['GPIOA', 'GPIOB', 'GPIOC'].forEach(function (p) { constant(p, p + ' 端口'); });
  for (let i = 0; i < 16; i++) constant('GPIO_PIN_' + i, 'GPIO 第 ' + i + ' 号引脚掩码');
  constant('GPIO_PIN_SET', 'GPIO 输出高电平');
  constant('GPIO_PIN_RESET', 'GPIO 输出低电平');
  constant('GPIO_MODE_INPUT', 'GPIO 输入模式');
  constant('GPIO_MODE_OUTPUT_PP', 'GPIO 推挽输出');
  constant('GPIO_MODE_OUTPUT_OD', 'GPIO 开漏输出');
  constant('GPIO_MODE_AF_PP', 'GPIO 复用推挽');
  constant('GPIO_MODE_AF_OD', 'GPIO 复用开漏');
  constant('GPIO_MODE_ANALOG', 'GPIO 模拟模式');
  constant('GPIO_MODE_IT_RISING', 'GPIO 上升沿中断');
  constant('GPIO_MODE_IT_FALLING', 'GPIO 下降沿中断');
  constant('GPIO_MODE_IT_RISING_FALLING', 'GPIO 双边沿中断');
  constant('GPIO_NOPULL', 'GPIO 无上下拉');
  constant('GPIO_PULLUP', 'GPIO 上拉');
  constant('GPIO_PULLDOWN', 'GPIO 下拉');
  constant('GPIO_SPEED_FREQ_LOW', 'GPIO 低速');
  constant('GPIO_SPEED_FREQ_MEDIUM', 'GPIO 中速');
  constant('GPIO_SPEED_FREQ_HIGH', 'GPIO 高速');
  ['TIM1', 'TIM2', 'TIM3', 'TIM4'].forEach(function (t) { constant(t, t + ' 定时器实例'); });
  for (let i = 1; i <= 4; i++) constant('TIM_CHANNEL_' + i, '定时器通道 ' + i);
  constant('TIM_COUNTERMODE_UP', '向上计数');
  constant('TIM_COUNTERMODE_DOWN', '向下计数');
  constant('TIM_COUNTERMODE_CENTERALIGNED1', '中心对齐计数');
  constant('TIM_CLOCKDIVISION_DIV1', '时钟不分频');
  constant('TIM_AUTORELOAD_PRELOAD_ENABLE', '使能 ARR 预装载');
  constant('TIM_AUTORELOAD_PRELOAD_DISABLE', '关闭 ARR 预装载');
  constant('TIM_OCMODE_PWM1', 'PWM 模式 1');
  constant('TIM_OCMODE_PWM2', 'PWM 模式 2');
  constant('TIM_OCPOLARITY_HIGH', 'PWM 高电平有效');
  constant('TIM_OCPOLARITY_LOW', 'PWM 低电平有效');
  constant('TIM_OCFAST_DISABLE', '关闭快速输出');
  constant('TIM_OCFAST_ENABLE', '开启快速输出');
  ['USART1', 'USART2', 'USART3'].forEach(function (u) { constant(u, u + ' 串口实例'); });
  constant('UART_WORDLENGTH_8B', '8 位数据位');
  constant('UART_WORDLENGTH_9B', '9 位数据位');
  constant('UART_STOPBITS_1', '1 位停止位');
  constant('UART_STOPBITS_2', '2 位停止位');
  constant('UART_PARITY_NONE', '无校验');
  constant('UART_PARITY_EVEN', '偶校验');
  constant('UART_PARITY_ODD', '奇校验');
  constant('UART_MODE_TX_RX', '同时启用发送和接收');
  constant('UART_HWCONTROL_NONE', '无硬件流控');
  constant('UART_OVERSAMPLING_16', '16 倍过采样');
  ['ADC1', 'ADC2'].forEach(function (a) { constant(a, a + ' 模数转换器'); });
  constant('ADC_CHANNEL_0', 'ADC 通道 0');
  constant('ADC_CHANNEL_1', 'ADC 通道 1');
  ['I2C1', 'I2C2'].forEach(function (i) { constant(i, i + ' 总线实例'); });
  ['SPI1', 'SPI2'].forEach(function (s) { constant(s, s + ' 总线实例'); });
  constant('HAL_OK', 'HAL 操作成功');
  constant('HAL_ERROR', 'HAL 操作失败');
  constant('HAL_BUSY', 'HAL 设备忙');
  constant('HAL_TIMEOUT', 'HAL 操作超时');
  constant('HAL_MAX_DELAY', 'HAL 最大延时');
  constant('ENABLE', '使能');
  constant('DISABLE', '禁用');
  constant('SET', '置位');
  constant('RESET', '复位');
  constant('NULL', '空指针');
  constant('true', '布尔真（仿真中为 1）');
  constant('false', '布尔假（仿真中为 0）');

  /* ---------- 类型与关键字 ---------- */
  type('uint8_t', '8 位无符号整数');
  type('uint16_t', '16 位无符号整数');
  type('uint32_t', '32 位无符号整数');
  type('uint64_t', '64 位无符号整数');
  type('int8_t', '8 位有符号整数');
  type('int16_t', '16 位有符号整数');
  type('int32_t', '32 位有符号整数');
  type('int', '整数');
  type('char', '字符');
  type('void', '无返回值');
  type('float', '单精度浮点数');
  type('double', '双精度浮点数');
  type('size_t', '无符号长度类型');
  type('GPIO_TypeDef', 'GPIO 寄存器结构体');
  type('GPIO_InitTypeDef', 'GPIO 初始化结构体');
  type('GPIO_PinState', 'GPIO 引脚状态枚举');
  type('TIM_HandleTypeDef', '定时器句柄');
  type('TIM_TypeDef', '定时器寄存器结构体');
  type('UART_HandleTypeDef', '串口句柄');
  type('ADC_HandleTypeDef', 'ADC 句柄');
  type('I2C_HandleTypeDef', 'I2C 句柄');
  type('SPI_HandleTypeDef', 'SPI 句柄');
  type('HAL_StatusTypeDef', 'HAL 返回状态枚举');
  type('IRQn_Type', '中断编号类型');
  keyword('if', '条件判断');
  keyword('else', 'else 分支');
  keyword('for', 'for 循环');
  keyword('while', 'while 循环');
  keyword('do', 'do-while 循环');
  keyword('switch', '多分支选择');
  keyword('case', 'switch 分支');
  keyword('default', '默认分支');
  keyword('break', '跳出循环或 switch');
  keyword('continue', '继续下一次循环');
  keyword('return', '从函数返回');
  keyword('typedef', '类型别名');
  keyword('struct', '结构体');
  keyword('enum', '枚举');
  keyword('union', '联合体');
  keyword('static', '静态存储或文件内可见');
  keyword('const', '只读');
  keyword('volatile', '易变变量');
  keyword('extern', '外部声明');
  keyword('inline', '内联函数');
  keyword('sizeof', '求类型或对象大小');
  keyword('goto', '跳转标签');

  /* ---------- 常用句柄 ---------- */
  handle('huart1', 'USART1 句柄');
  handle('huart2', 'USART2 句柄');
  handle('htim1', 'TIM1 句柄');
  handle('htim2', 'TIM2 句柄');
  handle('htim3', 'TIM3 句柄');
  handle('htim4', 'TIM4 句柄');
  handle('hadc1', 'ADC1 句柄');
  handle('hi2c1', 'I2C1 句柄');
  handle('hspi1', 'SPI1 句柄');
  handle('hiwdg', '独立看门狗句柄');
  handle('hrtc', 'RTC 句柄');

  const STATIC_LABELS = new Set(STATIC_COMPLETIONS.map(function (item) { return item.label; }));
  const LOCAL_EXCLUDE = new Set(['include', 'define', 'undef', 'ifdef', 'ifndef', 'endif', 'pragma', 'error', 'line', 'elif']);

  /* ---------- 结构体成员补全 ---------- */
  function field(name, signature, doc) {
    return { label: name, insert: name, kind: 'field', signature: signature, doc: doc, weight: 90 };
  }
  const TIM_FIELDS = [
    field('Instance', 'TIM_TypeDef *Instance', '定时器实例'),
    field('Init', 'TIM_Base_InitTypeDef Init', '时基初始化结构'),
    field('CCR1', 'uint32_t CCR1', '捕获/比较寄存器 1'),
    field('CCR2', 'uint32_t CCR2', '捕获/比较寄存器 2'),
    field('CCR3', 'uint32_t CCR3', '捕获/比较寄存器 3'),
    field('CCR4', 'uint32_t CCR4', '捕获/比较寄存器 4'),
    field('CNT', 'uint32_t CNT', '当前计数值'),
    field('PSC', 'uint32_t PSC', '预分频器'),
    field('ARR', 'uint32_t ARR', '自动重装值'),
    field('SR', 'uint32_t SR', '状态寄存器'),
    field('CR1', 'uint32_t CR1', '控制寄存器 1'),
    field('CCER', 'uint32_t CCER', '捕获/比较使能寄存器')
  ];
  const TIM_INIT_FIELDS = [
    field('Prescaler', 'uint32_t Prescaler', '预分频值 PSC'),
    field('CounterMode', 'uint32_t CounterMode', '计数方向'),
    field('Period', 'uint32_t Period', '自动重装值 ARR'),
    field('ClockDivision', 'uint32_t ClockDivision', '时钟分频'),
    field('RepetitionCounter', 'uint32_t RepetitionCounter', '重复计数器'),
    field('AutoReloadPreload', 'uint32_t AutoReloadPreload', 'ARR 预装载')
  ];
  const UART_FIELDS = [
    field('Instance', 'USART_TypeDef *Instance', '串口实例'),
    field('Init', 'UART_InitTypeDef Init', '串口初始化结构'),
    field('gState', 'HAL_UART_StateTypeDef gState', '发送状态'),
    field('RxState', 'HAL_UART_StateTypeDef RxState', '接收状态')
  ];
  const UART_INIT_FIELDS = [
    field('BaudRate', 'uint32_t BaudRate', '波特率'),
    field('WordLength', 'uint32_t WordLength', '数据位长度'),
    field('StopBits', 'uint32_t StopBits', '停止位'),
    field('Parity', 'uint32_t Parity', '校验方式'),
    field('Mode', 'uint32_t Mode', '发送/接收模式'),
    field('HwFlowCtl', 'uint32_t HwFlowCtl', '硬件流控'),
    field('OverSampling', 'uint32_t OverSampling', '过采样')
  ];
  const ADC_FIELDS = [
    field('Instance', 'ADC_TypeDef *Instance', 'ADC 实例'),
    field('Init', 'ADC_InitTypeDef Init', 'ADC 初始化结构')
  ];
  const ADC_INIT_FIELDS = [
    field('ClockPrescaler', 'uint32_t ClockPrescaler', 'ADC 时钟分频'),
    field('Resolution', 'uint32_t Resolution', '转换分辨率'),
    field('ScanConvMode', 'uint32_t ScanConvMode', '扫描模式'),
    field('EOCSelection', 'uint32_t EOCSelection', '转换结束选择'),
    field('ContinuousConvMode', 'uint32_t ContinuousConvMode', '连续转换'),
    field('NbrOfConversion', 'uint32_t NbrOfConversion', '转换通道数'),
    field('DiscontinuousConvMode', 'uint32_t DiscontinuousConvMode', '间断转换'),
    field('ExternalTrigConv', 'uint32_t ExternalTrigConv', '外部触发源'),
    field('DataAlign', 'uint32_t DataAlign', '数据对齐'),
    field('DMAContinuousRequests', 'uint32_t DMAContinuousRequests', 'DMA 连续请求')
  ];
  const GPIO_FIELDS = [
    field('MODER', 'uint32_t MODER', '模式寄存器'),
    field('OTYPER', 'uint32_t OTYPER', '输出类型寄存器'),
    field('OSPEEDR', 'uint32_t OSPEEDR', '输出速度寄存器'),
    field('PUPDR', 'uint32_t PUPDR', '上下拉寄存器'),
    field('IDR', 'uint32_t IDR', '输入数据寄存器'),
    field('ODR', 'uint32_t ODR', '输出数据寄存器'),
    field('BSRR', 'uint32_t BSRR', '位设置/复位寄存器'),
    field('LCKR', 'uint32_t LCKR', '配置锁定寄存器'),
    field('AFR', 'uint32_t AFR[2]', '复用功能寄存器'),
    field('BRR', 'uint32_t BRR', '位复位寄存器')
  ];
  const GPIO_INIT_FIELDS = [
    field('Pin', 'uint32_t Pin', '引脚掩码'),
    field('Mode', 'uint32_t Mode', '工作模式'),
    field('Pull', 'uint32_t Pull', '上下拉'),
    field('Speed', 'uint32_t Speed', '输出速度'),
    field('Alternate', 'uint32_t Alternate', '复用功能编号')
  ];
  const I2C_FIELDS = [
    field('Instance', 'I2C_TypeDef *Instance', 'I2C 实例'),
    field('Init', 'I2C_InitTypeDef Init', 'I2C 初始化结构')
  ];
  const SPI_FIELDS = [
    field('Instance', 'SPI_TypeDef *Instance', 'SPI 实例'),
    field('Init', 'SPI_InitTypeDef Init', 'SPI 初始化结构')
  ];

  function membersFor(chain) {
    if (!chain) return null;
    const parts = chain.split(/\.|->/).filter(Boolean);
    if (!parts.length) return null;
    const obj = parts[0];
    if (parts.length === 1) {
      if (/^htim\d+$/.test(obj)) return TIM_FIELDS;
      if (/^huart\d+$/.test(obj)) return UART_FIELDS;
      if (/^hadc\d+$/.test(obj)) return ADC_FIELDS;
      if (/^hi2c\d+$/.test(obj)) return I2C_FIELDS;
      if (/^hspi\d+$/.test(obj)) return SPI_FIELDS;
      if (/^GPIO[A-C]$/.test(obj)) return GPIO_FIELDS;
      return [];
    }
    if (parts.length === 2 && parts[1] === 'Init') {
      if (/^htim\d+$/.test(obj)) return TIM_INIT_FIELDS;
      if (/^huart\d+$/.test(obj)) return UART_INIT_FIELDS;
      if (/^hadc\d+$/.test(obj)) return ADC_INIT_FIELDS;
      if (/^GPIO[A-C]$/.test(obj)) return GPIO_INIT_FIELDS;
    }
    return [];
  }

  function commonPrefix(strings) {
    if (!strings.length) return '';
    let prefix = strings[0];
    for (let i = 1; i < strings.length; i++) {
      while (prefix && strings[i].slice(0, prefix.length) !== prefix) prefix = prefix.slice(0, -1);
      if (!prefix) break;
    }
    return prefix;
  }

  function escapeHtml(text) {
    return String(text == null ? '' : text).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  class CodeEditor {
    constructor(host, options) {
      this.host = host;
      this.options = options || {};
      this.errorLine = 0;
      this.disabled = false;
      this._handlers = {};
      this._comp = null;
      this.popup = null;
      this._caretMirror = null;
      this._completing = false;
      this._build();
      this.setValue(this.options.value || '', true);
      this._bind();
    }

    _build() {
      this.host.innerHTML =
        '<div class="code-editor">' +
          '<div class="code-gutter" aria-hidden="true"></div>' +
          '<div class="code-scroll">' +
            '<div class="code-highlight" aria-hidden="true"><div class="ch-inner"><code></code></div></div>' +
            '<textarea class="code-input" wrap="off" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" aria-label="代码编辑器"></textarea>' +
          '</div>' +
        '</div>';
      this.root = this.host.querySelector('.code-editor');
      this.gutter = this.host.querySelector('.code-gutter');
      this.scroller = this.host.querySelector('.code-scroll');
      this.highlight = this.host.querySelector('.code-highlight');
      this.inner = this.host.querySelector('.ch-inner');
      this.code = this.host.querySelector('.ch-inner code');
      this.textarea = this.host.querySelector('.code-input');
      this.lineHeight = 20.64;
    }

    _bind() {
      const ta = this.textarea;
      this._handlers.input = () => {
        if (this._comp && !this._completing) this._closeCompletion();
        this._render();
        this._syncScroll();
        this._emit('change', ta.value);
      };
      this._handlers.scroll = () => {
        this._syncScroll();
        if (this._comp) this._positionCompletion();
      };
      this._handlers.keydown = (e) => this._onKeyDown(e);
      this._handlers.click = () => {
        this._closeCompletion();
        this._emit('cursor', this.getCursor());
      };
      this._handlers.keyup = () => this._emit('cursor', this.getCursor());
      this._handlers.blur = () => this._closeCompletion();
      this._handlers.compositionstart = () => this._closeCompletion();
      ta.addEventListener('input', this._handlers.input);
      ta.addEventListener('scroll', this._handlers.scroll);
      ta.addEventListener('keydown', this._handlers.keydown);
      ta.addEventListener('click', this._handlers.click);
      ta.addEventListener('keyup', this._handlers.keyup);
      ta.addEventListener('blur', this._handlers.blur);
      ta.addEventListener('compositionstart', this._handlers.compositionstart);
      this._handlers.resize = () => { this._closeCompletion(); this._render(); this._syncScroll(); };
      window.addEventListener('resize', this._handlers.resize);
    }

    _emit(name, payload) {
      if (typeof this.options['on' + name.charAt(0).toUpperCase() + name.slice(1)] === 'function') {
        this.options['on' + name.charAt(0).toUpperCase() + name.slice(1)](payload);
      }
      if (this.options.onEvent) this.options.onEvent(name, payload);
    }

    _onKeyDown(e) {
      if (this.disabled) return;
      const ta = this.textarea;
      const mod = e.ctrlKey || e.metaKey;

      if (e.isComposing) {
        if (this._comp) this._closeCompletion();
        return;
      }
      if (mod && e.key === 'Enter') {
        e.preventDefault();
        this._closeCompletion();
        this._emit('run');
        return;
      }
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        this._closeCompletion();
        this._emit('save');
        return;
      }
      if (mod && e.key === '/') {
        e.preventDefault();
        this._closeCompletion();
        this.toggleComment();
        return;
      }
      if (this._comp) {
        if (e.key === 'Escape') {
          e.preventDefault();
          this._closeCompletion();
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          this._acceptCompletion();
          return;
        }
        if (e.key === 'Tab') {
          if (this._comp.items.length > 1) {
            e.preventDefault();
            this._cycleCompletion(e.shiftKey ? -1 : 1);
            return;
          }
          this._closeCompletion();
        }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          this._cycleCompletion(e.key === 'ArrowDown' ? 1 : -1);
          return;
        }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End' || e.key === 'PageUp' || e.key === 'PageDown') {
          this._closeCompletion();
        } else if (e.key === 'Backspace' || e.key === 'Delete') {
          this._closeCompletion();
        } else if (e.key.length === 1 && !mod && !e.altKey) {
          this._closeCompletion();
        }
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        if (e.shiftKey) this._outdent();
        else if (!this._tryComplete()) this._indent();
        return;
      }
      if (e.key === 'Enter') {
        this._newline(e);
        return;
      }
      if (e.key === 'Backspace' && this._pairBackspace()) {
        e.preventDefault();
        return;
      }
      if (e.key === '}' || e.key === ')' || e.key === ']' || e.key === '"' || e.key === "'") {
        const selStart = ta.selectionStart;
        if (ta.selectionEnd === selStart && ta.value[selStart] === e.key) {
          e.preventDefault();
          ta.setSelectionRange(selStart + 1, selStart + 1);
          return;
        }
      }
      if (e.key === '{' || e.key === '(' || e.key === '[') {
        const pair = { '{': '}', '(': ')', '[': ']' }[e.key];
        if (ta.selectionStart === ta.selectionEnd) {
          e.preventDefault();
          this._insertText(e.key + pair, -1);
          return;
        }
      }
      if (e.key === '"' || e.key === "'") {
        const before = ta.value[ta.selectionStart - 1] || '';
        const allow = !before || /[\s=([{,;:+\-*/%&|!?<>]/.test(before);
        if (ta.selectionStart === ta.selectionEnd && allow) {
          e.preventDefault();
          this._insertText(e.key + e.key, -1);
          return;
        }
        return;
      }
      if (e.key === '}' || e.key === ')' || e.key === ']') {
        // if next char is pair, skip over it; otherwise insert normally
      }
    }

    /* =====================================================
       Tab 补全
       ===================================================== */
    _isCodePosition(pos) {
      const value = this.textarea.value;
      let state = 'code';
      for (let i = 0; i < pos; i++) {
        const c = value.charAt(i);
        const n = value.charAt(i + 1);
        if (state === 'code') {
          if (c === '/' && n === '/') { state = 'line'; i++; }
          else if (c === '/' && n === '*') { state = 'block'; i++; }
          else if (c === '"') state = 'string';
          else if (c === "'") state = 'char';
        } else if (state === 'line') {
          if (c === '\n') state = 'code';
        } else if (state === 'block') {
          if (c === '*' && n === '/') { state = 'code'; i++; }
        } else if (state === 'string' || state === 'char') {
          if (c === '\\') i++;
          else if (state === 'string' && c === '"') state = 'code';
          else if (state === 'char' && c === "'") state = 'code';
        }
      }
      return state === 'code';
    }

    _completionContext() {
      const ta = this.textarea;
      const value = ta.value;
      const caret = ta.selectionStart;
      if (caret !== ta.selectionEnd) return null;
      let start = caret;
      while (start > 0 && /[A-Za-z0-9_]/.test(value.charAt(start - 1))) start--;
      let end = caret;
      while (end < value.length && /[A-Za-z0-9_]/.test(value.charAt(end))) end++;
      const before = value.slice(0, start);
      const m = /([A-Za-z_][A-Za-z0-9_]*(?:\s*(?:\.|->)\s*[A-Za-z_][A-Za-z0-9_]*)*)\s*(?:\.|->)\s*$/.exec(before);
      return {
        start: start,
        end: end,
        prefix: value.slice(start, caret),
        member: !!m,
        chain: m ? m[1].replace(/\s+/g, '') : ''
      };
    }

    _localCandidates(prefix) {
      const value = this.textarea.value;
      const out = [];
      const counts = new Map();
      const fnNames = new Set();
      const defineNames = new Set();
      let m;
      const fnRe = /(?:^|\n)\s*(?:static\s+)?(?:void|int|char|float|double|u?int(?:8|16|32|64)_t|size_t|GPIO_PinState|HAL_StatusTypeDef)\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(/g;
      while ((m = fnRe.exec(value))) fnNames.add(m[1]);
      const defRe = /(?:^|\n)\s*#define\s+([A-Za-z_][A-Za-z0-9_]*)/g;
      while ((m = defRe.exec(value))) defineNames.add(m[1]);
      const wordRe = /\b[A-Za-z_][A-Za-z0-9_]*\b/g;
      while ((m = wordRe.exec(value))) {
        const name = m[0];
        if (name.length < 2 || STATIC_LABELS.has(name) || LOCAL_EXCLUDE.has(name)) continue;
        if (prefix && name.toLowerCase().indexOf(prefix.toLowerCase()) !== 0) continue;
        const rec = counts.get(name);
        if (rec) rec.count++;
        else counts.set(name, { count: 1, first: m.index });
      }
      counts.forEach(function (rec, name) {
        const isFn = fnNames.has(name);
        const isDefine = defineNames.has(name);
        out.push({
          label: name,
          insert: name,
          kind: isFn ? 'fn' : (isDefine ? 'const' : 'var'),
          signature: isFn ? name + '(...)' : name,
          doc: isFn ? '当前文件中的函数' : (isDefine ? '当前文件中的宏' : '当前文件中的标识符'),
          weight: (isFn ? 56 : (isDefine ? 52 : 44)) + Math.min(rec.count, 8)
        });
      });
      return out;
    }

    _sortCandidates(items, prefix) {
      const lower = prefix.toLowerCase();
      return items.sort(function (a, b) {
        const ar = a.label.indexOf(prefix) === 0 ? 0 : (a.label.toLowerCase().indexOf(lower) === 0 ? 1 : 2);
        const br = b.label.indexOf(prefix) === 0 ? 0 : (b.label.toLowerCase().indexOf(lower) === 0 ? 1 : 2);
        if (ar !== br) return ar - br;
        if ((a.weight || 0) !== (b.weight || 0)) return (b.weight || 0) - (a.weight || 0);
        if (a.label.length !== b.label.length) return a.label.length - b.label.length;
        return a.label.localeCompare(b.label, 'en', { numeric: true });
      });
    }

    _buildCandidates(ctx) {
      const prefix = ctx.prefix;
      const lower = prefix.toLowerCase();
      const exact = new Map();
      const loose = new Map();
      const add = function (item) {
        if (exact.has(item.label) || loose.has(item.label)) return;
        if (!prefix || item.label.indexOf(prefix) === 0) {
          exact.set(item.label, item);
          return;
        }
        if (item.label.toLowerCase().indexOf(lower) === 0) loose.set(item.label, item);
      };
      if (ctx.member) {
        const fields = membersFor(ctx.chain) || [];
        fields.forEach(add);
        const items = exact.size ? Array.from(exact.values()) : Array.from(loose.values());
        if (!prefix) return items;
        return this._sortCandidates(items, prefix);
      }
      STATIC_COMPLETIONS.forEach(add);
      this._localCandidates(prefix).forEach(function (item) { if (item.label !== prefix) add(item); });
      return this._sortCandidates(exact.size ? Array.from(exact.values()) : Array.from(loose.values()), prefix);
    }

    _tryComplete() {
      const ta = this.textarea;
      if (ta.selectionStart !== ta.selectionEnd) return false;
      if (!this._isCodePosition(ta.selectionStart)) return false;
      const ctx = this._completionContext();
      if (!ctx) return false;
      if (!ctx.member && ctx.prefix.length < 2) return false;
      const items = this._buildCandidates(ctx);
      if (!items.length) return false;
      if (items.length === 1) {
        if (items[0].label === ctx.prefix) return false;
        this._openCompletion(items, ctx, { committed: true });
        this._replaceCompletionText(items[0].insert || items[0].label);
        return true;
      }
      const lcp = commonPrefix(items.map(function (item) { return item.label; }));
      const grows = lcp.length > ctx.prefix.length && lcp.toLowerCase().indexOf(ctx.prefix.toLowerCase()) === 0;
      if (grows) {
        this._openCompletion(items, ctx, { committed: true });
        this._replaceCompletionText(lcp);
        return true;
      }
      this._openCompletion(items, ctx, { committed: false });
      return true;
    }

    _ensurePopup() {
      if (this.popup) return;
      const el = document.createElement('div');
      el.className = 'code-complete';
      el.hidden = true;
      el.setAttribute('role', 'listbox');
      el.setAttribute('aria-label', '代码补全');
      el.innerHTML =
        '<div class="cc-head"><span class="cc-title">代码补全</span><span class="cc-count"></span></div>' +
        '<div class="cc-list"></div>' +
        '<div class="cc-doc"></div>' +
        '<div class="cc-foot"><span><kbd>Tab</kbd> 切换</span><span><kbd>Enter</kbd> 选中</span><span><kbd>Esc</kbd> 关闭</span></div>';
      this.root.appendChild(el);
      this.popup = el;
      this.compList = el.querySelector('.cc-list');
      this.compCount = el.querySelector('.cc-count');
      this.compDoc = el.querySelector('.cc-doc');
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        const item = e.target.closest ? e.target.closest('.cc-item') : null;
        if (!item) return;
        this._pickCompletion(Number(item.dataset.ccIndex));
      });
    }

    _openCompletion(items, ctx, options) {
      this._ensurePopup();
      const opts = options || {};
      this._comp = {
        items: items,
        index: Math.max(0, Math.min(opts.index || 0, items.length - 1)),
        rangeStart: ctx.start,
        rangeEnd: ctx.end,
        prefix: ctx.prefix,
        committed: !!opts.committed,
        member: ctx.member
      };
      this.popup.hidden = false;
      this._renderCompletion();
      this._positionCompletion();
    }

    _renderCompletion() {
      if (!this._comp || !this.popup) return;
      const comp = this._comp;
      const current = comp.items[comp.index];
      this.compCount.textContent = (comp.index + 1) + ' / ' + comp.items.length;
      this.compList.innerHTML = comp.items.map(function (item, i) {
        const detail = item.kind === 'fn' ? (item.signature || '') : (item.doc || '');
        return '<button type="button" class="cc-item' + (i === comp.index ? ' is-active' : '') + '" role="option" aria-selected="' + (i === comp.index ? 'true' : 'false') + '" data-cc-index="' + i + '" title="' + escapeHtml(item.signature + (item.doc ? ' — ' + item.doc : '')) + '">' +
          '<span class="cc-kind cc-kind-' + item.kind + '">' + (KIND_LABELS[item.kind] || '符号') + '</span>' +
          '<span class="cc-main"><span class="cc-label">' + escapeHtml(item.label) + '</span><span class="cc-detail">' + escapeHtml(detail) + '</span></span>' +
        '</button>';
      }).join('');
      this.compDoc.innerHTML = current
        ? '<code>' + escapeHtml(current.signature || current.label) + '</code>' + (current.doc ? '<span>' + escapeHtml(current.doc) + '</span>' : '')
        : '';
      this._scrollCompletionSelection();
      this._positionCompletion();
    }

    _caretPoint() {
      const ta = this.textarea;
      if (!this._caretMirror) {
        const mirror = document.createElement('div');
        mirror.className = 'code-caret-mirror';
        mirror.setAttribute('aria-hidden', 'true');
        this.root.appendChild(mirror);
        this._caretMirror = mirror;
      }
      const mirror = this._caretMirror;
      const rootRect = this.root.getBoundingClientRect();
      const taRect = ta.getBoundingClientRect();
      const cs = getComputedStyle(ta);
      mirror.style.left = (taRect.left - rootRect.left) + 'px';
      mirror.style.top = (taRect.top - rootRect.top) + 'px';
      mirror.style.width = ta.clientWidth + 'px';
      mirror.textContent = ta.value.slice(0, ta.selectionStart);
      const marker = document.createElement('span');
      marker.textContent = '\u200b';
      mirror.appendChild(marker);
      const mr = marker.getBoundingClientRect();
      const lineHeight = parseFloat(cs.lineHeight) || 20.64;
      return {
        x: (taRect.left - rootRect.left) + (mr.left - taRect.left) - ta.scrollLeft,
        y: (taRect.top - rootRect.top) + (mr.top - taRect.top) - ta.scrollTop,
        lineHeight: lineHeight
      };
    }

    _positionCompletion() {
      if (!this._comp || !this.popup || this.popup.hidden) return;
      const point = this._caretPoint();
      const width = this.root.clientWidth;
      const height = this.root.clientHeight;
      const pw = this.popup.offsetWidth;
      const ph = this.popup.offsetHeight;
      let left = point.x - 8;
      left = Math.max(6, Math.min(left, width - pw - 6));
      let top = point.y + point.lineHeight + 3;
      if (top + ph > height - 6) top = point.y - ph - 3;
      if (top < 6) top = 6;
      this.popup.style.left = left + 'px';
      this.popup.style.top = top + 'px';
    }

    _scrollCompletionSelection() {
      if (!this._comp || !this.compList) return;
      const el = this.compList.children[this._comp.index];
      if (!el) return;
      const er = el.getBoundingClientRect();
      const lr = this.compList.getBoundingClientRect();
      if (er.top < lr.top) this.compList.scrollTop -= (lr.top - er.top);
      else if (er.bottom > lr.bottom) this.compList.scrollTop += (er.bottom - lr.bottom);
    }

    _cycleCompletion(dir) {
      if (!this._comp) return;
      const n = this._comp.items.length;
      if (!n) return;
      this._comp.index = (this._comp.index + dir + n) % n;
      if (this._comp.committed) {
        const item = this._comp.items[this._comp.index];
        this._replaceCompletionText(item.insert || item.label);
        this._renderCompletion();
      } else {
        this._renderCompletion();
      }
    }

    _acceptCompletion() {
      if (!this._comp) return;
      const item = this._comp.items[this._comp.index];
      if (!this._comp.committed && item) this._replaceCompletionText(item.insert || item.label);
      this._closeCompletion();
      this.textarea.focus();
    }

    _pickCompletion(index) {
      if (!this._comp || !Number.isFinite(index)) return;
      if (index < 0 || index >= this._comp.items.length) return;
      this._comp.index = index;
      this._acceptCompletion();
    }

    _replaceCompletionText(text) {
      if (!this._comp) return;
      const comp = this._comp;
      const ta = this.textarea;
      const start = comp.rangeStart;
      const end = comp.rangeEnd;
      ta.focus();
      ta.setSelectionRange(start, end);
      this._completing = true;
      let ok = false;
      try {
        if (document.execCommand) ok = document.execCommand('insertText', false, text);
      } catch (err) { ok = false; }
      if (!ok) {
        ta.setRangeText(text, start, end, 'end');
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      }
      this._completing = false;
      const pos = start + text.length;
      ta.setSelectionRange(pos, pos);
      comp.rangeEnd = pos;
      this._render();
      this._syncScroll();
      this._emit('cursor', this.getCursor());
      this._positionCompletion();
    }

    _closeCompletion() {
      this._comp = null;
      if (this.popup) this.popup.hidden = true;
    }

    _insertText(text, caretOffset) {
      const ta = this.textarea;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      let ok = false;
      try {
        if (document.execCommand) ok = document.execCommand('insertText', false, text);
      } catch (err) { ok = false; }
      if (!ok) {
        ta.setRangeText(text, start, end, 'end');
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (caretOffset) {
        const pos = ta.selectionStart + caretOffset;
        ta.setSelectionRange(pos, pos);
      }
      this._render();
      this._syncScroll();
    }

    _replaceRange(start, end, text, selStart, selEnd) {
      const ta = this.textarea;
      ta.setRangeText(text, start, end, 'end');
      if (selStart != null) ta.setSelectionRange(selStart, selEnd == null ? selStart : selEnd);
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      this._render();
      this._syncScroll();
    }

    _indent() {
      const ta = this.textarea;
      const start = ta.selectionStart, end = ta.selectionEnd;
      const value = ta.value;
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      if (start === end) {
        this._replaceRange(start, end, '    ', start + 4);
        return;
      }
      const before = value.slice(0, lineStart);
      const selected = value.slice(lineStart, end);
      const lines = selected.split('\n');
      const replaced = lines.map(function (line) { return '    ' + line; }).join('\n');
      this._replaceRange(lineStart, end, replaced, start + 4, end + 4 * lines.length);
    }

    _outdent() {
      const ta = this.textarea;
      const value = ta.value;
      let start = ta.selectionStart, end = ta.selectionEnd;
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const selected = value.slice(lineStart, end);
      const lines = selected.split('\n');
      let removedFirst = 0, removedTotal = 0;
      const replaced = lines.map(function (line, i) {
        const m = line.match(/^ {1,4}/);
        const n = m ? m[0].length : 0;
        removedTotal += n;
        if (i === 0) removedFirst = n;
        return line.slice(n);
      }).join('\n');
      this._replaceRange(lineStart, end, replaced, Math.max(lineStart, start - removedFirst), end - removedTotal);
    }

    _newline(e) {
      const ta = this.textarea;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const value = ta.value;
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const line = value.slice(lineStart, start);
      let indent = (line.match(/^[ \t]*/) || [''])[0];
      const before = value[start - 1];
      const after = value[end];
      e.preventDefault();
      if (before === '{' && after === '}') {
        const insert = '\n' + indent + '    \n' + indent;
        this._replaceRange(start, end, insert, start + 1 + indent.length + 4);
      } else {
        if (before === '{') indent += '    ';
        this._replaceRange(start, end, '\n' + indent, start + 1 + indent.length);
      }
    }

    _pairBackspace() {
      const ta = this.textarea;
      const pos = ta.selectionStart;
      if (pos !== ta.selectionEnd) return false;
      const pairs = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'" };
      const prev = ta.value[pos - 1], next = ta.value[pos];
      if (pairs[prev] && pairs[prev] === next) {
        this._replaceRange(pos - 1, pos + 1, '', pos - 1);
        return true;
      }
      return false;
    }

    toggleComment() {
      const ta = this.textarea;
      const value = ta.value;
      const start = ta.selectionStart, end = ta.selectionEnd;
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const lastLineEnd = value.indexOf('\n', end) === -1 ? value.length : value.indexOf('\n', end);
      const block = value.slice(lineStart, lastLineEnd);
      const lines = block.split('\n');
      const nonEmpty = lines.filter(l => l.trim());
      const allCommented = nonEmpty.length > 0 && nonEmpty.every(l => /^\s*\/\//.test(l));
      const replaced = lines.map(function (line) {
        if (!line.trim()) return line;
        if (allCommented) return line.replace(/^(\s*)\/\/\s?/, '$1');
        return line.replace(/^(\s*)/, '$1// ');
      }).join('\n');
      this._replaceRange(lineStart, lastLineEnd, replaced, lineStart, lineStart + replaced.length);
    }

    _render() {
      const value = this.textarea.value;
      const lines = HAL.highlightLines(value, 'c');
      this.code.innerHTML = lines.map(function (line, idx) {
        return '<span class="code-line' + (idx + 1 === this.errorLine ? ' is-error' : '') + '">' + (line || ' ') + '</span>';
      }, this).join('');
      this._renderGutter(lines.length);
      this._syncScroll();
      // preserve scroll positions after DOM updates
    }

    _renderGutter(count) {
      if (this._gutterCount === count) {
        if (this.errorLine) {
          const els = this.gutter.children;
          for (let i = 0; i < els.length; i++) els[i].classList.toggle('is-error', i + 1 === this.errorLine);
        }
        return;
      }
      this._gutterCount = count;
      let html = '';
      for (let i = 1; i <= count; i++) {
        html += '<div class="gutter-line' + (i === this.errorLine ? ' is-error' : '') + '">' + i + '</div>';
      }
      this.gutter.innerHTML = html;
      this.gutter.scrollTop = this.textarea.scrollTop;
    }

    _syncScroll() {
      const ta = this.textarea;
      this.inner.style.transform = 'translate(' + (-ta.scrollLeft) + 'px,' + (-ta.scrollTop) + 'px)';
      this.gutter.scrollTop = ta.scrollTop;
    }

    setValue(value, silent) {
      this._closeCompletion();
      this.textarea.value = value == null ? '' : value;
      this.errorLine = 0;
      this._gutterCount = -1;
      this._render();
      this._syncScroll();
      this.textarea.setSelectionRange(0, 0);
      this.textarea.scrollTop = 0;
      this.textarea.scrollLeft = 0;
      this._syncScroll();
      if (!silent) this._emit('change', this.textarea.value);
    }

    getValue() { return this.textarea.value; }

    focus() { this.textarea.focus(); }

    setReadOnly(flag) {
      this.disabled = !!flag;
      if (flag) this._closeCompletion();
      this.textarea.readOnly = !!flag;
    }

    setError(line, message) {
      this.errorLine = Number(line) || 0;
      this._render();
      if (this.errorLine > 0) {
        const y = Math.max(0, (this.errorLine - 3) * this.lineHeight);
        this.textarea.scrollTop = y;
        this._syncScroll();
      }
    }

    clearError() {
      if (!this.errorLine) return;
      this.errorLine = 0;
      this._render();
    }

    getCursor() {
      const v = this.textarea.value;
      const pos = this.textarea.selectionStart;
      const before = v.slice(0, pos);
      const line = before.split('\n').length;
      const col = pos - before.lastIndexOf('\n');
      return { line: line, column: col, index: pos, selected: this.textarea.selectionEnd - pos };
    }

    goToLine(line) {
      const v = this.textarea.value;
      const lines = v.split('\n');
      let pos = 0;
      for (let i = 0; i < Math.min(line - 1, lines.length); i++) pos += lines[i].length + 1;
      this.textarea.focus();
      this.textarea.setSelectionRange(pos, Math.min(pos + (lines[line - 1] || '').length, v.length));
      const y = Math.max(0, (line - 3) * this.lineHeight);
      this.textarea.scrollTop = y;
      this._syncScroll();
    }

    destroy() {
      const ta = this.textarea;
      ta.removeEventListener('input', this._handlers.input);
      ta.removeEventListener('scroll', this._handlers.scroll);
      ta.removeEventListener('keydown', this._handlers.keydown);
      ta.removeEventListener('click', this._handlers.click);
      ta.removeEventListener('keyup', this._handlers.keyup);
      ta.removeEventListener('blur', this._handlers.blur);
      ta.removeEventListener('compositionstart', this._handlers.compositionstart);
      window.removeEventListener('resize', this._handlers.resize);
      this._comp = null;
      this.popup = null;
      this._caretMirror = null;
      this.host.innerHTML = '';
    }
  }

  HAL.CodeEditor = CodeEditor;
  HAL.createCodeEditor = function (host, options) { return new CodeEditor(host, options); };
})();
