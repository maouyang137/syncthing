# Web UI 规范

**适用范围：** `web/src/` 中的 React/Tauri 管理界面，包括开发版 Web 界面。此规范不适用于仓库根目录的同步服务，或 `gui/` 下的 AngularJS 管理界面。

**目标：** 评审新增和修改界面时，逐项检查本清单。应用现有原型、设计令牌和组件实现；本规范不要求重做现有页面，也不要求安装新依赖。

**技术基线：** React 19、Tauri 2、Tailwind CSS 4、项目内 shadcn/ui 与 Radix primitives、Lucide 图标。界面以桌面管理场景为主，并须在窄窗口和浏览器开发会话中仍可操作。

## 检查清单

### 基础规范

- [ ] **沿用已有界面系统。** 优先使用 `src/components/ui/`、`src/components/shared/`、`src/components/layout/` 的现有组件和页面骨架；样式使用 Tailwind 类名或现有 CSS 令牌。不要仅为单个页面复制组件、另造颜色体系或添加组件库。
- [ ] **颜色来自语义令牌。** 使用 `src/index.css` 的明暗主题变量，例如 `--background`、`--surface`、`--surface-2`、`--surface-3`、`--foreground`、`--muted-foreground`、`--primary`、`--border`、`--destructive`、`--ok` 和 `--warn`。新增主题样式须在明、暗主题都可读，不以未经验证的硬编码颜色替换语义色。
- [ ] **层级以间距和表面表达。** 同一容器的内边距大于内部项目间距；不同语义组之间留出明显分隔，约为组内间距的 3 倍作为参考，而非机械的固定值。同级列表优先使用间距或轻微底色变化；分割线仅用于确有必要的语义分界。
- [ ] **避免卡片套卡片。** 内容区主要靠 `background`、`surface` 和 `surface-2` 的层级组织；并排表单控件或卡片使用克制的 1px 边框；阴影留给弹窗、菜单等浮层。避免重复圆角、重边框、阴影和装饰色条同时堆叠。
- [ ] **信息层级清楚。** 标题、正文和辅助信息在字号、字重或明度上形成稳定层级，不让多个高对比元素同时争夺注意力。长标题自然折行，必要时使用 `text-wrap: balance`；同行的不同字号文本按基线对齐。
- [ ] **长内容不撑破布局。** 在可收缩的 Flex/Grid 子项上明确设置 `min-width: 0`；仅在内容语义允许截断时截断，并为截断内容保留可查完整值的方式。句子或名称通常尾部截断，需保留扩展名/末段的文件名用中部截断，需保留文件名的长路径用头部截断。
- [ ] **数值稳定对齐。** 计数、流量、大小、进度、端口和其他频繁变化或需纵向比较的数字使用项目已有的等宽数字样式（例如 `tabular-nums` 或 `tabular`）。单位和数值同行时按基线对齐。
- [ ] **信息状态有冗余信号。** 正常状态不必给每一行重复高亮徽标；重点提示异常或需要处理的项目，并提供附近的处理入口。任何状态不能只靠红/绿颜色区分：同时显示状态文字，必要时补充图标。
- [ ] **文字与控件可辨认。** 常规文字对比度达到 WCAG AA（至少 4.5:1），控件边界及必要图形至少 3:1。提示和帮助文字不能只靠颜色或占位符承载。
- [ ] **焦点可见且热区合理。** 保留 `:focus-visible` 键盘焦点样式；窄容器内避免焦点环被裁切。图标按钮有明确 accessible name，点击目标至少满足桌面 32 × 32 CSS px；触屏使用时扩展至 44 × 44 CSS px 或更大。
- [ ] **字号放大不丢内容。** 在窗口收窄以及文本缩放到 200% 时，检查按钮、表单、导航、弹窗和表格：文字不裁切、不相互遮挡，键盘焦点不被盖住。
- [ ] **没有行为的容器保持静止。** 只有可操作按钮、链接或可点击行才使用指针光标和 hover/active 反馈；静态卡片、分组容器和只读徽标不伪装成按钮。

### 组件选择与交互

- [ ] **按钮层级与文案。** 每个操作组只设一个最主要的 Primary 操作；取消等次级操作使用 Secondary/Ghost，破坏性操作使用 Destructive。按钮按操作结果命名，例如「移除文件夹」，不要用孤立的「确定」让用户猜后果。
- [ ] **单选、标签页与多选各司其职。** 2–5 个简短且同层级的互斥模式用 Segmented Control / Radio Group；页面区块切换用 Tabs；多项可选或随表单一起保存的布尔设置用 Checkbox。若设置切换后立即生效且立即持久化，才用 Switch。实现自定义 Tabs 或 Segmented Control 时须提供对应 ARIA 语义和方向键操作。
- [ ] **Tooltip 只解释，不操作。** Tooltip 只承载悬停/聚焦可读的短说明。只要浮层里有按钮、链接、复制或输入控件，就用支持键盘操作和焦点管理的 Popover 或菜单。
- [ ] **Modal 用于中断，Drawer 用于查看。** 删除、关机等不可逆或高风险确认，以及简短决策表单，使用 Modal；查看对象详情、检查属性或填写较长表单，优先沿用 `FolderDrawer` 等现有 Drawer 模式。避免在 Modal/Drawer 内再嵌套多层遮罩弹层。
- [ ] **浮层完整管理焦点和滚动。** Radix 对话框、Sheet、菜单等保留焦点约束与关闭后焦点归还；内部可滚动内容不把滚轮继续传给背景页面。检查键盘关闭行为，不只检查鼠标点击。
- [ ] **反馈按时效与来源选择。** Toast 回应用户刚执行的操作，并且可短暂显示后消失；需要用户稍后处理的异步/系统通知要留在通知中心；需即时修正的问题应在对应字段或页面内就地说明。
- [ ] **加载指示匹配等待。** 短时局部操作使用按钮原位 spinner，并保留操作文字及按钮宽度；已知页面结构的初次加载使用与内容尺寸相符的 Skeleton；只有任务耗时且能测量进度时使用确定型 Progress。加载完成时不让布局突然塌陷或跳动。
- [ ] **空状态说明“为什么空”。** 空数据状态给一句说明和合适的创建入口；筛选无匹配结果应说明没有结果，并提供清除或重置筛选的入口。侧栏和小容器使用紧凑空状态，不放大插画或长段营销文案。
- [ ] **宽表按可读性退让。** 小屏不能把数据挤成难读的窄列。优先隐藏次要列并提供单行展开；确实要跨行比较多列时可横向滚动并保持行标识可见；主要任务是逐条查看时才将行改为卡片。表格语义和排序/展开状态须能被辅助技术读出。
- [ ] **短表单用单页，依赖流程用向导。** 少量、互不依赖的设置留在同页；只有后续字段取决于前项选择、或步骤确实有助于减少认知负担时才使用向导。向导返回上一步时保留已填数据。

### 表单与状态

- [ ] **字段始终有可见标签。** 使用关联的 `label`/`htmlFor`（或项目 `Field` 组件）；placeholder 仅作格式示例或可选提示，不替代字段名称。必填、只读、禁用及单位等信息表达清楚。
- [ ] **校验时机可恢复。** 首次填写时不因每次击键提前显示错误；字段失焦或提交后给出具体、可操作的错误。用户修正为有效值时清除对应错误。接口失败须保留用户输入并说明如何重试，不得只显示原始错误码或要求重新填写。
- [ ] **表单草稿和提交状态一致。** 需要显式保存的项目，输入先更新草稿，成功后才表示已保存；失败时草稿仍在。提供离开未保存页面的合理确认；保存期间避免重复提交，并保留明确的操作文案。
- [ ] **切换对象时明确当前上下文。** 多个 Syncthing 实例、本机服务、文件夹和设备的名称、运行状态、地址及作用范围不得含混。网络中断时清楚区分“离线”“正在重试”和“已连接”，并保留已有数据与适当的重试入口。
- [ ] **敏感值最少暴露。** API Key、密码和令牌默认遮蔽；仅在必要时提供带标签的显隐或复制操作。日志、错误、状态摘要或演示内容不得意外泄露真实密钥、密码或认证头。

### 动效与响应

- [ ] **动效简短并遵循已有曲线。** 使用 `src/index.css` 中已有的 easing、动画令牌和 Radix 状态，不为页面另造互相冲突的时长。新增进场/退场时优先采用短促、克制的过渡；不为静态卡片增加悬停位移或弹跳。
- [ ] **响应减弱动画偏好。** 检查 `prefers-reduced-motion: reduce` 下新加的动画；取消显著位移、缩放和弹跳。必要的旋转加载或进度反馈仍保持可辨认。
- [ ] **按容器而非仅按窗口考虑布局。** 侧栏、抽屉或设置栏会压缩内容时，优先复用项目已采用的容器查询；窄宽度下重排字段、隐藏次要列或展开行详情，不依赖横向溢出作为唯一退路。
- [ ] **深色主题保持层级。** 深色浮层不能只靠阴影浮起；须有可识别的表面明度差和细边界。确认焦点环、状态色、边框、原生控件与页面主题一致。
- [ ] **滚动和异步变化不跳动。** 弹层内部滚动不串到背景；列表增删、异步加载和滚动条显隐不应造成整页横跳、按钮移位或当前阅读位置丢失。动态切换的按钮文案应保持按钮和相邻操作的位置稳定。

### 文案与“去 AI 味”

- [ ] **写用户需要的信息。** 标题、按钮和提示用准确、客观、简短的产品语言；删去模型套话、过多修饰、空泛安抚语、装饰 emoji 和重复解释。界面标题、按钮及单句提示不以中文句号收尾。
- [ ] **状态说明事实和下一步。** 说明发生了什么、是否有影响、用户能做什么。成功提示不夸大；离线、尚未接入、不可用、失败和空数据不能伪装成成功。
- [ ] **装饰不得抢信息。** 不新增无意义的渐变、大面积彩色插画、卡片侧边彩条、重阴影或每行都高亮的 Badge。颜色、徽标、图标和动画需有可说清的状态或操作语义。

## 关键选择速查

| 场景 | 使用 | 不使用 |
| --- | --- | --- |
| 只读快捷说明 | Tooltip | 带可交互内容的 Tooltip |
| 需要输入、复制或继续操作的浮层 | Popover / 菜单 | Tooltip |
| 高风险确认、简短决策 | Modal | 详情 Drawer |
| 对象检查、详情或较长编辑 | Drawer / 整页 | 为了看详情而打断主画面的 Modal |
| 2–5 项简短互斥模式 | Segmented Control / Radio Group | 多选 Checkbox |
| 页面内容区切换 | Tabs | 无 ARIA/键盘语义的自制按钮组 |
| 立即生效且立即保存的开关 | Switch | 需要点击保存才生效的 Switch |
| 用户主动操作后的轻量回执 | Toast | 可能错过、需要稍后处理的事件 Toast |
| 结构已知的内容初载 | Skeleton | 仅有中央转圈或会导致布局位移的占位 |

## 实施时参考

- **项目实现基线：** `src/index.css`（Tailwind 4 主题、明暗令牌、字体、断点和动效）、`components.json`（shadcn/Radix 配置）、`src/components/ui/button.tsx`（按钮层级及尺寸）、`src/components/shared/AppDialog.tsx`（Modal）、`src/features/folder-drawer/FolderDrawer.tsx`（Drawer）、`src/features/folder-inside/SyncedFilesPane.tsx`（容器查询与响应式文件表格）。
- **基础规范：** [留白与分组间距](https://ui.im0o.top/cases/padding-gap-proximity.md)、[字阶与字重](https://ui.im0o.top/cases/hierarchy-weight-tracking.md)、[减少嵌套卡片](https://ui.im0o.top/cases/nested-cards-hairline.md)、[按钮层级](https://ui.im0o.top/cases/button-hierarchy.md)、[Flex 最小宽度](https://ui.im0o.top/cases/line-clamp-flex.md)、[键盘焦点](https://ui.im0o.top/cases/focus-ring-visible.md)、[内联校验](https://ui.im0o.top/cases/inline-validation.md)、[对比度](https://ui.im0o.top/cases/contrast-ratio-wcag.md)、[错误恢复](https://ui.im0o.top/cases/recoverable-error-state.md)。
- **组件用法：** [Tooltip 与 Popover](https://ui.im0o.top/cases/popover-vs-tooltip.md)、[Modal 与 Drawer](https://ui.im0o.top/cases/modal-vs-drawer.md)、[Tabs 与 Segmented Control](https://ui.im0o.top/cases/tabs-vs-segmented.md)、[Switch 与 Checkbox](https://ui.im0o.top/cases/switch-vs-checkbox.md)、[Toast 与 Notification](https://ui.im0o.top/cases/toast-vs-notification.md)、[加载状态选择](https://ui.im0o.top/cases/loading-state-selection.md)、[空状态](https://ui.im0o.top/cases/empty-state-tiers.md)、[响应式表格](https://ui.im0o.top/cases/responsive-table-strategies.md)。
- **适用的细节打磨：** [输入标签与 Placeholder](https://ui.im0o.top/cases/label-vs-placeholder.md)、[弹窗焦点管理](https://ui.im0o.top/cases/modal-focus-trap-return.md)、[渐进披露](https://ui.im0o.top/cases/progressive-disclosure.md)、[容器查询](https://ui.im0o.top/cases/container-queries-card.md)、[按钮状态宽度稳定](https://ui.im0o.top/cases/fixed-width-stateful-button.md)、[减弱动效](https://ui.im0o.top/cases/reduced-motion-fallback.md)、[中文案按钮表达动作](https://ui.im0o.top/cases/action-led-button-copy.md)。
- **去 AI 味基线：** [按钮轻重与对齐](https://ui.im0o.top/cases/button-weight-order.md)、[去掉装饰竖条](https://ui.im0o.top/cases/left-accent-bar-slop.md)、[编写 UI 文案](https://ui.im0o.top/cases/writing-ui-copy.md)。

## 完成检查

- [ ] 逐项检查所有新增页面、对话框、抽屉及关键状态：默认、加载、空数据、过滤无结果、错误、禁用、提交中和成功。
- [ ] 检查浅色与深色主题、窄窗口、键盘操作、屏幕阅读器名称/状态，以及 200% 文本缩放。
- [ ] 优先在真实 WebView 或浏览器预览中验证布局和焦点；未做视觉实测时，在评审说明中明确标注。
- [ ] 确认变更符合现有原型、功能范围和数据状态；规范检查不替代功能及交互测试。
