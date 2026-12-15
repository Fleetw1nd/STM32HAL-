/* =========================================================
   HAL 工坊 · 第一章：起步
   ========================================================= */
(function () {
  'use strict';
  const md = String.raw;

  const lessons = [
    {
      id: 'meet-f103',
      chapter: 'start',
      order: 1,
      title: '认识 STM32F103C8T6',
      subtitle: '一块蓝色小板，怎么就成了很多人的嵌入式起点？',
      lead: '如果你刚拿到一块蓝色小板，上面只有一颗黑色芯片、几个小元件和两排针，你可能会想：这东西连屏幕都没有，能干什么？其实它是一台完整的“微型电脑”，只是没有键盘、显示器和外壳。这一课先不写代码，我们先把这台小电脑看清楚：它有什么、靠什么活着、程序放在哪、引脚怎么认，以及 CubeMX、IDE、ST-Link 这些工具各自在忙什么。把这几个画面建立起来，后面的代码就不是“魔法”了。',
      difficulty: '入门',
      duration: 40,
      tags: ['F103C8T6', '最小系统', '选型'],
      objectives: [
        '能用大白话说清 F103C8T6 是什么、能做什么',
        '知道最小系统由哪几部分组成，以及为什么缺一不可',
        '分得清 Flash 和 SRAM 分别装什么',
        '看懂 PA0、PB12 这类引脚名字，知道哪些引脚要“绕开”'
      ],
      sections: [
        {
          id: 'board',
          title: '先看这颗芯片：它其实是一台微型电脑',
          body: md`
先别急着看代码。把你手里的蓝色小板想成一台缩小版的电脑：它同样有“大脑”“硬盘”“内存”和“手脚”，只是没有屏幕、键盘和外壳。这台电脑的核心，就是中间那颗黑色芯片——**STM32F103C8T6**。

拿它和普通电脑对照一下，会很容易理解：

| 普通电脑 | F103C8T6 里的对应物 | 它负责什么 |
| --- | --- | --- |
| CPU（处理器） | Cortex-M3 内核 | 一条一条执行你写的指令 |
| 硬盘 / SSD | Flash | 存放程序；断电后内容还在 |
| 内存条 | SRAM | 程序运行时临时放变量；断电后清空 |
| 键盘、鼠标、网口 | GPIO、串口、ADC、定时器等外设 | 和外面的按键、LED、传感器、电脑打交道 |

这里出现了一个新词：**外设**。先把它理解成“CPU 以外、专门干某件事的小模块”。串口负责和电脑聊天，定时器负责数时间，ADC 负责量电压，GPIO 负责读按键、点 LED。CPU 通过寄存器给它们下命令，它们把结果交回来。

再看型号 **STM32F103C8T6**。这串字符像它的身份证，拆开看是有含义的：

- **STM32**：ST 公司的 32 位单片机家族；
- **F**：主流基础型系列；
- **103**：F1 系列里的具体子系列；
- **C**：48 个引脚；
- **8**：64KB Flash；
- **T**：LQFP 封装（芯片外形和引脚排列）；
- **6**：工业级温度范围。

这些字母不用死背，买芯片、查数据手册时对照着看就行。你现在只要记住：**它是一颗有 CPU、有存储、有各种外设的单片机。**

它的主要资源如下：

| 资源 | 规格 | 你可以拿它做什么 |
| --- | --- | --- |
| 内核 | Cortex-M3，最高 72MHz | 主循环、状态机、PID、轻量算法 |
| Flash | 64KB（从 0x08000000 开始） | 存放程序、常量表、字库 |
| SRAM | 20KB（从 0x20000000 开始） | 全局变量、栈、堆、缓冲区 |
| GPIO | 37 个，多数 5V 容忍 | LED、按键、继电器、传感器 |
| ADC | 2 个 12 位，最多 10 个外部通道 | 电位器、光敏电阻、电池电压 |
| 定时器 | 3 个通用定时器 + 1 个高级定时器（TIM1～TIM4） | 定时中断、PWM、输入捕获 |
| 串口 | 3 个 USART | 调试输出、蓝牙、上位机通信 |
| 总线 | 2 个 I2C、2 个 SPI、CAN、USB | OLED、EEPROM、Flash、CAN 节点 |
| 调试 | SWD（PA13 / PA14） | ST-Link 下载、单步、看变量 |

“72MHz、64KB Flash、20KB RAM”听起来很小，对吧？确实不大。但 72MHz 意味着芯片每秒有 7200 万个时钟节拍，一个节拍大约 13.9 纳秒。一个闪灯程序通常只有几 KB；20KB SRAM 等于 20480 字节，放一块 128×64 单色 OLED 的显存（128×64÷8 = 1024 字节）再加上一些变量也够。真正要做复杂界面或大算法时，才会觉得紧张。

所以这块芯片的定位不是“什么都能干”，而是**用很小的成本，稳定地控制硬件**：读一个按键、输出一路 PWM、量一个电压、和电脑说几句话。这些正是嵌入式设备每天都在做的事。

> [!NOTE] C8T6 和“蓝板”不是一回事
> F103C8T6 是**芯片型号**；“Blue Pill / 蓝色小药丸”是淘宝上常见的**开发板**。开发板把芯片、晶振、复位电路、BOOT 跳线、USB 口、稳压器和排针都装在一块小 PCB 上。芯片像发动机，开发板像已经装好轮子、油箱和仪表盘的车。你买的是开发板，写代码时面对的是芯片。

**Cortex-M3 的哈佛结构**这个词也常出现。听起来很唬人，其实可以先理解成：芯片内部给“取指令”和“读写数据”修了两条不同的路，这样取指令和读数据可以同时进行，不用挤在一条路上。你暂时不用管流水线细节，只要知道：**CPU 每个时刻只执行一条指令**，所谓“同时做好几件事”，通常是它飞快地在几件事之间切换。

> [!KEY] 先记住三句话
> 1. STM32F103C8T6 是一台“微型电脑”：CPU 是大脑，Flash 是笔记本，SRAM 是草稿纸，外设是手脚。
> 2. 资源不大，所以每一块存储、每一个引脚都要省着用、算清楚用。
> 3. 开发板 = 芯片 + 让它跑起来的外围电路 + 方便你接线的排针。
`
        },
        {
          id: 'minimum-system',
          title: '最小系统：让芯片“活过来”的四件套',
          body: md`
上一节我们把芯片比作一台小电脑。可是，一颗裸芯片放在桌上，它是不会自己工作的。把它想成一个刚出生的人：要吃饭，要有心跳，要能醒来，还要知道“今天从哪里开始”。

对应到 STM32，就是四件事：**电源、时钟、复位、启动模式**。这四样加上芯片，就是所谓的“最小系统”。

:::html
<div class="flow-diagram">
  <span class="flow-node">3.3V 电源</span><span class="flow-arrow">+</span>
  <span class="flow-node">8MHz 晶振</span><span class="flow-arrow">+</span>
  <span class="flow-node">复位电路</span><span class="flow-arrow">+</span>
  <span class="flow-node">BOOT0 / BOOT1</span><span class="flow-arrow">→</span>
  <span class="flow-node hl">STM32 正常工作</span>
</div>
<p class="diagram-caption">最小系统 = 让芯片能启动并稳定运行的必要外围</p>
:::

**第一件：电源。** STM32F103 的工作电压通常是 2.0V～3.6V，开发板用 3.3V。每个电源引脚旁边一般都会放一个 0.1μF 的小电容，叫**去耦电容**。它像小区里的蓄水池：芯片突然要电时，先由近处的蓄水池顶上，避免电压瞬间掉下去。电容越靠近电源引脚越好。

USB 口送进来的是 5V，芯片要的是 3.3V，所以开发板上会有一个稳压芯片（LDO 或 DC-DC）负责降压。**5V 不能直接接到芯片的 3.3V 电源引脚上。**

**第二件：时钟。** 时钟就是芯片的心跳。芯片内部自带一个 8MHz 的 HSI 振荡器，好处是不用外接晶振就能跑；缺点是精度一般，会随温度漂移，就像一块便宜的电子闹钟。开发板上通常还焊了一颗 8MHz 的外部晶振，叫 HSE；它更准，配合芯片里的 PLL（锁相环，可以理解成“倍频齿轮”）能变成 72MHz，像一块石英表。

那为什么不用内部 HSI 就好了？因为串口这类通信对时间很敏感。内部时钟偏 1%，双方按不同速度收数据，聊久了就会错位，表现为偶尔乱码。正式项目通常优先用外部晶振。

**第三件：复位。** 芯片上有一个 NRST 引脚，低电平时会让芯片复位。复位电路通常是：NRST 通过 10kΩ 电阻上拉到 3.3V，同时通过 0.1μF 电容接地，再并一个复位按键。按下按键，NRST 被拉到 GND，芯片复位；松开后，上拉电阻把它拉回高电平，芯片重新开始运行。

“复位”不是“关机”。它更像电脑重启：CPU 回到程序开头，重新走一遍启动流程，全局变量重新初始化；Flash 里的程序还在。复位的原因有很多：上电、按下复位键、看门狗超时、软件主动复位。

**第四件：启动模式。** 芯片上电后，CPU 要先知道“我从哪里取第一条指令”。BOOT0 和 BOOT1 两个引脚就是用来回答这个问题的：

| BOOT0 | BOOT1 | 启动区域 | 典型用途 |
| --- | --- | --- | --- |
| 0 | 任意 | 主 Flash | 正常运行程序 |
| 1 | 0 | 系统存储器 | 串口 ISP 下载 |
| 1 | 1 | 内置 SRAM | 调试与特殊实验 |

BOOT0 就像一个岔路口的路牌：路牌指错方向，程序就会去别的地方找指令。比如 ST-Link 一直识别不到芯片，或者下载后程序不跑，先看看 BOOT0 是不是 0。串口下载（ISP）时需要 BOOT0=1，下载完再改回 0 并复位。

> [!WARNING] 下载失败先看 BOOT0
> 如果 ST-Link 一直识别不到芯片，先确认 BOOT0 是否为 0，再检查 SWD 线是否接反、板子是否供电。串口下载则需要 BOOT0=1，下载完成后改回 0 再复位。别急着重装驱动，先把这几个物理开关查一遍。

**开发板上的 5V 引脚**通常来自 USB，给舵机、OLED 模块供电可以，但**不要把它当 GPIO 使用**，也不要用 GPIO 直接给大电流负载供电。这个坑后面讲 GPIO 时还会展开。

> [!KEY] 最小系统四件套
> 电源让它有力气，时钟让它有节奏，复位让它能重新开始，BOOT0/BOOT1 告诉它从哪里开始。四样缺一不可。
`
        },
        {
          id: 'memory-map',
          title: 'Flash、SRAM 和寄存器：程序到底住在哪',
          body: md`
你在代码里写下一句 %%int count = 0;%%，或者定义一个 128 字节的数组。有没有想过：这个变量到底住在芯片的哪个角落？上电的时候它从哪来，掉电以后它还在吗？

芯片里的每个存储位置都有一个**地址**，就像每间房子都有门牌号。CPU 想读写某个东西，本质上就是去某个地址取数据或写数据。地址通常用十六进制表示，所以你会看到一堆 0x 开头的数字，比如 0x08000000、0x20000000。

先看一张“城市地图”：

| 区域 | 起始地址 | 用途 | 掉电后 |
| --- | --- | --- | --- |
| 主 Flash | 0x0800 0000 | 程序代码、const 常量、字库 | 保留 |
| SRAM | 0x2000 0000 | 全局变量、栈、堆、缓冲区 | 丢失 |
| 外设寄存器 | 0x4000 0000 附近 | GPIO、USART、TIM 等控制寄存器 | 复位后默认值 |
| 系统存储器 | 0x1FFF F000 附近 | ST 出厂 Bootloader | 只读 |
| 内核私有外设 | 0xE000 E000 | NVIC、SysTick、SCB | 复位后默认值 |

这几个区域，用生活里的东西来记会轻松很多：

- **Flash** 像一本笔记本或衣柜：东西放进去，合上本子、关灯睡觉（断电），它还在；但你不能像草稿纸那样随便涂改，写入要按块擦除。
- **SRAM** 像书桌或草稿纸：读写快，随手就能改；但一关灯（断电），桌上的东西就没了。
- **寄存器** 像设备面板上的一排排小开关：你拨动它们，GPIO、串口、定时器就按你的意思工作。
- **系统存储器** 是 ST 出厂时放进去的 Bootloader，相当于厂家留下的“维修入口”。
- **内核私有外设** 里放着中断控制器、系统节拍定时器这些“CPU 内部的管理员”。

CubeMX 生成的链接脚本会告诉链接器两件关键的事：“程序放到 0x08000000 开始的地方，RAM 放到 0x20000000 开始的地方”。链接器就像一个搬家工人，把你的代码和变量按地址安排进芯片。

那么，哪些东西会放进 Flash，哪些会放进 SRAM 呢？看个例子：

~~~c title="存放位置示意"
const uint8_t font[] = {0x00, 0x3C, 0x42, 0x00};  // 只读常量，放 Flash
uint8_t rx_buf[128];                              // 运行时要改，放 SRAM

void demo(void)
{
  int count = 0;        // 局部变量，通常放在栈上（也属于 SRAM）
  count++;              // 运行时改的是 SRAM/栈里的那一份
}
~~~

**栈（Stack）** 和 **堆（Heap）** 是两个经常听到的词：

- **栈** 像一摞盘子。调用一个函数时，把返回地址、局部变量等“放一个盘子上来”；函数返回时，再把这个盘子拿走。函数一层套一层调用，盘子就一层层叠上去。栈的空间通常不大，递归太深或局部数组太大，就会“盘子摞太高”——栈溢出。
- **堆** 像临时仓库，给 %%malloc%% 这类函数使用。用的时候申请一块，不用的时候还回去。听起来很灵活，但裸机工程里一般不建议频繁 %%malloc%%：容易产生碎片、可能申请失败、也会让程序更难预测。能静态分配就静态分配。

来看一个新手很容易犯的错：

~~~c
void bad_func(void)
{
  uint8_t buffer[30000];   // 想申请 30KB 的局部数组
  // ...
}
~~~

F103C8T6 总共只有 20KB SRAM，而局部数组通常放在栈上。30000 字节已经超过整块 SRAM，程序很可能直接跑飞或者进 HardFault（硬件错误异常）。正确做法是：要么把数组改小，要么放到全局/静态区并算好总 RAM，要么想清楚是不是根本不需要这么大一块缓冲。

> [!TIP] 20KB SRAM 够不够？
> 一个 128×64 的单色 OLED 显存就要 128×64÷8 = 1024 字节，约 1KB；串口环形缓冲、协议帧、栈、全局变量加起来很快就上去了。编译后看 IDE 的 RAM 占用，别等到 HardFault 才发现栈溢出。

> [!KEY] 三个词，三种性格
> Flash：掉电还在，放程序；SRAM：掉电清空，放变量；寄存器：芯片的开关面板，控制外设。写代码时心里有这张地图，你就不会问“为什么我的变量重启就没了”。
`
        },
        {
          id: 'pins',
          title: '引脚命名：PA0、PB12 和一个引脚的多种身份',
          body: md`
芯片四周边上那一排排金属脚，叫**引脚**。把它想成芯片伸出去的手：要读按键、点 LED、发串口、量电压，都得靠这些手去碰外面的电路。

STM32 的 GPIO（通用输入输出）按端口分组：**GPIOA、GPIOB、GPIOC**，每组最多 16 个引脚，编号 0～15。所以：

- %%PA0%% 表示端口 A 的第 0 号引脚；
- %%PB12%% 表示端口 B 的第 12 号引脚；
- %%PC13%% 表示端口 C 的第 13 号引脚，很多蓝色小板的板载 LED 就接在这里。

“GPIO”是 General-Purpose Input/Output 的缩写，中文叫“通用输入输出”。说人话就是：**平时可以当普通的输入/输出用，也可以交给其他外设当专用引脚。**

一个引脚通常不止一个身份：

- **普通 GPIO**：软件直接读写高低电平，比如点 LED、读按键。
- **复用功能（Alternate Function）**：把引脚交给 USART、SPI、I2C、TIM 等外设控制。
- **模拟输入**：把引脚接到 ADC，读连续变化的电压。
- **调试接口**：PA13 / PA14 默认是 SWDIO / SWCLK，用来下载和调试程序。

“一个引脚多种身份”可以想成一个多功能插座：你可以插台灯，也可以插充电器，还可以接网线，但**同一时刻通常只能选一种主要功能**。比如 PA9 在芯片手册里可以当普通 GPIO，也可以当 **USART1_TX**（串口 1 的发送脚），还可以当 **TIM1_CH2**（定时器 1 的通道 2）。CubeMX 里的引脚图，就是在帮你选“这个插座今天到底插什么”。

这里有个很典型的错误：

> 你在 CubeMX 里把 PA9 配成了普通输出，代码里却调用 USART1 发送数据。结果串口终端什么也收不到。为什么？因为 PA9 这个“插座”还没有交给 USART1，USART1 的 TX 信号根本没有接到引脚上。要让它工作，得把 PA9 配成 **USART1_TX**（复用推挽），再初始化串口。

所以，看到代码里有串口发送、却没有数据出来，除了查代码，也要查一眼：**引脚功能选对了吗？**

**5V 容忍（FT）** 是另一个常见词。它表示这个引脚作为数字输入时，可以承受 5V 电压；但注意两点：

1. “能承受 5V”说的是输入信号，不是让 5V 给芯片供电；
2. **模拟输入引脚不耐 5V**。ADC 采样的电压必须在 0～VDDA（通常 3.3V）之间。5V 传感器的输出不能直接接进 ADC，要先用电阻分压或用运放/电平转换把电压降到 3.3V 以内。

常见引脚和用途对照：

| 引脚 | 常见复用 | 实验建议 |
| --- | --- | --- |
| PA0～PA7 | ADC1_IN0～IN7、TIM2_CH1～4 | 电位器、PWM LED |
| PA9 / PA10 | USART1_TX / RX | 串口调试、蓝牙 |
| PA13 / PA14 | SWDIO / SWCLK | 留给下载调试，别占用 |
| PB6 / PB7 | I2C1_SCL / SDA | OLED、EEPROM |
| PC13 | 板载 LED（低电平点亮） | 第一个闪灯实验 |

> [!DANGER] 三个容易烧芯片的动作
> 1. 把 5V 直接接到 3.3V 电源引脚；2. 用 GPIO 直接驱动电机或舵机电源；3. 把超过 3.3V 的模拟电压送进 ADC。数字引脚“能承受 5V”不等于整个芯片都能接 5V，也不等于可以拿它当电源用。

> [!KEY] 引脚怎么记
> 先看端口字母（A/B/C），再看编号（0～15）。PA9 是“A 组的 9 号手”。每个引脚可以当普通 IO、复用功能、模拟输入或调试口，但同一时刻通常只能选一种。
`
        },
        {
          id: 'toolchain',
          title: '工具链：CubeMX、IDE、ST-Link 各管哪一段',
          body: md`
第一次装环境，看到 CubeMX、Keil、STM32CubeIDE、VS Code、ST-Link、下载器、编译器……很容易懵：我到底要装几个？它们谁管谁？

把做 STM32 项目想成开一家小饭馆：CubeMX 是设计菜单、准备食材的人；IDE 是厨房，里面放着写代码的桌子和灶台；编译器是厨师，把 C 语言“翻译”成芯片能执行的机器码；ST-Link 是服务员，把做好的菜端到芯片里。这样一分，就不乱了。

:::html
<div class="flow-diagram">
  <span class="flow-node hl">STM32CubeMX</span><span class="flow-arrow">生成初始化代码 →</span>
  <span class="flow-node">Keil / STM32CubeIDE / VS Code</span><span class="flow-arrow">编译 →</span>
  <span class="flow-node">.hex / .elf</span><span class="flow-arrow">下载 →</span>
  <span class="flow-node hl">ST-Link → 芯片</span>
</div>
<p class="diagram-caption">CubeMX 负责“配置与生成”，IDE 负责“写代码与编译”，ST-Link 负责“把程序送进芯片”</p>
:::

具体来说：

- **STM32CubeMX**：图形化配置工具。你在界面里选芯片、点引脚、配时钟、开外设，它生成一大套初始化代码和工程文件。**它不替你写业务逻辑**，只负责把硬件“准备好”。
- **STM32CubeIDE**：ST 官方的免费 IDE，把 CubeMX、编辑器、编译器、调试器都集成在一起。对新手来说，装一个就能开始。
- **Keil MDK**：国内教程里很常见，需要另外安装 STM32F1 的器件支持包。注意它是商业软件，部分版本有代码大小限制。
- **VS Code + CMake / PlatformIO**：更现代的组合，适合喜欢命令行和 Git 的人；对完全新手来说，前期配置会多一点。
- **ST-Link V2**：最常用的下载器。它通过 SWD 接口和板子相连，一般接四根线：**3V3、SWDIO、SWCLK、GND**。

这里要分清两个容易混的动作：

- **编译**：把 C 代码翻译成芯片能执行的机器码，生成 .hex 或 .elf 文件。编译通过，只说明“语法和链接没问题”，不代表程序逻辑一定对。
- **下载（烧录）**：把机器码写进芯片的 Flash。ST-Link 就是干这个的；写进去之后，芯片复位开始运行。

开发板上的 4 针 SWD 排针通常标着 3V3、SWDIO、SWCLK、GND。下载器只提供参考电压，**不建议用 ST-Link 的 3V3 给整块板子供电**；板子请用 USB 或外部电源。板子没电，ST-Link 再贵也认不到芯片。

> [!TIP] 选一个工具链，先跑通再折腾
> 不要一开始就同时装 Keil、CubeIDE、VS Code 和 PlatformIO。选一个能编译、能下载、能打断点的，先把 LED 闪烁跑通，再考虑迁移。工具是手段，不是学习目标；装五个工具不等于学会了五个技能。

> [!KEY] 记住这条流水线
> CubeMX 生成配置 → IDE 写代码并编译 → 生成 .hex/.elf → ST-Link 通过 SWD 下载 → 芯片运行。每一步都有它自己的“翻车点”，出问题时先判断是哪一段坏了。
`
        }
      ],
      functions: [
        {
          name: 'HAL_Init',
          signature: 'HAL_StatusTypeDef HAL_Init(void)',
          brief: 'HAL 库的“开机准备”。',
          detail: '它会配置 Flash 预取、NVIC 优先级分组和 HAL 的时基（SysTick，默认每 1ms 跳一次）。HAL_Delay 能数毫秒，靠的就是这个时基。',
          note: 'CubeMX 生成的 main() 第一句就是它。自己重写启动流程时，别忘了调用。'
        },
        {
          name: 'SystemClock_Config',
          signature: 'void SystemClock_Config(void)',
          brief: '按 CubeMX 时钟树的设置，把系统时钟配起来。',
          detail: '内部依次配置 HSE/HSI、PLL 倍频、AHB/APB 分频，最后把 SYSCLK 切到 PLL。你通常不需要手写，但要知道它决定了芯片“跑多快”。',
          note: '改时钟树后要重新生成，不要只改 main.c 里的几行。'
        }
      ],
      pitfalls: [
        { title: '把开发板当成“5V 系统”', text: 'STM32 的 GPIO 逻辑是 3.3V。5V 模块的信号线需要电平转换，或者确认对方是开漏输出且引脚支持 5V 容忍；不能因为“能承受 5V”就往引脚上灌 5V 电源。' },
        { title: '忽略 PC13 LED 是低电平点亮', text: '很多蓝板的 PC13 LED 阳极接 3.3V、阴极接 PC13。写 RESET（低电平）灯才亮，写 SET（高电平）反而灭。如果你按“高电平亮”去理解，会以为程序没跑。' },
        { title: '拿 PA13 / PA14 做普通 IO', text: '这两个默认是 SWD 调试口。把它们改成普通 IO 且关闭调试功能后，ST-Link 可能再也连不上，需要接复位线或改用串口下载恢复。初学阶段先留着。' },
        { title: '把 ADC 引脚接到 5V 传感器输出', text: 'ADC 输入范围是 0～VDDA（通常 3.3V），超压可能损坏引脚。5V 信号要先分压或用运放调理到 3.3V 以内；数字引脚能容忍 5V 不代表 ADC 也能。' },
        { title: '相信“兼容芯片”的一切', text: '市场上的 CS32、APM32 等兼容片可能在时钟、USB、Flash 容量上有差异。初学建议用正品或明确说明兼容性的板子，免得把时间花在“为什么教程代码在我这不一样”上。' }
      ],
      quiz: [
        {
          q: 'STM32F103C8T6 的 64KB Flash 与 20KB SRAM 分别主要用来做什么？',
          options: ['Flash 存程序与常量，SRAM 存运行时变量与栈', 'Flash 存变量，SRAM 存程序', '两者都只存程序', 'Flash 用来存时钟配置，SRAM 用来存引脚'],
          answer: 0,
          explanation: 'Flash 像笔记本，断电内容还在，用来放程序代码和 const 常量；SRAM 像草稿纸，读写快但断电清空，用来放全局变量、栈、堆和缓冲区。'
        },
        {
          q: '想让芯片从主 Flash 正常启动，BOOT0 应该是什么电平？',
          options: ['低电平（0）', '高电平（1）', '悬空即可', '必须接 5V'],
          answer: 0,
          explanation: 'BOOT0 是启动路牌。BOOT0=0 时从主 Flash 启动，也就是正常运行你的程序；BOOT0=1 才会进入系统存储器（串口下载）或 SRAM 启动。'
        },
        {
          q: '关于 PA13 / PA14，下面哪种说法正确？',
          options: ['默认用于 SWD 调试，初学阶段应尽量保留', '只能做 ADC 输入', '是电源引脚', '可以随便占用，不影响下载'],
          answer: 0,
          explanation: 'PA13/PA14 默认是 SWDIO/SWCLK，ST-Link 下载和调试都靠它们。把它们改成普通 IO 并关闭调试功能后，可能再也连不上调试器。'
        }
      ],
      lab: { template: 'led-blink', title: '点亮第一颗 LED', desc: '不用接线，先用板载 PC13 体验一次虚拟烧录。' }
    },

    {
      id: 'cubemx-first',
      chapter: 'start',
      order: 2,
      title: 'CubeMX 第一个工程',
      subtitle: '从“新建工程”到一颗会闪的 LED，一步一步来',
      lead: '上一课我们认识了芯片，这一课把“怎么让芯片跑起来”走一遍。不妨把 CubeMX 想成装修房子时的设计图和基础施工：它帮你把水电、墙面、门窗都按你的选择做好，但家具怎么摆、灯什么时候亮，还得你自己写。第一次打开 CubeMX 看到满屏选项，别慌，你不需要一次记住所有按钮，只要知道每一步在做什么，以及为什么这样做。',
      difficulty: '入门',
      duration: 30,
      tags: ['CubeMX', '工程生成', 'LED'],
      objectives: [
        '知道 CubeMX 帮你生成了什么、没帮你做什么',
        '能照着步骤新建一个 F103 工程并生成代码',
        '看懂 main.c 的主干结构和 USER CODE 区域',
        '能编译、下载，并知道灯不闪时先查哪里'
      ],
      sections: [
        {
          id: 'what-cubemx-does',
          title: 'CubeMX 到底替你做了什么',
          body: md`
先想象你要装修一间房子。设计师（CubeMX）会先问你：要不要改水电？灯装在哪？空调走哪路电？你做完选择题，他给你一张设计图和一份基础施工方案。但“晚上几点开灯、开几盏灯”这种生活习惯，得你自己决定。

STM32CubeMX 做的事也类似：**你负责选配置，它负责把配置翻译成初始化代码。** 一个最小的 LED 闪烁工程，它会生成：

- 启动文件（汇编）和链接脚本：告诉芯片上电后从哪里开始执行、代码和 RAM 放在哪；
- 系统时钟初始化 %%SystemClock_Config()%%：把芯片从默认的内部时钟切到你选的外部晶振 + PLL；
- GPIO 初始化 %%MX_GPIO_Init()%%：把 PC13 配成推挽输出，并设置初始电平；
- HAL 库初始化 %%HAL_Init()%%：准备 HAL 时基、中断优先级分组等；
- 中断向量表、HAL 时基、外设初始化代码；
- 工程文件（Keil、CubeIDE、Makefile 或 CMake），让你可以直接打开、编译。

注意最后一句：**它不会替你写业务逻辑。** 主循环里“翻转 LED、等 500ms”这几行，仍然要你自己写。所以学习 HAL 的正确姿势是：

> CubeMX 负责“把硬件准备好”，你负责“让硬件做事”。

举个例子：如果你想让 PC13 上的 LED 每 500ms 闪一次，CubeMX 只会帮你把 PC13 配成输出；至于“什么时候输出高、什么时候输出低”，它不知道你的想法，也不会替你写。读懂这一点，你后面的学习重点就很清楚了：**配置交给 CubeMX，行为交给代码。**

> [!NOTE] 先安装，再新建
> 安装 CubeMX 时建议路径不要有中文和空格，并安装对应的 STM32F1 支持包。首次启动需要登录 ST 账号并下载固件包。如果公司或学校网络限制，可以找离线固件包导入。版本不同，按钮位置可能略有差异，但流程和概念是一样的。

`
        },
        {
          id: 'new-project',
          title: '新建工程：跟着点一遍，不慌',
          body: md`
下面以 **STM32F103C8Tx** 和 **PC13 板载 LED** 为例。你不需要背下每一步，只要理解“先选芯片、再留调试口、再配时钟和引脚、最后生成”的顺序。不同 CubeMX 版本的按钮位置可能不太一样，但做的事情相同。

:::html
<div class="mx-steps">
  <div class="mx-step"><div><h4>选择芯片</h4><p>File → New Project → 搜索 <code>STM32F103C8</code> → 双击 <b>STM32F103C8Tx</b>。不要选错封装。</p></div></div>
  <div class="mx-step"><div><h4>配置调试接口</h4><p>System Core → SYS → Debug 选择 <code>Serial Wire</code>。否则 PA13/PA14 不会自动保留，下载器可能连不上。</p></div></div>
  <div class="mx-step"><div><h4>配置时钟源</h4><p>System Core → RCC → High Speed Clock (HSE) 选 <code>Crystal/Ceramic Resonator</code>，使用板载 8MHz 晶振。</p></div></div>
  <div class="mx-step"><div><h4>配置时钟树</h4><p>Clock Configuration 里把 HCLK 设为 72MHz，选择 HSE + PLL，让 CubeMX 自动计算分频。后面的时钟课会详细讲。</p></div></div>
  <div class="mx-step"><div><h4>配置 LED 引脚</h4><p>在芯片图上点击 <b>PC13</b>，选择 <code>GPIO_Output</code>。然后到 GPIO 设置里把初始电平设为 High，模式设为 Push Pull，速度 Low。</p></div></div>
  <div class="mx-step"><div><h4>工程设置</h4><p>Project Manager → Project Name / Location / Toolchain。Application Structure 选 Advanced，Code Generator 勾选“Generate peripheral initialization as a pair of .c/.h files”（可选）。</p></div></div>
  <div class="mx-step"><div><h4>生成代码</h4><p>点击 <code>GENERATE CODE</code>。看到 “Code generation completed” 后打开工程。</p></div></div>
</div>
:::

**为什么一开始就要选 Serial Wire？** 因为 PA13、PA14 默认是 SWD 调试口，ST-Link 就是通过它们给芯片下载程序、打断点的。如果 SYS 里 Debug 选成 No Debug，CubeMX 会把这两个引脚当普通 IO 处理，板子可能还能跑，但你之后想下载就麻烦了。初学阶段，这一步不要省。

**为什么 PC13 的初始电平要设 High？** 因为大多数蓝色小板的 PC13 LED 是**低电平点亮**：LED 阳极接 3.3V，阴极接 PC13。PC13 输出低电平时，电流从 3.3V 经过 LED 流进引脚，灯亮；输出高电平时，两边都是 3.3V，没有电流，灯灭。所以初始 High 表示“先关着”，避免一上电就亮。你的板子如果不是这种接法，先看原理图再定。

举个例子：如果你不小心把 PC13 的初始电平设成了 Low，上电时灯会先亮着，等主循环第一次 Toggle 才灭。功能上似乎也能闪，但“上电先亮一下”会让调试的人误以为程序多跑了一步；对新手来说，这种小细节很容易让人怀疑自己代码写错了。

**如果板子没有 8MHz 晶振，却选了 Crystal 会怎样？** 程序会卡在等 HSE 起振的地方，LED 当然不会闪。这时可以先把 RCC 改成 HSI 内部时钟让程序先跑起来，或者确认板子上到底有没有晶振。硬件问题不要靠改代码硬猜。

> [!TIP] 先不用管所有选项
> 第一次新建工程，只要保证：芯片型号对、Debug 选 Serial Wire、时钟 72MHz、PC13 配成 GPIO_Output、工程路径没有中文和空格。其他外设（串口、定时器、ADC）等用到时再开，不需要一次全配。

`
        },
        {
          id: 'generated-code',
          title: '生成代码的结构：从复位到 while(1)',
          body: md`
点完 GENERATE CODE，打开 %%Core/Src/main.c%%，你会看到一大段自动生成的代码，可能还有几百行。先别被吓到，我们只看主干。就像看一栋房子，先看承重墙，不看每一颗螺丝。

~~~c title="Core/Src/main.c（节选）"
#include "main.h"

static void SystemClock_Config(void);
static void MX_GPIO_Init(void);

int main(void)
{
  HAL_Init();                 // 初始化 HAL、SysTick
  SystemClock_Config();      // 配置 72MHz 时钟
  MX_GPIO_Init();            // 初始化 GPIO（PC13 已配好）

  while (1)
  {
    /* USER CODE BEGIN WHILE */
    HAL_GPIO_TogglePin(GPIOC, GPIO_PIN_13);
    HAL_Delay(500);
    /* USER CODE END WHILE */
  }
}

static void MX_GPIO_Init(void)
{
  GPIO_InitTypeDef GPIO_InitStruct = {0};

  __HAL_RCC_GPIOC_CLK_ENABLE();          // 打开 GPIOC 时钟

  GPIO_InitStruct.Pin = GPIO_PIN_13;
  GPIO_InitStruct.Mode = GPIO_MODE_OUTPUT_PP;
  GPIO_InitStruct.Pull = GPIO_NOPULL;
  GPIO_InitStruct.Speed = GPIO_SPEED_FREQ_LOW;
  HAL_GPIO_Init(GPIOC, &GPIO_InitStruct);

  HAL_GPIO_WritePin(GPIOC, GPIO_PIN_13, GPIO_PIN_SET); // 初始灭
}
~~~

我们一行一行看主函数：

1. **%%HAL_Init()%%**：给 HAL 库做开机准备。它会让 SysTick 每 1ms 跳一次，这样后面的 %%HAL_Delay()%% 才能数毫秒。
2. **%%SystemClock_Config()%%**：把芯片从默认的内部时钟切到 72MHz。这一步决定了 CPU 和所有外设“跑多快”。
3. **%%MX_GPIO_Init()%%**：把 PC13 配成推挽输出，并先把电平设为高（灯灭）。
4. **%%while (1)%%**：主循环。%%1%% 在 C 语言里表示“永远为真”，所以这个循环会一直转下去。嵌入式程序通常不应该“退出”，因为芯片退出后还能干什么呢？
5. 循环里：翻转 PC13，等 500ms。翻转一次亮，再等 500ms，再翻转一次灭——于是灯以 1Hz 闪烁（亮 0.5 秒、灭 0.5 秒）。

再看 %%MX_GPIO_Init()%% 里做了什么：

- %%GPIO_InitTypeDef GPIO_InitStruct = {0};%%：定义一个“引脚配置单”，并全部清零，避免里面有随机值。
- %%__HAL_RCC_GPIOC_CLK_ENABLE();%%：打开 GPIOC 的时钟。STM32 的外设默认是关着的，为了省电；不开时钟，你后面写 PC13 的配置寄存器是无效的。
- 填配置单：Pin 选 13 号，Mode 选推挽输出，Pull 选无上下拉，Speed 选低速。
- %%HAL_GPIO_Init(GPIOC, &GPIO_InitStruct);%%：把配置单交给 HAL，让它真正写进寄存器。
- 最后写高电平，让灯先灭。

**运行顺序是：复位 → 启动文件 → main() → HAL_Init() → 时钟配置 → 外设初始化 → while(1)。** 在 %%while(1)%% 之前的所有初始化只执行一次；进入主循环后，程序就在里面一圈一圈地转。

**主循环里能写什么？** 写业务逻辑。但如果你想用中断、DMA 或 PWM，光初始化还不够。比如 PWM，CubeMX 只帮你把定时器和通道配好，你得在初始化阶段调用 %%HAL_TIM_PWM_Start()%% 才会真正开始输出。很多人觉得“我配置了但不工作”，原因就在这里：**初始化是“准备好”，Start 才是“开始”。**

> [!KEY] 看 main.c 的顺序
> 先准备好硬件（HAL_Init → 时钟 → GPIO/外设初始化），再进入 while(1) 做事情。初始化只做一次，循环反复执行。

`
        },
        {
          id: 'user-code',
          title: 'USER CODE：CubeMX 唯一不会动你的地方',
          body: md`
CubeMX 很勤快，你每次点 GENERATE CODE，它都会重新生成那些初始化文件。如果你手写的代码放在普通位置，重新生成时很可能会被覆盖。为了保护你的代码，CubeMX 用一对注释标出了“安全区”：

~~~c
/* USER CODE BEGIN 2 */
// 你写的初始化代码
/* USER CODE END 2 */
~~~

规则很简单：**你的代码写在 USER CODE BEGIN / END 之间，尤其是 main.c、stm32f1xx_it.c、main.h。** 写在区域外的代码，下次重新生成时可能就没了。

USER CODE 后面的编号（1、2、3、4……）只是位置编号，不是优先级。它们分布在 main() 的不同位置，比如：

- %%USER CODE BEGIN 1%%：在时钟配置附近；
- %%USER CODE BEGIN 2%%：在外设初始化之后、主循环之前；
- %%USER CODE BEGIN WHILE%%：在主循环里；
- %%USER CODE BEGIN 3%%：主循环末尾。

举个例子，你想启动一个定时器中断，可以这样写：

~~~c
/* USER CODE BEGIN 2 */
HAL_TIM_Base_Start_IT(&htim2);
/* USER CODE END 2 */
~~~

这行代码放在 USER CODE 2 里，表示“初始化做完之后，把定时器中断启动起来”。CubeMX 重新生成时，这一行会被保留；如果你把它写在 USER CODE 外面，下次生成可能就不见了。

**如果我在 USER CODE 外面写了代码，会怎样？** 轻则下次生成后代码消失，编译报错；重则你自己也不记得改过，调试半天。更麻烦的是，改工程配置、重命名外设、切换工具链时，即使有 USER CODE 保护，也可能有意外变化。

所以还有一条工程习惯：**重新生成前先提交 Git，或者至少复制一份工程。** 不要把“唯一一份代码”交给自动生成器。

> [!WARNING] 重新生成前先备份
> 即使有 USER CODE 保护，改工程配置、重命名外设、切换工具链也可能带来意外。用 Git 或至少复制一份工程，永远给自己留后路。

`
        },
        {
          id: 'build-flash',
          title: '编译、下载、看结果：第一次让灯闪起来',
          body: md`
终于到了“看结果”这一步。不同 IDE（Keil、CubeIDE、VS Code）的按钮长什么样不一样，但核心流程都是三步：**编译 → 下载 → 观察。**

1. **编译（Build）**：把 C 代码翻译成机器码。看最后是否出现 %%0 Error(s)%%；警告（Warning）也尽量清零，很多“莫名其妙不工作”都是从警告开始的。注意：编译通过只说明语法和链接没问题，不代表逻辑一定对。
2. **连接下载器**：ST-Link 的 SWDIO、SWCLK、GND、3V3 与板子对应连接，板子单独供电。SWDIO 和 SWCLK 不要接反，GND 必须共地。
3. **选择下载算法**：Keil 需要在 Options → Debug → Settings 里选 ST-Link，并在 Flash Download 里添加 STM32F10x 的算法；CubeIDE 一般会自动处理。
4. **下载（Download）**：把程序写进 Flash。有些 IDE 下载后不会自动复位，按一下板载 RESET，或者点运行。
5. **观察**：如果一切正常，PC13 LED 应该以 1Hz 闪烁：亮 0.5 秒，灭 0.5 秒。

如果灯不闪，先别急着一遍遍改代码。按“从外到内”的顺序排查，会快很多：

| 现象 | 优先检查 |
| --- | --- |
| 下载器识别不到芯片 | 板子是否供电、SWD 线序是否正确、BOOT0 是否为 0、芯片是否被读保护 |
| 编译通过但程序不跑 | 是否下载到了正确地址、是否按了复位、时钟配置是否会卡在等 HSE |
| LED 常亮或常灭 | LED 极性（PC13 是否低电平点亮）、引脚号、是否真的调用了 Toggle |
| 闪烁频率不对 | 系统时钟、HAL_Delay 的 SysTick、外部晶振是否起振 |

举个真实的排查思路：如果下载器说“找不到目标”，先看板子上的电源灯亮不亮；再检查 SWD 的四根线有没有接反；再看 BOOT0 是不是被跳线帽接到了 1。如果这些都正常，才考虑驱动、读保护、芯片损坏。**先查物理连接和供电，再查软件配置，最后才怀疑代码。**

> [!TIP] 先让 LED 稳定地闪，再谈别的
> 用 %%HAL_Delay(500)%% 就能验证三件事：程序在跑、SysTick 在跳、GPIO 输出有效。这是最便宜也最有效的“Hello World”。如果连灯都闪不起来，先别急着上串口、OLED 和电机。

> [!KEY] 第一次点灯，记住这条链
> CubeMX 选配置 → 生成初始化骨架 → 你在 USER CODE 里写业务 → 编译 → ST-Link 下载 → 复位运行。任何一段出问题，灯都不会闪；排查时按“供电与接线 → 下载与启动 → 时钟与引脚 → 代码逻辑”的顺序，从外到内找原因。

`
        }
      ],
      functions: [
        {
          name: '__HAL_RCC_GPIOx_CLK_ENABLE',
          signature: '__HAL_RCC_GPIOC_CLK_ENABLE()',
          brief: '打开 GPIO 端口的时钟。',
          detail: 'STM32 的外设默认关着时钟，为了省电。用 GPIO 之前必须先打开对应端口的时钟，否则后面写引脚的配置寄存器不会生效。CubeMX 会在 MX_GPIO_Init 里生成这些宏。',
          note: '把 GPIOC 换成 GPIOA/GPIOB 就行，不要自己手写 RCC->APB2ENR 位操作。'
        },
        {
          name: 'HAL_GPIO_Init',
          signature: 'void HAL_GPIO_Init(GPIO_TypeDef *GPIOx, GPIO_InitTypeDef *GPIO_Init)',
          brief: '按“配置单”初始化一个或多个引脚。',
          detail: '配置单里 Pin 可以用按位或同时指定多个引脚，比如 GPIO_PIN_0 | GPIO_PIN_1；Mode、Pull、Speed 一起决定这个引脚的脾气。',
          note: 'CubeMX 已经帮你生成了，一般不需要手写；但看懂这段，你才知道引脚为什么能输出、为什么能读。'
        },
        {
          name: 'HAL_GPIO_WritePin',
          signature: 'void HAL_GPIO_WritePin(GPIO_TypeDef *GPIOx, uint16_t GPIO_Pin, GPIO_PinState PinState)',
          brief: '让一个引脚输出高电平或低电平。',
          detail: 'PinState 取 GPIO_PIN_SET（高）或 GPIO_PIN_RESET（低）。它只是写输出数据寄存器，速度很快。',
          note: '高电平不一定等于“设备开”，要看电路极性。PC13 LED 就是低电平点亮。'
        },
        {
          name: 'HAL_GPIO_TogglePin',
          signature: 'void HAL_GPIO_TogglePin(GPIO_TypeDef *GPIOx, uint16_t GPIO_Pin)',
          brief: '把引脚当前的电平翻转一下：高变低，低变高。',
          detail: '适合让 LED 闪烁。它先读输出数据寄存器再取反，不是一条原子操作；如果主循环和中断同时翻转同一个引脚，可能会互相干扰。',
          note: '中断和主循环同时控制同一引脚时要特别小心；能用 WritePin 明确写状态的地方，就别依赖 Toggle。'
        },
        {
          name: 'HAL_Delay',
          signature: 'void HAL_Delay(uint32_t Delay)',
          brief: '让程序在原地等若干毫秒。',
          detail: '它靠 HAL_Init 配好的 SysTick 时基计时，默认每 1ms 加一。延时期间 CPU 不能执行主循环里的其他代码，但中断仍然可以响应。',
          note: '不要在中断回调里调用；想让主循环一边等一边干别的，就用 HAL_GetTick 记录时间戳做非阻塞判断。'
        }
      ],
      pitfalls: [
        { title: '忘记选择 Serial Wire', text: 'SYS 里 Debug 必须选 Serial Wire，否则 PA13/PA14 会被当作普通 IO，后续可能无法下载和调试。已经踩坑的话，可以按住复位键再点下载，或接复位线、用串口下载恢复。' },
        { title: '在 USER CODE 外写代码', text: '重新生成时会被覆盖。你的初始化、业务代码都放在 USER CODE BEGIN/END 里；写在区域外，下次点 GENERATE CODE 可能就消失了，还很难查。' },
        { title: '时钟配置卡在 HSE', text: '如果板子没有 8MHz 晶振却选了 Crystal，程序会一直等 HSE 起振，表现为 LED 不闪。先确认硬件有没有晶振，再决定用 HSE 还是 HSI。' },
        { title: '把 GPIO 初始化当作“已经输出”', text: '初始化只是设定引脚的模式和参数，不等于已经按你的意愿输出。真正的电平由 WritePin、初始电平或 Toggle 决定。' },
        { title: '生成工程后不放在 USER CODE 里', text: 'CubeMX 只保护 USER CODE 区域，不要把整段业务逻辑写在文件末尾。文件末尾看起来也是“你自己的代码”，但重新生成时没有保护。' }
      ],
      quiz: [
        {
          q: 'CubeMX 生成的代码里，用户代码最安全的位置是？',
          options: ['USER CODE BEGIN / END 之间', 'main.c 文件最底部', '任意位置都可以', 'stm32f1xx_hal_conf.h 里'],
          answer: 0,
          explanation: 'CubeMX 重新生成代码时，会保留 USER CODE BEGIN/END 之间的内容，其他位置可能被覆盖。可以把它想成“装修时留给你的那面可以随便贴海报的墙”。'
        },
        {
          q: '为什么在 MX_GPIO_Init 之前要调用 __HAL_RCC_GPIOC_CLK_ENABLE()？',
          options: ['不打开时钟，GPIO 寄存器写入无效', '为了让 LED 更亮', '为了启用中断', '为了设置引脚为模拟模式'],
          answer: 0,
          explanation: 'STM32 的外设默认关闭时钟以省电。时钟没开，GPIO 模块就没有“上班”，你写它的配置寄存器不会生效。先开时钟，再配置引脚，是固定顺序。'
        }
      ],
      lab: { template: 'led-blink', title: '不用真实硬件，也能闪灯', desc: '运行 PC13 板载 LED 的仿真代码，观察引脚和波形。' }
    },

    {
      id: 'hal-structure',
      chapter: 'start',
      order: 3,
      title: 'HAL 库的设计哲学',
      subtitle: '句柄、回调、MSP：用三个生活比喻看懂 HAL',
      lead: '刚学 STM32 时，看到一堆 HAL_xxx 函数，很容易觉得“怎么这么多，记不住”。其实 HAL 的设计非常有规律：它用一套固定的“套路”管理所有外设。你只要抓住三个东西——句柄、初始化结构体、回调——再学会从函数名猜用途，大部分 HAL 函数就不需要死记了。这一课我们不讲具体外设，先把这套“套路”拆开。',
      difficulty: '基础',
      duration: 35,
      tags: ['HAL', '句柄', '回调', 'MSP'],
      objectives: [
        '能用大白话说清 HAL、LL、寄存器三层的区别',
        '理解“句柄”是什么，为什么总给它传地址',
        '知道 MSP、IRQHandler、Callback 各自负责什么',
        '看到 HAL 函数名，能大致猜出它的用途和使用方式'
      ],
      sections: [
        {
          id: 'layers',
          title: 'HAL、LL、寄存器：三种“开车方式”',
          body: md`
同一件事，比如“把 PA5 拉高”，在 STM32 里至少有三种写法。不妨把它们想成三种开车方式：

- **直接写寄存器**：手动挡。你要自己知道离合、档位、转速，操作最直接、反应最快，但新手容易熄火。
- **LL 库**：半自动挡。它把一些常用操作包成了短小函数，仍然贴近寄存器，但比直接写寄存器好读。
- **HAL 库**：自动挡。它替你处理了很多状态、超时和流程，开起来省心，适合大多数路况，但不是每种极限操作都最直接。

看代码会更直观：

~~~c
// 1. 直接写寄存器：最快，也最不直观
GPIOA->BSRR = GPIO_PIN_5;

// 2. 使用 LL 库：轻量、贴近寄存器、函数短小
LL_GPIO_SetOutputPin(GPIOA, LL_GPIO_PIN_5);

// 3. 使用 HAL 库：可移植、带状态管理、适合复杂外设
HAL_GPIO_WritePin(GPIOA, GPIO_PIN_5, GPIO_PIN_SET);
~~~

第一行是在直接操作 GPIOA 的 BSRR 寄存器，把第 5 位对应的引脚置高；第二行用 LL 的函数做同一件事；第三行用 HAL，把“哪个端口、哪个引脚、什么状态”都说清楚。

| 层级 | 优点 | 缺点 | 适合 |
| --- | --- | --- | --- |
| 寄存器 | 极致控制、执行快 | 可读性差、移植困难 | 高频中断、底层优化 |
| LL | 接近寄存器、开销小 | 外设覆盖不如 HAL 全 | 简单外设、性能敏感 |
| HAL | 移植性好、生态完整、带超时与状态 | 代码体积较大、部分函数较慢 | 学习、产品原型、复杂外设 |

那是不是 HAL 最慢，就应该一开始就学寄存器？不是。对新手来说，**先用 HAL 把功能跑通，理解每个外设的原理，再在真正需要性能的地方下探到 LL 或寄存器**，学习曲线会平得多。就像学开车，先学会安全上路，再研究手动挡的极限操作。

举个例子：点一个 LED，%%HAL_GPIO_WritePin%% 的开销完全可以忽略；但如果你要在 1 微秒内完成一次极精确的引脚翻转，或者实现某种特殊时序，HAL 的函数调用和状态检查就可能成为负担，这时才需要寄存器或 LL。

> [!NOTE] HAL 与 CubeMX 是配套的
> CubeMX 生成的大多是 HAL 初始化代码。如果你换成标准库或纯寄存器项目，CubeMX 的很多生成选项就不适用了。初学阶段不要混用，先把一套体系走通。

`
        },
        {
          id: 'handle',
          title: '句柄：外设的“遥控器”',
          body: md`
家里有几台电视，就有几个遥控器。按“音量 +”之前，你得先知道手里这个遥控器控制的是客厅电视还是卧室电视；遥控器里还记着当前音量、开关状态。

HAL 里的**句柄（Handle）** 就有点像这个遥控器。以串口 1 为例，句柄通常叫 %%huart1%%：

~~~c
UART_HandleTypeDef huart1;   // 一个串口句柄，保存实例、参数和状态
TIM_HandleTypeDef  htim2;    // 一个定时器句柄
ADC_HandleTypeDef  hadc1;    // 一个 ADC 句柄
~~~

句柄里至少装着三类信息：

- **Instance**：这个遥控器控制哪台“电视”，比如 %%USART1%%、%%TIM2%%、%%ADC1%%；
- **Init**：初始化参数，比如波特率、数据位、定时器的 PSC/ARR；
- **状态**：现在是忙还是闲、发送到哪一步了、有没有出错。

所以 HAL 函数几乎都要你传句柄：

~~~c
HAL_UART_Transmit(&huart1, (uint8_t *)"Hi\r\n", 4, 100);
HAL_TIM_PWM_Start(&htim2, TIM_CHANNEL_1);
~~~

注意这里传的是 **%%&huart1%%**，也就是句柄的地址（指针），不是 %%huart1%% 本身。为什么？因为这些函数要**修改**句柄里的状态和参数，必须直接操作“原来的那个遥控器”。如果你传的是副本，函数改的是复印件，真正的句柄还是原样。

这正好解释了一个新手常犯的错：

~~~c
UART_HandleTypeDef copy = huart1;   // 复制了一份句柄
HAL_UART_Init(&copy);               // 初始化的是副本
HAL_UART_Transmit(&huart1, ...);    // 真正的 huart1 还没初始化
~~~

就像你复印了一份遥控器，在复印件上按了半天，客厅电视当然不会动。**HAL 函数要传原句柄的地址。** 更常见的情况是：你在函数里定义一个局部 %%UART_HandleTypeDef%% 并初始化它，然后以为全局的 %%huart1%% 也好了——其实没有。

CubeMX 自动定义的句柄在 %%Core/Inc/main.h%% 或外设头文件里，通常用 %%extern%% 声明。你的驱动文件只要 %%#include "main.h"%% 就能用，但要注意模块之间不要重复定义同名句柄，否则链接器会报“多重定义”。

> [!KEY] 句柄三件事
> 控制谁（Instance）、怎么工作（Init）、现在什么状态（状态字段）。HAL 函数要的是“原来那个遥控器的地址”，不是复印件。

`
        },
        {
          id: 'init-struct',
          title: 'Init 结构体：先填“点菜单”，再交给厨房',
          body: md`
去饭店点菜，你会在菜单上勾选：辣度、份量、要不要香菜；然后把单子交给服务员。后厨按单子做菜，你不需要站在灶台边指挥每一勺盐。

HAL 的初始化也是这个套路：**先填一张“配置单”（结构体），再调用 %%HAL_xxx_Init()%% 把它交给 HAL。** 步骤很固定：

1. 定义初始化结构体，并清零（防止里面有随机值）；
2. 一个字段一个字段地填；
3. 调用 %%HAL_xxx_Init()%%；
4. 如果需要中断/DMA，再调用对应的启动函数。

以定时器 PWM 为例：

~~~c
TIM_HandleTypeDef htim2;
TIM_OC_InitTypeDef sConfigOC = {0};

htim2.Instance = TIM2;
htim2.Init.Prescaler = 71;          // 72MHz / (71+1) = 1MHz
htim2.Init.Period = 999;            // 1MHz / (999+1) = 1kHz
htim2.Init.CounterMode = TIM_COUNTERMODE_UP;
htim2.Init.ClockDivision = TIM_CLOCKDIVISION_DIV1;
htim2.Init.AutoReloadPreload = TIM_AUTORELOAD_PRELOAD_ENABLE;
HAL_TIM_PWM_Init(&htim2);

sConfigOC.OCMode = TIM_OCMODE_PWM1;
sConfigOC.Pulse = 0;
sConfigOC.OCPolarity = TIM_OCPOLARITY_HIGH;
sConfigOC.OCFastMode = TIM_OCFAST_DISABLE;
HAL_TIM_PWM_ConfigChannel(&htim2, &sConfigOC, TIM_CHANNEL_1);
HAL_TIM_MspPostInit(&htim2);
~~~

我们挑几个字段讲清楚：

- **Instance = TIM2**：告诉 HAL，“这张单子是给 TIM2 的”，不是 TIM1 或 TIM3。
- **Prescaler = 71**：预分频器。定时器的输入是 72MHz，分频系数是 PSC + 1，所以 72MHz ÷ 72 = 1MHz，也就是每 1 微秒数一次。**为什么是 71 而不是 72？** 因为硬件里的计数器从 0 开始数，写到 71 时一共数了 0～71 共 72 个数，所以分频系数是 PSC+1。
- **Period = 999**：自动重装值 ARR。计数器从 0 数到 999，一共 1000 个数，所以 1MHz ÷ 1000 = 1kHz，也就是每 1ms 发生一次更新事件。同理，ARR 的实际周期是 ARR+1。
- **CounterMode / ClockDivision / AutoReloadPreload**：计数方向、时钟分频、ARR 预装载。初学时先照着 CubeMX 生成的值用，后面讲定时器时再细说。

定时器时基配好了，还要配输出通道：%%sConfigOC%% 决定 PWM 模式、初始脉冲宽度、极性等，然后调用 %%HAL_TIM_PWM_ConfigChannel()%%。最后的 %%HAL_TIM_MspPostInit()%% 负责把引脚真正接到定时器上——配置成复用推挽、打开 GPIO 时钟等。CubeMX 会把这类“底层硬件相关”的代码放在 %%stm32f1xx_hal_msp.c%% 里。

**一个特别容易忽略的点：初始化不等于开始工作。** 上面这段代码只是把定时器“准备好”，PWM 还不会输出。你还需要在合适的位置调用：

~~~c
HAL_TIM_PWM_Start(&htim2, TIM_CHANNEL_1);
~~~

这就像菜单已经交给厨房、菜也备好了，但还没点火下锅。很多人写“为什么配置了没反应”，答案往往就是少了这个 Start。

最后，**结构体尽量用 %%= {0}%% 清零**。C 语言的局部变量不会自动变成 0，未填的字段可能是随机值，导致外设行为奇怪。比如某个字段没填，恰好是随机数，定时器频率就可能完全不对。

> [!WARNING] 结构体不初始化，等于掷骰子
> 局部结构体不写 %%= {0}%% 时，里面的值可能是内存里残留的随机数。外设配置里只要有一个字段是随机值，行为就无法预测。养成习惯：定义结构体就清零。

`
        },
        {
          id: 'msp-callback',
          title: 'MSP、回调与 IRQHandler：三个名字，三份工作',
          body: md`
初学 HAL 时，有三个名字特别容易混：%%xxx_MspInit%%、%%HAL_xxx_Callback%%、%%xxx_IRQHandler%%。它们看起来都跟“初始化/中断”有关，其实分工很清楚。不妨把一次中断处理想成一家餐厅：

- **MSP** 是后勤/装修队：负责把水、电、桌椅（时钟、GPIO、NVIC、DMA）准备好，属于底层硬件初始化；
- **IRQHandler** 是前台/门卫：客人来了（中断发生），它先把人接住，再交给对应的人处理；
- **Callback** 是你留给前台的电话：前台处理完，按你留的电话通知你“事情办好了”，你在电话里做业务决定。

用表格看更清楚：

| 名字 | 谁调用 | 负责什么 | 你通常要做什么 |
| --- | --- | --- | --- |
| %%xxx_MspInit%% | HAL 初始化时 | 底层资源：时钟、GPIO、NVIC、DMA | CubeMX 生成，偶尔手写 |
| %%HAL_xxx_Callback%% | HAL 中断处理时 | 业务层的“事件通知” | 自己实现，写业务逻辑 |
| %%xxx_IRQHandler%% | CPU 硬件中断入口 | 转交给 HAL 处理 | CubeMX 生成，通常不手改 |

以串口接收为例，调用链是这样：

:::html
<div class="flow-diagram">
  <span class="flow-node">USART1 收到数据</span><span class="flow-arrow">→</span>
  <span class="flow-node">USART1_IRQHandler</span><span class="flow-arrow">→</span>
  <span class="flow-node">HAL_UART_IRQHandler</span><span class="flow-arrow">→</span>
  <span class="flow-node hl">HAL_UART_RxCpltCallback</span>
</div>
<p class="diagram-caption">中断入口由硬件和 CubeMX 负责，你的代码写在回调里</p>
:::

这条链的意思是：串口收到数据，CPU 跳进中断入口 %%USART1_IRQHandler%%；它把活交给 HAL 的 %%HAL_UART_IRQHandler%%；HAL 判断“哦，是接收完成”，然后调用你写的 %%HAL_UART_RxCpltCallback%%。

**回调函数在 HAL 里是弱函数（weak）**。听起来有点高级，其实可以这样理解：HAL 库里已经准备了一个“空号码”，但标了“可被替换”；你在自己的 .c 文件里定义一个同名函数，链接器就会用你的版本，把空的换掉。所以你不要去改 HAL 库里的文件，只要在自己的代码里重写同名函数。

~~~c
void HAL_UART_RxCpltCallback(UART_HandleTypeDef *huart)
{
  if (huart->Instance == USART1)
  {
    // 这里只做轻量处理，比如置个标志、存一个字节
  }
}
~~~

注意两件事：

1. **不要重复定义同一个回调两次**，否则会报多重定义；通常在一个地方实现即可。
2. 回调运行在**中断上下文**。它更像：你正在厨房炒菜，前台突然喊你接电话。电话要短，接完赶紧回来；如果电话里让你“等 10 分钟”，厨房就乱套了。所以回调里只做轻量处理，不要在回调里 %%HAL_Delay%%、长循环、大量 %%printf%%。

MSP 则是另一回事。它是“硬件相关初始化”，比如打开 USART1 和 GPIOA 的时钟、把 PA9/PA10 配成复用模式、使能 NVIC。CubeMX 把这些代码放在 %%stm32f1xx_hal_msp.c%% 里，和业务逻辑分开。**如果串口完全不工作，除了查引脚配置，也要看看 MSP 里时钟和 NVIC 有没有开。**

> [!KEY] 一句话分工
> IRQHandler 是门卫，负责接住中断；HAL 是调度员，判断发生了什么；Callback 是你留的电话，负责业务处理；MSP 是后勤，负责把底层资源准备好。

`
        },
        {
          id: 'naming',
          title: '命名规律：从函数名猜用途',
          body: md`
HAL 的函数名看起来长，其实像一个英文句子：

%%HAL_<外设>_<动作>_<方式>()%%

比如 %%HAL_UART_Transmit_IT()%%：HAL 库、UART 外设、Transmit（发送）、IT（中断方式）。看懂这个结构，你就能大致猜出很多函数是干什么的。

| 片段 | 含义 | 例子 |
| --- | --- | --- |
| %%HAL_UART_Transmit()%% | 阻塞发送 | 轮询方式，函数里等数据发完 |
| %%HAL_UART_Transmit_IT()%% | 中断发送 | 启动后马上返回，发完回调 |
| %%HAL_UART_Transmit_DMA()%% | DMA 发送 | 大数据量，交给 DMA 搬 |
| %%HAL_ADC_Start()%% | 启动 ADC | 轮询或中断 |
| %%HAL_ADC_Start_DMA()%% | 启动 ADC + DMA | 连续采样 |
| %%HAL_TIM_PWM_Start()%% | 启动 PWM 输出 | 指定通道 |
| %%__HAL_TIM_SET_COMPARE()%% | 设置 CCR | 宏，运行时调占空比 |
| %%HAL_GPIO_ReadPin()%% | 读引脚 | 返回 SET / RESET |

后缀也值得留意：

- **IT** 是 Interrupt（中断）的缩写：函数启动后立即返回，等中断发生时再调用回调；
- **DMA** 是 Direct Memory Access（直接存储器访问）：交给 DMA 搬运，完成后回调；
- **没有后缀** 的阻塞函数通常会一直等到完成或超时，带一个 %%Timeout%% 参数；
- 以 **%%__HAL_%%** 开头的通常是宏，直接改寄存器，开销小，但不会像函数那样做很多状态检查。

再看返回值。很多 HAL 函数返回 %%HAL_StatusTypeDef%% 类型：

| 返回值 | 含义 |
| --- | --- |
| %%HAL_OK%% | 成功 |
| %%HAL_ERROR%% | 外设错误或参数错误 |
| %%HAL_BUSY%% | 外设正忙，上一次操作还没完成 |
| %%HAL_TIMEOUT%% | 等待超时 |

举个实际例子：你调用 %%HAL_UART_Transmit(&huart1, data, len, 100)%% 发送数据，函数会阻塞，直到数据全部写入发送寄存器，或者等满 100ms 超时。如果你用 %%HAL_UART_Transmit_IT()%% 发出一次发送，在发送完成回调之前又调用一次，它可能返回 %%HAL_BUSY%%——因为上一个发送还没结束。

**关于 %%Timeout%% 参数**：很多阻塞函数允许你传 %%HAL_MAX_DELAY%% 表示“永久等待”。听起来方便，但通信出问题时程序就永远卡在这里。除非你非常确定必须等，否则给一个合理的超时值，比如 100ms、1s。

> [!TIP] 读函数名的小练习
> 看到 %%HAL_SPI_TransmitReceive()%%，先猜：SPI 外设、发送和接收同时进行、阻塞方式。再看到 %%HAL_SPI_TransmitReceive_DMA()%%，就是同一件事交给 DMA。命名规律能帮你省掉大量死记硬背。

`
        },
        {
          id: 'when-ll',
          title: '什么时候需要绕过 HAL',
          body: md`
HAL 像自动挡，绝大多数日常驾驶够用。但有些路况，你可能想切到手动挡：

- **中断频率非常高**，HAL 的函数调用和状态检查带来明显开销；
- 需要**精确控制某个位、时序或寄存器行为**，而 HAL 没有对应 API；
- 对**代码体积**极其敏感，HAL 的通用代码太大；
- 需要实现某种特殊时序，比如软件模拟 1-Wire、精确单总线协议。

举个具体例子：某些传感器要求“拉低 480μs、释放 60μs”这种微秒级时序。用 HAL 的通用 GPIO 函数也能做，但你需要借助定时器或精确延时；有时候直接操作寄存器、配合示波器调时序反而更清晰。再比如高频外部中断，如果每次进中断都调用一串 HAL 状态机，CPU 可能忙不过来，这时就要看 HAL 源码，判断哪些可以直接操作寄存器。

但不要因为一句“HAL 慢”就全盘否定它。**大多数项目的瓶颈不在 HAL，而在架构和算法。** 你用 HAL 写一个主循环里 %%HAL_Delay(1000)%% 的程序，慢的是那个延时，不是 HAL。真正该下探到底层时，再下探。

> [!TIP] 读 HAL 源码是进阶捷径
> 遇到一个函数不懂，直接按 F12 跳到定义。看它检查了哪些状态、操作了哪些寄存器、什么时候调用回调。这比只看教程更有用，因为你能看到“自动挡”到底替你做了什么。

> [!KEY] 看 HAL 的四件套
> 句柄管“控制谁、现在什么状态”；Init 结构体管“怎么配置”；MSP 管“底层资源（时钟、引脚、中断）”；Callback 管“事件通知”。以后遇到一个新外设，先找这四样，再看函数名，基本就不会迷路。

`
        }
      ],
      functions: [
        {
          name: 'HAL_Init',
          signature: 'HAL_StatusTypeDef HAL_Init(void)',
          brief: 'HAL 库的总初始化。',
          detail: '配置 Flash 预取、NVIC 优先级分组和 HAL 时基（SysTick，默认 1ms 一次）。必须在任何 HAL 外设初始化之前调用，HAL_Delay 也依赖它。',
          note: 'CubeMX 生成的 main() 第一句就是它。返回值通常不用检查，但工程里保留着，方便排查。'
        },
        {
          name: 'HAL_Delay',
          signature: 'void HAL_Delay(uint32_t Delay)',
          brief: '毫秒级阻塞延时。',
          detail: '它靠 SysTick 的毫秒计数（uwTick）来等待。延时期间 CPU 可以响应中断，但主循环会停在这里，什么都干不了。',
          note: '不要在中断回调里用；需要“一边等一边干别的”，用 HAL_GetTick 记录时间戳做非阻塞判断。'
        },
        {
          name: 'HAL_GetTick',
          signature: 'uint32_t HAL_GetTick(void)',
          brief: '获取从 HAL_Init 开始经过了多少毫秒。',
          detail: '常用于非阻塞定时：先记下 start = HAL_GetTick()，之后反复判断 now - start 是否达到间隔。这样主循环可以继续处理别的事情。',
          note: 'uwTick 是 32 位，约 49.7 天会回绕一次；用无符号数做减法比较，可以安全处理回绕。'
        },
        {
          name: '__HAL_RCC_xxx_CLK_ENABLE',
          signature: '__HAL_RCC_USART1_CLK_ENABLE()',
          brief: '打开某个外设的时钟。',
          detail: '不同外设挂在不同的总线上：GPIOA/USART1 在 APB2，USART2/TIM2 在 APB1。宏名由 CubeMX 生成，你直接调用即可。',
          note: '忘记开外设时钟，是外设“完全不工作”的头号原因。写代码前先问一句：它的时钟开了吗？'
        }
      ],
      pitfalls: [
        { title: '把句柄复制一份再初始化', text: 'HAL 函数会修改句柄里的状态和参数。如果传副本，真正的句柄仍然是未初始化状态。就像在遥控器复印件上按音量，电视不会变。始终传原句柄的地址。' },
        { title: '在回调里做耗时操作', text: '回调运行在中断上下文，HAL_Delay、长循环、大量 printf 都会让其他中断干等。可以把它想成“前台叫你接电话”，电话要短；耗时的事放到主循环里做。' },
        { title: '重复实现 IRQHandler', text: 'CubeMX 已经在 stm32f1xx_it.c 中生成中断入口，自己再定义一遍会多重定义，或者绕开 HAL 的状态机。你要写的是 Callback，不是 IRQHandler。' },
        { title: '忽略 HAL_BUSY', text: '连续调用 Transmit_IT 却没等上一次完成，会返回 HAL_BUSY。要么等回调再启动下一次，要么改成队列/状态机管理。' },
        { title: '结构体未清零', text: '局部结构体里未初始化的字段是随机值，可能导致时钟分频、引脚模式异常。定义时用 {0} 清零，再逐项填写。' }
      ],
      quiz: [
        {
          q: 'HAL_UART_RxCpltCallback 通常应该写在哪里、由谁调用？',
          options: ['用户 .c 文件，HAL 中断处理流程在接收完成时调用', '启动文件，由复位调用', 'CubeMX 的 MSP 文件，由 HAL_Init 调用', '链接脚本，由编译器调用'],
          answer: 0,
          explanation: '回调是 HAL 留给你接的“电话”：HAL 库里有弱函数空实现，你在自己的 .c 文件里重新定义同名函数，HAL 在中断/DMA 接收完成时调用它。业务逻辑写在这里。'
        },
        {
          q: '调用 HAL_UART_Transmit 时返回 HAL_BUSY，最可能的原因是什么？',
          options: ['上一次发送尚未完成或外设被占用', '波特率太高', '没有开 GPIO 时钟', '串口引脚接反'],
          answer: 0,
          explanation: 'HAL_BUSY 的意思是“外设现在正忙”。阻塞发送要等上一次完成；中断/DMA 发送要等完成回调后再启动下一次。引脚接反通常是收不到数据，不会返回 BUSY。'
        }
      ],
      lab: { template: 'led-blink', title: '观察 HAL 调用如何改变引脚', desc: '在实验室里逐步执行代码，看句柄和 GPIO 的对应关系。' }
    },

    {
      id: 'clock-system',
      chapter: 'start',
      order: 4,
      title: '时钟系统与时钟树',
      subtitle: '为什么是 72MHz？PSC、APB 和定时器频率到底怎么算？',
      lead: '如果 CPU 是大脑，时钟就是心跳。CPU 每走一步、定时器每数一个数、串口每发一位、ADC 每采一次样，都要跟着某个时钟节拍。很多新手调不通串口、PWM 或延时，代码看起来没错，真正的原因是时钟算错了。这一课我们把“心跳”从哪里来、怎么被倍频和分频、最后怎么送到各个外设，按顺序讲清楚。你不需要一次记住所有箭头，只要抓住主线和几个必须记住的规则。',
      difficulty: '基础',
      duration: 30,
      tags: ['RCC', 'PLL', '时钟树', '72MHz'],
      objectives: [
        '分清 HSI / HSE / PLL / SYSCLK / HCLK / PCLK 这些名字',
        '能照着步骤在 CubeMX 里配出 72MHz 时钟树',
        '理解 APB 分频和定时器“×2”规则',
        '会估算 SysTick、ADC、串口分别用的时钟'
      ],
      sections: [
        {
          id: 'clock-sources',
          title: '时钟源：芯片的心跳从哪里来',
          body: md`
把 CPU 想成一个工厂：原材料（数据）准备好了，但还得有人喊“一二一、一二一”，工人才能按节拍干活。这个“节拍”就是**时钟**。每来一个时钟脉冲，芯片里的电路就前进一步；没有时钟，CPU 不知道什么时候该走下一步。

STM32F103 里有好几个“打拍子的人”，按快慢分成高速和低速：

| 时钟源 | 频率 | 来源 | 特点 |
| --- | --- | --- | --- |
| HSI | 8MHz | 芯片内部 RC 振荡器 | 启动快，精度一般，会随温度漂移 |
| HSE | 4～16MHz（板载常为 8MHz） | 外部晶振 | 精度高，适合串口/USB |
| LSI | 约 40kHz | 芯片内部 RC | 看门狗、RTC 的备用时钟 |
| LSE | 32.768kHz | 外部晶振 | RTC 精确计时 |

先认识这几个缩写：

- **HSI**：High Speed Internal，内部高速时钟；
- **HSE**：High Speed External，外部高速时钟；
- **LSI**：Low Speed Internal，内部低速时钟；
- **LSE**：Low Speed External，外部低速时钟。

内部 HSI 像一块便宜的电子闹钟：不用外接东西，上电就响，但走久了会有点误差。外部 HSE 则像一块石英表：需要外接一颗晶振，成本高一点，但走得准。F103 最高需要 72MHz 的主时钟，而 HSE 通常只有 8MHz，怎么办？芯片里有个 **PLL（锁相环）**，你可以把它当成“倍频齿轮”：8MHz 放进 PLL，乘以 9，就得到 72MHz。

为什么精度重要？看个数字：HSE 晶振的精度通常在 ±20ppm 左右（ppm 是百万分之一，±20ppm 约 ±0.002%）；HSI 的精度大约是 ±1%。如果你用 HSI 跑 115200 的串口，1% 的误差已经接近通信能容忍的极限，数据一长就可能错位，表现为偶尔乱码。USB 对时钟更挑剔，需要精确的 48MHz。因此，正式项目通常优先使用外部晶振。

> [!WARNING] 选了 HSE 但板子没有晶振
> 在 CubeMX 里把 HSE 配成 Crystal 后，程序会一直等外部晶振起振。如果板子没有晶振，或者晶振焊接不良，程序可能卡在时钟初始化，表现为 LED 完全不闪。初学时如果怀疑硬件，可以先把时钟源改成 HSI，让芯片先跑起来，再回头查晶振。

> [!KEY] 时钟源怎么记
> 高速给 CPU 和外设用，低速给看门狗/RTC 用；内部 RC 方便但不够准，外部晶振准但需要硬件。8MHz 的 HSE 通过 PLL ×9 得到 72MHz。

`
        },
        {
          id: 'tree',
          title: '一张图看懂时钟树',
          body: md`
“时钟树”这个名字听起来很复杂，其实可以先把它看成一张供水管网：水从水厂出来，经过主管道、增压泵、分水阀，最后送到各个车间。时钟也是一样：从时钟源出发，经过 PLL、AHB、APB 这些“管道和阀门”，最后送到 CPU 和各个外设。下面这张交互图可以拖一拖，看看每个参数怎么影响最终频率：

:::widget clock-tree
:::

正常的 72MHz 配置可以简化成这条主线：

:::html
<div class="flow-diagram">
  <span class="flow-node">HSE 8MHz</span><span class="flow-arrow">→ PLL ×9 →</span>
  <span class="flow-node hl">SYSCLK 72MHz</span><span class="flow-arrow">→ AHB ÷1 →</span>
  <span class="flow-node">HCLK 72MHz</span><span class="flow-arrow">→</span>
  <span class="flow-node">APB1 ÷2 = 36MHz</span>
  <span class="flow-node">APB2 ÷1 = 72MHz</span>
</div>
<p class="diagram-caption">APB1 最高 36MHz，APB2 最高 72MHz，这是 F103 的硬限制</p>
:::

先把几个名字对号入座：

- **SYSCLK**：系统主时钟，CPU 和 AHB 总线都从它来，F103 最高 72MHz；
- **HCLK**：AHB 总线上的时钟，也是 CPU 和内存、DMA 等用的时钟，最高 72MHz；
- **PCLK1 / PCLK2**：APB1、APB2 两条外设总线上的时钟。F103 规定 APB1 最高 36MHz，APB2 最高 72MHz；
- **PLL**：倍频器，把输入时钟乘以一个倍数，得到更高的频率；
- **分频器**：把频率按比例降低，比如 ÷2 就是频率减半。

为什么要分 AHB、APB1、APB2？因为不是所有外设都需要 72MHz。让高速外设走 APB2，低速外设走 APB1，可以省电，也符合芯片内部总线的设计。AHB 像主干道，APB1/APB2 想成两条支路：支路限速不同，挂在上面的车（外设）速度自然不同。

**几条必须记住的规则：**

1. SYSCLK 最高 72MHz，HCLK = SYSCLK ÷ AHB 分频，最高也是 72MHz。
2. APB1 最高 36MHz，APB2 最高 72MHz。
3. **如果 APB 分频系数大于 1，定时器时钟 = APB 时钟 × 2。** 所以 APB1=36MHz 时，TIM2/TIM3/TIM4 的时钟是 **72MHz**，不是 36MHz。
4. ADC 时钟由 PCLK2 分频得到，最高 14MHz。
5. USB 需要 48MHz，通常由 PLL 的 USB 分频提供。

第 3 条是最容易算错的地方。举个例子：你按“PCLK1 = 36MHz”去算一个 TIM2 的定时周期，设 PSC=71、ARR=999。如果真按 36MHz 算，36MHz ÷ 72 ÷ 1000 = 500Hz；但实际 TIM2 的时钟是 72MHz，72MHz ÷ 72 ÷ 1000 = 1kHz。也就是说，**你以为是 500Hz，实际输出 1kHz**，整整差一倍，呼吸灯、舵机都会不对劲。CubeMX 时钟树里会直接显示 “APB1 Timer clocks = 72MHz”，不确定就以它为准。

> [!KEY] 时钟树主线
> HSE 8MHz → PLL ×9 → SYSCLK 72MHz → AHB ÷1 → HCLK 72MHz；APB1 = 36MHz（但定时器 ×2 后是 72MHz），APB2 = 72MHz。

`
        },
        {
          id: 'cube-config',
          title: 'CubeMX 里的配置顺序',
          body: md`
打开 CubeMX 的 Clock Configuration 页面，你会看到一整张密密麻麻的框图。第一次看会头大，其实只要按“从输入到输出”的顺序走，就不会乱。配置时从左边（时钟源）往右边（外设）走；检查时可以从最右边的 HCLK 往回推，看看每一步分频对不对。

推荐按下面顺序确认：

1. **Input frequency**：填写板子上晶振的实际频率，常见是 8MHz。**这个数必须和硬件一致**，填错后面全错。
2. **PLL Source Mux**：选择 HSE，也就是用外部晶振给 PLL 供时钟。
3. **PLLMUL**：设为 ×9，8MHz × 9 = 72MHz。
4. **System Clock Mux**：选择 PLLCLK，让系统主时钟用 PLL 的输出。
5. **AHB Prescaler**：/1，HCLK = 72MHz。
6. **APB1 Prescaler**：/2，PCLK1 = 36MHz，满足 APB1 最高 36MHz 的限制。
7. **APB2 Prescaler**：/1，PCLK2 = 72MHz。
8. 检查最终 HCLK 是否显示 72MHz，并且所有红色警告都消失。

CubeMX 通常会自动帮你调整分频，但你仍然要能独立验证。比如有人把 Input frequency 填成了 12MHz，而板子上实际焊的是 8MHz 晶振：CubeMX 会按 12MHz 去算 PLL 倍数和分频，程序里写的配置也是按 12MHz 来的；可实际输入是 8MHz，最终跑出来的频率就不是你想要的 72MHz，串口波特率、定时器、延时都会偏。**填之前先看一眼板子上的晶振丝印。**

生成的核心代码大致是：

~~~c title="Core/Src/main.c（时钟配置节选）"
void SystemClock_Config(void)
{
  RCC_OscInitTypeDef RCC_OscInitStruct = {0};
  RCC_ClkInitTypeDef RCC_ClkInitStruct = {0};

  RCC_OscInitStruct.OscillatorType = RCC_OSCILLATORTYPE_HSE;
  RCC_OscInitStruct.HSEState = RCC_HSE_ON;
  RCC_OscInitStruct.HSEPredivValue = RCC_HSE_PREDIV_DIV1;
  RCC_OscInitStruct.HSIState = RCC_HSI_ON;
  RCC_OscInitStruct.PLL.PLLState = RCC_PLL_ON;
  RCC_OscInitStruct.PLL.PLLSource = RCC_PLLSOURCE_HSE;
  RCC_OscInitStruct.PLL.PLLMUL = RCC_PLL_MUL9;
  if (HAL_RCC_OscConfig(&RCC_OscInitStruct) != HAL_OK)
  {
    Error_Handler();
  }

  RCC_ClkInitStruct.ClockType = RCC_CLOCKTYPE_HCLK | RCC_CLOCKTYPE_SYSCLK
                              | RCC_CLOCKTYPE_PCLK1 | RCC_CLOCKTYPE_PCLK2;
  RCC_ClkInitStruct.SYSCLKSource = RCC_SYSCLKSOURCE_PLLCLK;
  RCC_ClkInitStruct.AHBCLKDivider = RCC_SYSCLK_DIV1;
  RCC_ClkInitStruct.APB1CLKDivider = RCC_HCLK_DIV2;
  RCC_ClkInitStruct.APB2CLKDivider = RCC_HCLK_DIV1;
  if (HAL_RCC_ClockConfig(&RCC_ClkInitStruct, FLASH_LATENCY_2) != HAL_OK)
  {
    Error_Handler();
  }
}
~~~

这段代码分两大步：

- 第一步 %%HAL_RCC_OscConfig()%%：打开 HSE，选择 PLL 的输入来自 HSE，PLL 倍频 ×9，然后等待时钟稳定。如果外部晶振一直不起振，这里可能返回错误，进入 %%Error_Handler()%%。
- 第二步 %%HAL_RCC_ClockConfig()%%：设置 SYSCLK 来自 PLL，AHB /1、APB1 /2、APB2 /1，并告诉 Flash 需要几个等待周期。

**FLASH_LATENCY_2** 是什么？Flash 的读取速度比 CPU 慢。CPU 跑 72MHz 时，如果 Flash 还按“零等待”读，可能来不及把指令送过来。所以频率提到 48MHz～72MHz 时，要设置 2 个等待周期（FLASH_LATENCY_2），让 CPU 多等一拍再取指令。CubeMX 会自动选择；手写时钟配置时如果忘了，可能会跑飞或 HardFault。

> [!TIP] 看不懂分频器时，先看最终结果
> 配完后看 CubeMX 显示的 HCLK、PCLK1、PCLK2、APB1 Timer clocks、ADC clock 这几个最终值。只要最终值对、没有红色警告，中间的“×9、÷2”先不用死背。

`
        },
        {
          id: 'peripheral-clocks',
          title: '外设时钟：每个模块吃哪一路',
          body: md`
同一个芯片里，不同外设挂在不同的总线上，用的时钟频率也不一样。它像一个大工厂：有的车间接在高速线上，有的接在低速线上。写代码前先查一下“这个外设吃哪一路”，很多频率问题就迎刃而解了。

这张表值得贴在显示器旁：

| 外设 | 总线 | 时钟 | 72MHz 配置下的频率 |
| --- | --- | --- | --- |
| GPIOA～GPIOC | APB2 | PCLK2 | 72MHz |
| USART1 | APB2 | PCLK2 | 72MHz |
| USART2 / USART3 | APB1 | PCLK1 | 36MHz |
| TIM1 | APB2 | 定时器时钟 | 72MHz |
| TIM2 / TIM3 / TIM4 | APB1 | 定时器时钟 | 72MHz（APB1×2） |
| ADC1 / ADC2 | APB2 | PCLK2 / 2/4/6/8 | 最高 14MHz |
| I2C1 / I2C2 | APB1 | PCLK1 | 36MHz |
| SPI1 | APB2 | PCLK2 | 72MHz |
| SPI2 | APB1 | PCLK1 | 36MHz |

看几个实际影响：

**串口。** USART1 挂在 APB2 上，时钟 72MHz；USART2/3 挂在 APB1 上，时钟 36MHz。串口的波特率分频公式是：波特率 = 外设时钟 ÷ (16 × USARTDIV)。同样是 115200，USART1 和 USART2 算出来的 USARTDIV 不一样。如果你把 USART1 的配置直接抄给 USART2，却没改时钟假设，实际波特率可能差一倍，终端就会乱码。

**定时器。** TIM2/3/4 挂在 APB1 上，PCLK1 是 36MHz；但由于 APB1 分频大于 1，定时器时钟自动 ×2，还是 72MHz。如果你算 PWM 周期时按 36MHz 算，频率就会差一倍。TIM1 在 APB2 上，本来就是 72MHz，没有这个 ×2 的问题。

**ADC。** ADC 的时钟由 PCLK2 分频得到，最高只能到 14MHz。PCLK2 = 72MHz 时，预分频至少选 /6，得到 12MHz；如果选 /4 得到 18MHz，就超规格了。超频后可能出现采样值抖动、转换结果不准，甚至不转换。

**SysTick。** SysTick 通常用 HCLK 作为参考，HAL 把它配置成每 1ms 中断一次，HAL_Delay 就靠它计数。如果你把 HCLK 从 72MHz 改成别的值，却没有重新配置 SysTick，HAL_Delay(1000) 就不再是 1 秒，可能变快或变慢。

**一个判断口诀：** 先用 HAL 的 Get 函数读出当前频率，再拿它去算定时器/波特率，不要凭记忆里的“72MHz”硬套。

> [!KEY] 外设时钟三件事
> 先查它在 APB1 还是 APB2；再注意定时器的 ×2 规则；最后检查 ADC 不超过 14MHz、SysTick 是否跟着 HCLK 更新。

`
        },
        {
          id: 'debug-clock',
          title: '时钟问题的排查方法',
          body: md`
时钟出错时，现象往往很“隐蔽”：串口乱码、PWM 频率不对、延时不准、ADC 读数怪。这时候不要靠猜，按顺序查，效率会高很多。

怀疑时钟不对时，按下面 6 步检查：

1. **看时钟树最终值**：HCLK 到底是不是你以为的频率？CubeMX 里显示的值和你代码里的假设一致吗？
2. **确认 HSE 是否真的起振**：用示波器看 OSC_OUT，或者读取 RCC 的 HSE ready 标志。没有起振，后面都白搭。
3. **检查 Flash latency**：频率提高后，等待周期是否也跟着改了？72MHz 应该是 2。
4. **检查 APB 分频**：定时器有没有漏掉 ×2 规则？ADC 预分频是否超限？
5. **检查外设时钟使能**：外设时钟开了吗？外设的 Start 函数调用了吗？
6. **测量一个已知时间**：让一个 GPIO 按固定间隔翻转，用示波器看；或者让串口周期性输出固定字符，用示波器/逻辑分析仪量实际波特率。

第 6 步特别实用。比如你写“每 1ms 翻转一次 PA0”，那么 PA0 应该输出一个周期 2ms、频率 500Hz 的方波。如果示波器上看到 250Hz，说明实际时钟慢了一倍，或者延时被拉长了一倍。**用一个你能算清楚的已知信号去量，比盯着代码猜快得多。**

运行时也可以直接读当前时钟：

~~~c
// 运行时读取系统时钟（单位 Hz）
uint32_t sysclk = HAL_RCC_GetSysClockFreq();
uint32_t hclk   = HAL_RCC_GetHCLKFreq();
uint32_t pclk1  = HAL_RCC_GetPCLK1Freq();
uint32_t pclk2  = HAL_RCC_GetPCLK2Freq();
~~~

这些函数通过读取 RCC 寄存器实时算出频率，不依赖你记忆里的宏。调试时把它们通过串口打印出来，一眼就能看出“芯片实际跑多快”。

> [!TIP] 不要一上来就超频
> F103 的 72MHz 是官方额定值。超到 96MHz 也许能跑，但 USB、ADC、Flash 时序都可能出问题，温度变化后稳定性更差。先把 72MHz 用稳，再谈性能优化。

> [!KEY] 时钟问题排查口诀
> 先看最终频率，再查晶振有没有起振，接着看 Flash 等待周期和 APB 分频，最后用“翻转 GPIO”或“串口输出”测一个已知时间。别凭记忆里的 72MHz 硬算，读一下当前频率最踏实。

`
        }
      ],
      functions: [
        {
          name: 'HAL_RCC_OscConfig',
          signature: 'HAL_StatusTypeDef HAL_RCC_OscConfig(RCC_OscInitTypeDef *RCC_OscInitStruct)',
          brief: '配置 HSE/HSI/LSE/LSI 和 PLL。',
          detail: '会等待振荡器稳定，然后配置 PLL 的来源和倍频。失败时返回 HAL_ERROR 或 HAL_TIMEOUT。外接晶振不起振时，这里可能出错。',
          note: '切换时钟源前，先确认目标时钟已经稳定；HSE 没起振就切过去，程序可能卡住。'
        },
        {
          name: 'HAL_RCC_ClockConfig',
          signature: 'HAL_StatusTypeDef HAL_RCC_ClockConfig(RCC_ClkInitTypeDef *RCC_ClkInitStruct, uint32_t FLatency)',
          brief: '配置 SYSCLK 来源、AHB/APB 分频和 Flash 等待周期。',
          detail: '这是“结构性的时钟切换”：选 SYSCLK 从哪来，HCLK/PCLK1/PCLK2 各除以几，Flash 要等几个周期。',
          note: '频率越高，Flash 等待周期要越大：48～72MHz 用 FLASH_LATENCY_2。CubeMX 会自动选，手写时容易漏。'
        },
        {
          name: 'HAL_RCC_GetHCLKFreq',
          signature: 'uint32_t HAL_RCC_GetHCLKFreq(void)',
          brief: '获取当前 AHB 时钟频率（HCLK）。',
          detail: '通过读 RCC 寄存器实时计算，不依赖记忆中的宏。适合调试时打印，或动态计算定时器参数。',
          note: '还有 HAL_RCC_GetPCLK1Freq / GetPCLK2Freq / GetSysClockFreq。'
        },
        {
          name: 'HAL_RCC_GetPCLK1Freq',
          signature: 'uint32_t HAL_RCC_GetPCLK1Freq(void)',
          brief: '获取 APB1 时钟频率（PCLK1）。',
          detail: '算定时器时钟时不能直接用 PCLK1，要先判断 APB1 分频是否为 1：不为 1 时，定时器时钟 = PCLK1 × 2。',
          note: 'USART2/3、I2C、TIM2/3/4 都在 APB1 上；算波特率和定时周期时要注意。'
        },
        {
          name: 'HAL_InitTick',
          signature: 'HAL_StatusTypeDef HAL_InitTick(uint32_t TickPriority)',
          brief: '初始化 HAL 的时基（SysTick）。',
          detail: 'HAL_Init 内部会调用它，默认配置成 1ms 中断一次。你也可以重写它，改成用其他定时器做时基。',
          note: '修改系统时钟后，HAL_RCC_ClockConfig 会重新调用它；如果改了 HCLK 却没更新时基，HAL_Delay 就会不准。'
        }
      ],
      pitfalls: [
        { title: '把 PCLK1 直接当定时器时钟', text: 'APB1 分频大于 1 时，TIM2/3/4 的时钟是 PCLK1 × 2。72MHz 配置下是 72MHz，不是 36MHz。按 36MHz 算，PWM 频率会差一倍。' },
        { title: 'ADC 时钟超过 14MHz', text: 'PCLK2=72MHz 时 ADC 预分频至少选 /6（得到 12MHz）。选 /4 得到 18MHz 就超规格了，采样值会抖动、不准，甚至不转换。' },
        { title: '晶振频率填错', text: 'CubeMX 的 Input frequency 必须和板子实际晶振一致。填 12MHz 但实际是 8MHz，PLL、串口波特率、定时器都会跟着偏。' },
        { title: '忘记 Flash 等待周期', text: '72MHz 需要 2 个等待周期（FLASH_LATENCY_2）。CubeMX 会设置，但手写时钟初始化时容易漏，表现为跑飞或 HardFault。' },
        { title: '改时钟后不重算波特率/定时器', text: '所有依赖时钟的参数都要重新计算：串口分频、定时器 PSC/ARR、SysTick、ADC 分频。改完时钟，CubeMX 重新生成后也要复查这些值。' }
      ],
      quiz: [
        {
          q: '在 72MHz 标准配置（AHB /1，APB1 /2，APB2 /1）下，TIM2 的计数时钟是多少？',
          options: ['72MHz', '36MHz', '8MHz', '48MHz'],
          answer: 0,
          explanation: 'APB1 = 72 ÷ 2 = 36MHz。因为 APB1 分频大于 1，定时器时钟 = 36MHz × 2 = 72MHz。别把 PCLK1 的 36MHz 直接当成定时器时钟。'
        },
        {
          q: 'ADC 时钟的最高频率通常是多少？',
          options: ['14MHz', '72MHz', '36MHz', '1MHz'],
          answer: 0,
          explanation: 'STM32F103 的 ADC 时钟最高 14MHz，需要从 PCLK2 分频得到。PCLK2=72MHz 时至少 /6 得到 12MHz；超过 14MHz 会导致采样不稳定。'
        }
      ],
      lab: { template: 'pwm-breath', title: '用时钟树算出正确的 PWM 频率', desc: '在实验室调整 PSC/ARR，观察 LED 呼吸变化。' }
    }
  ];

  window.HALLessons = (window.HALLessons || []).concat(lessons);
})();
