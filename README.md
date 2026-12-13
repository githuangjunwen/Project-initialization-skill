# Project Map 能力包

Project Map 是围绕 GSD Core 的轻量需求与可追溯层。它保留原始想法、一次只完善递归需求树的一个分支、阻断未经确认的业务决策，并提供聚焦的恢复上下文。GSD 仍是实施引擎。

## 它解决什么问题

AI 辅助开发往往从一段自然语言想法开始，但在需求澄清、阶段计划、编码与验收之间，原始意图容易被改写、遗漏或散落在聊天记录中；需求变化后，也很难判断哪些实现和测试需要重新检查。更严重的是，审批、权限、保留期限等业务规则可能被 AI 的合理猜测悄悄当作已确认事实。

Project Map 将原始需求作为不可变来源保存，逐层拆解为可追溯的 Project → Epic → Feature → Story → Task，并把来源、确认过的决策、GSD 产物、代码和测试关联起来。它在计划或编码前执行确定性就绪检查：信息不足、关键决策未经授权或变更影响未复核时，流程会被明确阻断，而不是继续产生看似合理却不可验证的实现。

结果是：团队可以在 Codex 或 Claude Code 之间恢复同一项目上下文，知道当前只该推进哪个分支、为何可以开始实施，以及一次需求变更实际影响了什么。

## 职责边界

| Project Map 负责 | GSD Core 负责 |
| --- | --- |
| 不可变来源捕获 | `PROJECT.md`、`REQUIREMENTS.md`、`ROADMAP.md` 与 `STATE.md` |
| Project → Epic → Feature → Story → Task 树 | 阶段讨论与研究 |
| 决策授权与就绪门槛 | 阶段计划与任务执行 |
| 聚焦的 `CURRENT.md` 与全局 `PROJECT-MAP.md` | 执行摘要、验证与交付 |
| 来源／GSD／代码／测试链接与影响复核 | 自身的 Agent、Skill 与质量工作流 |

Project Map 不会生成第二套 GSD 路线图、计划、任务报告或验证报告。

## 模型

唯一有效的层级为：

```text
Project → Epic → Feature → Story → Task
P-001     E-001   F-001    S-001   T-001
```

节点依次经过 `idea → exploring → specified → planned → implementing → verifying → done`。`blocked` 与 `needs-review` 是独立标志。没有关联代码、测试或文档证据的 Task 不得进入 `done`。

规范数据位于 `.planning/project-map/` 下的 `index.json`、`sources/`、`nodes/` 和 `decisions/`。`CURRENT.md`、`PROJECT-MAP.md` 与 `gates/*.ready` 为可恢复的生成文件。

> 绝不手工编辑生成的 Markdown 或就绪标记，也不要手工编辑规范 JSON；请使用 CLI，确保哈希、索引、影响状态与派生产物保持同步。

## 快速安装（新设备）

要求：已安装 Git，以及 Codex 或 Claude Code。完整安装 GSD 1.25.0 需要 Node.js 24+、npm 10+；仅使用 Project Map 时需要 Node.js 18+。

安装后只有两个层次：设备共享 GSD、`project-map` Skill 与 CLI；各项目维护自己的根文档，并将过程资料保存到本地 `.planning/` 和 `output/`。完整的多设备、更新与回滚说明见[《安装、部署与更新》](docs/%E5%AE%89%E8%A3%85%E9%83%A8%E7%BD%B2%E4%B8%8E%E6%9B%B4%E6%96%B0.md)。

从 GitHub 克隆后，推荐直接运行一键安装脚本：

```bash
git clone https://github.com/githuangjunwen/Project-initialization-skill.git
cd Project-initialization-skill
./install.sh --runtime codex
```

这条命令没有占位参数，会一次完成设备级 GSD、`project-map` Skill 和共享 CLI 安装。安装后重启 Codex，在任意新项目目录输入：

```text
$project-map 初始化新项目
```

新项目进入随包 GSD 工作流。Project Map 先建根 README.md、AGENTS.md、docs/ 和 Git 忽略规则，再保存原始想法。计划、设计草稿和单次验收记录留在本地 .planning/，截图与日志放 output/。正式文档及可重复执行的测试随代码交付。也可单独复制仓库根目录的 `project-map/` 作为 Skill 安装，使用同一初始化入口。

安装命令必须明确指定目标运行时：

```bash
./install.sh --runtime claude
./install.sh --runtime codex
```

Claude Code 中使用 `/project-map 初始化新项目`；Codex 中继续使用 `$project-map 初始化新项目`。两者共享设备级 CLI 和项目中的 `.planning/project-map/` 数据，但 Skill、GSD runtime 与 Agent 文件分别安装，互不覆盖。

要在安装后立即验证某个已有项目，可以传入真实存在的路径：

```bash
./install.sh --runtime codex --project /opt/ceshi/ds-wechat-api-ubuntu
```

`--project` 只用于验证或通过下面的参数初始化数据，不是安装 CLI 的必需参数。如果本仓库正好克隆在目标项目里面，可以使用 `./install.sh --runtime codex --project ..`。

初始化新项目时，可以在同一次安装中传入项目名称与原始想法，先建立根文档和地图。随后在目标目录通过 Skill 完成需求与路线图：

```bash
./install.sh --runtime codex \
  --project /opt/ceshi/ds-wechat-api-ubuntu \
  --init-title "项目名称" \
  --init-text "项目的原始想法"
```

脚本默认完整安装 GSD `full` profile 和全部 Agent、Hooks、工作流，再把 ChatGPT Desktop/Codex 的 Skill 展示收敛为 8 个核心 GSD Skills；隐藏项会保存在设备级副本中，不会损失完整安装能力。需要临时显示全部 Skills 时传入 `--gsd-surface full`。脚本会分别验收完整能力层和精简展示层，并从当前克隆安装同源的设备 CLI；已有不同内容的 Skill 默认不会被覆盖。所有选项、Windows 安装、更新、回滚和故障排查只在[《安装、部署与更新》](docs/%E5%AE%89%E8%A3%85%E9%83%A8%E7%BD%B2%E4%B8%8E%E6%9B%B4%E6%96%B0.md)维护，避免两份命令长期漂移。

Codex 安装会在保留 `~/.gsd/defaults.json` 其他字段的前提下写入分职责模型与推理强度路由：规划、调试和高风险审查使用 `high`，执行与门禁使用 `medium`，研究、映射和文档使用 `low`；不向 GSD Agent 分配 Ultra。项目自己的 `.planning/config.json` 仍可覆盖设备默认值。Project Map 的 GSD 交接采用局部 gap 修复；验证失败不会自动回退并重跑整个阶段。

快速卸载设备级组件：

```bash
./uninstall.sh --runtime codex
```

清理旧版本遗留在目标项目中的 npm 依赖：

```bash
./uninstall.sh --runtime codex --project /opt/ceshi/ds-wechat-api-ubuntu
```

项目数据默认保留，GSD surface 状态会在默认卸载时自动备份并清除；如要同时重测项目数据，传入真实的 `--project` 并追加 `--reset-data`。

## 初始化与使用

安装完成后，推荐在 Codex 中使用 `$project-map 初始化新项目`。直接使用 CLI 时，用未修改的初始想法初始化：

```bash
project-map init --new-project --summary "供团队发起和处理审批。" \
  --project-title "团队审批" \
  --text "做一个团队审批工具"

project-map add project --title "审批工具" --source SRC-001
project-map add epic --parent P-001 --title "审批流程"
```

`init` 会拒绝覆盖已有 Project Map。后续澄清使用 `capture`，它总会创建新的 `SRC-NNN`：

```bash
project-map capture --text "审批记录保留七年是待确认规则" --origin user
project-map link E-001 \
  --source SRC-002 \
  --source-excerpt "审批记录保留七年"
```

开发本仓库时，请以 `node bin/project-map.mjs` 替换 `project-map`。

## 逐步工作流

只聚焦正在完善的分支：

```bash
project-map focus E-002
project-map status E-002 --json
```

安装 Skill 后，自然语言请求 `推进 E-002` 会先经过 `focus E-002`，读取 `CURRENT.md`，且只加载其 `must_read` 上下文。默认仍会排除无关分支的正文。

逐步添加 Feature 规格：

```bash
project-map add feature --parent E-002 --title "删除申请"
project-map node update F-001 \
  --summary "用户提交并追踪删除申请"
project-map ac add F-001 --text "用户可以提交删除申请"
```

Story 与 Task 可以记录可执行的验证细节：

```bash
project-map node update S-001 \
  --verification-method "提交申请并检查状态"
project-map node update T-001 \
  --completion-condition "接口和自动化测试通过" \
  --test-step "运行单元测试" \
  --test-step "运行审批流程集成测试"
```

## 决策授权

AI 建议始终保持为 `proposed`。审批、权限、删除、保留、计费、身份、安全、隐私、合规和不可逆迁移等关键类别不能被静默确认：

```bash
project-map decision create F-001 \
  --category approval \
  --question "谁批准删除？" \
  --proposal "管理员"

project-map decide D-001 \
  --confirm \
  --authority user \
  --evidence "产品负责人在本次任务中确认"
```

只有 `user` 与 `authority-source` 可以作为确认或影响复核的有效授权方。

已确认的规则发生变化时，创建替代规则，并将旧决策保留为已替代：

```bash
project-map decide D-001 \
  --supersede-by D-002 \
  --authority user \
  --evidence "审批政策已变更"
```

## 就绪检查与 GSD 交接

聚焦节点后，在计划或编码前立即运行确定性门槛：

```bash
project-map readiness F-001 --stage plan --json
project-map readiness T-001 --stage code --json
```

就绪时返回退出码 `0`；被阻断时返回退出码 `3` 及精确阻断代码。被阻断时不得开始 GSD 计划或执行。

应关联而非复制 GSD 产物：

```bash
project-map link F-001 \
  --gsd-requirement DELETE-01 \
  --gsd-phase 2

project-map link T-001 \
  --gsd-plan .planning/phases/02-delete/02-01-PLAN.md
```

就绪检查通过后，Skill 会阅读 GSD 交接参考，并建议一条已安装的 GSD 命令，例如 `/gsd-discuss-phase 2`、`/gsd-plan-phase 2` 或 `/gsd-execute-phase 2`。它必须使用已关联的阶段，并核实已安装 GSD 运行时实际暴露的命令拼写。

## 可追溯性与变更影响

只关联实际变更中观察到的证据：

```bash
project-map link T-001 \
  --code src/approval/delete.mjs \
  --test test/approval/delete.test.mjs
project-map trace F-001 --json
```

父需求变更时，标记后代待复核，但不重写它们：

```bash
project-map impact E-002 --json
project-map impact review F-001 \
  --authority user \
  --note "已按新的 Epic 边界复核"
```

通过 `node update`、验收标准或已确认决策产生的语义变更，会自动向后代传播 `needs-review`。

## 健康检查与恢复

需求或代码变更后运行审计：

```bash
project-map check --json
```

`check` 会验证来源哈希和元数据、节点／索引一致性、层级与环、来源与决策引用、GSD 反向链接、证据路径、生成哈希以及就绪哈希。缺少已关联证据是警告；规范数据损坏是错误。

恢复顺序：

1. 运行 `project-map check --json`。
2. 从其权威来源修复规范错误。不得根据生成的 Markdown 重建缺失的来源、节点或决策。
3. 仅在规范数据通过检查后运行 `project-map rebuild --json`。
4. 再次运行 `project-map check --json`。

`rebuild` 只会重新生成 `CURRENT.md`、`PROJECT-MAP.md`、生成哈希和仍然有效的当前就绪标记。

## Capability 边界

该 Capability 只暴露一个设备级 Skill：`project-map`。需求探索、就绪检查和 GSD 交接细节分别位于按需读取的参考资料中。其清单面向 GSD `>=1.6.0 <2.0.0`，支持 Codex 与 Claude Code runtime 投射。

设备级 Skill 不替代 GSD runtime、共享 CLI 或项目数据初始化；一键脚本会统一安装并验收这些运行组件。

## 有意延期的内容

MVP 有意延后 GSD 循环级声明式门槛、CoDD 适配器、BMAD 适配器、外部插件和此前已取消的需求框架。只有在固定版本并测试已安装 GSD 版本的官方谓词约定后，才添加循环门槛。
