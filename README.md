# 《信息系统分析与设计》数字教材

苏州大学《信息系统分析与设计》（ISAD）课程配套资源，面向信息资源管理专业本科生。教材以信息系统分析与设计方法为主线，结合智能体与低代码开发实践，提供章节内容、互动练习、附录与案例资源。

> 在线站点：<https://soydcjus.github.io/ISAD/>

## 期末上机成果导航（ClassFlow 优化与完善）

本人（胡圆圆，学号 2503408050）本次期末上机选题为**课堂数据仓（方向 1）+ 公平考核增强（方向 2）**，并按老师补充要求实现**教师端局域网服务器**（把教师端电脑模拟成服务器，学生连同一 WiFi 实时互动，不写线上云生产数据）；另补充**方向 4：在线数字教材嵌入 ClassFlow 悬浮条与随堂测**（`classflow/`，无侵入注入 33 页，`app.js` 与服务器未改动）。

- **成果首页**：<https://soydcjus.github.io/ISAD/>（含 D1–D8 全部入口）
- **过程文档**：[`01-规划与可行性.md`](01-规划与可行性.md) · [`02-需求分析.md`](02-需求分析.md) · [`03-总体设计.md`](03-总体设计.md) · [`04-详细设计.md`](04-详细设计.md) · [`05-实施成果说明.md`](05-实施成果说明.md) · [`06-测试报告.md`](06-测试报告.md) · [`07-部署交付.md`](07-部署交付.md) · [`08-AI交互过程证明.md`](08-AI交互过程证明.md) · [`CHANGELOG.md`](CHANGELOG.md)
- **局域网服务器**：[`局域网服务器/server.js`](局域网服务器/server.js)（Node.js 零依赖，`node server.js` 启动；13 条联调见 [`局域网服务器/test/lan-test.js`](局域网服务器/test/lan-test.js)），说明见 [`局域网改造方案.md`](局域网改造方案.md)
- **现场演示**：[`现场演示脚本.md`](现场演示脚本.md)、[`演示要点-通俗版.md`](演示要点-通俗版.md)
- **提交方式**：在课程仓库 `DSDH-ar/ISAD` 新建 Issue，标题 `[期末上机] 2503408050-胡圆圆`，正文附完整仓库链接 `https://github.com/soydcjus/ISAD` 与 D8 路径

## 内容

| 路径                                                                                                            | 内容                    |
| ------------------------------------------------------------------------------------------------------------- | --------------------- |
| [`html教材/`](html教材/)                                                                                          | 教材门户、章节正文及各章互动练习      |
| [`pages/appendix.html`](pages/appendix.html)                                                                  | 课程附录正文                |
| [`pages/legacy/`](pages/legacy/)                                                                              | 已归档的章节与附录旧网址跳转页       |
| [`style.css`](style.css)、[`app.js`](app.js)                                                                   | 全站样式与交互               |
| [`images/`](images/)、[`media/`](media/)                                                                       | 教材配图、操作截图与案例素材        |
| [`media/前沿文献_候选清单.md`](media/前沿文献_候选清单.md)、[`media/AI蓝皮书.md`](media/AI蓝皮书.md)                                 | 补充阅读资料                |
| [`media/智能体创新实践汇编_案例提取.md`](media/智能体创新实践汇编_案例提取.md)、[`pages/智能体创新实践汇编_思维导图.html`](pages/智能体创新实践汇编_思维导图.html) | 案例库提取文本与可视化思维导图       |
| [`media/职业与资格速查表.docx`](media/职业与资格速查表.docx)                                                                  | 职业与资格参考               |
| [`github+VScode.md`](github+VScode.md)、[`media/`](media/) 中的截图                                                | Git 与 VS Code 使用说明及配图 |

## 使用

- 从 [`html教材/index.html`](html教材/index.html) 浏览教材。
- 在 [`html教材/`](html教材/) 中打开 `game_chNN.html` 体验对应章节练习。
- 根目录 [`index.html`](index.html) 是 GitHub Pages 首页入口，会跳转到教材门户。
- 章节及附录正文分别位于 [`html教材/`](html教材/) 和 [`pages/`](pages/)。旧网址跳转页收纳在 [`pages/legacy/`](pages/legacy/)；根目录保留 GitHub Pages 首页入口。
- 使用 VS Code 和 Git 的说明见 [`github+VScode.md`](github+VScode.md)。

教材章节位于 `html教材/`，通过相对路径引用根目录中的样式、脚本、图片、媒体和练习。请勿删除仍被页面引用的资源。

## 许可

- 课程材料的版权与使用限制见根目录 [`LICENSE`](LICENSE)。
- 教材中派生自 yeasy《智能体 AI 权威指南》v1.0.0 的内容按 CC BY-NC-SA 4.0 使用。再利用时须遵守署名、非商业使用和相同方式共享要求：<<https://creativeco[>...]

## 维护

修改后检查网页资源路径和章节导航，并运行：

```bash
git status
git diff --check
```

推送到 `main` 后，GitHub Actions 会自动发布站点。


## 贡献者

建议所有同学选取或者设计一个比较个性化的头像。  
以下人员为本教材仓库的贡献者（按原始名单顺序）：

| 姓名      | 账号                                                                |                               |
| ------- | ----------------------------------------------------------------- | ----------------------------- |
| 丁家友     | [sghpedc5279](https://github.com/sghpedc5279)                     |                               |
| 李美琪     | —                                                                 |                               |
| 胡敏      | —                                                                 |                               |
| 徐吉涛     | [XJT200510](https://github.com/XJT200510)                         |                               |
| 张辰宇     | [GreenWich480](https://github.com/GreenWich480)                   |                               |
| 赫然·斗漫呢  | —                                                                 |                               |
| 顾家僖     | —                                                                 | <https://github.com/Gugu0422> |
| 窦玮琦     | [doradora0222](https://github.com/doradora0222)                   |                               |
| 吴思逸     | —                                                                 |                               |
| 龚思浓     | [cascade-0307](https://github.com/cascade-0307)                   |                               |
| 王思怡     | —                                                                 |                               |
| 陆雯宇     | —                                                                 |                               |
| 王小予     | [kayaksss](https://github.com/kayaksss)                           |                               |
| 徐鸿影     | [usagi487](https://github.com/usagi487)                           |                               |
| 李明媛     | [mingming0808—](https://github.com/mingming0808?tab=repositories) |                               |
| 张奕涵     | —                                                                 |                               |
| 姜均亿     | —                                                                 |                               |
| 王耀主     | [wyz061204](https://github.com/wyz061204)—                        |                               |
| 郭晓晗     | [12345asd177](https://github.com/12345asd177)                     |                               |
| 丁燕楠     | [yanwang-yan](https://github.com/yanwang-yan)                     |                               |
| 江翊宁     | [fall12138](https://github.com/fall12138)                         |                               |
| 唐嘉卓     | —                                                                 |                               |
| 周振豪     | —                                                                 |                               |
| 蔡可欣     | [0824-maker](https://github.com/0824-maker)                       |                               |
| 夏薇      | [tangshi1999](https://github.com/tangshi1999)                     |                               |
| 闫玉菲     | [beautifu1-girl2006] (<https://github.com/beautifu1-girl2006>)    |                               |
| 罗琳      | —                                                                 |                               |
| 肖昳霖     | [ShellFish3568](https://github.com/ShellFish3568)                 |                               |
| 江文欣     | [jjjj061118](https://github.com/jjjjj061118)                      |                               |
| 刘雨霏     | [MIAgitup](https://github.com/MIAgitup)                           |                               |
| 王檬缘     | —                                                                 |                               |
| 甘宇涵     | —                                                                 |                               |
| 李子妍     | —                                                                 |                               |
| 王宇      | [xinghuo-wy](https://github.com/xinghuo-wy)                       |                               |
| 王思彤     | [wincent928](https://github.com/wincent928)                       |                               |
| 俞思文     | [yusiwen1021](https://github.com/yusiwen1021)                     |                               |
| 成塘      | [plug2778](https://github.com/plug2778)                           |                               |
| 何梓萱     | [18356381572-cmd](https://github.com/18356381572-cmd)             |                               |
| 胡佳宁     | —                                                                 |                               |
| 董润叶     | —                                                                 |                               |
| 王晨雨     | Y_eaaa0611                                                        |                               |
| 曹蕊      | [ruiruirui0719](https://github.com/ruiruirui0719)                 |                               |
| 高梓涵     | —                                                                 |                               |
| 顾问      | [huitoukanmenkou](https://github.com/huitoukanmenkou)             |                               |
| 周倩颖     | [Sylvia777777](https://github.com/Sylvia777777)                   |                               |
| 艾克代·艾麦提 | [aabb0101aa](https://github.com/aabb0101aa)                       |                               |
| 周煜莹     | [ttaango](https://github.com/ttaango)                             |                               |
| 顾金昊     | [wudengfen-gjh](https://github.com/wudengfen-gjh)                 |                               |
| 李沁婷     | —                                                                 |                               |
| 谢礼翰     | —                                                                 |                               |
| 瞿李睿     | [qulirui](https://github.com/qulirui)                             |                               |
| 王妍佳     | [ouhuangjianglinme](https://github.com/ouhuangjianglinme)         |                               |
| 胡圆圆     | [soydcjus](https://github.com/soydcjus)                           |                               |
| 沈慧      | [shiloh2006](https://github.com/shiloh2006)                       |                               |
| 瞿欣媛     | —                                                                 |                               |
| 武晨雨     | 2503408053                                                        |                               |
| 华本源     | —                                                                 |                               |
| 魏佳琪     | [Weijiaqi2503408055](https://github.com/Weijiaqi2503408055)       |                               |
| 陆伊琳     | evelyn610520                                                      |                               |
| 于溪语     | [Ruirui-Sketch](https://github.com/Ruirui-Sketch)                 |                               |
| 赵奕佳     | [qtdmt0427-ship-it](https://github.com/qtdmt0427-ship-it)         |                               |
| 王天岑     | [wangtiancen0927](https://github.com/wangtiancen0927)             |                               |
| 王语嫣     | [wyy21](https://github.com/wyy21)                                 |                               |
| 杨纯淳     | [ychunch](https://github.com/ychunch)                             |                               |
| 邢杜鑫     | [DDDDDD0108](https://github.com/DDDDDD0108)                       |                               |
| 周爱凡     | [TangerineSeas](https://github.com/TangerineSeas)                 |                               |
| 林玮辰     | [lwc-64](https://github.com/lwc-64)                               |                               |
| 李可玥     | [HecateLEE](https://github.com/HecateLEE)                         |                               |
| 王争帅     | —                                                                 |                               |
| 熊梓淇     | Xiong-zi-qi <https://github.com/Xiong-zi-qi/->                    |                               |
| 嘎松卓玛    | —                                                                 |                               |
| 贵桑德吉    | [gsdj18](https://github.com/gsdj18)                               |                               |
| 张力文     | [alexwen111](https://github.com/alexwen111)                       |                               |
| 王涛      | [wt192349](https://github.com/wt192349)                           |                               |
| 俞楷锋     | —                                                                 |                               |
| 戴欣阳     | —                                                                 |                               |
