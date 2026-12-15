/* =========================================================
   HAL 工坊 · lab-templates.js
   示例电路与配套 main.c
   ========================================================= */
(function () {
  'use strict';
  const HAL = window.HAL;
  const raw = String.raw;

  function C(type, id, x, y, props, plugged) {
    const def = HAL.COMPONENT_DEFS[type];
    return {
      type: type, id: id, x: x, y: y,
      plugged: !!plugged, holes: {},
      props: Object.assign({}, def.defaults || {}, props || {}),
      sim: {}
    };
  }
  function B(pin) { return { kind: 'board', pin: pin }; }
  function P(id, pin) { return { kind: 'comp', id: id, pin: pin }; }
  let wireSeq = 0;
  function W(from, to) { wireSeq++; return { id: 'w' + wireSeq, from: from, to: to }; }

  function build(components, wires, breadboard) {
    wireSeq = 0;
    return { components: components, wires: wires.filter(Boolean), breadboard: breadboard || { enabled: false } };
  }

  const T = {};

  T['led-blink'] = {
    name: '板载 LED 闪烁',
    level: '入门',
    desc: '无需外部接线，用 PC13 板载 LED 验证仿真流程。',
    tips: 'PC13 是低电平点亮。运行后观察板子右上角的 LED。',
    build: function () { return build([], []); },
    code: raw`#include "main.h"

int main(void)
{
  HAL_Init();
  SystemClock_Config();
  MX_GPIO_Init();

  while (1)
  {
    /* 蓝板 PC13 LED 低电平点亮 */
    HAL_GPIO_TogglePin(GPIOC, GPIO_PIN_13);
    HAL_Delay(500);
  }
}`
  };

  T['button-poll'] = {
    name: '按键轮询控制 LED',
    level: '入门',
    desc: 'PB0 接按键到 GND，PA0 接 LED。用 30ms 时间戳消抖。',
    tips: '点击画布上的按键模拟按下。LED 另一端接 GND，高电平点亮。',
    build: function () {
      return build(
        [C('button', 'btn1', 112, 214), C('led', 'led1', 112, 376)],
        [
          W(B('PB0'), P('btn1', '1')), W(B('GND'), P('btn1', '2')),
          W(B('PA0'), P('led1', 'A')), W(B('GND'), P('led1', 'K'))
        ]
      );
    },
    code: raw`#include "main.h"

uint8_t last_key = 1;
uint8_t led_state = 0;
uint32_t last_time = 0;

int main(void)
{
  HAL_Init();
  SystemClock_Config();
  MX_GPIO_Init();

  while (1)
  {
    uint8_t key = HAL_GPIO_ReadPin(GPIOB, GPIO_PIN_0);
    uint32_t now = HAL_GetTick();

    /* 检测下降沿，并用 30ms 间隔做简单消抖 */
    if (key == 0 && last_key == 1 && (now - last_time) > 30)
    {
      led_state = !led_state;
      HAL_GPIO_WritePin(GPIOA, GPIO_PIN_0, led_state);
      last_time = now;
    }

    last_key = key;
    HAL_Delay(5);
  }
}`
  };

  T['button-exti'] = {
    name: '按键 EXTI 中断',
    level: '进阶',
    desc: '按下一次按键触发一次外部中断，在回调里翻转 LED。',
    tips: '按钮已自动配置为下降沿触发。回调只做轻量操作。',
    build: function () {
      return build(
        [C('button', 'btn1', 112, 214, { edge: 'falling' }), C('led', 'led1', 112, 376)],
        [
          W(B('PB0'), P('btn1', '1')), W(B('GND'), P('btn1', '2')),
          W(B('PA0'), P('led1', 'A')), W(B('GND'), P('led1', 'K'))
        ]
      );
    },
    code: raw`#include "main.h"

volatile uint32_t last_tick = 0;

void HAL_GPIO_EXTI_Callback(uint16_t GPIO_Pin)
{
  if (GPIO_Pin == GPIO_PIN_0)
  {
    uint32_t now = HAL_GetTick();

    /* 中断中只做轻量处理，30ms 内不重复响应 */
    if (now - last_tick > 30)
    {
      last_tick = now;
      HAL_GPIO_TogglePin(GPIOA, GPIO_PIN_0);
    }
  }
}

int main(void)
{
  HAL_Init();
  SystemClock_Config();
  MX_GPIO_Init();

  while (1)
  {
    /* 主循环留空，等待中断 */
  }
}`
  };

  T['uart-echo'] = {
    name: '串口回显',
    level: '入门',
    desc: 'UART1 收到一个字节就打印出来，并翻转板载 LED。',
    tips: '在右侧“串口终端”中输入文字并发送，观察 MCU 的回应。',
    build: function () {
      return build(
        [C('uart', 'uart1', 918, 470)],
        [
          W(B('PA10'), P('uart1', 'TX')),
          W(B('PA9'), P('uart1', 'RX')),
          W(B('GND2'), P('uart1', 'GND'))
        ]
      );
    },
    code: raw`#include "main.h"
#include <stdio.h>

uint8_t rx_byte;

int main(void)
{
  HAL_Init();
  SystemClock_Config();
  MX_GPIO_Init();
  MX_USART1_UART_Init();

  printf("UART echo ready\r\n");

  while (1)
  {
    if (HAL_UART_Receive(&huart1, &rx_byte, 1, 100) == HAL_OK)
    {
      printf("RX: %c\r\n", rx_byte);
      HAL_GPIO_TogglePin(GPIOC, GPIO_PIN_13);
    }
  }
}`
  };

  T['adc-dimmer'] = {
    name: '电位器调光',
    level: '进阶',
    desc: 'ADC1 读取 PA1 电位器，转换成 TIM2 CH1 的 PWM 占空比。',
    tips: '拖动电位器旋钮，观察 LED 亮度变化和 ADC 原始值。',
    build: function () {
      return build(
        [C('led', 'led1', 112, 198), C('pot', 'pot1', 104, 488)],
        [
          W(B('PA0'), P('led1', 'A')), W(B('GND'), P('led1', 'K')),
          W(B('3V3'), P('pot1', 'VCC')), W(B('PA1'), P('pot1', 'OUT')), W(B('GND'), P('pot1', 'GND'))
        ]
      );
    },
    code: raw`#include "main.h"

uint32_t raw = 0;

int main(void)
{
  HAL_Init();
  SystemClock_Config();
  MX_GPIO_Init();
  MX_TIM2_Init();
  MX_ADC1_Init();

  HAL_TIM_PWM_Start(&htim2, TIM_CHANNEL_1);

  while (1)
  {
    HAL_ADC_Start(&hadc1);
    HAL_ADC_PollForConversion(&hadc1, 10);
    raw = HAL_ADC_GetValue(&hadc1);
    HAL_ADC_Stop(&hadc1);

    /* 12 位 ADC (0-4095) 映射到 1kHz PWM (0-1000) */
    __HAL_TIM_SET_COMPARE(&htim2, TIM_CHANNEL_1, raw * 1000 / 4095);

    HAL_Delay(40);
  }
}`
  };

  T['pwm-breath'] = {
    name: 'PWM 呼吸灯',
    level: '进阶',
    desc: 'TIM2 CH1 输出 1kHz PWM，主循环逐渐改变比较值。',
    tips: '观察 LED 由暗到亮再到暗。亮度曲线是线性的，看起来并不完全均匀。',
    build: function () {
      return build(
        [C('led', 'led1', 112, 300)],
        [W(B('PA0'), P('led1', 'A')), W(B('GND'), P('led1', 'K'))]
      );
    },
    code: raw`#include "main.h"

int16_t brightness = 0;
int8_t direction = 1;

int main(void)
{
  HAL_Init();
  SystemClock_Config();
  MX_GPIO_Init();
  MX_TIM2_Init();

  HAL_TIM_PWM_Start(&htim2, TIM_CHANNEL_1);

  while (1)
  {
    brightness += direction * 10;

    if (brightness >= 1000)
    {
      brightness = 999;
      direction = -1;
    }
    if (brightness <= 0)
    {
      brightness = 0;
      direction = 1;
    }

    __HAL_TIM_SET_COMPARE(&htim2, TIM_CHANNEL_1, brightness);
    HAL_Delay(15);
  }
}`
  };

  T['servo-sweep'] = {
    name: '舵机 0～180° 扫描',
    level: '进阶',
    desc: 'TIM3 输出 50Hz PWM，脉宽 0.5～2.5ms 控制舵机角度。',
    tips: '舵机电源接 5V、GND 共地，PWM 信号接 PA6（TIM3_CH1）。',
    build: function () {
      return build(
        [C('servo', 'servo1', 918, 238)],
        [
          W(B('PA6'), P('servo1', 'PWM')),
          W(B('5V'), P('servo1', 'V+')),
          W(B('GND2'), P('servo1', 'G'))
        ]
      );
    },
    code: raw`#include "main.h"

void Servo_SetAngle(uint8_t angle)
{
  uint16_t pulse = 500 + (uint16_t)angle * 2000 / 180;
  __HAL_TIM_SET_COMPARE(&htim3, TIM_CHANNEL_1, pulse);
}

int main(void)
{
  HAL_Init();
  SystemClock_Config();
  MX_GPIO_Init();
  MX_TIM3_Init();

  HAL_TIM_PWM_Start(&htim3, TIM_CHANNEL_1);
  Servo_SetAngle(90);
  HAL_Delay(800);

  while (1)
  {
    for (uint8_t angle = 0; angle <= 180; angle += 10)
    {
      Servo_SetAngle(angle);
      HAL_Delay(250);
    }

    for (uint8_t angle = 180; angle >= 0; angle -= 10)
    {
      Servo_SetAngle(angle);
      HAL_Delay(250);
      if (angle == 0) break;
    }
  }
}`
  };

  T['timer-tick'] = {
    name: '定时器中断心跳',
    level: '进阶',
    desc: 'TIM2 每 1ms 产生更新中断，累计 500 次翻转一次 LED。',
    tips: '观察虚拟时间与 LED 节拍。回调中不要放耗时操作。',
    build: function () {
      return build(
        [C('led', 'led1', 112, 300)],
        [W(B('PA0'), P('led1', 'A')), W(B('GND'), P('led1', 'K'))]
      );
    },
    code: raw`#include "main.h"

volatile uint32_t tick = 0;

void HAL_TIM_PeriodElapsedCallback(TIM_HandleTypeDef *htim)
{
  if (htim->Instance == TIM2)
  {
    tick++;

    if ((tick % 500) == 0)
    {
      HAL_GPIO_TogglePin(GPIOA, GPIO_PIN_0);
    }
  }
}

int main(void)
{
  HAL_Init();
  SystemClock_Config();
  MX_GPIO_Init();
  MX_TIM2_Init();

  HAL_TIM_Base_Start_IT(&htim2);

  while (1)
  {
    /* 主循环可以处理其他任务 */
  }
}`
  };

  T['command-console'] = {
    name: '串口命令台',
    level: '实战',
    desc: '通过串口控制 LED、PWM 亮度，并读取电位器 ADC 值。',
    tips: '在串口终端输入 HELP、LED ON、PWM 500、GET，观察响应。',
    build: function () {
      return build(
        [C('led', 'led1', 112, 198), C('pot', 'pot1', 104, 488), C('uart', 'uart1', 918, 470)],
        [
          W(B('PA0'), P('led1', 'A')), W(B('GND'), P('led1', 'K')),
          W(B('3V3'), P('pot1', 'VCC')), W(B('PA1'), P('pot1', 'OUT')), W(B('GND'), P('pot1', 'GND')),
          W(B('PA10'), P('uart1', 'TX')), W(B('PA9'), P('uart1', 'RX')), W(B('GND2'), P('uart1', 'GND'))
        ]
      );
    },
    code: raw`#include "main.h"
#include <stdio.h>

char line[32];
uint8_t line_len = 0;
uint16_t brightness = 0;

uint16_t ParsePwm(void)
{
  uint16_t value = 0;
  uint8_t i = 4;

  while (line[i] >= '0' && line[i] <= '9')
  {
    value = value * 10 + (line[i] - '0');
    i++;
  }

  return value;
}

void PrintState(void)
{
  uint32_t raw = 0;

  HAL_ADC_Start(&hadc1);
  HAL_ADC_PollForConversion(&hadc1, 10);
  raw = HAL_ADC_GetValue(&hadc1);
  HAL_ADC_Stop(&hadc1);

  printf("STATE PWM=%u ADC=%lu\r\n", brightness, raw);
}

void Execute(void)
{
  line[line_len] = '\0';

  if (strcmp(line, "LED ON") == 0)
  {
    HAL_GPIO_WritePin(GPIOA, GPIO_PIN_0, 1);
    printf("OK LED=ON\r\n");
  }
  else if (strcmp(line, "LED OFF") == 0)
  {
    HAL_GPIO_WritePin(GPIOA, GPIO_PIN_0, 0);
    printf("OK LED=OFF\r\n");
  }
  else if (strncmp(line, "PWM ", 4) == 0)
  {
    uint16_t value = ParsePwm();

    if (value > 1000)
    {
      printf("ERR BAD_ARG\r\n");
    }
    else
    {
      brightness = value;
      __HAL_TIM_SET_COMPARE(&htim2, TIM_CHANNEL_1, value);
      printf("OK PWM=%u\r\n", value);
    }
  }
  else if (strcmp(line, "GET") == 0)
  {
    PrintState();
  }
  else if (strcmp(line, "HELP") == 0)
  {
    printf("LED ON | LED OFF | PWM 0-1000 | GET | HELP\r\n");
  }
  else
  {
    printf("ERR UNKNOWN_CMD\r\n");
  }
}

int main(void)
{
  HAL_Init();
  SystemClock_Config();
  MX_GPIO_Init();
  MX_USART1_UART_Init();
  MX_TIM2_Init();
  MX_ADC1_Init();

  HAL_TIM_PWM_Start(&htim2, TIM_CHANNEL_1);
  __HAL_TIM_SET_COMPARE(&htim2, TIM_CHANNEL_1, 0);

  printf("\r\nSTM32 HAL Virtual Console\r\nType HELP\r\n");

  uint8_t ch;

  while (1)
  {
    if (HAL_UART_Receive(&huart1, &ch, 1, 50) == HAL_OK)
    {
      if (ch == '\r' || ch == '\n')
      {
        if (line_len > 0)
        {
          Execute();
          line_len = 0;
        }
      }
      else if (line_len < 31)
      {
        line[line_len] = ch;
        line_len++;
      }
    }
  }
}`
  };

  T['tb6612-motor'] = {
    name: '面包板 · TB6612 电机',
    level: '进阶',
    desc: '在面包板上插入 TB6612，PA8/TIM1_CH1 PWM 调速，PB4/PB5 控制方向，PB3 使能。',
    tips: 'TB6612 已插在面包板上；观察电机转速先升后降、方向反转。VM 接 5V，VCC 接 3V3，GND 共地；AO1/AO2 接电机。',
    build: function () {
      return build(
        [
          C('tb6612', 'tb1', 760, 538, {}, true),
          C('motor', 'motor1', 780, 290)
        ],
        [
          W(B('5V'), P('tb1', 'VM')),
          W(B('3V3'), P('tb1', 'VCC')),
          W(B('GND2'), P('tb1', 'GND')),
          W(B('PB3'), P('tb1', 'STBY')),
          W(B('PA8'), P('tb1', 'PWMA')),
          W(B('PB4'), P('tb1', 'AIN1')),
          W(B('PB5'), P('tb1', 'AIN2')),
          W(B('PA9'), P('tb1', 'PWMB')),
          W(P('tb1', 'AO1'), P('motor1', 'M+')),
          W(P('tb1', 'AO2'), P('motor1', 'M-'))
        ],
        { enabled: true }
      );
    },
    code: raw`#include "main.h"

/* TB6612: STBY=PB3, PWMA=PA8(TIM1_CH1), PWMB=PA9(TIM1_CH2)
   AIN1=PB4, AIN2=PB5；电机接 AO1 / AO2。
   VM 接 5V，VCC 接 3.3V，GND 共地。 */

int16_t speed = 0;
int8_t direction = 1;

int main(void)
{
  HAL_Init();
  SystemClock_Config();
  MX_GPIO_Init();
  MX_TIM1_Init();

  HAL_GPIO_WritePin(GPIOB, GPIO_PIN_3, 1);   /* STBY = 1，使能驱动 */
  HAL_TIM_PWM_Start(&htim1, TIM_CHANNEL_1);

  while (1)
  {
    /* AIN1/AIN2 决定方向 */
    if (direction > 0)
    {
      HAL_GPIO_WritePin(GPIOB, GPIO_PIN_4, 1);
      HAL_GPIO_WritePin(GPIOB, GPIO_PIN_5, 0);
    }
    else
    {
      HAL_GPIO_WritePin(GPIOB, GPIO_PIN_4, 0);
      HAL_GPIO_WritePin(GPIOB, GPIO_PIN_5, 1);
    }

    speed += direction * 20;

    if (speed >= 1000)
    {
      speed = 1000;
      direction = -1;
    }
    if (speed <= 0)
    {
      speed = 0;
      direction = 1;
    }

    /* 0~1000 对应 0~100% 占空比（TIM1 默认 ARR=999） */
    __HAL_TIM_SET_COMPARE(&htim1, TIM_CHANNEL_1, speed);
    HAL_Delay(20);
  }
}`
  };

  T['encoder-knob'] = {
    name: '面包板 · 编码器调光',
    level: '进阶',
    desc: '旋转编码器 A/B 相接 PB0/PB1，按下 SW 接 PB3；转动旋钮，LED 亮度随之变化。',
    tips: '在检查器里点“顺时针 / 逆时针”或直接拖动旋钮。A/B 是正交信号，STM32 通过读两个引脚判断方向和步数。',
    build: function () {
      return build(
        [
          C('encoder', 'enc1', 780, 530, {}, true),
          C('led', 'led1', 72, 430, {}, true)
        ],
        [
          W(B('3V3'), P('enc1', 'VCC')),
          W(B('GND'), P('enc1', 'GND')),
          W(B('PB0'), P('enc1', 'A')),
          W(B('PB1'), P('enc1', 'B')),
          W(B('PB3'), P('enc1', 'SW')),
          W(B('PA0'), P('led1', 'A')),
          W(B('GND'), P('led1', 'K'))
        ],
        { enabled: true }
      );
    },
    code: raw`#include "main.h"

/* EC11: A=PB0, B=PB1, SW=PB3（按下为低）
   PA0/TIM2_CH1 输出 PWM，控制 LED 亮度。
   A/B 是正交编码：每次只有一位变化，查表判断方向。 */

uint8_t last_state = 0;
int16_t brightness = 200;

int main(void)
{
  HAL_Init();
  SystemClock_Config();
  MX_GPIO_Init();
  MX_TIM2_Init();

  HAL_TIM_PWM_Start(&htim2, TIM_CHANNEL_1);

  /* 记录初始相位，避免上电第一圈误判 */
  last_state = (HAL_GPIO_ReadPin(GPIOB, GPIO_PIN_0) << 1)
             |  HAL_GPIO_ReadPin(GPIOB, GPIO_PIN_1);

  while (1)
  {
    uint8_t a = HAL_GPIO_ReadPin(GPIOB, GPIO_PIN_0);
    uint8_t b = HAL_GPIO_ReadPin(GPIOB, GPIO_PIN_1);
    uint8_t state = (a << 1) | b;

    if (state != last_state)
    {
      /* 顺时针的四个合法跳变：2→3、3→1、1→0、0→2 */
      uint8_t code = (last_state << 2) | state;

      if (code == 11 || code == 13 || code == 4 || code == 2)
      {
        brightness += 40;
      }
      else
      {
        brightness -= 40;
      }

      if (brightness > 1000) brightness = 1000;
      if (brightness < 0) brightness = 0;

      last_state = state;
    }

    /* 按下编码器开关，亮度归零 */
    if (HAL_GPIO_ReadPin(GPIOB, GPIO_PIN_3) == 0)
    {
      brightness = 0;
    }

    __HAL_TIM_SET_COMPARE(&htim2, TIM_CHANNEL_1, brightness);
    HAL_Delay(2);
  }
}`
  };

  T['free'] = {
    name: '自由实验',
    level: '自由',
    desc: '空白画布，自己拖元件、连线、写代码。',
    tips: '推荐先放一个 LED 和一个按键，从 PA0 / PB0 开始。',
    build: function () { return build([], []); },
    code: raw`#include "main.h"

int main(void)
{
  HAL_Init();
  SystemClock_Config();
  MX_GPIO_Init();

  while (1)
  {
    /* 从左侧拖入元件，点击引脚开始连线 */
    /* 然后在这里写代码控制它们 */
    HAL_Delay(100);
  }
}`
  };

  HAL.LAB_TEMPLATES = T;
  HAL.LAB_TEMPLATE_ORDER = ['led-blink', 'button-poll', 'button-exti', 'uart-echo', 'adc-dimmer', 'pwm-breath', 'timer-tick', 'servo-sweep', 'tb6612-motor', 'encoder-knob', 'command-console', 'free'];
})();
