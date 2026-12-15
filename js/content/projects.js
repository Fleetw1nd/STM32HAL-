/* =========================================================
   HAL 工坊 · 第八章：综合实战
   ========================================================= */
(function () {
  'use strict';
  const md = String.raw;

  const lessons = [
    {
      id: 'project-serial',
      chapter: 'project',
      order: 1,
      title: '综合实战：串口命令台 + PWM 调光',
      subtitle: '把 GPIO、串口、定时器、ADC 和状态机拼成一盏会听话的台灯',
      lead: '前面几章，你分别学会了点灯、读按键、用定时器、发串口、读 ADC。它们像一堆散在桌上的零件：灯泡、开关、对讲机、旋钮都有，可还没装成一盏能用的灯。这一课就把零件拼起来，做一盏“听命令的台灯”：电脑发一句 PWM 600，灯亮到 60%；按一下按键，它从手动调光切到呼吸模式；拧电位器，亮度跟着走。你会看到需求怎么变成引脚，命令怎么变成动作，也会看到主循环里为什么不能写 HAL_Delay 这种会把整辆车都卡住的代码。',
      difficulty: '实战',
      duration: 70,
      tags: ['项目', '串口协议', 'PWM', 'ADC', '状态机'],
      objectives: [
        '从“我想要一盏怎样的灯”出发，推出要接哪些引脚、配哪些外设',
        '设计一套简单可靠的串口命令协议，并用解析状态机把一行行命令变成动作',
        '用 10ms 的时间片把按键、ADC、PWM 和串口组织成互不阻塞的任务',
        '按“最小可运行”的顺序分步联调，确认错误输入不会把程序弄崩',
        '理解这个项目怎样一步步长成带 OLED、掉电保存、看门狗的产品'
      ],
      sections: [
        {
          id: 'requirement',
          title: '需求：先想清楚这盏灯要会做什么',
          body: md`
**功能需求**说的是用户看得见、摸得着的行为。想象你把这盏灯交给室友，他只会做四件事：拔插电源、按一下按键、拧一下旋钮、在电脑上敲一句命令。程序要让这四种操作都有合理反应。项目要满足下面七条：

1. 上电后 LED 默认熄灭，串口输出欢迎信息。灯乱闪或常亮，你会以为程序跑飞了；串口先打一句欢迎，至少说明芯片活着。
2. 串口命令控制亮度：%%PWM 0～1000%%。0 全灭，1000 最亮，600 就是 60%。范围用 0～1000 是为了留出 0.1% 的细调空间。
3. 串口查询当前状态：%%GET%%，返回亮度、模式、ADC 值。联调时常用，相当于给灯做一次体检。
4. 模式切换：手动模式 / 呼吸灯模式。按键短按可以切，串口也能发 %%MODE MANUAL%% / %%MODE BREATH%% 切；手动听电位器的，呼吸自己慢慢亮灭。
5. 手动模式下，电位器控制亮度；呼吸模式下自动渐变。
6. 串口收到未知命令时返回错误提示，不崩溃。
7. 所有任务都非阻塞：每个任务只做一小步、立刻返回，主循环不能被 delay 或死等卡住。

把上面几条合起来，一次典型对话大概长这样：

~~~text
你发: PWM 600
灯回: OK PWM=600        （LED 亮到 60%）
你发: GET
灯回: STATE PWM=600 MODE=MANUAL ADC=2048
你发: PWM 2000
灯回: ERR BAD_ARG       （2000 超出范围，亮度保持 600 不变）
你发: HELLO
灯回: ERR UNKNOWN_CMD   （不认识这句话，但程序照常运行）
~~~

这几行就是写完之后要亲手复现的验收标准。

> [!NOTE] 完整版和虚拟实验室的差别
> 上面这段对话是“完整版”的验收标准，里面有 MODE 和按键。本站虚拟实验室里的命令台是简化版：只支持 %%LED ON%%、%%LED OFF%%、%%PWM 0-1000%%、%%GET%%、%%HELP%%，没有 MODE 和按键，GET 的回显也少一个 MODE 字段。后面列命令时会再标一次，联调那节再讲怎么在实验室里练。

**非功能需求**说的是“好不好用、稳不稳”，用户不一定说得出来，但一出问题就会骂人：

- 串口命令以换行结束，支持大小写不敏感；
- 非法数字、超范围值要被拒绝；
- 主循环保持响应，按键和串口不能互相饿死；
- 代码分层，方便以后加 OLED 或传感器。

比如“大小写不敏感”：敲 %%pwm 600%% 和 %%PWM 600%% 都该生效。“不能互相饿死”指按键和串口都要有机会运行，不能因为等一行命令，按键就按了没反应。

:::html
<div class="flow-diagram">
  <span class="flow-node">UART1: PA9/PA10</span>
  <span class="flow-node">LED PWM: PA0 / TIM2_CH1</span>
  <span class="flow-node">电位器: PA1 / ADC1_IN1</span>
  <span class="flow-node">按键: PB0 / EXTI0 或轮询</span>
</div>
<p class="diagram-caption">一个项目用到了 GPIO、UART、TIM、ADC 和中断</p>
:::

图里四个方块就是四个对外接口：UART1 用 PA9/PA10 跟电脑聊天；PA0 用 TIM2 通道 1 输出 PWM；PA1 用 ADC1 通道 1 读电位器；PB0 读按键。

> [!WARNING] 需求里没写清，后面一定吵架
> 假设“%%PWM 2000%% 怎么处理”没约定：甲截到 1000，乙忽略但回 OK，丙直接报错。同一句命令三种反应，上位机没法统一处理。所以需求里要写死：非法参数回 %%ERR BAD_ARG%%，状态不变。

> [!KEY] 一句话记住
> 需求就是验收标准：先把“怎么算做完了”写成上面那样的对话，再开始写代码。

`
        },
        {
          id: 'hardware',
          title: '硬件连接与 CubeMX：给这盏灯接上神经和嘴巴',
          body: md`
需求写完了，下一步做硬件选型：把每条功能落到“哪个引脚、接什么、配成什么模式”。单片机（MCU，可以想成一台指甲盖大小的微型电脑）只能靠引脚和外面打交道；两个功能抢同一个引脚，项目就会在硬件埋雷。

**硬件清单：**

| 器件 | 连接 | 说明 |
| --- | --- | --- |
| LED + 330Ω | PA0 → 电阻 → LED → GND | TIM2_CH1 PWM，高电平亮 |
| 按键 | PB0 → 按键 → GND | 内部上拉，下降沿有效 |
| 电位器 | 3.3V / PA1 / GND | ADC1_IN1 读中间抽头 |
| USB-TTL | TX→PA10，RX→PA9，GND 共地 | 115200 8N1 |

逐行解释一下：

- **LED + 330Ω**：PA0 输出高电平（约 3.3V）时，电流经过 330Ω 电阻和 LED 流进 GND，灯亮。红 LED 正向压降约 1.8V，电流约 (3.3 - 1.8) / 330 ≈ 4.5mA；电阻像水龙头，限制电流。
- **按键**：PB0 通过按键接 GND。内部上拉让没按时的 PB0 保持 3.3V，读到 1；按下时被拉到 GND，读到 0，所以是“下降沿有效”。
- **电位器**：三个脚分别接 3.3V、PA1、GND；拧动时中间抽头电压在 0～3.3V 间连续变化，PA1 把它当连续的水位来读。
- **USB-TTL**：电脑没有真正的串口，要靠 USB-TTL 模块把 USB 转成串口信号。模块 TX 接板子 RX（PA10），RX 接板子 TX（PA9）；GND 一定要连在一起，否则没有共同的 0V 参考，通信就是乱码。115200 8N1 指每秒 115200 位、8 位数据位、无校验、1 位停止位。

**CubeMX 配置要点：**

- RCC：HSE Crystal，时钟树 72MHz。HSE 是外部晶振，像走时很准的手表；72MHz 是所有时间计算的基准心跳。
- SYS：Serial Wire。给下载器和调试器用的两线接口，不配它 ST-Link 可能连不上。
- USART1：115200 8N1，开启全局中断。收到一个字节就能通知 CPU，不用一直轮询。
- TIM2：PSC=71，ARR=999，Channel1 PWM，PA0 复用。72MHz ÷ (71+1) = 1MHz，数 1000 个数（ARR=999，从 0 到 999）得到 1000Hz，即 1ms 一个周期，人眼看不出闪烁。
- ADC1：PA1 通道 1，12 位，单次转换（软件触发），采样时间 55.5。12 位把 0～3.3V 分成 4096 份，每份约 0.8mV。采样时间 55.5 个周期给内部采样电容充电；电位器输出电阻不低，采太快读数会跳。
- GPIO：PB0 输入上拉（如果使用 EXTI，则配置下降沿中断）。
- 生成工程，按模块拆分业务代码。

**注意：** PA0 同时是 TIM2_CH1 和 ADC1_IN0。这里只用 TIM2_CH1，电位器接 PA1。比如把电位器接到 PA0 又配成 ADC，TIM2 的 PWM 就出不来了：一个引脚同一时刻只能做一件事，现象是灯不亮或亮度不随电位器变。

> [!WARNING] 串口最常见的接线错
> USB-TTL 的 TX 接 PA10，RX 接 PA9。TX 接 TX 不会烧板子，但串口助手什么都收不到；电脑端波特率开成 9600 会看到一串乱码。遇到这两种现象，先别改代码，回去看线和波特率。

> [!KEY] 一句话记住
> 需求里的每个动作，都要在引脚表里找到落点；接完线，再打开 CubeMX 按表配置。

`
        },
        {
          id: 'architecture',
          title: '软件架构：四个模块和一个“交通灯”',
          body: md`
硬件是一堆零件，软件要决定谁在什么时候干什么。新手最容易写成一个巨大的 %%main%% 函数，改一处坏三处；这个项目把代码拆成四个模块，再用一个主循环调度它们。

主循环就像一个前台，同时要接电话、收快递、安排会议室：她不会把电话从头听到尾，每件事只做一小步，接起电话说“请稍等”，记下快递单号，看一眼预订表，再回来继续听。

~~~text
App/
  app.c            主流程与模式调度
  cmd.c            串口命令解析与分发
Drivers/
  led_pwm.c        PWM 亮度控制
  key.c            按键扫描 / 事件
  adc_app.c        ADC 采样与滤波
  uart_app.c       串口收发与环形缓冲
~~~

App/ 放业务逻辑，Drivers/ 放和硬件打交道的模块。分层（上层调用下层，下层不反过来依赖上层）的好处是：加 OLED 只要新写一个显示模块，主流程基本不动；换引脚不同的板子，只改 Drivers。

**主循环结构：**

~~~c
static volatile uint32_t g_tick_1ms;   // SysTick 中断里每 1ms 加 1
static uint32_t g_last_10ms;           // 上一次跑 10ms 任务的时刻

int main(void)
{
  HAL_Init();
  SystemClock_Config();
  MX_GPIO_Init();
  MX_USART1_UART_Init();
  MX_TIM2_Init();
  MX_ADC1_Init();

  App_Init();

  while (1)
  {
    App_Task();

    if (g_tick_1ms - g_last_10ms >= 10)   // 10ms 到点了吗
    {
      g_last_10ms = g_tick_1ms;
      Key_Task();                // 扫按键
      Adc_Task();                // 采电位器
      Cmd_Task();                // 解析串口命令
      Led_Task();                // 更新亮度
    }
  }
}
~~~

%%g_tick_1ms%% 和 %%g_last_10ms%% 就是上面代码开头先声明的两个变量：前者每 1ms 加 1，后者记着上一次跑 10ms 任务的时刻。HAL 自己也有一个同样的 1ms 计数：CubeMX 生成的 SysTick 中断里会调用 %%HAL_IncTick()%%，%%HAL_GetTick()%% 返回的就是它。你可以自己在 SysTick 中断里给 %%g_tick_1ms%% 加 1，也可以干脆把代码里的 %%g_tick_1ms%% 换成 %%HAL_GetTick()%%，两种写法都行；但别拿 %%g_tick_1ms%% 和 %%HAL_GetTick()%% 混着比大小，它们虽然都是 1ms，却不是同一个变量。%%HAL_Init%% 和 %%SystemClock_Config%% 准备时钟和时基；三个 %%MX_xxx_Init%% 按上一节配置外设；%%App_Init%% 启动 PWM、清空缓冲、把初始模式和亮度设成手动和 0。

进入 %%while (1)%% 后，不要写成“依次调四个任务、每个任务里 delay”。这里用 %%g_tick_1ms - g_last_10ms >= 10%% 判断是否过了 10ms，到了才跑一次按键、ADC、命令和灯的更新。10ms 一次对按键、ADC、串口解析已经够用；串口接收由中断写环形缓冲、主循环批量解析，所以不容易丢字节，前提是主循环别被卡住。

**状态机**第一次出现，别被吓到。想象路口的交通灯：红灯等、绿灯行、黄灯提醒，每种灯只关心“现在是什么状态、满足什么条件切到下一个状态”。把系统拆成有限个状态，每个规定做什么、收到什么事件后切到哪里，就是状态机；模式切换、按键消抖、命令解析都是它。

**环形缓冲**是串口中断和主循环之间的传送带：中断从一端放字节，主循环从另一端取；把数组首尾相接当圆环，读写指针各自绕圈，不用搬数据。

~~~c
#define RX_BUF_SIZE 256

static volatile uint8_t  rx_buf[RX_BUF_SIZE];
static volatile uint16_t rx_head;   // 中断写：下一个要写的位置
static volatile uint16_t rx_tail;   // 主循环读：最老的字节在哪

// 在串口接收完成回调里调用：把一个字节放进环里
void Ring_Push(uint8_t b)
{
  uint16_t next = (uint16_t)((rx_head + 1) % RX_BUF_SIZE);
  if (next != rx_tail)              // 还有空位
  {
    rx_buf[rx_head] = b;
    rx_head = next;
  }
  // 环满了就丢掉这个字节；实际项目里可以加一个溢出计数
}

// 在主循环里调用：取一个字节，取不到就返回 false
bool Ring_Pop(uint8_t *out)
{
  if (rx_tail == rx_head) return false;   // 空
  *out = rx_buf[rx_tail];
  rx_tail = (rx_tail + 1) % RX_BUF_SIZE;
  return true;
}
~~~

%%volatile%% 提醒编译器：这个变量会被中断改掉，别优化到寄存器里。256 格的环最多存 255 字节，留一格区分空和满：%%rx_head%% 再走一步撞上 %%rx_tail%% 就是满了。

**模块职责：**

| 模块 | 输入 | 输出 | 阻塞？ |
| --- | --- | --- | --- |
| Key | GPIO 电平 | 短按事件 | 否 |
| Adc | ADC 原始值 | 滤波后亮度 | 否 |
| Cmd | 串口环形缓冲 | 命令/参数 | 否 |
| Led | 目标亮度 | PWM CCR | 否 |
| App | 模式、事件 | 目标亮度 | 否 |

最右边全是“否”，这是底线。

**关键原则：** 中断只负责收字节、置标志；解析、计算、控制都在主循环完成。任何模块都不能 %%HAL_Delay%%。

> [!WARNING] 主循环被卡住 50ms 会怎样
> 假设你在 Cmd_Task 里图省事，写了 %%HAL_Delay(50)%% 等“下一条命令发完”。如果上位机正连续发数据，这 50ms 里 115200 波特率最多送来约 576 字节（每秒约 11520 字节），环形缓冲只有 256 格、最多放 255 字节，剩下三百多字节只能丢；按键也 50ms 没扫，按一下可能没反应，呼吸灯会卡一下再跳。
> 光加大缓冲没用，加到 1024 也只是把 50ms 撑到 90ms；真正要做的是让每个任务只做一小步，绝不在主循环里等待。

> [!KEY] 一句话记住
> 中断是门铃，响了只负责把快递拿进来；分拣、计算、控制都放在主循环。主循环像一个前台，每件事只做一小步，谁都不许原地等。

`
        },
        {
          id: 'command-protocol',
          title: '命令协议：前台怎么听懂每一句话',
          body: md`
串口线上跑的是一个个字节，不是一句话。电脑发来 %%PWM 600%%，单片机先看到的是 P、W、M、空格、6、0、0 这些字符，外加结尾的回车换行。命令协议就是双方约好：怎么结尾、怎么分词、参数什么范围、回什么。

你可以把命令解析想成前台接待。访客说“我找 302 的张三”，前台要听完整句再拆成“找 302 的张三”；只说“我找 302 的……”时，前台不能自作主张跑去 302。串口也一样，要等一整行收完再动手。

采用以换行结尾的 ASCII 命令：

| 命令 | 示例 | 作用 |
| --- | --- | --- |
| %%PWM <0-1000>%% | %%PWM 500%% | 设置亮度 |
| %%GET%% | %%GET%% | 查询状态 |
| %%MODE MANUAL%% | %%MODE MANUAL%% | 手动模式 |
| %%MODE BREATH%% | %%MODE BREATH%% | 呼吸模式 |
| %%HELP%% | %%HELP%% | 帮助 |

PWM 600 就是 60% 亮度；MODE 切换手动 / 呼吸；HELP 列出全部命令。**MODE 是完整版才有的命令**，虚拟实验室的简化版里敲 MODE 会回 %%ERR UNKNOWN_CMD%%；实验室的 GET 回的是 %%STATE PWM=600 ADC=2048%%，没有 MODE 字段。另外，GET 里的 ADC 是 0～4095 的原始值（2048 约等于 1.65V、一半亮度），不是毫伏。

**响应格式：**

~~~text
OK PWM=500
OK MODE=BREATH
STATE PWM=500 MODE=MANUAL ADC=2048
ERR UNKNOWN_CMD
ERR BAD_ARG
~~~

成功回 OK、失败回 ERR、查询回 STATE，上位机一看第一个词就知道结果。

**解析思路：**

1. 从环形缓冲取字符，按行拼接；
2. 收到 %%\n%% 或 %%\r%% 时，得到一条命令；
3. 去掉首尾空白，转大写；
4. 按空格拆分命令和参数；
5. 校验参数范围；
6. 执行并生成响应；
7. 清空行缓冲，准备下一条。

拿几条真实输入走一遍：

- %%pwm 600%% → 转大写为 %%PWM 600%% → 命令 %%PWM%%、参数 %%600%% → 设亮度 → 回 %%OK PWM=600%%。
- %%abc%% → 不认识 → 回 %%ERR UNKNOWN_CMD%%。

~~~c
static char line[64];
static uint8_t len;

void Cmd_PutChar(char c)
{
  if (c == '\r' || c == '\n')
  {
    if (len > 0)
    {
      line[len] = '\0';
      Cmd_Execute(line);
      len = 0;
    }
  }
  else if (len < sizeof(line) - 1)
  {
    line[len++] = c;
  }
  else
  {
    len = 0;  // 超长，丢弃整行，回复错误
    Cmd_Reply("ERR LINE_TOO_LONG\r\n");
  }
}
~~~

%%line[64]%% 是行缓冲，最多存 63 个字符，最后一格留给字符串结束符（数值 0）；%%len%% 记录存了多少字符。收到回车或换行就整行结束，交给 %%Cmd_Execute%%；否则有空间就存。

> [!WARNING] 超长行的处理，上面这段代码有个小坑
> 第 64 个字符到来时，%%len%% 满了，代码回一条 %%ERR LINE_TOO_LONG%% 并把 %%len%% 清零；可这一行还没结束，后面的字符会继续被当成新的一行往 %%line%% 里塞。等回车到来，残缺的后半句会被当成新命令执行：先来一条 %%ERR LINE_TOO_LONG%%，紧接着又一条 %%ERR UNKNOWN_CMD%%，甚至可能被执行。
> 更稳妥的做法是加一个“丢弃中”标志：超长后把本行剩下的字符全扔掉，直到遇到回车换行才回到正常状态。

~~~c
static char line[64];
static uint8_t len;
static bool dropping;          // true = 这一行已经超长，正在丢弃

void Cmd_PutChar(char c)
{
  if (c == '\r' || c == '\n')
  {
    if (dropping)
    {
      dropping = false;        // 这一行丢完了，下一条命令重新开始
    }
    else if (len > 0)
    {
      line[len] = '\0';
      Cmd_Execute(line);
      len = 0;
    }
    return;
  }

  if (dropping) return;        // 丢弃状态：后面的字符一律不要

  if (len < sizeof(line) - 1)
  {
    line[len++] = c;
  }
  else
  {
    dropping = true;
    len = 0;
    Cmd_Reply("ERR LINE_TOO_LONG\r\n");
  }
}
~~~

%%dropping%% 只有 true 和 false 两个值，也是一个小状态机。%%Cmd_Task%% 把环形缓冲里现有的字节一次取完，逐个喂给 %%Cmd_PutChar%%：

~~~c
void Cmd_Task(void)
{
  uint8_t ch;
  while (Ring_Pop(&ch))        // 有多少取多少，取到空为止
  {
    Cmd_PutChar((char)ch);
  }
}
~~~

**参数解析不要用 %%atoi%% 直接信任输入。** 它遇到非数字字符返回 0，分不清“0”和“非法”，要用 %%strtol%% 检查 endptr。举个会真发生的例子：你写 %%uint16_t v = atoi(arg); Led_SetBrightness(v);%%，电脑端手滑发了 %%PWM abc%%，灯“啪”一下灭掉，串口还回 %%OK PWM=0%%。不是串口乱码，是解析器把“看不懂”当成了 0。

~~~c
bool Parse_UInt(const char *s, uint32_t *out)
{
  char *end;
  unsigned long v = strtoul(s, &end, 10);

  if (end == s || *end != '\0') return false;
  if (v > 1000) return false;

  *out = (uint32_t)v;
  return true;
}
~~~

%%Parse_UInt%% 有三关：%%end == s%%（没读到数字，如 %%PWM abc%%）、%%*end != '\0'%%（后面还有没读懂的字符，如 %%PWM 600abc%%）、%%v > 1000%%（超范围，如 %%PWM 2000%%；%%PWM -5%% 的负号会被 %%strtoul%% 当成很大的无符号数）。三关都过才写进 %%out%%。

**大小写处理：** 用 %%toupper%% 逐字符转换，或只接受小写并写进文档；%%toupper%% 的参数先转成 %%unsigned char%%，或者只认一种写法，在 %%HELP%% 里写清楚。

**回显与换行：** 串口助手可能自动加 %%\r\n%%。解析要同时接受 %%\r%%、%%\n%% 或二者组合，空行跳过；只判断 %%\n%% 的话，%%\r%% 会被当成普通字符存进 %%line%%，发 %%PWM 600\r\n%% 时 %%strtoul%% 见结尾还有东西，就回 %%ERR BAD_ARG%%。

> [!KEY] 一句话记住
> 协议是双方约好的格式：以换行分句、以空格分词、用范围卡参数、用 OK/ERR 回话。解析器像前台，收完整句再处理，看不懂就礼貌地回错误。

`
        },
        {
          id: 'tasks',
          title: '核心任务：亮度、采样、按键和呼吸怎么写',
          body: md`
这一节把四个任务写成代码。亮度统一用 0～1000，0 熄灭，1000 最亮。TIM2 的 PSC=71、ARR=999，计数频率 1MHz，每 1000 个计数一个周期，所以 PWM 频率 1kHz、周期 1ms。CCR 写 600，高电平占 0.6ms，灯就是 60% 亮度；写 0 全灭，写 1000 全亮。这个比例叫占空比，调光就是调它。

**LED PWM 模块：**

~~~c
static uint16_t g_brightness;   // 0..1000

void Led_SetBrightness(uint16_t value)
{
  if (value > 1000) value = 1000;      // 先夹紧，保护 CCR
  g_brightness = value;
  __HAL_TIM_SET_COMPARE(&htim2, TIM_CHANNEL_1, value);  // 写 CCR，下个周期生效
}

uint16_t Led_GetBrightness(void)
{
  return g_brightness;
}
~~~

%%Led_SetBrightness%% 先做保险：超过 1000 就夹到 1000，避免把 CCR 写到 ARR 之外；然后更新 CCR。改 CCR 下个周期就生效，不用停 PWM，所以用宏就够了。

如果 LED 低电平点亮，要把 CCR 反相：%%1000 - value%%，而且只在一个地方反相；忘了反相的话，发 %%PWM 0%% 想关灯，CCR=0 让输出一直低电平，灯反而全亮。只在 %%Led_SetBrightness%% 里反相一次，上面都只传 0～1000。

**ADC 模块：**

~~~c
uint16_t Adc_ReadMilliVolt(void)
{
  uint32_t raw = 0;
  HAL_ADC_Start(&hadc1);
  if (HAL_ADC_PollForConversion(&hadc1, 5) == HAL_OK)  // 最多等 5ms
  {
    raw = HAL_ADC_GetValue(&hadc1);                    // 0..4095
  }
  HAL_ADC_Stop(&hadc1);

  return (uint16_t)(raw * 3300 / 4095);                // 换算成毫伏
}
~~~

ADC 是模数转换器，把引脚电压变成整数；12 位结果 0～4095 对应 0～3.3V。%%HAL_ADC_Start%% 启动转换，%%HAL_ADC_PollForConversion%% 等它完成（最多 5ms），%%HAL_ADC_GetValue%% 取值，最后 %%HAL_ADC_Stop%% 停掉。10ms 采一次用单次转换就够，不用配 DMA。

%%raw * 3300 / 4095%% 把原始值换成毫伏：raw=2048 时约 1650mV；换亮度用 %%raw * 1000 / 4095%%，2048 对应约 500（50%）。亮度跳的话，连采 4 次取平均。App 里的换算写成：

~~~c
uint16_t Adc_GetBrightness(void)
{
  uint16_t mv = Adc_ReadMilliVolt();
  return (uint16_t)(mv * 1000 / 3300);   // 0～3300mV 映射到 0～1000
}
~~~

GET 要回显的 ADC 原始值（0～4095）可以在 %%Adc_ReadMilliVolt%% 里顺手存进一个全局变量（比如 %%g_adc_raw = raw;%%），GET 处理函数直接打印它；这样不用为了查询再启动一次转换，GET 里的 ADC 也就和前面说的 0～4095 对上了。

**按键事件：** 复用上一章的 20ms 消抖状态机。短按切换模式：

~~~c
void App_OnKeyShortPress(void)
{
  g_mode = (g_mode == MODE_MANUAL) ? MODE_BREATH : MODE_MANUAL;

  if (g_mode == MODE_MANUAL)
  {
    Led_SetBrightness(Adc_GetBrightness());
  }

  Cmd_ReplyMode(g_mode);
}
~~~

%%g_mode%% 只有手动和呼吸两个值，按键事件来了就在二者之间翻转。切到手动时，立刻把电位器对应的亮度设给 LED，灯不会停在呼吸的最后那个值上；切到呼吸时，最好把 %%breath%% 设成当前亮度，否则假设当前 200、上次停在 900，切换后灯会跑到 900 附近。

**呼吸模式：** 每 10ms 调整一次亮度，变化量随方向变化：

~~~c
static int16_t breath = 0;
static int8_t dir = 1;

if (g_mode == MODE_BREATH)
{
  breath += dir * 8;
  if (breath >= 1000) { breath = 1000; dir = -1; }   // 到顶，掉头
  if (breath <= 0)    { breath = 0;    dir = 1;  }   // 到底，掉头
  Led_SetBrightness((uint16_t)breath);
}
~~~

%%breath%% 是当前呼吸亮度，%%dir%% 是方向（1 向上，-1 向下）。每 10ms 加或减 8：0 到 1000 要 125 步，约 1.25 秒；再 1.25 秒回到 0，一个完整呼吸约 2.5 秒。嫌慢就把 8 改成 10，一上一下正好 2 秒。手动模式时别动 %%breath%%，不然切回呼吸会跳变。

**主循环的优先级：** 这里说的优先级，是指万一某一轮 10ms 真的跑不完时，谁最不能等：串口命令最急，数据随时会来，而环形缓冲只有 256 字节；按键次之，晚 10ms 没感觉；显示和呼吸最不急。平时四个任务都很短，按 Key、Adc、Cmd、Led 的顺序在同一轮里各跑一次就够，调用顺序本身不会让谁“饿死”。但“优先级高”不等于“可以占着不放”。假设你写了这么一段：

~~~c
while (HAL_UART_Receive(&huart1, &ch, 1, 100) == HAL_OK)  // 错误示范：在任务里死等
{
  ...
}
~~~

这一等就是 100ms，期间按键不扫、ADC 不采、呼吸灯不动：按键要按两下才有反应，呼吸灯一顿一顿，连发命令还会丢。正确做法是“收一个字节、放进缓冲、立刻返回”；%%HAL_Delay(10)%% 也一样，会让整个主循环睡 10ms。

> [!KEY] 一句话记住
> 亮度统一用 0～1000，CCR 只管把占空比落到硬件；按键、ADC、呼吸都只更新目标亮度；真正写 PWM 的只有 Led 模块一个地方。

`
        },
        {
          id: 'integration',
          title: '联调：像拼乐高一样，一项一项点亮',
          body: md`
最容易翻车的做法，是把所有代码一次写完再烧进去：灯不亮、串口乱码、按键没反应叠在一起，根本不知道先查哪个。正确做法像拼乐高，先拼一块，确认稳了再拼下一块，每一步都保持“程序能跑、现象能解释”。按“最小可运行”逐步增加功能：

1. **只闪灯**：验证工程、时钟、下载、GPIO；灯一秒闪一次，说明芯片在跑、时钟对、下载没问题。
2. **加串口回显**：验证波特率、接线、中断接收。发 %%HELLO%% 收到 %%HELLO%%；乱码查 115200 和时钟，没反应查 TX/RX 是否接反、GND 是否共地。
3. **加命令解析**：先支持 %%HELP%% 和 %%GET%%。HELP 能列出命令、GET 能返回状态，说明“按行收、拆分、回复”通了。
4. **加 PWM**：先发 %%PWM 500%% 看是否半亮，再发 %%PWM 0%% 和 %%PWM 1000%% 看端点；反了就查低电平点亮和 CCR 反相。
5. **加 ADC**：GET 本来就带 ADC 值：拧到最小接近 0，最大接近 4095；一直不变就查接线和 ADC 通道。
6. **加按键**：先打印电平再加消抖。没按读到 1，按住读到 0；乱跳查上拉和接线。
7. **组合**：手动、呼吸、串口同时运行，三个入口都要测。
8. **异常测试**：非法命令、超长行、快速按键、反复插拔串口。这些是产品化前必须过的关。

**每一项都要能独立解释：** 串口坏了，LED 还能亮吗？按键坏了，串口还能控制吗？模块之间尽量解耦，别把失败点绑在一起。

**测试用例：**

| 输入/操作 | 预期 |
| --- | --- |
| 上电 | LED 灭，串口输出欢迎信息 |
| %%PWM 500%% | LED 约 50% 亮度，返回 OK |
| %%PWM 2000%% | 返回 ERR BAD_ARG，亮度不变 |
| %%abc%% | 返回 ERR UNKNOWN_CMD，程序不卡死 |
| 连续发送很多命令 | 不丢包、不溢出，响应顺序合理 |
| 按住按键 | 只触发一次短按（或按定义触发长按） |
| 快速按多次 | 不重复触发、模式切换正确 |
| 电位器从最小转到最大 | 亮度连续变化，无跳变 |
| 发 70 个字符的长行 | 只回一次 ERR LINE_TOO_LONG，之后命令仍正常 |
| 发 %%PWM 600%% 但不带换行 | 不执行；补一个换行后才生效 |

“PWM 2000 返回 ERR BAD_ARG，亮度不变”：重点是亮度不变，先改亮度再查范围就会闪一下再报错。“按住按键只触发一次”：按住不放时停在“等待松开”，松开后才允许下一次。

**串口乱码：** 确认两端都是 115200 8N1，再确认时钟树是 72MHz（HSE 没起振、退回 HSI 时波特率会偏，出现规律性乱码），最后看串口助手编码。**命令偶尔丢失：** 查环形缓冲大小、解析是否被阻塞，也看看上位机是不是没等回复就急着发下一条。

**LED 不亮或亮度反了：** 查 PA0 有没有复用成 TIM2_CH1、PWM 有没有启动、CCR 是不是 0，再看灯是高电平还是低电平点亮。**按键没反应：** 查 PB0 上拉、按下是否读到 0、Key_Task 有没有被调用、模式改没改。

**再走一个完整的排查场景：** 你把 LED 接成了低电平点亮（正极接 3.3V、负极经 330Ω 接 PA0），代码却照着高电平点亮的写法直接写 CCR。现象：发 %%PWM 0%% 想关灯，灯反而全亮；发 %%PWM 1000%% 想最亮，灯却灭了；发 %%PWM 500%% 倒还是半亮。串口都回 OK，说明命令解析和 PWM 输出都在工作，问题出在“亮”的方向上：低电平点亮的灯，高电平时间越长越暗，CCR=0 让输出一直低、灯全亮，CCR=1000 让输出一直高、灯全灭。修法：在 %%Led_SetBrightness%% 里把写进 CCR 的值改成 %%1000 - value%%（只在这一处反相），重新烧录后再发 0、500、1000 三个端点，应该看到全灭、半亮、全亮。

**先在虚拟实验室里练手：** 实验室的命令台是简化版，只支持 %%LED ON%%、%%LED OFF%%、%%PWM 0-1000%%、%%GET%%、%%HELP%%，输入 HELP 会原样列出这几条。先熟悉“发一句、回一句”：发 %%PWM 600%% 收到 %%OK PWM=600%%，发 %%GET%% 收到 %%STATE PWM=600 ADC=2048%%（没有 MODE 字段）。MODE、按键、环形缓冲和中断接收属于完整版，等你在真实板子上补齐后再验证。

> [!KEY] 一句话记住
> 联调讲究的是每一块都单独证明它能用，最后再拼起来做异常测试；千万别全部写完再祈祷。

`
        },
        {
          id: 'extend',
          title: '做成产品：这盏灯还能长成什么样',
          body: md`
现在这盏灯能听命令、能呼吸、能用旋钮调光，但还只是作业。产品要考虑掉电、死机、升级、批量生产；下面这些扩展不用一次全做，挑一个方向往下钻。

- **OLED 显示**：显示亮度、模式、电压。加入 I2C 驱动和显存刷新任务；I2C 两根线就能接小屏幕，每 100ms 刷一次就够，别在主循环里等。
- **掉电保存**：把亮度和模式写入 Flash/EEPROM，上电恢复。注意擦写寿命：某扇区标称 10 万次，每 10ms 存一次（每秒 100 次）不到 17 分钟就写完（100000 ÷ 100 = 1000 秒）。只在用户停手几百毫秒后存，存前先比较值有没有变。
- **多级菜单**：按键长按/双击，配合状态机做设置界面：菜单项是状态，短按“下一项”，长按“进入/确认”。
- **上位机协议**：二进制帧 + CRC + ACK/重传，支持固件升级。CRC 能发现传输中被弄乱的字节；ACK 是“我收到了”，没收到就重发。
- **看门狗**：所有任务健康时才喂狗，异常自动复位。看门狗像定时炸弹：程序必须每 200ms 喂一次，喂晚了就复位芯片；任务卡死时喂狗停下，芯片自动重启。
- **RTOS**：把串口、按键、显示拆成独立任务，用队列通信。RTOS 是帮你管理多任务的小系统，任务可以等消息，不必空转。
- **OTA**：通过串口/CAN/无线升级固件，设计 Bootloader 和分区。Bootloader 是上电先跑的一小段程序，决定启动旧固件，还是收完新固件、校验通过再切换。

**产品化还需要考虑：**

- 上电自检（POST）和错误指示；
- 参数校验和恢复默认值；
- 通信超时与重连；
- 低功耗与唤醒；
- EMC/ESD 防护；
- 生产测试接口和固件版本号。

举两个例子：上电自检可以在启动时读一次 ADC、闪一下灯、打印版本号；低功耗可以在没人用时把亮度降到 0 并让芯片进 STOP 模式，按键中断叫醒。EMC/ESD 是防电磁干扰和防静电，比如按键旁并个小电容。

> [!KEY] 项目心法
> **先让一条路径端到端跑通，再扩展功能。** 不要一开始就追求完美架构；用真实需求驱动抽象，用测试保护重构。能把一个简单功能做稳定，比堆很多半成品更有价值。一句话记住：先让一条命令从串口走到 LED，再考虑 OLED、看门狗和 RTOS。

`
        }
      ],
      functions: [
        {
          name: 'HAL_UART_Receive_IT',
          signature: 'HAL_StatusTypeDef HAL_UART_Receive_IT(UART_HandleTypeDef *huart, uint8_t *pData, uint16_t Size)',
          brief: '以中断方式收串口数据：先挂一个接收请求，之后每收到一个字节，HAL 就调用一次接收完成回调。',
          detail: '先调用 HAL_UART_Receive_IT(&huart1, &rx_byte, 1) 启动；在 HAL_UART_RxCpltCallback 里把 rx_byte 放进环形缓冲，然后必须再次调用 HAL_UART_Receive_IT 重新挂接收，否则只能收到第一个字节。',
          note: '回调要短，别在里面解析命令或 printf；整行解析放到主循环的 Cmd_Task。'
        },
        {
          name: 'HAL_TIM_PWM_Start',
          signature: 'HAL_StatusTypeDef HAL_TIM_PWM_Start(TIM_HandleTypeDef *htim, uint32_t Channel)',
          brief: '启动定时器的 PWM 输出，让 PA0 开始输出波形。',
          detail: '在 App_Init 里调用一次 HAL_TIM_PWM_Start(&htim2, TIM_CHANNEL_1)；启动后先调用 Led_SetBrightness(0)，保证上电灯是灭的（本项目 LED 高电平点亮，CCR=0 就灭；如果改成低电平点亮，Led_SetBrightness 会把 CCR 反相成 1000，同样灭）。之后只改 CCR，不用反复启停。',
          note: '低电平点亮的 LED 要把占空比反相；确认 PA0 已在 CubeMX 里复用成 TIM2_CH1。'
        },
        {
          name: '__HAL_TIM_SET_COMPARE',
          signature: '__HAL_TIM_SET_COMPARE(TIM_HandleTypeDef *htim, uint32_t Channel, uint32_t Compare)',
          brief: '设置 CCR，也就是一个周期里高电平持续多久，直接决定亮度。',
          detail: 'ARR=999 时计数从 0 到 999，一共 1000 个节拍，所以 CCR 写 0～1000 就对应 0%～100%；写 600 就是 60%。运行中随时可改，下一个周期生效，不需要停掉 PWM。',
          note: '写之前先夹紧到 0～ARR+1；超过范围的行为不可靠，别把 2000 直接写进去。'
        },
        {
          name: 'HAL_ADC_Start / HAL_ADC_GetValue',
          signature: 'HAL_StatusTypeDef HAL_ADC_Start(ADC_HandleTypeDef *hadc) / uint32_t HAL_ADC_GetValue(ADC_HandleTypeDef *hadc)',
          brief: '单次启动 ADC 并取回结果，适合 10ms 采一次的慢变量。',
          detail: '先 HAL_ADC_Start 启动转换，再用 HAL_ADC_PollForConversion 等转换结束（超时 5ms），返回 HAL_OK 时用 HAL_ADC_GetValue 取 0～4095 的原始值，最后 HAL_ADC_Stop 停掉。',
          note: '采样时间 55.5 个周期是为了照顾电位器较高的输出阻抗；读数乘 3300/4095 得毫伏，多采几次取平均更稳。'
        },
        {
          name: 'HAL_GetTick',
          signature: 'uint32_t HAL_GetTick(void)',
          brief: '返回上电后经过的毫秒数，是主循环做非阻塞调度的时基。',
          detail: '用 now - last >= 10 的写法判断 10ms 是否到点；不要用 HAL_Delay，后者会让整个主循环原地等。无符号减法能安全跨过 32 位回绕（约 49.7 天一次）。',
          note: '如果用 HAL_GetTick()，就在主循环开头读一次 now 再传给各任务，别每个任务各读一遍，免得同一轮里时间不一致。'
        }
      ],
      pitfalls: [
        { title: '一口气写完整项目再联调', text: '灯不亮、串口乱码、按键没反应会同时出现，你分不清是哪一层错了。按“只闪灯→串口回显→命令→PWM→ADC→按键→组合”一步步来，每一步都留下能复现的现象。' },
        { title: '在中断或命令处理里阻塞', text: '在串口回调里解析命令、printf 或 HAL_Delay，会让别的中断和任务干等。中断只收字节入环，解析和控制交给主循环，且主循环里也不许死等。' },
        { title: '切模式后亮度没同步', text: '呼吸停在 900 时按按键切手动，如果切模式时没重新同步亮度，灯会停在 900，随后才被采样值慢慢拉走，看起来像卡了一下；切回呼吸时如果 breath 还是旧值，灯又会突然跳亮或跳暗。进入模式时统一初始化亮度或呼吸起点。' },
        { title: '命令参数不做边界检查', text: 'PWM 2000 静默截成 1000、PWM abc 被 atoi 当成 0，灯会做出你没要求的动作。用 strtoul 检查完整性和范围，错了回 ERR BAD_ARG 且不改变状态。' },
        { title: '环形缓冲太小或溢出策略不明', text: '主循环卡 50ms 就能让 115200 的串口涌进约 576 字节，256 字节的环直接溢出；行缓冲 64 字节也会被长行撑爆。先定策略（丢整行并报错、丢弃到换行），再写测试。' },
        { title: '中断优先级互相阻塞', text: '串口、定时器、SysTick 的优先级配得不合适，或者中断服务函数里做了耗时操作，会让响应忽快忽慢，甚至丢字节。中断里只做最短的事，优先级按实时性需求排。' }
      ],
      quiz: [
        {
          q: '在这个项目中，串口中断服务函数最合适的职责是？',
          options: ['把收到的字节放入环形缓冲并重新启动接收', '解析整条命令并控制 PWM', '打印调试信息', '等待用户输入完整命令'],
          answer: 0,
          explanation: '中断像门铃，响了就开门拿快递，不该顺便把快递拆开试用一遍。中断服务函数只做最急的事：把收到的字节放进环形缓冲，再调用 HAL_UART_Receive_IT 重新挂接收，然后马上返回。解析命令、算亮度、printf 都留给主循环。中断里待太久，别的中断进不来，串口还会丢字节。'
        },
        {
          q: '为什么所有周期任务用 HAL_GetTick 判断，而不用 HAL_Delay？',
          options: ['避免阻塞其他任务，保持系统响应', 'HAL_GetTick 精度更高', 'HAL_Delay 只能在中断里用', 'HAL_GetTick 不需要 SysTick'],
          answer: 0,
          explanation: 'HAL_Delay(10) 会让 CPU 原地等 10ms，这 10ms 里按键不扫、串口不解析、呼吸灯不动；如果上位机正在连续发数据，行缓冲或环形缓冲都可能被撑爆。用 g_tick_1ms（或 HAL_GetTick()）做 now - last >= 10 只是问一下时间就返回，其他任务照常跑。这不是精度问题，也不是 SysTick 的问题：HAL_Delay 在主循环里当然能用，只是会把整个系统卡住。'
        },
        {
          q: '串口命令解析发现参数超范围，正确做法是？',
          options: ['返回明确的错误码，不改变当前状态', '静默截断到最大值', '直接复位芯片', '忽略这条命令，不返回任何信息'],
          answer: 0,
          explanation: 'PWM 2000 超出了 0～1000。正确做法是回 ERR BAD_ARG，并且保持当前亮度不变。这样上位机马上知道命令被拒了；悄悄截成 1000，用户会以为 2000 生效了；直接复位，一个手滑的命令就能把灯重启；完全不回，调用方只能干等。'
        }
      ],
      lab: { template: 'command-console', title: '完整项目：串口命令台', desc: '在虚拟实验室运行简化版命令台：支持 LED ON/OFF、PWM 0-1000、GET 和 HELP。' }
    }
  ];

  window.HALLessons = (window.HALLessons || []).concat(lessons);
})();
