# 无需命令行授权的网页发布

目标仓库：`https://github.com/john0819/familyhealth`。

这是早期命令行授权不可用时准备的备用方案，**当前不采用此方式**。完整项目已通过 SSH 上传，Pages 使用 GitHub Actions，详见 [当前发布说明](GITHUB_PAGES.md)。不要直接按本文切换发布源或覆盖现有仓库。

以下步骤仅供日后另建静态仓库时参考。

## 上传

1. 打开本地 `.release/familyhealth-web.zip` 并解压。
2. 解压的 `familyhealth-web` 文件夹中应直接包含 `index.html`、`sw.js`、`manifest.webmanifest`，以及 `css`、`js`、`icons` 三个文件夹。
3. 在仓库页面点击 **uploading an existing file**，或 **Add file → Upload files**。
4. 把上述**文件夹里面的内容**一起拖进 GitHub 上传区域，保留 `css`、`js`、`icons` 的目录结构。不要上传压缩包，不要连同外层 `familyhealth-web` 文件夹一起上传。
5. 点击 **Commit changes**。完成后，仓库根目录应能直接看到 `index.html`。

该包仅含 18 个程序资源文件，包含完整离线资源，不含健康记录、备份、开发依赖、其他项目或账号信息。

## 开启网站

1. 仓库 **Settings → Pages**。
2. **Build and deployment → Source** 选择 **Deploy from a branch**。
3. **Branch** 选择刚上传的分支（通常是 `main`），目录选择 **/ (root)**，点 **Save**。
4. 等待 GitHub 的 Pages 构建完成。通常的项目网址为 `https://john0819.github.io/familyhealth/`，以 Pages 页面实际返回的网址为准。

备用方式也必须等构建成功后核验线上网址。

## 后续

- 该方式在 GitHub 仓库中保存的是可直接运行的静态应用，完整开发源代码、文档和测试仍保留在本机项目及 `.release/family-health-source.zip`。
- 本路径不使用为完整源代码准备的自定义工作流，网站由 GitHub Pages 的分支发布机制构建；本机的应用校验和自动化测试已通过，远端构建仍待实际执行。
- 更新时先在本机修改并测试，提高 Service Worker 的 RELEASE，再上传新的程序文件并提交。保持同一个网站地址。
- 后续若完成 Git 推送或 GitHub 连接授权，可切换到完整源代码和 Actions 自动发布；配置方式见 [GitHub Pages 说明](GITHUB_PAGES.md)。
- 发布成功后用 iPad Safari 打开，添加到主屏幕，从图标进入并等待「离线可用」，再完成飞行模式、保存与重新打开的真机检查。
