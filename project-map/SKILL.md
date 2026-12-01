---
name: project-map
description: 初始化带 GSD 与 Project Map 的新项目，或在已有 .planning/project-map 的项目中推进节点、查看状态、记录需求与决策、准备实施及维护代码测试追踪时使用。
---

# 项目地图

将 Project Map 文件视为可长期保存的项目记忆，CLI 是其唯一写入者。GSD 仍负责路线图、阶段计划、执行和验证。

## 语言约定

所有面向用户的说明、提问、建议和自动生成的 Markdown 文档必须使用简体中文。代码、命令、文件路径、ID、JSON 字段名、状态枚举和 GSD 命令名保持原样，不得为了翻译而改变机器可读接口。

## 意图路由

| 用户意图 | 首个动作 |
| --- | --- |
| 初始化新项目 | 确认真实项目名称和原始想法，执行“新项目初始化” |
| `推进 <ID>` / `完善 <ID>` | 运行 `project-map focus <ID> --json` |
| 查看状态 | 运行 `project-map status [ID] --json` |
| 记录新的需求来源 | 运行 `project-map capture ... --json` |
| 探索模糊之处 | 先聚焦，再阅读[需求探索](references/discovery.md) |
| 讨论或规划一个已聚焦的 Feature | 按 [GSD 交接](references/gsd-handoff.md)定位关联阶段，加载对应包内入口 |
| 实施已关联计划的 Story／Task | 按 [GSD 交接](references/gsd-handoff.md) 从编码就绪检查进入包内顺序执行 |
| “继续” | 先用 `project-map status --json` 读取当前焦点；处于实施阶段时按 [执行恢复](references/gsd-handoff.md#顺序执行与恢复) 核对停点 |
| 准备计划或编码 | 阅读[就绪检查](references/readiness.md) |
| 需求已变更 | 运行 `project-map impact <ID> --json` |
| 交接给 GSD | 阅读 [GSD 交接](references/gsd-handoff.md) |

## CLI 解析

以当前加载的 SKILL.md 所在目录为 `PROJECT_MAP_SKILL`，保持目标项目为工作目录。下文所有 `project-map` 命令都用 `node "$PROJECT_MAP_SKILL/scripts/bin/project-map.mjs"` 执行。使用本机 Node.js 和 Git。

GSD 命令名表示工作流及其参数。初始化加载[包内 GSD 入口](references/gsd-new-project.md)。每个新的 shell 调用都以当前 Skill 的实际绝对路径设置 `PROJECT_MAP_SKILL`，按当前宿主设置并导出 `GSD_RUNTIME=codex` 或 `GSD_RUNTIME=claude`。工作流中的 `gsd_run` 等价于 `node "$PROJECT_MAP_SKILL/gsd-core/bin/gsd-tools.cjs"`。以 Skill 目录解析 `gsd-core/` 引用，项目文件仍以目标目录解析。

## 新项目初始化

当用户要求初始化新项目时：

1. 确认当前目录就是目标项目目录。获取用户确认的项目名称和未经改写的原始想法；缺少时提问，不得代填。
2. 尚无地图索引时，使用包内 CLI 的 `project-map init --new-project --project-title <名称> --summary <面向读者的简短用途> --text <原始想法>`。摘要取自已确认用途，长篇讨论和内部细节只放原始来源。CLI 先建立 Git 忽略规则、README.md、AGENTS.md、docs/ 与本地产物目录，再存来源。用户提供的原始材料路径也要核对 Git 跟踪状态，避免在公开目录留下内部原稿。已有 README 时核对并补齐已确认的用途、对象和当前可用入口，保留手写内容。以后用户明确变更约定时按其说明调整对应路径、配置和根文档。
3. 从初始化中断处接续时保留已建的索引和来源。索引尚无 project 根节点时运行 `project-map add project --title <名称> --source SRC-001`。进入[包内 new-project](references/gsd-new-project.md) 完成其余步骤。以缺少的配置、需求、路线图或状态定位中断点，只有 PROJECT.md 时继续初始化。
4. 路线图通过后核对 README 中已确认的首期范围和当前阶段。运行 `project-map check --json` 和 `project-map check-init --json`；缺项按报告补齐并复查后再报告完成。初始化创建本地项目，远端发布按用户的交付指令执行。

## 已有项目工作流

1. 定位仓库根目录，确认 `.planning/project-map/index.json` 存在，并按“CLI 解析”确认包内 CLI 可用。
2. 对明确指定节点的推进或完善意图，运行 `project-map focus <ID> --json`。
3. 阅读 `CURRENT.md`，且只读取其 `must_read` 集合中的路径和 ID。将 `may_need` 视为可选项，默认不加载被排除的分支。
4. 如缺少细节，使用 `references/discovery.md`；通过 CLI 命令写入事实、提议、验收标准和决策。绝不把 AI 提议变成已确认的业务规则。
5. 运行 `project-map readiness <ID> --stage plan|code --json`。
6. 就绪检查被阻断时，绝不调用 GSD 计划或执行。解决报告的阻断项，或向用户询问缺少的授权。
7. 就绪后，阅读 `references/gsd-handoff.md`，核实包内已有对应工作流，并只建议一条精确的下一步命令。
8. 代码变更后，只关联实际观察到的代码和测试。需求变更时，先捕获并关联新来源，再运行 `project-map impact <ID> --json`；随后运行 `project-map check --json`。

不得手工编辑来源、规范节点／决策 JSON、生成的地图或就绪标记。不得为了让文档看似同步而重写无关节点。
