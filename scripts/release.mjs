import { writeFileSync } from "node:fs";
import { execSync as run } from "node:child_process";

function git(args) {
  return run(`git ${args}`, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

const dirty = git("status --porcelain");
if (dirty) {
  fail("工作区有未提交改动。先提交并 git push，再 npm run release。");
}

let branch;
try {
  branch = git("branch --show-current");
} catch {
  fail("当前不在 git 仓库里。");
}

if (!branch) {
  fail("当前处于游离 HEAD，请先切到 main。");
}

if (branch !== "main") {
  fail(`只能从 main 发布，当前分支是 ${branch}。先 git checkout main。`);
}

try {
  git("rev-parse --abbrev-ref @{u}");
} catch {
  fail(
    "本地 main 还没有远程跟踪。先 git push -u origin main，再 npm run release。",
  );
}

const ahead = git("rev-list --count @{u}..HEAD");
if (ahead !== "0") {
  fail(`还有 ${ahead} 个提交没推到远程。先 git push，再 npm run release。`);
}

const version = `release-${new Date().toISOString()}`;
writeFileSync(".release", `${version}\n`);

try {
  run("git add .release", { stdio: "inherit" });
  run(`git commit -m "release version: ${version}"`, { stdio: "inherit" });
  run("git push origin main", { stdio: "inherit" });
} catch {
  fail(
    "推送 main 失败。确认 origin 能 git push（和日常推代码同一套权限即可）。",
  );
}

console.log(
  "已推送到 main，GitHub Actions 会发布站点。进度看仓库 Actions 页。",
);
