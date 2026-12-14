# 发布到 GitHub Pages，再安装到 iPad

已发布到 **https://john0819.github.io/familyhealth/**，仓库为 [john0819/familyhealth](https://github.com/john0819/familyhealth)。[首次成功工作流 #5](https://github.com/john0819/familyhealth/actions/runs/48814584367) 已通过测试及部署。

本机通过专用 SSH 身份推送，Pages Source 已选择 GitHub Actions。CI 固定 Ubuntu 24.04，并使用与锁文件一致的官方 Playwright 1.58.2 预装镜像。正式页面已在电脑浏览器打开并显示「离线可用」；访问过程曾短暂出现代理错误，家庭网络与真实 iPad 仍需验证。

## 账号与可见性

发布者需要登录 GitHub，家人日常使用应用不需要 GitHub 账号。免费账户可在公开仓库使用 GitHub Pages；私有源代码需要相应付费方案。源代码公开与健康记录上传是两回事：只发布本目录源代码及 `public/` 的程序资源，健康记录仍在每台 iPad 的本地数据库中，不随发布上传。

Pages 网页通常可由知道网址的人访问；其他人打开得到自己的空白本地档案，无法通过网址读取您 iPad 的记录。不能因此把健康备份、个人姓名、账号密钥或其他工作区内容提交到源代码仓库。

## 首次发布

1. 在 GitHub 官方网站登录或授权 GitHub 连接。密码、验证码只在官方登录流程中输入。
2. 新建独立仓库，本项目名称 `familyhealth`，默认分支为 `main`。免费发布时需要选择公开源代码；创建前确认这一可见性选择。
3. **以 `Health-project/` 的内容作为仓库根目录**：根目录应直接有 `package.json`、`public/`、`.github/workflows/pages.yml`。不要上传整个 `AI_Project/`，不要多包一层 `Health-project/`。
4. 进入仓库 **Settings → Pages → Build and deployment → Source → GitHub Actions**。设置需要仓库管理员权限。
5. 推送到 `main`，或在 Actions 中手动运行 **Test and publish Family Health**。
6. 等待校验、15 项逻辑 / 数据测试和 18 项浏览器测试通过，再由发布任务上传 `public/`。远端工作流已通过；每次应用修改仍需重新检查。
7. 在成功的 `github-pages` 部署中取得正式 HTTPS 网址。项目站点通常形如 `https://用户名.github.io/familyhealth/`；以 GitHub 返回的网址为准。

如果仓库默认分支不是 `main`，需要相应修改工作流分支和发布条件。若启用了部署审批，需由仓库管理员在 GitHub 确认。

工作流只发布 `public/`，不发布测试数据、文档、开发依赖、备份、父目录文件或本机配置。公开仓库本身会包含应用源代码和测试，但不会包含 IndexedDB 数据。

## iPad 上使用

1. 在家里实际网络，用 **Safari** 打开正式 HTTPS 网址，检查首次加载正常。当前电脑的 `127.0.0.1` 网址不能给另一台 iPad 使用。
2. 分享 → 添加到主屏幕；若系统提供「作为网页 App 打开」，保持开启。
3. 从主屏幕图标重新进入，等待「离线可用」。以后统一从该图标记录。
4. 飞行模式下关闭重开，使用一条虚构记录检查保存，再重开确认，测试后删除。
5. 用药默认提前 3 天、医疗日程提前 7 天显示在首页；关闭应用或锁屏时不响铃。
6. 在设置中试一次 JSON 导出与文件保存，并在隔离测试环境验证恢复。正式真机检查见 [验收表](IPAD_ACCEPTANCE.md)。

不同网络对 GitHub Pages 的可访问性可能不同，必须以家庭实际网络验证。离线准备完成后日常记录不依赖网络；首次安装及更新仍需要可访问的网址。

## 以后更新与数据

- 修改资源后提高 `public/sw.js` 的 RELEASE，推送同一仓库的 `main`；校验通过后自动更新同一网址。
- iPad 联网打开后，保存输入，再在设置中确认更新。正常资源更新保留 IndexedDB，不能用清除网站数据作为常规更新方法。
- GitHub Pages 不会自动替 iPad 备份记录，也不会把电脑本地预览的数据自动搬到 iPad；需要用完整 JSON 备份手动转移。
- 换 GitHub 账号、域名或访问入口前先导出完整备份，随后在新入口恢复。固定网址和主屏幕入口有利于持续访问同一份数据。
- 所有记录仅存设备时仍有丢失风险，定期将 JSON 备份复制到可信的其他设备。

参考：[GitHub Pages 自定义发布工作流](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)、[发布源设置](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)、[Apple 主屏幕安装](https://support.apple.com/en-gb/guide/ipad/ipad8f1f7a29/ipados)。

## 已安装图标与 Safari 看见不同数据时

iPad 的主屏幕应用与 Safari 网页可能使用独立的数据容器和 Service Worker。网页里没有主屏幕记录，不等于记录丢失；更新 Safari 也不会直接更新主屏幕应用。始终先在有记录的入口导出完整 JSON 备份，继续使用原图标，避免清除网站数据或删除重装。

旧版更新按钮只在发现待激活版本时出现：联网打开原图标 → 设置 → 安装与离线 → 检查离线与更新状态，等待资源准备后回首页，再进设置；必要时从后台关闭原应用再从同一图标打开。新修订 `1.0.0-12` 已改为主动检查并动态显示按钮，设置页可查看入口、记录数量和程序版本。新旧入口不自动同步，不要用空白入口的备份覆盖有记录的入口。

参考：[Apple 关于主屏幕应用独立存储的说明](https://developer.apple.com/videos/play/wwdc2023/10120/?time=190)。
