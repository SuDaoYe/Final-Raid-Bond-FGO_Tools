# 命令与 JSON 输入

以下命令在技能目录中执行。项目源码目录也可直接执行这些脚本。输出是 UTF-8 JSON，出错返回非零退出码。把 `-` 作为文件名可从标准输入读 JSON。

| 命令 | 查找内容 |
| --- | --- |
| `node scripts/fgo.cjs servants CN 埃列什基伽勒` | 按名称或图鉴编号找从者 |
| `node scripts/fgo.cjs ces CN 迦勒底之人` | 礼装编号、加成百分比、目标特性和活动限制 |
| `node scripts/fgo.cjs quests CN 大蛇` | 阶段 ID、AP、基础羁绊和冠位位 |
| `node scripts/fgo.cjs traits CN 混沌` | 特性名称和 ID |
| `node scripts/fgo.cjs search search.json` | 求值从者条件表达式 |
| `node scripts/fgo.cjs plan roster.json` | 优化一套队伍 |
| `node scripts/fgo.cjs compare roster.json` | 对同一根柱子的 α 至 ζ 独立规划 |

查找命令省略关键词会列前 25 项，输出包含总数。可用 `CN` 或 `JP`。从者名支持图鉴编号、常用简称、跳字、轻微错字及「弓阶提亚马特」形式的职阶前缀。

## 配队

可以直接使用网页导出的同结构 JSON。手工写输入时，`rows` 只列自己的从者，`cards` 只列自有羁绊礼装。比赛示例使用一名打手和一名辅助锁定前排，第三个前排为助战。

~~~json
{
  "region": "CN",
  "quest": 4000806,
  "cost": 114,
  "minutes": 30,
  "seconds": 85,
  "tea": 10,
  "rows": [
    {"id": 206, "position": "front", "grand": true},
    {"id": 215, "position": "front"},
    {"id": 196, "room": 120000},
    {"id": 159},
    {"id": 25}
  ],
  "cards": [910, 2209, 2437, 2509],
  "support": "front",
  "supportPrimary": 910,
  "supportMlb": true
}
~~~

- `quest` 取 `quests` 输出的 ID，读取基础羁绊、AP、活动 ID 与冠位开关。自定义关卡省略 `quest` 或设为 `0`，并提供 `base`、`ap`。可在已知关卡输入中覆写这些值。`cost` 为自有队伍 COST 上限。
- `runs` 是计划局数上限。只填 `minutes` 或 `apBudget` 时，按预算推算可刷局数。`seconds` 默认为 85，`tea` 默认为 0，`teaMultiplier` 默认为 2。`compare` 用 `pace` 中以关卡 ID 为键的秒数覆盖全局 `seconds`。
- `position` 可填 `front`、`back`、`auto` 或 `off`，默认 `auto`。`room` 是离目标剩余点数，省略按不限。`maxBond:true` 表示已绊 15，通常给队友 +25%，自身有效收益为 0。
- 玛修（No.1）的 `form` 可用 `base`、`base-early`、`base-initial`、`ortenaus`、`ortenaus-upgraded` 或 `paladin`。终章幻想树追忆战覆盖为圣骑士（16 COST）。`journey:false` 表示「占星的旅途」尚未解锁。默认已解锁，有关卡条件时给己方全队 +20%。输出含实际 `form`、`formName` 和 `teamBondPercent`。
- 冠位关卡给锁定上场的成员设置 `grand:true` 后，可以同时带普通礼装、奖励礼装和自己的专属绊礼装。`lockedCe` 锁普通礼装，填 `-1` 表示自定义战斗礼装，`combatCost` 默认为 12。`lockedGrandCe` 锁奖励礼装，`0` 自动分配，`-2` 留空。两格都可放羁绊加成礼装，只有普通位计 COST。`bondCe` 填专属绊礼装的图鉴 ID，可从 `servants` 结果的 `bondGear` 查看。输出的三个位置依次为 `ce`、`grandCe`、`bondCe`。
- `goal` 为主刷从者的图鉴编号，默认最大化全队。`support` 可填 `front`、`back` 或 `none`，默认无助战。`supportPrimary` 和 `supportSecondary` 填普通位及奖励位的礼装 ID，奖励位需 `supportGrand:true` 和冠位关。助战还有专属绊礼装时，填写 `supportServant` 和 `supportBondCe`。`supportMlb` 与 `supportMlb2` 默认满破。`unmlb` 列出自有的未满破礼装 ID。
- `rate`、`aura`、`rateCap` 与每行 `bonus` 使用千分比，`200` 等于 `+20%`。`flat` 是额外固定点数。默认前排规则为前排 +20%，助战在前排时全队额外 +4%，可设 `frontBonus:false` 切换。
- `searchLimit` 默认为每种编成规模 500 套礼装组合。结果只有在 `complete:true` 时才能称为当前约束下的最优方案。比较时 `secondsSource` 显示耗时来自档位独立输入、当前设置或默认值。

## 从者检索

`term`、`job`、`rarity`、`attribute` 可在表达式外额外筛选。表达式子组可递归嵌套，每组用 `and` 或 `or`。

~~~json
{
  "region": "CN",
  "expression": {
    "op": "and",
    "rules": [
      {"kind": "preset", "value": "chaoticSeven"},
      {"kind": "trait", "value": 2780},
      {"op": "or", "rules": [
        {"kind": "trait", "value": 203},
        {"kind": "trait", "value": 304}
      ]}
    ]
  }
}
~~~

`kind` 支持 `trait`、`preset`、`ce`、`class`、`attribute`、`rarity`、`npMode`、`npCard`。`preset: chaoticSeven` 将「混沌且七骑士」作为一个条件。`ce` 的值为羁绊礼装图鉴 ID。`class` 例如 `caster`，`attribute` 可用 `sky`、`earth`、`human`、`star`、`beast`。`npMode` 可用 `aoe`、`single`、`support`。`npCard` 的 `1/2/3` 分别代表蓝／红／绿。`limit` 默认 25，输出的 `total` 是截断前的数量。

加上 `"includeNear": true` 可让 `near.results` 列出只差一项的候选。每项的 `missing` 给出缺少的条件，未命中的「或」组作为一个备选条件列出。`nearMaxMissing` 可提高缺项上限，填 `0` 列出全部未命中候选。
