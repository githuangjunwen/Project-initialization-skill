# GSD 交接

新初始化项目的阶段讨论、规划、执行、恢复和交付都遵循目标项目 AGENTS.md。按当前项目约定存放过程记录与单次测试输出。暂存使用具体交付路径，核对实际差异；本地材料被跳过即继续。测试所需样本随代码维护。交付说明只摘录接收者需要的变更和验证结果。用户后续显式修改规范时以更新后的项目约定为准。

仅在 Project Map 就绪检查通过后阅读本参考。

## 解析工作流

沿用原 GSD 命令名和参数。以安装的 Project Map 目录为根检查 `gsd-core/workflows/<命令去掉 gsd- 前缀>.md`，存在时按包内工作流执行。缺失时说明该交接在当前复刻版中的位置并保留节点与就绪状态。

| Project Map 状态 | GSD 意图 | 官方命令名 |
| --- | --- | --- |
| Feature 已可讨论 | 捕获实现选择 | `/gsd-discuss-phase <phase>` |
| Feature 已可计划 | 研究、计划和计划检查 | `/gsd-plan-phase <phase>` |
| 已关联计划的 Story／Task 可编码 | 执行阶段计划 | `/gsd-execute-phase <phase>` |
| 实施已可验收 | 验证已交付行为 | `/gsd-verify-work <phase>` |
| 已验证阶段可交付 | 发布并归档阶段 | `/gsd-ship <phase>` |

使用已关联的 `gsd.phase_ids` 值；不得猜测阶段编号。若未关联阶段，应停止并先建立映射，再建议阶段命令。

## 阶段讨论与规划

在已聚焦的 Feature 上调用 `node "$PROJECT_MAP_SKILL/scripts/phase-handoff.mjs" <ID> discuss-phase|plan-phase [已指定的关联阶段]`。它复用原计划就绪检查、校验阶段映射和路线图。通过时以返回的 `project_root` 为工作目录，将 `phase` 及本次参数传给 `entry`。退出码 3 时根据返回的原因补齐条件；多个已关联阶段时沿用用户明确的选择。建计划前允许尚无计划文件。

- 阶段内还要讨论实现选择时，加载[讨论入口](gsd-discuss-phase.md)，按原入口选择常规讨论或假设模式。
- 用户请求规划时，加载[规划入口](gsd-plan-phase.md)。沿用下方的风险分级参数。在交互模式下缺少阶段 CONTEXT 时由用户选择直接规划或先讨论；已有计划按原流程选择追加、查看或重做。
- 从包内解析工作流引用的 `workflows/`、`templates/` 和 `references/`（相对于 `$PROJECT_MAP_SKILL/gsd-core/`）。角色提示位于同目录的 `roles/<角色名>.md`。工作流提到的其他 GSD 命令按对应包内入口解析；如需尚未随包交付的可选能力，遵循该步骤原有的缺失处理，并说明实际可用情况。

## 顺序执行与恢复

对已聚焦的 Story／Task 运行 `node "$PROJECT_MAP_SKILL/scripts/phase-handoff.mjs" <ID> execute-phase [已指定的关联阶段]`。通过后切到返回的 `project_root`，加载[执行入口](gsd-execute-phase.md)并传入 `workflow_args`。节点的计划链接用于核对阶段；执行范围与原命令一样由该阶段的计划和参数决定。用户明确选了缺口修复时加上 `--gaps-only`。各计划的执行、查看、跳过、停止仍由原交互入口处理。

说“继续”时沿用当前焦点，从项目根目录读取[原恢复流程](../gsd-core/workflows/resume-project.md)中的 STATE、HANDOFF、阶段停点、计划摘要与 Git 现场。用编码交接核对所选阶段，再按计划索引和依赖定位可继续的计划。停点冲突先让用户选择。当前计划有实施提交却缺少对应摘要时，执行正文的 `safe_resume_gate`，说明已观察到的提交并给出恢复选项；匹配到异步任务则先核对其状态。用户主动停止时使用[原暂停流程](../gsd-core/workflows/pause-work.md)。复验及偏差写入原计划的 SUMMARY，未收尾时写入原停点。沿用下方失败恢复规则。

## 交接约定

1. 再次运行 Project Map 就绪检查，并保留其状态哈希。
2. 确认该节点已拥有所请求阶段需要的 GSD Requirement、Phase 和 Plan 链接。
3. 只建议一条下一步 GSD 命令，而不是整个剩余流水线。
4. 由 GSD 负责 `ROADMAP.md`、阶段上下文、计划、执行摘要、验证和交付产物。
5. GSD 修改代码后，只关联实际差异确认的路径和实际运行的测试。
6. 关联证据后用 `focus <同一节点 ID>` 刷新原版 CLI 失效的 CURRENT 与 PROJECT-MAP，再运行 Project Map `check`；若交付期间需求变更，运行 `impact` 并要求复核后再继续。

不得在 Project Map 内生成并行的路线图、计划、任务报告或验证报告。

## 精简执行与失败恢复

根据变更风险只选择一条路径：

- 熟悉领域且低风险：`/gsd-plan-phase <phase> --skip-research --skip-verify`，随后 `/gsd-execute-phase <phase> --interactive`。
- 普通功能：`/gsd-plan-phase <phase> --skip-research`，随后 `/gsd-execute-phase <phase> --interactive`。
- 安装器、卸载器、权限、安全、不可逆文件操作或发布变更：保留研究、计划检查和最终验证，并显式运行实际安装中可用的安全审计或代码审查命令。

验证失败不得自动重跑完整阶段：

1. 区分实现缺陷与环境、权限、依赖或工具故障；后者停止并报告，不触发重新规划。
2. 首次实现缺陷由当前上下文局部修复，只重跑失败测试，再执行一次阶段验证。
3. 需要补充计划时只运行 `/gsd-plan-phase <phase> --gaps`，再运行 `/gsd-execute-phase <phase> --gaps-only --interactive`。
4. 同一失败指纹再次出现时停止自动修复并请求用户决策。
5. 只有需求、验收标准或架构边界发生变化才允许完整重新规划；需求变化必须先运行 `project-map impact <ID> --json`。
