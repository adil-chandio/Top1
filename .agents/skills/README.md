# .agents/skills - agent skill packages

Instruction/tool packages for AI coding agents (SKILL.md bundles). Not website features.
Source: github.com/alchaincyf (huashu-skill ecosystem). Catalog: `catalog.json`. Details: `UPSTREAM.md`.

## custom (Top1)
- **monarch-research-agent** - End-to-end YouTube market scan (`60/30/10`), evergreen transcript forensics, `168x94` A/B packaging, `30s` Short / `7-min` (`420s`) documentary script engineering, `100%` live peer-reviewed NLI verification, and Drive brief delivery (`MONARCH-RESEARCH-AGENT.md` + `sovereign/skills/`)

## bundled (22)
- **huashu-slides** - 从一句话到成品 PPTX：内容结构化→设计选型→AI 插画→组装，18 种设计风格
- **huashu-data-pro** - Excel 原始数据到专业分析报告：5 种报告风格库，交互式 HTML + PDF
- **huashu-douyin-script** - 抖音爆款脚本：竞品视频下载→AI 7 维分析→公式提炼→脚本+分镜
- **huashu-design-philosophy** - 设计哲学顾问（轻量版）：20 种设计哲学推荐 3 个方向 + AI 提示词。⚠️ 与独立仓库 huashu-design 同名不同物，同时安装时本目录需重命名
- **huashu-proofreading** - 三遍审校降 AI 味：内容→6 大类 AI 腔改写→节奏打磨
- **huashu-material-search** - 个人素材库搜索：从真实记录中检索经历和案例，给内容加人味
- **huashu-article-edit** - 标准化文章编辑：先列修改项确认范围，增量保存，变更有记录
- **huashu-article-to-x** - 长文转社交媒体：3000-5000 字浓缩成 200-500 字，3 种开头风格
- **huashu-topic-gen** - 选题生成：3-4 个方案，含标题、大纲、优劣分析和工作量评估
- **huashu-research** - 结构化调研：每搜一轮存一轮，不怕会话截断丢成果
- **huashu-info-search** - 信息搜索与知识管理：多渠道交叉验证，自动存知识库
- **huashu-video-check** - 视频封标检查：MrBeast 策略，5 种强对比标题公式 + 封面与承接检查
- **huashu-video-outline** - 视频大纲：2-3 个方案对比，含标题、封面建议、时长预估
- **huashu-script-polish** - 脚本口语化：去书面腔，短句化，标注停顿重音
- **huashu-wechat-image** - 公众号配图：封面（2.35:1）/插图/信息图，AI 生成与 HTML 渲染双路径
- **huashu-xhs-image** - 小红书配图：先出设计提案再生成，中文渲染验证 + 设计评分
- **huashu-image-upload** - 通用配图上传：生成→图床→Markdown 链接一条龙
- **huashu-md-to-pdf** - Markdown 转苹果风专业 PDF：书籍级排版、自动封面目录
- **huashu-speech-coach** - 演讲教练：Patrick Winston「How to Speak」方法论
- **huashu-agent-swarm** - 蜂群模式：多 Agent 并行协作，无 master，纯 git 自组织
- **huashu-prompt-save** - Prompt 分类保存：5 大分类自动归档 + 索引
- **huashu-skill-updater** - 花叔系 skill 更新检查：扫描已装 skill 对比远程仓库最新 commit，报告落后项；含 .huashu-skill-meta.json 元数据约定与每月 cron 方案

## Flagship (deep single-domain toolkits) (25)
- **huashu-design** - HTML 原生设计系统：高保真原型/幻灯片/动画/可视化，20 种设计哲学 + 5 维专家评审 + MP4 导出
- **huashu-mac-use** - 让 agent 操控 Mac 上没有 API 的原生 app：探测选层（CDP / AX / 坐标 / 像素）、读后台写过闸不打扰用户、每步回读与取证、收工回流进档案；含 Swif
- **huashu-gpt-image** - GPT-image 的 prompt 工程方法论：真实参考名替代形容词，含单图 playbook、批量网格生成、失败模式树
- **huashu-icon-set** - 端到端为项目生成风格统一的图标集：4×4 网格批量生成 + 逐个精度兜底 + 智能抠图（豆包环境专用，依赖内置 image_gen）
- **huashu-slide-doubao** - 豆包环境专用视觉物料生产：slides + 公众号封面 + 视频封面，走内置 image_gen 零 API 费用
- **huashu-slide-codex** - Codex 环境专用视觉物料生产：slides + 公众号封面 + 视频封面，走 Codex 内置 image_gen
- **huashu-excel** - 数据分析全流程：体检脏表→清洗→定口径→算指标→对账→报告，依赖仅 openpyxl
- **huashu-md-html** - md 流水线：万物（PDF/DOCX/EPUB/网页/音频）转干净 md，md 加工成出版级 HTML/DOCX，四套反 AI slop 主题
- **seedance-skill** - 白模驱动的 AI 视频工作台：白模参考视频与提示词出自同一份 scene.json，渲染前做几何体检
- **tramstop-skill** - 电车站.skill：证据驱动的去 AI 味，四层 AI 味模型 + 真实素材注入，来自四版本盲测实验
- **dukou** - 渡口：公众号文章一键渡到 X Articles / B站专栏，Chrome 插件 + 本地桥 + skill
- **x-mentor-skill** - X 导师：蒸馏 6 位顶级 X 创作者方法论 + 开源算法数据，完整的选题-写作-增长手册
- **huashu-weread** - 微信读书高阶顾问：书架+笔记交叉分析，个性化荐书/阶梯书单/笔记提炼/年度阅读复盘
- **nuwa-skill** - 女娲：蒸馏任何人的思维方式——心智模型、决策启发式、表达 DNA，产出可运行的人物 skill
- **darwin-skill** - 达尔文：让 skill 无限进化——评估→改进→测试→保留或回滚，全程 git 留痕
- **freud-skill** - 弗洛伊德：给 AI 做心理分析，基于 Anthropic 可解释性研究，诊断 prompt/skill 的身份冲突并重写
- **skills-guide** - source link only (no license) - Claude Code Skills 完整指南：理解、查找和创建 skills
- **huashu-report** - 机构级研究报告与学术论文：六种报告原型 + 结构骨架 + 图表模式库 + 可复用生产流水线，规范提炼自 2026 年 42 份顶级机构报告实测
- **huashu-art-motion** - 艺术与解说动画：35种艺术风格、9种解说动画语法，拆解复刻、口播驱动整片，用代码让画动起来
- **huashu-flash** - 闪电.skill：照Anthropic两周把claude.ai提速3倍的方法给网站或App提速，先量基线、再证指标、逐步优化，用棘轮锁住只许变好
- **mcstomach** - 麦门胃：读麦当劳历史订单，带证据提炼口味规则，确认后生成可携带的个人「胃」
- **huashu-motion** - 让你的agent一键直出商业级产品宣传片：会作曲，能指着画面改。Commercial-grade launch films by your coding agent — point
- **huashu-cad** - 用自然语言出可编辑CAD：户型与平面布置（DXF）、齿轮减速器关节模组等机械装配（STEP），自动校验干涉与啮合，出交互爆炸图、运转视频和装配工程图。Agent skill.
- **huashu-selfie-sticker** - source link only (no license) - 一张自拍做一整套透明底动态表情包的 agent skill
- **huashu-douyin-kit** - 抖音百宝箱：基于抖音开放CLI，照妖镜、丢链接拆爆款、对标账号分析、关键词热点、作品复盘、发布到投稿前、AI分身

## Persona (thinking-lens frameworks) (14)
- **zhangxuefeng-skill** - 张雪峰的认知操作系统：高考志愿/考研/职业规划
- **steve-jobs-skill** - 乔布斯的认知操作系统：产品判断、砍需求、品味
- **elon-musk-skill** - 马斯克的认知操作系统：第一性原理、成本结构、激进迭代
- **munger-skill** - 查理·芒格的认知操作系统：逆向思考、认知偏误、投资决策
- **karpathy-skill** - Andrej Karpathy 的认知操作系统：AI 技术可靠性、学习方法、行业判断
- **trump-skill** - 特朗普的思维操作系统：谈判、权力、传播
- **feynman-skill** - 费曼的认知操作系统：真懂 vs 记住名词、货物崇拜检测
- **naval-skill** - Naval Ravikant 的认知操作系统：杠杆、特定知识、财富路径
- **sun-yuchen-perspective** - source link only (no license) - 孙宇晨的注意力收割操作系统：注意力经济、营销、危机公关
- **zhang-yiming-skill** - 张一鸣的认知操作系统：产品、组织、全球化、延迟满足
- **taleb-skill** - 塔勒布的认知操作系统：尾部风险、反脆弱、质疑主流叙事
- **mrbeast-skill** - MrBeast 的内容创造操作系统：视频标题/封面/钩子/留存
- **paul-graham-skill** - Paul Graham 的认知操作系统：创业、写作、做用户真正要的东西
- **ilya-sutskever-skill** - Ilya Sutskever 的认知操作系统：深度学习直觉、Scaling、AI 本质
