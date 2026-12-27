<p align="center"><img src="assets/icon.png" width="76" alt="DDL Widget 时钟图标"></p>

<h1 align="center">DDL Widget · 桌面截止日期提醒</h1>

<p align="center">先在「设置 → 窗口层级」中选择「贴桌面」，再按 <kbd>Win</kbd> + <kbd>D</kbd> 查看作业和考试安排。</p>

<p align="center">
  <img src="docs/dark.png" width="46%" alt="深色主题下的课程作业分栏，近期作业标红">
  <img src="docs/light.png" width="46%" alt="浅色主题下的考试安排分栏，显示考场和剩余时间">
</p>

<p align="center"><sub>Windows 桌面挂件 · 深浅两种主题 · 截图使用虚构日程</sub></p>

## 安装与启动

准备一台 Windows 电脑，安装 [Node.js](https://nodejs.org/) 和 [Git](https://git-scm.com/)。建议使用 Node.js 22.13 或更新的 22.x 版本。在 PowerShell 中运行以下命令。

```powershell
git clone https://github.com/anjiubei/ddl-widget.git
cd ddl-widget
npm ci
npm start
```

挂件默认显示在桌面右上角。首次构建完成后，日常可双击 `启动DDL挂件.vbs`，跳过重新编译。修改源码后请再运行一次 `npm start`。

如果没有看到挂件，右键系统托盘里的时钟图标，选择「显示 / 聚焦挂件」。如果挂件在屏幕外，选择「重置到右上角位置」。关闭窗口会隐藏挂件，彻底退出请使用托盘菜单。

## 试着安排一周的任务

1. 点击右上角 **＋**，输入「提交实验报告」，选好日期和时间。只填日期时，默认在当天 23:59:59 截止。不填日期的任务排在最后。
2. 点击左上角的分栏名称，创建「考试安排」，把标红天数设为 7 天。在备注里填入教室和座位号，原来的作业分栏可以继续保持 3 天。
3. 按 **← / →** 或使用 **Shift + 滚轮** 切换分栏。逾期任务排在最前面，临期任务高亮三次后保持红色。提醒通过卡片颜色和倒计时显示。
4. 双击卡片可以修改日程或移动到其他分栏。点击左侧圆圈完成任务，误点后可在 3.5 秒内撤销，也可从「已完成历史」恢复。

在齿轮菜单里可以切换贴桌面、置顶、普通窗口，调整透明度和主题，锁定位置，或开启登录后自动启动。

## 数据与备份

日程与设置保存在当前 Windows 用户的 `%APPDATA%\ddl-widget\ddl-widget-data\` 中。换电脑时，在「设置 → 导出备份」保存 JSON 文件，到另一台电脑再导入。导出文件包含日程和备注，请自行保管。

**导入会替换现有待办和历史记录。** 备份包含分栏时，分栏也会被替换。程序会先检查整份文件，拒绝空备份、损坏记录或重复编号，确认后才写入。

如果导入前已有日程，可以从上面的数据目录选择 `before-import.json` 恢复。程序只保留最近一次非空日程的快照，重要数据请另外导出。

## 性能与开发

挂件使用 Electron、React 和 TypeScript，界面由 Vite 和 Tailwind CSS 构建，通过 Koffi 调用 Windows 桌面接口。

超过 32 条的列表只绘制窗口附近的卡片。隐藏窗口时暂停刷新倒计时。默认关闭硬件加速以节省内存，若滚动或透明效果异常，可在设置中打开并重启。详见[性能测试记录](性能测试.md)。

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 启动带热更新的开发环境 |
| `npm run typecheck` | 检查 TypeScript 类型 |
| `npm test` | 运行倒计时、排序、备份校验与恢复测试 |
| `npm run build` | 构建界面和 Electron 程序 |

## 参与贡献

欢迎提交 Issue 或 Pull Request。反馈问题时请附上 Windows 版本、复现步骤、预期表现和实际结果。截图请使用示例日程，避免公开真实备份。修改代码后请运行上面的类型检查、测试和构建命令。

## 许可证

项目原创代码采用 [MIT 许可证](LICENSE)。选择 MIT 是为了方便其他人学习、修改和分发挂件。再分发时请保留版权和许可声明。依赖与第三方图标的许可见[第三方声明](THIRD_PARTY_NOTICES.md)。
