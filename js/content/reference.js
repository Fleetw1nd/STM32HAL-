/* =========================================================
   HAL 工坊 · HAL 函数速查数据
   ========================================================= */
(function () {
  'use strict';

  const HAL_REF_CATEGORIES = [
    { id: 'all', name: '全部', icon: 'grid' },
    { id: 'system', name: '系统 / 时钟', icon: 'chip' },
    { id: 'gpio', name: 'GPIO / EXTI', icon: 'zap' },
    { id: 'tim', name: 'TIM / PWM', icon: 'clock' },
    { id: 'uart', name: 'UART', icon: 'terminal' },
    { id: 'adc', name: 'ADC', icon: 'gauge' },
    { id: 'i2c', name: 'I2C', icon: 'link' },
    { id: 'spi', name: 'SPI', icon: 'activity' },
    { id: 'dma', name: 'DMA', icon: 'layers' },
    { id: 'system2', name: 'IWDG / RTC', icon: 'settings' }
  ];

  const functions = [
    /* ---------- system ---------- */
    { cat: 'system', name: 'HAL_Init', sig: 'HAL_StatusTypeDef HAL_Init(void)', desc: '初始化 HAL 库、SysTick 时基、Flash 预取和 NVIC 优先级分组。', detail: 'CubeMX 生成的 main() 第一句。HAL_Delay 依赖它配置的 SysTick。' },
    { cat: 'system', name: 'HAL_Delay', sig: 'void HAL_Delay(uint32_t Delay)', desc: '毫秒级阻塞延时。', detail: '延时期间主循环停止，中断仍可响应。不要在中断回调中使用。' },
    { cat: 'system', name: 'HAL_GetTick', sig: 'uint32_t HAL_GetTick(void)', desc: '获取 HAL 启动后的毫秒计数。', detail: '常用于非阻塞定时与超时判断。32 位约 49.7 天回绕，用无符号减法比较。' },
    { cat: 'system', name: 'HAL_IncTick', sig: 'void HAL_IncTick(void)', desc: '递增 HAL 的毫秒计数。', detail: '通常由 SysTick 中断调用。自定义时基时可能需要调整。' },
    { cat: 'system', name: 'HAL_RCC_OscConfig', sig: 'HAL_StatusTypeDef HAL_RCC_OscConfig(RCC_OscInitTypeDef *init)', desc: '配置 HSE/HSI/LSE/LSI 与 PLL。', detail: '会等待振荡器稳定，失败返回 HAL_ERROR/HAL_TIMEOUT。' },
    { cat: 'system', name: 'HAL_RCC_ClockConfig', sig: 'HAL_StatusTypeDef HAL_RCC_ClockConfig(RCC_ClkInitTypeDef *init, uint32_t Latency)', desc: '配置 SYSCLK、AHB/APB 分频与 Flash 等待周期。', detail: '72MHz 时 Flash latency 通常为 2。CubeMX 自动生成。' },
    { cat: 'system', name: 'HAL_RCC_GetHCLKFreq', sig: 'uint32_t HAL_RCC_GetHCLKFreq(void)', desc: '获取当前 HCLK 频率。', detail: '还有 GetPCLK1Freq、GetPCLK2Freq、GetSysClockFreq。' },
    { cat: 'system', name: 'HAL_NVIC_SetPriority', sig: 'void HAL_NVIC_SetPriority(IRQn_Type IRQn, uint32_t PreemptPriority, uint32_t SubPriority)', desc: '设置中断抢占/子优先级。', detail: '数值越小优先级越高。必须在 EnableIRQ 前设置。' },
    { cat: 'system', name: 'HAL_NVIC_EnableIRQ', sig: 'void HAL_NVIC_EnableIRQ(IRQn_Type IRQn)', desc: '使能 NVIC 中断通道。', detail: '外设内部中断使能与 NVIC 使能是两道门，缺一不可。' },
    { cat: 'system', name: 'HAL_NVIC_DisableIRQ', sig: 'void HAL_NVIC_DisableIRQ(IRQn_Type IRQn)', desc: '关闭 NVIC 中断通道。', detail: '不会自动清外设挂起标志，也不会清 NVIC 挂起位；重新使能前建议两层都清，否则可能立刻进入中断。' },
    { cat: 'system', name: 'HAL_NVIC_SystemReset', sig: 'void HAL_NVIC_SystemReset(void)', desc: '软件复位芯片。', detail: '常用于错误恢复或升级后重启。必要状态先保存。' },

    /* ---------- gpio ---------- */
    { cat: 'gpio', name: 'HAL_GPIO_Init', sig: 'void HAL_GPIO_Init(GPIO_TypeDef *GPIOx, GPIO_InitTypeDef *init)', desc: '初始化一个或多个 GPIO。', detail: '可同时配置多个引脚。调用前必须使能对应端口时钟。' },
    { cat: 'gpio', name: 'HAL_GPIO_WritePin', sig: 'void HAL_GPIO_WritePin(GPIO_TypeDef *GPIOx, uint16_t Pin, GPIO_PinState State)', desc: '设置引脚输出电平。', detail: 'State 取 GPIO_PIN_SET 或 GPIO_PIN_RESET。开漏写 SET 只是释放总线。' },
    { cat: 'gpio', name: 'HAL_GPIO_ReadPin', sig: 'GPIO_PinState HAL_GPIO_ReadPin(GPIO_TypeDef *GPIOx, uint16_t Pin)', desc: '读取引脚当前电平。', detail: '无消抖，读到的是调用瞬间的电平。悬空输入读数无意义。' },
    { cat: 'gpio', name: 'HAL_GPIO_TogglePin', sig: 'void HAL_GPIO_TogglePin(GPIO_TypeDef *GPIOx, uint16_t Pin)', desc: '翻转输出电平。', detail: '基于 ODR 当前值取反，不是原子操作，多处控制同一引脚要谨慎。' },
    { cat: 'gpio', name: 'HAL_GPIO_DeInit', sig: 'void HAL_GPIO_DeInit(GPIO_TypeDef *GPIOx, uint32_t Pin)', desc: '恢复 GPIO 为复位默认状态。', detail: '恢复后通常为浮空输入，外部电路可能产生意外电平。' },
    { cat: 'gpio', name: 'HAL_GPIO_EXTI_IRQHandler', sig: 'void HAL_GPIO_EXTI_IRQHandler(uint16_t Pin)', desc: 'EXTI 中断分发，清标志并调用回调。', detail: '由 EXTIx_IRQHandler 调用，用户一般不需要手动调用。' },
    { cat: 'gpio', name: 'HAL_GPIO_EXTI_Callback', sig: '__weak void HAL_GPIO_EXTI_Callback(uint16_t Pin)', desc: '用户实现的 EXTI 回调。', detail: '运行在中断上下文，只做轻量处理或置标志。用 GPIO_Pin 判断来源。' },

    /* ---------- tim ---------- */
    { cat: 'tim', name: 'HAL_TIM_Base_Init', sig: 'HAL_StatusTypeDef HAL_TIM_Base_Init(TIM_HandleTypeDef *htim)', desc: '初始化定时器时基。', detail: '配置 PSC、ARR、计数模式等，但不会启动计数。' },
    { cat: 'tim', name: 'HAL_TIM_Base_Start', sig: 'HAL_StatusTypeDef HAL_TIM_Base_Start(TIM_HandleTypeDef *htim)', desc: '启动计数，不开启更新中断。', detail: '适合只做硬件计数或触发其他外设。' },
    { cat: 'tim', name: 'HAL_TIM_Base_Start_IT', sig: 'HAL_StatusTypeDef HAL_TIM_Base_Start_IT(TIM_HandleTypeDef *htim)', desc: '启动计数并开启更新中断。', detail: '更新事件触发 PeriodElapsedCallback。只初始化不启动，回调不会执行。' },
    { cat: 'tim', name: 'HAL_TIM_Base_Stop_IT', sig: 'HAL_StatusTypeDef HAL_TIM_Base_Stop_IT(TIM_HandleTypeDef *htim)', desc: '停止计数并关闭更新中断。', detail: '计数器值保留，重新启动会从当前值继续。' },
    { cat: 'tim', name: 'HAL_TIM_PeriodElapsedCallback', sig: '__weak void HAL_TIM_PeriodElapsedCallback(TIM_HandleTypeDef *htim)', desc: '定时器更新回调。', detail: '多个定时器共用，必须用 htim->Instance 区分。禁止阻塞。' },
    { cat: 'tim', name: 'HAL_TIM_PWM_Start', sig: 'HAL_StatusTypeDef HAL_TIM_PWM_Start(TIM_HandleTypeDef *htim, uint32_t Channel)', desc: '启动指定通道 PWM 输出。', detail: 'CubeMX 初始化后必须调用才会输出。可分别启动不同通道。' },
    { cat: 'tim', name: 'HAL_TIM_PWM_Stop', sig: 'HAL_StatusTypeDef HAL_TIM_PWM_Stop(TIM_HandleTypeDef *htim, uint32_t Channel)', desc: '停止指定通道 PWM。', detail: '停止后建议手动确定引脚电平，避免负载误动作。' },
    { cat: 'tim', name: 'HAL_TIM_PWM_ConfigChannel', sig: 'HAL_StatusTypeDef HAL_TIM_PWM_ConfigChannel(TIM_HandleTypeDef *htim, TIM_OC_InitTypeDef *cfg, uint32_t Channel)', desc: '配置 PWM 模式、脉宽、极性。', detail: 'CubeMX 生成初始化时调用。修改后通常需重新启动。' },
    { cat: 'tim', name: '__HAL_TIM_SET_COMPARE', sig: '__HAL_TIM_SET_COMPARE(TIM_HandleTypeDef *htim, uint32_t Channel, uint32_t Compare)', desc: '设置 CCR，改变占空比。', detail: '运行中修改通常不需要重启 PWM。值范围约 0～ARR+1。' },
    { cat: 'tim', name: '__HAL_TIM_GET_COMPARE', sig: '__HAL_TIM_GET_COMPARE(TIM_HandleTypeDef *htim, uint32_t Channel)', desc: '读取 CCR 当前值。', detail: '输入捕获模式下返回捕获值。' },
    { cat: 'tim', name: '__HAL_TIM_SET_AUTORELOAD', sig: '__HAL_TIM_SET_AUTORELOAD(TIM_HandleTypeDef *htim, uint32_t Value)', desc: '修改 ARR。', detail: '若开启预装载，新值在下一个更新事件生效。' },
    { cat: 'tim', name: '__HAL_TIM_GET_COUNTER', sig: '__HAL_TIM_GET_COUNTER(TIM_HandleTypeDef *htim)', desc: '读取当前 CNT。', detail: '宏，开销很小。注意计数器位宽和溢出。' },
    { cat: 'tim', name: 'HAL_TIM_IC_Start_IT', sig: 'HAL_StatusTypeDef HAL_TIM_IC_Start_IT(TIM_HandleTypeDef *htim, uint32_t Channel)', desc: '启动输入捕获中断。', detail: '捕获回调中读取 CCR，可测频率/脉宽。' },

    /* ---------- uart ---------- */
    { cat: 'uart', name: 'HAL_UART_Init', sig: 'HAL_StatusTypeDef HAL_UART_Init(UART_HandleTypeDef *huart)', desc: '初始化串口。', detail: '配置波特率、字长、校验、停止位、流控，调用 MSP 初始化 GPIO/NVIC。' },
    { cat: 'uart', name: 'HAL_UART_Transmit', sig: 'HAL_StatusTypeDef HAL_UART_Transmit(UART_HandleTypeDef *huart, uint8_t *pData, uint16_t Size, uint32_t Timeout)', desc: '阻塞发送。', detail: '等待所有数据写入或超时。大数据优先 DMA。' },
    { cat: 'uart', name: 'HAL_UART_Receive', sig: 'HAL_StatusTypeDef HAL_UART_Receive(UART_HandleTypeDef *huart, uint8_t *pData, uint16_t Size, uint32_t Timeout)', desc: '阻塞接收指定长度。', detail: '收满 Size 或超时返回。固定长度不明确时不要死等。' },
    { cat: 'uart', name: 'HAL_UART_Transmit_IT', sig: 'HAL_StatusTypeDef HAL_UART_Transmit_IT(UART_HandleTypeDef *huart, uint8_t *pData, uint16_t Size)', desc: '中断发送。', detail: '立即返回，全部发完调用 TxCpltCallback。缓冲区在完成前保持有效。' },
    { cat: 'uart', name: 'HAL_UART_Receive_IT', sig: 'HAL_StatusTypeDef HAL_UART_Receive_IT(UART_HandleTypeDef *huart, uint8_t *pData, uint16_t Size)', desc: '中断接收。', detail: '收到 Size 字节后调用 RxCpltCallback。只收一次，需重新启动。' },
    { cat: 'uart', name: 'HAL_UART_Transmit_DMA', sig: 'HAL_StatusTypeDef HAL_UART_Transmit_DMA(UART_HandleTypeDef *huart, uint8_t *pData, uint16_t Size)', desc: 'DMA 发送。', detail: 'CPU 不逐字节搬运，完成后回调。发送期间不能修改缓冲区。' },
    { cat: 'uart', name: 'HAL_UART_Receive_DMA', sig: 'HAL_StatusTypeDef HAL_UART_Receive_DMA(UART_HandleTypeDef *huart, uint8_t *pData, uint16_t Size)', desc: 'DMA 接收指定长度。', detail: '普通模式收满即停；循环模式持续覆盖缓冲区。' },
    { cat: 'uart', name: 'HAL_UARTEx_ReceiveToIdle_DMA', sig: 'HAL_StatusTypeDef HAL_UARTEx_ReceiveToIdle_DMA(UART_HandleTypeDef *huart, uint8_t *pData, uint16_t Size)', desc: 'DMA + 空闲线检测，适合不定长数据。', detail: '触发 HAL_UARTEx_RxEventCallback。较老 HAL 可能没有该函数。' },
    { cat: 'uart', name: 'HAL_UART_RxCpltCallback', sig: '__weak void HAL_UART_RxCpltCallback(UART_HandleTypeDef *huart)', desc: '接收完成回调。', detail: '中断/DMA 收满指定长度时调用。不要在回调里做复杂解析。' },
    { cat: 'uart', name: 'HAL_UART_TxCpltCallback', sig: '__weak void HAL_UART_TxCpltCallback(UART_HandleTypeDef *huart)', desc: '发送完成回调。', detail: '并不代表对方已收到，只表示本机发送流程完成。' },
    { cat: 'uart', name: 'HAL_UART_ErrorCallback', sig: '__weak void HAL_UART_ErrorCallback(UART_HandleTypeDef *huart)', desc: '错误回调。', detail: '处理 ORE/FE/NE/PE 等错误，必要时清除标志并重启接收。' },
    { cat: 'uart', name: 'HAL_UART_Abort', sig: 'HAL_StatusTypeDef HAL_UART_Abort(UART_HandleTypeDef *huart)', desc: '中止当前收发。', detail: '错误恢复或重新开始通信时使用，之后需重启接收。' },

    /* ---------- adc ---------- */
    { cat: 'adc', name: 'HAL_ADC_Init', sig: 'HAL_StatusTypeDef HAL_ADC_Init(ADC_HandleTypeDef *hadc)', desc: '初始化 ADC。', detail: '配置分辨率、扫描、连续转换、对齐方式等。' },
    { cat: 'adc', name: 'HAL_ADC_Start', sig: 'HAL_StatusTypeDef HAL_ADC_Start(ADC_HandleTypeDef *hadc)', desc: '启动 ADC 转换。', detail: '单次模式每次都要启动；连续模式启动一次持续转换。' },
    { cat: 'adc', name: 'HAL_ADC_PollForConversion', sig: 'HAL_StatusTypeDef HAL_ADC_PollForConversion(ADC_HandleTypeDef *hadc, uint32_t Timeout)', desc: '轮询等待转换完成。', detail: '返回 HAL_OK 后可读值。不要在中断里用很长的超时。' },
    { cat: 'adc', name: 'HAL_ADC_GetValue', sig: 'uint32_t HAL_ADC_GetValue(ADC_HandleTypeDef *hadc)', desc: '读取转换结果。', detail: '12 位右对齐时范围 0～4095。多通道需确认当前通道。' },
    { cat: 'adc', name: 'HAL_ADC_Start_DMA', sig: 'HAL_StatusTypeDef HAL_ADC_Start_DMA(ADC_HandleTypeDef *hadc, uint32_t *pData, uint32_t Length)', desc: '启动 ADC + DMA。', detail: '适合多通道连续采样。注意缓冲区元素宽度与 DMA 配置一致。' },
    { cat: 'adc', name: 'HAL_ADC_Stop', sig: 'HAL_StatusTypeDef HAL_ADC_Stop(ADC_HandleTypeDef *hadc)', desc: '停止 ADC。', detail: '单次采样后调用可省电。连续模式停止后需重新启动。' },
    { cat: 'adc', name: 'HAL_ADC_ConvCpltCallback', sig: '__weak void HAL_ADC_ConvCpltCallback(ADC_HandleTypeDef *hadc)', desc: 'ADC 转换完成回调。', detail: '中断/DMA 模式下使用，处理数据或重启转换。' },

    /* ---------- i2c ---------- */
    { cat: 'i2c', name: 'HAL_I2C_Init', sig: 'HAL_StatusTypeDef HAL_I2C_Init(I2C_HandleTypeDef *hi2c)', desc: '初始化 I2C 主机/从机。', detail: '配置时钟速度、地址模式、时钟拉伸等。引脚需复用开漏加外部上拉。' },
    { cat: 'i2c', name: 'HAL_I2C_Master_Transmit', sig: 'HAL_StatusTypeDef HAL_I2C_Master_Transmit(I2C_HandleTypeDef *hi2c, uint16_t DevAddress, uint8_t *pData, uint16_t Size, uint32_t Timeout)', desc: '主机阻塞发送。', detail: 'DevAddress 通常是 7 位地址左移后的 8 位地址。' },
    { cat: 'i2c', name: 'HAL_I2C_Master_Receive', sig: 'HAL_StatusTypeDef HAL_I2C_Master_Receive(I2C_HandleTypeDef *hi2c, uint16_t DevAddress, uint8_t *pData, uint16_t Size, uint32_t Timeout)', desc: '主机阻塞接收。', detail: '自动发送地址读位、接收、NACK、STOP。' },
    { cat: 'i2c', name: 'HAL_I2C_Mem_Write', sig: 'HAL_StatusTypeDef HAL_I2C_Mem_Write(I2C_HandleTypeDef *hi2c, uint16_t DevAddress, uint16_t MemAddress, uint16_t MemAddSize, uint8_t *pData, uint16_t Size, uint32_t Timeout)', desc: '写设备寄存器/存储地址。', detail: 'MemAddSize 可选 8/16 位。EEPROM 写后需要等待内部写周期。' },
    { cat: 'i2c', name: 'HAL_I2C_Mem_Read', sig: 'HAL_StatusTypeDef HAL_I2C_Mem_Read(I2C_HandleTypeDef *hi2c, uint16_t DevAddress, uint16_t MemAddress, uint16_t MemAddSize, uint8_t *pData, uint16_t Size, uint32_t Timeout)', desc: '读设备寄存器/存储地址。', detail: '内部完成写地址 + 重复 START + 读数据时序。' },
    { cat: 'i2c', name: 'HAL_I2C_IsDeviceReady', sig: 'HAL_StatusTypeDef HAL_I2C_IsDeviceReady(I2C_HandleTypeDef *hi2c, uint16_t DevAddress, uint32_t Trials, uint32_t Timeout)', desc: '检测设备是否应答。', detail: '常用于地址扫描和 EEPROM 写周期轮询。' },
    { cat: 'i2c', name: 'HAL_I2C_MemRxCpltCallback', sig: '__weak void HAL_I2C_MemRxCpltCallback(I2C_HandleTypeDef *hi2c)', desc: '中断/DMA 寄存器读取完成回调。', detail: '使用中断或 DMA 方式时触发。' },

    /* ---------- spi ---------- */
    { cat: 'spi', name: 'HAL_SPI_Init', sig: 'HAL_StatusTypeDef HAL_SPI_Init(SPI_HandleTypeDef *hspi)', desc: '初始化 SPI。', detail: '配置主机/从机、数据大小、CPOL/CPHA、预分频、位序。' },
    { cat: 'spi', name: 'HAL_SPI_Transmit', sig: 'HAL_StatusTypeDef HAL_SPI_Transmit(SPI_HandleTypeDef *hspi, uint8_t *pData, uint16_t Size, uint32_t Timeout)', desc: '主机阻塞发送。', detail: '片选需要软件控制。发送前后拉低/拉高 CS。' },
    { cat: 'spi', name: 'HAL_SPI_Receive', sig: 'HAL_StatusTypeDef HAL_SPI_Receive(SPI_HandleTypeDef *hspi, uint8_t *pData, uint16_t Size, uint32_t Timeout)', desc: '主机阻塞接收。', detail: '主机发送 dummy 数据产生时钟。通常要先发命令/地址。' },
    { cat: 'spi', name: 'HAL_SPI_TransmitReceive', sig: 'HAL_StatusTypeDef HAL_SPI_TransmitReceive(SPI_HandleTypeDef *hspi, uint8_t *pTx, uint8_t *pRx, uint16_t Size, uint32_t Timeout)', desc: '全双工同时收发。', detail: '发送和接收长度相同，适合 SPI 传感器。' },
    { cat: 'spi', name: 'HAL_SPI_Transmit_DMA', sig: 'HAL_StatusTypeDef HAL_SPI_Transmit_DMA(SPI_HandleTypeDef *hspi, uint8_t *pData, uint16_t Size)', desc: 'DMA 发送。', detail: '适合大量数据。传输完成前缓冲区不能修改。' },
    { cat: 'spi', name: 'HAL_SPI_TransmitReceive_DMA', sig: 'HAL_StatusTypeDef HAL_SPI_TransmitReceive_DMA(SPI_HandleTypeDef *hspi, uint8_t *pTx, uint8_t *pRx, uint16_t Size)', desc: 'DMA 全双工收发。', detail: '屏幕刷新、Flash 高速读写常用。' },

    /* ---------- dma ---------- */
    { cat: 'dma', name: 'HAL_DMA_Start', sig: 'HAL_StatusTypeDef HAL_DMA_Start(DMA_HandleTypeDef *hdma, uint32_t Src, uint32_t Dst, uint32_t Length)', desc: '启动 DMA 传输。', detail: '底层 API，外设 HAL 函数内部通常已调用。' },
    { cat: 'dma', name: 'HAL_DMA_Abort', sig: 'HAL_StatusTypeDef HAL_DMA_Abort(DMA_HandleTypeDef *hdma)', desc: '中止 DMA。', detail: '重新配置或错误恢复时使用。' },
    { cat: 'dma', name: 'HAL_DMA_IRQHandler', sig: 'void HAL_DMA_IRQHandler(DMA_HandleTypeDef *hdma)', desc: 'DMA 中断处理入口。', detail: '由 DMAx_Channelx_IRQHandler 调用，处理完成/半传输/错误。' },

    /* ---------- iwdg rtc ---------- */
    { cat: 'system2', name: 'HAL_IWDG_Init', sig: 'HAL_StatusTypeDef HAL_IWDG_Init(IWDG_HandleTypeDef *hiwdg)', desc: '初始化并启动独立看门狗。', detail: '启动后通常无法停止。配置预分频与重装载值。' },
    { cat: 'system2', name: 'HAL_IWDG_Refresh', sig: 'HAL_StatusTypeDef HAL_IWDG_Refresh(IWDG_HandleTypeDef *hiwdg)', desc: '喂狗。', detail: '必须在超时前调用，且只在系统关键任务健康时调用。' },
    { cat: 'system2', name: 'HAL_RTC_SetTime', sig: 'HAL_StatusTypeDef HAL_RTC_SetTime(RTC_HandleTypeDef *hrtc, RTC_TimeTypeDef *time, uint32_t Format)', desc: '设置 RTC 时间。', detail: 'Format 可为 BIN 或 BCD。F1 的 RTC 是 V1 版本，日期由软件保存在 SRAM；如果日期也要改，记得同步调用 SetDate。' },
    { cat: 'system2', name: 'HAL_RTC_GetTime', sig: 'HAL_StatusTypeDef HAL_RTC_GetTime(RTC_HandleTypeDef *hrtc, RTC_TimeTypeDef *time, uint32_t Format)', desc: '读取 RTC 时间。', detail: 'F1 的日期不是硬件日历，而是软件保存在 SRAM 里的值；习惯上 GetTime 和 GetDate 成对调用，保证时间与日期一致。' },
    { cat: 'system2', name: 'HAL_RTC_SetDate', sig: 'HAL_StatusTypeDef HAL_RTC_SetDate(RTC_HandleTypeDef *hrtc, RTC_DateTypeDef *date, uint32_t Format)', desc: '设置 RTC 日期。', detail: 'Year 通常为 0～99，对应 2000～2099。F1 的日期存在 SRAM，掉电或进 STOP/STANDBY 后可能丢失，建议存入备份寄存器并在启动时恢复。' },
    { cat: 'system2', name: 'HAL_RTC_GetDate', sig: 'HAL_StatusTypeDef HAL_RTC_GetDate(RTC_HandleTypeDef *hrtc, RTC_DateTypeDef *date, uint32_t Format)', desc: '读取 RTC 日期。', detail: '与 GetTime 成对使用；F1 的日期由软件保存在 SRAM，具体内部实现随 HAL 版本略有差异。' },
    { cat: 'system2', name: 'HAL_PWR_EnterSTOPMode', sig: 'void HAL_PWR_EnterSTOPMode(uint32_t Regulator, uint8_t STOPEntry)', desc: '进入 STOP 低功耗模式。', detail: '唤醒后系统时钟可能回退到 HSI，需要重新配置。' },
    { cat: 'system2', name: 'HAL_PWR_EnterSTANDBYMode', sig: 'void HAL_PWR_EnterSTANDBYMode(void)', desc: '进入 STANDBY 模式。', detail: 'RAM 丢失，唤醒相当于复位。必要数据保存到备份域。' }
  ];

  window.HAL_REF_CATEGORIES = HAL_REF_CATEGORIES;
  window.HAL_REFERENCE = functions;
})();
