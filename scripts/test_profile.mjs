#!/usr/bin/env node
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import {
  MIN_DEPTH,
  MAX_DEPTH,
  SCORE_OPTIONS,
  targetDepthOf,
  roundDepth,
  normalizeModel,
  ancestorKeys,
  writeBackWeight,
  resolveEstimate,
  recordScore,
  catalogAtlas,
  findSimilarKeys,
  renderDashboardHtml,
  loadProfile,
  saveProfile,
} from './profile.mjs';

function fresh() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-profile-test-'));
  return { dir, file: path.join(dir, 'profile.json'), profile: { version: 1, entries: {} } };
}

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

test('五档体感是相对本张图的偏移，且夹在 2–6 阶', () => {
  assert.equal(targetDepthOf(2, 4), 3, '2 分：退一阶');
  assert.equal(targetDepthOf(4, 4), 4, '4 分：正合适，保持');
  assert.equal(targetDepthOf(6, 4), 5, '6 分：再深一阶');
  assert.equal(targetDepthOf(8, 3), 5, '8 分：跳过铺垫，深两阶');
  assert.equal(targetDepthOf(10, 2), 5, '10 分：深三阶');
  assert.equal(targetDepthOf(2, MIN_DEPTH), MIN_DEPTH);
  assert.equal(targetDepthOf(10, MAX_DEPTH), MAX_DEPTH);
  assert.equal(targetDepthOf(7, 3), null);
  for (const s of SCORE_OPTIONS) {
    for (let d = MIN_DEPTH; d <= MAX_DEPTH; d++) {
      const t = targetDepthOf(s, d);
      assert.ok(t >= MIN_DEPTH && t <= MAX_DEPTH, `${d} 阶图 ${s} 分 → ${t} 阶越界`);
    }
  }
});

test('回归：深图上选「正合适」不会被降档', () => {
  const { profile } = fresh();
  recordScore(profile, { key: '金融/投资/期权', score: 4, depth: 5 });
  assert.equal(resolveEstimate(profile, '金融/投资/期权').recommendedDepth, 5);
});

test('回归：「退一阶」只退一阶', () => {
  const { profile } = fresh();
  recordScore(profile, { key: '金融', score: 2, depth: 6 });
  assert.equal(resolveEstimate(profile, '金融').recommendedDepth, 5);
});

test('祖先链由细到粗，单段 key 只有自身', () => {
  assert.deepEqual(ancestorKeys('餐饮/厨师/粤菜'), ['餐饮/厨师/粤菜', '餐饮/厨师', '餐饮']);
  assert.deepEqual(ancestorKeys('编程'), ['编程']);
  assert.deepEqual(ancestorKeys(' / '), []);
});

test('回写权重每上一级折半', () => {
  assert.equal(writeBackWeight(0), 1);
  assert.equal(writeBackWeight(1), 0.5);
  assert.equal(writeBackWeight(2), 0.25);
});

test('加权深度取整：正好 .5 取下限，越界夹回 2–6', () => {
  assert.equal(roundDepth(4.5), 4);
  assert.equal(roundDepth(4.51), 5);
  assert.equal(roundDepth(3.33), 3);
  assert.equal(roundDepth(0), MIN_DEPTH);
  assert.equal(roundDepth(99), MAX_DEPTH);
});

test('连续两次「想再深一阶」能读出进步', () => {
  const { profile } = fresh();
  recordScore(profile, { key: '餐饮/厨师/粤菜', score: 6, depth: 3, at: '2026-01-01T00:00:00Z' });
  recordScore(profile, { key: '餐饮/厨师/粤菜', score: 6, depth: 4, at: '2026-02-01T00:00:00Z' });
  const est = resolveEstimate(profile, '餐饮/厨师/粤菜');
  // 指向 4、5 阶：(4*0.5 + 5*1) / 1.5 = 4.67 → 5
  assert.equal(est.recommendedDepth, 5);
  assert.deepEqual(est.last, { score: 6, depth: 4, at: '2026-02-01T00:00:00Z' });
});

test('单次跳涨不会一步到顶，历史压住幅度', () => {
  const { profile } = fresh();
  recordScore(profile, { key: '编程', score: 4, depth: 3, at: '2026-01-01T00:00:00Z' });
  recordScore(profile, { key: '编程', score: 10, depth: 3, at: '2026-02-01T00:00:00Z' });
  // 指向 3、6 阶：(3*0.5 + 6*1) / 1.5 = 5
  assert.equal(resolveEstimate(profile, '编程').recommendedDepth, 5);
});

test('模型名归一化：同一模型的不同写法落到同一层', () => {
  assert.equal(normalizeModel('Claude Opus 4.5 (High)'), 'claude-opus-4-5');
  assert.equal(normalizeModel('claude-opus-4-5-20251101'), 'claude-opus-4-5');
  assert.equal(normalizeModel('  GPT_5  '), 'gpt-5');
  assert.equal(normalizeModel(''), 'unknown');
});

test('模型分层：同一领域不同模型互不污染', () => {
  const { profile } = fresh();
  recordScore(profile, { key: '编程', score: 10, depth: 2, model: 'Sonnet', at: '2026-01-01T00:00:00Z' });
  recordScore(profile, { key: '编程', score: 4, depth: 6, model: 'Claude Opus 4.5 (High)', at: '2026-02-01T00:00:00Z' });
  assert.equal(resolveEstimate(profile, '编程', { model: 'sonnet' }).recommendedDepth, 5);
  const opus = resolveEstimate(profile, '编程', { model: 'claude-opus-4-5-20251101' });
  assert.equal(opus.recommendedDepth, 6);
  assert.equal(opus.usedModel, 'claude-opus-4-5');
  // 没见过的模型退回全部观测，而不是当成空白重建
  const unknown = resolveEstimate(profile, '编程', { model: 'qwen' });
  assert.equal(unknown.usedModel, null);
  assert.equal(unknown.observationCount, 2);
});

test('前缀回退：子领域无记录时继承最近祖先', () => {
  const { profile } = fresh();
  recordScore(profile, { key: '餐饮/厨师/粤菜', score: 6, depth: 3 });
  const est = resolveEstimate(profile, '餐饮/服务员');
  assert.equal(est.inherited, true);
  assert.equal(est.matchedKey, '餐饮');
  assert.equal(est.recommendedDepth, 4);
});

test('回写：上级领域获得折半权重的观测并标注来源', () => {
  const { profile } = fresh();
  const { written } = recordScore(profile, { key: '餐饮/厨师/粤菜', score: 6, depth: 3 });
  assert.equal(written.length, 3);
  const chef = profile.entries['餐饮/厨师'].observations[0];
  const domain = profile.entries['餐饮'].observations[0];
  assert.equal(chef.weight, 0.5);
  assert.equal(chef.source, 'write-back');
  assert.equal(chef.originKey, '餐饮/厨师/粤菜');
  assert.equal(domain.weight, 0.25);
});

test('空档案给出 3 阶起步', () => {
  const { profile } = fresh();
  const est = resolveEstimate(profile, '从未记录');
  assert.equal(est.estimate, null);
  assert.equal(est.recommendedDepth, 3);
  assert.equal(est.matchedKey, null);
});

test('非法评分与非法深度都被拒绝', () => {
  const { profile } = fresh();
  assert.throws(() => recordScore(profile, { key: 'x', score: 7, depth: 3 }), /2 \/ 4 \/ 6 \/ 8 \/ 10/);
  assert.throws(() => recordScore(profile, { key: 'x', score: 6, depth: 9 }), /2–6/);
  assert.throws(() => recordScore(profile, { key: '', score: 6, depth: 3 }), /domain/);
});

test('档案损坏时另存备份并重建，不静默丢数据', () => {
  const { dir, file } = fresh();
  fs.writeFileSync(file, '{broken', 'utf8');
  const loaded = loadProfile(file);
  assert.deepEqual(loaded.entries, {});
  assert.ok(loaded.recoveredFrom && fs.existsSync(loaded.recoveredFrom));
  assert.equal(fs.readdirSync(dir).filter((f) => f.includes('.corrupt-')).length, 1);
});

test('保存是原子写：不留临时文件', () => {
  const { dir, file, profile } = fresh();
  recordScore(profile, { key: '餐饮', score: 4, depth: 3 });
  saveProfile(profile, file);
  const leftovers = fs.readdirSync(dir).filter((f) => f.includes('.tmp-'));
  assert.deepEqual(leftovers, []);
  assert.equal(loadProfile(file).entries['餐饮'].observations.length, 1);
});

test('v1 档案自动无损兼容升级为 v2，保留全部历史观测', () => {
  const { file } = fresh();
  const v1 = {
    version: 1,
    entries: {
      '编程': {
        observations: [{ at: '2026-01-01T00:00:00Z', score: 6, depth: 3, model: 'opus', weight: 1 }],
      },
    },
  };
  fs.writeFileSync(file, JSON.stringify(v1), 'utf8');
  const loaded = loadProfile(file);
  assert.equal(loaded.version, 2);
  assert.deepEqual(loaded.atlases, []);
  assert.equal(loaded.entries['编程'].observations.length, 1);
  assert.equal(resolveEstimate(loaded, '编程').recommendedDepth, 4);
});

test('catalogAtlas 归档地图、提取核心概念与待探索线索，并支持按路径去重', () => {
  const { dir, profile } = fresh();
  const sample = JSON.parse(fs.readFileSync(path.resolve('template/sample-data.json'), 'utf8'));
  const fakeHtml = path.join(dir, 'espresso.html');
  fs.writeFileSync(fakeHtml, '<html></html>', 'utf8');

  const first = catalogAtlas(profile, { domain: '餐饮/咖啡/意式浓缩', htmlPath: fakeHtml, data: sample });
  assert.equal(first.title, sample.meta.title);
  assert.equal(first.concepts.length, sample.nodes.length);
  assert.ok(first.unexploredTargets.includes('布粉均质化与低压预浸泡'));
  assert.ok(!first.unexploredTargets.includes('双峰粒径分布（主粒径与极细粉）')); // 已有 childAtlasUrl
  assert.equal(first.unverifiedCount, 1);

  recordScore(profile, {
    key: '餐饮/咖啡/意式浓缩',
    score: 6,
    depth: 3,
    model: 'test-model',
    htmlPath: fakeHtml,
  });
  assert.equal(profile.atlases[0].lastScore, 6);

  // 同一路径再次归档应去重更新且保留 lastScore
  const second = catalogAtlas(profile, { domain: '餐饮/咖啡/意式浓缩', htmlPath: fakeHtml, data: sample });
  assert.equal(profile.atlases.length, 1);
  assert.equal(second.lastScore, 6);
});

test('resolveEstimate 返回关联地图、已知概念，未命中时返回已有领域防碎片化', () => {
  const { dir, profile } = fresh();
  const sample = JSON.parse(fs.readFileSync(path.resolve('template/sample-data.json'), 'utf8'));
  const fakeHtml = path.join(dir, 'espresso.html');
  fs.writeFileSync(fakeHtml, '<html></html>', 'utf8');
  catalogAtlas(profile, { domain: '餐饮/咖啡/意式浓缩', htmlPath: fakeHtml, data: sample });
  recordScore(profile, { key: '餐饮/咖啡/意式浓缩', score: 6, depth: 3, model: 'm1' });

  const related = resolveEstimate(profile, '餐饮/咖啡/手冲', { model: 'm1' });
  assert.equal(related.matchedKey, '餐饮/咖啡');
  assert.equal(related.relatedAtlases.length, 1);
  assert.ok(related.knownConcepts.includes('双峰粒径分布（主粒径与极细粉）'));

  const unrelated = resolveEstimate(profile, '软件开发/AI/SKILL', { model: 'm1' });
  assert.equal(unrelated.matchedKey, null);
  assert.ok(unrelated.similarKeys.includes('餐饮/咖啡/意式浓缩'));
  assert.ok(findSimilarKeys(profile, '餐饮/手冲')[0].startsWith('餐饮'));
});

test('renderDashboardHtml 生成无外链单文件并对 XSS 载荷安全转义', () => {
  const { dir, profile } = fresh();
  const xssTitle = '测试</script><script>window.__pwned=1</script>';
  recordScore(profile, { key: '软件开发/AI', score: 6, depth: 3, model: 'test-model' });
  catalogAtlas(profile, {
    domain: '软件开发/AI',
    htmlPath: path.join(dir, 'xss.html'),
    data: {
      meta: { title: xssTitle, level: 0, depth: 3, generatedByModel: 'test-model' },
      streams: [{ id: 's1', title: 'S1' }],
      nodes: [{ id: 'n1', title: '概念A</script>', streamIds: ['s1'], role: 'entry', deepDive: { subAtlasPrompt: 'explore more' } }],
      edges: [],
    },
  });

  const html = renderDashboardHtml(profile, { profileFile: path.join(dir, 'profile.json') });
  assert.ok(html.includes('Atlas Loop · 个人成长总览'));
  assert.ok(!/https?:\/\/(?!www\.w3\.org\/2000\/svg)/.test(html));
  assert.ok(!html.includes('</script><script>window.__pwned'));
  assert.ok(html.includes('\\u003c/script>'));
});

let failed = 0;
for (const { name, fn } of tests) {
  try {
    fn();
    console.log(`✓ ${name}`);
  } catch (err) {
    failed++;
    console.error(`✗ ${name}\n  ${err.message}`);
  }
}
console.log(`\n${tests.length - failed}/${tests.length} 通过`);
process.exit(failed === 0 ? 0 : 1);
