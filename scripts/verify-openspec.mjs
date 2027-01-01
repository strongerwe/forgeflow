// Run against a disposable root. Never copy project changes, credentials or review records.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const folder = mkdtempSync(join(tmpdir(), 'forgeflow-openspec-'));
const fixture = '仅用于独立目录中的 CLI 依赖测试，不代表人工确认。\n';
const gates = ['requirement-confirmation', 'design-confirmation', 'test-confirmation'];

function cli(...args) {
  const stdout = execFileSync('openspec', [...args, '--json'], {
    cwd: folder,
    encoding: 'utf8',
    env: { ...process.env, OPENSPEC_TELEMETRY: '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return JSON.parse(stdout);
}

function checkFlow(designFirst) {
  const name = designFirst ? 'verify-design-first' : 'verify-tests-first';
  const capability = designFirst ? 'sample-one' : 'sample-two';
  const target = join(folder, 'openspec', 'changes', name);
  const put = (path, body = fixture) => {
    const file = join(target, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, body);
  };
  const status = () => cli('status', '--change', name);
  const instructions = id => cli('instructions', id, '--change', name);
  const ready = (...ids) => {
    const actual = status().artifacts.filter(a => a.status === 'ready').map(a => a.id);
    assert.deepEqual(actual.sort(), ids.sort(), name + ' 可编写节点');
  };
  const blockedBy = id => {
    const apply = instructions('apply');
    assert.equal(apply.state, 'blocked', name + ' 应阻止实施');
    assert.ok(apply.missingArtifacts.includes(id), '缺少 ' + id);
  };

  assert.equal(cli('new', 'change', name).change.schema, 'forgeflow');
  const initial = status();
  assert.equal(initial.schemaName, 'forgeflow');
  const ids = ['proposal', 'specs', ...gates, 'design', 'test-cases', 'tasks'];
  assert.deepEqual(initial.applyRequires.sort(), ids.sort());
  if (designFirst) {
    for (const id of ids) {
      const info = instructions(id);
      assert.ok(info.template?.trim() && info.rules?.length, id + ' 模板和项目规则');
      if (gates.includes(id)) assert.match(info.instruction, /必须暂停/);
    }
    assert.ok(instructions('archive').operationGuidance?.length);
  }

  ready('proposal');
  put('proposal.md', '## Why\n\n验证项目流程。\n\n## What Changes\n\n- 隔离演练。\n');
  ready('specs');
  put('specs/' + capability + '/spec.md', [
    '## Purpose', '',
    '该临时能力只在隔离的工作区验证项目流程，帮助维护者检查需求、设计与用例的先后关系，确保升级依赖后仍能生成有效的主规格并安全地完成归档演练。', '',
    '## ADDED Requirements', '',
    '### Requirement: 双评审', '',
    '流程 SHALL 在缺少任一设计确认时阻止启动编码。', '',
    '#### Scenario: AC-001 缺少一项确认', '',
    '- **GIVEN** 只完成一项评审',
    '- **WHEN** 查询实施状态',
    '- **THEN** 实施保持阻塞', '',
  ].join('\n'));
  ready('requirement-confirmation');
  blockedBy('requirement-confirmation');
  put('requirement-confirmation.md');
  ready('design', 'test-cases');
  put('test-cases.md');
  ready('design', 'test-confirmation');
  put('design.md');
  ready('design-confirmation', 'test-confirmation');

  if (designFirst) {
    put('design-confirmation.md');
    ready('tasks', 'test-confirmation');
    put('tasks.md', '- [ ] 1.1 [AC-001] 验证缺项不放行。\n');
    blockedBy('test-confirmation');
    put('test-confirmation.md');
  } else {
    put('test-confirmation.md');
    ready('design-confirmation');
    blockedBy('design-confirmation');
    put('design-confirmation.md');
    ready('tasks');
    blockedBy('tasks');
    put('tasks.md', '- [ ] 1.1 [AC-001] 验证缺项不放行。\n');
  }

  const apply = instructions('apply');
  assert.equal(apply.state, 'ready');
  assert.deepEqual(apply.trackingFiles?.map(file => realpathSync(file)), [realpathSync(join(target, 'tasks.md'))],
    '请核对 OpenSpec CLI 版本和任务文件路径，2.5.0 应通过 trackingFiles 指向本变更的 tasks.md');
  assert.equal(apply.progress.remaining, 1);
  assert.ok(apply.operationGuidance?.length);
  assert.match(apply.context, /人工确认/);
  // Later files must not hide a missing upstream confirmation.
  const upstream = join(target, 'requirement-confirmation.md');
  renameSync(upstream, upstream + '.saved');
  blockedBy('requirement-confirmation');
  renameSync(upstream + '.saved', upstream);
  assert.equal(cli('validate', name, '--type', 'change', '--strict').summary.totals.passed, 1);
  put('tasks.md', '- [x] 1.1 [AC-001] 验证缺项不放行。\n');
  assert.equal(instructions('apply').state, 'all_done');

  // Only archive the synthetic fixture inside the temporary project.
  cli('archive', name, '--yes');
  assert.equal(existsSync(target), false);
  const main = join(folder, 'openspec', 'specs', capability, 'spec.md');
  assert.match(readFileSync(main, 'utf8'), /AC-001/);
  console.log('通过 · ' + name + ' · 缺项阻塞、任务进度、严格校验及主规格同步');
}

function checkProjectSkills() {
  const config = readFileSync(join(root, 'openspec', 'config.yaml'), 'utf8');
  assert.match(config, /^skillsScope:[ \t]+project[ \t]*\r?$/m, '应使用项目级 Skills');
  const dir = join(root, '.agents', 'skills');
  const targets = readFileSync(join(dir, '.openspec-target'), 'utf8').split(/\r?\n/);
  assert.ok(targets.includes('codex'), '项目 Skills 未启用 Codex');
  const workflows = ['explore', 'propose', 'update-change', 'apply-change', 'sync-specs', 'archive-change'];
  for (const name of ['openspec', ...workflows.map(suffix => 'openspec-' + suffix)]) {
    const skill = readFileSync(join(dir, name, 'SKILL.md'), 'utf8');
    assert.ok(skill.split(/\r?\n/).includes('name: ' + name), name + ' 未正确配置');
    assert.ok(!existsSync(join(root, '.codex', 'skills', name, 'SKILL.md')), name + ' 仍有旧版副本');
  }
  console.log('通过 · Codex 项目级 Skills 总入口和六个工作流');
}

try {
  checkProjectSkills();
  const home = join(folder, 'openspec');
  for (const part of ['specs', 'changes/archive']) mkdirSync(join(home, part), { recursive: true });
  for (const part of ['config.yaml', 'schemas/forgeflow']) {
    cpSync(join(root, 'openspec', part), join(home, part), { recursive: true });
  }
  const result = cli('schema', 'validate', 'forgeflow');
  assert.ok(result.valid, JSON.stringify(result.issues));
  checkFlow(true);
  checkFlow(false);
  assert.equal(cli('validate', '--all', '--strict').summary.totals.passed, 2);
  assert.equal(cli('validate', '--archived', '--strict').summary.totals.passed, 2);
  assert.deepEqual(cli('list').changes, []);
  console.log('通过 · 两份临时主规格严格校验和两项归档任务检查。CLI 仅检查材料与格式，不核验真实身份或审批。');
} finally {
  rmSync(folder, { recursive: true, force: true });
}
