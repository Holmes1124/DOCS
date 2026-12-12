# Agent Skills

给 Agent 的按需说明书。一个目录，入口是 `SKILL.md`。平时只露出名字和描述，任务对上了才把正文读进上下文。模型本身不变，变的是这一次它要遵守的流程。

和 MCP 的差别：MCP 是调用外部能力的协议；Skill 是教模型「这件事按什么步骤做」。Skill 里可以规定去调哪些工具。

## 1. 原理：三层加载

上下文和对话、别的技能共享，不能把所有技能一次塞进来。

| 层          | 内容                          | 何时进入上下文                   |
| ----------- | ----------------------------- | -------------------------------- |
| 元数据      | `name` + `description`        | 会话开始就在，只用来判断要不要用 |
| 正文        | `SKILL.md`                    | 判定相关，或被点名之后才读       |
| 参考 / 示例 | `reference.md`、`examples.md` | 走到这一步才读进上下文           |
| 脚本        | `scripts/`                    | 走到这一步才执行，源码不读进来   |

Agent 已经会写代码、会用工具；Skill 只补它没有的：团队约定、易错步骤、固定产出格式。

## 2. 匹配和调用

启动时扫个人、项目、内置目录，上下文里只有一份清单。模型拿用户消息对清单，决定读哪些正文。

```mermaid
sequenceDiagram
  actor 用户
  participant 模型
  participant 技能 as SKILL.md

  技能->>模型: 注入各 skill 的元数据
  用户->>模型: 发消息，可 /name 或 @
  alt 未命中
    模型-->>用户: 直接回答
  else 命中
    模型->>技能: 读取正文
    loop 按正文顺序
      alt 参考或示例
        模型->>技能: 读进上下文
      else 脚本
        模型->>技能: 执行，不读源码
      else 别的 skill
        模型->>技能: 读那个 skill 的正文
      else 普通命令
        模型->>模型: 直接做
      end
    end
    模型-->>用户: 回答
  end
```

走到哪一步才处理哪一项，不预读。

- 参考、示例：把那个文件读进上下文
- 脚本：执行，用它的输出；源码不进上下文
- 别的 skill：它的 `name` 和 `description` 启动时已经在清单里。按名字再读它的 `SKILL.md`，然后同样逐步执行。不要把对方正文抄进当前 skill

带 `disable-model-invocation: true` 的 skill 不进自动匹配，只有点名才读。一次任务可以选中多个 skill，各自的正文按需读入。

## 3. 目录

每个子目录是一个 skill。下面是两个并排的样子；项目目录 `.cursor/skills/` 结构相同。

```
~/.cursor/skills/
├── review-pr/
│   ├── SKILL.md              # 必需，步骤
│   ├── STANDARDS.md          # 参考，细则
│   ├── examples.md           # 示例
│   └── scripts/
│       └── diff-stat.sh      # 让 Agent 执行
└── commit-msg/               # review-pr 依赖的另一个 skill
    └── SKILL.md
```

- 个人：`~/.cursor/skills/` 或 `~/.agents/skills/`，所有项目可用
- 项目：`.cursor/skills/`，只在这个仓库里，随仓库共享
- 内置目录（如 `~/.cursor/skills-cursor/`）由产品管理，不要手写

启动时这些目录扫成同一份清单。模型只看 `name` 和 `description`，不看目录名。

## 4. SKILL.md

`review-pr` 的完整例子：参考、示例、脚本都有，第 4 步依赖旁边的 `commit-msg`。下面每份都可以直接放进对应路径。

`SKILL.md`：

```markdown
---
name: review-pr
description: 按团队规范审查 PR 的正确性、安全和测试。用户要求 code review、看 diff 或提到 PR 时使用。
---

# Review PR

1. 在本 skill 目录执行 `bash scripts/diff-stat.sh`，先看改动范围
2. 按 [STANDARDS.md](STANDARDS.md) 查正确性、注入、鉴权和测试
3. 反馈格式照 [examples.md](examples.md)
4. 用户还要提交说明时，改走 `commit-msg`：读它的正文，再按其步骤写
```

`STANDARDS.md`：

```markdown
# 审查标准

只报这次 diff 里能指出文件和行号的问题。

## 必须改

- 空值、越界、并发下结果是错的
- 把请求参数拼进 SQL、HTML 或 shell
- 鉴权被绕过，或密钥、token 出现在代码和日志里
- 这次改动没有测试，或测试只走了成功路径

## 建议

- 一个函数同时做了两件不相干的事
- 异常被吃掉，调用方分不清成功和失败

## 不报

- 格式偏好，以及这次 diff 没碰到的旧代码
```

`examples.md`：

```markdown
# 反馈示例

## 必须改

`src/api/user.ts:42` 把 `req.query.id` 拼进 SQL。改成参数绑定。

## 建议

`src/api/user.ts:60` 捕获异常后只打印日志，调用方会当成成功。把错误返回给调用方。

## 可选

`getUser` 同时查库和拼响应。查询可以单独一个函数。
```

`scripts/diff-stat.sh`：在 `review-pr` 目录里执行，打印相对主分支的改动统计和文件列表。

```bash
#!/usr/bin/env bash
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"

base=""
for candidate in origin/main origin/master main master; do
  if git rev-parse --verify --quiet "$candidate" >/dev/null; then
    base="$(git merge-base HEAD "$candidate")"
    break
  fi
done

if [[ -z "$base" ]]; then
  echo "找不到 main/master，改为未提交的改动" >&2
  git diff --stat
  echo
  git diff --name-status
  exit 0
fi

echo "base: $base"
git diff --stat "$base"...HEAD
echo
git diff --name-status "$base"...HEAD
```

`commit-msg/SKILL.md`：

```markdown
---
name: commit-msg
description: 根据 git diff 写提交说明。用户要求写 commit message、提交说明，或 review-pr 走到这一步时使用。
---

# Commit message

1. 看 `git diff --cached`；没有暂存则看 `git diff`
2. 一行主题说明为什么改，不超过 50 个字
3. 需要时再加正文，只写动机和影响，不逐文件复述

主题写成 `fix(api): 用户查询改为参数绑定` 这种。正文例如：避免把 query 拼进 SQL。
```

- `name`：小写字母、数字、连字符，不超过 64 字符
- `description`：第三人称，同时写清做什么、什么时候用。这是发现入口，写糊了就不会被选中
- 正文控制在约 500 行。更长的内容拆到同级文件，从正文链过去，只链一层
- 依赖别的 skill 只写它的 `name`，不把对方正文粘进来

默认靠 description 自动匹配。只想被点名才加载时，加上 `disable-model-invocation: true`（Cursor）。
