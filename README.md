# 终章柱子战羁绊计算_羁绊加成从者选择器_FGO_Tools

双击 [Open FGO Tools.cmd](Open%20FGO%20Tools.cmd)，或用 Edge、Chrome 打开 [index.html](index.html)。三个工具可读取随附数据离线运行。在线项目和「读取 Atlas」需要联网。编队设置分国服和日服保存在当前浏览器中。

## 柱子战羁绊

1. 选择柱子和难度。内置终章八根柱子的 α 至 ζ 共 48 个阶段。关卡会带出每局 AP、基础羁绊和冠位编成开关。遇到新活动可以选择自定义关卡。
2. 填写自己的从者、礼装、助战、COST、茶壶数量和剩余时间。锁定打手或辅助的前排位置，并在「设置锁定从者的礼装」里保留输出礼装。所需的位置和 COST 都会参与求解。
3. 选择全队有效羁绊或一名主刷从者。每名从者可填当前瓶颈前的剩余点数。留空按无上限计算，填 0 则计为无有效收益。已绊 15 的成员可单独勾选以计入队伍加成。
4. 「计算羁绊」给出前后排、礼装、茶壶局数、消耗及羁绊。「对照同柱六档」对每个难度独立求解。为不同难度填写实际周回时间，便于判断哪一档的羁绊效率更高。
5. 在推荐编队里锁定、解锁或排除一名从者，自动重算。展开「收益明细」查看每张生效礼装、站位、含茶壶总量与溢出。锁定后可直接换礼装。可撤销最近一次快捷调整或载入，手动编辑配置后撤销失效。
6. 点击「保存方案」记录当前配置与结果，每个数据服最多保存五条。改队后展开「方案对比」查看差额。关卡、基础羁绊、目标、实际局数、茶壶用量与倍率相同时显示目标差值。载入会恢复整套配置并按当前数据重新计算。

配队册与结果内编辑的交互参考了 [Harumonia](https://fgo-bond.harumonia.moe/zh/) 和 [FGO 羁绊加成礼装计算器](https://fgo-bce-calc.lolicon.app/#team)。

冠位关卡中，在锁定的从者上勾选「冠位」，再展开「设置锁定从者的礼装」。**普通位和奖励位各可带一张羁绊加成礼装**，可以手选，也可交给优化器。普通位计入 COST，奖励位和专属绊礼装位免 COST。第三格可选该从者的专属绊礼装。冠位助战也显示三格。

玛修可按主线进度选择通常灵基、奥特瑙斯、改建型或圣骑士。终章幻想树追忆战在编入玛修时指定圣骑士（16 COST），其余关卡采用玩家所选形态。勾选「已解锁占星的旅途」后，符合场地条件的关卡由自有玛修给全队增加 20% 羁绊。绊 15 的 25% 仍用「绊 15」开关单独计入。头像浮窗和伤害页也支持查看圣剑装填状态。

单次求解使用一套固定队伍。全局最优以当前从者池、礼装池、关卡参数和锁定位为约束。每种编成规模最多搜索 500 种礼装组合，达到上限时页面会标明结果。自有礼装池按每个礼装编号一份处理。特殊活动的个人羁绊加成可填到从者一栏，全队加成可填到关卡设置。跨柱子轮刷、自动换人、梦火和多队轮换可用 [FGO 羁绊规划器](https://github.com/Gulzar2000/fgo-bond-planner/releases/latest)。

## 多条件从者检索

「套用混沌七骑士示例」会查找 `混沌 AND 七骑士 AND 持有灵衣 AND (星 OR 恶)`。当前国服快照命中 12 骑，包括埃列什基伽勒、女王梅芙、燕青和清姬。七骑士指剑、弓、枪、骑、术、杀、狂，星指副属性。灵衣条件指从者在所选服务器资料中有灵衣，账号的灵衣持有情况由玩家自行确认。

条件下拉按羁绊礼装、羁绊加成特性、职阶／星级／副属性、宝具、阵营／性别、通用特性等分类，可以输入名称或编号缩小候选项。选中「迦勒底之人」「异星之神」等礼装后，条件按游戏数据判断从者是否受益。若有活动限制，预览会标明。

组内和组间均可选「且」或「或」。例如用组间「或」查找「(混沌且七骑士) 或 (星且持有灵衣)」。顶部的名称、职阶、星级和副属性始终作为额外条件。结果可直接加入羁绊编队池或选为伤害打手。

「混沌且七骑士」可以作为一项复合条件直接加入。命中名单下方的「反选候选」默认显示只差一项的从者，也可切换为全部未命中。比如在示例中搜索弓阶提亚马特，会显示「缺灵衣」。从者行会显示已满足的条件、还能享受的羁绊礼装加成，以及可展开的图鉴特性。直接按名字搜索也会显示这些加成和特性。

名称框支持常用简称、跳字、轻微错字和图鉴编号。简称来自 BBchannel，并补充了在 Mooncell 核对的重定向，比如「妖精王」「术呆」「水提妈」。输入「弓阶提亚马特」也可限定职阶。下拉框显示职阶和编号，可点击或用方向键和回车选中。网页使用打包的本地词表。[Mooncell](https://fgo.wiki/)

展开「常用搜索组合」可以命名并保存当前条件，在同一浏览器内随时应用。国服和日服各自保存组合及上次的筛选状态。刷新时会恢复名称、从者选中状态、条件组与反选范围。

## 图标

右键或点击从者头像可查看主动技能和宝具。技能列出当前服的 Lv.10 效果，常规效果以图标、数值和回合数表示，条件触发等特殊效果附有文字。宝具包含倍率或辅助效果、其他版本，以及该从者的 Mooncell 图鉴入口。Mooncell 尚无对应图鉴时，入口会打开搜索。

从者检索、编队、礼装池和伤害页显示离线头像或礼装图标。图标主要来自 BBchannel，缺项使用 Atlas Academy。生成资料时按从者内部编号匹配同一名从者，共收录 477 个从者图标与 67 个羁绊礼装图标。更新目录后可用 `python scripts/sync-icons.py --bbchannel "BBchannel 的安装目录"` 补图。游戏图标归相应权利人所有。

## 让 Agent 给配队建议

使用 [离线 Skill 包](fgo-bond-planner.zip)。Codex 加载 `$fgo-bond-planner` 后，可直接说「帮我算大蛇 α，锁阿喀琉斯、斯卡哈·斯卡蒂，剩 30 分钟，比较 α 到 ζ」。也可以在网页点「导出给 Agent」，将生成的 JSON 和你的新要求一起交给 Agent。

Skill 与网页共用本地算法，运行 CLI 只需要 Node.js。解压后可装到 Codex 的技能目录，也可让能执行命令的其他 Agent 读取 `SKILL.md` 后使用随包 CLI。[命令与输入说明](fgo-bond-planner/references/commands.md)

## 关卡伤害

内置柱子战、决断战和部分冬木自由关卡。其他关卡可输入 Atlas 关卡 ID 和进度，或编辑自定义敌方的 HP、职阶、副属性和特性。Atlas 国服阶段有时只有关卡信息和羁绊数据，此时页面会标注同编号、同进度的日服敌方参考。

选择打手、实际宝具版本、宝具等级、ATK，以及实际生效的技能、礼装和活动加成。计算器按敌人的职阶、副属性、特性和 200 档伤害乱数，给出最低、标准、最高和击杀概率。复合伤害宝具、特殊护盾、破血条和敌方脚本请在 Chaldea 的 Laplace 中核对。打开 Chaldea 首页后进入「Laplace」，选择关卡、配置队伍，再按回合点技能与出卡。 [Laplace 中文说明](https://docs.chaldea.center/zh/laplace/)

## 项目和数据源

| 项目 | 用途 | 入口 |
| --- | --- | --- |
| Gulzar2000/fgo-bond-planner | 账号羁绊进度、预算、梦火和轮换 | [源码](https://github.com/Gulzar2000/fgo-bond-planner) · [Windows / Android](https://github.com/Gulzar2000/fgo-bond-planner/releases/latest) |
| xtshen777/fgo-bond | 日服羁绊礼装和补位 | [源码](https://github.com/xtshen777/fgo-bond) · [网页](https://xtshen777.github.io/fgo-bond/) |
| chaldea-center/chaldea | 从者图鉴、养成与 Laplace 多回合模拟 | [源码](https://github.com/chaldea-center/chaldea) · [网页](https://chaldea.center/) |
| atlasacademy/fgo-game-data-api 与 atlasacademy/apps | 从者、礼装和分服关卡数据 | [API 源码](https://github.com/atlasacademy/fgo-game-data-api) · [数据库源码](https://github.com/atlasacademy/apps) · [在线数据库](https://apps.atlasacademy.io/db/) |
| chaldea-center/chaldea-data | 本地中文特性映射 | [源码与数据](https://github.com/chaldea-center/chaldea-data) |
| gakiloroth/gakiloroth.github.io | 英文三回合模拟和自定义关卡 | [源码](https://github.com/gakiloroth/gakiloroth.github.io) · [网页](https://gakiloroth.github.io/) |
| maketakunai/maketakunai.github.io | 单宝具伤害工具 | [源码](https://github.com/maketakunai/maketakunai.github.io) · [网页](https://maketakunai.github.io/) |
| cpro/fgo-servant-tag-search | 日文从者标签检索 | [源码](https://github.com/cpro/fgo-servant-tag-search) · [网页](https://fgoservanttagsearch.cpro.jp/) |

本地数据使用 Atlas Academy 的分服导出和 Chaldea Data 的特性译名。伤害公式参考 [Atlas Academy 战斗公式](https://apps.atlasacademy.io/fgo-docs/deeper/battle/damage.html)。羁绊前后排、绊 15 和冠位礼装位规则对照 [FGO 羁绊规划器实现](https://github.com/Gulzar2000/fgo-bond-planner/blob/main/engine.js)。

需要刷新数据时，在此目录运行 `python scripts/update-data.py`。脚本使用 Python 3 和 curl，更新从者目录以及技能和宝具资料。用 `python scripts/servant_details.py --sync-icons` 补齐技能效果图标，用 `python scripts/servant_details.py --sync-mooncell` 刷新 Mooncell 图鉴链接。刷新浏览器后读取新版本。用 `python scripts/package-agent.py` 重建离线 Skill ZIP。项目及网站链接也收录于应用的「项目与网站」页。
