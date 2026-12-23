# CHANGELOG · ClassFlow 增强版

> 版本规范：语义化版本 `MAJOR.MINOR.PATCH`；commit 前缀 `feat / fix / docs / test / refactor`。  
> 本文件记录 D5 阶段（Week 15）及之后的所有变更，随成果一并提交到仓库。

## [1.2.0] - 老师补充要求 — 教师端局域网服务器（通信方案）

### Added（新增）

- `feat(lan)`：新增 `局域网服务器/server.js`（Node.js 零第三方依赖 HTTP + SSE `/api/events` 实时推送 + HTTP JSON 接口 + 轮询兜底），监听 `0.0.0.0:3000`，教师端电脑模拟局域网服务器，解决通信实时性与线上云数据边界问题（对应 D1 §0 老师补充要求、D2 FR-13/UC-14/NFR-08、D3 §5、D4 §5、D5 §8）。
- `feat(lan)`：新增 `局域网服务器/public/teacher.html`、`student.html`；教师一次性课堂码仅存 SHA-256 哈希、前端 0 明文，学号入口脱敏为 16 位 `studentHash`，重复作答幂等 `40902`、弹幕去重，互动数据归档 `data/<课堂码>/*.jsonl`。
- `test(lan)`：新增 `局域网服务器/test/lan-test.js`，13 条联调断言全通过（退出码 0），见 D6 §5.2 LAN-01~13。
- `docs(lan)`：新增 `局域网改造方案.md`，并同步修订 D1（§0/§2.2/§3/§4/§5）、D2（UC-14/FR-13/NFR-08/追踪矩阵）、D3 §5、D4 §5、D5 §8、D6 §5.2、D7 §1.2b、D8 交互 9。

### Fixed（修复）

- `fix(lan)`：修复服务端 `jsonError` 参数错位、名单导入未排除已在册学号、SSE 测试死锁 3 处缺陷（D6 BUG-05/BUG-06），重跑 13/13 全通过。

## [1.1.0] - Week 15 — 任务A改进（D5）

### Added（新增）

- `feat(roster)`：新增 `src/roster-hardening.js`，提供 `isValidStudentId` / `hashStudentId` / `validateRoster` / `toAnonymizedJsonl`，实现名单导入健壮性与学号脱敏（A1，对应 FR-01/FR-05、US-1）。
- `feat(auth)`：新增 `src/auth-hardening.js`，提供 `hashTeacherCode` / `verifyTeacherCode` / `generateOnceCode` / `makeNonce`，实现口令哈希 + 服务端校验 + 一次性课堂码（A3，对应 US-2、NFR-03、D4 §4.1）。
- `test(selftest)`：新增 `test/selftest.js`，7 条自测覆盖 A1/A3 关键断言，`node --check` 与运行均通过（退出码 0）。
- `docs(D4)`：新增 `04-详细设计.md`，含 ER 图、两张表的完整 DDL、两张时序图、状态图、安全与公平性设计。

### Changed（变更）

- `refactor(plan)`：无——采用叠加式模块，未改动 `classflow.js` / `classflow-cloud.js` 原函数签名与五类主线功能（保证"成果不破坏现有功能"）。
- `docs(接入说明)`：在 `05-实施成果说明.md` 中给出 `confirmImport`(:684) 与 `enterLive`(:883) 的接入示例，供判卷人核对落点。

### Fixed（修复）

- `fix(evidence)`：D1 证据已按真实源码回填行号，纠正 P2"未见身份校验"为"前端弱口令、非安全鉴权、可绕过"（避免文档与实现不一致）。

### Security（安全）

- `feat(auth)`：教师凭据由明文比对改为摘要 + 服务端校验，前端源码凭据明文命中数 0（对应一票否决第 3 条、NFR-03/NFR-07）。

### Data（数据留存）

- 名单脱敏后写入 `data/<课堂码>/roster.jsonl`（SHA-256 截断16位，无明文学号）。
- 教师敏感操作写入 `cf_teacher_audit` 审计表及 `teacher_audit.jsonl`，可 `git log` 追溯。

## [1.0.0] - Week 14 — 设计阶段（D1–D3）

- `docs(D1)`：规划与可行性报告（5 痛点、MoSCoW、四维可行性、风险与里程碑）。
- `docs(D2)`：需求分析说明书（13 用例、6 用户故事、FR-01~12、7 条 NFR、追踪矩阵）。
- `docs(D3)`：总体设计说明书（架构图、模块图、技术论证、接口清单，签名按真实源码核实）。
