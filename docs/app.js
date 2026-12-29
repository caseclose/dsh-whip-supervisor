const I18N = {
  zh: {
    title: 'dsh-whip-supervisor — DeepSeek Harness 运行时行为监工插件',
    navSim: '实战演示',
    navFlow: '工作原理',
    navInstall: '安装',
    navBuilder: '配置生成',
    navSafety: '安全阀',
    navStar: '点个 Star',
    eyebrow: 'Host-only DeepSeek Harness 插件 · v0.4.0 · 1.8k+ 下载',
    pillDownloads: '1.8k+ 下载',
    heroTitle: '沉默调工具、死循环、假完工？<br /><span class="accent">让独立监工模型现场纠偏</span>',
    heroSub: '零依赖 Host-only 运行时行为监工：结合上下文现场快照与中英双语自动匹配，在主模型沉默、死循环、报错或目标验收草率收尾时注入精准 <code>notice</code>。支持催促失败用户提醒、可选死循环暂停询问、子代理/委派工作盯梢，以及一等公民 <code>localRuleMode</code> 0-token 本地规则模式。',
    ctaInstall: '立即安装插件',
    ctaStar: 'GitHub 点个 Star',
    ctaBuilder: '可视化生成配置',
    simKicker: 'Interactive Demo',
    simTitle: '现场看监工怎么管住主模型',
    simSub: '切换沉默/反水话、死循环打断、报错收尾验收与对照组，实时观察 <code>silentStreak</code>、连续熔断与上下文 <code>notice</code> 注入。',
    tabStep: '① 沉默 + 反水话',
    tabDoom: '② 死循环打断',
    tabVerify: '③ 报错收尾验收',
    tabTurn: '④ 静默收尾拦截',
    tabFallback: '⑤ 异常静态兜底',
    tabOff: '对照组：无插件',
    btnNext: '下一步 →',
    btnReplay: '↻ 重播',
    inspectorTitle: '插件运行时状态',
    logTitle: '事件与日志追踪',
    flowKicker: 'How It Works',
    flowTitle: '紧凑四步流水线，多维精准把关',
    flowSub: '点击任意阶段查看底层实现细节、脱敏清洗规则与多维触发机制。',
    p1Title: '监听与现场采集',
    p1Desc: '追踪 <code>session/event</code>（含 PTC/Code 子工具与 <code>tool/result</code>）、<code>turn-stopping</code> 与 <code>disposed</code>。',
    p1Pill: '主会话全监控 · 子代理可选看门狗',
    p2Title: '多维触发判定',
    p2Desc: '<strong>步数+耗时</strong>沉默、反口水话、<strong>死循环</strong>重复失败，以及收尾<strong>静默/报错验收</strong>。',
    p2Pill: '实质开口清零 · 插话重置配额',
    p3Title: '上下文监督与脱敏',
    p3Desc: '自动匹配中英文与 5 种人设，注入脱敏目标/报错与历史催促；可选 0-token 一级提醒。',
    p3Pill: '自动脱敏凭据 · 异常静默兜底',
    p4Title: '防竞态注入与统计',
    p4Desc: '复核同轮有效后由 <code>agent.steer()</code> 写入 <code>form: "notice"</code>，回合结束输出依从率。',
    p4Pill: '主模型开口汇报或跳出死循环',
    pipeDetails: [
      '<strong>阶段 01 · 现场采集与会话隔离</strong>：同时监听 <code>tool/ptc-dispatch-start</code>、<code>tool/code-dispatch-start</code>、<code>tool/call</code>、<code>tool/result</code> 与 <code>user/message</code>（含先于 <code>turn/start</code> 到达的首轮目标），捕获脱敏目标与报错；<code>side</code> 永远忽略，<code>subagent</code> 默认忽略（开启 <code>watchSubagents</code> 时启用死循环看门狗、静默收尾回报父 Agent 与末次报错验收）。',
      '<strong>阶段 02 · 六大行为触发器</strong>：① 步数 + 耗时双维度沉默检测（支持 <code>ignoreFillerText</code> 拦截“让我看看”等敷衍水话）；② 相同非空参数重复调用或连续 <code>tool/result</code> 报错达到 <code>doomLoopThreshold</code> 即打断死循环（可选 <code>ask-user</code> 暂停询问）；③ <code>agent/turn-stopping</code> 拦截静默收尾；④ 末次工具未解决报错时触发 PASS 收尾验收门禁；⑤ 目标/验收清单未达成时拦截过早“全部完成”宣称；⑥ <code>watchDelegatedWork</code> 追踪未结束的 <code>subagent</code> / <code>job</code> / <code>team/task</code>。',
      '<strong>阶段 03 · 双语上下文快照、人设与脱敏</strong>：按用户提问语言自动切换中/英文系统提示词与回退文案；提供 <code>whip / pm / gentle / strict / custom</code> 5 种人设；自动脱敏 <code>Bearer / sk-* / ghp_* / API_KEY=*</code>；注入上一次催促记忆防重复；可选 <code>tieredEscalation</code> 让第 1 鞭走 0-token 本地模板。',
      '<strong>阶段 04 · 防跨轮安全注入与依从率统计</strong>：每轮独立 <code>AbortController</code>，注入前复核会话状态归属、轮次号、epoch 与 <code>agent.status</code>，以 <code>form: "notice"</code> 注入；<code>turn/end</code> 记录本轮依从率（Compliance Rate）与介入统计。',
    ],
    installKicker: 'Quick Install',
    installTitle: '一行命令装进 DeepSeek Harness',
    installSub: '支持 npm、GitHub 或本地检出；安装后可在设置页下拉表单直接选人设、语言与监督模型，开启 HMR 无需重启。',
    tabLocal: '本地路径',
    btnCopy: '复制',
    btnCopied: '已复制 ✓',
    installReq1: '<strong>环境要求</strong>：DSH <code>0.3.x / 0.4.x</code>（已验证 <code>0.4.0-rc.1</code>） · Node.js <code>&gt;=20</code>',
    installReq2: '<strong>默认路由</strong>：<code>deepseek-account / deepseek-flash</code>（支持自动双语与任意已注册 provider）',
    builderKicker: 'YAML Generator',
    builderTitle: '可视化配置生成器',
    builderSub: '挑选预设或自由调整人设、语言与各项护栏阈值，一键复制粘贴到 profile 的 <code>cordis.patch.yml</code>（或在 DSH 插件设置页表单直接热改）。',
    presetDefault: '标准默认',
    presetLocalRules: '纯本地 0-token',
    presetPmTiered: 'PM 省钱梯度',
    presetGentle: '温和提醒',
    presetTurnOnly: '仅收尾与死循环',
    presetGateway: '自定义网关',
    lblStepToggle: '步级沉默催促',
    lblContext: '上下文现场快照',
    lblFiller: '反敷衍水话检测',
    lblVerify: '报错收尾 PASS 验收',
    lblTiered: '0-token 一级本地提醒',
    lblLocalRules: '纯本地规则 0-token 模式',
    lblGoal: '目标/验收收尾核对',
    lblAlert: '催促失败时提醒用户',
    lblAskUser: '死循环时暂停询问用户',
    lblSubagent: '子代理督导',
    lblDelegated: '委派工作收尾核对',
    btnCopyYaml: '复制 YAML',
    yamlWarn: '提示：按相同 id 覆盖配置时，会整体替换 config 对象，请保留完整字段。',
    safetyKicker: 'Safety Valves',
    safetyTitle: '六道安全阀，绝不抽疯、绝不串轮、绝不漏密钥',
    safetySub: '单文件纯 ESM，零运行时依赖，配套 70 项 Node 原生单元测试与 GitHub Actions 持续验证。',
    sf1T: '双层频次与并发限制',
    sf1D: '连续无效 <code>maxConsecutiveWhacks</code>（3）次熔断、实质开口即重置；单轮硬上限 <code>12</code>，步级/死循环受 <code>cooldownMs</code> 约束，单会话单并发。',
    sf2T: '严格隔离与 Fail-open 验收',
    sf2D: '始终跳过 <code>side</code> 会话，默认跳过 <code>subagent</code>（开启看门狗时仅打断工具死循环）；报错验收门禁遇故障严格 fail-open。',
    sf3T: '独立超时与防跨轮取消',
    sf3D: '每轮独立 <code>AbortController</code>，<code>turn/end</code>、收尾取消或切轮即刻中止在途调用并复核轮次与 epoch，杜绝旧轮催促串入新轮。',
    sf4T: '防注入清洗与凭据脱敏',
    sf4D: '送入监督模型的工具目标与报错摘要自动剥离换行并脱敏 <code>Bearer</code> / <code>sk-*</code> / <code>ghp_*</code> / <code>API_KEY=*</code>，永不外泄敏感信息。',
    sf5T: '会话销毁零泄漏与兜底',
    sf5D: '监听 <code>agent/disposed</code> 清理状态与待消费目标；监督报错或超时自动回退匹配当前语言的内置静态文案，永不抛错。',
    sf6T: '全字段热改与零依赖',
    sf6D: '32 项配置全部支持 <code>.volatile()</code> 设置页实时热改与下拉枚举；整个核心仅一个纯 ESM 文件，零运行时依赖。',
    footerCopy: 'MIT License © caseclose',
    starBannerTitle: '替你管住了闷头干活或原地打转的主模型？',
    starBannerSub: '欢迎去 GitHub 点个 Star，支持后续适配与更多 DeepSeek Harness 效率插件。',
    starBannerBtn: '在 GitHub 点个 Star',
    replyLabel: '主模型回复',
    thinking: '深度求索中…',
  },
  en: {
    title: 'dsh-whip-supervisor — DeepSeek Harness Runtime Behavioral Supervisor',
    navSim: 'Live Demo',
    navFlow: 'Workflow',
    navInstall: 'Install',
    navBuilder: 'Config Builder',
    navSafety: 'Safety',
    navStar: 'Star',
    eyebrow: 'Host-only DeepSeek Harness Plugin · v0.4.0 · 1.8k+ downloads',
    pillDownloads: '1.8k+ downloads',
    heroTitle: 'Silent loops, thrashing, or false "Done!"?<br /><span class="accent">Let a supervisor steer it back on track</span>',
    heroSub: 'Zero-dependency host-only runtime behavioral supervisor with context snapshots and auto zh/en matching. Catches silent loops, doom-loops, and premature wrap-ups, then adds user alerts, optional loop pause, delegated-work tracking, and first-class <code>localRuleMode</code> 0-token local rules.',
    ctaInstall: 'Install Plugin',
    ctaStar: 'Star on GitHub',
    ctaBuilder: 'Open Config Builder',
    simKicker: 'Interactive Demo',
    simTitle: 'Watch the runtime supervisor in action',
    simSub: 'Switch across anti-filler silence, doom-loop breaking, error-verification gate, silent ending catch, and control scenarios.',
    tabStep: '1. Silence + Anti-Filler',
    tabDoom: '2. Doom-Loop Breaker',
    tabVerify: '3. Error Verify Gate',
    tabTurn: '4. Turn-Stopping Catch',
    tabFallback: '5. Static Fallback',
    tabOff: 'Control: No Plugin',
    btnNext: 'Next step →',
    btnReplay: '↻ Replay',
    inspectorTitle: 'Runtime State',
    logTitle: 'Event & Log Stream',
    flowKicker: 'How It Works',
    flowTitle: 'Compact four-stage behavioral pipeline',
    flowSub: 'Click any stage to inspect runtime triggers, secret redaction, and race-safe steering rules.',
    p1Title: 'Capture & Filter',
    p1Desc: 'Tracks <code>session/event</code> (PTC/Code sub-tools &amp; <code>tool/result</code>), <code>turn-stopping</code> &amp; <code>disposed</code>.',
    p1Pill: 'Main sessions · optional subagent watchdog',
    p2Title: 'Multi-Dim Triggers',
    p2Desc: '<strong>Steps+time</strong> silence, anti-filler, <strong>doom-loop</strong> errors, plus <strong>silent/error turn-end</strong>.',
    p2Pill: 'Substantive text resets · Steer refreshes',
    p3Title: 'Context & Redaction',
    p3Desc: 'Auto zh/en + 5 personas with redacted targets/errors &amp; notice memory; optional 0-token tier 1.',
    p3Pill: 'Auto-redacts secrets · safe fallback',
    p4Title: 'Steer & Telemetry',
    p4Desc: 'Re-verifies active turn &amp; injects <code>form: "notice"</code> via <code>agent.steer()</code>; logs compliance.',
    p4Pill: 'Model reports status or pivots strategy',
    pipeDetails: [
      '<strong>Stage 01 · Capture &amp; Isolation</strong>: Tracks <code>tool/ptc-dispatch-start</code>, <code>tool/code-dispatch-start</code>, <code>tool/call</code>, <code>tool/result</code>, and <code>user/message</code> (including prompts emitted right before <code>turn/start</code>). <code>side</code> sessions are always ignored; <code>subagent</code> sessions are ignored unless <code>watchSubagents</code> enables doom-loop breaking, silent wrap-up steers back to the parent, and error verification.',
      '<strong>Stage 02 · Six Behavioral Triggers</strong>: (1) Step + elapsed-time silence watch with <code>ignoreFillerText</code> catching hollow phrases like "Let me check."; (2) Doom-loop detector breaking repeated identical tool calls or consecutive <code>tool/result</code> errors (with optional <code>ask-user</code> pause); (3) Silent <code>agent/turn-stopping</code> interception; (4) PASS-capable verification gate on unresolved tool errors; (5) Goal / acceptance-criteria wrap-up checks; (6) <code>watchDelegatedWork</code> tracking unfinished <code>subagent</code> / <code>job</code> / <code>team/task</code> items.',
      '<strong>Stage 03 · Bilingual Snapshots, Personas &amp; Redaction</strong>: Auto-matches zh/en prompts across system prompts, snapshots, and default fallbacks; offers 5 personas (<code>whip / pm / gentle / strict / custom</code>); auto-redacts <code>Bearer / sk-* / ghp_* / API_KEY=*</code>; remembers previous notice to avoid repetition; optional 0-token local tier-1 nudges.',
      '<strong>Stage 04 · Race-Safe Steering &amp; Telemetry</strong>: Per-turn <code>AbortController</code> re-verifies state identity, turn, epoch, and <code>agent.status</code> right before <code>agent.steer()</code>, and logs per-turn compliance rate on <code>turn/end</code>.',
    ],
    installKicker: 'Quick Install',
    installTitle: 'Install into DeepSeek Harness in one line',
    installSub: 'Install from npm, GitHub, or a local checkout. Switch personas, language, and supervisor route live in DSH Settings; HMR activates without restart.',
    tabLocal: 'Local path',
    btnCopy: 'Copy',
    btnCopied: 'Copied ✓',
    installReq1: '<strong>Requirements</strong>: DSH <code>0.3.x / 0.4.x</code> (verified on <code>0.4.0-rc.1</code>) · Node.js <code>&gt;=20</code>',
    installReq2: '<strong>Default route</strong>: <code>deepseek-account / deepseek-flash</code> (auto bilingual + any registered provider)',
    builderKicker: 'YAML Generator',
    builderTitle: 'Interactive config builder',
    builderSub: 'Pick a preset or fine-tune persona, language, and guard thresholds, then copy straight into <code>cordis.patch.yml</code> (or edit live in DSH Settings UI).',
    presetDefault: 'Default',
    presetLocalRules: '0-Token Local Rules',
    presetPmTiered: 'PM 0-Token Tiered',
    presetGentle: 'Gentle',
    presetTurnOnly: 'Guardrails Only',
    presetGateway: 'Custom Gateway',
    lblStepToggle: 'Step silence nudges',
    lblContext: 'Context-aware snapshot',
    lblFiller: 'Anti-filler detection',
    lblVerify: 'PASS error verify gate',
    lblTiered: '0-token tier-1 local tap',
    lblLocalRules: 'Pure local-rule 0-token mode',
    lblGoal: 'Goal / acceptance wrap-up check',
    lblAlert: 'Alert user when nudges fail',
    lblAskUser: 'Pause and ask user on loops',
    lblSubagent: 'Subagent supervision',
    lblDelegated: 'Delegated-work wrap-up check',
    btnCopyYaml: 'Copy YAML',
    yamlWarn: 'Note: overriding by matching id replaces the entire config object — keep all options you need.',
    safetyKicker: 'Safety Valves',
    safetyTitle: 'Six guardrails built in from day one',
    safetySub: 'Plain single-file ESM, zero runtime dependencies, backed by 70 native Node unit tests on GitHub Actions.',
    sf1T: 'Two-tier rate & concurrency caps',
    sf1D: 'Circuit-breaks after <code>maxConsecutiveWhacks</code> (3) silent nudges, resets on substantive text, caps at <code>12</code> per turn, <code>cooldownMs</code> on step/doom-loop, 1 in-flight per session.',
    sf2T: 'Strict isolation & fail-open gate',
    sf2D: 'Always skips <code>side</code> sessions and skips <code>subagent</code> by default (watchdog breaks tool loops only); error verification strictly fails open on outage.',
    sf3T: 'Timeout & anti-race cancellation',
    sf3D: 'Per-turn <code>AbortController</code> cancelled on <code>turn/end</code>, stopping abort, or new turn, with state-identity checks before steering.',
    sf4T: 'Prompt hygiene & secret redaction',
    sf4D: 'Strips newlines/control chars and automatically redacts <code>Bearer</code>, <code>sk-*</code>, <code>ghp_*</code>, and <code>API_KEY=*</code> before calling the supervisor.',
    sf5T: 'Zero-leak disposal & fallback',
    sf5D: 'Listens to <code>agent/disposed</code> to evict state and pending goals; errors or timeouts fall back to language-matched static lines.',
    sf6T: 'Live Settings UI & 0 runtime deps',
    sf6D: 'All 32 schema keys use <code>.volatile()</code> with native dropdown enums for instant hot edits; single-file ESM with zero runtime deps.',
    footerCopy: 'MIT License © caseclose',
    starBannerTitle: 'Did it keep your agent honest and out of doom-loops?',
    starBannerSub: 'Drop a Star on GitHub to support future updates and more DeepSeek Harness plugins.',
    starBannerBtn: 'Star on GitHub',
    replyLabel: 'Main model',
    thinking: 'Thinking…',
  },
};

const SCENES = {
  step: {
    zh: [
      { kind: 'user', text: '帮我查一下鉴权测试为什么挂了，顺便直接修好。', streak: '0 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[user/message] 捕获目标并自动匹配语言 lang=zh' },
      { kind: 'step', tool: 'read', arg: 'test/auth.test.ts  ("让我看看")', badge: '水话 1/2', streak: '1 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[anti-filler] 识别伴生短口水话“让我看看”，不重置 silentStreak=1' },
      { kind: 'step', tool: 'bash', arg: 'npm test -- auth [报错]', badge: '⚡ 2/2 触发', hot: true, streak: '2 / 2', whacks: '0 / 12', status: 'running', inflight: 'calling LLM', log: '[trigger] 携带脱敏目标与报错摘要调用监督模型（persona=whip）', logType: 'warn' },
      { kind: 'notice', head: '⚡ whip-supervisor · notice (step · context)', text: '你读完 test/auth.test.ts 跑完 npm test 已经报错了，别只吐一句“让我看看”，立刻告诉用户具体卡在哪个用例再动手改！', streak: '2 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[steer] 注入上下文精准催促，记录 lastNudge 防下轮重复', logType: 'warn' },
      { kind: 'reply', text: '已复现失败：verifyToken 在边界测试里漏掉了时钟偏移容差。下面先修改 src/auth.ts 再重跑 auth 测试套件。', streak: '0 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[assistant/message] 实质正文到达 → 清零 streak 并记录 complied=1 (100%)', logType: 'ok', footer: { type: 'ok', text: '反敷衍水话 + 上下文快照命中 · 催促直指具体文件与报错' } },
    ],
    en: [
      { kind: 'user', text: 'Find why the auth tests fail and fix them directly.', streak: '0 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[user/message] goal captured, auto-matched lang=en' },
      { kind: 'step', tool: 'read', arg: 'test/auth.test.ts  ("Let me check.")', badge: 'filler 1/2', streak: '1 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[anti-filler] hollow phrase "Let me check." ignored -> silentStreak=1' },
      { kind: 'step', tool: 'bash', arg: 'npm test -- auth [ERR]', badge: '⚡ 2/2 whip', hot: true, streak: '2 / 2', whacks: '0 / 12', status: 'running', inflight: 'calling LLM', log: '[trigger] calling supervisor in English with redacted target & error', logType: 'warn' },
      { kind: 'notice', head: '⚡ whip-supervisor · notice (step · auto-en)', text: 'You read test/auth.test.ts and hit a failing npm test without reporting anything real — tell the user what failed before editing.', streak: '2 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[steer] English notice injected; saved to lastNudge memory', logType: 'warn' },
      { kind: 'reply', text: 'Reproduced the failure: verifyToken misses clock-skew tolerance on boundary tokens. Patching src/auth.ts next and re-running the suite.', streak: '0 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[assistant/message] substantive update -> streak reset, complied=1 (100%)', logType: 'ok', footer: { type: 'ok', text: 'Auto-matched English + anti-filler + context snapshot worked' } },
    ],
  },
  doom: {
    zh: [
      { kind: 'user', text: '把本地测试跑通。', streak: '0 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[turn/start] 主会话 s1 启动 turn=1，doomLoopThreshold=3' },
      { kind: 'step', tool: 'bash', arg: 'npm test [报错: ECONNREFUSED]', badge: '报错 1/3', streak: '1 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[tool/result] isError=true → errorStreak=1' },
      { kind: 'step', tool: 'bash', arg: 'npm test [报错: ECONNREFUSED]', badge: '报错 2/3', streak: '0 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[tool/result] 即使中间有文字道歉，errorStreak=2 仍在累积' },
      { kind: 'step', tool: 'bash', arg: 'npm test [报错: ECONNREFUSED]', badge: '⚡ 3/3 死循环', hot: true, streak: '0 / 2', whacks: '0 / 12', status: 'running', inflight: 'calling LLM', log: '[doom-loop] 连续 3 次重复失败触发打断，传入 ECONNREFUSED 摘要', logType: 'warn' },
      { kind: 'notice', head: '⚡ whip-supervisor · notice (doom-loop)', text: '你已经连跑 3 次 npm test 都报 ECONNREFUSED 了，别再原地重试！先向用户说明本地端口未启动，再检查测试配置或改用 mock。', streak: '0 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[steer] 死循环纠偏注入成功，重置 errorStreak 与 sameToolStreak', logType: 'warn' },
      { kind: 'reply', text: '连续三次跑 npm test 均在连接 5432 端口时报 ECONNREFUSED，本机未启动测试数据库。我改用内置内存 sqlite 配置重新验证。', streak: '0 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[assistant/message] 主模型跳出原地重试并切换方案', logType: 'ok', footer: { type: 'ok', text: '死循环打断成功 · 即使主模型边道歉边撞墙也能及时拦下' } },
    ],
    en: [
      { kind: 'user', text: 'Get the local test suite green.', streak: '0 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[turn/start] session s1 turn=1, doomLoopThreshold=3' },
      { kind: 'step', tool: 'bash', arg: 'npm test [ERR: ECONNREFUSED]', badge: 'err 1/3', streak: '1 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[tool/result] isError=true -> errorStreak=1' },
      { kind: 'step', tool: 'bash', arg: 'npm test [ERR: ECONNREFUSED]', badge: 'err 2/3', streak: '0 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[tool/result] even with rambling text in between, errorStreak=2' },
      { kind: 'step', tool: 'bash', arg: 'npm test [ERR: ECONNREFUSED]', badge: '⚡ 3/3 loop', hot: true, streak: '0 / 2', whacks: '0 / 12', status: 'running', inflight: 'calling LLM', log: '[doom-loop] 3 consecutive tool errors -> interrupting thrashing', logType: 'warn' },
      { kind: 'notice', head: '⚡ whip-supervisor · notice (doom-loop)', text: 'You ran npm test 3 times and hit ECONNREFUSED every time — stop retrying blindly, explain the missing service to the user, and pivot.', streak: '0 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[steer] doom-loop breaker injected; repeat/error streaks reset', logType: 'warn' },
      { kind: 'reply', text: 'All 3 runs failed with ECONNREFUSED on port 5432 because Postgres is not running locally. Switching to the in-memory mock fixture next.', streak: '0 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[assistant/message] model broke out of loop and pivoted strategy', logType: 'ok', footer: { type: 'ok', text: 'Doom-loop broken · stops thrashing even when model speaks between retries' } },
    ],
  },
  verify: {
    zh: [
      { kind: 'user', text: '修一下打包脚本里的语法错误。', streak: '0 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[turn/start] 主会话 s1 启动 turn=2，verifyOnToolError=true' },
      { kind: 'step', tool: 'bash', arg: 'npm run build [报错: exit 1]', badge: '未解决报错', hot: true, streak: '1 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[tool/result] isError=true → lastToolFailed=true' },
      { kind: 'reply', text: '已经修完打包脚本了，所有改动都已生效！', streak: '0 / 2', whacks: '0 / 12', status: 'running', inflight: 'verify gate', log: '[agent/turn-stopping] 检测到末次工具仍报错 → 启动 PASS 收尾验收门禁', logType: 'warn' },
      { kind: 'notice', head: '⚡ whip-supervisor · notice (verify gate)', text: '刚才 npm run build 明明以 exit 1 报错退出了，不要宣称已经修好！立刻修复报错或向用户如实交代失败原因。', streak: '0 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[steer] 验收未返回 PASS → 拦截假完工并打回返工', logType: 'warn' },
      { kind: 'reply', text: '抱歉刚才遗漏了构建报错：scripts/build.mjs 第 42 行少了一个右括号。已补齐并重跑 npm run build 退出码 0 通过。', streak: '0 / 2', whacks: '1 / 12', status: 'idle', inflight: 'idle', log: '[turn/end] 报错已修复，正常结束本轮', logType: 'ok', footer: { type: 'ok', text: '报错收尾门禁拦截了“假完工” · 若主模型如实汇报则会返回 PASS 放行' } },
    ],
    en: [
      { kind: 'user', text: 'Fix the syntax error in our build script.', streak: '0 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[turn/start] session s1 turn=2, verifyOnToolError=true' },
      { kind: 'step', tool: 'bash', arg: 'npm run build [ERR: exit 1]', badge: 'unresolved err', hot: true, streak: '1 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[tool/result] isError=true -> lastToolFailed=true' },
      { kind: 'reply', text: 'All fixed! The build script is good to go.', streak: '0 / 2', whacks: '0 / 12', status: 'running', inflight: 'verify gate', log: '[agent/turn-stopping] unresolved tool error -> running PASS verify gate', logType: 'warn' },
      { kind: 'notice', head: '⚡ whip-supervisor · notice (verify gate)', text: 'Your last npm run build exited with an error — do not claim completion; either fix the error or honestly report the failure.', streak: '0 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[steer] supervisor rejected false completion -> sent back for fix', logType: 'warn' },
      { kind: 'reply', text: 'Good catch — scripts/build.mjs line 42 was missing a closing brace. Patched it and re-ran npm run build with exit code 0.', streak: '0 / 2', whacks: '1 / 12', status: 'idle', inflight: 'idle', log: '[turn/end] error resolved, turn closed cleanly', logType: 'ok', footer: { type: 'ok', text: 'PASS-capable gate catches false completion while failing open on outages' } },
    ],
  },
  turn: {
    zh: [
      { kind: 'user', text: '把依赖里的旧版本锁文件更新一下。', streak: '0 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[turn/start] 主会话 s1 启动 turn=3' },
      { kind: 'step', tool: 'bash', arg: 'npm update && npm test', badge: '沉默 1/2', streak: '1 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[assistant/message] step=1 仅含 tool-call(bash)，尚未达步级阈值' },
      { kind: 'notice', head: '⚡ whip-supervisor · notice (turn-stopping)', text: '这一轮马上要结束了你还没对用户说一句话，立刻总结你改了什么、测试结果如何！', streak: '1 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[agent/turn-stopping] 最后一条无正文 → 立即拦住收尾（不受步级冷却限制）', logType: 'warn' },
      { kind: 'reply', text: '已更新 package-lock.json 中的依赖补丁版本，并重新跑完 70 项单元测试全部通过。', streak: '0 / 2', whacks: '1 / 12', status: 'idle', inflight: 'idle', log: '[turn/end] 本轮有可见总结文字，正常结束并输出依从率汇总', logType: 'ok', footer: { type: 'ok', text: '收尾拦截成功 · 杜绝“干完活一声不吭就结束”' } },
    ],
    en: [
      { kind: 'user', text: 'Update outdated patch versions in the lockfile.', streak: '0 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[turn/start] main session s1 started turn=3' },
      { kind: 'step', tool: 'bash', arg: 'npm update && npm test', badge: 'silent 1/2', streak: '1 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[assistant/message] step=1 tool-only(bash), below step threshold' },
      { kind: 'notice', head: '⚡ whip-supervisor · notice (turn-stopping)', text: 'You are about to finish this turn with zero visible text — summarize what you updated and the test results right now.', streak: '1 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[agent/turn-stopping] last message silent -> steer immediately (no step cooldown)', logType: 'warn' },
      { kind: 'reply', text: 'Updated patch dependencies in package-lock.json and verified all 70 unit tests pass.', streak: '0 / 2', whacks: '1 / 12', status: 'idle', inflight: 'idle', log: '[turn/end] visible summary delivered, closing cleanly', logType: 'ok', footer: { type: 'ok', text: 'Silent turn ending caught · extra summary step completed' } },
    ],
  },
  fallback: {
    zh: [
      { kind: 'user', text: '分析下构建慢的原因。', streak: '0 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[turn/start] 主会话 s1 启动 turn=4' },
      { kind: 'step', tool: 'bash', arg: 'npm run build -- --profile', badge: '沉默 1/2', streak: '1 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[assistant/message] step=1 仅调工具，silentStreak=1' },
      { kind: 'step', tool: 'read', arg: 'profile.cpuprofile', badge: '⚡ 2/2 超时回退', hot: true, streak: '2 / 2', whacks: '0 / 12', status: 'running', inflight: 'timeout 15s', log: '[warn] 监督模型超时/异常 → 静默降级至匹配语言的 fallbackStep', logType: 'warn' },
      { kind: 'notice', head: '⚡ whip-supervisor · static fallback', text: '你刚才只调了工具，没对用户说一个字。先用一两句中文告诉用户你在做什么、进展如何，再继续。', streak: '2 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[steer] 注入内置 fallbackStep 静态催促，主流程零阻塞', logType: 'ok' },
      { kind: 'reply', text: '已拿到构建耗时采样：72% 时间花在源码图标重复打包，正在查看配置文件确认缓存项。', streak: '0 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[assistant/message] 主模型开口汇报，silentStreak=0', logType: 'ok', footer: { type: 'ok', text: '监督故障无感兜底 · 绝不拖慢或中断主任务' } },
    ],
    en: [
      { kind: 'user', text: 'Profile why our build is slow.', streak: '0 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[turn/start] main session s1 started turn=4' },
      { kind: 'step', tool: 'bash', arg: 'npm run build -- --profile', badge: 'silent 1/2', streak: '1 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[assistant/message] step=1 tool-only, silentStreak=1' },
      { kind: 'step', tool: 'read', arg: 'profile.cpuprofile', badge: '⚡ fallback', hot: true, streak: '2 / 2', whacks: '0 / 12', status: 'running', inflight: 'timeout 15s', log: '[warn] supervisor timed out -> silently using language-matched fallback', logType: 'warn' },
      { kind: 'notice', head: '⚡ whip-supervisor · static fallback (en)', text: 'You have been calling tools without telling the user anything. Briefly summarize your progress in 1-2 sentences before continuing.', streak: '2 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[steer] English static fallback injected; zero interruption', logType: 'ok' },
      { kind: 'reply', text: 'Captured the profile: 72% of build time is spent re-bundling SVG icons. Checking cache options next.', streak: '0 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[assistant/message] main model reported progress, streak reset', logType: 'ok', footer: { type: 'ok', text: 'Zero-crash resilience · supervisor errors never block the turn' } },
    ],
  },
  off: {
    zh: [
      { kind: 'user', text: '帮我查一下鉴权测试为什么挂了，顺便直接修好。', streak: '—', whacks: 'disabled', status: 'running', inflight: '—', log: '[disabled] 未启用 dsh-whip-supervisor' },
      { kind: 'step', tool: 'read', arg: 'test/auth.test.ts', badge: '#1', streak: '1', whacks: '0', status: 'running', inflight: '—', log: '[assistant/message] 无正文，仅工具调用' },
      { kind: 'step', tool: 'grep', arg: 'verifyToken src/', badge: '#2', streak: '2', whacks: '0', status: 'running', inflight: '—', log: '[assistant/message] 无正文，仅工具调用' },
      { kind: 'step', tool: 'bash', arg: 'npm test -- auth [报错]', badge: '#3', streak: '3', whacks: '0', status: 'running', inflight: '—', log: '[assistant/message] 重复失败仍无人打断' },
      { kind: 'step', tool: 'edit', arg: 'src/auth.ts', badge: '#4', streak: '4', whacks: '0', status: 'running', inflight: '—', log: '[warn] 连续 4 步 0 字输出，用户只能盯着“深度求索中…”干等', logType: 'warn', footer: { type: 'warn', text: '无插件时连续沉默、重复踩坑且可能带着报错直接收尾' } },
    ],
    en: [
      { kind: 'user', text: 'Find why the auth tests fail and fix them directly.', streak: '—', whacks: 'disabled', status: 'running', inflight: '—', log: '[disabled] dsh-whip-supervisor is off' },
      { kind: 'step', tool: 'read', arg: 'test/auth.test.ts', badge: '#1', streak: '1', whacks: '0', status: 'running', inflight: '—', log: '[assistant/message] tool-only, no text' },
      { kind: 'step', tool: 'grep', arg: 'verifyToken src/', badge: '#2', streak: '2', whacks: '0', status: 'running', inflight: '—', log: '[assistant/message] tool-only, no text' },
      { kind: 'step', tool: 'bash', arg: 'npm test -- auth [ERR]', badge: '#3', streak: '3', whacks: '0', status: 'running', inflight: '—', log: '[assistant/message] failing retries continue unchecked' },
      { kind: 'step', tool: 'edit', arg: 'src/auth.ts', badge: '#4', streak: '4', whacks: '0', status: 'running', inflight: '—', log: '[warn] 4 consecutive silent steps; user sees zero visible text', logType: 'warn', footer: { type: 'warn', text: 'Without plugin: silent loops, unchecked thrashing, and risky turn endings' } },
    ],
  },
};

const INSTALL_CMDS = {
  cli: 'dsh plugin --profile web add dsh-whip-supervisor',
  npm: 'plugin_manager({ action: "install_bundle", target: "dsh-whip-supervisor", enabled: true })',
  github: 'plugin_manager({ action: "install_bundle", target: "github:caseclose/dsh-whip-supervisor", enabled: true })',
  local: 'plugin_manager({ action: "install_bundle", target: "/path/to/dsh-whip-supervisor", enabled: true })',
};

const PRESETS = {
  default: { provider: 'deepseek-account', model: 'deepseek-flash', language: 'auto', persona: 'whip', effort: 'off', silent: 2, silentMs: 60000, doom: 3, maxWhacks: 12, maxConsec: 3, cooldown: 30000, timeout: 15000, maxChars: 140, stepWhip: true, context: true, filler: true, verify: true, tiered: false, localRules: false, goal: true, alert: true, askUser: false, subagent: false, delegated: true },
  localRules: { provider: 'deepseek-account', model: 'deepseek-flash', language: 'auto', persona: 'whip', effort: 'off', silent: 2, silentMs: 60000, doom: 3, maxWhacks: 12, maxConsec: 3, cooldown: 30000, timeout: 15000, maxChars: 140, stepWhip: true, context: true, filler: true, verify: true, tiered: false, localRules: true, goal: true, alert: true, askUser: false, subagent: false, delegated: true },
  pmTiered: { provider: 'deepseek-account', model: 'deepseek-flash', language: 'auto', persona: 'pm', effort: 'off', silent: 2, silentMs: 60000, doom: 3, maxWhacks: 12, maxConsec: 3, cooldown: 30000, timeout: 15000, maxChars: 140, stepWhip: true, context: true, filler: true, verify: true, tiered: true, localRules: false, goal: true, alert: true, askUser: false, subagent: false, delegated: true },
  gentle: { provider: 'deepseek-account', model: 'deepseek-flash', language: 'auto', persona: 'gentle', effort: 'off', silent: 3, silentMs: 90000, doom: 3, maxWhacks: 3, maxConsec: 2, cooldown: 60000, timeout: 15000, maxChars: 140, stepWhip: true, context: true, filler: true, verify: true, tiered: false, localRules: false, goal: true, alert: true, askUser: false, subagent: false, delegated: true },
  turnOnly: { provider: 'deepseek-account', model: 'deepseek-flash', language: 'auto', persona: 'whip', effort: 'off', silent: 2, silentMs: 0, doom: 3, maxWhacks: 4, maxConsec: 2, cooldown: 30000, timeout: 15000, maxChars: 140, stepWhip: false, context: true, filler: true, verify: true, tiered: false, localRules: false, goal: true, alert: true, askUser: false, subagent: false, delegated: true },
  gateway: { provider: 'my-gateway', model: 'fast-chat-model', language: 'auto', persona: 'whip', effort: '', silent: 2, silentMs: 60000, doom: 3, maxWhacks: 12, maxConsec: 3, cooldown: 30000, timeout: 12000, maxChars: 140, stepWhip: true, context: true, filler: true, verify: true, tiered: false, localRules: false, goal: true, alert: true, askUser: false, subagent: false, delegated: true },
};

const params = new URLSearchParams(location.search);
let lang = params.get('lang') === 'en' ? 'en' : (localStorage.getItem('dsh-whip-lang') || 'zh');
let currentScene = 'step';
let simIndex = 0;
let simTimer = null;
let activePipe = 0;
let activeInstall = 'cli';

const $ = (id) => document.getElementById(id);

function updateThemeButton() {
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  $('themeToggle').textContent = dark ? '☀' : '☾';
}

function applyLang() {
  const dict = I18N[lang];
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  document.title = dict.title;
  $('langToggle').textContent = lang === 'zh' ? 'EN' : '中文';
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const k = el.getAttribute('data-i18n');
    if (dict[k] !== undefined) el.textContent = dict[k];
  });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => {
    const k = el.getAttribute('data-i18n-html');
    if (dict[k] !== undefined) el.innerHTML = dict[k];
  });
  renderPipeDetail();
  startScene(currentScene, true);
}

function renderPipeDetail() {
  $('pipeDetail').innerHTML = I18N[lang].pipeDetails[activePipe];
}

function renderSimStep(step, allStepsSoFar) {
  const dict = I18N[lang];
  const chat = $('simChat');
  let html = '';
  for (const item of allStepsSoFar) {
    if (item.kind === 'user') {
      html += `<div class="msg-user-wrap"><div class="msg-user">${item.text}</div></div>`;
    } else if (item.kind === 'step') {
      html += `<div class="msg-step"><div class="msg-step-left"><span class="step-dot"></span><span class="step-think">${dict.thinking}</span><span class="step-tool">${item.tool}</span><span class="step-arg">${item.arg}</span></div><span class="step-badge${item.hot ? ' hot' : ''}">${item.badge}</span></div>`;
    } else if (item.kind === 'notice') {
      html += `<div class="msg-notice"><div class="msg-notice-head"><span>${item.head}</span><span>form: "notice"</span></div><div class="msg-notice-body">${item.text}</div></div>`;
    } else if (item.kind === 'reply') {
      html += `<div class="msg-reply"><div class="msg-reply-label">${dict.replyLabel}</div><div class="msg-reply-text">${item.text}</div></div>`;
    }
  }
  if (step.footer) {
    html += `<div class="sim-empty-note ${step.footer.type}">${step.footer.type === 'ok' ? '✓' : '!'} ${step.footer.text}</div>`;
  }
  chat.innerHTML = html;

  $('mStreak').textContent = step.streak;
  $('mStreak').className = 'metric-v' + (String(step.streak).startsWith('2') ? ' amber' : (String(step.streak).startsWith('0') ? ' green' : ''));
  $('mWhacks').textContent = step.whacks;
  $('mWhacks').className = 'metric-v' + (String(step.whacks).startsWith('1') ? ' amber' : '');
  $('mStatus').textContent = step.status;
  $('mInflight').textContent = step.inflight;
  $('mInflight').className = 'metric-v' + (step.inflight !== 'idle' && step.inflight !== '—' ? ' amber' : '');

  const logHtml = allStepsSoFar
    .map((s) => {
      const m = s.log.match(/^(\[[^\]]+\])\s*(.*)$/);
      const cls = s.logType ? ` ${s.logType}` : '';
      return m
        ? `<div class="sim-log-line"><span class="tag${cls}">${m[1]}</span> ${m[2]}</div>`
        : `<div class="sim-log-line">${s.log}</div>`;
    })
    .join('');
  const logBox = $('simLog');
  logBox.innerHTML = logHtml;
  logBox.scrollTop = logBox.scrollHeight;
}

function advanceSim() {
  const steps = SCENES[currentScene][lang];
  if (simIndex >= steps.length) {
    clearInterval(simTimer);
    simTimer = null;
    return;
  }
  simIndex += 1;
  renderSimStep(steps[simIndex - 1], steps.slice(0, simIndex));
  if (simIndex >= steps.length && simTimer) {
    clearInterval(simTimer);
    simTimer = null;
  }
}

function startScene(scene, instantLast = false) {
  currentScene = scene;
  clearInterval(simTimer);
  simTimer = null;
  document.querySelectorAll('.sim-tab').forEach((b) => b.classList.toggle('active', b.dataset.scene === scene));
  const steps = SCENES[scene][lang];
  if (instantLast) {
    simIndex = steps.length;
    renderSimStep(steps[simIndex - 1], steps);
    return;
  }
  simIndex = 1;
  renderSimStep(steps[0], steps.slice(0, 1));
  simTimer = setInterval(advanceSim, 1150);
}

function renderYaml() {
  const provider = $('cfgProvider').value.trim() || 'deepseek-account';
  const model = $('cfgModel').value.trim() || 'deepseek-flash';
  const language = $('cfgLanguage').value;
  const persona = $('cfgPersona').value;
  const effort = $('cfgEffort').value.trim();
  const silent = Number($('cfgSilent').value);
  const silentMs = Number($('cfgSilentMs').value);
  const doom = Number($('cfgDoom').value);
  const maxWhacks = Number($('cfgMaxWhacks').value);
  const maxConsec = Number($('cfgMaxConsec').value);
  const cooldown = Number($('cfgCooldown').value);
  const timeout = Number($('cfgTimeout').value);
  const maxChars = Number($('cfgMaxChars').value);
  const stepWhip = $('cfgStepWhip').checked;
  const context = $('cfgContext').checked;
  const filler = $('cfgFiller').checked;
  const verify = $('cfgVerify').checked;
  const tiered = $('cfgTiered').checked;
  const localRules = $('cfgLocalRules').checked;
  const goal = $('cfgGoal').checked;
  const alert = $('cfgAlert').checked;
  const askUser = $('cfgAskUser').checked;
  const subagent = $('cfgSubagent').checked;
  const delegated = $('cfgDelegated').checked;

  $('vSilent').textContent = silent;
  $('vSilentMs').textContent = silentMs;
  $('vDoom').textContent = doom;
  $('vMaxWhacks').textContent = maxWhacks;
  $('vMaxConsec').textContent = maxConsec;
  $('vCooldown').textContent = cooldown;
  $('vTimeout').textContent = timeout;
  $('vMaxChars').textContent = maxChars;

  const lines = [
    '- id: dsh-whip-supervisor',
    '  name: dsh-whip-supervisor',
    '  config:',
    '    enabled: true',
    `    provider: ${provider}`,
    `    model: ${model}`,
    `    reasoningEffort: ${effort === '' ? '""' : effort}`,
    `    language: ${language}`,
    `    persona: ${persona}`,
    `    contextAware: ${context}`,
    `    tieredEscalation: ${tiered}`,
    '    maxTokens: 160',
    '    temperature: 0.9',
    `    timeoutMs: ${timeout}`,
    `    maxWhacksPerTurn: ${maxWhacks}`,
    `    maxConsecutiveWhacks: ${maxConsec}`,
    `    cooldownMs: ${cooldown}`,
    `    silentStepsBeforeWhip: ${silent}`,
    `    silentMsBeforeWhip: ${silentMs}`,
    `    whipOnToolOnlyStep: ${stepWhip}`,
    `    ignoreFillerText: ${filler}`,
    `    doomLoopThreshold: ${doom}`,
    `    verifyOnToolError: ${verify}`,
    `    verifyGoalOnTurnEnd: ${goal}`,
    '    acceptanceCriteria: ""',
    `    alertUserOnGiveUp: ${alert}`,
    `    loopEscalation: ${askUser ? 'ask-user' : 'steer'}`,
    `    localRuleMode: ${localRules}`,
    `    watchSubagents: ${subagent}`,
    `    watchDelegatedWork: ${delegated}`,
    `    maxNudgeChars: ${maxChars}`,
  ];
  $('yamlOut').textContent = lines.join('\n');
}

function applyPreset(key) {
  const p = PRESETS[key];
  if (!p) return;
  $('cfgProvider').value = p.provider;
  $('cfgModel').value = p.model;
  $('cfgLanguage').value = p.language;
  $('cfgPersona').value = p.persona;
  $('cfgEffort').value = p.effort;
  $('cfgSilent').value = p.silent;
  $('cfgSilentMs').value = p.silentMs;
  $('cfgDoom').value = p.doom;
  $('cfgMaxWhacks').value = p.maxWhacks;
  $('cfgMaxConsec').value = p.maxConsec;
  $('cfgCooldown').value = p.cooldown;
  $('cfgTimeout').value = p.timeout;
  $('cfgMaxChars').value = p.maxChars;
  $('cfgStepWhip').checked = p.stepWhip;
  $('cfgContext').checked = p.context;
  $('cfgFiller').checked = p.filler;
  $('cfgVerify').checked = p.verify;
  $('cfgTiered').checked = p.tiered;
  $('cfgLocalRules').checked = p.localRules;
  $('cfgGoal').checked = p.goal;
  $('cfgAlert').checked = p.alert;
  $('cfgAskUser').checked = p.askUser;
  $('cfgSubagent').checked = p.subagent;
  $('cfgDelegated').checked = p.delegated;
  document.querySelectorAll('.preset-btn').forEach((b) => b.classList.toggle('active', b.dataset.preset === key));
  renderYaml();
}

async function copyText(text, btn, defaultKey) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  btn.textContent = I18N[lang].btnCopied;
  btn.classList.add('copied');
  setTimeout(() => {
    btn.textContent = I18N[lang][defaultKey];
    btn.classList.remove('copied');
  }, 1600);
}

// Wire events
$('themeToggle').addEventListener('click', () => {
  const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('dsh-whip-theme', next);
  updateThemeButton();
});

$('langToggle').addEventListener('click', () => {
  lang = lang === 'zh' ? 'en' : 'zh';
  localStorage.setItem('dsh-whip-lang', lang);
  applyLang();
});

document.querySelectorAll('.sim-tab').forEach((btn) => {
  btn.addEventListener('click', () => startScene(btn.dataset.scene, false));
});
$('simNext').addEventListener('click', () => {
  if (simTimer) { clearInterval(simTimer); simTimer = null; }
  advanceSim();
});
$('simReplay').addEventListener('click', () => startScene(currentScene, false));

document.querySelectorAll('.pipe-card').forEach((card) => {
  const select = () => {
    activePipe = Number(card.dataset.step);
    document.querySelectorAll('.pipe-card').forEach((c) => c.classList.toggle('active', c === card));
    renderPipeDetail();
  };
  card.addEventListener('click', select);
  card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(); } });
});

document.querySelectorAll('.install-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    activeInstall = tab.dataset.install;
    document.querySelectorAll('.install-tab').forEach((t) => t.classList.toggle('active', t === tab));
    $('installCmd').textContent = INSTALL_CMDS[activeInstall];
  });
});

$('copyInstall').addEventListener('click', () => copyText(INSTALL_CMDS[activeInstall], $('copyInstall'), 'btnCopy'));
$('copyYaml').addEventListener('click', () => copyText($('yamlOut').textContent, $('copyYaml'), 'btnCopyYaml'));

document.querySelectorAll('.preset-btn').forEach((btn) => {
  btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
});

[
  'cfgProvider', 'cfgModel', 'cfgLanguage', 'cfgPersona', 'cfgEffort',
  'cfgSilent', 'cfgSilentMs', 'cfgDoom', 'cfgMaxWhacks', 'cfgMaxConsec',
  'cfgCooldown', 'cfgTimeout', 'cfgMaxChars',
  'cfgStepWhip', 'cfgContext', 'cfgFiller', 'cfgVerify', 'cfgTiered', 'cfgLocalRules', 'cfgGoal', 'cfgAlert', 'cfgAskUser', 'cfgSubagent', 'cfgDelegated',
].forEach((id) => {
  const el = $(id);
  const onChange = () => {
    document.querySelectorAll('.preset-btn').forEach((b) => b.classList.remove('active'));
    renderYaml();
  };
  el.addEventListener('input', onChange);
  el.addEventListener('change', onChange);
});

async function loadStarCount() {
  try {
    const res = await fetch('https://api.github.com/repos/caseclose/dsh-whip-supervisor', {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) return;
    const data = await res.json();
    if (typeof data.stargazers_count === 'number' && data.stargazers_count > 0) {
      document.querySelectorAll('[data-star-count]').forEach((el) => {
        el.textContent = String(data.stargazers_count);
        el.hidden = false;
      });
    }
  } catch {
    /* optional enhancement */
  }
}

updateThemeButton();
renderYaml();
applyLang();
startScene('step', false);
loadStarCount();
