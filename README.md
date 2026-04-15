# session-memory

> Claude Code 本地会话记忆插件：提供会话记录管理、别名、置顶、索引刷新，以及适合脚本集成的 JSON 输出。

## 为什么做这个插件

`session-memory` 用来解决两个常见问题：

1. **项目内会话数据管理**
   - 列出当前项目插件数据
   - 删除 / 恢复记录
   - 设置 / 删除 / 解析别名
   - 置顶 / 取消置顶

2. **Claude 会话索引刷新**
   - 刷新当前项目对应的 Claude 会话索引缓存
   - 为后续检索、摘要、统计提供基础索引数据

它既可以当作：
- Claude Code 插件示例项目
- 本地会话管理工具
- 后续继续扩展 hooks / skills / agents 的基础骨架

---

## 功能概览

### 数据链路：项目插件数据
直接读写当前项目 `.claude-plugin/data`：

- list
- get
- delete
- restore
- deleted
- audit
- gc
- alias set
- alias remove
- alias resolve
- pin
- unpin

### 索引链路：Claude 会话索引
读取当前用户 Claude 会话目录并刷新当前项目索引缓存：

- index refresh

### 重要说明
这两条链路不是同一份底层数据：

- `records list` 读的是 **插件 data 目录**
- `index refresh` 刷新的是 **Claude 会话索引缓存**

所以不应该把“先 refresh 再 list”理解成一个强绑定流程。

---

## 快速开始

### 1. 安装依赖

```bash
pnpm install
```

### 2. 运行测试

```bash
pnpm test
```

### 3. 查看 CLI 帮助

```bash
node ./scripts/session-cli.mjs help
```

---

## 插件结构

```text
.
├── .claude-plugin/
│   └── plugin.json
├── commands/
│   ├── session_memory.md
│   ├── session_list.md
│   ├── session_delete.md
│   ├── session_restore.md
│   ├── session_alias_set.md
│   ├── session_alias_remove.md
│   ├── session_alias_resolve.md
│   ├── session_pin.md
│   ├── session_unpin.md
│   └── session_index_refresh.md
├── scripts/
│   ├── session-cli.mjs
│   ├── session-command-bridge.mjs
│   └── lib/
├── tests/
├── README.md
└── package.json
```

### 核心文件

- `.claude-plugin/plugin.json`：插件 manifest
- `commands/*.md`：Claude Code 可直接调用的 slash commands
- `scripts/session-cli.mjs`：本地 CLI 后端
- `scripts/session-command-bridge.mjs`：命令桥接层，把固定位置参数映射到安全的 CLI 调用

---

## Slash Commands

### 导航命令
| 命令 | 用途 |
|---|---|
| `/session_memory` | 查看命令导航、链路说明、参数约定 |

### 项目数据命令
| 命令 | 说明 |
|---|---|
| `/session_list [json:true\|false]` | 列出当前项目会话记录 |
| `/session_delete <session-id> [reason] [force:true\|false] [json:true\|false]` | 删除记录 |
| `/session_restore <session-id> [json:true\|false]` | 恢复记录 |
| `/session_alias_set <alias> <session-id> [json:true\|false]` | 设置别名 |
| `/session_alias_remove <alias> [json:true\|false]` | 删除别名 |
| `/session_alias_resolve <value> [json:true\|false]` | 解析别名 |
| `/session_pin <session-id> [json:true\|false]` | 置顶记录 |
| `/session_unpin <session-id> [json:true\|false]` | 取消置顶 |

### 索引命令
| 命令 | 说明 |
|---|---|
| `/session_index_refresh [json:true\|false]` | 刷新当前项目会话索引 |

---

## Slash Command 示例

### 查看当前项目数据
```text
/session_list
/session_list true
```

### 删除并输出 JSON
```text
/session_delete session-1 cleanup true true
```

### 恢复记录
```text
/session_restore session-1
/session_restore session-1 true
```

### 设置和解析别名
```text
/session_alias_set latest session-1
/session_alias_set latest session-1 true
/session_alias_resolve latest
/session_alias_resolve latest true
```

### 置顶与取消置顶
```text
/session_pin session-1
/session_unpin session-1 true
```

### 刷新当前项目索引
```text
/session_index_refresh
/session_index_refresh true
```

---

## 参数约定

### 命令层参数设计
为了降低命令层注入面，所有执行型 slash commands 都使用 **固定位置参数**，不再透传 `$ARGUMENTS`。

例如：

- `/session_list true`
- `/session_delete session-1 cleanup true true`
- `/session_alias_set latest session-1 true`
- `/session_pin session-1 true`

### `json:true|false`
最后一个可选参数统一约定为：

- `true`：输出 JSON
- `false` 或不传：输出文本

---

## 默认路径推导

为了让插件命令更适合日常使用，执行型 slash commands 默认不再要求你手动传路径。

CLI 默认推导：

- `data-dir` => 当前项目下 `.claude-plugin/data`
- `home-dir` => 当前用户 home
- `project-root` => 当前工作目录

这意味着：
- 插件命令适合“当前项目快速操作”
- 如果你需要自定义路径、跨目录操作、脚本集成，请直接使用本地 CLI

---

## 本地 CLI

当你需要更灵活的高级用法时，可以直接调用 CLI。

### 查看帮助

```bash
node ./scripts/session-cli.mjs help
```

### 常用示例

```bash
node ./scripts/session-cli.mjs records list --json
node ./scripts/session-cli.mjs records delete --session-id session-1 --reason cleanup --json
node ./scripts/session-cli.mjs records restore --session-id session-1 --json
node ./scripts/session-cli.mjs records aliases set --alias latest --session-id session-1 --json
node ./scripts/session-cli.mjs records aliases resolve --value latest --json
node ./scripts/session-cli.mjs records pin --session-id session-1 --json
node ./scripts/session-cli.mjs records unpin --session-id session-1 --json
node ./scripts/session-cli.mjs index refresh --json
```

### CLI 支持的子命令

#### records
- `records list`
- `records get`
- `records delete`
- `records restore`
- `records deleted`
- `records audit`
- `records gc`
- `records pin`
- `records unpin`
- `records aliases list`
- `records aliases set`
- `records aliases remove`
- `records aliases resolve`

#### index
- `index refresh`

---

## 输出模式

### 文本模式
默认输出人类可读文本，适合在终端直接查看。

### JSON 模式
传 `--json` 后输出 JSON，适合脚本消费。

示例：

```bash
node ./scripts/session-cli.mjs records list --json
node ./scripts/session-cli.mjs records aliases resolve --value latest --json
node ./scripts/session-cli.mjs index refresh --json
```

---

## 安全设计

当前仓库已经做了以下收口：

1. **命令层固定位置参数**
   - 不把 `$ARGUMENTS` 原样透传到 shell

2. **桥接层固定 action 白名单**
   - `list`
   - `delete`
   - `restore`
   - `alias_set`
   - `alias_remove`
   - `alias_resolve`
   - `pin`
   - `unpin`
   - `index_refresh`

3. **桥接层使用 `spawn(argv数组)`**
   - 不做 shell 拼接

4. **CLI 层做参数校验**
   - 绝对路径校验
   - sessionId 校验
   - 成对参数校验

### 当前边界
当前版本偏向“易用优先”，仍可继续加强：

- 路径白名单
- `realpath` 前缀校验
- `--json` 最小化 / 脱敏输出

如果你准备把它作为更严格安全标准的内部工具继续演进，这三项值得优先补上。

---

## 测试

当前测试覆盖：

- 数据层测试
- CLI 测试
- 插件入口与桥接层测试
- 固定参数命令测试
- JSON 输出测试
- 默认路径推导测试
- 含空格路径参数测试

运行全部测试：

```bash
node --test tests/*.test.mjs
```

当前状态：
- 全量测试通过

---

## 发布到 GitHub 前建议

建议至少保留以下文件：

- `.claude-plugin/plugin.json`
- `commands/`
- `scripts/session-cli.mjs`
- `scripts/session-command-bridge.mjs`
- `scripts/lib/`
- `tests/`
- `README.md`
- `package.json`

建议在 release / 仓库说明里强调：

- 这是一个本地插件
- slash commands 面向当前项目快速交互
- CLI 面向高级和脚本化用法
- 默认路径基于当前工作目录推导
- 索引链路与项目数据链路是分开的

---

## 开发说明

### 运行全部测试

```bash
pnpm test
```

### 运行 CLI

```bash
pnpm session -- help
```

### Node 版本

- Node.js >= 18

---

## Roadmap

后续可以继续增强：

- `session_get` / `session_deleted` / `session_audit` / `session_gc` 的插件命令入口
- 更细粒度的 JSON 输出级别
- 路径白名单与 `realpath` 前缀校验
- skills / agents / hooks 的进一步插件化
- GitHub Actions / 发布流程
- 示例截图 / GIF / 演示视频
