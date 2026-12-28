#!/usr/bin/env node
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '..');

const OWNER_REPO = 'caseclose/dsh-whip-supervisor';
const PKG_NAME = 'dsh-whip-supervisor';
const UPSTREAM_DSH_REPO = 'deepseek-ai/deepseek-harness';
const UPSTREAM_DSH_NPM = '@deepseek-ai/dsh-base';
const AWESOME_PLUGINS_JSON = 'https://awesome-dsh-plugin.com/plugins.json';

const TRACKED_MARKETS = [
  { repo: 'awesome-dsh-plugin/awesome-dsh-plugin', number: 23647, label: 'awesome-dsh-plugin.com', group: 'listed' },
  { repo: 'Dominic789654/awesome-deepseek-harness', number: 937, label: 'awesome-deepseek-harness', group: 'listed' },
  { repo: 'losebird/dsh-plugin-market', number: 128, label: 'dsh-plugin-market', group: 'listed' },
  { repo: 'polang233/dsh-plugin-index', number: 1132, label: 'dsh-plugin-index', group: 'listed' },
  { repo: 'bruc3van/awesome-dsh-plugin-pro', number: 209, label: 'awesome-dsh-plugin-pro', group: 'listed' },
  { repo: 'dshworks/awesome-dsh-plugins', number: 304, label: 'dshworks', group: 'listed' },
  { repo: 'dshplugin/dsh-plugin-hub', number: 1158, label: 'dsh-plugin.org', group: 'needs-action' },
  { repo: 'dsh-pluginmarket/metadata', number: 12229, label: 'dsh-pluginmarket', group: 'pending' },
  { repo: 'zhu1090093659/dsh-community-plugins', number: 316, label: 'dsh-community-plugins', group: 'pending' },
  { repo: 'imsai-sh/awesome-deepseek-harness-plugins', number: 1239, label: 'imsai-sh', group: 'pending' },
  { repo: 'AdamPlatin123/dsh-plugin-radar', number: 2157, label: 'dsh-plugin-radar', group: 'pending' },
  { repo: 'beancookie/awesome-dsh-plugin', number: 353, label: 'beancookie', group: 'pending' },
  { repo: 'kejixiaoliang/awesome-dsh-plugins', number: 294, label: 'kejixiaoliang', group: 'pending' },
];

const API_WATCH_KEYWORDS = [
  'session/event',
  'turn-stopping',
  'agent/paused',
  'agent/resumed',
  'agent/disposed',
  'ptc',
  'tool/result',
  'engines.dsh',
  'manifest',
  'schemastery',
  'steer',
  'llm.stream',
  'breaking',
  'session v',
  'plugin',
  'cordis',
  'compat',
  'repeat-tool',
];

function parseArgs(argv) {
  const out = { json: '', markdown: '', prevJson: '', failOnCritical: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--json' && argv[i + 1]) out.json = argv[++i];
    else if (a === '--markdown' && argv[i + 1]) out.markdown = argv[++i];
    else if (a === '--prev-json' && argv[i + 1]) out.prevJson = argv[++i];
    else if (a === '--fail-on-critical') out.failOnCritical = true;
  }
  return out;
}

// --- Minimal accurate SemVer parser & range evaluator (includePrerelease: true, matching DSH preflight) ---
function parseSemver(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^(?:dsh-)?v/i, '');
  const m = cleaned.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/);
  if (!m) return null;
  const prerelease = m[4]
    ? m[4].split('.').map((p) => (/^\d+$/.test(p) ? Number(p) : p))
    : [];
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), prerelease, raw: cleaned };
}

function compareSemver(a, b) {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  if (a.patch !== b.patch) return a.patch - b.patch;
  const ap = a.prerelease;
  const bp = b.prerelease;
  if (ap.length === 0 && bp.length === 0) return 0;
  if (ap.length === 0) return 1;
  if (bp.length === 0) return -1;
  const len = Math.max(ap.length, bp.length);
  for (let i = 0; i < len; i += 1) {
    if (i >= ap.length) return -1;
    if (i >= bp.length) return 1;
    const x = ap[i];
    const y = bp[i];
    if (x === y) continue;
    const xn = typeof x === 'number';
    const yn = typeof y === 'number';
    if (xn && yn) return x - y;
    if (xn) return -1;
    if (yn) return 1;
    return x < y ? -1 : 1;
  }
  return 0;
}

function expandShorthandComparator(token) {
  const t = token.trim();
  if (!t || t === '*' || t === 'x' || t === 'X') return [];
  if (t.startsWith('^')) {
    const v = parseSemver(t.slice(1));
    if (!v) return null;
    let upper;
    if (v.major > 0) upper = { major: v.major + 1, minor: 0, patch: 0, prerelease: [0] };
    else if (v.minor > 0) upper = { major: 0, minor: v.minor + 1, patch: 0, prerelease: [0] };
    else upper = { major: 0, minor: 0, patch: v.patch + 1, prerelease: [0] };
    return [{ op: '>=', v }, { op: '<', v: upper }];
  }
  if (t.startsWith('~')) {
    const v = parseSemver(t.slice(1));
    if (!v) return null;
    const upper = { major: v.major, minor: v.minor + 1, patch: 0, prerelease: [0] };
    return [{ op: '>=', v }, { op: '<', v: upper }];
  }
  const m = t.match(/^(>=|<=|>|<|=)?\s*(.+)$/);
  if (!m) return null;
  const v = parseSemver(m[2]);
  if (!v) return null;
  return [{ op: m[1] || '=', v }];
}

function satisfiesRange(versionStr, rangeStr) {
  const target = parseSemver(versionStr);
  if (!target || typeof rangeStr !== 'string' || !rangeStr.trim()) return null;
  const branches = rangeStr.split('||').map((s) => s.trim()).filter(Boolean);
  for (const branch of branches) {
    const tokens = branch.split(/\s+/).filter(Boolean);
    let ok = true;
    for (const tok of tokens) {
      const comps = expandShorthandComparator(tok);
      if (!comps) {
        ok = false;
        break;
      }
      for (const { op, v } of comps) {
        const cmp = compareSemver(target, v);
        if (op === '>=' && !(cmp >= 0)) ok = false;
        else if (op === '<=' && !(cmp <= 0)) ok = false;
        else if (op === '>' && !(cmp > 0)) ok = false;
        else if (op === '<' && !(cmp < 0)) ok = false;
        else if (op === '=' && !(cmp === 0)) ok = false;
        if (!ok) break;
      }
      if (!ok) break;
    }
    if (ok) return true;
  }
  return false;
}

// --- HTTP helpers ---
const GH_TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';

async function fetchJson(url, { github = false, timeoutMs = 15000 } = {}) {
  const headers = {
    'User-Agent': 'dsh-whip-supervisor-monitor/1.0',
    Accept: github ? 'application/vnd.github+json' : 'application/json',
  };
  if (github && GH_TOKEN) {
    headers.Authorization = `Bearer ${GH_TOKEN}`;
  }
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(new Error(`timeout ${timeoutMs}ms`)), timeoutMs);
  try {
    const res = await fetch(url, { headers, signal: ac.signal });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch { data = text; }
    if (!res.ok) {
      return { ok: false, status: res.status, error: typeof data === 'object' && data?.message ? data.message : `HTTP ${res.status}`, data };
    }
    return { ok: true, status: res.status, data };
  } catch (err) {
    return { ok: false, status: 0, error: String(err?.message ?? err), data: null };
  } finally {
    clearTimeout(timer);
  }
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const cur = idx++;
      results[cur] = await fn(items[cur], cur);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

function excerpt(text, max = 140) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, max - 1).trimEnd() + '…';
}

function scanReleaseNotes(body) {
  const lower = String(body ?? '').toLowerCase();
  const hits = [];
  for (const kw of API_WATCH_KEYWORDS) {
    if (lower.includes(kw.toLowerCase())) hits.push(kw);
  }
  return hits;
}

async function fetchMarketItem(item) {
  // GitHub's /issues/{number} endpoint works for both Issues and Pull Requests
  const endpoint = `https://api.github.com/repos/${item.repo}/issues/${item.number}`;
  const res = await fetchJson(endpoint, { github: true });
  if (!res.ok) {
    return {
      ...item,
      key: `${item.repo}#${item.number}`,
      status: 'fetch-error',
      error: res.error,
      comments: 0,
      updatedAt: '',
      url: `https://github.com/${item.repo}/issues/${item.number}`,
      lastComment: null,
    };
  }
  const d = res.data;
  const isPr = Boolean(d.pull_request);
  const mergedAt = d.pull_request?.merged_at ?? '';
  const merged = Boolean(mergedAt);
  const status = merged ? 'merged' : String(d.state || 'unknown');
  const commentsCount = Number(d.comments ?? 0);
  let lastComment = null;
  let reviewsCount = 0;
  let latestReview = null;
  let mergeable = null;
  let mergeableState = '';

  const extraTasks = [];
  if (commentsCount > 0) {
    extraTasks.push(
      fetchJson(
        `https://api.github.com/repos/${item.repo}/issues/${item.number}/comments?per_page=100`,
        { github: true },
      ).then((cRes) => {
        if (cRes.ok && Array.isArray(cRes.data) && cRes.data.length > 0) {
          const last = cRes.data[cRes.data.length - 1];
          lastComment = {
            author: last.user?.login ?? 'unknown',
            createdAt: last.created_at ?? '',
            body: excerpt(last.body ?? '', 120),
          };
        }
      }),
    );
  }
  if (isPr && status === 'open') {
    extraTasks.push(
      fetchJson(
        `https://api.github.com/repos/${item.repo}/pulls/${item.number}/reviews?per_page=100`,
        { github: true },
      ).then((rRes) => {
        if (rRes.ok && Array.isArray(rRes.data)) {
          const submitted = rRes.data.filter((r) => r && r.state && r.state !== 'PENDING');
          reviewsCount = submitted.length;
          if (submitted.length > 0) {
            const last = submitted[submitted.length - 1];
            latestReview = {
              author: last.user?.login ?? 'unknown',
              state: String(last.state),
              submittedAt: last.submitted_at ?? '',
              body: excerpt(last.body ?? '', 120),
            };
          }
        }
      }),
    );
    extraTasks.push(
      fetchJson(
        `https://api.github.com/repos/${item.repo}/pulls/${item.number}`,
        { github: true },
      ).then((pRes) => {
        if (pRes.ok && pRes.data) {
          mergeable = typeof pRes.data.mergeable === 'boolean' ? pRes.data.mergeable : null;
          mergeableState = String(pRes.data.mergeable_state ?? '');
        }
      }),
    );
  }
  if (extraTasks.length > 0) await Promise.all(extraTasks);

  return {
    ...item,
    type: isPr ? 'pr' : 'issue',
    key: `${item.repo}#${item.number}`,
    status,
    title: d.title ?? '',
    comments: commentsCount,
    reviewsCount,
    latestReview,
    mergeable,
    mergeableState,
    updatedAt: d.updated_at ?? '',
    mergedAt,
    url: d.html_url ?? `https://github.com/${item.repo}/issues/${item.number}`,
    lastComment,
  };
}

function buildAlerts(report, prev) {
  const alerts = [];
  const push = (severity, code, message) => alerts.push({ severity, code, message });

  // 1. DSH compatibility
  if (report.dsh.latestRelease && report.dsh.compatibleWithLatestRelease === false) {
    push(
      'critical',
      `dsh-incompatible:${report.dsh.latestRelease.version}:${report.local.enginesDsh}`,
      `插件 engines.dsh (${report.local.enginesDsh}) 不兼容最新 DSH Release ${report.dsh.latestRelease.version}，需要尽快适配发版`,
    );
  }
  if (report.dsh.npmBaseLatest && report.dsh.compatibleWithNpmBase === false) {
    push(
      'critical',
      `dsh-base-incompatible:${report.dsh.npmBaseLatest}:${report.local.enginesDsh}`,
      `插件 engines.dsh (${report.local.enginesDsh}) 不兼容最新 @deepseek-ai/dsh-base@${report.dsh.npmBaseLatest}`,
    );
  }

  // 2. New upstream DSH release since previous snapshot
  if (prev?.dsh?.latestRelease?.version && report.dsh.latestRelease?.version
    && prev.dsh.latestRelease.version !== report.dsh.latestRelease.version) {
    const kwText = report.dsh.latestRelease.apiKeywordHits.length > 0
      ? `（命中插件关键词：${report.dsh.latestRelease.apiKeywordHits.join(', ')}）`
      : '';
    push(
      'warning',
      `dsh-new-release:${report.dsh.latestRelease.version}`,
      `上游 DeepSeek Harness 发布新版本 ${report.dsh.latestRelease.version}（上次为 ${prev.dsh.latestRelease.version}）${kwText}`,
    );
  }
  if (prev?.dsh?.npmBaseLatest && report.dsh.npmBaseLatest
    && prev.dsh.npmBaseLatest !== report.dsh.npmBaseLatest) {
    push(
      'warning',
      `dsh-base-new-version:${report.dsh.npmBaseLatest}`,
      `@deepseek-ai/dsh-base 升级到 ${report.dsh.npmBaseLatest}（上次为 ${prev.dsh.npmBaseLatest}）`,
    );
  }

  // 3. Publish channels sync (local vs npm vs GitHub Release vs .tgz vs awesome-dsh-plugin.com)
  if (report.channels.npmVersion && report.channels.npmVersion !== report.local.version) {
    push(
      'warning',
      `npm-behind:${report.local.version}:${report.channels.npmVersion}`,
      `npm 版本 (${report.channels.npmVersion}) 与仓库 package.json (${report.local.version}) 不一致`,
    );
  }
  if (report.channels.githubReleaseTag) {
    const ghVer = report.channels.githubReleaseTag.replace(/^v/, '');
    if (ghVer !== report.local.version) {
      push(
        'warning',
        `gh-release-behind:${report.local.version}:${ghVer}`,
        `GitHub Release (${report.channels.githubReleaseTag}) 与仓库 package.json (${report.local.version}) 不一致`,
      );
    }
    if (!report.channels.githubReleaseHasTgz) {
      push(
        'warning',
        `gh-release-missing-tgz:${report.channels.githubReleaseTag}`,
        `GitHub Release ${report.channels.githubReleaseTag} 缺少 .tgz 附件，可能导致 awesome-dsh-plugin 等市场停留在旧 tarball`,
      );
    }
  }
  if (report.awesomeSite.found && report.channels.npmVersion
    && report.awesomeSite.version && report.awesomeSite.version !== report.channels.npmVersion) {
    push(
      'info',
      `awesome-site-lag:${report.awesomeSite.version}:${report.channels.npmVersion}`,
      `awesome-dsh-plugin.com 收录版本为 ${report.awesomeSite.version}，落后于 npm ${report.channels.npmVersion}`,
    );
  }

  // 4. Marketplace status / comment diffs
  const prevMarkets = new Map((prev?.markets ?? []).map((m) => [m.key, m]));
  for (const m of report.markets) {
    const pm = prevMarkets.get(m.key);
    if (!pm) continue;
    if (m.status !== 'fetch-error' && pm.status !== 'fetch-error' && m.status !== pm.status) {
      push(
        'warning',
        `market-status:${m.key}:${pm.status}->${m.status}`,
        `市场 ${m.label} (${m.key}) 状态变更：${pm.status} → ${m.status}`,
      );
    }
    if (m.status !== 'fetch-error' && pm.status !== 'fetch-error' && m.comments > pm.comments) {
      const who = m.lastComment ? `（最新评论 @${m.lastComment.author}: "${m.lastComment.body}"）` : '';
      push(
        'warning',
        `market-comment:${m.key}:${m.comments}`,
        `市场 ${m.label} (${m.key}) 新增评论（${pm.comments} → ${m.comments}）${who}`,
      );
    }
    const prevReviews = Number(pm.reviewsCount ?? 0);
    if (m.status !== 'fetch-error' && pm.status !== 'fetch-error' && Number(m.reviewsCount ?? 0) > prevReviews) {
      const rev = m.latestReview
        ? `（@${m.latestReview.author} [${m.latestReview.state}]${m.latestReview.body ? `: "${m.latestReview.body}"` : ''}）`
        : '';
      push(
        'warning',
        `market-review:${m.key}:${m.reviewsCount}`,
        `市场 ${m.label} (${m.key}) 新增 PR Review（${prevReviews} → ${m.reviewsCount}）${rev}`,
      );
    }
  }
  for (const m of report.markets) {
    if (m.status === 'open' && (m.mergeable === false || m.mergeableState === 'dirty')) {
      push(
        'warning',
        `market-conflict:${m.key}`,
        `市场 PR ${m.label} (${m.key}) 存在合并冲突，需要 rebase / 解决冲突`,
      );
    }
  }

  // 5. Own repo issues / PRs & external mentions
  if (prev?.ownRepo) {
    if (report.ownRepo.openIssues > prev.ownRepo.openIssues) {
      push(
        'info',
        `own-issues:${report.ownRepo.openIssues}`,
        `本仓库 Open Issues 增加：${prev.ownRepo.openIssues} → ${report.ownRepo.openIssues}`,
      );
    }
    if (report.ownRepo.openPrs > prev.ownRepo.openPrs) {
      push(
        'info',
        `own-prs:${report.ownRepo.openPrs}`,
        `本仓库 Open PRs 增加：${prev.ownRepo.openPrs} → ${report.ownRepo.openPrs}`,
      );
    }
  }

  const prevMentions = new Set((prev?.externalMentions ?? []).map((x) => x.url));
  if (prev) {
    for (const mention of report.externalMentions) {
      if (!prevMentions.has(mention.url)) {
        push(
          'info',
          `new-mention:${mention.url}`,
          `发现新的外部 GitHub 提及：[${mention.repo}#${mention.number}](${mention.url}) — ${mention.title}`,
        );
      }
    }
  }

  return alerts;
}

function renderMarkdown(report) {
  const compatBadge = (v) => (v === true ? '✅ 兼容' : v === false ? '❌ 不兼容（硬阻塞）' : '⚠️ 未知');
  const statusIcon = (s) => {
    if (s === 'merged') return '🟣 merged';
    if (s === 'open') return '🟢 open';
    if (s === 'closed') return '⚪ closed';
    return '⚠️ error';
  };

  const lines = [];
  lines.push(`# DSH 版本兼容与插件市场巡检报告`);
  lines.push('');
  lines.push(`- **巡检时间 (UTC)**：\`${report.checkedAt}\``);
  lines.push(`- **仓库版本**：\`v${report.local.version}\` · **\`engines.dsh\`**：\`${report.local.enginesDsh}\``);
  lines.push(`- **本仓库指标**：⭐ ${report.ownRepo.stars ?? 'N/A'} · Open Issues: ${report.ownRepo.openIssues ?? 'N/A'} · Open PRs: ${report.ownRepo.openPrs ?? 'N/A'} · npm 近 30 天下载: ${report.channels.npmMonthlyDownloads ?? 'N/A'}`);
  lines.push('');

  if (report.alerts.length > 0) {
    lines.push('## 🚨 本次异动与待办提醒');
    lines.push('');
    for (const a of report.alerts) {
      const tag = a.severity === 'critical' ? '🔴 **CRITICAL**' : a.severity === 'warning' ? '🟠 **WARN**' : '🔵 **INFO**';
      lines.push(`- ${tag}：${a.message}`);
    }
    lines.push('');
  } else {
    lines.push('## ✅ 本次巡检结论');
    lines.push('');
    lines.push('暂无严重不兼容或新增异动，插件与最新 DSH 版本及各渠道状态正常。');
    lines.push('');
  }

  lines.push('## 1. 上游 DeepSeek Harness 兼容性');
  lines.push('');
  lines.push('| 检查项 | 最新版本 | 发布时间 | 兼容判定 |');
  lines.push('| :--- | :--- | :--- | :--- |');
  lines.push(`| GitHub 最新 Release (\`${UPSTREAM_DSH_REPO}\`) | \`${report.dsh.latestRelease?.version ?? 'N/A'}\` | ${report.dsh.latestRelease?.publishedAt?.slice(0, 10) ?? 'N/A'} | ${compatBadge(report.dsh.compatibleWithLatestRelease)} |`);
  lines.push(`| npm \`${UPSTREAM_DSH_NPM}\` | \`${report.dsh.npmBaseLatest ?? 'N/A'}\` | ${report.dsh.npmBaseModified?.slice(0, 10) ?? 'N/A'} | ${compatBadge(report.dsh.compatibleWithNpmBase)} |`);
  if (report.dsh.latestRelease?.apiKeywordHits?.length) {
    lines.push('');
    lines.push(`> 最新 Release Notes 命中的插件相关关键词：\`${report.dsh.latestRelease.apiKeywordHits.join('`, `')}\``);
  }
  lines.push('');

  lines.push('## 2. 发布渠道同步状态');
  lines.push('');
  lines.push('| 渠道 | 当前版本 | 关键状态 |');
  lines.push('| :--- | :--- | :--- |');
  lines.push(`| 仓库 \`package.json\` | \`${report.local.version}\` | \`engines.dsh: ${report.local.enginesDsh}\` |`);
  lines.push(`| npm (\`${PKG_NAME}\`) | \`${report.channels.npmVersion ?? 'N/A'}\` | 近 30 天下载：${report.channels.npmMonthlyDownloads ?? 'N/A'} |`);
  lines.push(`| GitHub Release | \`${report.channels.githubReleaseTag ?? 'N/A'}\` | \`.tgz\` 附件：${report.channels.githubReleaseHasTgz ? '✅ 已上传' : '❌ 缺失'} |`);
  lines.push(`| awesome-dsh-plugin.com | \`${report.awesomeSite.found ? report.awesomeSite.version : '未查到'}\` | 站点显示下载量：${report.awesomeSite.downloads ?? 'N/A'} · tarball：\`${report.awesomeSite.tarball ? report.awesomeSite.tarball.split('/').pop() : 'N/A'}\` |`);
  lines.push('');

  const summaryCounts = { merged: 0, open: 0, closed: 0, error: 0 };
  for (const m of report.markets) {
    if (m.status === 'merged') summaryCounts.merged += 1;
    else if (m.status === 'open') summaryCounts.open += 1;
    else if (m.status === 'closed') summaryCounts.closed += 1;
    else summaryCounts.error += 1;
  }

  lines.push(`## 3. 插件市场收录进度（共 ${report.markets.length} 个：merged ${summaryCounts.merged} · open ${summaryCounts.open} · closed ${summaryCounts.closed}）`);
  lines.push('');
  lines.push('| 市场 | 跟踪项 | 状态 | 评论/审查 | 最近更新 | 最新动态摘要 |');
  lines.push('| :--- | :--- | :--- | :---: | :--- | :--- |');
  for (const m of report.markets) {
    const revCount = Number(m.reviewsCount ?? 0);
    const countCell = m.type === 'pr' && m.status === 'open' ? `${m.comments} / ${revCount}r` : String(m.comments);
    const hasConflict = m.status === 'open' && (m.mergeable === false || m.mergeableState === 'dirty');
    const conflictPrefix = hasConflict ? '⚠️ 冲突 · ' : '';
    const useReview = m.latestReview && (!m.lastComment || (m.latestReview.submittedAt && m.latestReview.submittedAt >= (m.lastComment.createdAt || '')));
    let activityText = '—';
    if (useReview) {
      const stateTag = m.latestReview.state === 'CHANGES_REQUESTED'
        ? '🔴 CHANGES_REQUESTED'
        : m.latestReview.state === 'APPROVED'
          ? '✅ APPROVED'
          : m.latestReview.state;
      activityText = `[${stateTag}] @${m.latestReview.author}${m.latestReview.body ? `: ${m.latestReview.body.replace(/\|/g, '\\|')}` : ''}`;
    } else if (m.lastComment) {
      activityText = `@${m.lastComment.author}: ${m.lastComment.body.replace(/\|/g, '\\|')}`;
    }
    lines.push(`| ${m.label} | [#${m.number}](${m.url}) | ${statusIcon(m.status)} | ${countCell} | ${m.updatedAt ? m.updatedAt.slice(0, 10) : 'N/A'} | ${conflictPrefix}${activityText} |`);
  }
  lines.push('');

  if (report.externalMentions.length > 0) {
    lines.push('## 4. 其他外部 GitHub 提及');
    lines.push('');
    for (const x of report.externalMentions) {
      lines.push(`- [${x.repo}#${x.number}](${x.url}) (${x.state}) — ${x.title}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const pkg = JSON.parse(readFileSync(resolve(ROOT_DIR, 'package.json'), 'utf8'));
  const localVersion = String(pkg.version ?? '');
  const enginesDsh = String(pkg.engines?.dsh ?? '');

  let prev = null;
  if (args.prevJson && existsSync(args.prevJson)) {
    try {
      prev = JSON.parse(readFileSync(args.prevJson, 'utf8'));
    } catch {
      prev = null;
    }
  }

  const [
    dshReleasesRes,
    dshBaseNpmRes,
    ownNpmRes,
    ownNpmDlRes,
    ownRepoRes,
    ownRelRes,
    ownPrsRes,
    ownIssuesRes,
    awesomeRes,
    searchRes,
  ] = await Promise.all([
    fetchJson(`https://api.github.com/repos/${UPSTREAM_DSH_REPO}/releases?per_page=8`, { github: true }),
    fetchJson(`https://registry.npmjs.org/${encodeURIComponent(UPSTREAM_DSH_NPM)}`),
    fetchJson(`https://registry.npmjs.org/${encodeURIComponent(PKG_NAME)}`),
    fetchJson(`https://api.npmjs.org/downloads/point/last-month/${encodeURIComponent(PKG_NAME)}`),
    fetchJson(`https://api.github.com/repos/${OWNER_REPO}`, { github: true }),
    fetchJson(`https://api.github.com/repos/${OWNER_REPO}/releases/latest`, { github: true }),
    fetchJson(`https://api.github.com/repos/${OWNER_REPO}/pulls?state=open&per_page=30`, { github: true }),
    fetchJson(`https://api.github.com/repos/${OWNER_REPO}/issues?state=open&per_page=100`, { github: true }),
    fetchJson(AWESOME_PLUGINS_JSON, { timeoutMs: 12000 }),
    fetchJson(`https://api.github.com/search/issues?q=${encodeURIComponent(`"${PKG_NAME}"`)}&sort=updated&order=desc&per_page=30`, { github: true }),
  ]);

  const markets = await mapLimit(TRACKED_MARKETS, 4, fetchMarketItem);

  // Parse DSH releases
  let latestRelease = null;
  if (dshReleasesRes.ok && Array.isArray(dshReleasesRes.data) && dshReleasesRes.data.length > 0) {
    const valid = dshReleasesRes.data.filter((r) => !r.draft);
    const top = valid[0] ?? dshReleasesRes.data[0];
    if (top) {
      const ver = String(top.tag_name ?? '').replace(/^(?:dsh-)?v/i, '');
      latestRelease = {
        tag: top.tag_name,
        version: ver,
        prerelease: Boolean(top.prerelease),
        publishedAt: top.published_at ?? '',
        url: top.html_url ?? '',
        apiKeywordHits: scanReleaseNotes(top.body ?? ''),
      };
    }
  }

  // Parse @deepseek-ai/dsh-base latest (pick highest semver across dist-tags and versions)
  let npmBaseLatest = null;
  let npmBaseModified = '';
  if (dshBaseNpmRes.ok && dshBaseNpmRes.data) {
    const versions = Object.keys(dshBaseNpmRes.data.versions ?? {})
      .map((v) => parseSemver(v))
      .filter(Boolean)
      .sort(compareSemver);
    npmBaseLatest = versions.length > 0
      ? versions[versions.length - 1].raw
      : (dshBaseNpmRes.data['dist-tags']?.latest ?? null);
    npmBaseModified = dshBaseNpmRes.data.time?.[npmBaseLatest] ?? dshBaseNpmRes.data.time?.modified ?? '';
  }

  // Own release .tgz check
  const ghRelTag = ownRelRes.ok ? (ownRelRes.data?.tag_name ?? null) : null;
  const ghRelAssets = ownRelRes.ok && Array.isArray(ownRelRes.data?.assets) ? ownRelRes.data.assets : [];
  const ghRelHasTgz = ghRelAssets.some((a) => typeof a?.name === 'string' && a.name.endsWith('.tgz'));

  // awesome-dsh-plugin.com entry
  let awesomeSite = { found: false, version: null, downloads: null, tarball: null };
  if (awesomeRes.ok && awesomeRes.data) {
    const list = Array.isArray(awesomeRes.data)
      ? awesomeRes.data
      : (Array.isArray(awesomeRes.data.plugins) ? awesomeRes.data.plugins : []);
    const hit = list.find((p) => p && (p.name === PKG_NAME || p.id === PKG_NAME || p.packageName === PKG_NAME));
    if (hit) {
      awesomeSite = {
        found: true,
        version: hit.version ?? null,
        downloads: hit.downloads ?? hit.monthlyDownloads ?? null,
        tarball: hit.tarball ?? hit.dist?.tarball ?? null,
      };
    }
  }

  // External mentions outside tracked 13 & own repo
  const trackedKeys = new Set(TRACKED_MARKETS.map((m) => `${m.repo}#${m.number}`));
  const externalMentions = [];
  if (searchRes.ok && Array.isArray(searchRes.data?.items)) {
    for (const item of searchRes.data.items) {
      const repoUrl = String(item.repository_url ?? '');
      const repo = repoUrl.replace(/^https:\/\/api\.github\.com\/repos\//, '');
      const key = `${repo}#${item.number}`;
      if (!repo || repo === OWNER_REPO || trackedKeys.has(key)) continue;
      externalMentions.push({
        repo,
        number: item.number,
        state: item.state,
        title: excerpt(item.title ?? '', 100),
        url: item.html_url ?? '',
        updatedAt: item.updated_at ?? '',
      });
    }
  }

  const openPrCount = ownPrsRes.ok && Array.isArray(ownPrsRes.data) ? ownPrsRes.data.length : 0;
  let openIssues = null;
  if (ownIssuesRes.ok && Array.isArray(ownIssuesRes.data)) {
    openIssues = ownIssuesRes.data.filter(
      (i) => !i.pull_request && !(Array.isArray(i.labels) && i.labels.some((l) => l?.name === 'monitor')),
    ).length;
  } else if (ownRepoRes.ok) {
    const openIssuesRaw = Number(ownRepoRes.data?.open_issues_count ?? 0);
    openIssues = Math.max(0, openIssuesRaw - openPrCount);
  }

  const report = {
    checkedAt: new Date().toISOString(),
    local: { version: localVersion, enginesDsh },
    dsh: {
      latestRelease,
      npmBaseLatest,
      npmBaseModified,
      compatibleWithLatestRelease: latestRelease ? satisfiesRange(latestRelease.version, enginesDsh) : null,
      compatibleWithNpmBase: npmBaseLatest ? satisfiesRange(npmBaseLatest, enginesDsh) : null,
    },
    channels: {
      npmVersion: ownNpmRes.ok ? (ownNpmRes.data?.['dist-tags']?.latest ?? null) : null,
      npmMonthlyDownloads: ownNpmDlRes.ok ? (ownNpmDlRes.data?.downloads ?? null) : null,
      githubReleaseTag: ghRelTag,
      githubReleaseHasTgz: ghRelHasTgz,
    },
    ownRepo: {
      stars: ownRepoRes.ok ? (ownRepoRes.data?.stargazers_count ?? null) : null,
      forks: ownRepoRes.ok ? (ownRepoRes.data?.forks_count ?? null) : null,
      openIssues,
      openPrs: openPrCount,
    },
    awesomeSite,
    markets,
    externalMentions,
    alerts: [],
  };

  report.alerts = buildAlerts(report, prev);
  report.alertFingerprint = report.alerts.map((a) => a.code).sort().join('|');
  const prevAlertCodes = new Set((prev?.alerts ?? []).map((a) => a.code));
  report.newAlerts = report.alerts.filter((a) => !prevAlertCodes.has(a.code));

  const md = renderMarkdown(report);
  if (args.json) writeFileSync(args.json, JSON.stringify(report, null, 2) + '\n', 'utf8');
  if (args.markdown) writeFileSync(args.markdown, md + '\n', 'utf8');
  process.stdout.write(md + '\n');

  if (args.failOnCritical && report.alerts.some((a) => a.severity === 'critical')) {
    process.exitCode = 2;
  }
}

main().catch((err) => {
  console.error('monitor-dsh failed:', err);
  process.exitCode = 1;
});
