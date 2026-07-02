"""
赛季内容配置：第一赛季《西游记》
================================
这个文件定义了第一个"界域"（IP赛季容器）的全部游戏内容：
  1. 境界体系（成长线：大境界 → 小境界 → 小境界进度）
  2. 赛季角色（有弱点 + 有目标，带内心独白，让玩家有代入感）
  3. 秘境列表（每个秘境链接到一个真实互动平台，启动阶段选抖音）
  4. 收集物图鉴（角色类 / 道具类 / 场景类 / 事件类 共四类）
  5. 事件网（忠于原著因果链，网状依赖 + 关键道具多入口）

为什么选《西游记》：
  - 公版 IP，没有版权风险；
  - 原著事件因果链非常清晰（如"大闹天宫"导致"五行山下五百年"）；
  - 修炼境界体系天然适配"本源加点"的成长线。
"""

# ============================================================
# 1. 境界体系（成长线）
#    大境界 × 小境界（初期/中期/圆满） × 小境界进度（0~100）
# ============================================================
MAJOR_REALMS = [
    "凡人",      # 起点：拜师学艺之前
    "炼气",      # 菩提祖师门下打杂七年
    "筑基",      # 学得长生之道
    "金丹",      # 七十二变、筋斗云小成
    "元婴",      # 龙宫取宝、地府销名
    "化神",      # 大闹天宫级别的战力
    "大罗金仙",  # 取经功成，斗战胜佛
]
MINOR_REALMS = ["初期", "中期", "圆满"]

# ============================================================
# 2. 赛季角色（目标 + 弱点 + 内心独白）
#    参考《绝命毒师》的角色设计理念：有弱点+有目标才有成长动机。
#    monologues 按大境界索引触发，玩家每次突破大境界都会看到一段新的独白。
# ============================================================
CHARACTER = {
    "id": "sun_wukong",
    "name": "孙悟空",
    "goal": "求得长生不老之道，护送师父西天取经，修成正果。",
    "weakness": "心高气傲、急躁易怒，受不得半点委屈，常因冲动惹下大祸。",
    "monologues": [
        # 凡人
        "俺老孙生于花果山灵石之中，虽逍遥快活，却听闻世人终有一死……不行，俺要去寻个长生不老的法子！",
        # 炼气
        "在菩提祖师门下扫地挑水七年，师兄们都笑俺猴急。俺得沉住气——可俺就是沉不住啊！",
        # 筑基
        "祖师半夜三更传俺长生妙道！只是祖师说俺'性子太躁，日后必闯大祸'……哼，俺才不信。",
        # 金丹
        "七十二般变化、十万八千里筋斗云，俺都学会了！在师兄弟面前变了棵松树，却惹得祖师大怒，把俺赶下山……是俺又逞能了。",
        # 元婴
        "东海龙宫取了金箍棒，地府里勾了生死簿。天庭封俺做'弼马温'？！好个不识货的玉帝——俺这暴脾气又上来了。",
        # 化神
        "齐天大圣的旗号立起来了！蟠桃会没请俺？那俺就自己去！……五行山下五百年，俺终于明白：一身本事，若无一颗定得住的心，终究是场空。",
        # 大罗金仙
        "戴上金箍，护师西行。九九八十一难走完，俺老孙的心，终于比那金箍棒还要定。斗战胜佛？不过是俺战胜了自己。",
    ],
}

# ============================================================
# 3. 秘境（副本）
#    每个秘境对应一个真实互动平台的链接（启动阶段选抖音）。
#    互动数据与游戏属性的相关关系（本平台的具体设定）：
#      产出加成 = 1 + min(点赞数/10000, 1.0)×0.5 + min(评论数/1000, 1.0)×0.3
#                   + min(分享数/500, 1.0)×0.2
#      即互动越热的秘境，结算时本源产出越高，最高 2 倍。
#    demo_interactions 是演示用的互动数据；真实运营时接抖音开放平台 API。
# ============================================================
DUNGEONS = [
    {
        "id": "huaguoshan",
        "name": "花果山福地",
        "desc": "美猴王出世之地。水帘洞前，群猴相迎。",
        "platform": "抖音",
        "link": "https://www.douyin.com/search/西游记花果山",
        "demo_interactions": {"likes": 8500, "comments": 900, "shares": 400},
    },
    {
        "id": "xieyue_sanxing",
        "name": "斜月三星洞",
        "desc": "菩提祖师道场。在此修行可悟长生之道。",
        "platform": "抖音",
        "link": "https://www.douyin.com/search/菩提祖师",
        "demo_interactions": {"likes": 5000, "comments": 400, "shares": 150},
    },
    {
        "id": "donghai_longgong",
        "name": "东海龙宫",
        "desc": "定海神针藏于此处。惊涛之下，宝物无数。",
        "platform": "抖音",
        "link": "https://www.douyin.com/search/东海龙宫金箍棒",
        "demo_interactions": {"likes": 12000, "comments": 1500, "shares": 700},
    },
    {
        "id": "pantao_yuan",
        "name": "蟠桃园",
        "desc": "天庭圣地，仙桃九千年一熟。守园者需定力过人。",
        "platform": "抖音",
        "link": "https://www.douyin.com/search/蟠桃园",
        "demo_interactions": {"likes": 3000, "comments": 200, "shares": 80},
    },
    {
        "id": "wuxingshan",
        "name": "五行山",
        "desc": "如来五指所化。山下五百年，是惩罚，也是修行。",
        "platform": "抖音",
        "link": "https://www.douyin.com/search/五行山",
        "demo_interactions": {"likes": 6800, "comments": 550, "shares": 260},
    },
    {
        "id": "huoyanshan",
        "name": "火焰山",
        "desc": "八百里火焰，寸草不生。须借芭蕉扇方可通行。",
        "platform": "抖音",
        "link": "https://www.douyin.com/search/火焰山芭蕉扇",
        "demo_interactions": {"likes": 9200, "comments": 1100, "shares": 480},
    },
]

# ============================================================
# 4. 收集物图鉴（四类：角色类 / 道具类 / 场景类 / 事件类）
#    收集物只通过界域玩法（开盲盒）产出，不通过事件直接产出。
#    rarity 决定抽中概率和赛季积分价值（见 config.GACHA_RATES）。
# ============================================================
COLLECTIBLES = [
    # ---- 角色类 ----
    {"id": "c_puti",     "type": "角色类", "rarity": "史诗", "name": "菩提祖师", "desc": "斜月三星洞中仙，传授悟空长生之道。"},
    {"id": "c_longwang", "type": "角色类", "rarity": "稀有", "name": "东海龙王敖广", "desc": "东海之主，金箍棒原主人。"},
    {"id": "c_erlang",   "type": "角色类", "rarity": "史诗", "name": "二郎真君", "desc": "听调不听宣，与悟空大战三百回合。"},
    {"id": "c_taibai",   "type": "角色类", "rarity": "普通", "name": "太白金星", "desc": "两次招安悟空的和事佬。"},
    {"id": "c_tudi",     "type": "角色类", "rarity": "普通", "name": "花果山土地", "desc": "看守五行山的本地神仙。"},
    {"id": "c_rulai",    "type": "角色类", "rarity": "传说", "name": "如来佛祖", "desc": "五指化山，压住齐天大圣五百年。"},
    {"id": "c_tieshan",  "type": "角色类", "rarity": "稀有", "name": "铁扇公主", "desc": "芭蕉扇的主人，牛魔王之妻。"},
    # ---- 道具类 ----
    {"id": "i_jingubang", "type": "道具类", "rarity": "传说", "name": "如意金箍棒", "desc": "重一万三千五百斤，大闹天宫的凭仗。"},
    {"id": "i_xiandao",   "type": "道具类", "rarity": "稀有", "name": "九千年蟠桃", "desc": "食之与天地齐寿。"},
    {"id": "i_jindan",    "type": "道具类", "rarity": "史诗", "name": "九转金丹", "desc": "太上老君炼制，悟空当豆子吃了。"},
    {"id": "i_pijiu",     "type": "道具类", "rarity": "普通", "name": "御酒", "desc": "蟠桃会上的琼浆玉液。"},
    {"id": "i_suxiu",     "type": "道具类", "rarity": "普通", "name": "锁子黄金甲", "desc": "龙宫所得的披挂。"},
    {"id": "i_bajiao",    "type": "道具类", "rarity": "史诗", "name": "芭蕉扇", "desc": "一扇熄火，二扇生风，三扇下雨。"},
    {"id": "i_jinlan",    "type": "道具类", "rarity": "稀有", "name": "紧箍儿", "desc": "如来所赐，观音所传，唐僧所用。"},
    # ---- 场景类 ----
    {"id": "s_shuilian", "type": "场景类", "rarity": "稀有", "name": "水帘洞", "desc": "花果山福地，水帘洞洞天。"},
    {"id": "s_lingtai",  "type": "场景类", "rarity": "史诗", "name": "灵台方寸山", "desc": "菩提祖师修行之所。"},
    {"id": "s_nantian",  "type": "场景类", "rarity": "稀有", "name": "南天门", "desc": "天庭正门，悟空曾两次打进打出。"},
    {"id": "s_bajua",    "type": "场景类", "rarity": "普通", "name": "八卦炉", "desc": "太上老君炼丹炉，炼出了火眼金睛。"},
    {"id": "s_leiyin",   "type": "场景类", "rarity": "传说", "name": "大雷音寺", "desc": "西天灵山，取经终点。"},
    # ---- 事件类 ----
    {"id": "e_shibei",   "type": "事件类", "rarity": "普通", "name": "石猴出世·纪念碑文", "desc": "记录灵石迸裂、石猴出世的碑文拓片。"},
    {"id": "e_datian",   "type": "事件类", "rarity": "传说", "name": "大闹天宫·战报", "desc": "十万天兵天将围剿花果山的天庭战报。"},
    {"id": "e_wuzhi",    "type": "事件类", "rarity": "史诗", "name": "五行山·封印帖", "desc": "唵嘛呢叭咪吽——如来亲手所贴的六字真言。"},
    {"id": "e_quijing",  "type": "事件类", "rarity": "稀有", "name": "取经文牒", "desc": "大唐皇帝亲发的通关文牒。"},
]

# ============================================================
# 5. 事件网（网状依赖，忠于原著）
#    - requires_events：前置事件（因果链严格参照原著）
#    - requires_collectibles：需要持有的收集物（关键道具多入口：
#        既可开盲盒抽到，稀有度高的也能靠重复返还攒本源多抽几次，
#        且每个关键收集物至少有一条忠于原著的获取说明写在 lore 里）
#    - requires_realm：需要达到的大境界（索引对应 MAJOR_REALMS）
#    - 一个事件的完成会同时成为多个后续事件的条件 → 网状而非线性
# ============================================================
EVENTS = [
    {
        "id": "ev_chushi",
        "name": "石猴出世",
        "desc": "东胜神洲花果山顶灵石孕育，一朝迸裂，产一石猴。",
        "lore": "原著第一回：灵根育孕源流出，心性修持大道生。",
        "requires_events": [],
        "requires_collectibles": [],
        "requires_realm": 0,
    },
    {
        "id": "ev_baishi",
        "name": "拜师菩提",
        "desc": "漂洋过海寻仙访道，于斜月三星洞拜菩提祖师为师。",
        "lore": "多入口说明：菩提祖师（收集物）可开盲盒获得；原著路径为悟空亲赴灵台方寸山寻师。",
        "requires_events": ["ev_chushi"],
        "requires_collectibles": ["c_puti"],
        "requires_realm": 1,
    },
    {
        "id": "ev_xuecheng",
        "name": "学成七十二变",
        "desc": "祖师夜半传道，悟空学成七十二变与筋斗云。",
        "lore": "原著第二回：悟彻菩提真妙理，断魔归本合元神。",
        "requires_events": ["ev_baishi"],
        "requires_collectibles": [],
        "requires_realm": 3,
    },
    {
        "id": "ev_longgong",
        "name": "龙宫夺宝",
        "desc": "闯东海龙宫，得定海神针——如意金箍棒。",
        "lore": "多入口：金箍棒可盲盒抽取；原著路径为龙宫秘境结算产出本源后抽取（象征入海取宝）。",
        "requires_events": ["ev_xuecheng"],
        "requires_collectibles": ["c_longwang"],
        "requires_realm": 4,
    },
    {
        "id": "ev_pantao",
        "name": "偷吃蟠桃",
        "desc": "官封齐天大圣，看管蟠桃园，却把九千年蟠桃吃了个精光。",
        "lore": "原著第五回：乱蟠桃大圣偷丹，反天宫诸神捉怪。",
        "requires_events": ["ev_longgong"],
        "requires_collectibles": ["i_xiandao"],
        "requires_realm": 4,
    },
    {
        "id": "ev_datiangong",
        "name": "大闹天宫",
        "desc": "偷丹反宫，独战十万天兵，与二郎神斗法，被擒入八卦炉又炼出火眼金睛。",
        "lore": "网状依赖示例：需要「龙宫夺宝」的金箍棒 + 「偷吃蟠桃」的因果，缺一不可。",
        "requires_events": ["ev_longgong", "ev_pantao"],
        "requires_collectibles": ["i_jingubang", "i_jindan"],
        "requires_realm": 5,
    },
    {
        "id": "ev_wuxingshan",
        "name": "五行山下",
        "desc": "如来五指化山，将大圣压于五行山下五百年。",
        "lore": "原著第七回：八卦炉中逃大圣，五行山下定心猿。",
        "requires_events": ["ev_datiangong"],
        "requires_collectibles": ["c_rulai"],
        "requires_realm": 5,
    },
    {
        "id": "ev_shoutu",
        "name": "拜师唐僧",
        "desc": "五百年后，唐僧揭去封印帖，悟空拜师，踏上取经路。",
        "lore": "网状依赖：封印帖（事件类收集物）同时也是「终章·斗战胜佛」的条件之一。",
        "requires_events": ["ev_wuxingshan"],
        "requires_collectibles": ["e_wuzhi", "e_quijing"],
        "requires_realm": 5,
    },
    {
        "id": "ev_huoyanshan",
        "name": "三借芭蕉扇",
        "desc": "火焰山挡路，悟空三借芭蕉扇，与铁扇公主、牛魔王斗智斗勇。",
        "lore": "多入口：芭蕉扇可盲盒抽取；原著路径需先集齐铁扇公主（角色类）。",
        "requires_events": ["ev_shoutu"],
        "requires_collectibles": ["c_tieshan", "i_bajiao"],
        "requires_realm": 5,
    },
    {
        "id": "ev_zhengguo",
        "name": "终章·斗战胜佛",
        "desc": "九九八十一难功成，灵山受封斗战胜佛。赛季终章事件。",
        "lore": "网状汇聚点：取经文牒、封印帖、大雷音寺三线在此汇合。完成后可进行赛季终章结算。",
        "requires_events": ["ev_shoutu", "ev_huoyanshan"],
        "requires_collectibles": ["s_leiyin", "e_wuzhi"],
        "requires_realm": 6,
    },
]

# 界域（赛季）基本信息
REALM_INFO = {
    "id": "xiyouji_s1",
    "name": "西游界·第一赛季",
    "ip": "《西游记》",
    "desc": "以吴承恩原著为蓝本的首个界域赛季。扮演孙悟空，从灵石出世修行至斗战胜佛。",
}
