import type { EngineInterface, On } from 'claude-code'

import { type Holder, leadOf, stateDir } from './lead-role.ts'

export const reportLimit = 4000
const headLength = 800
const pathLimit = 20

// /, ./, ~/ 로 시작하는 낱말만 후보로 본다. 버전 문자열(10.82.1/10.82.3)이나 낱말 사이 빗금(Codex/agy)은 여기서 빠진다.
const candidatePattern = /(?<![^\s'"`(\[<])(?:~\/|\.\/|\/)[^\s'"`<>()\[\]{},]+/gu
// 경로 끝에 붙은 문장부호와 한글 조사는 떼고 판정한다.
const trailing = /(?:[.,;:!?)]|을|를|은|는|이|가|에|에서|의|로|으로|와|과|도)+$/u
const knownDir = /(?:^|\/)(?:\.omc|docs|scripts|tests|hud|mods|bin|packages)(?:\/|$)/
const extension = /\/[^/]*[^/.]\.[A-Za-z0-9]{1,8}$/

export function filePaths(text: string) {
  const paths = new Set<string>()
  for (const [candidate] of text.matchAll(candidatePattern)) {
    const path = candidate.replace(trailing, '')
    if (/^[~./\d]+$/.test(path)) continue
    if (extension.test(path) || knownDir.test(path)) paths.add(path)
  }
  return [...paths]
}

// report 는 줄일 본문, whole 은 하네스 블록까지 합친 원문이다.
type LongReport = { report: string; whole: string }

function longReport(report: string, whole = report): LongReport | null {
  return whole.length > reportLimit ? { report, whole } : null
}

function shortened({ report, whole }: LongReport, savedPath: string) {
  const paths = filePaths(whole)
  const lines = [report.slice(0, headLength), '', '(중략)', `원문 ${whole.length}자, 전문: ${savedPath}`]
  if (paths.length) lines.push('본문의 파일 경로:', ...paths.slice(0, pathLimit).map(path => `- ${path}`))
  if (paths.length > pathLimit) lines.push(`- 외 ${paths.length - pathLimit}개`)
  return lines.join('\n')
}

type Block = { type: string; [field: string]: unknown }

// text 블록과 tool_result 안의 글을 차례로 visit 에 넘긴다. null 을 돌려받은 text 블록은 뺀다.
function mapTexts(content: readonly Block[], visit: (text: string) => string | null): Block[] {
  const mapped: Block[] = []
  for (const block of content) {
    if (block.type === 'text' && typeof block.text === 'string') {
      const text = visit(block.text)
      if (text !== null) mapped.push({ ...block, text })
    } else if (block.type === 'tool_result' && typeof block.content === 'string') {
      mapped.push({ ...block, content: visit(block.content) ?? '' })
    } else if (block.type === 'tool_result' && Array.isArray(block.content)) {
      mapped.push({ ...block, content: mapTexts(block.content as Block[], visit) })
    } else {
      mapped.push(block)
    }
  }
  return mapped
}

// 하네스가 붙이는 agentId, usage 같은 짧은 블록은 살리고 긴 본문 블록들만 줄인다.
function longContent(content: readonly Block[]) {
  const texts: string[] = []
  mapTexts(content, text => (texts.push(text), text))
  const long = texts.filter(text => text.length > headLength)
  return long.length ? longReport(long.join('\n'), texts.join('\n')) : null
}

function replaceLongTexts(content: readonly Block[], replacement: string) {
  let first = true
  return mapTexts(content, text => text.length <= headLength ? text : first ? ((first = false), replacement) : null)
}

// 본문에 경로가 있어도 회신 명령이나 코드 인용일 수 있어 원문을 항상 저장한다. 저장하지 못하면 원문을 잃으니 자르지 않는다.
async function saveAndShorten($: EngineInterface, source: string, long: LongReport) {
  try {
    const base = await stateDir($)
    if (!base) throw new Error('상태 디렉터리를 정할 수 없다')
    const dir = `${base}/reports`
    // fs.write 는 권한을 정하지 못한다. chmod 가 실패하면 저장하지 않는다. Windows 는 사용자 프로필의 권한을 따른다.
    if ((await $.env.get('OS')) !== 'Windows_NT') {
      const { exitCode } = await $.process.run(['sh', '-c', 'mkdir -p "$1" && chmod 700 "$1"', 'sh', dir], { stdin: '', timeoutMs: 2_000 })
      if (exitCode !== 0) throw new Error('보고 디렉터리 권한을 정할 수 없다')
    }
    const stamp = new Date(await $.clock.now()).toISOString().replace(/[:.]/g, '-')
    const path = `${dir}/${stamp}-${crypto.randomUUID()}.md`
    await $.fs.write(path, long.whole)
    return shortened(long, path)
  } catch {
    await $.ui.toast(`[tfx-lead] ${source} ${long.whole.length}자가 상한 ${reportLimit}자를 넘었지만 원문을 저장하지 못해 자르지 않았다.`)
    return null
  }
}

export function registerReportLimit(on: On, lead: Holder) {
  // 이 plugin 의 다른 session.receive 훅에 matcher 가 없어 겹치지 않게 origin 으로 좁힌다.
  on('session.receive', { origin: { kind: /^peer(?:-send-message)?$/ } }, async ($, e, next) => {
    const long = e.agentId ? null : longReport(e.text)
    if (!long || !(await leadOf($, lead))) return next(e)
    const text = await saveAndShorten($, '피어 메시지', long)
    return next(text === null ? e : { ...e, text })
  })
  // 서브에이전트 결과는 포그라운드면 Agent 도구 결과로, 백그라운드면 작업 알림으로 리드 대화에 들어온다.
  on('session.append', async ($, e, next) => {
    const isHandback = e.origin.kind === 'task-notification' || (e.origin.kind === 'tool' && e.origin.tool === 'Agent')
    const long = e.agentId || !isHandback ? null : longContent(e.message.content)
    if (!long || !(await leadOf($, lead))) return next(e)
    const text = await saveAndShorten($, '서브에이전트 결과', long)
    return next(text === null ? e : { ...e, message: { ...e.message, content: replaceLongTexts(e.message.content, text) } })
  })
}
