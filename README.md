# 家庭健康 Family Health

给家人使用的简体中文、离线优先 iPad PWA。采用统一的浅灰白背景、白色卡片和低饱和灰蓝主色，小太阳保留少量暖砂色。原生 HTML / CSS / ES Modules，业务数据只存本机 IndexedDB；运行时没有第三方依赖、账号、服务器接口或统计埋点。

## 本地打开

需要 Node.js 22 或更新版本：

```sh
cd Health-project
npm ci
npm start
```

浏览器打开 **http://127.0.0.1:4173/family-health/**。根路径也可访问；测试默认使用项目子路径。不要双击 HTML 以 `file://` 打开。停止开发服务用 Ctrl+C。生产仅发布 `public/`，无需安装 Node。

## 已实现

- 今天：4 项默认日任务、血氧快捷记录、体重每周最低 2 次 / 目标 3 次；无预填实际健康记录。
- 监测：血压与心率合并录入，支持部分保存、补全、额外测量、补录时间、修改与确认删除；6 类默认指标组织为 5 个录入项目。
- 自定义：多个数值字段、单位和精度、多个可选时间的时段，每日 / 指定星期 / 每周目标 / 间隔天数 / 按需，首页和趋势开关，停用保留历史。
- 记录：按项目与日期范围查询，身体备注、标签、编辑删除。
- 趋势：7 / 30 / 90 天、半年、全部，按真实时间间距显示；血压两条线、心率独立查看，血氧散点；时段筛选、数据点详情、原始数据表和统计。
- 用药说明：每日按时段分组、周期安排独立展示；支持药名、用量、时间、服用时机及备注的自定义、隐藏、删除，单独 JSON 导入 / 导出并纳入完整备份。用药页可切换到原周期提醒与记录。
- 周期用药：一次、7 / 14 / 21 / 28 天、每月、自定义天数；剂量、提前提醒、结束日、暂停 / 恢复、完成 / 撤销 / 暂缓 / 跳过。实际时间不自动改变周期。
- 医疗日程：一次及重复周期、医院信息、待预约 / 已预约 / 完成 / 取消、单次改期、未来计划版本。
- 首页内提醒：用药默认提前 3 天、医疗日程默认提前 7 天，支持逐项修改；当天和逾期继续显示。关闭应用或锁屏时不响铃。
- JSON 完整备份、恢复预览与二次确认、事务替换和回滚；四类 CSV，日期筛选、中文 BOM、文本公式注入保护。
- PWA：本地资源预缓存、断网重开、手动确认更新、持久存储申请、时区设置和备份提示。

## 测试

```sh
npm run check
npm test
# 本机没有 Chrome 时，安装测试浏览器：
npx playwright install chromium
npm run test:e2e
```

测试使用隔离的虚构数据和临时浏览器档案，不读写正式浏览器的健康记录。macOS 已安装 Chrome 时优先使用本机 Chrome；CI 使用 Playwright Chromium。更新测试会短暂修改 `public/sw.js` 中的版本字符串，并在 finally 中还原，因此同一工作目录不要并行运行多个 E2E 测试进程或同时编辑该文件。

结果和覆盖范围见 [测试记录](docs/TEST_RESULTS.md)。数据字段、单位与导出兼容性见 [数据格式说明](docs/DATA_FORMAT.md)。

iPad 尚未实测，按 [真机验收清单](docs/IPAD_ACCEPTANCE.md) 完成验证后再正式使用。

## GitHub Pages（已发布）

正式网址：**https://john0819.github.io/familyhealth/**。源代码仓库：[john0819/familyhealth](https://github.com/john0819/familyhealth)。家人使用无需登录 GitHub。

已通过 SSH 推送完整项目，Pages Source 使用 **GitHub Actions**。推送 `main` 后先执行语法检查、15 项逻辑 / 数据库测试和 18 项浏览器测试，再仅发布 `public/`。首次成功部署见 [运行 #5](https://github.com/john0819/familyhealth/actions/runs/48814584367)。另增加部署后的正式网址离线保存检查。

源代码公开，健康记录仍只存使用设备。正式页面已在电脑浏览器打开，并显示「离线可用」。访问过程曾短暂出现代理连接错误，iPad 仍需用家庭实际网络验证。安装和更新步骤见 [GitHub 发布与 iPad 安装](docs/GITHUB_PAGES.md)。

## GitLab Pages（可选）

将本目录作为 GitLab 项目的根目录（保留 `public/`、`package.json`、锁文件及 `.gitlab-ci.yml`），推送默认分支。CI 先做语法、逻辑、数据库和浏览器测试，再发布 `public/`。如果保留在当前父级 monorepo 中，需要自行在 GitLab 项目设置中将 CI 配置入口改为 `Health-project/.gitlab-ci.yml`，并把任务工作目录和产物路径相应改为子目录；当前配置按独立项目编写。

确认实例支持 `pages: true`、Runner 可以下载测试依赖和浏览器、Pages 开启 HTTPS。静态资源全为相对地址，支持 GitLab 项目子路径。不同 GitLab 实例的功能、访问控制及家庭网络可访问性需要实际验证。部署说明参考 [GitLab 官方文档](https://docs.gitlab.com/user/project/pages/getting_started/pages_from_scratch/)。

## iPad 安装与日常使用

1. 用 Safari 打开 https://john0819.github.io/familyhealth/；分享 → 添加到主屏幕。
2. 从主屏幕图标进入，等待显示「离线可用」。设置页也能查看准备状态。
3. 飞行模式关闭重开，写一条虚构记录、再重开检查；测试后删除。
4. 统一从主屏幕进入。Safari 和主屏幕的本地存储可能不同，不要交替记录。
5. 按医嘱建立真实周期计划，核对首页提醒日期和提前天数。提醒在打开或回到应用时更新。
6. 导出 JSON，确认文件保存在「文件」中，再复制到可信的其他设备。仅同一 iPad 的文件无法防止设备损坏。

本版按用户要求移除了系统提醒入口，只保留程序首页内提醒。Service Worker 负责程序离线缓存。应用关闭或锁屏时没有定时响铃，不能将其作为后台药物闹钟。

## 备份与故障恢复

- 设置 → 导出完整 JSON。文件未加密，包含敏感健康信息，请妥善保存，勿提交到代码仓库。CSV 供阅读，不能恢复完整计划。
- 设置 → 选择 JSON 文件 → 检查预览 → 建议先备份本机 → 二次确认完整替换。无效或较新版本备份会被拒绝；写入失败事务回滚。
- 「上次生成备份」只代表文件已生成，不保证已下载或已异地保存。
- 存储写入失败时，表单保留输入；不要清除网站数据，先尝试导出现有 JSON、释放设备其他空间后重试。
- 数据库升级受阻时，关闭其他家庭健康标签页再重开。读取错误不会自动清空数据库。
- 换设备、换域名、换协议或端口之前先备份。清除浏览器数据、卸载及系统存储回收都可能影响访问。

## 程序更新

每次修改 `public/` 资源后，提高 `public/sw.js` 的 `RELEASE` 字符串，再发布。新版本完整预缓存成功才会等待激活；用户保存输入后在设置页点「保存输入后更新程序」。失败保留旧版。请关闭其他正在编辑的标签页后更新。

为了保证 HTML、CSS、JS 版本一致，受 Service Worker 控制后的导航使用同一版本缓存入口。更新由浏览器获取新的 SW 后提示，不以单次导航网络结果替换 HTML。实现与取舍见 [技术决策](docs/DECISIONS.md)，离线机制参考 [MDN 官方说明](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers)。升级数据库 schema 时，另写非破坏迁移与对应测试；资源更新不删除 IndexedDB。

## 文件

`public/js/db.js` 管理事务和 schema；`dates.js` 为纯日历算法；`model.js` 生成任务和实例；`monitoring.js`、`trends.js`、`plans.js` 管理页面；`backup.js` 校验和导出；`app.js` 处理首页、设置、导航和生命周期。完整需求保留在 [TRD](FamilyHealth_TRD_v1.0.md)。
