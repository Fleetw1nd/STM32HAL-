/* =========================================================
   HAL 工坊 · 课程元数据
   ========================================================= */
(function () {
  'use strict';
  const HAL = window.HAL;

  HAL.CHAPTERS = [
    {
      id: 'start',
      no: '01',
      name: '起步',
      title: '从一块板子开始',
      desc: '认识 F103C8T6、跑通 CubeMX 工程，理解 HAL 库到底帮你做了什么。',
      color: '#c86745',
      icon: 'chip',
      lessons: ['meet-f103', 'cubemx-first', 'hal-structure', 'clock-system']
    },
    {
      id: 'gpio',
      no: '02',
      name: 'GPIO',
      title: '让引脚听你的话',
      desc: '八种输入输出模式、LED 驱动、按键读取与软件消抖，嵌入式世界的第一课。',
      color: '#b8862f',
      icon: 'zap',
      lessons: ['gpio-modes', 'gpio-output', 'gpio-input']
    },
    {
      id: 'interrupt',
      no: '03',
      name: '中断',
      title: '学会“打断”的艺术',
      desc: 'NVIC 优先级、EXTI 外部中断、回调函数，以及中断里为什么不能 delay。',
      color: '#b45d74',
      icon: 'activity',
      lessons: ['nvic', 'exti']
    },
    {
      id: 'timer',
      no: '04',
      name: '定时器',
      title: '时间由你定义',
      desc: 'PSC / CNT / ARR 三个旋钮，玩转定时中断、PWM 调光、舵机与输入捕获。',
      color: '#8f7bb0',
      icon: 'clock',
      lessons: ['tim-base', 'pwm']
    },
    {
      id: 'uart',
      no: '05',
      name: '串口',
      title: '让芯片开口说话',
      desc: '从 8N1 帧格式到 printf 重定向，再到中断、DMA 与不定长数据接收。',
      color: '#5f93b0',
      icon: 'terminal',
      lessons: ['uart', 'uart-advanced']
    },
    {
      id: 'analog',
      no: '06',
      name: '模拟与总线',
      title: '和真实世界握手',
      desc: 'ADC 采样电压，I2C 驱动 OLED，SPI 读写 Flash——传感器世界的主流接口。',
      color: '#5f9668',
      icon: 'gauge',
      lessons: ['adc', 'i2c', 'spi']
    },
    {
      id: 'system',
      no: '07',
      name: '系统与底层',
      title: '做一个靠谱的系统',
      desc: 'DMA 搬运数据、看门狗兜底、RTC 记录时间，以及模块化与调试方法论。',
      color: '#c09a3a',
      icon: 'layers',
      lessons: ['dma', 'watchdog-rtc', 'modular-debug']
    },
    {
      id: 'project',
      no: '08',
      name: '综合实战',
      title: '把零件拼成产品',
      desc: '串口命令台 + PWM 调光 + 定时采样，把前面学到的外设组织成一个完整项目。',
      color: '#c26a48',
      icon: 'trophy',
      lessons: ['project-serial']
    }
  ];

  HAL.getChapter = function (id) {
    return HAL.CHAPTERS.find(function (c) { return c.id === id; });
  };
  HAL.getLesson = function (id) {
    return (window.HALLessons || []).find(function (l) { return l.id === id; });
  };
  HAL.getChapterByLesson = function (id) {
    return HAL.CHAPTERS.find(function (c) { return c.lessons.indexOf(id) >= 0; });
  };
  HAL.orderedLessons = function () {
    const list = window.HALLessons || [];
    const out = [];
    HAL.CHAPTERS.forEach(function (ch) {
      ch.lessons.forEach(function (id) {
        const l = list.find(function (x) { return x.id === id; });
        if (l) out.push(l);
      });
    });
    // include any lesson not declared in a chapter (failsafe)
    list.forEach(function (l) {
      if (!out.some(function (x) { return x.id === l.id; })) out.push(l);
    });
    return out;
  };
  HAL.lessonIndex = function (id) {
    return HAL.orderedLessons().findIndex(function (l) { return l.id === id; });
  };
  HAL.lessonNo = function (id) {
    return String(HAL.lessonIndex(id) + 1).padStart(2, '0');
  };
  HAL.getProgressStats = function () {
    const all = HAL.orderedLessons();
    const data = HAL.store.get();
    let done = 0, quizDone = 0, quizCorrect = 0, quizTotal = 0;
    all.forEach(function (l) {
      const p = data.lessons[l.id];
      if (p && p.done) done++;
      if (p && p.quiz) { quizDone++; quizCorrect += p.quiz.correct; quizTotal += p.quiz.total; }
    });
    const labDone = Object.keys(data.labs || {}).filter(function (k) { return data.labs[k].done; }).length;
    return {
      total: all.length,
      done: done,
      percent: all.length ? Math.round((done / all.length) * 100) : 0,
      quizDone: quizDone,
      quizCorrect: quizCorrect,
      quizTotal: quizTotal,
      labDone: labDone
    };
  };
})();
