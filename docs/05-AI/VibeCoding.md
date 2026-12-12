# Vibe Coding

用自然语言让 Agent 改代码、跑起来，再按看到的结果补下一句。Cursor 里主要靠模式和 Rules。

## 1. 模式

在 Agent 输入框按 `Shift+Tab` 轮换。也可以直接打 `/ask`、`/plan`。macOS 用 `Cmd`，Windows / Linux 用 `Ctrl`。

| 模式 | 做什么 |
| --- | --- |
| Agent | 改文件、跑命令。默认就停在这里 |
| Ask | 只查仓库、回答，不改文件 |
| Plan | 先搜代码、追问、写出方案。你点头之后才改业务代码 |
| Debug | 先假设原因、插日志，等你复现一次，再按打出来的值改 |

选中一段代码或终端输出，按 `Cmd+L` 或 `Cmd+K`，这段进当前对话。

小改留在 Agent。跨多个文件、边界还没想清，切到 Plan。只想看懂代码，切到 Ask。能稳定复现、但它一直在猜，切到 Debug。

## 2. Rules

每次对话开头就在的约定。模型不变，变的是它每次都看得到的说法。

| 种类 | 放哪 | 谁能用 |
| --- | --- | --- |
| 项目规则 | `.cursor/rules/*.mdc` | 这个仓库，跟代码一起提交。Agent 只认 `.mdc` |
| 个人规则 | Customize → Rules | 你的所有项目 |
| 团队规则 | 团队控制台 | 团队里的所有人，优先级高于项目规则 |
| AGENTS.md | 仓库根目录或子目录 | 纯 Markdown，没有下面这套 frontmatter。子目录里的只在碰这个目录时生效 |

按需才加载的步骤说明书是 Skill，见 [Agent Skills](./AgentSkills)。Rules 是每次都在的约定，Skill 是对上了才读的流程。Rules 不影响 Tab 补全。

## 3. `.mdc` 怎么写

一个文件一条规则，放在 `.cursor/rules/`，可以再套子目录。扩展名必须是 `.mdc`。

```text
.cursor/rules/
├── verify.mdc
├── api.mdc
└── frontend/
    └── components.mdc
```

文件分两段：上面是 YAML frontmatter，下面是 Markdown 正文。frontmatter 决定何时读进来，正文是读进来之后 Agent 要遵守的话。

```md
---
description: 一句话，说明这条规则管什么
globs: src/api/**/*.ts
alwaysApply: false
---

正文写在这里。
```

三个字段：

| 字段 | 作用 |
| --- | --- |
| `alwaysApply` | `true` 则每次对话都带上。此时 `description` 和 `globs` 不参与判断 |
| `globs` | 文件匹配上了才带上。多个模式用逗号隔开 |
| `description` | 给 Agent 看的适用场景。没有 `globs` 时，靠这句话决定读不读 |

四种组合：

| alwaysApply | description | globs | 何时生效 |
| --- | --- | --- | --- |
| `true` | 可留着给人看 | 忽略 | 每次对话 |
| `false` | 可省略 | 有 | 对话里出现匹配的文件 |
| `false` | 有 | 不写 | Agent 觉得描述对得上才读 |
| `false` | 不写 | 不写 | 只有你在对话里 `@` 这个文件 |

### 每次都在

仓库级的命令和目录约定用这个。`description` 可以留着，判断时用不到。

`.cursor/rules/verify.mdc`：

```md
---
description: 本地怎么验证这个仓库
alwaysApply: true
---

- 启动：`npm run dev`，地址以终端为准
- 改完跑相关的那一个测试文件
- 页面结构照 @components/Button.tsx
```

### 碰到某类文件才在

`alwaysApply` 设为 `false`，`globs` 写匹配范围。Agent 读到、改到或你 `@` 了匹配文件时，这条才进入上下文。

`.cursor/rules/api.mdc`：

```md
---
description: HTTP handler 的约定
globs: src/api/**/*.ts
alwaysApply: false
---

- 入口用 zod 校验请求体，通过后再查库
- 错误返回 `{ code, message }`
- 新接口在同目录补一个测试
```

`globs` 的常见写法：

| 模式 | 匹配 |
| --- | --- |
| `*.ts` | 仓库根目录下的 `.ts` |
| `**/*.ts` | 任意目录下的 `.ts` |
| `src/**` | `src/` 下的全部文件 |
| `src/**/*.tsx` | `src/` 下任意层的 `.tsx` |
| `docs/**/*.md, docs/**/*.mdx` | 两个模式，逗号隔开 |
| `tailwind.config.*` | 任意扩展名的 `tailwind.config` |

`*` 只匹配一层文件名，`**` 可以跨目录。

### 让 Agent 自己判断

没有固定路径、只在某类任务才需要的，写清楚 `description`，不写 `globs`。描述要同时说清管什么、什么时候用，写糊了就不会被选中。

`.cursor/rules/migration.mdc`：

```md
---
description: 写数据库迁移时的步骤。用户要加表、改列、写 migration 时使用
alwaysApply: false
---

- 同时写 `up` 和 `down`
- 改列类型时新建一列、回填，再在另一次迁移里删旧列
- 动笔前先读 @db/migration-template.sql
```

### 只有点名才在

`alwaysApply: false`，`description` 和 `globs` 都不写。平时不占上下文，对话里 `@verify` 或 `@.cursor/rules/verify.mdc` 才读。

## 4. 正文写什么

写 Agent 自己不知道的：这个仓库的命令、目录、易错约束。一条规则一件事。同一类错误出现两次再加一条。

正文里用 `@相对路径` 指向现成文件，例如 `@components/Button.tsx`。这只是告诉它去读，文件内容不会提前塞进提示词。必须每次都看见的句子，直接写在正文里。

风格交给 linter。命令只写这个仓库特有的。正文指向现成文件，不把代码再抄一遍。很少碰到的情况，等它真的出现两次再补。

输入框里 `/create-rule`，或 Customize → Rules 里对项目点 New，会按这个格式在 `.cursor/rules/` 生成文件。优先级是团队规则、项目规则、个人规则；说法冲突时前面的为准。
