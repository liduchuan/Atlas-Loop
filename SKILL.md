---
name: atlas-loop
description: 将任何陌生主题——学科、思维模型、手艺、书籍、历史事件、商业模式、软件工具或本地项目资料——拆解为独立离线的交互式 HTML 学习地图（Atlas Loop）。地图深度按学习者上次的体感反馈自动调整（2–6 阶），支持从全景到细节的逐层钻取，每个节点都带「↳」追问与递归子图提示。Use when the user asks for an interactive learning map, concept map, 学习地图 or 知识地图 to learn or break down a topic, or wants to drill into a node of an existing Atlas Loop map.
---

# Atlas Loop

把值得学习的主题转化为单文件、零 CDN 的交互式 HTML 地图：**全局认知结构** + **可钻取的内部细节** + **可核对的依据** + **逐节点 `↳` 追问提示**。地图画多深不取决于主题，取决于**读者已经走到哪一阶**——讲浅了浪费时间，讲深了跨度太大读不下去。

读者不一定是程序员：厨师、学生、投资人、设计师都会用。行文、例子与锚点都要贴合主题本身的语境，不默认读者懂代码。

## 1. 语言与范围

1. **输出语言**：用户明确指定的语言优先；否则使用用户提问与目标材料共同的主导语言。两者冲突或无法判断时，先问用户。专有名词、命令、原始文件名保持原样。
2. **主题不受限**：科学概念、手艺、历史、书籍、论文、软件工作流、系统架构、本地项目资料都可以。
3. **只画领域本身**：聚焦领域概念、机制与一手资料。分析本地项目时，可以把提交历史当作「演化机制」的证据，但不要把工作区的临时状态（未提交改动、当前分支、文件脏状态）写进图里。
4. **层级**：
   - **L0 概览**（无 `drillDownTarget`）：只画理解该主题必需的主干。`入口 → 核心机制 → 分支/权衡 → 基础/背景 → 结果` 是参考骨架，不是必须填满的清单。被略去的范围如实写进 `meta.uncoveredScopes`。
   - **L1+ 子图**（指定了 `drillDownTarget`）：以该节点为根，拆解其内部状态、边界情况与演化机理。设置 `meta.level`（1、2…）与 `meta.parentMapHtml`（如已知），页头会出现返回父图的链接。

## 2. 先读学习者档案，再定深度

**深度 = 主干认知阶梯必须连出的推进阶数**（从入口到最高洞察的最长推进边数；分支与反馈回路不算）。节点数不是难度：二十张互不相干的卡片仍是 2 阶；五个层层推进直抵机理的节点可以是 5 阶。

需要填写的字段：
- `meta.depth`（必填）：2–6 的整数。
- `meta.depthReason`（必填）：一句话说明凭什么选这个阶数。
- `meta.audience`：一句话说明这张图假设读者已经会什么，会显示在页头。

### 2.1 读取档案

档案位于 `~/.atlas-loop/profile.json`（可用环境变量 `ATLAS_LOOP_HOME` 改到别的目录；沙箱里写不了主目录时就这样做）。动笔前：

```bash
node <skill_dir>/scripts/profile.mjs list
node <skill_dir>/scripts/profile.mjs read --domain "餐饮/厨师/粤菜" --model "<当前模型>"
```

- **按输出定深度**：输出「建议知识深度 D 阶」就把 `meta.depth` 设为 `D`；输出「没有记录」就从 **3 阶**起步，并在 `depthReason` 里写明是首次。
- **以旧带新**：`read` 返回 `knownConcepts` 或关联地图时，在 `meta.audience` 中承接读者学过的概念，用类比或对比迁移，不重复铺垫。
- **模型名**：`--model` 填你自己的模型名，每次写法保持一致；脚本会做归一化（大小写、空格、括注档位、日期后缀），`list` 能看到档案里已有的模型名。换了模型，档案会分开统计；当前模型没有记录时回退到全部记录。

### 2.2 推断领域 key（`领域/职业/细分`）

key 的作用是**让同一项本事的观测持续累积**，不是精确描述这张图。

1. **末段必须是公认的分支名**：能在招聘网站、课程目录或图书馆书架上找到（`粤菜`、`Raft`、`期权`）。不要为当前这张图临时拼一个名字。
2. **绝不用项目名、产品名、书名、文件名或图的标题当细分**：讲《思考，快与慢》的 key 是 `心理学/认知心理学/行为决策`，不是 `…/思考快与慢`。
3. **宁粗勿细**：拿不准就少写一层（`餐饮` 或 `餐饮/厨师`）。
4. **先复用**：`list` 或 `read` 返回的 `similarKeys` 里已有同义领域时，必须复用，不另起名字。
5. 检验：同一领域的**下一张**图会得到同一个 key 吗？不会，就是切得太细。
6. 主动推断，**不要为此发问**；交付时把推断的 key 写出来，用户觉得不对会纠正。

### 2.3 把阶梯落到图上

1. **每一阶都要有真实的递进**：推进边表达「基于 A 的积累/机理，推出或跃迁到 B」，不是「A 之后顺便说 B」。凑不出就下调 `meta.depth`。
2. **每个节点都要有存在的理由**：删掉它读者就跨不过这一阶，才值得画。5 个节点能讲清就不画 12 个。
3. **深图压缩已知基础**：`depth >= 5` 时把入门内容收进 `meta.audience`，把有限的阶数全部用于更深的机理、权衡、质变临界点或第一性原理。
4. **如实表达反馈回路**：真实的循环反馈用 `"kind": "feedback"` 标注，不要为了通过 DAG 校验而拆断回路；反馈边不计入阶数。
5. **不注水**：`whyItMatters`、`keyFactors`、`mechanismsAndEffects`、`watchouts`、`anchors` 都可选，只在确有内容时填写。
6. **控制宽度**：顶层节点超过 20 个时，把内部细节收进 `detailGraph` 或留给 L1+ 子图。
7. **子图单独评估**：L1+ 的深度只看被钻取的节点和同一份档案，与父图深度无关。
8. **用户要求优先**：用户明确要更详细或更精简时照做，并在 `depthReason` 中注明。

## 3. 研究并编写 `AtlasGraphData` JSON

字段规则与校验规则都在 [`references/schema.md`](references/schema.md)，编写前先读。

1. **每个论断都要有依据**：
   - 先看一手证据：有本地资料就读实际文件，否则查权威文档、原著或领域原理。
   - 证据充分的节点标 `"confidence": "verified"`；无法完全确认的标 `"unverified"`，写 `unverifiedReason`，并汇总到 `meta.unverifiedNotes`。绝不编造引用、页码、行号或 URL。
   - `anchors` 只挑贴合主题的类型：`snippet`（公式、配方、清单、命令、代码）、`source`（书籍章节、论文、本地文件位置如 `src/app.ts:42`）、`link`（参考网址）。代码片段写上 `language`，公式与清单不写。
2. **按深度设计清晰度**：
   - 用 `streams` 和有序的 `learningOrder` 组织脉络；浅图（`depth <= 2`）只需一条脉络。
   - 复杂节点的内部步骤放进 `detailGraph`（同一阶内部再展开一层，不是把顶层阶数塞进去）。没有真实内部步骤的节点不加。
3. **连线文案要短**：每条边都要有 `label`，说明推进关系、反馈机制或分支条件；一般十来字以内，过长会压到旁边的卡片。
4. **高信噪比的 `↳` 提示（`deepDive`）**：至少给一个节点或脉络加上。
   - `hoverHint`：一句话点明这个节点之下藏着的复杂性或临界点。
   - `askPrompts`：1–2 个锚定具体机制、边界情况、权衡或 `unverified` 项的追问。**绝不写「详细解释 X」这类空话**（构建脚本会拦截）。
   - `subAtlasPrompt`：可直接复制的递归提示，把该节点设为新的 `drillDownTarget`，并以当前 HTML 文件名作为 `parentMapHtml`。
   - `childAtlasUrl`：子图生成后由 `link_child.mjs` 写入；UI 会改为显示「进入子图」。
   - 主干推进到 `meta.depth` 就停，其余复杂度都放进这里。
5. **`meta.generatedByModel`** 填你自己的模型名，与 `--model` 一致。不要为此加配置开关或环境探测。

### UI 模板边界

普通生成只写 JSON，再用现成的 `assets/viewer-shell.html` 构建。除非用户明确要求改模板，否则不得改动 `template/` 下的 UI，也不得在生成后手改 HTML。`meta.uiLabels` 只用于控件翻译。

页面只允许在浏览器中缓存纯浏览状态（`atlas-state:*`、URL query）；**评分与档案绝不写入页面或浏览器存储**，只存在本地档案文件里。

## 4. 构建、校验、归档

中间 JSON 放在系统临时目录（如 `/tmp/atlas-loop-<ts>/`），不要弄脏用户的工作目录。

1. **构建**：
   ```bash
   node <skill_dir>/scripts/build_atlas.mjs --data /tmp/atlas-loop-<ts>/graph-data.json --out <output_html>
   ```
   省略 `--out` 时默认文件名为 `<subject>-atlas.html`（L0）或 `<subject>-sub-<target>-atlas.html`（L1+）。报错必须修复；`warnings` 逐条处理或说明理由。
2. **L1+ 子图回写父图**（父图存在时）：
   ```bash
   node <skill_dir>/scripts/link_child.mjs --parent <parent_html> --child <output_html> --node "<node-id-or-title>"
   ```
   针对整条脉络下钻时把 `--node` 换成 `--stream`。
3. **浏览器校验**：
   ```bash
   node <skill_dir>/scripts/verify_atlas.mjs --html <output_html>
   ```
   - 退出码 `0`：全部通过。重建过父图的话，父图也要校验。
   - 退出码 `1`：地图有问题，必须修复后重跑。
   - 退出码 `2`：运行环境跑不了浏览器（缺依赖、无网络、无浏览器）。不阻塞交付，但交付时写明「浏览器校验未运行」。缺 `playwright-core` 时脚本会自动安装锁定版本（需要网络），设置 `ATLAS_LOOP_NO_INSTALL=1` 可禁止自动安装。
4. **归档**：
   ```bash
   node <skill_dir>/scripts/profile.mjs catalog --domain "<领域key>" --html <output_html>
   ```
   用户想看自己的积累时，可运行 `profile.mjs dashboard` 生成离线总览页；要把父子图打包成 ZIP，运行 `pack_atlas.mjs --entry <root_html>`。
5. **交付并请用户自评**：
   - 删除临时目录。
   - 简要汇报：输出路径、语言与层级、知识深度（N 阶）及 `depthReason`、读者档位、覆盖的脉络、代表性的 `↳` 方向、校验结果，以及 `uncoveredScopes` / `unverifiedNotes`。
   - 可附 **1 个**轻量自检小问题，锚定本图最关键的跃迁或反直觉边界。
   - **最后单独用一句话请用户自评**：写明推断出的领域 key，说明「**这不是给地图打分，而是告诉系统这张图的深度对你合不合适**」，并原样列出五档：
     - **2 分**：有前置概念卡壳，需要退一阶补基础
     - **4 分**：刚好吃透且有收获，当前深度正合适
     - **6 分**：全看懂了，想往底层机理或边界再深挖一阶
     - **8 分**：偏浅，中间铺垫我自己能推出来，下次可跳过基础直接推深
     - **10 分**：已很熟，下次请直奔第一性原理与前沿权衡
   - 五档都是**相对于这张图**的反馈：脚本会按「本图深度 −1 / 0 / +1 / +2 / +3」换算出下张图的目标深度，再和历史记录加权平均。
   - 不要用页面按钮或表单收分。用户回了数字就立刻记录，并告诉他下张图的建议深度：
     ```bash
     node <skill_dir>/scripts/profile.mjs record --domain "<领域key>" \
       --score <2|4|6|8|10> --depth <meta.depth> --model "<当前模型>" --html <output_html>
     ```
   - 用户不回应就算了，不要催；下次同一领域 `read` 会自动接上。

---

修改 `scripts/` 前后都要跑 `npm test`。用户明确要求改模板 UI 时，用 `node <skill_dir>/template/dev-server.mjs` 实时预览，用 `node <skill_dir>/template/build-shell.mjs` 重建 `assets/viewer-shell.html`。
