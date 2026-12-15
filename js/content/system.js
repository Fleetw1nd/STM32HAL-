/* =========================================================
   HAL 工坊 · 第七章：系统与底层
   ========================================================= */
(function () {
  'use strict';
  const md = String.raw;

  const lessons = [
    {
      id: 'dma',
      chapter: 'system',
      order: 1,
      title: 'DMA 直接存储器访问',
      subtitle: '搬家公司替你搬数据，CPU 只负责下委托单',
      lead: '如果你让 CPU 一个字节一个字节地把串口收到的数据搬进数组，就像让老板亲自一箱一箱卸货：搬得动，但老板别的什么都干不了。DMA（直接存储器访问）就是芯片里的搬家公司：你告诉它从哪儿搬到哪儿、搬多少，它就在后台一箱一箱搬完，只在整批搬完时通知 CPU 一声。这一课先把这家搬家公司怎么接单、怎么派车、要付什么代价讲清楚，再落到 ADC 采样和串口收发的代码上。',
      difficulty: '进阶',
      duration: 45,
      tags: ['DMA', 'ADC', 'UART', '循环模式'],
      objectives: [
        '弄明白 DMA 为什么存在，它和 CPU 各自负责什么',
        '看懂通道、请求、源地址、目的地址、传输长度这些参数',
        '会在 CubeMX 里给 ADC 或串口配一条 DMA 通道并启动它',
        '分清普通模式和循环模式，知道半传输和传输完成分别代表什么',
        '能避开缓冲区失效、被覆盖、数据宽度不匹配这几类最常见的坑'
      ],
      sections: [
        {
          id: 'why',
          title: '为什么需要 DMA：别让 CPU 当搬运工',
          body: md`
先做一道小题。假设串口每 100μs 收到一个字节（115200 波特率下，一个字节实际大约 87μs，这里取个整数方便算），而你的主循环每处理一个字节要花 20μs。100μs 里有 20μs 在接数据、存数据，也就是说光干这件事，CPU 就有 20% 的时间被占住了。如果这时候 ADC 还在连续采样、按键要扫描、屏幕要刷新，你就会发现主循环越来越慢，按键越来越迟钝。

DMA 就是为了把 CPU 从这种“一箱一箱搬”的活里解放出来。你可以把 CPU 想成老板，把外设（串口、ADC、SPI 这些芯片里专门负责某件事的硬件模块）想成供货方，把 SRAM 里的数组想成仓库。没有 DMA 时，货到了得老板亲自去门口一箱一箱搬进仓库；有了 DMA，老板只要给搬家公司下一张委托单：从哪个窗口搬、搬到哪个仓库、一共搬多少箱，然后回去干别的。这家搬家公司就是 DMA 控制器。

DMA 的全名是 Direct Memory Access，中文叫“直接存储器访问”。先记住它的工作画面：

**DMA 的工作方式：**

:::html
<div class="flow-diagram">
  <span class="flow-node">外设数据寄存器</span><span class="flow-arrow">请求 →</span>
  <span class="flow-node hl">DMA 控制器</span><span class="flow-arrow">搬运 →</span>
  <span class="flow-node">SRAM 缓冲区</span>
</div>
<p class="diagram-caption">CPU 只配置起点、长度和方向，搬运由 DMA 完成</p>
:::

流程图里三个角色：左边是外设的数据寄存器（数据的来源），中间是 DMA 控制器（搬家公司），右边是 SRAM 里的缓冲区（数据的落脚点）。外设的数据寄存器就像一个“收发窗口”：串口每收到一个字节，先把这一个字节放在窗口里，等有人来拿。CPU 设置好源地址、目标地址、传输长度和触发方式后，DMA 在每次外设请求时自动搬一个数据（字节/半字/字）。搬完指定长度后，DMA 置完成标志，可触发中断。

这里有几个第一次出现的词，先记清楚：

- **源地址和目的地址**：都是内存地址。以串口接收为例，源地址就是串口数据寄存器的地址，目的地址就是你数组的首地址。
- **传输长度**：搬多少“项”，不是多少字节。每次搬多宽由数据宽度决定：字节 8 位、半字 16 位、字 32 位。比如 ADC 用半字，长度写 3 就是搬 3 个 16 位数据。
- **触发方式**：DMA 不是自己定时搬，而是外设每产生一个请求，它才搬一项。外设喊一声“我有新数据了”，DMA 就动一下。

**好处：**

- CPU 不用逐字节参与，降低负载；
- 传输速度稳定，不依赖中断响应；
- 适合连续、批量数据。

**代价：**

- 占用 DMA 通道，F103 的通道数量有限；
- 缓冲区生命周期、竞争和覆盖问题更复杂；
- 调试时数据“自己动了”，不容易定位。

**算一笔账：串口用 DMA 发 128 字节。** 115200 波特率、8 位数据、1 位停止位、无校验时，一个字节要传 10 位，约 10 ÷ 115200 ≈ 86.8μs，128 字节大约 11.1ms。让 CPU 轮询着发，这 11.1ms 里它几乎被占满；用中断一个字节一个字节发，也要进出 128 次中断；用 DMA 呢？CPU 调一次 %%HAL_UART_Transmit_DMA(&huart1, tx_buf, 128)%% 就返回了，这 11.1ms 里它可以去干别的，搬完 DMA 再通知它一声。

:::widget dma-transfer
:::
`
        },
        {
          id: 'channels',
          title: 'DMA 通道：搬家公司只有几条固定路线',
          body: md`
搬家公司再能干，车也只有那么多。STM32F103C8T6 有 **DMA1 的 7 个通道**。你可以把通道想成 7 条固定的搬运路线：每条路线预先规定好能接哪些外设的活，同一时刻一条路线只能跑一趟活。

“固定”是什么意思？DMA 控制器内部有一张硬件请求映射表，哪个外设的请求接到第几个通道是定死的，不能随便挑。比如 USART1 的发送请求固定走 Channel 4，接收请求固定走 Channel 5。CubeMX 一般会自动帮你填好正确的通道；但如果你手动改了通道，或者自己手写 DMA 初始化，就一定要对着数据手册的映射表核对。配错的典型现象是：外设和 DMA 都配好了，数据却一个都不动，因为 DMA 根本没收到请求。

常见映射（以数据手册为准）：

| 外设 | DMA1 通道 | 常见方向 |
| --- | --- | --- |
| USART1_TX | Channel 4 | 内存 → 外设 |
| USART1_RX | Channel 5 | 外设 → 内存 |
| USART2_TX | Channel 7 | 内存 → 外设 |
| USART2_RX | Channel 6 | 外设 → 内存 |
| SPI1_TX | Channel 3 | 内存 → 外设 |
| SPI1_RX | Channel 2 | 外设 → 内存 |
| ADC1 | Channel 1 | 外设 → 内存 |
| TIM2_CH3 | Channel 1 | 内存 → 外设 |
| TIM3_CH4 | Channel 3 | 内存 → 外设 |

举个例子，你想用 USART1 发数据，就要占 DMA1 Channel 4，方向是内存 → 外设；想用 USART1 收数据，占的是 Channel 5，方向反过来。表格里是 F103 系列最常见的几个，完整映射以参考手册里的 DMA1 请求映射表为准。

**冲突：** ADC1 和 TIM2_CH3 都用 Channel 1，不能同时使用。CubeMX 会检测冲突并标红。假设你的项目里 ADC1 连续采样已经占了 Channel 1，又想用 TIM2_CH3 加 DMA 更新 PWM 占空比，这两个请求只能留一个。解决办法是换一个不冲突的方案，比如换定时器的其他通道、换一种实现方式，或者干脆不同时使用；具体换哪个通道要查映射表，不要凭感觉猜。选择外设时要规划好 DMA 资源。

**方向：**

- **Peripheral to Memory**：外设是源、内存是目的，比如 ADC、UART RX、SPI RX。
- **Memory to Peripheral**：内存是源、外设是目的，比如 UART TX、SPI TX、DAC（F103 没有）。
- **Memory to Memory**：F103 的 DMA1 也支持内存到内存拷贝，但入门实验更常用外设与内存之间的搬运。CubeMX 的 DMA 配置界面通常不会直接提供 M2M 选项，需要手动配置或用软件 memcpy。

**优先级：** 多个 DMA 通道同时请求时，优先级高的先服务。可在 CubeMX 里设置 Low/Medium/High/Very High。这个优先级是“搬运通道之间的排队顺序”，不是中断优先级：两条通道同一时刻都举手，高优先级的先搬。它不改变总的数据量，但会影响谁先拿到数据，所以接收类通道如果怕丢数据，可以适当调高。

> [!TIP] 先查表，再配通道
> 看到 CubeMX 里通道冲突标红，不要硬着头皮选过去。通道是硬件定死的，冲突不会因为改代码消失；停下来重新规划一下外设和通道，比在调试阶段抓头发划算得多。
`
        },
        {
          id: 'cubemx',
          title: 'CubeMX 里怎么配出一条 DMA 通道',
          body: md`
假设我们要做一个 3 路电压采集：用 ADC1 的 3 个通道轮流采样，结果自动放进数组 %%adc_dma_buf[3]%%，主循环随时读取最新值。以 ADC1 连续采样 + DMA 为例：

1. 配置 ADC1 为连续转换、扫描模式（多通道时）。
2. 打开 **DMA Settings**，点击 Add：
   - DMA Request：ADC1。
   - Channel：DMA1 Channel 1。
   - Direction：Peripheral To Memory。
   - Priority：Medium。
   - Mode：Circular（循环）或 Normal（单次）。
   - Data Width：Peripheral = Half Word，Memory = Half Word（ADC 是 12 位，常用 uint16_t）。
   - Increment Address：Memory 勾选，Peripheral 不勾选。
3. 打开 ADC 的 DMA 请求后，生成代码。

上面每一步都在回答什么问题，展开说：

- **连续转换和扫描模式**：扫描模式负责“把多个通道按顺序挨个转换”，连续转换负责“一轮转完马上开始下一轮”。只采一个通道时扫描模式可以关掉；采 3 个通道就要打开，否则你永远只能读到第一个通道。
- **DMA Request**：告诉 CubeMX 是哪路外设要搬数据；选 ADC1 后，它会把通道映射好。
- **Channel**：ADC1 固定是 Channel 1；如果这里标红，说明 Channel 1 被别的外设占了。
- **Direction**：外设 → 内存，也就是从 ADC 的数据寄存器搬进你的数组。
- **Priority**：通道排队优先级，一般 Medium 够用；如果同时还有串口接收这类怕丢数据的通道，可以给它调高。
- **Mode**：要一直采样就选 Circular；只采一轮就选 Normal，两种模式的差别下一节细讲。
- **Data Width**：ADC 转换结果是 12 位，最大 4095，放进 16 位半字里最自然。外设侧和内存侧都选 Half Word；两边宽度最好保持一致，不匹配时数据会被截断或写多。
- **Increment Address**：Memory 要勾，DMA 每搬一次就把内存地址往后挪一个数据宽度（这里挪 2 字节），这样才能依次写进 %%adc_dma_buf[0]%%、%%adc_dma_buf[1]%%、%%adc_dma_buf[2]%%；Peripheral 不要勾，因为 ADC 的数据寄存器就固定在同一个地址，每次都从那里取。要是把外设侧也勾上，第二次搬就会去读寄存器后面的地址，读到的全是无关数据，严重时还会触发总线错误。

**串口发送 DMA：** 类似，选择 USART1_TX，Direction 为 Memory To Peripheral，Mode 通常 Normal。

**串口接收 DMA：** USART1_RX，Peripheral To Memory，Mode 可选 Normal 或 Circular。接收用 Circular 很常见，因为对方随时可能发数据，配好之后 DMA 会自己一圈圈往缓冲区里填。

生成代码后，启动传输：

~~~c
uint16_t adc_dma_buf[3];   // 通常放全局，保证 DMA 写的时候这块内存一直有效

HAL_ADC_Start_DMA(&hadc1, (uint32_t *)adc_dma_buf, 3);  // 启动 ADC + DMA，搬 3 项
~~~

注意：虽然 ADC 数据实际是 16 位，但 HAL_ADC_Start_DMA 的形参类型通常是 %%uint32_t *%%。不同 HAL 版本/系列签名可能不同，按头文件为准。强制转换要保证实际存储宽度和配置一致，否则会踩内存。换句话说，这个强转只是让类型检查通过，并没有改变数据宽度；真正的搬运宽度由 CubeMX 里的 Data Width 决定。要是你为了“配得上”这个形参把 Data Width 改成 Word，HAL 会老老实实每次写 4 字节，你的 %%uint16_t%% 数组就被写穿，旁边的变量跟着遭殃。

**UART DMA 发送：**

~~~c
uint8_t msg[] = "DMA hello\r\n";   // 11 个可见字符 + 结尾看不见的 0，共 12 字节
HAL_UART_Transmit_DMA(&huart1, msg, sizeof(msg) - 1);  // 只发 11 个可见字符
~~~

%%msg%% 必须是静态/全局，或至少在整个传输期间保持有效。为什么？因为 HAL_UART_Transmit_DMA 把地址交给 DMA 后就返回了，DMA 还在后台读这块内存；如果 %%msg%% 是函数里的局部数组，函数一返回，栈就可能被别的代码覆盖。

这里 Size 写的是“字节数”，%%sizeof(msg) - 1%% 是故意不把字符串结尾那个看不见的 0 发出去。要是写成 %%sizeof(msg)%%，接收端会多收到一个 0x00 字节，有时看不出来，有时会把协议解析搞乱。
`
        },
        {
          id: 'modes',
          title: '普通模式 vs 循环模式：搬一趟，还是来回搬',
          body: md`
| 模式 | 行为 | 适合 |
| --- | --- | --- |
| Normal | 传输指定长度后停止，触发完成中断 | 一次性发送、单次采样 |
| Circular | 到达缓冲区末尾后自动回到开头继续 | 连续 ADC 采样、连续 UART 接收 |

先用搬家公司的比方记住两者：Normal 是“搬完这一趟就收工”，想再搬得重新下委托单；Circular 是“搬完最后一箱，自动回到第一箱继续搬”，直到你叫停。

**普通模式（Normal）** 搬完指定长度就停，剩余计数 CNDTR 变成 0，置传输完成标志，可以触发中断。%%HAL_UART_Transmit_DMA%% 用的就是这种模式：调一次，发一批，发完回调你。要再发，得在完成回调里再调一次。

**循环模式（Circular）** 搬完一圈回到开头自动重装继续搬，适合连续 ADC 采样和连续串口接收。它很方便，但也带来一个绕不开的问题：DMA 永远在写，你永远不知道它现在写到哪。

**先把两个词说清楚：半传输和传输完成。** DMA 每搬一项，剩余计数 CNDTR 就减 1。搬到一半时（比如 128 字节的缓冲区搬到第 64 字节），DMA 会置“半传输”标志，叫 HT（Half Transfer）；全部搬完时置“传输完成”标志，叫 TC（Transfer Complete）。这两个标志都可以产生中断。注意“半传输”说的是“已经搬了一半”，跟传输速度减半没有关系。

在循环模式下，这两个中断刚好把缓冲区切成两半。HT 来的时候，前半段已经写满，DMA 正在写后半段，你可以放心处理前半段；TC 来的时候，后半段也写满了，DMA 又回头去写前半段，这时你处理后半段。CPU 和 DMA 各忙各的，谁也不等谁，这就是“乒乓”的思路。

**举个例子：128 字节的串口循环接收。** 115200 波特率下，一个字节约 86.8μs，128 字节写满一圈约 128 × 86.8μs ≈ 11.1ms。HT 在搬到第 64 字节时来，大约 5.6ms 一次；TC 再晚 5.6ms 来。只要你的处理程序能在 5.6ms 内处理完 64 字节（对 72MHz 的 F103 来说绰绰有余），数据就不会丢。如果主循环一次要忙 20ms，DMA 早就绕回来把还没读的数据盖掉了，串口就会“丢包”或“串帧”。

**循环模式的坑：** DMA 永远在写缓冲区。如果你的主循环读取速度慢，新的数据会覆盖还没处理的数据。需要：

- 使用双缓冲/乒乓缓冲；
- 用半传输和传输完成中断划分数据段；
- 记录读写位置，保证不越界；
- 在副本上处理，而不是直接操作正在被 DMA 写的区域。

展开一点：双缓冲就是准备 A、B 两块数组，DMA 写 A 时你处理 B，下一轮交换；F103 的 DMA1 没有硬件双缓冲，通常要软件切换指针。环形缓冲就是一块首尾相接的数组，DMA 写满了绕回开头，你用一个读指针记录“我处理到哪了”，只要读得比写快，没读的数据就不会被覆盖。在副本上处理，是指别在 DMA 正在写的缓冲区里直接改数据，先把要处理的那一段拷出来或立刻处理完。

**普通模式也不能随便重启：** 如果上一次传输未完成就再次启动，HAL 可能返回 HAL_BUSY。举个例子：主循环每 10ms 调一次 %%HAL_UART_Transmit_DMA%% 发 128 字节的状态帧，可 128 字节要 11.1ms 才发完。10ms 时上一次还在路上，第二次调用直接返回 HAL_BUSY；如果不检查返回值，你以为发出去了，实际上第二帧根本没发。要在完成回调里再启动下一次，或者先 Abort 再重启；发送前先看返回值，是新手最该养成的习惯。

**DMA 完成中断：** 在 CubeMX 的 NVIC 中使能对应 DMA 通道中断，HAL 会在完成后调用回调。对循环模式，半传输和传输完成都可能触发回调，具体看 HAL 版本。在 F1 的 HAL 里，串口有接收半传输回调和接收完成回调（名字形如 %%HAL_UART_RxHalfCpltCallback%%、%%HAL_UART_RxCpltCallback%%），但不同 HAL 版本、不同外设究竟使能了哪些中断、回调叫什么，不完全一样；最稳的办法是打开对应头文件看一眼，或者实际打个断点验证。
`
        },
        {
          id: 'lifetime',
          title: '缓冲区生命周期：DMA 最容易翻车的地方',
          body: md`
DMA 是异步的：你调用 %%HAL_UART_Transmit_DMA()%% 后函数马上返回，可 DMA 这时候才刚开始搬。这两件事之间的时间差，是很多 DMA 怪问题的来源。先看两个最常见的翻车现场。

**错误示范：局部数组活不过函数。**

~~~c
void SendHello(void)
{
  uint8_t buf[] = "Hello";              // 局部数组，函数返回后失效
  HAL_UART_Transmit_DMA(&huart1, buf, 5);
  // 函数返回，buf 所在的栈可能立刻被覆盖
}
~~~

一步一步看它怎么坏：调用时 %%buf%% 在栈上，地址交给了 DMA；HAL 把 DMA 启动好就返回；接着 SendHello 返回，栈顶被回收；下一个函数调用（可能只是处理个按键，或者进了个中断）往这块栈里写了自己的局部变量；DMA 这时才去读，读到的已经是别人的数据，串口就发出乱码。有时候它又“看起来正常”，因为 5 个字节只要约 0.43ms 就发完了，刚好在栈被覆盖前搬完；换一个调用顺序就坏——这种时好时坏的 bug 最难查。

**正确做法：**

~~~c
static uint8_t tx_buf[] = "Hello";      // 静态存储期

void SendHello(void)
{
  HAL_UART_Transmit_DMA(&huart1, tx_buf, 5);
}
~~~

%%static%% 让数组放在静态存储区，整个程序运行期间都在。可它只解决“一直存在”，不解决“被改”。

**第二个错误场景：CPU 改写了正在被 DMA 发送的缓冲区。**

~~~c
static uint8_t tx_buf[128];

void SendFrame(uint8_t value)
{
  for (int i = 0; i < 128; i++) tx_buf[i] = value;   // 先填满 128 字节
  HAL_UART_Transmit_DMA(&huart1, tx_buf, 128);       // 异步：启动后立刻返回
}

// 主循环里：
SendFrame('A');    // 第一帧：128 个 A，约 11.1ms 才发完
HAL_Delay(5);      // 只过了 5ms，第一帧才发到一半
SendFrame('B');    // 第二个 for 循环先把 tx_buf 全改成 B
~~~

现象：串口偶尔收到一帧“前半段是 A、后半段是 B”的混合数据，第二帧还发不出去。原因有两层：第一，5ms 时 DMA 大约只搬到第 57 个字节，第二个 SendFrame 里的 for 循环却已经把整个 %%tx_buf%% 改成了 B，于是第一帧剩下的字节从 DMA 里读出来就是 B；第二，第二个 HAL_UART_Transmit_DMA 调用时上一趟还没完成，返回 HAL_BUSY，第二帧就这样被丢掉了，代码不检查返回值根本不会发现。修法：发送期间不要动缓冲区，用双缓冲，或者在 %%HAL_UART_TxCpltCallback()%% 里再发下一帧；要发的新内容先放进队列，别直接覆盖。

如果必须动态生成内容，使用全局缓冲区 + 队列，或者在发送完成回调后再复用缓冲区。

**接收缓冲区也一样。** 如果 DMA 正在写入，主循环同时读取并修改，数据可能不一致。比如你正读到第 60 个字节，DMA 刚好把前 64 个字节盖成新一轮数据，你拼出来的帧就一半旧一半新。可以采用：

- 只在 DMA 完成中断里读取；
- 使用双缓冲，DMA 写 A 时处理 B；
- 让 DMA 写固定环形缓冲，主循环按读指针处理；
- 对共享变量使用 volatile / 临界区。

%%volatile%% 是什么？它告诉编译器：这个变量可能被你看不见的东西（DMA、中断）改掉，每次用都要重新从内存读，别为了优化把它缓存进寄存器。典型写法是 %%static volatile uint8_t rx_done;%% 或 %%volatile uint16_t adc_dma_buf[3];%%。

**F1 没有数据缓存（D-Cache）**，所以不需要像 Cortex-M7 那样做 cache clean/invalidate。D-Cache 是 CPU 和内存之间的小缓存；DMA 绕过 CPU 直接写内存，如果 CPU 手里还留着缓存里的旧值，就会读到旧数据。F1 的 Cortex-M3 没这层缓存，省了这份心；但如果你以后换到 M7/M33，DMA 与 Cache 的一致性会变成大问题。

> [!WARNING] DMA 不是魔法
> DMA 只负责搬运，不保证数据完整性和业务逻辑。协议解析、校验、错误处理仍然需要 CPU。DMA 只管“搬够数量”，它不知道你这一帧是不是丢了字节、校验对不对；搬运中途出错（比如传输错误中断）也要你自己接住并恢复。
`
        },
        {
          id: 'debug',
          title: 'DMA 出问题时的排查清单',
          body: md`
调 DMA 的时候最怕两种症状：一种是数据完全不动，另一种是数据偶尔对、偶尔乱。下面这张表按现象排查，比一行行改配置快得多。

| 现象 | 检查 |
| --- | --- |
| 完全没数据 | DMA 时钟/通道是否使能？请求映射是否正确？传输是否启动？ |
| 只有第一个数据对 | 源/目标地址是否递增？数据宽度是否匹配？ |
| 数据错位/乱码 | 缓冲区宽度、半字/字配置、大小端、传输方向 |
| 偶尔正确 | 缓冲区被覆盖、DMA 与 CPU 竞争、优先级/时序 |
| 传输完成中断不触发 | NVIC 是否使能？完成标志是否清除？HAL 回调是否实现？ |
| 重启传输返回 HAL_BUSY | 上一次还没完成。等回调再启动，或先 Abort。 |
| 数量不对（多发或少发） | 长度单位是“项数”不是“字节数”；字符串是否把结尾的 0 也发了；Data Width 是否选错 |

**调试方法：**

- 在启动 DMA 前后打印/记录源缓冲和目标缓冲地址；
- 用调试器查看 DMA 的 CNDTR（剩余传输数）寄存器；
- 把 DMA 传输长度改小、速度降低，先验证；
- 用逻辑分析仪看 SPI/UART 波形。

CNDTR 是 DMA 通道的“还剩几箱没搬”计数：启动时它等于你给的长度（比如 128），每搬一项减 1，归零表示这一趟搬完；循环模式下它会自动重装。在调试器的外设寄存器视图里展开 DMA1 → 你用的通道 → CNDTR，或者把 %%DMA1_Channel4->CNDTR%%（通道号按实际改）加到 Watch 窗口，看它是不是在动，一眼就能分清“根本没启动”和“启动了但数据不对”。

**ADC + DMA 的顺序：** 先让外设和 DMA 都配置好，再调用启动函数。CubeMX 生成的初始化顺序已经帮你安排好了：DMA 的初始化（MX_DMA_Init）排在 ADC 初始化之前，HAL_ADC_Start_DMA() 再去把两边一起启动。整条链子大概是：%%HAL_Init → SystemClock_Config → MX_GPIO_Init → MX_DMA_Init → MX_ADC1_Init → … → HAL_ADC_Start_DMA()%%。你只需要守住一条：在调用 HAL_ADC_Start_DMA() 之前，ADC、DMA、时钟和 NVIC 的初始化都必须已经完成。要是自己先调 HAL_ADC_Start() 让 ADC 开始转换，再回头补 DMA 配置，中间转换出来的数据没有 DMA 接，就丢了；顺序错也可能出现 ADC 已经在转换、DMA 却收不到请求的情况，数据照样丢。

**先看返回值，再看数据。** 启动 DMA 的函数都有返回值：HAL_ERROR 多半是参数或配置对不上，HAL_BUSY 说明上一次还没完。在启动前后打个断点、把返回值加到 Watch 里，或者串口打印出来，能省掉一半的猜测。

> [!TIP] 缩小范围
> 先用最短长度（比如 8 字节）、Normal 模式把通路跑通，再加大长度、换 Circular；每次只改一个变量。DMA 的问题往往不是一处错，而是“长度、宽度、地址、时机”里有两处同时不对，一次只改一个才分得清。
`
        }
      ],
      functions: [
        {
          name: 'HAL_DMA_Start',
          signature: 'HAL_StatusTypeDef HAL_DMA_Start(DMA_HandleTypeDef *hdma, uint32_t SrcAddress, uint32_t DstAddress, uint32_t DataLength)',
          brief: '直接启动一次 DMA 搬运，是最底层的入口。',
          detail: 'HAL_UART_Transmit_DMA、HAL_ADC_Start_DMA 这类外设函数内部都会调用它。四个参数分别回答“从哪搬、搬到哪、搬几次”：SrcAddress 是源地址，DstAddress 是目的地址，DataLength 是搬运项数（不是字节数，每项多宽由通道配置决定）。新手一般不用直接调它，除非你在写自己的外设驱动。',
          note: '绕过外设函数直接调它，就得自己把外设的 DMA 请求使能好、中断配好，漏一步数据就不会动；日常优先用外设封装的 DMA 函数。'
        },
        {
          name: 'HAL_DMA_Abort',
          signature: 'HAL_StatusTypeDef HAL_DMA_Abort(DMA_HandleTypeDef *hdma)',
          brief: '中途叫停当前 DMA 搬运。',
          detail: '需要换缓冲区、换方向，或者传输卡住要恢复时，先用它停掉通道。中止后外设可能还停在“等 DMA”的状态，通常要重新调用外设的启动函数（比如重新 HAL_ADC_Start_DMA）才能继续。',
          note: '看一眼返回值：有些状态下通道没法立刻停干净，返回 HAL_ERROR 时要先查状态再处理。不要 Abort 完就忘了重启外设，那样数据永远不会再来。'
        },
        {
          name: 'HAL_ADC_Start_DMA',
          signature: 'HAL_StatusTypeDef HAL_ADC_Start_DMA(ADC_HandleTypeDef *hadc, uint32_t *pData, uint32_t Length)',
          brief: '启动 ADC 采样，并把每次转换结果通过 DMA 自动写进数组。',
          detail: 'pData 是目标数组的地址，Length 是要搬的项数（多通道扫描时就是每轮的转换次数）。HAL 内部会用你 CubeMX 里配的数据宽度去搬，所以数组元素宽度、DMA Data Width、Length 三者必须对得上。循环模式下这个数组会被一遍遍覆盖，想每次都读到新数据，就要处理好覆盖和读写同步。',
          note: 'F1 的 HAL 把这个形参写成 uint32_t *，而实际常配成 uint16_t 数组，所以要强转；强转不会改变数据宽度，宽度只由 CubeMX 的 Data Width 决定。不同 HAL 版本签名可能不同，以头文件为准。'
        },
        {
          name: 'HAL_UART_Transmit_DMA',
          signature: 'HAL_StatusTypeDef HAL_UART_Transmit_DMA(UART_HandleTypeDef *huart, uint8_t *pData, uint16_t Size)',
          brief: '把一块内存交给 DMA，让串口在后台发送。',
          detail: '函数把数据交给 DMA 后立刻返回，并不等发送结束；发完最后一个字节后，HAL 会调用 HAL_UART_TxCpltCallback()。所以发送期间缓冲区必须一直存在且内容不变；下一次发送要等回调，或者先检查 HAL_BUSY。',
          note: 'Size 是字节数；用字符串时注意 sizeof 会把结尾那个看不见的 0 也算进去，可以写 sizeof(msg) - 1 只发可见字符。发送完成前不能释放或修改缓冲区。'
        },
        {
          name: 'HAL_DMA_IRQHandler',
          signature: 'void HAL_DMA_IRQHandler(DMA_HandleTypeDef *hdma)',
          brief: 'HAL 的 DMA 中断处理入口。',
          detail: 'CubeMX 生成的 DMA1_Channelx_IRQHandler() 里会调用它。它负责看清是半传输、传输完成还是传输错误，清掉对应标志，再调用 HAL 的回调（例如 HAL_UART_TxCpltCallback、HAL_UART_RxCpltCallback）。你平时写业务，只需要实现这些回调。',
          note: '如果回调一直不执行，先确认 NVIC 里 DMA 通道中断开了、中断入口函数名没写错，再检查 HAL 是否使能了对应中断（半传输和完成是两套标志/使能位）。'
        }
      ],
      pitfalls: [
        { title: 'DMA 缓冲区是局部变量', text: '函数返回后局部数组所在的栈可能马上被别的调用覆盖，DMA 读到的是垃圾，串口发出乱码。把缓冲区改成 static 或全局，或者用队列管理，等发送完成后再复用。' },
        { title: '通道冲突', text: 'F103 的 DMA 通道是复用的，ADC1 和 TIM2_CH3 都用 Channel 1，同一时刻只能留一个。CubeMX 标红就是提醒你，别忽略，也别硬点过去。' },
        { title: '循环缓冲区被覆盖', text: 'DMA 永远在写，CPU 处理太慢，未读的数据就被新数据盖掉了。用双缓冲/乒乓缓冲，或环形缓冲加读写指针，保证读取速度跟得上写入速度。' },
        { title: '循环模式没开半传输/完成中断', text: '不知道 DMA 现在写到哪一段，读到的可能是正在被改写的数据。把半传输和完成中断都用起来，把缓冲区分成两半轮流处理。' },
        { title: '传输还没完成就重启', text: 'HAL 会返回 HAL_BUSY；如果你不检查返回值还先改了缓冲区，正在发的数据就被你亲手改坏了。等完成回调再启动下一次，或者先 Abort。' },
        { title: '数据宽度不匹配', text: 'ADC 结果用 uint16_t 存，DMA 却配成 Word（4 字节），每次写 4 字节就会踩坏相邻内存；反过来用 Byte 存 Half Word 会只写一半。数据宽度从头到尾要一致。' }
      ],
      quiz: [
        {
          q: '循环模式 DMA 最大的风险是什么？',
          options: ['新数据覆盖尚未处理的旧数据', 'DMA 会占用 CPU 逐字节搬运', '无法触发任何中断', '只能传输 1 字节'],
          answer: 0,
          explanation: '循环模式搬完一圈就自动回到开头继续写。如果 CPU 处理得比 DMA 写得慢，还没读的旧数据就被新数据覆盖了。例如 128 字节的串口缓冲约 11.1ms 写满一圈，主循环要是 20ms 才读一次，就一定会丢数据。半传输和完成中断加上双缓冲，就是为了错开读写。'
        },
        {
          q: '为什么 DMA 发送缓冲区不能是函数内的局部数组？',
          options: ['函数返回后栈内存失效，DMA 可能读到无效数据', '局部数组不能被 CPU 读写', '编译器会禁止 DMA 使用局部数组', '局部数组速度太慢'],
          answer: 0,
          explanation: 'DMA 是异步的：HAL_UART_Transmit_DMA() 把地址交给 DMA 后马上返回，函数一返回，局部数组所在的栈空间就可能被下一次函数调用或中断覆盖。DMA 之后去读，读到的已经是别人的数据，串口就会发出乱码。改成 static 或全局数组，并保证发送完成前不改它的内容。'
        }
      ],
      lab: { template: 'adc-dimmer', title: '从轮询到 DMA 的思路迁移', desc: '先观察 ADC 采样与 PWM 输出的配合，再思考如何用 DMA 减少 CPU 参与。' }
    },
    {
      id: 'watchdog-rtc',
      chapter: 'system',
      order: 2,
      title: '看门狗、RTC 与低功耗',
      subtitle: '程序卡死了能自己爬起来，断电了还能记住时间',
      lead: '产品不能假设程序永远不跑飞。想象一台装在楼顶的温控器，没人看着，程序卡死了就得等维修工上门。看门狗负责在程序卡死时自动复位，RTC 负责在断电后继续计时，低功耗模式让电池设备撑得更久。这一课讲这三件“产品化”必备的事：它们不直接让你点亮一个 LED，但决定了你的东西能不能真正离开桌面、装到现场去。',
      difficulty: '进阶',
      duration: 50,
      tags: ['IWDG', 'WWDG', 'RTC', '低功耗'],
      objectives: [
        '分清独立看门狗（IWDG）和窗口看门狗（WWDG）各自在盯什么',
        '会用公式算出 IWDG 超时，知道该在什么时候、由谁去喂狗',
        '会配置 RTC 日历，能成对读出时间和日期',
        '说清 STOP 和 STANDBY 的区别，以及唤醒后要补哪些动作',
        '知道低功耗时电都漏到哪里去了，怎么测量才靠谱'
      ],
      sections: [
        {
          id: 'watchdog',
          title: '看门狗：给程序装一颗定时炸弹',
          body: md`
先想一个画面：一台装在楼顶的温控器，某天程序因为一个指针写错，卡进了死循环。屏幕不更新，继电器保持在上一个状态，人不在旁边，设备就这么僵到天亮。看门狗就是为这种情况准备的：它是一颗一直在倒计时的定时炸弹，程序必须每隔一段时间去“拆弹”（把倒计时重置）；要是程序卡死了，没人来拆，倒计时一归零，炸弹响——芯片被复位，程序从头再来一遍，往往就恢复正常了。

**看门狗（Watchdog）** 本质上是一个和主程序各跑各的倒计时器：启动后它自己往下数，程序要在数到 0 之前往它那里写一个特定值（这就是“喂狗”），把它重新装满；数到 0 还没喂，就触发一次芯片复位。名字很形象：它像一条盯着程序的狗，程序按时报平安就没事，超时不报就咬你一口。注意它是“复位”，不是“断电”：复位后外设回到默认状态，代码从 main 重新开始。

什么时候需要它？无人值守、长期运行、安全相关的设备：楼顶温控器、充电桩、洗衣机、汽车里的控制器。人不在旁边，程序卡死不能靠人按复位键，就让看门狗来做这件事。不过要记住：看门狗只是“自动重启”，不是“修 bug”。如果某个传感器彻底坏了，复位之后还是同样的失败，设备就会反复重启；根因还得查，而且复位动作本身要安全（比如加热继电器应该先断开，而不是保持吸合）。

**独立看门狗（IWDG）** 使用内部 LSI（约 40kHz）作为时钟，即使主时钟失效也能工作。它一旦启动，通常无法停止，适合安全关键场景。LSI 是芯片内部自己产生的低速时钟（Low-Speed Internal），不需要外部晶振；它不准，但只要芯片有电就在跑。这就是“独立”两个字的含义：主时钟是外部晶振加 PLL 倍频出来的，一旦那套东西出问题，IWDG 照样能数数。

**窗口看门狗（WWDG）** 使用 APB1 时钟，要求喂狗发生在“窗口”内：太早喂也会复位。用于检测程序跑得太快或时序异常。初学先用 IWDG。“窗口”就是允许喂狗的一段时间：WWDG 的计数器从上限往下数，必须等它数进窗口、还没到 0 之前去刷新；计数器还在窗口上面就刷，说明程序“跑得太快”，也会被复位；数到 0 还没刷，就是“跑得太慢”。它跟着 APB1 时钟走，能盯“太快”和“太慢”两头，但主时钟出问题时它自己也受影响；IWDG 只盯“太慢”，却独立于主时钟。

:::html
<div class="flow-diagram">
  <span class="flow-node">程序正常跑</span><span class="flow-arrow">→ 定期刷新 →</span>
  <span class="flow-node hl">IWDG 计数器重置</span><span class="flow-arrow">→</span>
  <span class="flow-node">继续运行</span>
</div>
<div class="flow-diagram" style="margin-top:8px">
  <span class="flow-node">程序卡死</span><span class="flow-arrow">→ 没有刷新 →</span>
  <span class="flow-node">计数器减到 0</span><span class="flow-arrow">→</span>
  <span class="flow-node hl">芯片复位</span>
</div>
<p class="diagram-caption">喂狗不是“越多越好”，而是“在该喂的时候喂”</p>
:::

上面这两行图把两种结局画出来了：程序按时刷新，倒计时被重置，继续跑；程序卡住没刷新，倒计时归零，芯片复位。

**IWDG 超时公式：**

%%T = (4 × 2^PR) × (RL + 1) / f_LSI%%

LSI 约 40kHz，PR 是预分频（0～6），RL 是重装载值（0～4095）。每个符号多解释一句：

- %%T%%：超时时间，单位是秒。
- %%f_LSI%%：LSI 的频率，按 40000Hz 算。
- %%PR%%：预分频编号 0～6。芯片内部先把 LSI 固定除以 4，再按 PR 做 2 的幂次分频，所以实际分频倍数是 4、8、16、32、64、128、256，也就是 4 × 2^PR。
- %%RL%%：重装载值。计数器从 RL 往下数到 0，一共数 RL + 1 下，所以公式里是 RL + 1。这也是为什么下面例子写 1249，不是 1250。

例如 PR=3（分频 32）、RL=1249：

%%T = (4 × 8) × 1250 / 40000 = 1s%%

拆开算：分频 32 之后，计数器每 32 ÷ 40000 = 0.8ms 减 1；从 1249 数到 0 一共 1250 下；1250 × 0.8ms = 1000ms = 1s。

想要 2s 也很容易：PR=4（分频 64）、RL=1249，%%T = (4 × 16) × 1250 / 40000 = 2s%%。

配置范围也顺手记一下：RL 最大 4095，PR 最大 6 时最长约 26s；PR=0、RL=0 时最短约 0.1ms。实际项目里常见的超时是几十毫秒到几秒。

**LSI 不准，要留余量。** F103 手册给的 LSI 是 40kHz 典型值，实际可能在 30kHz 到 60kHz 之间浮动。按 1s 配出来的看门狗，真实超时可能短到约 0.67s，也可能长到约 1.33s（40000 ÷ 60000 和 40000 ÷ 30000）。所以正常任务的喂狗周期要留足余量，比如每 300～500ms 喂一次，别卡着 999ms 喂；同时也要接受“看门狗不能当精确时钟用”这件事。

:::widget iwdg-calc
:::

**喂狗位置很关键。** 喂得勤不代表喂得对，关键要看“什么时候喂、由谁来决定喂”。如果喂狗只看“主循环还在转”，而某个任务其实已经悄悄失败（每次都返回错误、状态机永远卡在等待），主循环照样会转到开头，照样喂狗，看门狗就完全发现不了。更糟的是把喂狗放进定时器中断：定时器照常来，主循环死没死都能喂。正确做法是：

- 让所有关键任务都设置“我还活着”的标志；
- 只有在所有标志都正常时才喂狗；
- 或在任务调度器的空闲点统一喂狗，确保所有任务都执行过。

把喂狗想成“全体点名”：每个关键任务都答到，才允许拆弹；有一个没答到，就让它响。**不要在看门狗中断里喂狗**（IWDG 通常没有中断），也不要在定时器中断里无条件喂狗，否则主循环死了也发现不了。

> [!DANGER] 调试时先关闭看门狗或延长超时
> 看门狗在断点停住时仍会计数，可能让调试器刚停下芯片就复位。调试阶段可以在 CubeMX 中关闭 IWDG，或设置较长超时、使用 DBGMCU 冻结。
> 具体说：CPU 被调试器停住时，LSI 还在跑、IWDG 还在倒计时；你盯着一个变量看两秒，芯片就复位了，调试器直接掉线，很容易误以为是代码问题。F1 可以在 DBGMCU_CR 里把 DBG_IWDG_STOP 置 1，让内核暂停时 IWDG 也暂停；或者调试阶段先不初始化看门狗，发布前再打开，并在发布测试里专门验证“卡死后确实会复位”。
`
        },
        {
          id: 'iwdg-hal',
          title: '在 HAL 里启动和喂狗',
          body: md`
CubeMX 配置：

1. 打开 **System Core → IWDG**。
2. 勾选 **Activated**。
3. 设置 Prescaler 和 Reload 值，观察下方计算出的超时。
4. 生成代码。

对应到公式：Prescaler 下拉里的 4、8、16、32、64、128、256 就是 4 × 2^PR；Reload 填的就是 RL；CubeMX 算出的超时可以直接和你想留的余量对照。先按 1s 左右配一个，让正常主循环的喂狗周期落在 300～500ms，调试阶段再决定要不要加长。

HAL 初始化通常由 %%MX_IWDG_Init()%% 完成，并在启动后自动开始计数。喂狗：

~~~c
HAL_IWDG_Refresh(&hiwdg);   // 把倒计时重新装满
~~~

这一行就是“喂狗”：HAL 往 IWDG 的键寄存器里写重装值，计数器重新从 RL 往下数。正常调用应返回 HAL_OK；不要在初始化之前调用它。

**示例：只在主循环完整跑完一轮时喂狗。**

~~~c
volatile uint8_t task_key_ok = 0;   // 按键任务本轮是否正常，1 表示正常
volatile uint8_t task_uart_ok = 0;  // 串口任务本轮是否正常
volatile uint8_t task_led_ok = 0;   // LED 任务本轮是否正常

while (1)
{
  task_key_ok = Key_Task();     // 约定：返回 1 表示这一轮处理成功
  task_uart_ok = Uart_Task();
  task_led_ok = Led_Task();

  if (task_key_ok && task_uart_ok && task_led_ok)
  {
    HAL_IWDG_Refresh(&hiwdg);   // 三个任务都交卷了，才拆弹
  }
}
~~~

为什么要加 %%volatile%%？这些标志很可能在中断里被读到或改写，加上它，编译器就不会为了优化把它们一直缓存在寄存器里，每次用都老老实实去内存取。

如果某个任务返回失败，就不喂狗，让系统复位到安全状态。具体策略取决于产品：有时复位比带病运行更安全。但也别“失败一次就复位”这么死板：偶尔一次 I2C 超时，重试两次就恢复了，可以允许连续失败几次再放弃；传感器彻底坏了的话，复位也修不好，会变成“复位 → 失败 → 复位”的死循环，所以最好在复位前把故障码写进备份寄存器或 Flash，或者点亮故障灯，让现场能看出“它一直在重启”。

**一个真实的翻车场景：传感器坏掉以后。** 假设温控器的主循环是“读传感器 → 刷新屏幕 → 控制加热 → 喂狗”，看门狗 1s，正常喂狗周期 100ms。某天 I2C 线松了：

- 情况一：代码不检查 %%HAL_I2C_Master_Transmit()%% 的返回值，每次失败也照常往下走，最后照样喂狗。结果是屏幕温度停在旧值、加热器按旧数据工作，程序看起来一切正常，看门狗也觉得一切正常。
- 情况二：代码把喂狗放在“传感器读取成功”的分支里。传感器一坏，1s 后芯片复位；开机后传感器还是坏的，于是每隔 1 秒重启一次——现场看到 LED 每秒闪一下、串口每秒打印一次开机信息。

这两种都是“看门狗在场，却什么也没守住”。正确做法：检查每个关键步骤的返回值，把失败状态汇总后再决定喂不喂狗；同时开机时读一下 RCC 的复位标志，知道“我这次是不是被看门狗复位的”：

~~~c
if (__HAL_RCC_GET_FLAG(RCC_FLAG_IWDGRST) != RESET)
{
  // 这次开机是看门狗复位引起的：可以点故障灯、记日志、存故障码
}
__HAL_RCC_CLEAR_RESET_FLAGS();   // 清掉复位标志，免得下次误判
~~~

复位不是坏事，它是恢复手段；但你要能区分“正常上电”“按了复位键”“看门狗复位”，否则现场只会看到“它又在重启”，却不知道为什么。

**IWDG 一旦启动通常不能关闭**，只能复位芯片。不要指望在软件里“停掉看门狗”。调试阶段想不被它打断，只能从初始化入手：不生成、不调用 %%MX_IWDG_Init()%%，或者用前面说的 DBGMCU 冻结。

**独立时钟的意义：** 即使 PLL 失锁、主时钟异常，LSI 仍在运行，IWDG 仍能工作。这是它比 WWDG 更“独立”的原因。
`
        },
        {
          id: 'rtc',
          title: 'RTC：一块断电也能走的电子表',
          body: md`
RTC（Real-Time Clock，实时时钟）就是芯片里的一块电子手表。比如，你希望设备断电再上电后时间还是对的；希望它每天早上 7 点自动开机；希望它记得某个事件发生在几点几分。这些事都归 RTC 管。

STM32F103 内置 RTC（实时时钟），通常使用外部 **32.768kHz LSE 晶振**。RTC 位于备份域，主电源断开后可以由 VBAT 电池继续供电，保持时间和备份寄存器内容。

为什么偏偏是 32.768kHz？因为 32768 = 2^15，用一串二分频电路连续除以 2 共 15 次，正好得到 1Hz（每秒跳一次），既好做又省电。LSE 的全名是 Low-Speed External，外部低速时钟，就是板子上那颗专门给 RTC 用的晶振；Blue Pill 上通常是那颗小小的圆柱形或贴片晶振。它需要连着负载电容，电容值和布局要按手册推荐来，焊错或走线太长都可能让晶振不起振。

“备份域”你可以理解成芯片里的一块“备用电源区”：主电源 VDD 正常时它由 VDD 供电；VDD 掉电后，只要 VBAT 引脚上接了纽扣电池，里面的 RTC、LSE 晶振、备份寄存器就继续活着。所以主电源断了，手表还在走。要是板子上根本没接 VBAT 电池，那断电后时间就丢了，下次上电得重新对表。

**RTC 能做什么：**

- 年/月/日/时/分/秒日历；
- 闹钟（Alarm）；
- 周期性唤醒；
- 时间戳；
- 备份寄存器（少量字节，掉电由 VBAT 保持）。

先说清楚 F103 的 RTC 和你想的可能不太一样：F1 用的是 RTC V1 外设，硬件核心其实是一个每秒加 1 的 32 位计数器，外加 20 位预分频器（把 32.768kHz 分成 1Hz）。年月日这部分 F1 的 HAL 是用软件算的，日期存在 SRAM 里（在 RTC 句柄的 DateToUpdate 字段里）；F4 等系列用的 RTC V2 才有硬件日历。这个差别会带来两个后果，后面会专门提醒。

- **日历**：HAL 帮你把秒数换算成年/月/日/时/分/秒，用起来和硬件日历差不多。
- **闹钟**：设一个时间点，到点产生中断，还能把芯片从 STOP 或 STANDBY 里叫醒。F1 的闹钟只匹配一天内的时间，响一次就失效，不会自动重复，所以要周期唤醒就得每次醒来后重新设下一次。
- **周期性唤醒**：用 RTC 闹钟配合低功耗模式，让设备隔一段时间醒一次。F1 的 RTC 秒中断能在运行时产生 1Hz 节拍，但它没有接到 EXTI 唤醒线上，不能把芯片从 STOP 里叫醒；能从 STOP 或 STANDBY 唤醒的是 RTC 闹钟（F1 上走 EXTI17 这条线），所以做低功耗定时唤醒要用闹钟，别指望秒中断。
- **时间戳**：事件发生时把当前时间记下来。F103 没有专门的硬件时间戳引脚，通常是软件读一次时间存起来（F4 等系列才有硬件 tamper 时间戳）。
- **备份寄存器**：F103 有 10 个 16 位备份寄存器（BKP_DR1 到 BKP_DR10），一共 20 字节，掉电后由 VBAT 保持。适合存“上次运行状态”“故障码”“校准值”这种几个字节的小数据，别拿来存大数组。HAL 里用 %%HAL_RTCEx_BKUPWrite()%% 和 %%HAL_RTCEx_BKUPRead()%% 读写。

**CubeMX 配置：**

1. 打开 **Timers → RTC**，勾选 Activate Clock Source。
2. 在 RTC 配置中启用 Calendar。
3. 选择 LSE（外部 32.768kHz）或 LSI（内部低速）。
4. 设置初始日期和时间（可选）。
5. 打开 **RCC → Low Speed Clock (LSE)** 为 Crystal。
6. 生成代码。

选 LSE 还是 LSI？LSE 准：常见 32.768kHz 晶振精度在 20ppm 量级，换算下来 20 ÷ 1000000 × 86400 秒 ≈ 1.7 秒，也就是一天差不到 2 秒。LSI 不用额外晶振、省成本，但误差可能到百分之几甚至更多，一天差几十分钟并不稀奇，只适合“只要个大概时间”的场合。所以只要产品对时间有要求，就选 LSE，并接上 VBAT 电池。

**读写时间：**

~~~c
RTC_TimeTypeDef sTime = {0};
RTC_DateTypeDef sDate = {0};

sTime.Hours = 12;
sTime.Minutes = 30;
sTime.Seconds = 0;
HAL_RTC_SetTime(&hrtc, &sTime, RTC_FORMAT_BIN);

sDate.WeekDay = RTC_WEEKDAY_MONDAY;
sDate.Month = RTC_MONTH_JANUARY;
sDate.Date = 1;
sDate.Year = 24;
HAL_RTC_SetDate(&hrtc, &sDate, RTC_FORMAT_BIN);

HAL_RTC_GetTime(&hrtc, &sTime, RTC_FORMAT_BIN);
HAL_RTC_GetDate(&hrtc, &sDate, RTC_FORMAT_BIN);
~~~

几个细节：

- %%RTC_FORMAT_BIN%% 表示用十进制数字填（12 就是 12）；另一个选项 %%RTC_FORMAT_BCD%% 用十六进制位表示十进制（12 写成 0x12）。新手统一用 BIN，省得换算；设置和读取最好用同一种格式，别一个 BIN 一个 BCD。
- %%sDate.Year = 24%% 表示 2024 年，HAL 的 Year 字段是 0～99，对应 2000～2099 年；闰年 HAL 会自动处理。
- %%WeekDay%% 你填了也会被 HAL 重新算，以年月日为准，不用纠结星期几。
- 代码里先用 SetTime 再 SetDate：F1 的 RTC 把“当天已经过了多少秒”写进计数器，日期由 HAL 记在软件里；两件事都做完，时间才是完整的。

**读 RTC 的顺序有讲究：** F1 的 HAL 文档建议把 %%HAL_RTC_GetTime()%% 和 %%HAL_RTC_GetDate()%% 成对调用，按“先时间、后日期”的顺序写最稳；GetDate 内部其实还会再调一次 GetTime，所以日期也能跟着更新。只读时间不读日期，你手里的日期字段就不会更新。网上常见的“读时间会锁住影子寄存器、不读日期时间就不走了”，说的是 F4 等带硬件日历的系列，F1 没有那套影子寄存器，机制不同；但“成对读”这个习惯依然建议保留。

**F1 的日期要注意保存：** ST 的 F1 HAL 手册把这条明确列为限制：日期存在 SRAM 里，进 STOP 或 STANDBY 后日期会丢，建议进低功耗前把日期存进备份寄存器，唤醒后再恢复。这里有个容易忽略的细节：STOP 模式其实会保持 SRAM，按硬件特性日期本应还在；但 HAL 手册把 STOP 和 STANDBY 一起列为会丢，而 STANDBY 确实会清掉 SRAM，项目里这两种模式又常常一起用。稳妥做法就一条：进低功耗前把日期写进备份寄存器，唤醒后先读回来恢复，再继续走时。时间还好，秒计数器在备份域里，有 VBAT 就不会丢；丢的是年月日。如果你的设备睡觉或断电后日期跳回 2000 年 1 月 1 日，先查这里。

**LSE 不起振** 是 RTC 最常见的问题：晶振选型、负载电容、焊接、PCB 布局都会影响。可以用示波器看 OSC32 引脚，或读取 RCC 的 LSE ready 标志。更具体一点：在调试器里看 RCC_BDCR 的 LSERDY 位有没有变成 1；CubeMX 生成的时钟配置里如果 LSE 起振失败，HAL_RCC_OscConfig() 会返回 HAL_TIMEOUT，可以在那里打个断点。LSE 起不来时，先怀疑晶振、电容和焊接，再怀疑代码。

> [!WARNING] 先确认 VBAT 和 LSE
> RTC 调不通，八成不是 HAL 函数写错了，而是 LSE 没起振或者 VBAT 没接。先看 RCC_BDCR 的 LSERDY，再看 VBAT 电压，最后才去看 SetTime/GetTime 的调用顺序。
`
        },
        {
          id: 'low-power',
          title: '低功耗：让芯片学会睡觉',
          body: md`
先看三种“睡觉”方式，从浅到深：打盹（Sleep）、关灯睡（STOP）、拔掉电源睡（STANDBY）。

- **Sleep（睡眠）**：CPU 停下，外设照常工作，任何中断都能把它叫醒；醒来从原地继续执行。省得不多，因为外设还在耗电。适合“等一个很快会来的事件”，比如等串口收完一帧。
- **STOP（停止）**：CPU 停、大部分外设时钟关掉，SRAM 和寄存器保持；只能被 EXTI 线（外部中断线、RTC 闹钟等）叫醒。醒来后时钟会退回内部 HSI，需要重新配置；程序从睡下的那一行继续。适合“等几毫秒到几分钟/小时”。
- **STANDBY（待机）**：CPU、外设、SRAM 全停或丢失，只剩备份域和唤醒电路；唤醒相当于一次复位，程序从头开始。功耗最低，适合“几天甚至几个月才醒一次”的场合。

F103 支持多种低功耗模式，常用的是 **Sleep、STOP、STANDBY**：

| 模式 | CPU | 外设时钟 | RAM/寄存器 | 唤醒源 | 功耗 |
| --- | --- | --- | --- | --- | --- |
| Sleep | 停止 | 运行 | 保持 | 任意中断 | 较高 |
| STOP | 停止 | 大部分关闭 | 保持 | EXTI 线（含 RTC 闹钟） | 低 |
| STANDBY | 停止 | 关闭 | RAM 丢失，备份域保持 | WKUP 引脚、RTC、IWDG 复位 | 最低 |

**举个例子算算能省多少。** 一块 2000mAh 的电池，如果设备一直全速运行、平均电流 10mA，理论上只能撑 2000 ÷ 10 = 200 小时，约 8 天。如果改成每秒醒 10ms、其余时间在 STOP 里（STOP 电流按 20μA 算），平均电流约 1% × 10mA + 99% × 0.02mA ≈ 0.12mA，同样的电池理论上能撑 2000 ÷ 0.12 ≈ 16667 小时，约 1.9 年。实际会被电池自放电、传感器、指示灯、漏电拉低一些，但量级差距已经很明显：低功耗的关键是“让芯片大部分时间别干活”，而不是让干活时更省。

**进入 STOP：**

~~~c
HAL_SuspendTick();                    // 暂停 SysTick，避免频繁唤醒
HAL_PWR_EnterSTOPMode(PWR_LOWPOWERREGULATOR_ON, PWR_STOPENTRY_WFI);
SystemClock_Config();                 // 唤醒后重新配置时钟
HAL_ResumeTick();
~~~

逐行说：

- %%HAL_SuspendTick()%%：SysTick 是 HAL 的 1ms 心跳，%%HAL_Delay()%% 和 %%HAL_GetTick()%% 都靠它。不暂停的话，每 1ms 就有一个 SysTick 中断把 CPU 从 STOP 里叫醒，省电全白费。
- %%HAL_PWR_EnterSTOPMode(...)%%：第一个参数选低压稳压器（PWR_LOWPOWERREGULATOR_ON），比主稳压器更省电，代价是唤醒稳定时间稍长；第二个参数 %%PWR_STOPENTRY_WFI%% 表示用 WFI 指令进入，也就是“睡到有中断来”。函数进去后 CPU 停在这一行，直到被唤醒才返回。
- **%%SystemClock_Config()%%：唤醒后时钟可能回到 HSI**，必须重新配置系统时钟，否则串口、定时器全部变慢。这是 STOP 模式最常见的坑。F103 的 HSI 是 8MHz，而你的工程通常按 72MHz 配波特率和定时器；不重配的话，串口波特率会差 9 倍，打出来全是乱码，定时器也会慢 9 倍。
- %%HAL_ResumeTick()%%：恢复 1ms 心跳，不然 HAL_Delay 和 HAL_GetTick 都不会再走。

**唤醒后时钟可能回到 HSI**，必须重新配置系统时钟，否则串口、定时器全部变慢。很多人的现象是“进 STOP 前串口好好的，被闹钟叫醒后串口突然乱码，定时任务也全慢了”，八成就是漏了 SystemClock_Config()。

**进入 STANDBY：**

~~~c
HAL_PWR_EnableWakeUpPin(PWR_WAKEUP_PIN1);
__HAL_PWR_CLEAR_FLAG(PWR_FLAG_WU);
HAL_PWR_EnterSTANDBYMode();
~~~

- %%HAL_PWR_EnableWakeUpPin(PWR_WAKEUP_PIN1)%%：打开 WKUP 引脚作为唤醒源；F103 上就是 PA0，检测到上升沿就唤醒。所以平时让 PA0 保持低电平，按键按下拉高就醒了。
- %%__HAL_PWR_CLEAR_FLAG(PWR_FLAG_WU)%%：先清掉旧的唤醒标志，免得醒来时误判“刚才是谁叫醒我的”。
- %%HAL_PWR_EnterSTANDBYMode()%%：真正进入待机；CPU 停在这里，直到被唤醒。醒来后芯片复位，程序从 main 开头重新跑，不会回到这一行后面。

**STANDBY 唤醒相当于一次复位，程序从头开始执行。需要判断唤醒原因，决定是否恢复状态。RAM 内容丢失，重要数据要存备份寄存器或 Flash。** 怎么判断？开机时读 PWR_CSR 的 SBF 待机标志（HAL 里是 %%__HAL_PWR_GET_FLAG(PWR_FLAG_SB)%%），看到它就知道这次开机是从 STANDBY 醒来的，读完记得清掉。也可以配合备份寄存器更稳：进睡之前往 %%RTC_BKP_DR1%% 写一个约定的魔数（比如 0x5A5A），开机先读它，读到同样的魔数才认为“上次是待机唤醒，不是第一次上电”。备份寄存器只有 20 字节，别拿来存大数组。

STANDBY 的唤醒源里有 IWDG 复位：看门狗复位本身也能把芯片从待机里唤醒。所以待机场景下如果看门狗一直开着，要么按计划喂狗，要么接受它到期复位叫醒芯片。

**低功耗设计原则：**

- 关闭不用的外设时钟；
- 把未使用引脚配置为模拟输入或确定电平，避免浮空漏电；
- 降低主频和电压（F103 不支持动态调压，但可以降频）；
- 用 RTC 周期唤醒，而不是一直运行；
- 测量实际电流，不要只看数据手册。

一条条解释：

- **关外设时钟**：外设时钟就像外设的“电门”，门一关它就不耗动态功耗；CubeMX 里没启用的外设一般不会开时钟，手动开过的记得关。
- **未用引脚别悬空**：浮空的输入引脚像没关紧的水龙头，电压停在高低之间，输入电路可能同时微微导通，白白漏电。配成模拟输入，或者用内部上拉/下拉把它固定到一个电平。
- **降频**：动态功耗大致和频率成正比、和电压平方成正比。F103 不能动态调压，但可以把主频降下来；降频后外设时序、串口波特率都要跟着重算。
- **用 RTC 周期唤醒**：与其一直运行，不如睡一会儿、醒一下、再睡；醒的时间越短、次数越少，平均电流越小。F1 上用 RTC 闹钟从 STOP 唤醒时，每次醒来记得把下一次闹钟设好（闹钟只响一次）。
- **量实际电流**：数据手册是“芯片本身”的数字，板子上还有 LED、传感器、上拉电阻、稳压器静态电流，这些加起来往往比芯片还大。用万用表串在电源回路里测，别只看理论值。

> [!WARNING] 调试器会影响低功耗
> 连接调试器时，芯片可能无法进入深睡，或功耗测量不准。测电流时断开调试器，用独立电源。
> 调试器连着时，SWD 引脚上的上拉、调试模块本身、以及调试器给板子的供电都会影响读数；板上如果有电源指示灯，也先算清楚它自己吃多少。测出来的数比手册大很多，先别怀疑芯片，先怀疑测量方法。

**一个真实的翻车场景：醒来后忘了重配时钟。** 设备平时在 72MHz 下跑，定时器 1ms 中断一次，串口 115200 打印。为了省电，主循环里每秒进一次 STOP，用 RTC 闹钟唤醒。刚上电时串口打印正常；进入 STOP 再醒来后，串口开始出乱码，定时器任务也像慢动作。原因就是唤醒后系统时钟回到了 8MHz 的 HSI，而波特率和定时器寄存器还按 72MHz 的假设在跑。修法：把 %%SystemClock_Config()%% 放在 %%HAL_PWR_EnterSTOPMode()%% 返回之后、任何依赖时钟的初始化或串口打印之前；同时别忘了 %%HAL_ResumeTick()%%。
`
        }
      ],
      functions: [
        {
          name: 'HAL_IWDG_Init',
          signature: 'HAL_StatusTypeDef HAL_IWDG_Init(IWDG_HandleTypeDef *hiwdg)',
          brief: '初始化并启动独立看门狗。',
          detail: '配置预分频和重装载值，启动后计数器立刻开始往下数。CubeMX 生成 MX_IWDG_Init()，你在 main 开头调用它。超时时间由 4 × 2^PR 和 RL + 1 决定，启动前先按公式对一对。',
          note: '启动后通常无法通过软件停止，只能复位芯片；调试阶段要么先不调它，要么用 DBGMCU 冻结。'
        },
        {
          name: 'HAL_IWDG_Refresh',
          signature: 'HAL_StatusTypeDef HAL_IWDG_Refresh(IWDG_HandleTypeDef *hiwdg)',
          brief: '喂狗，把倒计时重新装满。',
          detail: '必须在超时前调用，而且最好只在所有关键任务都正常时才调用。它代表“我检查过了，系统是健康的”，不是“主循环还活着”。',
          note: '在定时器中断里无条件喂狗会掩盖主循环卡死；喂狗周期要留足余量，因为 LSI 实际可能在 30～60kHz 之间浮动。'
        },
        {
          name: 'HAL_RTC_SetTime',
          signature: 'HAL_StatusTypeDef HAL_RTC_SetTime(RTC_HandleTypeDef *hrtc, RTC_TimeTypeDef *sTime, uint32_t Format)',
          brief: '设置 RTC 时间。',
          detail: 'Format 可选 RTC_FORMAT_BIN 或 RTC_FORMAT_BCD；新手用 BIN，填 12 就是 12。F1 的 RTC 把“当天过了多少秒”写进计数器，日期由 HAL 在软件里维护，所以通常还要再调用 HAL_RTC_SetDate() 把年月日补上。',
          note: '设置和读取最好用同一种格式；WeekDay 填了也会被 HAL 按年月日重新算；F1 的日期存在 SRAM 里，进 STOP/STANDBY 前要另外保存。'
        },
        {
          name: 'HAL_RTC_GetTime',
          signature: 'HAL_StatusTypeDef HAL_RTC_GetTime(RTC_HandleTypeDef *hrtc, RTC_TimeTypeDef *sTime, uint32_t Format)',
          brief: '读取 RTC 时间。',
          detail: 'F1 的 RTC 硬件只有秒计数器，HAL 负责换算成时、分、秒，跨天后在软件里更新日期。按 HAL 文档的建议，读时间后接着调 HAL_RTC_GetDate()，成对使用。',
          note: '建议成对调用 GetTime + GetDate；GetDate 内部会再调一次 GetTime，顺序按先时间后日期最稳。只读时间不读日期，日期字段不会更新。'
        },
        {
          name: 'HAL_PWR_EnterSTOPMode',
          signature: 'void HAL_PWR_EnterSTOPMode(uint32_t Regulator, uint8_t STOPEntry)',
          brief: '进入 STOP 低功耗模式。',
          detail: 'Regulator 选 PWR_LOWPOWERREGULATOR_ON 更省电；STOPEntry 用 PWR_STOPENTRY_WFI（等中断）或 PWR_STOPENTRY_WFE（等事件）。函数在唤醒后才返回，唤醒后系统时钟可能切回 HSI，需要重新配置。',
          note: '进入前暂停 SysTick，唤醒后恢复，并重新调用 SystemClock_Config()；否则串口会乱码、定时器会变慢。'
        },
        {
          name: 'HAL_PWR_EnterSTANDBYMode',
          signature: 'void HAL_PWR_EnterSTANDBYMode(void)',
          brief: '进入 STANDBY 模式。',
          detail: 'RAM 和大部分寄存器丢失，唤醒相当于复位，程序从 main 重新开始。进入前保存必要数据到备份寄存器或 Flash，并配好唤醒源（WKUP 引脚或 RTC 闹钟）。',
          note: '醒来后先判断唤醒原因（PWR_CSR 的 SBF 标志、备份寄存器里的魔数），再决定恢复哪些状态；备份寄存器只有 20 字节。'
        }
      ],
      pitfalls: [
        { title: '在中断里无条件喂狗', text: '定时器照常来，主循环死了也能喂狗，看门狗就失去意义。要让所有关键任务都确认正常后再喂，别把喂狗放在 ISR 里图省事。' },
        { title: '看门狗超时太短', text: '正常任务偶尔耗时较长时会误复位；而且 LSI 实际可能在 30～60kHz，按 1s 配出来可能是 0.67～1.33s。留足余量，同时确保超时小于产品能接受的最坏恢复时间。' },
        { title: 'STOP 唤醒后不重配时钟', text: '唤醒后默认时钟可能变成 8MHz 的 HSI，串口乱码、定时器慢 9 倍。在 EnterSTOPMode 返回后立刻调用 SystemClock_Config()，再恢复 SysTick 和后续逻辑。' },
        { title: 'STANDBY 后以为变量还在', text: 'RAM 内容丢失，全局变量重置，程序相当于重新上电。重要状态存备份寄存器或 Flash；醒来后靠 SBF 标志或备份寄存器里的魔数判断是什么唤醒的。' },
        { title: 'RTC 只读时间不读日期', text: 'F1 的日期由 HAL 在软件里维护并存放在 SRAM，读完时间后要再调一次 GetDate，才能把最新日期取到 sDate 里；只读时间不读日期，你手里的 sDate 不会更新。另外进 STOP/STANDBY 前要把日期存进备份寄存器，否则日期会丢。' },
        { title: 'LSE 晶振不起振', text: '32.768kHz 晶振对负载电容、焊接和布局敏感。先在调试器里看 RCC_BDCR 的 LSERDY 是否为 1，再用示波器看 OSC32 引脚；起振失败时 HAL_RCC_OscConfig() 会返回 HAL_TIMEOUT。' }
      ],
      quiz: [
        {
          q: '看门狗最合理的喂狗策略是？',
          options: ['所有关键任务都正常完成后才喂', '在定时器中断里固定每秒喂一次', '在主循环开头无条件喂', '只要程序在跑就一直喂'],
          answer: 0,
          explanation: '喂狗代表“我检查过了，系统是健康的”。所以要让关键任务各自报告状态，全部正常才刷新看门狗。在定时器中断里固定喂、在主循环开头无条件喂，都会让主循环或某个任务卡死时照样被刷新；如果怕偶尔一次失败就复位，可以允许连续失败几次再放弃，但前提是失败要被看见。'
        },
        {
          q: '从 STOP 模式唤醒后，通常需要做什么？',
          options: ['重新配置系统时钟', '立刻进入 STANDBY', '清空所有 RAM', '关闭 RTC'],
          answer: 0,
          explanation: 'STOP 唤醒后系统时钟会回到 HSI（F1 上是 8MHz），而外设和定时器往往按 72MHz 配置的；不重新调用 SystemClock_Config()，串口波特率会差 9 倍、定时器也慢 9 倍。同时别忘了 HAL_ResumeTick() 把 1ms 心跳恢复，否则 HAL_Delay 和 HAL_GetTick 都不会正常工作。'
        }
      ],
      lab: { template: 'timer-tick', title: '给系统加一个心跳', desc: '用定时器中断模拟系统健康检查，理解“喂狗”背后的设计思想。' }
    },
    {
      id: 'modular-debug',
      chapter: 'system',
      order: 3,
      title: '模块化编程与调试',
      subtitle: '能跑起来只是开始，搭好积木、学会破案才算入门',
      lead: '当项目从“点亮一个 LED”变成“按键、屏幕、传感器、串口、电机一起跑”，把所有代码塞进 main.c 会迅速失控：改一个引脚要翻遍全文，一个 bug 拖垮所有功能，想复用一段代码都拆不出来。你可以把模块化想成搭积木、把调试想成破案：前者帮你把项目搭得稳，后者帮你在出问题时找到线索。这一课就讲这两件事，让你的项目从“能跑”走到“能维护、能查错”。',
      difficulty: '进阶',
      duration: 70,
      tags: ['模块化', '状态机', '调试', 'HardFault'],
      objectives: [
        '按硬件/驱动/应用分层组织工程，知道每层该放什么',
        '设计清晰的模块接口，分清 .h 暴露什么、.c 隐藏什么，避开循环包含',
        '用状态机加 HAL_GetTick 替代阻塞式流程',
        '掌握 HardFault 排查步骤，以及断点、串口日志、逻辑分析仪等调试手段'
      ],
      sections: [
        {
          id: 'layers',
          title: '分层：别把整个项目塞进 main.c',
          body: md`
刚开始写项目时，把 LED、按键、串口全写在 main.c 的 while(1) 里，能跑，甚至挺有成就感。可当项目长到“按键控制 LED、串口收命令、屏幕显示、传感器采样、电机调速”全挤在一个文件里，麻烦就来了：改一个引脚要全文搜索；一个函数改坏了，整个项目跟着遭殃；想把按键代码搬到另一个项目，发现它和 LED、串口缠在一起，拆都拆不出来。

打个比方，模块化就是搭积木：每块积木只做一件事，形状清楚、接口固定，想换哪块换哪块，不会牵一发动全身。分层则是规定好哪块积木可以叠在哪块上面。

推荐的项目结构：

~~~text
Core/
  Inc/  main.h
  Src/  main.c  stm32f1xx_it.c
Drivers/
  LED/  led.c led.h
  KEY/  key.c key.h
  UART/ uart_app.c uart_app.h
  OLED/ oled.c oled.h
App/
  app.c app.h
~~~

**分层原则：**

- **Core**：HAL 初始化、时钟、中断入口，尽量少放业务。
- **Drivers**：封装具体硬件，如 LED、按键、OLED、传感器。对外提供简洁接口，隐藏 GPIO 引脚和寄存器细节。
- **App**：业务逻辑，调用驱动接口，不直接操作 HAL。
- **Middlewares**：协议栈、文件系统、RTOS。

:::html
<div class="flow-diagram">
  <span class="flow-node hl">App 应用逻辑</span><span class="flow-arrow">→ 调用 →</span>
  <span class="flow-node">Drivers 驱动接口</span><span class="flow-arrow">→</span>
  <span class="flow-node">HAL 库</span><span class="flow-arrow">→</span>
  <span class="flow-node">硬件</span>
</div>
<p class="diagram-caption">上层依赖下层，不要让驱动反过来调用 App</p>
:::

每一层大概长这样，记住“调用只能往下走”：

| 层 | 它负责什么 | 不该做什么 |
| --- | --- | --- |
| Core | 初始化、时钟、中断入口 | 写业务判断、堆功能 |
| Drivers | 把引脚、寄存器包成好用的函数 | 决定业务规则 |
| App | 业务逻辑、状态流转、模块协调 | 直接操作寄存器或 HAL |
| Middlewares | 协议栈、文件系统、RTOS | 依赖某个具体引脚 |

**为什么不让 App 直接调 HAL？** 因为一旦换引脚、换屏幕型号、换 MCU，所有业务代码都要改。驱动层把变化隔离起来。举个例子：你的 App 里写的是“短按按键就翻转 LED”，对应代码可能是 %%if (Key_GetEvent() == KEY_SHORT) Led_Toggle(LED_RUN);%%。它不知道 LED 接在 PC13 还是 PB12，也不知道按键是上拉还是下拉；哪天你把 LED 挪到 PB12，只改 led.c 里的两行宏定义，App 一行都不用动。要是 App 里到处是 %%HAL_GPIO_WritePin(GPIOC, GPIO_PIN_13, ...)%% 和读取按键的 HAL 调用，换一次硬件就得全文搜索替换，漏一个就出怪事。

**一个模块一个职责。** LED 模块只负责灯的开关/亮度；KEY 模块只负责按键扫描和事件；UART 模块只负责收发和缓冲；屏幕模块只负责显示。不要把电机控制和屏幕刷新塞进同一个文件。接着上面的例子：按键模块不负责点灯，它只回答“这次按的是短按还是长按”；灯模块不关心谁让它亮，它只负责把灯点亮。中间由 App 把“按键事件”翻译成“灯的动作”。这样调灯的逻辑、按键的消抖逻辑可以分开测试，也能单独复用。

Core 层也别变成第二个杂物间：main.c 最好只做“初始化 → 启动系统节拍 → 主循环轮询任务”几件事，中断入口只置标志或搬数据，别在里面写延时和业务。需要定时做的事，交给 App 里的任务函数或状态机。

> [!TIP] 判断模块切得好不好
> 问自己一个问题：如果要把这个模块搬到另一个项目，我需要改多少地方？需要改得越少，切得越干净。如果搬走一个 LED 模块还得把 main.c 和按键代码一起带走，说明它们缠得太紧了。
`
        },
        {
          id: 'interface',
          title: '头文件和源文件：菜单和后厨',
          body: md`
你可以把一个模块想成一家小饭馆：.h 头文件是门口贴的菜单，.c 源文件是后厨。顾客（别的模块）只看菜单点菜，不需要知道后厨锅放哪、火开多大。C 语言里，每个 .c 文件各自编译成目标文件，再由链接器拼在一起；.h 的作用，就是让别的 .c 在编译时知道“这个模块有哪些函数、这些函数长什么样、有哪些类型和宏”。%%#include "led.h"%% 就相当于“把这份菜单拿过来看一眼”。

以一个 LED 模块为例：

~~~c title="Drivers/LED/led.h"
#ifndef LED_H
#define LED_H

#include "main.h"

typedef enum {
  LED_RUN = 0,
  LED_ERR
} LedId_t;

void Led_Init(void);
void Led_On(LedId_t id);
void Led_Off(LedId_t id);
void Led_Toggle(LedId_t id);

#endif
~~~

~~~c title="Drivers/LED/led.c"
#include "led.h"

#define LED_RUN_PORT GPIOC
#define LED_RUN_PIN  GPIO_PIN_13

static void Led_Write(LedId_t id, GPIO_PinState state)
{
  switch (id)
  {
    case LED_RUN:
      HAL_GPIO_WritePin(LED_RUN_PORT, LED_RUN_PIN, state);
      break;
    default:
      break;
  }
}

void Led_On(LedId_t id)  { Led_Write(id, GPIO_PIN_RESET); }  // 低电平点亮
void Led_Off(LedId_t id) { Led_Write(id, GPIO_PIN_SET); }
void Led_Toggle(LedId_t id) { /* ... */ }
~~~

先看头文件：

- **保护宏**：%%#ifndef LED_H%%、%%#define LED_H%%、结尾 %%#endif%% 三件套叫“头文件保护宏”。同一个 .h 可能被多个 .c 包含，也可能被间接包含两次；第一次包含时 LED_H 被定义，第二次进来发现已经定义，整段就跳过，避免同一个类型、同一批声明重复出现导致的编译错误。少了它，遇到“redefinition”或“repeated typedef”时别奇怪。
- **%%#include "main.h"%%**：这个头文件里用到了 %%GPIO_PinState%%、%%GPIO_TypeDef%% 这些 HAL 类型，得先把 main.h 拿进来。双引号表示优先在当前工程目录里找，尖括号一般用于编译器或系统的 include 路径。
- **%%typedef enum%%**：给灯的编号起名字。调用者写 %%LED_RUN%% 比写 0 好懂；以后加一个 %%LED_ERR%%，只改这里。
- **函数声明**：%%void Led_On(LedId_t id);%% 只是告诉编译器“有这么个函数，参数和返回值长这样”，真正的函数体在 .c 里。头文件只放声明、类型和宏，不放函数体，也不放变量定义。

再看源文件：

- **引脚宏**：%%LED_RUN_PORT%%、%%LED_RUN_PIN%% 把“灯接在哪”收在 .c 里。换引脚只改两行，业务层无感。
- **%%static%% 辅助函数**：%%Led_Write%% 前面加了 %%static%%，意思是“只在这个 .c 文件里可见”。别的模块不需要知道灯到底怎么写电平，也调用不到它；同时不同模块里叫同样名字的 static 函数不会冲突。
- **低电平点亮**：注释里写了“低电平点亮”，因为 Blue Pill 上的 LED 一端接 3.3V、一端接 PC13，引脚输出低电平才有电流流过 LED。写驱动的人要在这里把这件事消化掉，让上层只写 On/Off，不用记“低电平才亮”。
- **%%Led_Toggle%% 的省略号**：实际实现就是读一下当前输出电平再取反，可以用 HAL_GPIO_TogglePin()；这里留空是为了把注意力放在接口和分层上。

**规范要点：**

- 头文件使用保护宏，防止重复包含。
- 对外函数前缀统一，例如 %%Led_%%，一眼看出归属。
- 内部辅助函数用 %%static%% 隐藏。
- 不在头文件里定义变量；需要共享时用 %%extern%% 声明 + .c 定义。
- 不包含无关头文件，减少编译依赖。
- 引脚/端口宏放在 .c 或单独配置文件中，不散落在业务层。

变量这件事展开说。%%extern%% 是“声明”：告诉编译器有这么个变量，它定义在别的地方，先别分配内存；.c 里不带 extern 的那一句才是“定义”，真正分配内存。写法是：

~~~c
/* led.h */
extern uint8_t g_led_brightness;   // 声明：有这么一个变量，定义在别处

/* led.c */
uint8_t g_led_brightness = 0;      // 定义：真正分配内存、赋初值
~~~

如果直接把 %%uint8_t g_led_brightness = 0;%% 写进 led.h，那么每个包含 led.h 的 .c 都会定义一遍，链接时会报“multiple definition of g_led_brightness”。只在本模块内部用的变量，更推荐在 .c 里加 %%static%%，连 extern 都不需要，外部也看不到。只包含真正需要的头文件，还能减少“改一个头文件、半个工程重编译”的麻烦，也降低循环包含的概率。

**初始化归属要明确：** LED 的 GPIO 是由 CubeMX 初始化，还是模块自己 %%Led_Init%% 初始化？两种都可以，但必须在文档里写清楚，避免重复初始化或漏初始化。举个例子：CubeMX 的 MX_GPIO_Init() 已经把 PC13 配成推挽输出，你又在 Led_Init() 里按“上电默认”再配一次，功能上可能没事，但两处配置不一致时（比如一个配上拉、一个配下拉）就会出现“代码看着对、行为不对”的情况。选一种做法，写进 README，并在 Led_Init() 里注释清楚。

**循环包含：模块互相依赖会怎样。** 这是模块化里最容易踩的坑之一。假设 key 模块和 led 模块互相需要对方的类型：

~~~c
/* key.h */
#include "led.h"           // key 想用 LedId_t
typedef enum { KEY_NONE, KEY_SHORT, KEY_LONG } KeyEvent_t;
void Key_SetIndicator(LedId_t id);

/* led.h */
#include "key.h"           // led 想用 KeyEvent_t
void Led_ShowKeyEvent(KeyEvent_t ev);
~~~

app.c 里第一行写 %%#include "key.h"%% 时，编译过程是这样一步步出错的：

1. 碰到 key.h，KEY_H 还没定义，于是定义 KEY_H，开始读 key.h。
2. 第一行 %%#include "led.h"%%，进入 led.h；LED_H 没定义，定义 LED_H，开始读 led.h。
3. led.h 第一行 %%#include "key.h"%%：KEY_H 已经定义了，保护宏让整段 key.h 被跳过。
4. led.h 继续往下读，遇到 %%KeyEvent_t%%——可 key.h 才读到最上面，这个类型还没声明。编译器直接报错：unknown type name KeyEvent_t。

如果头文件没写保护宏，情况更糟：key.h 包含 led.h，led.h 又包含 key.h，来回展开，最后报 include 嵌套过深。即使类型碰巧在包含前就定义好了，这种“谁先包含谁”的顺序依赖也极其脆弱，改一行 include 就可能换一个编译错误。

怎么破？三个办法：

- **把共享类型抽出去**：新建 %%common_types.h%%（或 %%app_types.h%%），把 %%LedId_t%%、%%KeyEvent_t%% 这类跨模块的类型放进去，key.h 和 led.h 都只包含它。这是最常用的解法。
- **让依赖单向**：按键模块不需要知道灯的存在，它只返回事件；由 App 读事件、调灯的接口。这样 key.h 不包含 led.h，环就断了。
- **前向声明**：如果双方只在函数参数里用指针，而且类型是结构体/联合体，可以只写 %%struct KeyEvent;%% 或 %%typedef struct KeyEvent KeyEvent_t;%% 这样的前向声明，不必包含对方的完整头文件；但结构体字段访问仍然需要完整定义。注意 C 语言不能前向声明枚举：上面例子里 %%KeyEvent_t%% 是枚举，只能把它抽到公共头文件，或者改用 %%int%% 传值。新手阶段优先用前两种。

记住一条纪律：**模块依赖要往一个方向走，尽量成树、不要成环；同层模块之间不要互相调用，需要协作就让上层来协调。** 编译报错时先看第一个错误，后面的“unknown type”“conflicting types”往往都是它带出来的。

> [!WARNING] 头文件不是“放什么都行”的地方
> 头文件里只放接口：类型、宏、函数声明、extern 声明。实现、变量定义、内部辅助函数都放 .c。这样改实现不会牵连一堆包含它的文件，别人看头文件也能一眼知道这个模块怎么用。
`
        },
        {
          id: 'state-machine',
          title: '状态机：把“等待”从代码里拿掉',
          body: md`
先看一个熟悉的场景：主循环要读一个“发命令后要等 10ms 才出结果”的传感器，读完还要等 100ms 再读下一次。用 HAL_Delay 写起来很直观，可在这 110ms 里，按键没人扫、串口没人收、灯也不会闪。按键按下去要等 100ms 才有反应，串口发来的命令直接丢了。这就是阻塞式流程的毛病：一个任务在等，所有任务都陪着等。

阻塞式流程：

~~~c
void Sensor_Read(void)
{
  HAL_I2C_Master_Transmit(...);
  HAL_Delay(10);                 // 等传感器转换
  HAL_I2C_Master_Receive(...);
  HAL_Delay(100);                // 等下一次采样
}
~~~

**阻塞**的意思是“我在这儿死等，不让别人用 CPU”；**非阻塞**是“我先记下‘还没好’，下一轮再来看看，这期间别人照常跑”。在单任务主循环里，这种写法会卡住其他所有任务。状态机把它拆成“每一步只做一点”：

~~~c
typedef enum {
  SENSOR_IDLE,
  SENSOR_START,
  SENSOR_WAIT,
  SENSOR_READ,
  SENSOR_DONE
} SensorState_t;

SensorState_t state = SENSOR_IDLE;
uint32_t tick;

void Sensor_Task(void)
{
  switch (state)
  {
    case SENSOR_IDLE:
      if (start_flag) { start_flag = 0; state = SENSOR_START; }
      break;

    case SENSOR_START:
      Sensor_StartConversion();
      tick = HAL_GetTick();
      state = SENSOR_WAIT;
      break;

    case SENSOR_WAIT:
      if (HAL_GetTick() - tick >= 10)
      {
        state = SENSOR_READ;
      }
      break;

    case SENSOR_READ:
      Sensor_ReadResult();
      state = SENSOR_DONE;
      break;

    case SENSOR_DONE:
      // 发布数据、清标志
      state = SENSOR_IDLE;
      break;
  }
}
~~~

这段代码怎么转起来？主循环里每一轮都调用一次 %%Sensor_Task()%%，它每次只做一点点，然后马上返回：

- 在 %%SENSOR_IDLE%%：看有没有开始标志 %%start_flag%%；没有就什么都不做，立刻返回，别的任务照常跑。
- 在 %%SENSOR_START%%：启动一次转换，把当前毫秒数记到 %%tick%%，然后切到等待状态。这一轮结束，不在这里等结果。
- 在 %%SENSOR_WAIT%%：每次被调用都问一句“现在到 10ms 了吗”。没到就返回；到了就切到读取状态。
- 在 %%SENSOR_READ%%：读取结果；在 %%SENSOR_DONE%%：发布数据，回到空闲，准备下一次。

**状态机就像路口的红绿灯**：当前是红灯（状态），时间到了切绿灯（条件满足就切换）；绿灯切黄灯、黄灯切红灯。每个状态只关心“现在该做什么、什么条件切到下一个状态”，不需要在一个地方把所有等待都等完。换个说法：状态机把“等”从代码里拿掉了，换成“下一轮再来看看”。

**%%HAL_GetTick()%% 和无符号回绕。** %%HAL_GetTick()%% 返回开机以来的毫秒数，内部靠 SysTick 每 1ms 加 1。它是 32 位无符号数，约 49.7 天回绕一次（2^32 毫秒 ≈ 49.7 天）。那为什么 %%HAL_GetTick() - tick >= 10%% 不怕回绕？举个例子：假设开始时刻 %%tick = 0xFFFFFFF0%%（快到最大值了），10ms 后现在变成 %%0x00000005%%；按 32 位无符号减法，%%0x00000005 - 0xFFFFFFF0%% 的结果是 %%0x15%% = 21，正好是过去的毫秒数。所以比较时间要写成 %%now - start >= 10%%；要是写成 %%now >= start + 10%%，回绕那一刻就会“永远等不到”或者“立刻超时”。

**优点：** 主循环永远不会被一个传感器卡住，其他任务可以继续执行。每个状态只做短小的工作，容易测试和扩展。

**缺点：** 状态多时复杂度上升。可以用状态表、事件驱动或 RTOS 任务替代。**不要为了状态机而状态机**，简单的一次性初始化仍然可以顺序执行。比如上电时“配时钟、初始化串口、打印一行版本号”，顺序写就很好，不需要硬拆成状态。

**事件队列** 是状态机的好搭档：按键、串口、定时器产生事件，主循环取出事件，分发给对应模块。这样输入和处理解耦。举个例子：按键中断里不直接点灯，只往队列里放一个 %%KEY_SHORT%%；主循环取到事件后，由 App 决定是切灯、切模式还是发串口。中断里做的事越少，系统越不容易丢事件；主循环里处理得慢一点也没关系，只要队列不溢出。

再举个例子，按键消抖也能用状态机：按下时金属片会弹跳 5～20ms，如果每一轮都直接读，你会看到 0、1、0、1 抖成一串。可以设“空闲、等待稳定、已按下”三个状态：读到低电平先进入等待并记下 tick，过 10ms 再读一次，还是低电平才算真的按下；松开同理。这样不用 %%HAL_Delay(10)%%，主循环还能继续干别的。

> [!KEY] 一句话记住
> 状态机不是花架子：它把“原地等”换成“记下时间、下次再看”，让多个任务在一个主循环里轮流推进。
`
        },
        {
          id: 'debug-hardfault',
          title: 'HardFault：程序跑飞后的急诊室',
          body: md`
调试就像破案：程序不会说话，但它会在寄存器、串口输出、引脚电压上留下痕迹。你要做的是保护现场、找线索、还原经过。你可以把 HardFault 想成 Cortex-M 的急诊室：CPU 做了不该做的操作，普通异常兜不住，就统一送到这里。它听起来吓人，但其实是好事——程序在第一时间停下来，而不是继续乱写内存；你只需要读懂它留下的记录。

HardFault 常见原因：

- 空指针/野指针访问非法地址；比如 %%uint8_t *p = NULL; *p = 1;%%，或者一个没初始化的指针恰好指向乱七八糟的地址。注意 F1 上没有 MPU 时，读 0 地址可能会读到中断向量表而不报错（地址 0 在启动时映射到 Flash），写 0 地址才更容易触发故障；所以空指针故障的表现有时很怪。
- 数组越界，踩坏返回地址；比如 %%uint8_t buf[8];%%，循环写成 %%for (i = 0; i <= 8; i++) buf[i] = 0;%%，多写一个字节。
- 栈溢出；局部数组太大（比如 %%uint8_t frame[600];%%）加上调用链超过默认栈；或者递归没有终止条件。
- 访问未对齐数据（某些指令）；“对齐”指地址是数据宽度的整数倍，32 位数据最好放在 4 的倍数地址上。普通 LDR/STR 在 Cortex-M3 上能处理未对齐，但 LDM/STM、LDRD 这类指令碰到未对齐地址会触发用法错误。
- 中断优先级/堆栈配置错误；中断嵌套太深把栈吃光、优先级分组配错，或者在中断里调用了不该调的阻塞函数。
- 函数指针指向错误地址；未初始化或已经损坏的函数指针，调用时跳到不存在的地址。

**定位方法：**

1. 在调试器中暂停，查看 Call Stack 和寄存器。
2. 查看 **SCB->CFSR**（可配置故障状态）、**HFSR**、**MMFAR**、**BFAR**，判断是总线错误、存储器错误还是用法错误。
3. 查看 **LR** 和 **PC**，找到出错地址。
4. 用反汇编/Map 文件定位到函数/行。
5. 检查最近的数组、指针和中断修改。

这几步展开说：

**第 1 步：先别急着“继续运行”。** 一旦继续跑或复位，现场就没了。暂停后先看 Call Stack，知道程序是从哪条路径掉进来的；再看 Registers 窗口里的值。HardFault_Handler 如果只是个空 while(1)，CPU 就停在那个死循环里，调试器一暂停就能看到调用栈。

**第 2 步：读故障寄存器。** 这几个寄存器是破案的关键，先认个脸：

| 寄存器 | 全名 | 看什么 |
| --- | --- | --- |
| SCB->CFSR | Configurable Fault Status Register，可配置故障状态寄存器 | 具体是用法错误、总线错误还是存储器管理错误，以及细分原因 |
| SCB->HFSR | HardFault Status Register，硬故障状态寄存器 | 是直接硬错误，还是由其他故障升级而来（FORCED 位） |
| SCB->MMFAR | MemManage Fault Address Register，存储器管理错误地址寄存器 | 触发存储器管理错误的地址（主要配合 MPU 使用） |
| SCB->BFAR | BusFault Address Register，总线错误地址寄存器 | 触发总线错误的地址，比如访问了不存在的地址 |

CFSR 可以理解成三张报告拼在一起：低 8 位是存储器管理错误，中间 8 位是总线错误，高 16 位是用法错误。很多情况下，只要看到某个地址有效标志（比如 BFARVALID）是 1，再读 BFAR，就能直接拿到出错地址。HFSR 则告诉你这是“直接硬错误”还是“别的故障升级成了 HardFault”。

**第 3 步：看 LR 和 PC。** PC 是程序计数器，指向当前或下一条指令；LR 是链接寄存器，记着返回地址。进 HardFault 时，CPU 已经把现场（R0～R3、R12、LR、PC、xPSR）压到了栈上。LR 里的 EXC_RETURN 值还能告诉你出事时用的是哪个栈：0xFFFFFFF9 表示主栈 MSP，0xFFFFFFFD 表示进程栈 PSP（跑 RTOS 才会用到）。真正出错的 PC 可以从栈帧里取出来，或者直接在调试器的 Call Stack 里点着看。按这个地址去查，往往就能找到是哪条指令或哪次调用出的事。

**第 4 步：反汇编和 Map。** 把出错地址（比如 0x08001A2C）拿去对 .map 文件里的函数地址范围，或打开反汇编窗口，就能知道它落在哪个函数的哪一段，再对上源码行。

**第 5 步：回头看最近改了什么。** HardFault 很少是“今天突然坏了”，多半是最近的改动留下了越界、悬空指针或内存踩踏。先看最近改过的数组下标、指针运算、memcpy 长度、中断里访问的全局变量。

**最小 HardFault 处理函数：**

~~~c
void HardFault_Handler(void)
{
  __disable_irq();
  while (1)
  {
    // 在这里打断点，查看 SCB->CFSR、HFSR、MMFAR、BFAR
  }
}
~~~

**进阶一点：先把现场存下来。** 调试器连接不稳定时，可以在处理函数里先把几个故障寄存器抄到全局变量里，再停住：

~~~c
volatile uint32_t fault_cfsr;
volatile uint32_t fault_hfsr;
volatile uint32_t fault_mmfar;
volatile uint32_t fault_bfar;

void HardFault_Handler(void)
{
  fault_cfsr  = SCB->CFSR;
  fault_hfsr  = SCB->HFSR;
  fault_mmfar = SCB->MMFAR;
  fault_bfar  = SCB->BFAR;
  __disable_irq();
  while (1)
  {
    // 在这里打断点，查看上面的变量和故障寄存器
  }
}
~~~

**破案示范。** 一块板子三天都没事，某天开始偶尔死机：串口突然没输出，LED 不再闪，但电源灯还亮。排查过程：

- 在 HardFault_Handler 打断点，命中，说明确实是硬件异常，不是单纯卡在某个 while 循环。
- 看 CFSR，发现是总线错误；BFAR 里是一个既不属于 Flash 也不属于 RAM 的奇怪地址。
- 看 Call Stack，最后正常的一段调用是从 %%Key_Scan()%% 返回时跑飞的，怀疑栈上的返回地址被踩了。
- 回头检查 Key_Scan()，发现最近为了“多存几个按键历史”，把 %%uint8_t history[8]%% 的循环条件从 %%i < 8%% 改成了 %%i <= 8%%，多写的一个字节正好落在栈上。
- 改回 %%i < 8%%，再跑三天，不再死机。

**栈溢出检查：** 在链接脚本/启动文件中找到栈顶，在调试器里查看栈区域是否被写穿。也可以在启动时用魔数填充栈空间，运行一段时间后检查剩余量。具体一点：F103 启动文件里 Stack_Size 常见默认值是 0x400（1KB），Heap_Size 是 0x200（512 字节），整颗芯片只有 20KB RAM，栈空间并不宽裕。栈通常从高地址往低地址长；上电时把整块栈区填成 0xA5A5A5A5，跑一段时间后停下来，从栈底往上数连续多少个字节还是 0xA5，剩下的就是还没用到的余量。余量小于一两百字节，就该警惕了。

**不要忽略编译器警告。** 指针类型不匹配、隐式声明、未初始化变量，很多 HardFault 的种子早就埋在警告里。比如指针类型不匹配的强制转换、未初始化的变量被拿去做数组下标、函数少写了 return 却用了返回值——把警告当错误看，比事后查 HardFault 轻松得多。
`
        },
        {
          id: 'debug-tools',
          title: '调试 = 破案：断点、打印和波形',
          body: md`
调试就是在破案：程序不会说话，但它会在寄存器、串口、引脚电压上留下痕迹。断点像让时间暂停，单步像一帧一帧看录像；串口打印是你给现场装的监控，逻辑分析仪是慢动作回放。先学会用哪件工具，比盲目改代码重要得多。

**先认识两件最常用的工具：**

- **断点（Breakpoint）**：在某一行代码上贴一个“到此暂停”的标记，CPU 跑到这里就停下，你可以看变量、寄存器、内存，再让它继续。调试器（比如 ST-Link 加 IDE 里的调试会话）通过 SWD 两根线（SWDIO、SWCLK）连到芯片，像给芯片接了一根“体检线”，能暂停 CPU、读写内存、看外设寄存器。
- **单步（Step）**：一次只走一行。Step Into 会钻进函数里，Step Over 把函数当一步走完，Step Out 从当前函数跑回调用处。停在可疑行再单步，能亲眼看到变量在哪一步变了值。

用断点有个前提：别在实时性很强的地方随便停。CPU 被暂停时，串口数据可能已经溢出，看门狗可能把你复位，高频中断里打断点会让你永远停在那条中断里。看门狗和调试器的关系，回到看门狗那一课。

**优先级从高到低：**

1. **调试器断点 + 变量观察**：最直接。看外设寄存器、调用栈、内存。
2. **串口日志**：适合不能打断点的实时场景。注意不要在高频中断里打印。
3. **GPIO + 示波器/逻辑分析仪**：测量时序、判断中断频率、看 PWM/通信波形。
4. **LED 心跳**：程序是否在跑、卡在哪个阶段。
5. **IDE 外设寄存器视图**：检查时钟、GPIO 模式、USART 状态、DMA 计数。
6. **Map 文件 / 反汇编**：定位 Flash/RAM 占用、HardFault 地址。

每一条展开一点：

- **断点 + 变量观察**：Watch 窗口加变量；Call Stack 看调用链；外设寄存器视图看 USART 的 SR/DR、DMA 的 CNDTR。能停住看的，优先停住看。
- **串口日志**：适合不能暂停的实时场景。但打印本身很慢：一次打印 20 个字符，115200 波特率下约 20 × 86.8μs ≈ 1.7ms；如果中断每 1ms 来一次，你在中断里打印，等于让中断执行 1.7ms，后面全乱。正确做法是中断里只往环形缓冲里塞数据，主循环再慢慢打印。
- **GPIO + 示波器/逻辑分析仪**：在中断入口翻转一个 GPIO，用逻辑分析仪量两次翻转的间隔：如果是 1ms，说明中断确实按 1kHz 来；如果量到的是 2ms，就说明配置或时钟不对。示波器看电压随时间的变化，逻辑分析仪看多路 0/1 的时序，并按协议解码（UART、I2C、SPI）。
- **LED 心跳**：LED 不闪，说明程序根本没跑到主循环，可能卡在时钟初始化、HardFault 或死循环；慢闪可以当“我还活着”；快闪可以表示某个阶段。用闪烁频率编码状态，比盯着猜强。
- **外设寄存器视图**：IDE 里一般叫 System Viewer 或 SFR 视图。时钟有没有开（看 RCC）、GPIO 模式对不对、USART 的 TE/RE 有没有置、DMA 的 CNDTR 有没有在减，都能直接看到。
- **Map 文件 / 反汇编**：Map 文件是链接器给的“账本”，记录 Flash/RAM 各占多少、每个函数和变量放在哪个地址；HardFault 时把 PC 地址拿去对，就能定位到函数。反汇编则能把地址还原成指令，配合调试信息能对到源码行。

**常见故障表：**

| 现象 | 常见原因 |
| --- | --- |
| 下载器识别不到芯片 | 供电、SWD 线序、BOOT0、读保护、芯片休眠 |
| 程序不运行 | 没下载成功、BOOT 配置、卡在时钟初始化、HardFault |
| 串口乱码 | 波特率/时钟错、TX/RX 接反、没共地、编码不对 |
| 定时器不中断 | 没 Start_IT、NVIC 没开、时钟错、优先级全 0 |
| PWM 无输出 | 没 Start、引脚没复用、ARR/CCR 为 0、通道错 |
| ADC 读数跳动 | 参考电压噪声、采样时间短、输入阻抗高、地线干扰 |
| I2C 超时 | 地址错、没上拉、总线死锁、电源问题 |
| 程序偶尔跑飞 | 栈溢出、数组越界、指针错误、中断竞争 |
| 看门狗反复复位 | 超时太短、任务耗时超标、喂狗条件永远不满足、调试时没有冻结看门狗 |
| RTC 不走或走时不准 | LSE 没起振、VBAT 没接、只读时间没读日期、用了误差大的 LSI |

**调试的基本原则：**

- 先假设硬件正常，用最小测试程序验证；
- 每次只改一个变量；
- 先让问题可复现，再定位；
- 记录“改了什么、结果如何”；
- 不要同时改时钟、引脚和代码，否则不知道是谁的功劳。

展开两条最有用的：**最小测试程序**——怀疑串口有问题，就先烧一个只发 hello 的最小程序；最小程序能跑通，再一点点加你的代码，加到哪里坏掉，边界就找到了。**二分法**——不知道哪段代码出问题，可以注释掉一半、在中间打断点看变量，把范围对半缩小；或者从最后一次正常的提交开始对比。先让问题稳定复现也很重要：复现不了，改完也不知道是不是真修好了；可以固定上电顺序、加长延时、记录操作步骤。

> [!TIP] 写一个自检函数
> 上电时检查关键外设、传感器 ID、通信是否正常，用 LED 或串口报告状态。比程序跑起来后才发现问题更容易定位。
> 打印别只打一个“error”，把关键数值一起打出来：比如把返回码 ret 和时刻 tick 一起打成一句“i2c ret=3 tick=12345”这样的日志。有了返回值和时刻，你才能知道它错在哪一步、错了多久。
`
        },
        {
          id: 'project-habit',
          title: '让代码可维护的工程习惯',
          body: md`
搭积木搭得起来，还得搭得久：三个月后你回来改自己的代码，或者别人接手，能不能看懂、敢不敢改，靠的就是这些习惯。它们不改变功能，却决定了项目会不会在迭代里越改越乱。

**版本管理：** 用 Git，提交信息写清楚改了什么、为什么。CubeMX 重新生成前先提交，方便对比和回滚。

展开说：CubeMX 重新生成代码时，会重写它自己生成的那部分，只保留 USER CODE BEGIN/END 之间的内容；你在别处手改的代码可能被覆盖，所以生成前先提交，生成后看 diff。提交信息别写“update”，写“修复：KEY 模块消抖时间从 5ms 改为 10ms，解决偶尔连击”这种，三个月后自己也能看懂。build、Debug 目录和生成的大文件用 .gitignore 排除掉，别把编译产物提交进去。

**命名：** 模块前缀 + 动词 + 对象，例如 %%Led_SetBrightness%%、%%Key_GetEvent%%、%%Uart_SendAsync%%。避免 %%a%%、%%tmp%%、%%flag1%%。带单位的变量把单位写进名字，比如 %%timeout_ms%%、%%adc_buf%%、%%is_uart_busy%%；布尔型变量用 is_/has_ 开头，读代码时不用猜。

**注释：** 解释“为什么”，不是复述“代码做了什么”。复杂的时序、魔数、硬件限制尤其要写清。比如 %%HAL_IWDG_Refresh%% 前面写“三个任务都正常才喂狗”，比写“刷新看门狗”有用得多；配置里写 1249 时，注明“公式里是 RL+1，数 1250 下正好 1s”。

**配置集中：** 引脚、波特率、周期、阈值放到 %%board_config.h%% 或模块头文件，不要散落在代码各处。换一块板子或者换一个引脚，改一个文件就够；最怕的是同一个引脚号在五个地方各写一遍，改漏一处就有得查了。

**错误处理：** 每个可能失败的函数都要检查返回值；对不可恢复错误，记录状态并安全停机/复位，而不是默默继续。比如 I2C 返回 HAL_TIMEOUT、初始化返回 HAL_ERROR，都要有具体动作：重试几次、记故障码、点亮故障灯、安全停机或者复位。默默继续的后果，前面的看门狗场景已经演示过了：问题延后爆发，现场还看不出原因。

**测试：** 为协议解析、滤波、状态机写纯 C 单元测试，在电脑上编译运行。硬件相关部分用桩函数替代。桩函数就是“假函数”：测试协议解析时，不需要真的串口，只要准备好一段输入数据；测试状态机时，可以把 HAL_GetTick() 换成一个你能手动控制的假函数，想让它“过 10ms”就加 10。这样改完代码在电脑上跑一遍测试，几秒钟就知道有没有把老功能改坏。

**资源预算：** 关注 Flash/RAM 占用、栈深度、中断执行时间。添加新功能前先估算，不要等溢出才优化。F103C8T6 一般有 64KB Flash、20KB RAM，默认栈 1KB：一个 128×64 的单色 OLED 显存要 128 × 64 ÷ 8 = 1024 字节，差不多占了 20KB RAM 的 5%；要是换成 128×160 的 16 位彩屏，整屏缓存 128 × 160 × 2 = 40960 字节，直接放不下，只能局部刷新。写新功能前先算一算，比编到一半发现 RAM 不够从容。

**文档：** README 写清硬件连接、引脚分配、编译/下载步骤、已知问题。三个月后的你也会感谢现在的自己。

> [!KEY] 核心原则
> **高内聚、低耦合；先让它正确，再让它快；能测量就不要猜。** 模块化不是为了“看起来专业”，而是为了在需求变化时少改代码、少引入 bug。
> 翻成大白话：高内聚是一个模块内部的事都跟它自己有关，别一边管灯一边管电机；低耦合是模块之间少互相牵扯，改 A 尽量不影响 B。先让功能正确，再谈优化；性能问题先量再改，别凭感觉。
`
        }
      ],
      functions: [
        {
          name: 'HAL_GetTick',
          signature: 'uint32_t HAL_GetTick(void)',
          brief: '返回开机以来的毫秒数，是非阻塞时间判断的基础。',
          detail: '内部靠 SysTick 每 1ms 加 1。状态机里记下开始时刻，之后用 now - start >= 10 判断是否到点。返回值是 uint32_t，约 49.7 天回绕一次；用无符号减法比较，回绕时结果仍然正确。',
          note: '不要用它做微秒级精确测量；进 STOP 前要 HAL_SuspendTick() 暂停 SysTick，否则它会不停把芯片叫醒，醒来后记得 HAL_ResumeTick()。'
        },
        {
          name: 'HAL_NVIC_SystemReset',
          signature: 'void HAL_NVIC_SystemReset(void)',
          brief: '软件复位整个系统。',
          detail: '常用于错误恢复、固件升级后重启；调用后系统立刻复位，代码从 main 重新执行。需要保留的状态先写进备份寄存器或 Flash，并想清楚复位后怎么判断这次是“主动重启”还是“意外复位”。',
          note: '复位前保存必要状态到备份寄存器/Flash；如果系统正在写 Flash 或发送关键数据，先确保安全再复位。'
        },
        {
          name: 'HAL_Delay',
          signature: 'void HAL_Delay(uint32_t Delay)',
          brief: '阻塞毫秒延时。',
          detail: '简单直观，但等待期间主循环停摆，按键、串口、显示都得不到响应。状态机里尽量用 HAL_GetTick 做非阻塞计时。',
          note: '中断上下文中禁用；HAL_Delay 依赖 SysTick 心跳，SysTick 被暂停或时钟乱了时它也会不准。'
        },
        {
          name: '__disable_irq / __enable_irq',
          signature: '__disable_irq(); __enable_irq();',
          brief: '关闭/恢复全局中断，保护临界区。',
          detail: 'Cortex-M 的内联函数。用于短小的共享数据保护，比如主循环读一个 32 位计数器时，不让中断插进来把它改一半。',
          note: '临界区越短越好，不要在里面调用耗时函数或 HAL_Delay；忘了配对恢复中断，会出现“串口收不到、按键没反应”的怪现象。'
        }
      ],
      pitfalls: [
        { title: '所有逻辑塞进 main.c', text: '可读性差、复用困难、CubeMX 重新生成时容易冲突，改一个引脚要全文搜索。按功能拆成模块，让 main.c 只做初始化和任务调度。' },
        { title: '头文件里定义变量', text: '多个 .c 包含后会产生重复定义，链接时报 multiple definition。头文件用 extern 声明，.c 定义；只给本模块用的变量加 static。' },
        { title: '用 delay 组织多任务', text: '一个任务 delay，所有任务都停，按键没反应、串口丢数据。用状态机 + HAL_GetTick 或 RTOS，把“等待”变成“下次再看”。' },
        { title: '不检查返回值', text: 'I2C 超时、HAL_BUSY、初始化失败都被忽略，问题延后爆发且难定位，看门狗和状态机也被蒙在鼓里。每次调用都要有明确处理。' },
        { title: '忽略编译器警告', text: '很多内存和指针错误在编译阶段就有提示，不要用强制转换掩盖；把警告当错误看，能省掉后面查 HardFault 的时间。' },
        { title: '栈溢出当玄学', text: '局部大数组、深递归、中断嵌套都会吃栈。20KB RAM 很小，默认栈常常只有 1KB；大缓冲区改成 static/全局，或者用魔数填充法量一量余量。' }
      ],
      quiz: [
        {
          q: '在裸机主循环里同时处理多个任务时，最不推荐的做法是？',
          options: ['在一个任务里 HAL_Delay 等待传感器', '用 HAL_GetTick 做非阻塞时间判断', '把流程拆成状态机', '在中断里置标志，主循环处理'],
          answer: 0,
          explanation: 'HAL_Delay 会让整个主循环停在那里等，按键、串口、显示全被拖住。用 HAL_GetTick 做非阻塞时间判断、把流程拆成状态机、中断里只置标志主循环再处理，都是让多个任务“轮流用 CPU”的办法。'
        },
        {
          q: '定位 HardFault 时，下面哪组寄存器最有用？',
          options: ['SCB->CFSR、HFSR、MMFAR、BFAR', 'GPIOA->ODR、GPIOC->IDR', 'USART1->DR、SR', 'TIM2->CNT、PSC'],
          answer: 0,
          explanation: 'CFSR 告诉我们故障类型（用法/总线/存储器），HFSR 说明是不是硬故障升级，MMFAR/BFAR 在有 VALID 标志时给出出错地址。GPIO、串口、定时器寄存器是干活的，不是故障现场的记录。'
        }
      ],
      lab: { template: 'free', title: '把你的模块搬进实验室', desc: '在自由模式里组合 LED、按键、串口和 PWM，练习模块化组织。' }
    }
  ];

  window.HALLessons = (window.HALLessons || []).concat(lessons);
})();
