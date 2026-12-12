# Git管理

## 提交代码检查

> lint-staged | commitlint

```bash
# 初始化
npx husky-init && npm install

# pre-commit：代码检查
npx husky add .husky/pre-commit "npx lint-staged"

# commit-msg：信息规范
npm install -D @commitlint/{cli,config-conventional}
echo "module.exports = {extends: ['@commitlint/config-conventional']}" > commitlint.config.js
npx husky add .husky/commit-msg 'npx --no -- commitlint --edit "$1"'
```

## git hooks钩子

1. 客户端：pre-commit, commit-msg, pre-push
2. 服务端：pre-receive(服务器接受推送前), update, post-receive(服务器接受推送后)

## git 工作流

1. 集中式工作流(svn), 所有开发者从master拉合代码(小团队)
2. 功能分支工作流，每个新功能都在单独的开发分之开发，开发完合到主分枝(中等项目)
3. gitflow工作流(git分布式版本控制系统)
4. forking工作流, 公共仓库建立fork，更改后通过pr合到原始仓库（开源项目）

## fork代码合并冲突时

```bash
git remote add upstream https://github.com/原作者/原仓库.git
git remote -v # 确认出现 origin（你的 fork）和 upstream
git fetch upstream # 拉取上游最新代码（不影响本地工作区）
git checkout main
git rebase upstream/main
git push origin main
```

## 如何在git中使用多个远程仓库

```bash
# 先看看现有的
git remote -v
# origin  https://github.com/you/project.git (fetch/push)

# 添加第二个远程，名字随便起
git remote add gitee https://gitee.com/you/project.git
git remote add backup https://git.company.com/you/project.git

git remote -v
# origin   https://github.com/you/project.git
# gitee    https://gitee.com/you/project.git
# backup   https://git.company.com/you/project.git

git push origin main        # 推到 GitHub
git push gitee main         # 推到 Gitee
git pull origin main        # 从 GitHub 拉
git fetch backup main       # 从备份仓库取
```

## 给一个远程配置多个 URL（推荐）,

fetch 只会从第一个 URL 拉，多个 URL 只影响 push。这对"一主多备"场景正合适
国内外双备份（最常见）,GitHub 为主 + Gitee 镜像，国内同事 clone Gitee 速度快

```bash
git remote set-url origin https://github.com/you/project.git          # 主地址
git remote set-url --add origin https://gitee.com/you/project.git     # 追加第二个
git remote set-url --add origin git@git.company.com:you/project.git   # 再追加

git remote -v
# origin  https://github.com/you/project.git (fetch)
# origin  https://github.com/you/project.git (push)
# origin  https://gitee.com/you/project.git (push)     ← 同一名字多个 push 地址

git push origin main     # 一次推三个 ✅
```

## git flow，一种经典的分枝管理模型

缺点：分支多，合并多，容易忘，很多团队弃用

| 分支 | 周期 | 作用 |
| --- | --- | --- |
| **`main`** | 长期 | 永远等于线上生产环境的代码，每个提交都可发布 |
| **`develop`** | 长期 | 集成分支，所有新功能合入这里，代表"下一个版本的最新状态" |
| `feature/*` | 临时 | 开发新功能，从 develop 切出，完工合回 develop |
| `release/*` | 临时 | 发布前准备（改版本号、修 bug、收尾文档），从 develop 切出，**同时合入 main 和 develop** |
| `hotfix/*` | 临时 | 线上紧急修复，从 main 切出，修完**同时合入 main 和 develop** |

release 预发布分支，测试通过后，合并到主分支
发生产用的主分支

## github flow

main + 临时 feature/\*。没有 develop、没有 release、没有 hotfix（线上 bug 也是从 main 切个 fix 分支，走同样的 PR 流程）

## gitlab flow 多环境部署

main, feature, staging, production

```bash
# ① 日常开发：从 main 切 feature 分支
git checkout -b feature/payment main

# ② 提 Merge Request 到 main（GitLab 的 MR 就是 PR）
# 评审通过，CI 绿了，squash merge

# ③ main 验证没问题后，合到预发布环境分支
git checkout staging
git merge main
git push origin staging
# CI/CD 自动部署到 staging 环境，QA 验证

# ④ 验收通过，合到生产环境分支
git checkout production
git merge staging     # 或只 cherry-pick 特定提交
git push origin production
# CI/CD 自动部署到生产
```

## git 命令

```bash
git config --global user.name "你的名字"
git config --global user.email "you@example.com"
git config --global init.defaultBranch main    # 默认分支设为 main
git config --global core.editor vim            # 默认编辑器
git config --global alias.st status            # 常用别名
git config --list                              # 查看所有配置\

git init                          # 在当前目录初始化仓库
git clone <url>                   # 克隆远程仓库
git clone <url> my-folder         # 克隆到指定目录
git clone --depth 1 <url>         # 浅克隆（只要最新代码，省流量）

git status                        # 查看工作区状态（最常用命令）
git add .                         # 暂存所有改动
git add <file>                    # 暂存指定文件
git add -p                        # 交互式选择暂存哪些改动块
git commit -m "message"           # 提交
git commit -am "message"          # add + commit 一步（仅限已跟踪文件）

git log                           # 查看提交历史（q 退出）
git log --oneline --graph --all   # 简洁图表模式（推荐别名 lg）
git log -p <file>                 # 查看文件的修改历史
git diff                          # 工作区 vs 暂存区
git diff --staged                 # 暂存区 vs 上一次提交
git diff HEAD~1                   # 和上一次提交对比
git show <commit-hash>            # 查看某次提交详情
git blame <file>                  # 逐行查看是谁改的

git branch                        # 列出本地分支
git branch -a                     # 列出所有分支（含远程）
git branch <name>                 # 创建分支
git branch -d <name>              # 删除分支（已合并）
git branch -D <name>              # 强制删除分支
git switch <name>                 # 切换分支（现代命令，推荐）
git switch -c <name>              # 创建并切换（= 旧版 git checkout -b）
git checkout <name>               # 旧版切换命令（依然通用）
git merge <branch>                # 合并指定分支到当前分支
git rebase <branch>               # 变基（历史更线性）

git remote -v                     # 查看远程仓库
git remote add origin <url>       # 添加远程仓库
git fetch                         # 拉取远程更新（不合并）
git pull                          # fetch + merge
git pull --rebase                 # fetch + rebase（推荐，历史干净）
git push origin <branch>          # 推送分支
git push -u origin <branch>       # 首次推送并建立跟踪
git push --force-with-lease       # 安全的强制推送（rebase 后）
git remote remove <name>          # 删除远程

git restore <file>                # 丢弃工作区改动
git restore --staged <file>       # 取消暂存（改动保留在工作区）
git commit --amend                # 修改最近一次提交（改 message 或补文件）
git reset --soft HEAD~1           # 撤销提交，改动留在暂存区
git reset --mixed HEAD~1          # 撤销提交，改动留在工作区（默认）
git reset --hard HEAD~1           # 撤销提交并丢弃改动（不可恢复）
git revert <commit>               # 生成一个"反向提交"撤销（安全，可 push）
git reflog                        # 查看所有操作记录（后悔药，找回丢失的提交）

git stash                         # 暂存当前改动（工作区变干净）
git stash push -m "说明"          # 暂存并备注
git stash list                    # 查看暂存列表
git stash pop                     # 恢复最近一次暂存并删除
git stash apply                   # 恢复但不删除
git stash drop                    # 删除最近一次暂存
git stash show -p                 # 查看暂存内容

git tag                           # 列出标签
git tag v1.0.0                    # 轻量标签
git tag -a v1.0.0 -m "Release 1.0.0"  # 附注标签（推荐）
git push origin v1.0.0            # 推送单个标签
git push origin --tags            # 推送所有标签
git tag -d v1.0.0                 # 删除本地标签

git cherry-pick <commit>          # 把某个提交"摘"到当前分支
git rebase -i HEAD~3              # 交互式整理最近 3 个提交（合并/改 message）
git clean -fd                     # 删除未跟踪的文件和目录（⚠️）
```

## git commit提交对象包含哪些信息

| 字段 | 值 | 含义 |
| --- | --- | --- |
| **`tree`** | 一个 SHA-1 哈希 | 指向 **tree 对象**（本次提交时整个项目的目录结构快照） |
| **`parent`** | 一个或多个 SHA-1 | 指向前一个提交，形成历史链。**merge 提交会有多个 parent**（如 `parent A` + `parent B`），这是 merge 和 rebase 的本质区别之一 |
| **`author`** | 姓名 + 邮箱 + 时间戳 + 时区 | **最初写这个改动的人** |
| **`committer`** | 姓名 + 邮箱 + 时间戳 + 时区 | **最后把这个提交放进仓库的人** |

## 工作树，索引，head

| 名称 | 英文 | 存放位置 | 含义 |
| --- | --- | --- | --- |
| **工作树** | Working Tree / Working Directory | 你磁盘上的实际文件 | 看得见摸得着的代码（会被编辑） |
| **索引** | Index / Staging Area | 一个二进制文件 `.git/index` | **下一次 commit 要提交什么**（暂存区） |
| **HEAD** | HEAD | 一个指针文件 `.git/HEAD` | **当前所在的提交**（通常是分支名的引用） |

## git垃圾收集器

压缩松散对象； 删除过时的包文件； 优化引用；清理无主对象，保持 .git 目录健康和高效

| 动作 | 作用 |
| --- | --- |
| **打包对象（packing）** | 把 `objects/` 下大量松散的小文件（loose objects）合并成 `.pack` 压缩包，配合 `.idx` 索引。磁盘占用大幅缩小，读取更快（增量压缩） |
| **清理无主对象（pruning）** | 删除"不可达对象"——没有被任何分支、tag、reflog 引用的 blob/tree/commit |
| **整合引用（ref consolidation）** | 把 `refs/` 下的小文件打包进 `packed-refs` 单文件，减少文件句柄占用 |
| **辅助优化** | 可选生成 commit-graph（加速 `git log` 遍历）、多包索引等 |

## git版本控制模型

1. 分布式存储，（每个开发者都有一个本地仓库）
2. 提交快照
3. 分支管理

## 恢复已删除的分支

```bash
git reflog 找到commit_hash
git checkout -b branch_name <commit_hash>
git cherry-pick <commit_hash>
```

## 如何撤销提交

````bash
# 1. 如果已经推送远端
git revert <commit-hash> # 会生成新提交，内容是撤销之前的提交的更改
# 2. 如果还未推送
git reset --hard <commit-hash> # 丢弃工作目录的更改
git reset --soft <commit-hash> # 保留工作目录的更改
```bash

## git commit --amend -m 'msg'

git push -f
在不创建新的提交对象的情况下，对上一次提交进行修改

## git fast-forward 快进合并

当目标分支自分叉后没有任何新提交时，Git 不做真正的"合并"，只是把指针向前移动到被合入分支的最新提交
合并前：
main ──────●──────────→
│
feature ───●──●──●──●──→ （feature 领先 main 3 个提交）

fast-forward 合并后：
main ──────●──────────●──●──●──●──→
│ ↑
feature ───●──●──●──●────────┘ ← main 指针直接"快进"到 feature

```bash
git merge feature              # 默认：能 ff 就 ff，不能就创建 merge commit
git merge --ff-only feature    # 只允许 ff；不能 ff 就报错退出
git merge --no-ff feature      # 禁止 ff，即使可以也必须创建 merge commit
````

## git rebase --onto <新基点> <从哪之后> <要搬的分支>

rebase 的"精确制导版"——普通 rebase 只能把分支整体挪到新基点，而 --onto 可以指定"从哪段历史开始摘、放到哪里去"，处理"分支基于错误的基点"这类复杂场景

release/1.0 ──●───────────────→
\
feature ────────●──●──●────────→ （3 个提交要保留）

release/2.0 ────────────●──●────→ （新的基点）

git rebase --onto release/2.0 release/1.0 feature

release/2.0 ────────────●──●────────────────→
\
feature（新）──────────────────────────●──●──●──→

普通 git rebase release/2.0 做不到这一点——它会找 feature 和 release/2.0 的共同祖先，而两者的共同祖先可能是更早的 main，结果把不该带的提交也搬过去

## git存储库的主要目录结构

your-project/
├── .git/
│ ├── HEAD ← 当前分支指针（"ref: refs/heads/main"）
│ ├── config ← 仓库配置（远程地址、分支追踪等）
│ ├── description ← 仓库描述（GitWeb 用，平时忽略）
│ ├── index ← 暂存区（二进制文件，上一题讲过）
│ ├── packed-refs ← 打包的引用（分支/tag 压缩存储）
│ │
│ ├── objects/ ← 对象数据库（核心中的核心）
│ │ ├── 4b/ ← 按 SHA-1 前两位分目录
│ │ │ └── 825dc6... ← 对象文件（blob/tree/commit/tag）
│ │ └── pack/ ← 打包后的对象（gc 产物）
│ │ ├── pack-xxx.pack
│ │ └── pack-xxx.idx
│ │
│ ├── refs/ ← 引用（分支和标签的指针）
│ │ ├── heads/ ← 本地分支（main、feature 等）
│ │ │ ├── main ← 内容是一个 commit hash
│ │ │ └── feature/login
│ │ ├── tags/ ← 标签（轻量标签存 hash，附注标签指向 tag 对象）
│ │ └── remotes/ ← 远程分支缓存
│ │ └── origin/
│ │ ├── main
│ │ └── HEAD
│ │
│ ├── hooks/ ← 钩子脚本（pre-commit、commit-msg 等，\*.sample 不生效）
│ ├── logs/ ← 操作日志（HEAD 和分支的 reflog）
│ │ ├── HEAD
│ │ └── refs/heads/main
│ ├── info/ ← 附加信息
│ │ └── exclude ← 本地排除文件（类似 .gitignore 但不上传）
│ └── branches/ ← 历史遗留，现代 Git 基本不用
├── .gitignore
└── 你的代码文件...

| 路径 | 内容 | 类比 |
| --- | --- | --- |
| **`objects/`** | 所有历史数据的存储——commit、tree、blob、tag 四类对象，以 SHA-1 寻址 | 数据库的表 |
| **`refs/heads/`** | 本地分支指针，每个文件存一个 commit hash | 书签 |
| **`refs/remotes/`** | 远程分支的本地快照（origin/main 等） | 缓存副本 |
| **`index`** | 暂存区，记录"下次 commit 要提交什么" | 购物车 |
| **`HEAD`** | 当前位置指针（附着分支 or 直接指向提交=detached） | 你站在哪 |
| **`logs/`** | reflog，记录 HEAD 和分支的每次移动（后悔药） | 操作历史 |
| **`hooks/`** | 生命周期脚本，commit/push 等动作前后触发 | 拦截器 |
| **`config`** | 本仓库配置（remote、branch、core.hooksPath 等） | 设置文件 |

## git merge合并策略

1. 快进合并，无分叉时的零成本合并——直接移动指针，不产生新提交
   git merge feature # 能 ff 就自动 ff， （默认）
   git merge --no-ff feature # 强制禁止 ff
   git merge --ff-only feature # 只允许 ff

2. Squash 合并：压扁提交，把 feature 分支的 N 个提交"压扁"成一个提交放到当前分支：
   git merge --squash feature
   git commit -m "feat: 完整功能X"

3. git merge -s ours feature； 以我为准，忽略对方
   生成 merge commit，但内容完全保留当前分支，对方的改动被丢弃（历史里却显示"合并过"）

4. git merge -X theirs feature # 冲突时自动选对方的，非冲突处仍正常合并
