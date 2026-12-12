# 虚拟环境与包管理

目标始终是三件事：

1. **隔离**：项目用独立环境，不污染系统 Python
2. **声明**：写下你真正需要的包（可带版本范围）
3. **锁定 + 对齐**：钉死整棵依赖树，并让环境与锁文件一致

对应 npm：

| 角色 | npm                 | pip-tools                   | uv               |
| ---- | ------------------- | --------------------------- | ---------------- |
| 声明 | `package.json`      | `requirements.in`           | `pyproject.toml` |
| 锁定 | `package-lock.json` | 编译后的 `requirements.txt` | `uv.lock`        |
| 环境 | `node_modules`      | `.venv`                     | `.venv`          |

手写或 `pip freeze` 得到的 `requirements.txt` 看起来也有 `==`，但锁的是「这台机器此刻装了什么」，不是从声明解析出的依赖图，也没有 hash / 平台标记；`pip install -r` 只加不删，所以换机器、脏 venv 时仍可能不一致。

---

## 阶段一：venv + pip

标准库隔离 + 最原始安装。适合脚本、教学、依赖很少的项目。

**没有真正的声明/锁定分离。** `pip freeze` 只是环境快照。

```bash
# 创建并激活虚拟环境
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate

# 升级 pip（建议）
python -m pip install -U pip

# 安装
pip install flask
pip install 'flask>=3.0'
pip install flask==3.0.3

# 从文件安装（只增不删）
pip install -r requirements.txt

# 快照当前环境（不要当规范锁文件）
pip freeze > requirements.txt

# 卸载 / 查看
pip uninstall flask
pip list
pip show flask

# 退出环境
deactivate
```

常用文件：`requirements.txt`（手写或 freeze）。

---

## 阶段二：venv + pip-tools

在 venv/pip 之上补上「声明 vs 锁定」，类似 `package.json` → `package-lock.json`。

```
requirements.in      # 声明：flask>=3.0
        │ pip-compile
        ▼
requirements.txt     # 锁定：flask==3.0.3 以及全部传递依赖
        │ pip-sync
        ▼
.venv 与锁文件对齐（多余的包会删掉）
```

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install pip-tools

# 写声明（示例）
# requirements.in:
#   flask>=3.0
#   gunicorn

# 编译锁文件
pip-compile requirements.in
pip-compile requirements.in -o requirements.txt
pip-compile --generate-hashes requirements.in          # 锁制品 hash
pip-compile --upgrade                                  # 升级全部
pip-compile --upgrade-package flask                    # 只升级某个包

# 按锁文件对齐环境（安装缺失 + 删除多余）
pip-sync requirements.txt

# 开发依赖：requirements-dev.in 里写
#   -c requirements.txt
#   pytest
#   ruff
pip-compile requirements-dev.in
pip-sync requirements.txt requirements-dev.txt

# 仍可用 pip 查看，但不要再用 pip freeze 覆盖编译产物
pip list
```

生产安装（CI）：用已经提交的 `requirements.txt`，不要在 CI 里现场 `pip-compile`（除非有意升级）。

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install pip-tools
pip-sync requirements.txt
```

---

## 阶段三：uv

用一个工具覆盖：建 venv、安装、锁定、（可选）安装 Python。速度快，新项目优先。

### 3a. 兼容 pip / pip-tools 工作流（迁移成本低）

仍使用 `.in` / `.txt`，命令换成 uv。

```bash
uv venv                                # 创建 .venv
source .venv/bin/activate              # 也可不 activate，改用 uv run

uv pip install flask                   # 相当于 pip install
uv pip compile requirements.in -o requirements.txt
uv pip compile --generate-hashes requirements.in -o requirements.txt
uv pip sync requirements.txt           # 相当于 pip-sync

uv pip freeze
uv pip list
```

### 3b. 原生工作流（推荐新项目）

声明在 `pyproject.toml`，锁定在 `uv.lock`。这才是 npm 的完整对应。

```bash
uv init                                # 生成 pyproject.toml 等
uv python install 3.12                 # 可选：安装指定 Python
uv python pin 3.12                     # 可选：钉死项目 Python 版本

uv add flask                           # 写入 pyproject.toml + 更新 uv.lock + 安装
uv add 'flask>=3.0'
uv add --dev pytest ruff               # 开发依赖
uv remove flask

uv lock                                # 只更新锁文件
uv lock --upgrade
uv lock --upgrade-package flask

uv sync                                # 建/用 .venv，按锁文件对齐
uv sync --frozen                       # CI：严格按已有 uv.lock，不重新解析
uv sync --no-dev                       # 生产：不装开发依赖

uv run python app.py                   # 在项目环境中运行（可省略手动 activate）
uv run pytest

uv tree                                # 查看依赖树
uv pip list
```

`pyproject.toml` 中声明示例：

```toml
[project]
name = "myapp"
version = "0.1.0"
requires-python = ">=3.12"
dependencies = ["flask>=3.0"]

[dependency-groups]
dev = ["pytest", "ruff"]
```

---

## 怎么选

| 场景                            | 用                       |
| ------------------------------- | ------------------------ |
| 单个脚本、依赖极少              | 阶段一                   |
| 已有 `requirements.in` 的老项目 | 阶段二，或 3a 只换加速器 |
| 新项目                          | 阶段三（3b）             |

不要混用：同一项目不要既 `pip install` / `uv add` 各写各的。  
改依赖后：阶段二跑 `pip-compile` + `pip-sync`；阶段三跑 `uv add` 或 `uv lock` + `uv sync`。
