# fitnessray

superray building

Raymond 的训练计划、体态练习和训练记录。

## 文件

- [goldring-workout.md](goldring-workout.md)：UofT Goldring Centre 训练流程 v3（每周 3 次，A/B 两天轮流），包括练前血糖检查、热身、主训练、进阶规则、每天在家的体态练习、提醒和训练记录表。
- [app/](app/index.html)：手机上用的训练 App（纯静态网页，不用安装）。
  - 每个动作都有循环动画，标出发力部位和节奏（如“慢慢坐下 2 秒”）
  - 训练模式：练前血糖判断 → 热身计时 → 每组记次数和重量 → 组间休息倒计时（响铃 + 震动）→ 中途看 Libre → 收尾 → 练完提醒吃蛋白质
  - 右上角一直有“不舒服”按钮，按 v2 的低血糖流程走
  - 首页每天告诉你该做什么；漏练、第二天感觉、蛋白质倒计时、打甘精前看 Libre 都会主动提示
  - 5 分钟体态跟练（自动计时、打卡）
  - 根据上次的次数自动建议加多少重量
  - 生成手机日历提醒（Google 日历按钮 / .ics 文件）

### 本地打开 App

```
cd app && python3 -m http.server 8000
```

然后在浏览器打开 `http://localhost:8000`。记录保存在浏览器里。

## 相关

- 血糖数据和日志在单独的私有仓库 `hukairui228/libre-glucose`，这里不放。
