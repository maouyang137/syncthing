# Syncthing 桌面管理界面

位于 `web/` 的 React / Tauri 管理客户端，通过服务地址和 API Key 管理多个 Syncthing 实例，也可启动和配置随应用提供的本机引擎。

设备和文件夹管理、同步状态、暂停/恢复、扫描及部分设置已接入 REST API。文件实际同步由 Syncthing 引擎负责；本机页提供 Web 管理服务和同步服务的独立启停，远端实例需要事先运行并开放管理 API。

## 界面与原型

按[最新原型清单](../output/imagegen/syncthing-redesign/screens.json)重构了同步概览、文件夹详情、三步添加文件夹、远程设备、设备详情、设置、连接服务、日志和连接中断九个场景。布局和操作顺序以原型为准；实际列表、统计和状态以连接的服务数据为准，原型示例只在演示模式中显示。

桌面设计以约 1536 × 1024 的原型为基准。窄窗口会调整布局，也可折叠侧栏；支持亮色和暗色主题。添加文件夹返回上一步时保留草稿，设置只有点击「保存设置」才写入服务。修改忽略规则前必须成功读取当前规则；保存失败时保留草稿供重试。

## 已实现的真实能力

| 功能 | 行为 |
| --- | --- |
| 连接与认证 | HTTP / HTTPS 服务地址 + `X-API-Key`；认证、网络、超时、JSON 和服务错误均有反馈 |
| 记住连接 | Windows 桌面端使用当前用户的 DPAPI 加密写入应用配置目录的 `connection.bin`，下次打开自动连接 |
| 浏览器开发会话 | 地址存入 localStorage；选择记住连接时密钥仅存入当前标签页的 sessionStorage，不写入 localStorage |
| 本机与状态 | 真实设备 ID、版本、运行时间、文件统计、监听器、发现状态、流量和日志；每 5 秒刷新，可手动刷新 |
| 文件夹管理 | 添加、编辑、移除；共享成员、加密密码、类型、版本控制和忽略模式写入 Syncthing |
| 设备管理 | 添加、编辑、移除及文件夹共享关系；设备是否在线由服务连接状态决定 |
| 同步操作 | 单个或全部文件夹暂停、恢复、重新扫描；单个或全部设备暂停、恢复 |
| 设置 | 通用和连接分类显式点击保存，写入真实服务配置；文件夹/设备默认值可持久保存 |
| 系统操作 | 确认后提交真实重启、关闭请求；意外断线时保留上次数据、禁用写操作并自动重试。主动关闭后需要先重新启动服务，再点击「立即重试」 |
| 导出 | REST API 日志导出为 `syncthing.log`，服务状态导出为 `support-bundle.json`；标明来源并遮蔽密钥和密码 |
| 界面偏好 | 明暗主题本机保存；原生目录选择、外部链接和导出保存对话框沿用 Tauri 实现 |

配置持久化由两部分组成：连接信息由客户端保存；设备、文件夹、默认值与服务设置由 Syncthing 的配置 API 保存。刷新或重启后重新读取服务配置，不把本地缓存当作已成功保存的配置。

尚未接入本界面的功能会显示说明或不可用状态，并提供原生管理界面入口：文件清单、项目明细、历史版本恢复、覆盖/还原、待处理请求的接受/忽略、高级配置、调试设施和服务 GUI 地址/认证信息修改。当前使用定期轮询，尚无持续事件订阅；最近更改记录和待处理请求请在原生界面查看。升级请求通道保留，但尚未接入升级发现，也未验证实际二进制升级。

## 环境要求

- Node.js 22.12+、npm。
- 桌面构建：Rust 1.92+ stable（Windows MSVC）、Visual Studio C++ Build Tools 和 Windows SDK。
- Windows 桌面运行：WebView2 Runtime。当前面向现代 Windows，不支持 Windows 7 / 8.1。
- 已运行的 Syncthing 实例及其 API Key。建议使用本仓库对应的 Syncthing 2.x。

HTTPS 使用正常的证书校验，不自动信任自签名证书。连接远端服务时，文件夹路径始终指远端 Syncthing 所在机器的路径。

## 运行与连接

在 `web/` 执行：

```powershell
npm ci
npm run tauri dev
```

或启动发行版可执行文件：`src-tauri/target/release/syncthing-web.exe`。

1. 先启动 Syncthing，在其原生管理界面的「设置 → 通用」复制 API 密钥。
2. 打开本应用，输入管理服务地址，例如 `http://127.0.0.1:8384` 和 API Key。
3. 需要下次自动连接时，选择「记住连接」。Windows 上密钥由当前用户加密保存。
4. 点击「连接」。文件夹与远程设备列表来自该服务，可以操作暂停、恢复与重新扫描。
5. 在「更多 → 注销」或顶部「切换连接」中确认断开时，会清除保存的连接密钥；Syncthing 继续在后台同步。

客户端没有单独的账号数据库，连接认证使用 Syncthing API Key。GUI 的用户名/密码设置仍由原生管理界面管理。

## 浏览器开发

```powershell
npm run dev
```

开发服务器会构建本仓库的 Syncthing 引擎，并在 `127.0.0.1:18484` 启动管理后台。「本机」页分别管理 Web 管理服务和同步服务，两项都有独立状态及启动、停止、重启按钮。停止 Web 管理服务只关闭本机实例的管理界面和 API，文件同步保持原有状态；停止同步服务会关闭 TCP / QUIC 监听、断开对端连接并停止建立新的同步连接，Web 管理服务保持原有状态。两项均停止后可修改设备名称和端口。

应用管理后台和本机实例的 Web 管理接口使用不同端口，因此关闭本机实例的 Web 管理服务后，此页面仍可重新启动它。独立控制需要本仓库新构建的配套引擎；普通远端实例仍通过其 Web API 管理。

入口为 <http://127.0.0.1:1420/>。Vite 默认将 `/syncthing-api/rest/` 代理到 `http://127.0.0.1:8384`，用于开发时避免跨域。需要另一个地址时，在启动 Vite 前配置：

```powershell
$env:SYNCTHING_URL = 'http://127.0.0.1:18384'
npm run dev
```

连接页填写的地址需要与代理目标一致。其它地址会尝试浏览器直接请求，受到目标服务 CORS 和页面 HTTPS 混合内容规则限制。桌面版本通过 Rust 发起请求，可直接使用所填地址。

预览连接提示 502 时，先点「打开管理界面」，确认所填的 Syncthing 地址能直接打开。如果服务还未运行，请先启动；如果实际地址不同，请更新 `SYNCTHING_URL` 后重启 Vite，并在连接页填写同一地址。管理界面可访问后，再从该实例的「设置 → 通用」复制 API 密钥。

仅在需要查看原型场景时使用[演示预览](http://127.0.0.1:1420/?demo=1)。演示模式会明确标注；评审入口和模拟计时器只在该模式运行，默认真实模式中没有模拟登录或模拟同步。

## 检查与打包

```powershell
npm run typecheck
npm run lint
npm test
npm run build

# 生成 Windows 可执行文件
npm run tauri build -- --no-bundle

# 可选：生成 MSI 安装程序
npm run tauri build -- --bundles msi

# 原生认证存储等测试
cd src-tauri
cargo test --lib
```

产物：

- 前端：`dist/`。
- Windows 程序：`src-tauri/target/release/syncthing-web.exe`。
- MSI（显式构建后）：`src-tauri/target/release/bundle/msi/`。

本轮基础验收生成可执行文件，未重做 MSI 安装包；程序尚未配置代码签名。构建依赖下载遇到网络问题时使用本机正常代理，无需关闭 TLS 校验。

## 真实双实例验收

测试使用临时端口、独立设备证书和 `.acceptance/` 下的独立配置与文件目录，关闭发现、NAT、中继与升级，不连接用户已有实例。测试会真的写入和同步测试文件，结束时关闭测试实例。

先在仓库根目录构建隔离测试使用的 Syncthing：

```powershell
go run build.go assets
go build -o web/.acceptance/syncthing.exe ./cmd/syncthing
cd web
npm run test:acceptance
```

也可通过 `SYNCTHING_TEST_BINARY` 指定已有 Syncthing 可执行文件。

该验收通过客户端服务层创建共享设备/文件夹并验证文件同步、认证失败、暂停恢复、设置/默认值保存、忽略模式、重连、服务重启后配置保留，以及移除文件夹不删除磁盘文件。测试目录保留供检查，已加入 `.gitignore`。

Windows 原生网络通道可针对**隔离实例**额外执行：

```powershell
cd src-tauri
$env:SYNCTHING_TEST_URL = 'http://127.0.0.1:18384'
$env:SYNCTHING_TEST_API_KEY = '<隔离实例的 API Key>'
cargo test --lib -- --include-ignored
```

普通 `cargo test --lib` 跳过这项需要服务的测试，仍执行地址校验、DPAPI 加解密及配置文件重新打开/更新/清除测试。

具体执行结果见 [ACCEPTANCE.md](ACCEPTANCE.md)。

## 代码位置

```text
src/services/           REST 请求、连接存储、真实数据映射与操作
src/data/empty.ts        未连接的中性状态
src/data/demo.ts         仅显式演示模式使用的场景数据
src/store/              领域数据与界面状态
src/features/           页面、表单和操作入口
src-tauri/src/          桌面网络通道、DPAPI 连接存储与原生导出
test/acceptance.test.ts  真实双实例验收
```

既有原型和最新设计稿均随仓库保留。配套 Go 引擎提供本机 Web 管理和同步服务的独立启停，原生 GUI 资源保持原有实现。
