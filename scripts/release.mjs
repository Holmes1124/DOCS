import { execSync } from 'node:child_process'

function git(args, options = {}) {
  return execSync(`git ${args}`, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...options,
  }).trim()
}

function fail(message) {
  console.error(message)
  process.exit(1)
}

const dirty = git('status --porcelain')
if (dirty) {
  fail('工作区有未提交改动。先提交并 git push，再 npm run release。')
}

let branch
try {
  branch = git('branch --show-current')
} catch {
  fail('当前不在 git 仓库里。')
}

if (!branch) {
  fail('当前处于游离 HEAD，请先切到 main。')
}

if (branch !== 'main') {
  fail(`只能从 main 发布，当前分支是 ${branch}。先 git checkout main。`)
}

try {
  git('rev-parse --abbrev-ref @{u}')
} catch {
  fail('本地 main 还没有远程跟踪。先 git push -u origin main，再 npm run release。')
}

const ahead = git('rev-list --count @{u}..HEAD')
if (ahead !== '0') {
  fail(`还有 ${ahead} 个提交没推到远程。先 git push，再 npm run release。`)
}

const now = new Date()
const pad = (n) => String(n).padStart(2, '0')
const tag = `release-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`

try {
  execSync(`git tag ${tag}`, { stdio: 'inherit' })
  execSync(`git push origin ${tag}`, { stdio: 'inherit' })
} catch {
  fail(`推送标签 ${tag} 失败。确认 origin 能 git push（和日常推代码同一套权限即可）。`)
}

console.log(`已推送标签 ${tag}，GitHub Actions 会据此发布。进度看仓库 Actions 页。`)
