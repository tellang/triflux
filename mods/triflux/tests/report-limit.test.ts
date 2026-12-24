import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { filePaths } from '../hooks/report-limit.ts'

const leadMark = { 'tfx.lead.lead-1': { role: '개발리드', since: '2026-10-23T00:00:00.000Z' } }

function fixture(on: On, { write = () => {}, installExit = 0 }: { write?: () => void; installExit?: number } = {}) {
  mock.store(on, leadMark)
  mock.env(on, { HOME: '/home/test' })
  mock.clock(on)
  on('process.run', () => ({ value: { exitCode: installExit, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  const saved: { path: string; text: string }[] = []
  on('fs.write', (_, e) => { write(); saved.push({ path: e.path, text: e.text }); return { value: undefined } })
  on('session.id', () => ({ value: 'lead-1' }))
  const toasts: string[] = []
  on('ui.toast', (_, e) => { toasts.push(e.text); return { value: undefined } })
  return { toasts, saved, session: mock.session(on) }
}

test('상한을 넘는 서브에이전트 결과는 원문을 저장하고 앞 800자와 경로만 남기며 짧은 하네스 블록은 둔다', async ($, on) => {
  const f = fixture(on)
  const report = `요약 줄\n${'가'.repeat(4500)}\n결과: /work/.omc/briefs/a.result.md 와 ./docs/adr/0046-x.md 참조`
  await $.session.append({
    message: { type: 'user', role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: [{ type: 'text', text: report }, { type: 'text', text: 'agentId: a1' }] }] },
    door: 'tool-result', origin: { kind: 'tool', tool: 'Agent' }, uuid: 'u1',
  })
  const [row] = f.session.appended()
  const blocks = (row?.message.content[0] as unknown as { content: { text: string }[] }).content
  expect(blocks).toHaveLength(2)
  expect(blocks[0]?.text.startsWith(report.slice(0, 800))).toBe(true)
  expect(blocks[0]?.text).toContain('- /work/.omc/briefs/a.result.md\n- ./docs/adr/0046-x.md')
  expect(f.saved).toHaveLength(1)
  expect(f.saved[0]?.text).toBe(`${report}\nagentId: a1`)
  expect(blocks[0]?.text).toContain(`원문 ${report.length + 'agentId: a1'.length + 1}자, 전문: ${f.saved[0]?.path}`)
  expect(blocks[0]!.text.length).toBeLessThan(1000)
  expect(blocks[1]?.text).toBe('agentId: a1')
  expect(f.toasts).toEqual([])
})

test('파일 경로가 없는 긴 피어 메시지도 원문을 상태 디렉터리에 저장하고 그 경로를 남긴다', async ($, on) => {
  const f = fixture(on)
  on('session.receive', (_, e) => ({ text: e.text }))
  const text = '나'.repeat(5000)
  const result = await $.session.receive({ origin: { kind: 'peer' }, text })
  expect(f.saved).toHaveLength(1)
  expect(f.saved[0]?.text).toBe(text)
  expect(f.saved[0]?.path.startsWith('/home/test/.local/state/triflux/reports/')).toBe(true)
  expect(result.text).toBe(`${text.slice(0, 800)}\n\n(중략)\n원문 5000자, 전문: ${f.saved[0]?.path}`)
  expect(f.toasts).toEqual([])
  await $.session.receive({ origin: { kind: 'peer' }, text })
  expect(f.saved[1]?.path).not.toBe(f.saved[0]?.path)
})

test('원문을 저장하지 못하면 경로가 있어도 자르지 않고 경고를 띄운다', async ($, on) => {
  const f = fixture(on, { write: () => { throw new Error('ENOSPC') } })
  on('session.receive', (_, e) => ({ text: e.text }))
  const text = `${'나'.repeat(5000)}\n회신: '/Users/a/.claude/scripts/tfx-peer' send`
  const result = await $.session.receive({ origin: { kind: 'peer' }, text })
  expect(result.text).toBe(text)
  expect(f.toasts).toHaveLength(1)
  expect(f.toasts[0]).toContain(`피어 메시지 ${text.length}자`)
})

test('저장 디렉터리 권한을 맞추지 못하면 원문을 저장하지 않고 그대로 전달한다', async ($, on) => {
  const f = fixture(on, { installExit: 1 })
  on('session.receive', (_, e) => ({ text: e.text }))
  const text = '나'.repeat(5000)
  const result = await $.session.receive({ origin: { kind: 'peer' }, text })
  expect(result.text).toBe(text)
  expect(f.saved).toEqual([])
  expect(f.toasts).toHaveLength(1)
})

test('버전 문자열은 경로로 보지 않고 경로 끝의 조사와 문장부호는 뗀다', () => {
  expect(filePaths('v10.82.1/10.82.3 과 0.5/1.0 을 비교했다')).toEqual([])
  expect(filePaths('/work/.omc/briefs/a.result.md에 썼다. (~/x/y.ts)')).toEqual(['/work/.omc/briefs/a.result.md', '~/x/y.ts'])
})
