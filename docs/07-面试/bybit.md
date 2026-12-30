# bybit面试

## jd

前端开发工程师

一、岗位定位

负责 SEO、Learn、Wiki 等内容运营业务的前端研发与技术治理，建设可复用、可维护的内容页面与发布能力，持续改善页面的搜索可发现性、访问体验及交付质量；与 SEO、内容、产品、设计、后端和数据团队协作，支持自然流量增长与内容转化。

二、工作职责

负责 SEO、Learn、Wiki 相关产品和页面的前端方案设计、开发及持续迭代，保障业务需求按计划落地和线上服务稳定运行。
推进技术 SEO 建设与治理，优化页面渲染、抓取与索引、元信息、结构化数据、站点地图及多语言页面关系，提升内容页面的搜索可发现性。
建设通用的内容页面模板、组件及内容平台接入能力，支持多站点、多语言和不同内容形态的高效交付。
持续优化页面性能、可访问性和工程质量，完善监控、测试、发布及回滚机制，推动线上问题的定位与解决。
结合搜索表现、页面数据和用户路径，与业务团队共同制定优先级、评估方案效果，并持续改进内容触达及转化体验。

三、任职要求

具有 5 年以上研发工作经验，长期从事 Web 前端开发，具备独立负责业务模块及推动跨团队项目落地的能力。
熟练掌握 JavaScript/TypeScript、React 及现代前端工程体系，具备良好的架构设计、代码质量控制和问题排查能力。
具备 SSR/SSG、Web 性能优化或技术 SEO 的实践经验，理解搜索引擎抓取、页面渲染与索引的基本机制，能够提出并验证改进方案。
有内容站点、增长页面或复杂 Web 业务的建设经验，能够兼顾多语言适配、业务接入效率和系统可维护性。
具备良好的沟通协作能力，能够与 SEO、内容、产品、设计、后端及数据团队共同推进目标落地。

四、加分项

具备 AI Agent 开发及工作流落地经验，熟悉工具调用、权限控制和效果评测；
具备 Node.js、BFF、API 设计等全栈开发能力；
具备英语口语沟通能力，能够参与日常跨地区协作；
有大型内容站点、内容管理平台或搜索增长相关经验

五、面试轮次
1. ai coding面试
2. 直系领导面试（项目）
3. 交叉面试

---

# 三轮面试准备（吉隆坡 · 前端）

> 岗位方向：SEO / Learn / Wiki 内容运营业务前端，偏技术 SEO、内容页面模板与发布能力。
> 投递简历：此前整理后的主版本（支付金融 / 跨端方向）。
> **简历项目深挖统一参考**：[interview.md](file:///Users/holmes/codeT/DOCS/docs/07-面试/interview.md)。本文不再重复项目逐题，只写「怎么把项目讲成 Bybit 要的样子」和三轮面试重点。

---

## 0. 先看结论：这场面试到底在考什么

### 0.1 一句话判断

Bybit 这个岗位不是普通「写活动页」的前端，而是**内容增长基础设施前端**：

- 让搜索引擎能**抓得到、渲染得对、索引得准**（技术 SEO / SSR / SSG / 多语言页面关系）
- 让内容团队能**低成本生产、复用、发布**页面（内容模板、组件、内容平台接入）
- 让页面**快、稳、可访问、可监控、可回滚**
- 用数据判断改动是否带来**自然流量与内容转化**
- 最好还能用 AI Agent 提升研发效率（JD 加分项）

面试官最担心的不是你不会写 Next.js，而是：

1. **你有没有 SEO 生产经验？**（简历没有直接写 SEO / Learn / Wiki）
2. **你是不是只会做支付交易页？** 能不能迁移到内容站点？
3. **你是不是只做功能，不关心流量、索引、转化和内容团队效率？**
4. **你能不能独立负责模块、推动 SEO/内容/产品/后端一起落地？**
5. **你愿不愿意去吉隆坡、用英语跨地区协作、长期做这条线？**

### 0.2 三轮面试的核心考察点

| 轮次 | 面试官 | 核心问题 | 你的打法 |
| --- | --- | --- | --- |
| 1. AI Coding | 工程师 / 技术面 | 你能不能借助 AI 在约束下交付可运行、可测试、边界完整的代码？ | 先澄清 → 小步实现 → 自测 → 代码审查 → 讲边界；不要一上来直接生成大坨代码 |
| 2. 直系领导（项目） | Hiring Manager | 你做过什么复杂项目？是不是你做的？能不能迁移到内容/SEO 业务？能不能来 KL？ | 项目题参考 `interview.md`；用 3 个「可迁移故事」把 KuCard 讲成 Bybit 需要的能力；诚实承认 SEO 差距并给出学习/落地方案 |
| 3. 交叉面试 | 交叉团队 / 资深工程师 | 技术 SEO、Next.js、性能、架构设计、协作与价值观是否可靠？ | 技术 SEO 概念 + 场景判断 + 方案权衡；不会的承认边界，用 Next.js SSR / 多租户 / 监控 / BFF 经验桥接 |

### 0.3 你的优势、差距与桥接

**优势（面试要主动打出来）**

- 9 年前端，独立负责 KuCard 4 条支付业务线，带 1 名前端，能做方案、Review、上线和 SLA。
- 有真实 **Next.js SSR 迁移**：Umi 3 → Next.js SSR，LCP P75 3.75s → 约 1.5s，CLS 0.16 → 0.05。
- 有 **国际化 / 多租户 / 地区合规** 的复杂 Web 经验，能理解多站点、多语言、缓存隔离。
- 有 **内容生产端经验**：世相时期 BraftEditor 二次开发、富文本 JSON 解析包、接口下发卡片配置与通用业务组件——这和「内容模板 / 组件 / 内容平台接入」高度可迁移。
- 有 **性能、监控、埋点、转化** 结果：Sentry、性能大盘、神策漏斗、A/B 测试、11% → 37%。
- 有 **AI Agent Skill 工程化** 落地：RN 迁移 Skill 团队内复用，本人迁移工时 13 → 8 人日（约 -38%），正好对应 JD 加分项。
- 有 **Node.js / BFF / Redis / 监控系统** 相邻经验，能听懂后端和 SEO 的数据链路。

**差距（不要装）**

- **没有直接 SEO / Learn / Wiki / 内容站点 / 搜索增长的生产经验**。
- 简历里的 Next.js 是支付强个性化页面的 **SSR**，不是内容站点的 **SSG / ISR / 大静态站点 + CDN**。
- 没有实际做过：Googlebot 抓取排查、Search Console 分析、sitemap index、hreflang 集群、JSON-LD 结构化数据治理、内容发布后索引刷新/缓存失效。
- 没有主导过大型 CMS / 内容管理平台 / 多站点内容发布工作流。
- 英语口语和吉隆坡 relocation 需要明确表态和准备。

**桥接话术（被问「你没有 SEO 经验」时直接用）**

> 我确实没有直接负责过 SEO 内容站点的生产项目，这块我不装作做过。但我有三个相邻能力可以直接迁移：第一，我做过 Next.js SSR 迁移和 Core Web Vitals 优化，理解服务端渲染、缓存、水合和首屏性能对抓取与体验的影响；第二，我做过国际化、多租户和地区配置，理解多语言路由、页面关系和缓存隔离；第三，我在世相做过 BraftEditor 富文本编辑器和 JSON 解析包、卡片配置渲染，理解内容生产到多端渲染的链路。
>
> 我对技术 SEO 的抓取、渲染、索引、canonical、hreflang、sitemap、结构化数据这些机制做过系统准备，也愿意先用 Search Console、日志和页面审计把现状摸清，从「渲染可抓取 + 元信息正确 + 多语言关系 + 性能」四个高确定性问题切入，而不是上来做抽象平台。

> 注意：如果你说「看过 Bybit Learn/Wiki」，面试前必须真的去看，并结合实际观察说 1—2 个点；没看过就说「我准备去看/我看了公开资料」，不要编。

---

## 1. 岗位认知：Bybit 这条线每天在解决什么

### 1.1 JD 关键词拆成 5 条工作流

| 工作流 | JD 原话 | 实际在做什么 | 你该怎么答 |
| --- | --- | --- | --- |
| 技术 SEO | 抓取与索引、元信息、结构化数据、站点地图、多语言页面关系 | 保证页面可被 Google/Bing 抓取、正确渲染、正确索引；title/description/canonical/hreflang/JSON-LD/sitemap/robots 治理 | 讲清机制和验证闭环：渲染 → 抓取 → 索引 → 展现 → 点击 → 转化 |
| 内容模板与组件 | 通用内容页面模板、组件、内容平台接入 | Learn 文章页、Wiki 词条页、分类/列表/专题/着陆页、FAQ、目录、相关阅读、CTA 模块 | 抽象「内容类型 → 模板 → 区块组件 → 数据契约」；吸取你做配置化流程 JSON 的边界感 |
| 多站点/多语言 | 多站点、多语言、不同内容形态 | 语言/地区路由、hreflang、翻译工作流、fallback、RTL、URL 策略、CDN 缓存 | 用 KuCard i18n/多租户/合规经验桥接 |
| 性能与体验 | 性能、可访问性、工程质量 | Core Web Vitals、移动优先、图片/字体、JS 体积、无障碍、测试、发布回滚 | 用 LCP/CLS 实战 + Sentry + Web 性能指标页面桥接 |
| 数据与增长 | 搜索表现、页面数据、用户路径、优先级、效果评估 | 看自然流量、收录、点击率、排名、跳出、转化；做实验并复盘 | 用神策漏斗、A/B、11%→37% 桥接；强调不牺牲 SEO 做 cloaking |

### 1.2 技术 SEO 的核心链路（必须能画出来、讲出来）

```
内容生产 / CMS
   ↓ 发布（页面、URL、元信息、sitemap、内部链接）
URL 与路由（多语言、canonical、重定向、状态码）
   ↓
渲染（SSR / SSG / ISR / CSR）→ 输出可抓取 HTML
   ↓
抓取（Googlebot / Bingbot，robots.txt、站点结构、内链、sitemap）
   ↓
渲染（Googlebot 可能执行 JS，但有队列和预算，不能依赖客户端补齐关键内容）
   ↓
索引（canonical、noindex、重复内容、质量、hreflang 集群）
   ↓
展现（title / description / 结构化数据 / 富媒体结果）
   ↓
点击与转化（CTR、排名、自然流量、注册/交易/内容转化）
   ↓
监控与迭代（Search Console、日志、RUM、A/B、发布回滚）
```

**面试时的关键认知：**

- **SSR/SSG 解决的是「首屏 HTML 里有没有内容」，不是自动做好 SEO。** 还要有正确的 meta、canonical、状态码、内链、sitemap、页面质量和性能。
- **Googlebot 能执行 JS，但不要赌。** 关键内容、主文案、title/description、canonical、hreflang、结构化数据应服务端输出；客户端渲染的内容可能延迟入索引或不渲染。
- **索引 ≠ 抓取。** 抓到了可能因为 noindex、canonical 指向别处、重复/低质内容、软 404、被 robots 拦截等原因不入索引。
- **排名 ≠ 收录。** 收录是门槛，排名还取决于相关性、质量、E-E-A-T（YMYL 金融内容尤其重要）、内链、外链、用户体验、CTR。
- **金融/加密内容有 YMYL 属性。** 准确性、作者/审核信息、更新时间、免责声明、结构化数据一致性、可信来源比普通博客更重要。
- **不要做 cloaking。** 给搜索引擎和用户看不同内容、隐藏文本、诱导性结构化数据都违反 Google 指南，短期收益长期风险大。

### 1.3 Bybit 内容站点的业务理解（面试前 30 分钟调研）

去公开页面和 `robots.txt` / `sitemap.xml` 实地看，挑 3 个观察 + 2 个思考带去面试：

1. 打开 `bybit.com/learn`、`bybit.com/wiki`（或实际入口）和几篇文章/词条：
   - 页面是 SSR/SSG 还是 CSR？`View Source` 里有没有正文、title、meta、canonical、hreflang、JSON-LD？
   - URL 结构、面包屑、分类/标签、相关阅读、CTA、目录、FAQ、作者/更新时间/免责声明是否存在？
   - 多语言切换后 URL 怎么变？hreflang 是否互指？x-default 指向哪里？
2. 看 `robots.txt`、`sitemap.xml`、`sitemap index`：
   - 是否分语言/分内容类型拆分？lastmod 是否合理？是否包含 noindex/重定向/404 URL？
3. 用 Lighthouse / PageSpeed Insights 看文章页和列表页：
   - LCP 元素是什么？CLS 来自哪里？INP 风险（第三方脚本、hydration、长任务）在哪？
   - 图片是否 WebP/AVIF、是否设宽高、是否懒加载首屏外图片？
4. 搜索 `site:bybit.com/learn` / `site:bybit.com/wiki`，看收录量、富媒体结果、标题描述质量、不同语言收录差异。
5. 观察内容转化路径：文章 → 注册/交易/学习测验/相关产品，埋点可能怎么设计。

> 面试表达模板：「我看了 Learn/Wiki 的页面，有两个观察：……；如果我来做，会先验证……，因为……。这只是公开页面观察，具体实现还要看代码和 Search Console 数据。」

### 1.4 这个岗位的优先级判断（面试加分）

如果面试官问「你入职后前 90 天怎么排优先级」，按「**先止血和可观测，再模板化，再平台化**」：

1. **第 1 个月：审计与可观测**
   - 抓取/索引/元信息/多语言/sitemap 盘点，接入或查看 Search Console，建立核心页面性能与错误监控。
   - 找高流量、高转化、高收录问题页面，先修确定性 bug：软 404、重复 canonical、hreflang 断链、正文不进 HTML、LCP 差、结构化数据无效。
2. **第 2 个月：模板与发布闭环**
   - 抽象 Learn 文章 / Wiki 词条 / 列表 / 专题模板和区块组件，统一 meta/JSON-LD/面包屑/目录/相关阅读/CTA。
   - 发布后自动做 sitemap 更新、缓存失效、索引检查、性能回归和回滚。
3. **第 3 个月：规模化与增长**
   - 多语言/多站点扩展、内容 QA、实验框架（不 cloaking）、内容转化漏斗和复盘。
   - 把重复工作沉淀成 Skill / 工具 / 检查清单，提升内容接入效率。

---

## 2. 技术 SEO 速成（交叉面 / 项目面都会问）

> 目标不是背 100 个名词，而是能画出「抓取 → 渲染 → 索引 → 展现 → 点击 → 转化」链路，知道每个环节用什么工具验证、出问题怎么修，并诚实说明自己没做过的部分。

### 2.1 抓取与索引高频题

**Q1｜搜索引擎是怎么抓取和索引一个页面的？**
- 参考答法：发现 URL（内链、sitemap、外链、重定向）→ 抓取队列（受 robots.txt、抓取预算、站点速度、URL 状态影响）→ 获取 HTML → 视需要渲染 JS → 解析内容、链接、元信息、结构化数据 → 去重/选择 canonical → 判断索引价值和页面质量 → 进入索引 → 参与排序和展现。
- 拉分点：区分「发现、抓取、渲染、索引、排序」；强调 robots 阻止抓取不等于 noindex，被 robots 拦了搜索引擎反而看不到 noindex。

**Q2｜Googlebot 怎么处理 JavaScript？SSR/SSG 为什么重要？**
- 参考答法：Googlebot 使用渲染服务，能执行 JS，但渲染有队列/延迟和预算，复杂交互、懒加载、接口失败、需要登录或用户交互的内容可能抓不到。SSR/SSG 在首屏 HTML 里直接输出正文、标题、链接、meta、canonical、结构化数据，确定性更高；CSR 可以作为增强，但核心内容不能只靠客户端。
- 拉分点：SSR 不是 SEO 银弹；还要注意缓存、TTFB、水合一致性、状态码、元信息是否随内容正确输出。

**Q3｜robots.txt、meta robots、canonical、noindex 的区别和组合？**
- 参考答法：
  - `robots.txt` 控制**抓取**，不是索引；Disallow 掉的 URL 搜索引擎看不到页面里的 noindex。
  - `meta robots noindex` 控制**索引**，允许抓取但不收录；适合薄内容、过滤页、内部搜索结果页、重复页面。
  - `canonical` 是**规范化提示**，告诉搜索引擎哪个 URL 是主版本，不是硬性重定向；canonical 应指向 200、可抓取、内容一致、同类页面。
  - `301` 是永久重定向，用于 URL 永久迁移；`302/307` 临时跳转，不传递同等权重；`404/410` 表示不存在；不要用 200 返回「页面不存在」的软 404。
  - 组合原则：不想抓就别让它进队列，但若需要去索引应允许抓取 + noindex；同一内容多 URL 用 canonical 或 301 收敛。

**Q4｜重复内容、分页、筛选页、标签页怎么处理？**
- 参考答法：先判断是否有独立搜索价值。重复/薄页面用 canonical、noindex、合并页面或内链收敛；分页保留独立 URL，title 标注页码，避免 canonical 全指第一页（会丢后续页发现）；筛选参数页如果无独立搜索需求，robots 或 noindex/canonical 到主分类；标签页低质则收敛，避免大量薄页面稀释抓取预算。
- 拉分点：不要一刀切 canonical 到第一页；分页的下一页链接要可抓取，不要只靠 JS 无限滚动。

**Q5｜sitemap 怎么设计和治理？**
- 参考答法：
  - 只放需要索引、200 状态、可抓取、canonical 的 URL；不放 404、重定向、noindex、被 robots 拦截的 URL。
  - 按内容类型/语言拆分 sitemap，用 sitemap index 汇总；单文件控制在 50,000 URL / 50MB 以内（协议上限）。
  - `lastmod` 要真实反映内容实质更新，不能每次发布都刷；`hreflang` 可在 sitemap 或 HTML 中声明，选一种并保持一致。
  - 发布/更新/下线时增量更新 sitemap，并做自动化校验；提交 Search Console，观察已提交/已编入索引的差异。
  - 大站点可以按语言和内容类型分片，结合 CDN 动态生成但注意缓存和一致性。

**Q6｜canonical、hreflang、x-default 的正确关系？**
- 参考答法：
  - 多语言页面是「同一内容的语言版本」，不是重复内容；每个语言页 self-referencing canonical 指向自己。
  - hreflang 双向/多向互指，包含自身；`x-default` 指向默认/语言选择页或默认语言版本。
  - hreflang 用语言代码（`en`、`zh-Hans`、`zh-Hant`、`es-419`）或语言-地区（`en-MY`、`en-US`）；只写地区代码不规范。
  - canonical 和 hreflang 冲突会让搜索引擎困惑；不要把所有语言 canonical 到英文页。
  - 验证：HTML head、HTTP 头或 sitemap 中的 hreflang 一致；用 hreflang 检查工具和 Search Console 国际定位报告。

**Q7｜title / meta description / H 标签 / 图片 alt / 内部链接怎么做？**
- 参考答法：
  - title：每页唯一，核心关键词靠前，品牌放后，控制在合理长度，避免堆砌；模板化时保留动态字段和截断策略。
  - description：影响点击率，不是直接排名因素；写清页面价值和行动号召，避免全站默认模板。
  - H1 每页一个主标题，H2/H3 形成大纲；不要为了 SEO 塞关键词破坏可读性。
  - 图片用语义化文件名、alt、宽高、懒加载、现代格式；装饰图 alt 为空。
  - 内链：面包屑、相关文章、分类/标签、上下篇、锚文本自然；孤儿页要从列表/专题/内链接入；控制链接深度（重要页 3 次点击内可达）。
  - URL：简短、可读、稳定；改 URL 必须 301 并更新内链/sitemap/canonical；避免频繁改 slug。

**Q8｜结构化数据 JSON-LD 怎么用？**
- 参考答法：
  - 用 JSON-LD 输出 `Article` / `NewsArticle` / `TechArticle` / `FAQPage` / `BreadcrumbList` / `Organization` / `WebSite` / `HowTo` / `Person` / `VideoObject` / `Product` 等（按实际内容类型，不滥用）。
  - 字段必须与页面可见内容一致：headline、datePublished、dateModified、author、publisher、image、mainEntityOfPage、breadcrumb。
  - 多语言页面的 `inLanguage` 与页面语言一致；URL 用绝对地址。
  - 验证：Rich Results Test、Schema.org Validator、Search Console 增强效果报告；结构化数据不保证展示富媒体结果。
  - 内容平台应把结构化数据作为模板能力统一生成，避免每个页面手写和漂移。

**Q9｜搜索引擎如何判断内容质量和 E-E-A-T？Bybit 这类金融内容要注意什么？**
- 参考答法：Google 用页面质量、相关性、体验、专业性、权威性、可信度等信号综合判断，没有单一「E-E-A-T 分数」。金融/加密属于 YMYL，需要：明确作者/审核者/编辑流程、来源引用、更新时间、风险免责声明、准确且与其他页面一致、可信的外部提及、良好的站内结构。技术侧能做的是把作者、时间、来源、组织结构化，保证内容可见、可更新、可追踪，而不是操纵排名。
- 边界：内容质量最终是 SEO/内容/合规团队的责任，前端负责承载、结构化、可抓取和可验证。

**Q10｜怎么监控 SEO 健康度？**
- 参考答法：
  - Search Console：覆盖率/页面索引报告（已编入、未编入原因）、效果（查询/点击/展示/CTR/平均排名）、sitemap、Core Web Vitals、结构化数据、多语言/国际定位、手动操作。
  - 服务端日志/抓取日志：分析 Googlebot 抓取频次、状态码分布、热门 URL、抓取预算浪费。
  - SEO 自动化审计：CI 中对关键模板检查 title/description/canonical/hreflang/JSON-LD/200/正文 SSR 输出/内链。
  - RUM + 合成监控：LCP/CLS/INP、5xx、404、重定向链、页面可用性。
  - 业务指标：自然流量、注册/交易转化、内容池覆盖率、索引率、发布效率、回滚次数。

### 2.2 Next.js 与技术 SEO 场景题

**Q11｜Next.js App Router 下怎么做 metadata、sitemap、robots、hreflang？**
- 参考答法：
  - 用 `generateMetadata` / `metadata` 输出 title、description、canonical（`alternates.canonical`）、`alternates.languages`（含 `x-default`）、Open Graph/Twitter。
  - 用 `app/sitemap.ts` 或构建期生成 sitemap index；`app/robots.ts` 生成 robots；大站点按需拆分和缓存。
  - 结构化数据用 `<script type="application/ld+json">` 输出在服务端组件。
  - 多语言路由如 `app/[locale]/...`，`generateStaticParams` 生成语言/内容静态页；动态内容用 ISR/`revalidate` 或按发布事件按需 revalidate。
  - 注意：App Router 的 RSC/streaming 输出仍是 HTML，但客户端组件里的内容不应作为关键正文唯一来源；metadata 不能只依赖客户端 `useEffect`。

**Q12｜SSR、SSG、ISR、CSR 怎么选？内容站点和支付页面有什么不同？**
- 参考答法：
  - 内容文章/Wiki：更新频率低、需要收录、读多写少 → **SSG/ISR + CDN** 优先；发布/更新时按需 revalidate，避免全站构建。
  - 分类/列表/专题：可 SSG/ISR，分页参数可缓存或动态；注意大量筛选页的索引策略。
  - 个性化/登录态/支付流程：**SSR 或 CSR + SSR 外壳**，不走公共 CDN 缓存，注意缓存 key 隔离。
  - 高频实时数据/搜索结果：SSR 或 CSR，但关键落地内容仍应服务端输出。
  - 权衡：SSG 构建时间/存储、ISR 一致性/回源、SSR TTFB/服务器成本、CSR SEO 风险。用「实时性 × 个性化 × 索引需求 × 缓存收益」四维判断。

**Q13｜内容发布后 CDN/ISR 缓存没更新，搜索结果还是旧页面，怎么排查？**
- 参考答法：
  1. 确认源站是否已更新（直接回源/加 bypass 参数）。
  2. 看 CDN 缓存 key：是否按 host/path/locale/tenant/设备/登录态分桶；是否命中旧对象；`Cache-Control`、`s-maxage`、`stale-while-revalidate` 配置。
  3. 看 Next.js ISR/page cache：`revalidate` 时间、on-demand revalidate 是否调用成功、tag/path 是否匹配。
  4. 发布流程是否触发 purge/revalidate；失败是否重试和告警。
  5. 搜索引擎侧：抓取的是旧缓存还是源站？用 URL Inspection 的实时测试看当前 HTML；确认 sitemap `lastmod`。
  6. 修复：发布事件驱动失效、版本化缓存 key、灰度回滚、监控 5xx/回源和缓存命中率。
- 拉分点：区分「用户看到旧」「CDN 旧」「Next 缓存旧」「Google 索引旧」四层。

**Q14｜多语言站点 URL 和缓存怎么设计？**
- 参考答法：
  - URL 用路径前缀（`/en/`、`/zh/`、`/es/`）最稳，也可子域名；避免用 Cookie/浏览器语言自动 302，导致抓取和分享不稳定。
  - 每个语言页独立 URL、独立 canonical、`html lang` 正确、hreflang 互指；提供语言切换器并保持当前页面映射。
  - 缓存 key 包含 locale；翻译内容发布触发对应语言缓存失效；缺翻译时 fallback 要有策略（不索引或 canonical 到默认语言，视业务）。
  - 地区合规/币种/内容差异要区分「语言」和「地区」，不要把 `en-MY` 与 `en-SG` 简单当同页。
  - 测试：hreflang 矩阵、跨语言内链、sitemap 语言分片、回退页 noindex/canonical 策略。

**Q15｜做 SEO A/B 测试要注意什么？会不会被判定 cloaking？**
- 参考答法：
  - 不能让搜索引擎和用户看到不同版本（除非 Google 官方支持的 A/B 工具方式且短期）；不能按 UA 给爬虫旧页面、给用户新页面。
  - 用同一 URL 的随机分流或按用户 cohort，保证爬虫看到稳定版本；改动尽量通过正常发布和回滚控制；测试周期避免长期不稳定（会干扰索引和排名测量）。
  - 指标：自然流量、收录、CTR、转化、护栏指标（CWV、错误率、跳出）；归因要考虑季节性和算法更新。
  - 更稳的方式：先小流量验证体验/转化，再全量发布并做发布前后对比，不要用隐蔽差异。

**Q16｜技术 SEO 改动怎么证明有效？**
- 参考答法：
  - 先定义指标和口径：收录率、有效展示、点击、CTR、平均排名、自然流量、转化、CWV P75、抓取错误数。
  - 基线期 + 变更期 + 对照组/未受影响页面，排除算法更新、季节性和投放。
  - 技术验证和业务验证分开：URL Inspection / Rich Results / sitemap 状态 / 日志 → 是否被抓取索引；Search Console → 展现点击；业务埋点 → 转化。
  - 归因诚实：多项一起上线只能讲组合收益，能灰度拆分的才拆；没显著效果也复盘，不硬编。

### 2.3 性能、可访问性与稳定性（你的强项要接 SEO）

**Q17｜Core Web Vitals 最新三个指标是什么？和 SEO 的关系？**
- 参考答法：LCP（最大内容绘制）、INP（Interaction to Next Paint，替代 FID）、CLS（累积布局偏移）。用第 75 百分位字段数据（真实用户）评估；Google 页面体验信号包含 CWV，但排名是综合因素，不是唯一因素。实验室数据（Lighthouse）用于定位，字段数据（CrUX/RUM）用于判断真实体验。
- 你的例子：KuCard SSR 迁移后 LCP P75 3.75s → 约 1.5s，CLS 0.16 → 0.05；口径是线上 RUM、核心申卡页、同口径前后窗口。细节参考 `interview.md` 3.6 节。

**Q18｜内容页 LCP 慢，怎么排查和优化？**
- 参考答法：
  - 找 LCP 元素：文章页通常是主图、H1 或首屏大图/视频；用 RUM、Lighthouse、PerformanceObserver、DevTools Performance 定位。
  - 优化 TTFB：SSG/ISR/CDN、减少回源、缓存、服务端数据并行/缓存、避免串行请求。
  - 优化资源：图片预加载/`fetchpriority="high"`、响应式 `srcset`、WebP/AVIF、CDN、正确尺寸、避免懒加载 LCP 图；字体 `font-display: swap`、子集化、preload 关键字体、避免 FOIT。
  - 减少阻塞：关键 CSS、拆分/延迟非关键 JS、第三方脚本门控、避免大 hydration。
  - 验证：字段 P75 前后对比，不能只看实验室单次分数。

**Q19｜CLS 和 INP 怎么治理？**
- 参考答法：
  - CLS：图片/视频/广告位设宽高或 aspect-ratio；字体 fallback 指标匹配、`size-adjust`；顶部公告/横幅预留空间；异步内容用骨架一致高度；动画用 transform/opacity；不在已有内容上方插入。
  - INP：减少长任务（拆分、yield）、避免大列表同步渲染、懒加载非关键组件、减少第三方脚本、事件处理去抖、React 用 transition/deferred value、优化 hydration、控制 DOM 规模。
  - 监控：PerformanceObserver + RUM 上报，按页面模板/设备/地区分维度；设置阈值告警。

**Q20｜可访问性在内容站点怎么做？**
- 参考答法：语义化 HTML（main/nav/article/header/footer/aside）、标题层级、键盘可达、焦点可见、颜色对比、图片 alt、表单 label、ARIA 不滥用、视频字幕、减少动效（prefers-reduced-motion）、错误提示可读。测试：axe/Lighthouse、键盘走查、读屏抽测；把无障碍规则放进组件库和 CI。

**Q21｜发布、监控、回滚机制怎么建？**
- 参考答法：
  - CI：类型检查、lint、单测、关键模板 SEO 断言、E2E 冒烟、Lighthouse CI/体积预算、链接/状态码检查。
  - 发布：灰度/Canary、feature flag、内容与代码发布解耦、sitemap/缓存失效步骤。
  - 监控：Sentry（JS 错误、接口错误）、RUM CWV、5xx/404/重定向、Search Console 索引/抓取、sitemap 状态、CDN 命中率、业务转化。
  - 回滚：代码版本回滚、内容版本回滚、缓存 purge、sitemap 回退、灰度开关；回滚演练。
  - 你的例子：KuCard Sentry 大盘、阈值告警接入 Lark、Kunlun 埋点、SLA 汇报；北斗 Web 性能指标页面。细节参考 `interview.md` 3.8、4.6—4.8 节。

**Q22｜如果只能改三件事来提升自然流量，你怎么选？**
- 参考答法：先看数据，不拍脑袋。优先选「影响面大 × 确定性高 × 成本可控」：1）让高价值内容可抓取可索引（SSR/SSG、状态码、canonical、hreflang、sitemap）；2）修复高流量模板的 CWV 和移动体验；3）优化高展示低 CTR 页面的 title/description/结构化数据和内链。每项都配基线和验证指标；内容质量和外链不是前端能单独解决的，要和 SEO/内容团队协作。

---

## 3. 第一轮：AI Coding 面试

> 这一轮通常不是考「你背了多少 API」，而是考你**在真实约束下用 AI 交付可靠代码**的能力：澄清需求、拆解任务、生成后审查、覆盖边界、写测试、能调试、能讲清取舍。
> 你也做了 RN 迁移 Agent Skill，这是强项——把「AI 是放大器，不是替代判断」这件事讲成方法，而不是口号。

### 3.1 面试官在看什么（评分表）

| 维度 | 高分表现 | 减分表现 |
| --- | --- | --- |
| 需求澄清 | 先确认输入输出、边界、异常、性能/SEO/无障碍约束 | 不看题直接让 AI 生成 |
| 任务拆解 | 先定义类型/数据契约/组件边界，再小步实现 | 一次性生成几百行，结构失控 |
| AI 使用 | 会写清楚上下文、约束、验收标准；让 AI 解释、补测试、审查 | 把 AI 当复制粘贴；盲信 AI 代码 |
| 正确性 | 边界条件、空值、错误、竞态、取消、SSR/水合都考虑 | 只跑 happy path |
| 测试 | 有单测/集成测试思路，能说测什么、不测什么 | 完全没测试意识 |
| 可维护性 | 类型清晰、命名合理、组件不过度抽象、纯函数 | any 满天飞、巨型组件、魔法变量 |
| 调试 | 能读报错、加日志、最小复现、二分定位 | 报错就丢回给 AI 反复生成 |
| 沟通 | 边写边解释取舍，卡住会同步 | 闷头敲，时间用完没产出 |
| 安全/性能 | XSS、注入、敏感信息、性能开销有意识 | 直接 `dangerouslySetInnerHTML`、无脑全量渲染 |
| SEO 意识 | 关键内容服务端输出、语义化、元信息可抓取 | 全部客户端 useEffect 渲染 |

### 3.2 现场流程（建议按这个节奏走）

**0—5 分钟：澄清与定边界**

必须问清（不要怕问）：

- 输入是什么？输出是什么？数据从哪里来（props / API / URL / CMS）？
- 需不需要 SSR/SEO？客户端还是服务端组件？能否用第三方库？
- 边界：空数据、加载中、错误、超时、重复请求、并发、长列表、重复 key、移动端？
- 交付到什么程度：可运行 demo、函数 + 测试、还是完整页面？
- 验收标准：怎么写算过？有没有现成测试/类型/UI 约束？

**5—10 分钟：立数据模型和接口**

- 先写 TypeScript 类型 / 接口 / 状态机 / 组件树，再让 AI 补实现。
- 说清楚「哪些是服务端数据，哪些是 UI 状态，哪些是 URL 状态」。
- 如果题目涉及富文本/内容，先明确内容数据结构和清洗边界。

**10—35 分钟：小步实现 + 验证**

- 一次让 AI 只做一个函数/组件/测试；每步跑类型检查/测试/最小 demo。
- 优先核心正确路径，再补边界、错误态、空态、加载态。
- 自己审查 AI 输出：类型、边界、可访问性、安全、性能、命名。
- 卡住超过 3—5 分钟：最小复现 + 打印/断点 + 缩小范围；把报错和上下文给 AI，要求先解释根因再改。

**35—45 分钟：补测试、收尾、讲复盘**

- 补关键单测：正常、空、错误、边界、竞态/取消（如涉及）。
- 检查 SEO/无障碍/性能点。
- 留 2 分钟说：我做了什么、怎么验证、没做什么/下一步。

**口播模板：**

> 我先确认一下需求……我准备把问题拆成三层：数据层（类型和请求）、状态层（loading/error/empty）、展示层（组件和无障碍/SEO）。我会先写类型和核心函数，再加边界和测试；AI 可以帮我生成样板和用例，但我会逐段审查类型、异常和 SSR 行为。

### 3.3 高频题型与应对要点

#### 题型 A：内容页面 / 文章列表（最贴合 JD）

**可能题目：**

- 用 React/Next.js 实现文章列表：搜索、分类筛选、分页/加载更多、空态/错误态、URL 查询参数同步。
- 实现文章详情页：标题、正文、目录 TOC、面包屑、相关阅读、分享、阅读进度。
- 实现 Learn/Wiki 的多语言切换、FAQ 折叠、搜索高亮。
- 给一个 CMS 返回的富文本 JSON，渲染成文章正文。

**必答点：**

- URL 是状态源：筛选/分页写进 query，刷新/分享可复现；用 `URLSearchParams`，变更用 `router.replace`/`push` 并注意滚动恢复。
- 请求竞态：快速输入/切筛选时用 `AbortController` 或请求序号，只接受最后一次结果；卸载时取消。
- 搜索防抖：300ms 左右，输入即时反馈、请求防抖；避免每个字符都打接口。
- 列表 key 用稳定 id，不用 index；分页合并去重；加载更多要有 loading/end/error 状态。
- 空态、错误态、首屏骨架；错误可重试。
- 可访问性：语义化 `nav/main/article`、按钮/链接语义、焦点管理、`aria-live` 通知结果数；折叠用 `aria-expanded`。
- SEO：列表/文章关键内容 SSR/SSG 输出，不是 `useEffect` 里才拉；分页有独立 URL 和 title；详情页 title/description/canonical 服务端生成；图片有 alt/宽高。
- 富文本安全：如果 HTML 来自 CMS，用白名单 sanitize（DOMPurify 等）或 JSON 到 React 节点映射，避免 `dangerouslySetInnerHTML` 直插；链接加 `rel` 策略；图片/视频白名单。
- 性能：图片懒加载、列表虚拟化（长列表）、`useMemo` 别滥用、避免每次输入重渲染整页。

**AI 提示词示例：**

> 我在实现一个 Next.js 文章列表页，要求：1）URL query 保存 `q/category/page`；2）搜索 300ms 防抖并取消过期请求；3）有 loading/empty/error/end 状态；4）列表项用稳定 id 做 key；5）可访问性符合基本要求；6）页面首屏列表数据由服务端提供。先给我类型和状态设计，不要直接写完整组件。

#### 题型 B：SEO 相关编码题

**可能题目：**

- 实现 `generateMetadata` / SEO Head：根据文章数据生成 title、description、canonical、hreflang、OG。
- 实现 `buildCanonical` / `buildHreflang` / `buildBreadcrumbJsonLd` 工具函数。
- 实现 `sitemap.ts` / `robots.ts` 或 sitemap 生成器（支持多语言、分页、只包含可索引 URL）。
- 实现多语言路由和语言切换器。
- 实现重定向/404 处理。
- 给页面加 JSON-LD Article / BreadcrumbList / FAQPage。

**答题要点：**

- URL 拼接规范化：尾斜杠策略统一、处理 query/hash、避免 `//`、站点 base URL 来自配置；canonical 用绝对 URL。
- hreflang：包含当前语言、每项互指、`x-default`；语言代码规范；不要输出空/重复项。
- 元信息：title 长度/空值兜底、description 去 HTML 标签/截断、转义；文章页 `datePublished/dateModified` ISO 8601。
- JSON-LD：用 `JSON.stringify` 但注意 `<` 转义防脚本注入（`<` → `\u003c`）；数据必须与可见内容一致；不要输出 undefined 字段。
- sitemap：过滤 noindex/404/重定向/草稿/空内容；`lastmod` 取真实更新时间；按语言/类型拆分；URL 数量上限。
- robots：区分 allow/disallow、sitemap 地址、环境（非生产 noindex）。
- 重定向：永久迁移用 301；注意循环重定向、尾斜杠、大小写、http→https、www→apex 统一。
- SSR/SSG：确保这些函数在服务端可执行，不依赖 `window`/`document`；数据获取失败时不要静默输出错误 canonical。
- 测试：给工具函数写表驱动单测（多语言、缺字段、特殊字符、重复输入）。

**一个常被追问的点：**

> Q：如果 `description` 里有引号/`</script>` 怎么办？
> A：插入 HTML meta 时由框架正确转义；JSON-LD 内联脚本中 `<` 要转义为 `\u003c`，防提前闭合 script；不要直接字符串拼接未转义用户输入。

#### 题型 C：React / 状态与异步

**可能题目：**

- 手写 `useDebounce` / `useFetch`（带取消、错误重试）。
- 实现无限滚动 / 分页组件。
- 实现受控表单 + 校验（多语言错误信息）。
- 实现 Modal/Dropdown：焦点陷阱、ESC 关闭、点击外部关闭、body 滚动锁。
- 解释/修复闭包陷阱、useEffect 重复请求、内存泄漏。
- 实现列表筛选/排序（不可变更新、性能）。

**必答点：**

- `useEffect` 依赖完整、清理函数取消订阅/定时器/请求；避免在 render 中发请求。
- 竞态：AbortController 或递增 requestId；loading 状态放在 finally 并判断当前请求。
- 受控组件：单一 state 对象或 reducer，校验可复用，错误信息可访问（`aria-describedby`、`aria-invalid`）。
- Modal：`role="dialog"`、`aria-modal`、焦点进入/循环/归还、ESC、背景 inert、滚动锁；SSR 下不直接访问 document，放 effect 且检查环境。
- 性能：`useMemo/useCallback` 只用于有收益的地方；大列表虚拟化；memo 组件 props 稳定。
- 测试：React Testing Library 按用户行为测试，不测实现细节；异步用 `findBy*`/`waitFor`。

#### 题型 D：调试 / 代码审查题

**可能题目：**

- 给一段有 bug 的 React/Next.js 代码，让你找问题并修。
- 给 AI 生成的代码，让你 review：类型、边界、安全、性能、可访问性、测试。
- SSR 水合不一致报错怎么排查？
- 接口偶发重复提交/状态错乱怎么查？

**常见 bug 清单（背下来）：**

- `useEffect` 缺依赖/死循环；对象/数组依赖每次新引用。
- 异步 setState 未判断组件是否卸载 / 竞态覆盖。
- 列表 key 用 index。
- `useState` 初始化依赖 props 但只在首次生效；需要 key 重置或同步。
- 受控/非受控切换；input value 为 undefined。
- 直接修改 state 数组/对象，导致不重渲染。
- SSR 中访问 `window/document/localStorage`；`Date.now()`/`Math.random()`/`typeof window` 导致服务端客户端输出不一致。
- 水合不一致：首屏不能用 `window.innerWidth` 分支、格式化时区/语言不一致、非法 HTML 嵌套（`p` 里套 `div`、`<a>` 套 `<a>`）。
- 缺少 cleanup：定时器、订阅、AbortController、ResizeObserver/IntersectionObserver。
- `dangerouslySetInnerHTML` 未清洗；`href=javascript:`；开放重定向 `returnUrl`。
- 图片无宽高导致 CLS；首屏大图懒加载导致 LCP 变差。
- `fetch` 缓存配置不明：Next.js 默认缓存行为、动态 API、`cache: 'no-store'`、revalidate。
- 权限/敏感信息：token 放 URL/日志/埋点；前端校验不等于安全。

**回答模板：**

> 我先读代码，找数据和副作用流：状态从哪来、什么时候请求、什么时候清理、渲染依赖什么。然后从五个角度过一遍：正确性（空值/竞态/边界）、安全（XSS/开放重定向）、性能（重渲染/请求/资源）、可访问性、测试缺口。修完我会补一个能复现 bug 的测试，确认修复没有回归。

#### 题型 E：实战小功能（可能带 UI）

- 可访问的 Tabs / Accordion（FAQ）/ Modal。
- 带取消的搜索框 + 结果高亮。
- 多语言语言切换 + URL 保持路径。
- 文章阅读进度条 / 目录高亮（IntersectionObserver）。
- 表格排序/筛选/分页。
- 富文本目录生成 / 代码块复制。
- 简单 BFF/API route：返回文章列表、分页、错误处理。

**答题策略：** 先做可工作的最小版本，再加增强（动画、优雅降级、错误重试）；不要为了炫技引入大依赖；每加一个功能说清取舍。

### 3.4 AI Coding 专用检查清单（提交前过一遍）

**功能**

- [ ] happy path 能跑通
- [ ] loading / empty / error / 边界（0 条、1 条、很多条、超长文本、特殊字符）
- [ ] 重复点击、快速切换、并发请求不覆盖
- [ ] 组件卸载后无 setState/内存泄漏
- [ ] 键盘可操作、焦点合理、语义化标签
- [ ] 移动端可用（如果题目有 UI）

**SEO / Next.js（如涉及页面）**

- [ ] 关键内容在服务端 HTML 中
- [ ] title/description/canonical/hreflang 正确且唯一
- [ ] 图片 alt/宽高，首屏图不被错误懒加载
- [ ] 状态码/重定向/404 正确
- [ ] 不访问浏览器 API 导致 SSR 报错
- [ ] 缓存/revalidate 行为明确

**安全 / 质量**

- [ ] 富文本/HTML 已 sanitize；无 `javascript:` 链接
- [ ] 敏感信息不进日志/URL/埋点
- [ ] 类型无 `any` 逃逸；错误处理不吞异常
- [ ] 关键纯函数有单测；主要交互有测试
- [ ] 命名清楚，无过度抽象和死代码

### 3.5 怎么把「AI 使用能力」讲成优势

面试官可能问：**「你平时怎么用 AI Coding？怎么保证质量？」**

> 我的原则是：AI 负责提速，我负责定义问题和验收。写代码前我先给约束：输入输出、类型、边界、不能动的模块、测试要求；让 AI 先给方案或类型，再小步生成，每步跑测试/类型检查。生成后我会重点审查五类问题：边界和错误处理、SSR/浏览器 API、安全（XSS/注入/敏感信息）、性能（重渲染/请求/资源）、可访问性。复杂交互和架构判断不交给 AI。
>
> 我在 KuCard 做过 RN 迁移 Agent Skill：把 SKILL.md、@kux/design/kudos/API 三份差异参考、代码规范和 Figma UI 校验流程沉淀下来，让团队复用。它主要省样板代码、API 映射和组件替换的时间；本人迁移排期 13 人日、实际提测 8 人日，约 -38%。但这不是团队提效 38%，复杂交互和原生适配仍然要人判断。这个经历让我比较清楚 AI 工作流适合做什么、不适合做什么。

**如果面试官让你用 AI 现场做项目，注意：**

- 不要花时间写完美 prompt；先开始，边做边修正。
- AI 生成了不认识的库/API：要求换用题目允许的依赖，或自己验证 API 是否存在。
- AI 反复修不好：停下来最小复现，自己读报错和堆栈，禁用无关代码二分定位。
- 时间不够时，明确说「核心路径已完成并验证，以下是我计划补的边界和测试」，比假装完成好。

### 3.6 考前练习清单（按优先级）

1. 用 Next.js App Router 写一个文章列表 + 文章详情 demo：SSG/ISR、`generateMetadata`、sitemap、JSON-LD、面包屑、多语言路由（可只做 2 种语言）。
2. 手写 5 个小题：`useDebounce`、带取消的 `useFetch`、`buildCanonical`、`buildHreflang`、`sanitize` 使用；每个配单测。
3. 做 2 道 bug 修复：闭包旧值 / 竞态请求；SSR 水合不一致。
4. 练 2 道 AI 协作：让 AI 生成后自己找 5 个问题并修；让 AI 补表驱动测试。
5. 练「边写边说」：5 分钟讲清你的实现思路、边界、测试和没做的部分。

---

## 4. 第二轮：直系领导面试（项目）

> **重要**：所有简历项目细节、数字口径、连环追问，统一参考 [interview.md](file:///Users/holmes/codeT/DOCS/docs/07-面试/interview.md)，本文不重复。
> 这一轮真正要准备的是：**用 Bybit 的语言重讲你的项目**、**回答「为什么从支付转内容/SEO」**、**表明 relocation 和 English 意愿**、**展示你入职后怎么干活**。

### 4.1 这一轮面试官在看什么

- 项目是不是你做的：架构决策、难点、数字口径、失败教训。
- 能不能把能力迁移到 SEO/Learn/Wiki：SSR、多语言、内容渲染、配置化、监控、转化。
- 是不是技术负责人思维：优先级、跨团队、稳定性、Review、上线回滚。
- 动机是否稳定：为什么离开支付金融？为什么 Bybit？为什么 KL？能待多久？
- 沟通与英语：能否跟 SEO/内容/产品/设计/后端/数据协作。

### 4.2 2 分钟自我介绍（Bybit 定制版，中文）

> 面试官您好，我叫王鹏程，9 年前端经验，之前在 KuCoin 做 KuCard 前端负责人，负责支付卡、P2P、快捷支付、大额交易 4 条业务线，带 1 名前端，做方案、任务拆分、Code Review 和上线跟进。
>
> 我的主线是复杂 Web 核心链路：从 0 到 1 搭 KuCard 响应式 Web/H5，把申卡流程做成渠道配置化；主导 Umi 3 到 Next.js SSR 迁移，结合性能监控把 LCP P75 从 3.75 秒降到约 1.5 秒，CLS 从 0.16 降到 0.05；也做过国际化、多租户和地区合规适配，以及 Sentry、埋点、大盘和 A/B 测试，申卡转化率从 11% 提升到 37%。
>
> 更早我在世相做过 BraftEditor 富文本二次开发、富文本 JSON 解析包和卡片配置渲染，在 58 做过 Web 性能优化和 Node.js 监控系统。
>
> 我这次看 Bybit 这个岗位，是因为它需要的不只是写页面，而是把 SSR 性能、多语言/多站点、内容模板与发布、监控和增长结合起来。我的 SSR、国际化、内容渲染和监控经验可以直接迁移；技术 SEO 我没有直接负责过，但我系统补了抓取、渲染、索引、canonical、hreflang、sitemap 和结构化数据的机制，也愿意从审计和模板治理开始落地。另外我明确接受去吉隆坡工作，也在持续准备英语协作。

**注意：** 自我介绍不要背成简历朗读。上面按「我是谁 → 三个可迁移能力 → 为什么这个岗位 → relocation」组织，控制在 2 分钟。英语版见第 6 节。

### 4.3 项目题怎么答：先看 `interview.md` 的这些章节

| 面试官可能问的项目 | 对应 `interview.md` 章节 | 迁移到 Bybit 的钩子 |
| --- | --- | --- |
| KuCard 从 0 到 1、技术选型、团队协作 | 3.1—3.2、3.5 | 内容平台从 0 到 1：模板、组件、工程规范、跨团队 |
| 申卡流程配置化、接入 Wallester/Immersve、SOP | 3.3（3.7—3.12） | 内容模板/区块配置：只做流程 JSON，不做万能 DSL；配置校验、灰度、回滚 |
| 国际化、多租户、地区合规 | 3.4（3.13—3.17） | 多站点/多语言：locale 路由、hreflang、缓存 key 隔离、fallback、测试矩阵 |
| Next.js SSR 迁移、LCP/CLS | 3.6（3.18—3.30） | 抓取/渲染、CWV、CDN/缓存、SSR/SSG/ISR 选型、性能监控 |
| RN 迁移 Agent Skill | 3.7（3.31—3.36） | AI Agent 工作流：Skill、差异参考、规范、UI 校验、效果口径 |
| Sentry、埋点、大盘、SLA | 3.8（3.37—3.42） | 质量/监控/告警/回滚：内容站点 SEO 与性能监控 |
| 神策漏斗、A/B、11%→37% | 3.9（3.43—3.50） | 内容转化：漏斗、实验、指标口径、护栏 |
| P2P/快捷支付/大额交易 | 3.10 | 多业务线复用、国际化、合规 |
| Webpack 打包优化 | 4.5 | 性能工程：首屏/资源/构建预算 |
| 北斗监控、Web 性能指标页 | 4.6—4.8 | 监控平台、指标口径、跨团队接入 |
| BraftEditor、富文本 JSON、卡片系统 | 5.2—5.5 | **内容生产/渲染最直接迁移**：编辑器、JSON 渲染、卡片配置、XSS、多端 |
| 直播/腾讯云 IM | 5.6 | 媒体/实时内容（非核心，了解即可） |

> 用法：面试前把 `interview.md` 的对应章节过一遍，重点记「数字口径」和「边界反思」，不要逐字背。被追问项目细节时，按 `interview.md` 的「面试官潜台词 → 参考答案 → 高分思路 → 关键词」答。

### 4.4 三个「可迁移故事」（每个 60—90 秒）

#### 故事 1：Next.js SSR 迁移 → 抓取、渲染与体验

**对应 JD：** SSR/SSG、性能、抓取与索引。

> KuCard 原来 Umi 3 是 SPA，首屏体验和可抓取性都不好。我主导迁到 Next.js SSR：先梳理路由和页面类型，区分强个性化支付页和可缓存页面；服务端预取数据，处理水合和缓存隔离；再用 Chrome DevTools、Lighthouse 和线上 RUM 定位 LCP/CLS，把 LCP P75 从 3.75 秒降到约 1.5 秒，CLS 从 0.16 降到 0.05。
>
> 放到 Bybit 内容站点，我会先判断页面类型：文章/Wiki 更适合 SSG/ISR + CDN，强实时页面再 SSR。重点不只是「用 Next.js」，而是保证关键内容在 HTML 里、元信息正确、缓存能按语言/发布失效、性能用真实字段数据验证。

**可能追问：** SSR 和 SSG 怎么选？水合不一致怎么查？LCP 怎么定位？缓存 key 怎么设计？——参考 `interview.md` 3.6 节和本文第 2 节。

#### 故事 2：BraftEditor + JSON 解析 + 卡片系统 → 内容模板与发布

**对应 JD：** 通用内容页面模板、组件、内容平台接入。

> 我在世相做过开眼内容的编辑和渲染链路：基于 BraftEditor 二次开发，支持图片/音视频上传、粘贴处理、字体行高等控件；又写了富文本 JSON 解析包，让小程序和 H5 都能渲染同一份内容；还接卡片系统，由接口下发卡片配置，前端提供通用业务组件。
>
> 这段经验让我理解内容站点的两个核心：一是内容模型和渲染要解耦，编辑产出的结构化数据要能被多端稳定消费；二是模板/组件要有清晰的数据契约和 fallback，不能让每个页面自己写一套。如果做 Learn/Wiki，我会把文章、词条、列表、专题的模板和区块组件统一起来，同时把 SEO 元信息、JSON-LD、面包屑、目录、相关阅读和 CTA 做成模板能力，而不是页面级复制。

**诚实边界：** 世相的卡片配置和我后来做的申卡配置化都只做到「配置驱动到什么程度」的边界，不是万能 CMS/低代码平台；不要吹成完整内容管理平台。

#### 故事 3：国际化 + 多租户 + 监控/转化 → 多站点与增长闭环

**对应 JD：** 多站点、多语言、监控、搜索表现与转化。

> KuCard 支持多地区、多语言和多租户差异配置，前端要处理 locale、币种、地址格式、合规文案、隐私同意和缓存隔离。我的体会是：多语言不是接一个 i18n 库，而是 URL、canonical/hreflang、sitemap、缓存 key、fallback、测试矩阵一起设计。
>
> 另外我做过 Sentry 大盘、阈值告警接 Lark、Kunlun 埋点、神策漏斗和 A/B，把申卡转化率从 11% 提升到 37%。放到内容业务，就是要把「页面性能/错误监控」和「自然流量/收录/点击/转化」连起来看：先保证页面可抓取、可访问、够快，再看内容模板和 CTA 对转化的影响。技术改动必须能说清指标口径和验证方式。

### 4.5 这一轮高频问题与答法

**Q1｜你简历里没有 SEO / 内容站点经验，为什么觉得能做这个岗位？**
- 答法：用 0.3 节的桥接话术。承认没有直接经验 → 列三个迁移能力（SSR/性能、i18n/多租户、内容渲染/配置）→ 说明已补技术 SEO 机制 → 给出入职 90 天切入路径。**不要编造 SEO 项目。**
- 可能追问：「你补了哪些 SEO 知识？」准备 3 个具体点：抓取/索引区别、SSR vs SSG/ISR 选型、canonical/hreflang/sitemap/JSON-LD 的正确用法 + 一个验证工具。
- 追问：「如果让你一周内修一个索引问题，你怎么做？」答：先用 Search Console/URL Inspection/日志定位是抓取、渲染、canonical、noindex、状态码还是内容质量；再做最小修复和验证，不盲改模板。

**Q2｜为什么从支付金融转到 SEO/内容运营？是不是逃避支付业务？**
- 答法：不是逃离，是能力叠加。支付业务让我练了复杂链路、合规、SSR 性能、监控和转化；Bybit 这个岗位吸引我的是它把前端和增长直接连接：技术 SEO、内容模板、多语言、性能和 AI 工作流都在一个业务里。我想从「单条支付链路」扩展到「内容平台 + 自然增长」，这是能力半径升级，不是归零。
- 不要说前公司坏话，不要只说「想学新东西」。

**Q3｜为什么选择 Bybit？为什么是吉隆坡？**
- 答法结构：对业务/岗位的兴趣 + 对团队/市场机会 + relocation 决心。
- 示例：
  > Bybit 是全球化加密交易平台，Learn/Wiki 这种内容业务天然是多语言、多地区、强 SEO 的，前端能直接影响搜索可发现性和内容转化，这和我做过 SSR 性能、国际化、内容渲染、监控与转化的背景能接上。吉隆坡对我来说是明确的 relocation 选择，我接受 onsite/混合办公和跨地区协作，也做好了签证、搬迁和时间安排上的准备。
- **必须准备的实际问题：** 什么时候能到岗？需要签证吗？有没有护照？是否接受薪资/合同形式？是否接受试用期？家人是否支持？——按真实情况答，不要含糊。

**Q4｜你带过几个人？怎么保证交付质量？**
- 答法参考 `interview.md` 1.5、3.5 节：带 1 名前端，偏技术负责人，负责任务拆分、方案评审、Code Review、上线跟进、SLA；影响半径不止汇报线，比如推动后端 SOP、推动 H5 接北斗、Skill 团队复用。承认没带过大团队，给出可迁移方法：任务拆小、验收标准前置、代码 Review 清单、灰度/回滚、复盘。
- 不要吹管理经验。

**Q5｜讲一次线上事故/最难的问题/失败经历。**
- 选真实案例，按 STAR：背景 → 影响 → 定位（日志/监控/复现）→ 修复/止损 → 根因 → 防复发（测试/告警/流程）。
- 可从 `interview.md` 挑：SSR 水合/性能问题、Sentry 校验接口报错、配置错误、RN 迁移难点、跨团队协作。**数字要准确，记不清就说记不清。**
- 失败反思要具体：比如一开始只盯技术指标，后来学会同时看业务转化和护栏指标；或者配置化边界没提前对齐导致返工。

**Q6｜和产品/设计/后端/SEO 意见不一致怎么办？**
- 答法：先对齐目标和指标 → 把分歧转成可验证假设 → 给方案和成本/风险选项 → 小步实验或灰度 → 用数据复盘。
- 例：SEO 想加内容区块，产品和设计担心影响体验 → 先明确对 CTR/转化的目标，做小流量实验，盯 CWV/跳出/转化护栏；不牺牲用户体验做堆砌。
- 对 SEO 团队：尊重其专业判断，但前端要讲清实现成本、渲染方式、缓存/发布限制，共同定义可验收的技术标准。

**Q7｜你怎么做 Code Review / 保证 AI 代码质量？**
- 答法：Review 看正确性、边界、安全、性能、可维护性、测试；AI 代码额外看「幻觉 API、SSR 兼容、错误处理、类型逃逸、安全」。参考第 3 节检查清单。
- 可以提 RN Skill 的规范与 Figma UI 校验，说明你有把规范工程化的经验。

**Q8｜你入职后前 30/60/90 天做什么？**
- 答法用 1.4 节：先审计和可观测，再模板和发布闭环，再规模化和增长。强调会先和 SEO/内容/后端对齐现状和数据，不急着做平台。
- 加分：提「我会先画页面模板清单和 SEO 元信息矩阵，找出高流量页面和问题页面，排优先级」。

**Q9｜你的优点/缺点是什么？**
- 优点：复杂核心链路的 ownership、能把性能/监控/转化做成闭环、有内容编辑器和跨端渲染经验、愿意沉下心做基础治理。
- 缺点：要真实且能改进：比如「技术 SEO 的生产经验是短板，我现在在系统补，并且已经能讲清机制和验证方法；另外我过去管理幅度只有 1 人，正在学习如何更大范围影响跨团队」。不要用「我太追求完美」这种假缺点。
- 「英语口语」如果也是短板：承认，说正在每天练，能读写技术文档和英文会议沟通；不要说「完全没问题」除非真的可以。

**Q10｜你对薪资/地点/出差/时区/语言有什么期望？**
- 按真实情况准备底线和表达方式：优先关注岗位成长和 relocation 支持；薪资可给范围但不要过早锁死；确认办公地点、是否混合、是否需要跨时区开会、英语使用比例、签证支持。
- 这些是实际问题，不要含糊到让面试官担心你来了就走。

### 4.6 反问清单（直系领导面）

挑 2—3 个，不要问百科题或福利优先：

1. 这个岗位目前最优先解决的是技术 SEO 治理、内容模板/发布效率，还是性能与稳定性？三者大概怎么排优先级？
2. Learn/Wiki 现在的页面是自研内容平台还是第三方 CMS？前端主要卡点在内容接入、渲染、缓存/CDN，还是多语言？
3. 团队现在怎么衡量这个岗位的产出？看自然流量、收录/索引、发布效率、性能，还是转化？
4. SEO、内容、产品、后端、数据之间目前协作流程是怎样的？有没有 Search Console / 日志 / 埋点数据可共享？
5. 团队对 AI Agent / 工程效率的期待是什么？是个人提效还是会做成团队工具？
6. 这个岗位在吉隆坡团队的协作方式、英语使用比例、以及入职前 3—6 个月最重要的 deliverable 是什么？

---

## 5. 第三轮：交叉面试

> 交叉面可能来自其他技术团队、资深工程师或跨部门，风格更发散：技术 SEO 原理、系统设计、Next.js/React 深度、性能、监控、协作价值观都会问。核心是**判断你是否可靠、能不能跨团队把事做成**。
> 第 2 节的技术 SEO 题这里不重复，但会被追问；下面补系统设计、工程化、行为面和场景题。

### 5.1 系统设计题（最可能考）

#### 设计题 1：设计一个多语言 Learn/Wiki 内容站点前端架构

**题目：** Bybit 有文章、Wiki 词条、分类、专题/着陆页，多语言、多地区，内容由 CMS 提供，要求 SEO 友好、性能好、发布快、可扩展。你怎么设计？

**答题框架：**

1. **澄清需求与约束**
   - 内容类型/规模/更新频率？语言/地区数量？是否多站点（域/子域）？是否需要个性化/登录态？SEO 当前最大问题？发布频率？团队规模？能否用 Next.js/Vercel 还是自建 CDN/Node？
2. **架构分层**
   - 内容层：CMS/内容平台输出结构化内容（文章、词条、区块、作者、分类、关系），定义数据契约。
   - 渲染层：Next.js App Router + 按页面类型选择 SSG/ISR/SSR；服务端组件输出正文、meta、JSON-LD、面包屑、内链；客户端组件只做交互。
   - 路由/多语言：`/[locale]/learn/[slug]`、`/[locale]/wiki/[...]`；locale 配置中心；URL 永久化策略；重定向表。
   - 模板/组件层：ArticleTemplate、WikiTemplate、ListTemplate、LandingTemplate、区块组件（Hero/Prose/FAQ/CTA/Related/Author/TOC）；统一 SEO 能力封装。
   - 数据访问/BFF：内容 API 聚合、缓存、草稿/预览、权限；必要时 Node BFF 做裁剪、聚合、鉴权、缓存。
   - 缓存/CDN：静态页 CDN；ISR/按需 revalidate；缓存 key 含 host/locale/tenant/版本；发布事件触发 purge；用户态 bypass。
   - 发布/观测：CI 质量门禁、灰度、回滚；Search Console/日志/RUM/Sentry/转化监控。
3. **SEO 设计要点**
   - 每个模板统一输出 title/description/canonical/hreflang/OG/JSON-LD；URL 稳定；分页/筛选索引策略；sitemap 分片；内链/面包屑；404/410/301 规范；内容关键信息 SSR/SSG。
   - 多语言：每语言独立 URL、self canonical、hreflang 互指 + x-default、`html lang`、翻译 fallback 策略；语言切换保持路径映射。
4. **性能设计**
   - SSG/ISR + CDN 降低 TTFB；图片/字体优化；控制 JS 体积和第三方脚本；CWV 字段监控；按模板做性能预算。
5. **发布与回滚**
   - 内容发布 → 构建/增量生成 → 缓存失效 → sitemap 更新 → 预热/验证；失败回滚；配置版本化。
6. **演进路径**
   - 先统一模板/SEO 能力 → 再做内容接入和发布自动化 → 再做实验/个性化/推荐 → 最后平台化，不一步到位做低代码 DSL。
7. **验证与指标**
   - 收录率、索引错误、自然流量、CTR、CWV、LCP、发布时长、回滚率、内容接入工时。

**加分句：**「我会先看内容类型和更新频率再选渲染；文章和 Wiki 读多写少，优先 SSG/ISR + CDN；强个性化或高频数据才用 SSR/CSR。模板化的关键是统一 SEO 和数据契约，而不是把所有页面做成一个万能模板。」

#### 设计题 2：把现有 CSR 内容站迁到 SSR/SSG，怎么保证 SEO 不回退？

**答题框架：**

- 先审计：现有 URL、收录、排名、流量、sitemap、canonical、重定向、正文是否可抓取、CWV；保存基线。
- 路由映射：旧 URL → 新 URL，尽量不变；必须变就 301 映射表，处理尾斜杠/大小写/分页/语言路径，防重定向链和循环。
- 渲染策略：按页面类型选 SSG/ISR/SSR；关键内容、meta、JSON-LD 服务端输出；客户端只做增强。
- 数据/缓存：服务端数据预取；缓存 key 隔离；发布更新 revalidate；避免跨语言/用户态污染。
- 兼容与灰度：先低风险目录/语言灰度，保留旧站回滚；监控抓取/索引/错误/CWV；逐步切换。
- 发布后验证：URL Inspection、sitemap、Search Console、日志、CWV、核心页面 E2E/SEO 断言；对比基线。
- 风险：水合不一致、软 404、canonical 错误、重定向链、正文未输出、JS 阻塞、TTFB 变慢、缓存污染、搜索引擎重抓发现延迟。

#### 设计题 3：内容发布后如何让 CDN/搜索快速看到最新页面？

**答题框架：**

- 发布事件驱动：CMS/发布平台发事件 → 触发 Next.js on-demand revalidate（按 path/tag）→ 清理 CDN 缓存（按 URL/tag/locale）→ 更新 sitemap lastmod → 关键页预热 → 验证。
- 缓存分层：浏览器缓存、CDN、Next 数据缓存、ISR 页面缓存；每层 TTL/stale-while-revalidate/版本 key；不要全站 purge。
- 一致性：内容版本号、发布快照、失败重试和告警；不覆盖并发发布。
- 搜索侧：搜索引擎按自己的抓取频率来，前端能做的是保证源站和 sitemap 新鲜、URL 稳定、内链可达、用 URL Inspection 验证；不要指望「主动推送」保证秒收录。

#### 设计题 4：设计内容转化漏斗与 A/B 实验

**答题框架：**

- 目标指标：内容访问 → 阅读深度/滚动 → 点击 CTA → 注册/交易；分子分母、时间窗口、去重。
- 埋点：曝光/点击/滚动/转化事件，事件 schema、校验、采样、隐私合规。
- 实验：随机分流、样本量、周期、护栏（CWV、错误率、跳出、SEO 收录），避免 cloaking；指标显著性。
- 分析：按页面模板/语言/地区/来源拆分；不要只看单点 CTR 忽略转化质量。
- 你的案例：神策漏斗、A/B、11%→37%；诚实说是组合收益，不硬拆单项贡献。参考 `interview.md` 3.9 节。

#### 设计题 5：设计一个 AI Agent 工作流做内容页面检查/迁移

**答题框架（结合你的 RN Skill）：**

- 场景：SEO/内容页面审计或模板迁移；输入页面/仓库/规范；输出问题清单、修复建议、测试。
- 工具与权限：只读知识库/代码、最小权限；写操作需要人工确认；敏感信息脱敏；沙箱/超时/限流。
- 工作流：SKILL.md 定义规范 → 检索差异参考/代码规范 → 生成计划 → 小步修改 → 自动检查（lint/test/SEO 断言）→ 人工 Review。
- 评测：准确率、误报率、返工率、耗时、人工接管率；保留 prompt/版本/样本回归集。
- 边界：复杂判断和架构决策不交给 Agent；结果必须可验证、可回滚。
- 你的例子：RN 迁移 Skill 13→8 人日（本人排期），强调口径。

### 5.2 工程化与架构高频问

**Q1｜内容站点怎么抽象模板和组件，才不变成重复页面？**
- 答题：按内容类型定义模板（文章/词条/列表/专题），按区块定义组件（正文、目录、FAQ、相关阅读、作者、CTA、Breadcrumb）；统一布局和 SEO 元信息生成；内容数据契约用 schema 校验；样式用 design tokens；只抽象重复模式，避免万能组件/过度配置化。参考你做配置化的边界：先做流程 JSON，不做万能 DSL。

**Q2｜多站点/多租户内容场景，缓存怎么防串站？**
- 答题：缓存 key 包含 host、path、locale、tenant、版本、设备（如需要）；`Vary` 正确；用户态/个性化不走公共缓存；CDN 按 host/path 分桶；发布按 tag/语言失效；测试矩阵覆盖多租户/多语言。参考 `interview.md` 3.14。

**Q3｜富文本内容怎么保证安全和一致渲染？**
- 答题：优先结构化 JSON → 白名单组件映射；HTML 用 sanitize 白名单；链接协议限制、外链 rel；图片/视频域名白名单；服务端输出避免 XSS；多端渲染用同一解析包；样式隔离/版本化；单测覆盖恶意输入。参考 `interview.md` 5.2—5.3。

**Q4｜SSR/Next.js 常见坑？**
- 服务端/client 输出不一致导致水合错误；`window/document` 在服务端报错；缓存污染；`fetch` 缓存默认值与预期不符；动态路由构建/回退；metadata 异步/失败兜底；streaming 与状态码/重定向；大页面 RSC payload/HTML 体积；第三方脚本阻塞；日期/时区/语言格式化不一致。每个给一个排查/修复方法。

**Q5｜React 性能怎么排查？**
- 先量化（Profiler、Long Task、RUM），再定位重渲染/大 DOM/长任务/网络；用 memo/selector/虚拟列表/拆分/useTransition；避免盲目 useMemo/useCallback；测量前后。内容页尤其看 hydration 成本、第三方脚本、图片/字体、广告位 CLS。

**Q6｜测试策略怎么定？**
- 单测：纯函数/工具（canonical、hreflang、schema、sanitize、格式化）、hooks/reducer；组件测试：用户行为、错误/空态、可访问性；E2E：核心模板发布、跳转、多语言、重定向、搜索/筛选、404；视觉回归可选；SEO 断言：CI 检查关键页面 title/canonical/hreflang/JSON-LD/状态码/正文；性能预算/Lighthouse CI；监控补线上。

**Q7｜发布回滚怎么保证 SEO 安全？**
- 版本化部署 + 灰度 + 回滚；配置/内容版本回滚；sitemap/重定向/缓存随版本；上线前 SEO 差异对比（diff 关键元信息/URL/状态码）；回滚后清理 CDN 缓存并验证；不要把回滚变成大量 302/临时页。

**Q8｜Node.js/BFF 在内容站点能做什么？**
- 聚合内容 API、裁剪字段/多语言拼装、鉴权、缓存、预览、重定向表、sitemap/feed 生成、图片处理、A/B 分流、埋点代理；注意无状态、超时重试、缓存、错误隔离、日志脱敏。你有 Express/TS REST API、Umajs/Redis 监控经验，能讲清边界，但不假装高级后端。

**Q9｜AI Agent 在生产里怎么控权限和评估？**
- 最小权限/只读优先/人工确认写操作；工具白名单、参数校验、沙箱、超时、限流、审计日志；prompt 注入防护（不信任网页/文档内容、工具结果隔离）；评测集/回归/人工抽检；成本/延迟监控；失败降级。可结合 RN Skill 讲。

### 5.3 场景题（快问快答）

**Q1｜一个高流量文章页突然从 Google 消失，怎么排查？**
- 先确认范围（单页/模板/全站、单语言/全语言）和时间点。
- 检查：是否 5xx/超时/误 noindex/robots 拦截/canonical 错误/URL 返回 401/410；是否发布导致模板/元信息出错；是否被惩罚/手动操作；是否渲染后正文为空；是否 CDN 返回旧版/错误版；Search Console 覆盖率/URL Inspection；服务器日志抓取状态；对比代码/配置变更。
- 止损：回滚最近发布/恢复 200/修正 meta；再定位根因和补监控。不要盲目提交 sitemap 或改内容。

**Q2｜一个页面收录了但不产生点击，怎么优化？**
- 看 Search Console 查询、展示、CTR、平均排名；判断是排名低还是 CTR 低。优化 title/description 与搜索意图匹配、结构化数据、URL/面包屑、内容质量/深度、内链；做小流量/前后对比；不要堆砌关键词或做标题党。和 SEO/内容团队一起定。

**Q3｜产品想给不同地区跳不同首页，你怎么看？**
- 自动 302 根据 IP/语言可能影响抓取、分享和用户选择；优先可选择/可发现的语言/地区页，提供明确切换并记住偏好；如需自动建议，用可关闭的提示而不是强制跳转；SEO 侧 hreflang 让搜索引擎理解各版本。给权衡和验证方案。

**Q4｜App 内 WebView 和浏览器搜索要共用内容页，怎么处理？**
- 内容页统一 URL/SSR；WebView 只做壳和桥接，不改变正文；按 UA 做必要能力降级但不 cloaking；APP deep link/通用链接有 fallback；关键内容可抓取；性能监控区分端。可引用 JSBridge 经验和多端渲染。

**Q5｜如果 SEO 团队要求你周五上一个大改动，但测试没覆盖，你怎么做？**
- 对齐目标与风险，拆小/灰度/保留开关和回滚；补关键 SEO/回归断言；若风险不可控，给替代时间或分阶段方案；不盲目拒绝，也不硬上导致线上事故。用数据和成本沟通。

**Q6｜你发现同事的代码有 SEO 问题但不在你范围，怎么办？**
- 先私下/在 Review 中给具体证据和修复建议，把规则沉淀到模板/CI 检查，避免只修一处；尊重 owner，必要时和 leader 对齐优先级。体现协作和系统化思维，不是「越权」或「不管」。

### 5.4 行为面 / 价值观高频题（STAR 准备 5 个故事）

准备 5 个真实故事，每个 90 秒：

1. **复杂项目 ownership**：KuCard 从 0 到 1 / SSR 迁移 / 配置化 SOP。
2. **推动跨团队**：推动后端 SOP、推动 H5 接北斗、推动监控告警接入 Lark。
3. **处理冲突/优先级**：需求冲突、上线压力、质量与进度平衡。
4. **失败/复盘**：真实 bug/事故/判断失误 + 防复发。
5. **影响他人/沉淀**：带 1 名前端、Code Review、RN Skill 团队复用、SOP/checklist。

**常见问题：**

- 讲一次你从 0 到 1 负责的项目，你做了什么别人没做的？
- 讲一次你和产品/后端/设计有分歧，怎么解决？
- 讲一次你在时间很紧的情况下怎么保证质量？
- 讲一次你犯的错/线上事故，怎么处理、学到什么？
- 讲一次你主动做了职责之外的事，结果如何？
- 你如何理解「技术负责人」？和 Manager 的区别？
- 你如何在远程/跨时区/跨文化团队里工作？
- 你为什么频繁换工作/空窗期怎么解释？——按真实时间线，正面简洁，不编。
- 你对加密/Bybit 业务了解多少？——诚实说使用/研究过哪些公开产品；可以把 KuCard 支付金融经验与 Bybit 的全球化、合规、安全、转化联系起来，但不要不懂装懂。

### 5.5 交叉面最后的反问

- 从跨团队视角看，这个岗位最容易卡在什么地方？是 SEO 需求优先级、内容平台能力，还是发布/缓存流程？
- 团队怎么做技术决策和验收？有没有 SEO/性能的硬性门禁或 SLA？
- 这个岗位未来 6—12 个月的成长路径是什么？是偏技术专家、全栈/平台，还是偏业务增长？

---

## 6. 英文口语最小准备包（KL 岗位加分项）

> 不准备英文题库全量翻译；只准备最可能用到的 5 段，练到能自然说、不背稿感。如果面试官用英文问，允许自己说「Let me think for a second」再组织；听不清就确认，不要硬答。

### 6.1 1 分钟英文自我介绍

> Hi, I'm Pengcheng Wang. I have about nine years of frontend experience. Most recently at KuCoin, I was the frontend lead for KuCard, covering payment card, P2P, quick payment, and large transactions. I led a small team of one frontend engineer, handling technical design, task breakdown, code review, and release follow-up.
>
> My core strength is complex web products: I built KuCard's responsive web app from scratch, made the application flow configurable across channels, and led the migration from Umi 3 to Next.js SSR. We improved LCP P75 from 3.75 seconds to about 1.5 seconds and reduced CLS from 0.16 to 0.05. I also worked on internationalization, multi-tenancy, monitoring, and conversion experiments.
>
> I'm interested in this role because it combines SSR performance, multilingual content pages, templates, and SEO-driven growth. I don't have direct SEO production experience, but I've studied the fundamentals and my SSR, i18n, and content rendering experience transfers well. I'm also ready to relocate to Kuala Lumpur and work in an English-speaking team.

### 6.2 项目英文摘要（SSR / content）

> One project I'm proud of is the KuCard SSR migration. The old app was a client-side SPA built with Umi, so the first screen depended on JavaScript and performance was unstable. I led the migration to Next.js SSR: we split page types, moved data fetching to the server, handled hydration and cache isolation, and optimized LCP and CLS with real-user monitoring. LCP P75 went from 3.75s to around 1.5s, and CLS from 0.16 to 0.05.
>
> For a content site, I would choose SSG or ISR with CDN for article and wiki pages, and SSR only for personalized or real-time pages. The key is to make sure the main content and metadata are in the server-rendered HTML, and verify with field data, not just Lighthouse.

### 6.3 为什么 Bybit / 为什么吉隆坡

> Bybit is a global crypto platform, and Learn and Wiki are naturally multilingual, multi-region, and SEO-driven. That's exactly where my experience can compound: SSR performance, internationalization, content rendering, monitoring, and conversion. I see this as an expansion of my scope, not a reset.
>
> Kuala Lumpur is a deliberate choice for me. I'm comfortable with relocating, working on-site or hybrid, and collaborating across time zones. I'm also actively improving my English for daily work.

### 6.4 承认 SEO 短板

> I want to be clear: I haven't owned a production SEO content site before. What I have is adjacent experience: Next.js SSR migration, Core Web Vitals, i18n and multi-tenant caching, rich text and content rendering, and monitoring. I've also studied the technical SEO basics: crawling, rendering, indexing, canonical, hreflang, sitemap, and structured data. In the first 90 days, I would start with an audit and observability, then improve templates and the publishing loop, instead of building a big platform upfront.

### 6.5 高频短句

- 澄清：`Could you clarify whether you care most about SEO correctness, performance, or delivery speed here?`
- 争取时间：`Let me think for a second and walk you through my approach.`
- 承认边界：`I haven't done that in production, but I understand the mechanism. The closest thing I've done is...`
- 讲取舍：`There's a trade-off here. SSG gives better caching and TTFB, but content updates need revalidation; SSR gives fresher data but costs more and needs careful caching.`
- 讲验证：`I would verify it with real-user data and Search Console, not just a local Lighthouse run.`
- 结束：`That's my approach. I'm happy to go deeper on any part.`

---

## 7. 公司与岗位背景：面试前必须核对的事实

> 不要背未经核实的数字/新闻；面试中引用业务事实要谨慎。下面只给方向，具体以官网和面试前调研为准。

### 7.1 Bybit 业务与这个岗位的关系

- Bybit 是全球加密资产交易平台，业务通常覆盖现货/衍生品交易、Earn、Copy Trading、Web3、支付卡等（以官网当前信息为准）。
- Learn 承担用户教育、内容营销、SEO 获客；Wiki 承担概念词条/帮助型搜索；两者都是**多语言、多地区、强搜索入口**的内容产品。
- 内容业务的目标不是单纯「发文章」，而是：**可发现（SEO）→ 访问体验（性能/可访问）→ 信任（专业/合规/安全）→ 转化（注册/交易/学习）**。
- 你的 KuCard 支付金融背景与 Bybit 的全球化、合规、安全、转化有相通之处，但不要假装很懂加密交易产品和行情；可以准备 1—2 个你真实了解的 Bybit 产品或内容页面观察。

### 7.2 面试前 30—60 分钟调研清单

- [ ] 浏览 Bybit Learn 首页、文章详情、分类/专题、Wiki 首页和词条页。
- [ ] 查看页面源码：正文是否在 HTML、title/description/canonical/hreflang/JSON-LD。
- [ ] 查看 `robots.txt`、`sitemap.xml`（是否分语言/类型/index）。
- [ ] 用 Lighthouse/PageSpeed 看文章页移动端 CWV。
- [ ] 搜索 `site:bybit.com/learn`、`site:bybit.com/wiki`，观察收录和标题。
- [ ] 看官网 About/Careers/Newsroom，确认公司最新业务和价值观，不引用过时信息。
- [ ] 准备 2 个观察 + 1 个问题（不要给空泛建议）。

### 7.3 Relocation / 实际条件准备

面试中一定会确认或需要你主动说明：

- 是否接受长期在吉隆坡工作？on-site 还是 hybrid？是否需要签证支持？
- 最快到岗时间、是否有护照/办理时间、是否需要处理现工作交接。
- 是否接受跨时区会议、英语工作环境、当地雇佣合同/薪资币种/税务安排。
- 薪资期望：给一个合理范围或说「更看重岗位匹配，可以在了解职级和整体 package 后沟通」，但不要完全不表态。
- 家庭/搬迁支持需求：按实际说，避免入职后反悔。

### 7.4 你可以在面试中问的业务问题

- Learn/Wiki 目前流量结构中自然搜索占比多少？最关注哪些语言/地区？
- 内容生产是自研 CMS 还是第三方？发布流程多长？预览/审核/多语言翻译怎么协作？
- SEO 团队和前端的分工是什么？谁负责关键词/内容质量，谁负责技术 SEO/模板？
- 目前最大的技术债是哪块：渲染、缓存、sitemap/索引、多语言、性能，还是内容接入效率？
- 岗位是偏「SEO 技术治理」还是「内容前端 + 平台」？比例大概多少？

---

## 8. 7 天准备计划（按优先级）

> 如果时间更紧，按「第 1 天 → 第 2 天 → 第 3 天」优先，其他顺延。

### Day 1：岗位与项目叙事

- [ ] 精读本文第 0、1、4 节，写出你的 2 分钟中文自我介绍并录音检查。
- [ ] 过一遍 `interview.md` 的数字口径清单和 KuCard 3.3—3.9、4.5—4.8、5.2—5.5 节。
- [ ] 准备 3 个可迁移故事（SSR、内容渲染/配置、i18n+监控转化），每个练到 90 秒。
- [ ] 准备 5 个 STAR 故事：ownership、跨团队、冲突/优先级、失败复盘、影响他人。

### Day 2：技术 SEO 速成

- [ ] 精读本文第 2 节，能画出「抓取 → 渲染 → 索引 → 展现 → 点击 → 转化」链路。
- [ ] 能脱稿讲清：robots vs noindex、canonical、hreflang/x-default、sitemap、JSON-LD、SSR/SSG/ISR/CSR、软 404、分页/筛选页。
- [ ] 做 Bybit Learn/Wiki 页面调研，记录 3 个观察 + 2 个改进假设。
- [ ] 复习 Core Web Vitals（LCP/CLS/INP）和你的 LCP/CLS 口径。

### Day 3：AI Coding 演练

- [ ] 限时 45 分钟做一个文章列表/详情小 demo（Next.js + TypeScript + 可访问 + SEO metadata）。
- [ ] 手写并测试：防抖/取消请求、canonical/hreflang 工具、sanitize、Modal 焦点管理。
- [ ] 练一道 AI 代码审查 + 一道 bug 修复（闭包/竞态/水合）。
- [ ] 熟悉检查清单（第 3.4 节），练「边写边说」。

### Day 4：Next.js / 前端深度

- [ ] 复习 App Router：Server/Client Components、`generateMetadata`、`generateStaticParams`、`revalidate`/on-demand revalidate、`sitemap.ts`、`robots.ts`、streaming、缓存。
- [ ] 复习 React：状态/闭包/effect/竞态/并发特性/性能定位/水合不一致。
- [ ] 复习浏览器/网络：HTTP 缓存、CDN、状态码、重定向、CORS、XSS/CSRF/CSP、图片/字体优化。
- [ ] 复习测试：RTL、Jest、Cypress、CI 质量门禁。

### Day 5：系统设计与交叉面

- [ ] 练第 5.1 节 5 道设计题，每道用「澄清 → 架构分层 → SEO/性能/发布 → 指标 → 演进」口述一遍。
- [ ] 准备场景题：页面掉收录、收录无点击、自动地区跳转、发布缓存不更新、紧时间大改动。
- [ ] 准备反问清单（第 4.6、5.5 节）。

### Day 6：英文与 relocation

- [ ] 练第 6 节 5 段英文，录音回听；重点练自我介绍、项目摘要、SEO 短板。
- [ ] 准备 relocation 实际答案：到岗时间、签证/护照、办公模式、薪资范围、英语水平。
- [ ] 确认面试轮次时长、形式（是否共享屏幕/是否允许查资料/AI 工具）、面试官背景。

### Day 7：模拟面试与收尾

- [ ] 找人模拟或自录：2 分钟自我介绍 + 3 个项目故事 + 5 个 SEO 快问 + 1 道设计题。
- [ ] 过第 9 节红线与数字口径，确认没口误。
- [ ] 准备反问、感谢邮件、作品/简历材料；早睡。

---

## 9. 口径红线：这些话说错很致命

### 9.1 数据与事实口径

| 事项 | 正确口径 |
| --- | --- |
| 转化率 | 申卡转化率 **11% → 37%**（神策漏斗 + A/B 测试，组合收益，不硬拆单项贡献） |
| SSR 性能 | LCP P75 **3.75s → 约 1.5s**；CLS **0.16 → 0.05**；线上 RUM、核心申卡页、同口径前后窗口、P75 非均值 |
| RN 迁移工时 | 本人 KuCard 迁移，原 Meegle 排期 **13 人日 → 实际提测 8 人日，约 -38%**；**不是团队提效**；Skill 团队复用是另一件事 |
| Webpack 优化 | 构建产物 **parsed 体积下降约 47%**（原始统计 150MB→80MB，不含 sourcemap）；不是首屏/gzip |
| 配置化边界 | 只到**申卡流程 JSON**（channelId + 步骤数组/顺序/开关）；**没有表单 schema**；字段、校验、API 映射仍在组件代码 |
| 渠道名 | **Wallester、Immersve**（不是 Immersive）；`channelId` 拼写正确 |
| 编辑器 | **BraftEditor**（连写） |
| Umi | **Umi 3**（小写 i） |
| 监控 | 北斗：参与 Umajs/Redis/Node.js/TS 性能监控系统建设；负责 **Web 性能指标页面**（加载耗时、错误率、资源加载等）；不冒充 iOS/Android 客户端指标；Sentry 大盘/告警接入 Lark、Kunlun 埋点、SLA 汇报按 `interview.md` |
| Next.js 路由 | 迁移用的是 **Pages Router + getServerSideProps**；App Router/RSC 了解但不要说「生产大规模用过」 |
| 团队规模 | 带 **1 名前端**，偏技术负责人；4 条业务线；不吹大团队管理 |
| 内容经验边界 | 世相做过 BraftEditor 二次开发、富文本 JSON 解析包、卡片配置渲染、uniapp 多端；**不是大型 CMS/低代码平台 owner** |
| SEO 经验 | **没有直接负责过 SEO / Learn / Wiki 内容站生产项目**；只讲迁移能力和已学习的机制，不编案例 |

### 9.2 绝对不要说的话

- 「SEO 我很熟 / 我们以前做过 SEO，效果很好」——没有直接经验就不要编。
- 「SSR 就是 SEO。」——SSR 只是让内容可服务端输出，不等于索引/排名。
- 「Googlebot 不执行 JS。」——它会，但有成本/限制，所以不能赌。
- 「用 canonical 把所有重复页指向首页 / 把所有语言页 canonical 到英文。」——错误。
- 「被 robots 拦截了再加个 noindex 就行。」——拦了抓取，搜索引擎看不到 noindex。
- 「发布后搜索马上就能更新。」——搜索引擎有自己的抓取节奏，前端只能保证源站和 sitemap 新鲜可发现。
- 「配置化什么都能配 / 我们做了表单 schema。」——你只做了流程 JSON。
- 「RN 迁移团队提效 38%。」——是本人排期工时，不是团队。
- 「LCP 是我们均值的 1.5 秒。」——是 P75，不是均值。
- 「Webpack 首屏体积降了 47%。」——是 parsed 总产物体积。
- 不要给加密货币投资建议或假装很懂交易策略；不懂的产品细节就说不了解。

### 9.3 面试心态

1. **先承认边界，再展示迁移能力。** 没有 SEO 生产经验不致命，装懂才致命。
2. **每个回答给结论、口径、例子、验证。** 尤其是数字：先说怎么算，再说结果。
3. **把项目拉到 Bybit 场景。** 不要只讲支付业务细节，要主动说「这套能力放到内容站点就是……」。
4. **AI Coding 先想清楚再生成。** 面试官看的是判断和验证，不是盲信。
5. **relocation 和英语要明确。** 这可能是比技术更早的一票否决项。

---

## 10. 最后一页速查

**60 秒版本：**

> 9 年前端，KuCard 前端负责人，做支付卡、P2P、快捷支付、大额交易；核心是复杂 Web 核心链路：从 0 到 1、渠道配置化、Next.js SSR（LCP 3.75s→1.5s、CLS 0.16→0.05）、国际化/多租户、Sentry/埋点/漏斗/A/B（转化率 11%→37%）；更早在世相做过 BraftEditor、富文本 JSON 和卡片渲染，在 58 做过 Web 性能和 Node 监控；做过 RN 迁移 Agent Skill，本人排期 13→8 人日。  
> 这个岗位我最能贡献的是 SSR/性能、i18n/多租户、内容模板与渲染、监控和 AI 工作流；我缺的是 SEO 生产经验，但我补了抓取/渲染/索引、canonical/hreflang/sitemap/JSON-LD 的机制，愿意从审计 + 模板治理开始落地，也明确接受去吉隆坡。

**技术 SEO 一句话链：**

> 可发现（内链/sitemap）→ 可抓取（robots/状态码/性能）→ 可渲染（SSR/SSG 输出正文）→ 可索引（canonical/noindex/内容质量）→ 可展现（title/description/JSON-LD）→ 可点击/转化（意图/体验/CTA）→ 可验证（Search Console/日志/RUM/埋点）。

**三轮重点：**

- **AI Coding**：澄清 → 类型/契约 → 小步实现 → 边界/安全/SEO → 测试 → 讲取舍。
- **项目面**：项目细节看 `interview.md`；讲 3 个迁移故事；诚实 SEO 差距；明确 KL/English。
- **交叉面**：技术 SEO + 系统设计 + 性能/监控 + 跨团队 STAR；不会的承认边界，用相邻经验兜底。
