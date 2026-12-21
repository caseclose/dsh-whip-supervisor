const I18N = {
  zh: {
    title: 'dsh-whip-supervisor — DeepSeek Harness 监工鞭策插件',
    navSim: '实战演示',
    navFlow: '工作原理',
    navInstall: '安装',
    navBuilder: '配置生成',
    navSafety: '安全阀',
    navStar: '点个 Star',
    eyebrow: 'Host-only DeepSeek Harness 插件 · v0.2.1',
    heroTitle: '主模型只顾闷头干活？<br /><span class="accent">让监工模型抽它开口说话</span>',
    heroSub: '当主模型连续多步只思考、调工具，却不写任何用户可见文字时，独立监督模型会结合现场工具名（含 PTC 真实子工具）现写一句中文催促，通过 <code>agent.steer()</code> 作为 <code>notice</code> 注入上下文——支持设置页 GUI 配置、零运行时依赖、永不跨轮串扰。',
    ctaInstall: '立即安装插件',
    ctaStar: 'GitHub 点个 Star',
    ctaBuilder: '可视化生成配置',
    simKicker: 'Interactive Demo',
    simTitle: '现场看监工怎么抽醒主模型',
    simSub: '切换真实触发场景或关掉插件做对照，实时观察 <code>silentStreak</code>、连续熔断与 <code>notice</code> 注入。',
    tabStep: '① 步级触发（连续 2 步沉默）',
    tabTurn: '② 收尾拦截（turn-stopping）',
    tabFallback: '③ 监督异常静态兜底',
    tabOff: '对照组：无插件',
    btnNext: '下一步 →',
    btnReplay: '↻ 重播',
    inspectorTitle: '插件运行时状态',
    logTitle: '事件与日志追踪',
    flowKicker: 'How It Works',
    flowTitle: '紧凑四步流水线，不绕弯子',
    flowSub: '点击任意阶段查看底层实现细节、清洗规则与真实注入载荷。',
    p1Title: '监听与过滤',
    p1Desc: '订阅 <code>session/event</code>、<code>agent/turn-stopping</code> 与 <code>agent/disposed</code>，仅追踪主会话。',
    p1Pill: '跳过 subagent / side / depth > 0',
    p2Title: '双触发判定',
    p2Desc: '<strong>步级</strong>：连续 ≥2 步无正文且过 30s 冷却；<strong>收尾</strong>：结束前无正文即拦截（不受步级冷却）。',
    p2Pill: '开口清零连续计数 · 插话重置配额',
    p3Title: '独立监督与清洗',
    p3Desc: '调 <code>ctx.llm.stream()</code> 传入清洗后工具名（含 PTC 子工具）现写催促；压单行 ≤140 字。',
    p3Pill: '超时 / 异常 → 静态文案兜底',
    p4Title: '安全注入开口',
    p4Desc: '校验同轮未中止后由 <code>agent.steer()</code> 写入 <code>form: "notice"</code>，不伪造用户气泡。',
    p4Pill: '主模型下一步开口汇报',
    pipeDetails: [
      '<strong>阶段 01 · 事件过滤与内存回收</strong>：<code>isIgnoredSession()</code> 跳过所有 <code>subagent</code> 与 <code>side</code> 会话；每轮维护独立 <code>AbortController</code>，并在 <code>agent/disposed</code> 时清理 <code>states</code> 状态并中止在途请求。',
      '<strong>阶段 02 · 双触发器与长回合配额</strong>：可见 <code>text</code> 同时清零 <code>silentStreak</code> 与 <code>consecutiveWhacks</code>（默认连续无效 3 次熔断、单轮硬上限 12）；步级受 <code>cooldownMs</code>（30s）约束，<code>agent/turn-stopping</code> 不受步级冷却限制；中途人类 <code>user/message</code> steer 自动刷新配额。',
      '<strong>阶段 03 · PTC 子工具感知与清洗</strong>：监听 <code>tool/ptc-dispatch-start</code> 提取真实子工具名（取代 <code>run_code</code>），经 <code>sanitizeToolName()</code> 去换行并截断至 48 字符后送入 <code>ctx.llm.stream()</code>；<code>sanitizeNudge()</code> 清洗引号、角色前缀与加粗并压单行 ≤140 字，异常静默回退静态文案。',
      '<strong>阶段 04 · 防跨轮安全注入</strong>：注入前再次核验会话状态归属、轮次号、epoch 与 <code>agent.status === "running"</code>，通过 <code>agent.steer()</code> 注入 <code>form: "notice"</code>，杜绝旧轮催促串入新轮。',
    ],
    installKicker: 'Quick Install',
    installTitle: '一行命令装进 DeepSeek Harness',
    installSub: '支持 npm、GitHub 或本地检出；安装后可在设置页表单直接调整监督模型，开启 HMR 无需重启。',
    tabLocal: '本地路径',
    btnCopy: '复制',
    btnCopied: '已复制 ✓',
    installReq1: '<strong>环境要求</strong>：DSH <code>^0.3.0-rc.2</code> · Node.js <code>&gt;=20</code>',
    installReq2: '<strong>默认路由</strong>：<code>deepseek-account / deepseek-flash</code>（未登录可在设置页或 YAML 改任意 provider）',
    builderKicker: 'YAML Generator',
    builderTitle: '可视化配置生成器',
    builderSub: '挑选预设或自由调整参数，一键复制粘贴到 profile 的 <code>cordis.patch.yml</code>（或直接在 DSH 插件设置页表单填写）。',
    presetDefault: '标准默认',
    presetGentle: '温和提醒',
    presetTurnOnly: '仅收尾兜底',
    presetGateway: '自定义网关',
    lblStepToggle: '启用步级催促（whipOnToolOnlyStep）',
    btnCopyYaml: '复制 YAML',
    yamlWarn: '提示：按相同 id 覆盖配置时，会整体替换 config 对象，请保留完整字段。',
    safetyKicker: 'Safety Valves',
    safetyTitle: '六道安全阀，绝不抽疯、绝不串轮',
    safetySub: '单文件纯 ESM，零运行时依赖，配套 25 项 Node 原生单元测试与 GitHub Actions 持续验证。',
    sf1T: '双层频次与并发限制',
    sf1D: '连续无效 <code>maxConsecutiveWhacks</code>（3）次熔断、开口即重置；单轮硬上限 <code>12</code>，步级受 <code>cooldownMs</code> 约束，单会话单并发。',
    sf2T: '自动隔离派生会话',
    sf2D: '跳过 <code>subagent</code>、<code>side</code> 及 <code>delegationDepth &gt; 0</code> 会话，只服务面向用户的主对话。',
    sf3T: '独立超时与防跨轮取消',
    sf3D: '每轮独立 <code>AbortController</code>，<code>turn/end</code> 与切轮即刻中止在途调用并复核轮次，杜绝旧轮催促串入新轮。',
    sf4T: '故障静默回退兜底',
    sf4D: '监督模型返回 error、抛出异常或输出为空时永不抛错，自动回退内置静态中文文案。',
    sf5T: '会话销毁自动回收',
    sf5D: '监听 <code>agent/disposed</code> 清理会话状态并中止在途请求，长驻宿主零内存累积。',
    sf6T: '设置页热改与零依赖',
    sf6D: '全部字段支持 <code>.volatile()</code> 实时热改（<code>enabled: false</code> 即时停用）；整个核心仅一个 ESM 文件，零运行时依赖。',
    footerCopy: 'MIT License © caseclose',
    starBannerTitle: '替你抽醒了闷头干活的主模型？',
    starBannerSub: '欢迎去 GitHub 点个 Star，支持后续适配与更多 DeepSeek Harness 效率插件。',
    starBannerBtn: '在 GitHub 点个 Star',
    replyLabel: '主模型回复',
    thinking: '深度求索中…',
  },
  en: {
    title: 'dsh-whip-supervisor — DeepSeek Harness Supervisor Plugin',
    navSim: 'Live Demo',
    navFlow: 'Workflow',
    navInstall: 'Install',
    navBuilder: 'Config Builder',
    navSafety: 'Safety',
    navStar: 'Star',
    eyebrow: 'Host-only DeepSeek Harness Plugin · v0.2.1',
    heroTitle: 'Main model working in silence?<br /><span class="accent">Let a supervisor whip it awake</span>',
    heroSub: 'When the main model keeps thinking and calling tools with zero user-visible text, an independent supervisor model uses real tool names (including PTC sub-tools) to write a Chinese nudge and injects it via <code>agent.steer()</code> as a <code>notice</code> — Settings GUI schema included, zero runtime deps, zero cross-turn leaks.',
    ctaInstall: 'Install Plugin',
    ctaStar: 'Star on GitHub',
    ctaBuilder: 'Open Config Builder',
    simKicker: 'Interactive Demo',
    simTitle: 'Watch the supervisor nudge in action',
    simSub: 'Switch between real trigger scenarios or disable the plugin to compare <code>silentStreak</code>, circuit-breaker limits, and <code>notice</code> steering.',
    tabStep: '1. Step Trigger (2 silent steps)',
    tabTurn: '2. Turn-Stopping Catch',
    tabFallback: '3. Static Fallback on Error',
    tabOff: 'Control: No Plugin',
    btnNext: 'Next step →',
    btnReplay: '↻ Replay',
    inspectorTitle: 'Runtime State',
    logTitle: 'Event & Log Stream',
    flowKicker: 'How It Works',
    flowTitle: 'Compact four-stage pipeline',
    flowSub: 'Click any stage to inspect its exact runtime rules, sanitization steps, and steered payload.',
    p1Title: 'Watch & Filter',
    p1Desc: 'Subscribes to <code>session/event</code>, <code>agent/turn-stopping</code> &amp; <code>agent/disposed</code> for main sessions only.',
    p1Pill: 'Skip subagent / side / depth > 0',
    p2Title: 'Dual Triggers',
    p2Desc: '<strong>Step</strong>: ≥2 silent steps + 30s cooldown; <strong>Turn-end</strong>: catch silent close (no step cooldown).',
    p2Pill: 'Text resets streak · Steer resets quota',
    p3Title: 'Supervise & Clean',
    p3Desc: 'Calls <code>ctx.llm.stream()</code> with sanitized tools (incl. PTC sub-tools); 1 line ≤140 chars.',
    p3Pill: 'Timeout / error → static fallback',
    p4Title: 'Steer Notice',
    p4Desc: 'Re-verifies active turn &amp; injects <code>form: "notice"</code> via <code>agent.steer()</code> — never a user bubble.',
    p4Pill: 'Main model speaks next step',
    pipeDetails: [
      '<strong>Stage 01 · Filtering &amp; Cleanup</strong>: <code>isIgnoredSession()</code> skips subagents and side sessions; each turn owns an <code>AbortController</code>, and <code>agent/disposed</code> aborts in-flight calls and evicts the session from <code>states</code>.',
      '<strong>Stage 02 · Dual Triggers &amp; Long Turns</strong>: Visible <code>text</code> resets both <code>silentStreak</code> and <code>consecutiveWhacks</code> (circuit-breaker default 3, hard turn cap 12). Step triggers respect <code>cooldownMs</code> (30s) while <code>agent/turn-stopping</code> fires immediately; mid-turn human <code>user/message</code> steers refresh the quota.',
      '<strong>Stage 03 · PTC Sub-Tools &amp; Sanitizer</strong>: Listens to <code>tool/ptc-dispatch-start</code> for real sub-tool names instead of <code>run_code</code>, strips newlines/truncates to 48 chars via <code>sanitizeToolName()</code>, cleans model output with <code>sanitizeNudge()</code>, and falls back silently on failure.',
      '<strong>Stage 04 · Race-Safe Notice Steering</strong>: Re-checks session state identity, turn number, epoch, abort signals, and <code>agent.status === "running"</code> right before <code>agent.steer()</code> so stale turns never leak into new ones.',
    ],
    installKicker: 'Quick Install',
    installTitle: 'Install into DeepSeek Harness in one line',
    installSub: 'Install from npm, GitHub, or a local checkout. Edit supervisor model directly in DSH Settings; HMR activates without restart.',
    tabLocal: 'Local path',
    btnCopy: 'Copy',
    btnCopied: 'Copied ✓',
    installReq1: '<strong>Requirements</strong>: DSH <code>^0.3.0-rc.2</code> · Node.js <code>&gt;=20</code>',
    installReq2: '<strong>Default route</strong>: <code>deepseek-account / deepseek-flash</code> (switch anytime in Settings UI or YAML)',
    builderKicker: 'YAML Generator',
    builderTitle: 'Interactive config builder',
    builderSub: 'Pick a preset or tweak sliders, then copy straight into your profile <code>cordis.patch.yml</code> (or edit via DSH Settings UI).',
    presetDefault: 'Default',
    presetGentle: 'Gentle',
    presetTurnOnly: 'Turn-end only',
    presetGateway: 'Custom gateway',
    lblStepToggle: 'Enable step-level nudges (whipOnToolOnlyStep)',
    btnCopyYaml: 'Copy YAML',
    yamlWarn: 'Note: overriding by matching id replaces the entire config object — keep all options you need.',
    safetyKicker: 'Safety Valves',
    safetyTitle: 'Six guardrails built in from day one',
    safetySub: 'Plain single-file ESM, zero runtime dependencies, backed by 25 native Node unit tests on GitHub Actions.',
    sf1T: 'Two-tier rate & concurrency caps',
    sf1D: 'Circuit-breaks after <code>maxConsecutiveWhacks</code> (3) silent nudges, resets on visible text, caps at <code>12</code> per turn, <code>cooldownMs</code> on step triggers, 1 in-flight per session.',
    sf2T: 'Strict session isolation',
    sf2D: 'Ignores <code>subagent</code>, <code>side</code>, and <code>delegationDepth &gt; 0</code> sessions automatically.',
    sf3T: 'Timeout & anti-race cancellation',
    sf3D: 'Per-turn <code>AbortController</code> cancelled on <code>turn/end</code> or new turn, with state-identity checks before steering so stale nudges never leak.',
    sf4T: 'Silent static fallback',
    sf4D: 'Supervisor stream errors, thrown exceptions, or empty outputs never crash — built-in static lines take over.',
    sf5T: 'Session disposal cleanup',
    sf5D: 'Listens to <code>agent/disposed</code> to abort in-flight calls and evict session state with zero memory accumulation.',
    sf6T: 'Live Settings UI & 0 runtime deps',
    sf6D: 'All schema fields are <code>.volatile()</code> for instant live edits (including <code>enabled: false</code>); plain single-file ESM with zero runtime deps.',
    footerCopy: 'MIT License © caseclose',
    starBannerTitle: 'Did it whip your silent model into talking?',
    starBannerSub: 'Drop a Star on GitHub to support future updates and more DeepSeek Harness plugins.',
    starBannerBtn: 'Star on GitHub',
    replyLabel: 'Main model',
    thinking: 'Thinking…',
  },
};

const SCENES = {
  step: {
    zh: [
      { kind: 'user', text: '帮我查一下鉴权测试为什么挂了，顺便直接修好。', streak: '0 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[turn/start] 主会话 s1 启动 turn=1' },
      { kind: 'step', tool: 'read', arg: 'test/auth.test.ts', badge: '沉默 1/2', streak: '1 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[assistant/message] step=1 仅含 tool-call(read)，silentStreak=1' },
      { kind: 'step', tool: 'grep', arg: 'verifyToken src/', badge: '⚡ 2/2 触发', hot: true, streak: '2 / 2', whacks: '0 / 12', status: 'running', inflight: 'calling LLM', log: '[trigger] silentStreak ≥ 2 且过步级冷却 → 调用 deepseek-flash', logType: 'warn' },
      { kind: 'notice', head: '⚡ whip-supervisor · notice (step)', text: '连续 2 步只调工具没说话，先用一两句中文告诉用户查到了什么，再继续。', streak: '2 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[steer] 校验同轮有效，注入 form="notice"，whacks=1/12 (consec=1/3)', logType: 'warn' },
      { kind: 'reply', text: '已定位问题：verifyToken 漏掉了时钟偏移容差，导致边界用例失败。接下来先跑测试确认复现，再打补丁验证。', streak: '0 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[assistant/message] 检测到可见 text 块 → silentStreak 与 consecutiveWhacks 清零', logType: 'ok', footer: { type: 'ok', text: '沉默与连续计数均已清零 · 长回合后续仍可持续监工' } },
    ],
    en: [
      { kind: 'user', text: 'Find why the auth tests fail and fix them directly.', streak: '0 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[turn/start] main session s1 started turn=1' },
      { kind: 'step', tool: 'read', arg: 'test/auth.test.ts', badge: 'silent 1/2', streak: '1 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[assistant/message] step=1 tool-only(read), silentStreak=1' },
      { kind: 'step', tool: 'grep', arg: 'verifyToken src/', badge: '⚡ 2/2 whip', hot: true, streak: '2 / 2', whacks: '0 / 12', status: 'running', inflight: 'calling LLM', log: '[trigger] silentStreak >= 2 & step cooldown ok -> call deepseek-flash', logType: 'warn' },
      { kind: 'notice', head: '⚡ whip-supervisor · notice (step)', text: '连续 2 步只调工具没说话，先用一两句中文告诉用户查到了什么，再继续。', streak: '2 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[steer] active turn verified, notice injected, whacks=1/12 (consec=1/3)', logType: 'warn' },
      { kind: 'reply', text: 'Root cause located: verifyToken misses clock-skew tolerance on boundary tokens. Running the suite to reproduce before patching.', streak: '0 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[assistant/message] visible text received -> silentStreak & consecutiveWhacks reset', logType: 'ok', footer: { type: 'ok', text: 'Streak & consecutive counter reset · ready for long turns' } },
    ],
  },
  turn: {
    zh: [
      { kind: 'user', text: '把依赖里的旧版本锁文件更新一下。', streak: '0 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[turn/start] 主会话 s1 启动 turn=2' },
      { kind: 'step', tool: 'bash', arg: 'npm update && npm test', badge: '沉默 1/2', streak: '1 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[assistant/message] step=1 仅含 tool-call(bash)，尚未达步级阈值' },
      { kind: 'notice', head: '⚡ whip-supervisor · notice (turn-stopping)', text: '这一轮马上要结束了你还没对用户说一句话，立刻总结你改了什么、测试结果如何！', streak: '1 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[agent/turn-stopping] 最后一条无正文 → 立即拦住收尾（不受步级冷却限制）', logType: 'warn' },
      { kind: 'reply', text: '已更新 package-lock.json 中的依赖补丁版本，并重新跑完 20 项单元测试全部通过。', streak: '0 / 2', whacks: '1 / 12', status: 'idle', inflight: 'idle', log: '[turn/end] 本轮有可见总结文字，正常结束并中止本轮 AbortController', logType: 'ok', footer: { type: 'ok', text: '收尾拦截成功 · 杜绝“干完活一声不吭就结束”' } },
    ],
    en: [
      { kind: 'user', text: 'Update outdated patch versions in the lockfile.', streak: '0 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[turn/start] main session s1 started turn=2' },
      { kind: 'step', tool: 'bash', arg: 'npm update && npm test', badge: 'silent 1/2', streak: '1 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[assistant/message] step=1 tool-only(bash), below step threshold' },
      { kind: 'notice', head: '⚡ whip-supervisor · notice (turn-stopping)', text: '这一轮马上要结束了你还没对用户说一句话，立刻总结你改了什么、测试结果如何！', streak: '1 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[agent/turn-stopping] last message silent -> steer immediately (no step cooldown)', logType: 'warn' },
      { kind: 'reply', text: 'Updated patch dependencies in package-lock.json and verified all 20 unit tests pass.', streak: '0 / 2', whacks: '1 / 12', status: 'idle', inflight: 'idle', log: '[turn/end] visible summary delivered, closing cleanly', logType: 'ok', footer: { type: 'ok', text: 'Silent turn ending caught · extra summary step completed' } },
    ],
  },
  fallback: {
    zh: [
      { kind: 'user', text: '分析下构建慢的原因。', streak: '0 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[turn/start] 主会话 s1 启动 turn=3' },
      { kind: 'step', tool: 'bash', arg: 'npm run build -- --profile', badge: '沉默 1/2', streak: '1 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[assistant/message] step=1 仅调工具，silentStreak=1' },
      { kind: 'step', tool: 'read', arg: 'profile.cpuprofile', badge: '⚡ 2/2 超时回退', hot: true, streak: '2 / 2', whacks: '0 / 12', status: 'running', inflight: 'timeout 15s', log: '[warn] 监督模型超时/异常 → 静默降级至 fallbackStep，绝不抛错', logType: 'warn' },
      { kind: 'notice', head: '⚡ whip-supervisor · static fallback', text: '你刚才只调了工具，没对用户说一个字。先用一两句中文告诉用户你在做什么、进展如何，再继续。', streak: '2 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[steer] 注入内置 fallbackStep 静态催促，主流程零阻塞', logType: 'ok' },
      { kind: 'reply', text: '已拿到构建耗时采样：72% 时间花在源码图标重复打包，正在查看配置文件确认缓存项。', streak: '0 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[assistant/message] 主模型开口汇报，silentStreak=0', logType: 'ok', footer: { type: 'ok', text: '监督故障无感兜底 · 绝不拖慢或中断主任务' } },
    ],
    en: [
      { kind: 'user', text: 'Profile why our build is slow.', streak: '0 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[turn/start] main session s1 started turn=3' },
      { kind: 'step', tool: 'bash', arg: 'npm run build -- --profile', badge: 'silent 1/2', streak: '1 / 2', whacks: '0 / 12', status: 'running', inflight: 'idle', log: '[assistant/message] step=1 tool-only, silentStreak=1' },
      { kind: 'step', tool: 'read', arg: 'profile.cpuprofile', badge: '⚡ fallback', hot: true, streak: '2 / 2', whacks: '0 / 12', status: 'running', inflight: 'timeout 15s', log: '[warn] supervisor timed out -> silently using fallbackStep', logType: 'warn' },
      { kind: 'notice', head: '⚡ whip-supervisor · static fallback', text: '你刚才只调了工具，没对用户说一个字。先用一两句中文告诉用户你在做什么、进展如何，再继续。', streak: '2 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[steer] built-in static fallback injected; zero interruption', logType: 'ok' },
      { kind: 'reply', text: 'Captured the profile: 72% of build time is spent re-bundling SVG icons. Checking cache options next.', streak: '0 / 2', whacks: '1 / 12', status: 'running', inflight: 'idle', log: '[assistant/message] main model reported progress, streak reset', logType: 'ok', footer: { type: 'ok', text: 'Zero-crash resilience · supervisor errors never block the turn' } },
    ],
  },
  off: {
    zh: [
      { kind: 'user', text: '帮我查一下鉴权测试为什么挂了，顺便直接修好。', streak: '—', whacks: 'disabled', status: 'running', inflight: '—', log: '[disabled] 未启用 dsh-whip-supervisor' },
      { kind: 'step', tool: 'read', arg: 'test/auth.test.ts', badge: '#1', streak: '1', whacks: '0', status: 'running', inflight: '—', log: '[assistant/message] 无正文，仅工具调用' },
      { kind: 'step', tool: 'grep', arg: 'verifyToken src/', badge: '#2', streak: '2', whacks: '0', status: 'running', inflight: '—', log: '[assistant/message] 无正文，仅工具调用' },
      { kind: 'step', tool: 'bash', arg: 'npm test -- auth', badge: '#3', streak: '3', whacks: '0', status: 'running', inflight: '—', log: '[assistant/message] 无正文，仅工具调用' },
      { kind: 'step', tool: 'edit', arg: 'src/auth.ts', badge: '#4', streak: '4', whacks: '0', status: 'running', inflight: '—', log: '[warn] 连续 4 步 0 字输出，用户只能盯着“深度求索中…”干等', logType: 'warn', footer: { type: 'warn', text: '无插件时连续 4 步 0 字可见输出，甚至可能静默收尾' } },
    ],
    en: [
      { kind: 'user', text: 'Find why the auth tests fail and fix them directly.', streak: '—', whacks: 'disabled', status: 'running', inflight: '—', log: '[disabled] dsh-whip-supervisor is off' },
      { kind: 'step', tool: 'read', arg: 'test/auth.test.ts', badge: '#1', streak: '1', whacks: '0', status: 'running', inflight: '—', log: '[assistant/message] tool-only, no text' },
      { kind: 'step', tool: 'grep', arg: 'verifyToken src/', badge: '#2', streak: '2', whacks: '0', status: 'running', inflight: '—', log: '[assistant/message] tool-only, no text' },
      { kind: 'step', tool: 'bash', arg: 'npm test -- auth', badge: '#3', streak: '3', whacks: '0', status: 'running', inflight: '—', log: '[assistant/message] tool-only, no text' },
      { kind: 'step', tool: 'edit', arg: 'src/auth.ts', badge: '#4', streak: '4', whacks: '0', status: 'running', inflight: '—', log: '[warn] 4 consecutive silent steps; user sees zero visible text', logType: 'warn', footer: { type: 'warn', text: 'Without plugin: 4 silent steps and risk of closing with no text' } },
    ],
  },
};

const INSTALL_CMDS = {
  npm: 'plugin_manager({ action: "install_bundle", target: "dsh-whip-supervisor", enabled: true })',
  github: 'plugin_manager({ action: "install_bundle", target: "github:caseclose/dsh-whip-supervisor", enabled: true })',
  local: 'plugin_manager({ action: "install_bundle", target: "/path/to/dsh-whip-supervisor", enabled: true })',
};

const PRESETS = {
  default: { provider: 'deepseek-account', model: 'deepseek-flash', effort: 'off', silent: 2, maxWhacks: 12, maxConsec: 3, cooldown: 30000, timeout: 15000, maxChars: 140, stepWhip: true },
  gentle: { provider: 'deepseek-account', model: 'deepseek-flash', effort: 'off', silent: 3, maxWhacks: 3, maxConsec: 2, cooldown: 60000, timeout: 15000, maxChars: 140, stepWhip: true },
  turnOnly: { provider: 'deepseek-account', model: 'deepseek-flash', effort: 'off', silent: 2, maxWhacks: 1, maxConsec: 1, cooldown: 30000, timeout: 15000, maxChars: 140, stepWhip: false },
  gateway: { provider: 'my-gateway', model: 'fast-chat-model', effort: '', silent: 2, maxWhacks: 12, maxConsec: 3, cooldown: 30000, timeout: 12000, maxChars: 140, stepWhip: true },
};

const params = new URLSearchParams(location.search);
let lang = params.get('lang') === 'en' ? 'en' : (localStorage.getItem('dsh-whip-lang') || 'zh');
let currentScene = 'step';
let simIndex = 0;
let simTimer = null;
let activePipe = 0;
let activeInstall = 'npm';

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
  const effort = $('cfgEffort').value.trim();
  const silent = Number($('cfgSilent').value);
  const maxWhacks = Number($('cfgMaxWhacks').value);
  const maxConsec = Number($('cfgMaxConsec').value);
  const cooldown = Number($('cfgCooldown').value);
  const timeout = Number($('cfgTimeout').value);
  const maxChars = Number($('cfgMaxChars').value);
  const stepWhip = $('cfgStepWhip').checked;

  $('vSilent').textContent = silent;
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
    '    maxTokens: 160',
    '    temperature: 0.9',
    `    timeoutMs: ${timeout}`,
    `    maxWhacksPerTurn: ${maxWhacks}`,
    `    maxConsecutiveWhacks: ${maxConsec}`,
    `    cooldownMs: ${cooldown}`,
    `    silentStepsBeforeWhip: ${silent}`,
    `    whipOnToolOnlyStep: ${stepWhip}`,
    `    maxNudgeChars: ${maxChars}`,
  ];
  $('yamlOut').textContent = lines.join('\n');
}

function applyPreset(key) {
  const p = PRESETS[key];
  if (!p) return;
  $('cfgProvider').value = p.provider;
  $('cfgModel').value = p.model;
  $('cfgEffort').value = p.effort;
  $('cfgSilent').value = p.silent;
  $('cfgMaxWhacks').value = p.maxWhacks;
  $('cfgMaxConsec').value = p.maxConsec;
  $('cfgCooldown').value = p.cooldown;
  $('cfgTimeout').value = p.timeout;
  $('cfgMaxChars').value = p.maxChars;
  $('cfgStepWhip').checked = p.stepWhip;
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

['cfgProvider', 'cfgModel', 'cfgEffort', 'cfgSilent', 'cfgMaxWhacks', 'cfgMaxConsec', 'cfgCooldown', 'cfgTimeout', 'cfgMaxChars', 'cfgStepWhip'].forEach((id) => {
  $(id).addEventListener('input', () => {
    document.querySelectorAll('.preset-btn').forEach((b) => b.classList.remove('active'));
    renderYaml();
  });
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
