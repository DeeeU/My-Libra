import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const WORKFLOW_DIR = resolve(process.cwd(), '../.github/workflows')

/** コミットSHA(40桁)で固定されていない Action を返す。同じリポジトリ内(./)は対象外 */
function findUnpinnedActions(yaml: string): string[] {
  return [...yaml.matchAll(/^\s*(?:-\s*)?uses:\s*['"]?([^\s'"#]+)/gm)]
    .map((m) => m[1]!)
    .filter((ref) => !ref.startsWith('./') && !/@[0-9a-f]{40}$/.test(ref))
}

describe('findUnpinnedActions', () => {
  it.each([
    'evil/action@main',
    'actions/checkout@v6',
    'actions/checkout@8e8c483', // 短いSHA
    'actions/checkout',
  ])('後から中身を差し替えられる指定を見つける: %s', (ref) => {
    expect(findUnpinnedActions(`steps:\n  - uses: ${ref}\n`)).toEqual([ref])
    expect(findUnpinnedActions(`steps:\n  - name: x\n    uses: "${ref}" # v6\n`)).toEqual([ref])
  })

  it('40桁のSHAは許可する', () => {
    expect(findUnpinnedActions(`  - uses: actions/checkout@${'a'.repeat(40)} # v6`)).toEqual([])
  })
})

const files = readdirSync(WORKFLOW_DIR).filter((f) => /\.ya?ml$/.test(f))

it('ワークフローが存在する', () => expect(files.length).toBeGreaterThan(0))

describe.each(files)('%s', (file) => {
  const yaml = readFileSync(resolve(WORKFLOW_DIR, file), 'utf8')

  it('外部の Action がすべてSHAで固定されている', () => {
    expect(findUnpinnedActions(yaml)).toEqual([])
  })

  it('権限が読み取りだけで、シークレットや pull_request_target を使わない', () => {
    expect(yaml).toMatch(/^permissions:\n {2}contents: read$/m)
    expect(yaml).not.toMatch(/:\s*write(-all)?\b/)
    expect(yaml).not.toMatch(/\bsecrets\b/)
    expect(yaml).not.toMatch(/pull_request_target/)
  })
})
