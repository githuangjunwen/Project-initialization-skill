# GSD 新项目入口

将用户原始想法及显式传入的参数交给 [GSD new-project](../gsd-core/workflows/new-project.md)。开始时读取[提问方法](../gsd-core/references/questioning.md)、[交互格式](../gsd-core/references/ui-brand.md)、[项目模板](../gsd-core/templates/project.md)和[需求模板](../gsd-core/templates/requirements.md)。按原流程执行选中的步骤，遵循项目地图的简体中文约定。

项目入口先以 `init --new-project` 建立根文档与 Git 规则。GSD 的阶段材料沿用 .planning/，运行输出写到 output/，正式说明和长期测试由项目维护。

将参数作为 `{{GSD_ARGS}}` 传给工作流，无显式参数时按普通交互模式进入。

## B. AskUserQuestion → request_user_input Mapping
GSD workflows use `AskUserQuestion` (Claude Code syntax). Translate to Codex `request_user_input`:

Parameter mapping:
- `header` → `header`
- `question` → `question`
- Options formatted as `"Label" — description` → `{label: "Label", description: "description"}`
- Generate `id` from header: lowercase, replace spaces with underscores

Batched calls:
- `AskUserQuestion([q1, q2])` → single `request_user_input` with multiple entries in `questions[]`

Multi-select workaround:
- Codex has no `multiSelect`. Use sequential single-selects, or present a numbered freeform list asking the user to enter comma-separated numbers.

Execute mode fallback:
- When `request_user_input` is rejected or unavailable, activate TEXT_MODE: append `--text` to `{{GSD_ARGS}}` so the workflow's built-in text-mode branching takes over. Present every `AskUserQuestion` call as a plain-text numbered list, then stop and wait for the user's reply. Do NOT pick a default and continue (#3018 / #3808).
- You may only proceed without a user answer when one of these is true:
  (a) the invocation included an explicit non-interactive flag (`--auto` or `--all`),
  (b) the user has explicitly approved a specific default for this question, or
  (c) the workflow's documented contract says defaults are safe (e.g. autonomous lifecycle paths).
- Do NOT write workflow artifacts (CONTEXT.md, DISCUSSION-LOG.md, PLAN.md, checkpoint files) until the user has answered the plain-text questions or one of (a)-(c) above applies. Surfacing the questions and waiting is the correct response — silently defaulting and writing artifacts is the #3018 failure mode.

<context>
**Flags:**
- `--auto` — Automatic mode. After config questions, runs research → requirements → roadmap without further interaction. Expects idea document via @ reference.
</context>

<objective>
Initialize a new project through unified flow: questioning → research (optional) → requirements → roadmap.

**Creates:**
- `.planning/PROJECT.md` — project context
- `.planning/config.json` — workflow preferences
- `.planning/research/` — domain research (optional)
- `.planning/REQUIREMENTS.md` — scoped requirements
- `.planning/ROADMAP.md` — phase structure
- `.planning/STATE.md` — project memory

**After this command:** Run `$gsd-plan-phase 1` to start execution.
</objective>

在主会话顺序执行原流程中的角色任务。研究启用时，按原任务提示逐项完成四份研究，再综合、核对输出并生成路线图；研究关闭时直接走需求定义。调用角色时再读 [project-researcher](../gsd-core/roles/gsd-project-researcher.md)、[research-synthesizer](../gsd-core/roles/gsd-research-synthesizer.md) 或 [roadmapper](../gsd-core/roles/gsd-roadmapper.md)。遇到已有代码并选择先做地图时，使用[包内 map-codebase](../gsd-core/workflows/map-codebase.md) 与 [codebase-mapper](../gsd-core/roles/gsd-codebase-mapper.md)，按原流程回到初始化。

完成路线图审批后，按 Project Map 入口复查根文档并运行 `check --json`、`check-init --json`。后续命令按 [GSD 交接](gsd-handoff.md)解析。
