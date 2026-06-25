/**
 * data.js —— 诸天万界 · 首赛季《凡人修仙传》静态数据与平衡配置
 * ------------------------------------------------------------------
 * 本文件集中存放“可公开验证”的全部规则数据：境界、卡牌、盲盒掉率、
 * 事件叙事、爬塔、星筹规则、成就。所有概率/公式都以数据形式暴露，
 * 供“经济透明”页面直接展示，呼应蓝图底线 2.5（规则完全透明）。
 *
 * 设计取舍（写给维护者）：
 *  - 采用全局命名空间 window.ZT，普通 <script> 标签按序加载，
 *    这样无需任何构建工具，双击 index.html（file://）即可运行。
 *  - 平衡数值集中在 CONFIG，便于调参，不散落在各系统里。
 */
window.ZT = window.ZT || {};

(function (ZT) {
  'use strict';

  /* ============================ 全局平衡配置 ============================ */
  ZT.CONFIG = {
    version: 'season-1.0.0',
    saveKey: 'zhutian_wanjie_save_v1',

    // —— 修炼线 ——
    cultivation: {
      // 第 n 个小境界（全局序号）的修为需求 / 每秒产出，二者比值决定时长
      reqBase: 50, reqGrowth: 1.34, // req(n) = reqBase * reqGrowth^n
      rateBase: 8, rateGrowth: 1.30, // 自动修为/秒 = rateBase * rateGrowth^n * (1+修为效率)
      // 突破成功率：base 随境界递减，道韵保底每次失败累加（呼应底线 2.3 / 2.2）
      successBase: 0.90, successDecay: 0.017, successMin: 0.22, successMax: 0.95,
      daoyunPerFail: 0.06,      // 每次失败 +6% 永久保底（成功后清空）
      failRefund: 0.65,          // 失败保留 65% 修为（损失 35%）
      failStoneRate: 0.4,        // 失败按需求比例返还灵石，保证非零回报
      pillCost: 0,               // 突破丹用灵石购买，见 shop
    },

    // —— 经济 ——
    economy: {
      // 灵石：放置 + 爬塔产出；本源：模拟充值（无支付）；星筹：仅表现获取
      idleStonePerSec: 1.2, idleStoneGrowth: 1.18, // 放置灵石/秒 = base*growth^tier
      rechargePack: 500,         // 每次“悟道打赏”模拟充值获得本源
      offlineCapHours: 8,        // 离线收益封顶（银月卡可 +2h）
    },

    // —— 盲盒（抽卡）——
    gacha: {
      lingji: { // 灵机盲盒：灵石抽，常驻池
        name: '灵机盲盒', currency: 'stone', cost: 100, currencyName: '灵石',
        rates: { N: 0.60, R: 0.30, SR: 0.085, SSR: 0.015, UR: 0.0 },
        pity: { soft: 10, softRarity: 'SR', hard: 60, hardRarity: 'SSR' },
        desc: '七玄门外门弟子常用的寻常机缘，以灵石开启。',
      },
      xianyuan: { // 仙缘盲盒：本源抽，高级池
        name: '仙缘盲盒', currency: 'origin', cost: 50, currencyName: '本源',
        rates: { N: 0.0, R: 0.50, SR: 0.40, SSR: 0.085, UR: 0.015 },
        pity: { soft: 10, softRarity: 'SSR', hard: 80, hardRarity: 'UR' },
        desc: '沟通诸天本源的高阶机缘，必出玄品及以上，80 抽必得神品。',
      },
    },

    // —— 升星：重复卡按张数升星，溢出转灵石（失败/重复非零回报）——
    star: {
      thresholds: [1, 2, 4, 7, 11], // 拥有张数 -> 星级 1..5
      dupStone: { N: 30, R: 80, SR: 200, SSR: 600, UR: 1500 }, // 满星后每张重复转灵石
      buffPerStar: 0.20,            // 每星 +20% 该卡数值增益
    },

    // —— 爬塔（血色禁地试炼）——
    tower: {
      reqBase: 20, reqGrowth: 1.42,   // 第 f 层战力需求
      stoneBase: 6, stoneGrowth: 1.40, // 第 f 层灵石奖励
      secsPerFloor: 2.5,               // 在线时每层结算秒数
      milestoneEvery: 10,              // 每 10 层一个星筹里程碑
    },

    // —— 战力公式 ——
    power: {
      realmBase: 10, realmGrowth: 1.55, // 境界战力 = realmBase*growth^n
    },
  };

  /* ============================ 稀有度定义 ============================ */
  ZT.RARITY = {
    N:   { name: '凡品', color: '#9aa7b4', order: 0 },
    R:   { name: '灵品', color: '#4fb6ff', order: 1 },
    SR:  { name: '玄品', color: '#b46bff', order: 2 },
    SSR: { name: '仙品', color: '#ffb13d', order: 3 },
    UR:  { name: '神品', color: '#ff5d6c', order: 4 },
  };

  /* ============================ 境界体系 ============================ */
  // tier=大境界；layers=该境界的小层名称。全局小境界序号 n 从 0 连续编号。
  ZT.REALMS = [
    { tier: 0, name: '炼气期', layers: ['一层','二层','三层','四层','五层','六层','七层','八层','九层','十层','十一层','十二层','十三层'] },
    { tier: 1, name: '筑基期', layers: ['初期','中期','后期','大圆满'] },
    { tier: 2, name: '结丹期', layers: ['初期','中期','后期','大圆满'] },
    { tier: 3, name: '元婴期', layers: ['初期','中期','后期','大圆满'] },
    { tier: 4, name: '化神期', layers: ['初期','中期','后期','大圆满'] },
    { tier: 5, name: '炼虚期', layers: ['初期','中期','后期','大圆满'] },
    { tier: 6, name: '合体期', layers: ['初期','中期','后期','大圆满'] },
    { tier: 7, name: '大乘期', layers: ['初期','中期','后期','大圆满'] },
    { tier: 8, name: '渡劫期', layers: ['渡劫飞升'] },
  ];

  // 将境界展开为线性的小境界数组，附带每阶的需求/成功率/战力（运行期计算）
  ZT.STAGES = (function buildStages() {
    const c = ZT.CONFIG.cultivation, p = ZT.CONFIG.power;
    const stages = [];
    let n = 0;
    ZT.REALMS.forEach((r) => {
      r.layers.forEach((layer) => {
        stages.push({
          n,
          tier: r.tier,
          realmName: r.name,
          layerName: layer,
          fullName: r.name + layer,
          req: Math.floor(c.reqBase * Math.pow(c.reqGrowth, n)),
          rate: c.rateBase * Math.pow(c.rateGrowth, n),
          baseSuccess: Math.min(c.successMax, Math.max(c.successMin, c.successBase - c.successDecay * n)),
          power: Math.floor(p.realmBase * Math.pow(p.realmGrowth, n)),
        });
        n++;
      });
    });
    return stages;
  })();

  /* ============================ 卡牌图鉴 ============================ */
  // buffs 字段说明（六维，呼应蓝图）：
  //   power    战力加成(%)         break  突破概率加成(加法, 0.05=+5%)
  //   exp      修为效率(%)         stone  灵石产出(%)
  //   fortune  机缘点(整数,用于解锁事件)   passive 特殊被动(文字+可选机制key)
  ZT.CARDS = [
    // —— 人物 ——
    { id:'hanli', name:'韩立', cat:'character', rarity:'UR',
      buffs:{ power:30, break:0.08, exp:20, fortune:3 }, passiveKey:'hanli',
      passive:'炼丹宗师：突破失败时额外返还 50% 修为，绝不空耗。',
      quote:'天行有常，谋定后动。我命由我不由天。' },
    { id:'nangongwan', name:'南宫婉', cat:'character', rarity:'SSR',
      buffs:{ power:18, exp:12, break:0.02 }, passive:'琴瑟和鸣：双修加持，修为效率稳步提升。',
      quote:'此情可待，纵隔万载。' },
    { id:'dayan', name:'大衍神君', cat:'character', rarity:'UR',
      buffs:{ exp:35, fortune:5 }, passiveKey:'dayan',
      passive:'大衍诀：机缘点产出翻倍，推演天机。',
      quote:'大衍五十，天衍四九，遁去其一。' },
    { id:'modaifu', name:'墨大夫', cat:'character', rarity:'SR',
      buffs:{ break:0.05, exp:8 }, passive:'夺舍之祸的反面教材，传你《长春功》入门。',
      quote:'修仙一途，逆水行舟。' },
    { id:'yinyue', name:'银月', cat:'character', rarity:'SSR',
      buffs:{ power:15, stone:10 }, passiveKey:'yinyue',
      passive:'月华庇护：离线收益上限 +2 小时。',
      quote:'公子，银月在此。' },
    { id:'ziling', name:'紫灵', cat:'character', rarity:'SR',
      buffs:{ exp:10, fortune:1 }, passive:'灵药亲和，催熟有术。' },
    { id:'yuanyao', name:'元瑶', cat:'character', rarity:'SSR',
      buffs:{ power:10, break:0.04 }, passive:'落云宗的传承，剑心通明。' },
    { id:'lifeiyu', name:'厉飞雨', cat:'character', rarity:'R',
      buffs:{ power:6 }, passive:'七玄门同门挚友，并肩闯荡。' },
    { id:'zhangtie', name:'张铁', cat:'character', rarity:'N',
      buffs:{ power:2, stone:3 }, passive:'老实憨厚的乡邻，一起入门修行。' },

    // —— 法宝 ——
    { id:'zhangtianping', name:'掌天瓶', cat:'treasure', rarity:'UR',
      buffs:{ exp:25, stone:25 }, passiveKey:'zhangtianping',
      passive:'灵药催熟：灵石与修为产出额外 +40%，万物可育。',
      quote:'一缕青气，催生万灵。' },
    { id:'qingyuanjian', name:'青元剑诀·飞剑', cat:'treasure', rarity:'SSR',
      buffs:{ power:22 }, passive:'三十六口青色飞剑，合而为一。' },
    { id:'qianlanbingyan', name:'乾蓝冰焰', cat:'treasure', rarity:'SSR',
      buffs:{ power:20, break:0.02 }, passive:'天地奇焰，焚尽万法。' },
    { id:'jinjian', name:'金色小剑', cat:'treasure', rarity:'SSR',
      buffs:{ power:24 }, passive:'一闪即逝，无物不破。' },
    { id:'shijinchong', name:'噬金虫', cat:'treasure', rarity:'SSR',
      buffs:{ power:14 }, passiveKey:'shijinchong',
      passive:'噬金噬铁：爬塔每层灵石额外 +20%。' },
    { id:'huojiaojian', name:'火蛟剑', cat:'treasure', rarity:'SR',
      buffs:{ power:12 }, passive:'火蛟精血所炼，烈焰滔天。' },
    { id:'heisexiaoshan', name:'黑色小山', cat:'treasure', rarity:'SR',
      buffs:{ power:10, break:0.01 }, passive:'神秘古宝，重逾万钧。' },
    { id:'taiyiqingfu', name:'太乙青符', cat:'treasure', rarity:'R',
      buffs:{ power:5, break:0.02 }, passive:'护身灵符，化险为夷。' },
    { id:'yinluosan', name:'阴罗伞', cat:'treasure', rarity:'R',
      buffs:{ power:4, exp:4 }, passive:'阴煞之宝，攻守兼备。' },

    // —— 场景 ——
    { id:'lingjie', name:'灵界', cat:'scene', rarity:'SSR',
      buffs:{ exp:15, power:8, fortune:3 }, passive:'灵气充裕的上界，修行事半功倍。' },
    { id:'luanxinghai', name:'乱星海', cat:'scene', rarity:'SR',
      buffs:{ power:8, fortune:4 }, passive:'群岛万千，机缘与杀机并存。' },
    { id:'xueselindi', name:'血色禁地', cat:'scene', rarity:'SR',
      buffs:{ power:10 }, passiveKey:'xueselindi',
      passive:'试炼之地：爬塔结算速度加快。' },
    { id:'jiyinzudi', name:'极阴祖地', cat:'scene', rarity:'SR',
      buffs:{ power:9, break:0.03 }, passive:'万年阴脉，淬炼神魂。' },
    { id:'luoyunzong', name:'落云宗', cat:'scene', rarity:'R',
      buffs:{ stone:12, exp:4 }, passive:'剑修圣地，云海缥缈。' },
    { id:'huangfenggu', name:'黄枫谷', cat:'scene', rarity:'R',
      buffs:{ exp:8 }, passive:'七派之一，灵药遍野。' },
    { id:'dajin', name:'大晋', cat:'scene', rarity:'R',
      buffs:{ stone:10 }, passive:'人族王朝，市井繁华。' },
    { id:'qixuanmen', name:'七玄门', cat:'scene', rarity:'N',
      buffs:{ stone:8 }, passive:'修行起点，万丈高楼平地起。' },

    // —— 妖兽 ——
    { id:'xueshou', name:'血色禁地妖兽', cat:'beast', rarity:'SR',
      buffs:{ power:11 }, passive:'凶兽残魂，可化战力。' },
    { id:'yaodan', name:'千年妖丹', cat:'beast', rarity:'R',
      buffs:{ exp:6, power:3 }, passive:'妖兽精华，温养经脉。' },
    { id:'lvjia', name:'绿甲蜈蚣', cat:'beast', rarity:'R',
      buffs:{ power:5 }, passive:'剧毒妖虫，缠斗不休。' },
    { id:'baoyan', name:'豹熊兽', cat:'beast', rarity:'N',
      buffs:{ power:2 }, passive:'山野凶兽，初阶试炼。' },
  ];

  // 卡牌按 id 建索引，便于运行期查询
  ZT.CARD_INDEX = {};
  ZT.CARDS.forEach((c) => { ZT.CARD_INDEX[c.id] = c; });

  /* ============================ 事件叙事（网状解锁） ============================ */
  // unlock 条件：tier(大境界>=)、cards(需拥有的卡id)、fortune(机缘点>=)、floor(爬塔层>=)、events(前置事件id)
  // 任一条件都不会“反向锁死修炼”——事件只给增益与故事，不阻断突破（呼应底线 2.2）。
  // reward：stone/origin/starchip/fortune/cards(直接获得卡)
  ZT.EVENTS = [
    { id:'e_qixuanmen', name:'七玄门入门', chapter:'第一卷 风起七玄',
      unlock:{}, story:'你自青牛镇而来，凭一身灵根踏入七玄门。墨大夫见你根骨尚可，收为记名弟子，授《长春功》。修仙之路，自此开启。',
      reward:{ stone:200, cards:['qixuanmen','zhangtie'], starchip:2 } },

    { id:'e_modaifu', name:'墨大夫传功', chapter:'第一卷 风起七玄',
      unlock:{ events:['e_qixuanmen'] }, story:'墨大夫倾囊相授，更赠你一枚神秘小瓶。你尚不知，这便是日后名动诸天的掌天瓶。',
      reward:{ cards:['modaifu'], exp:1.0, starchip:2 },
      choices:[
        { text:'潜心炼气，稳扎稳打', reward:{ exp:1.5 }, log:'你闭关苦修，修为精进。' },
        { text:'下山历练，结交同道', reward:{ cards:['lifeiyu'], stone:150 }, log:'你结识了厉飞雨，江湖路上多了挚友。' },
      ] },

    { id:'e_zhangtianping', name:'掌天瓶觉醒', chapter:'第一卷 风起七玄',
      unlock:{ tier:0 /*炼气*/, fortune:0, events:['e_modaifu'] }, condText:'炼气五层 + 持续滴血祭炼',
      condCheck:{ stageN:4 }, story:'一滴心头血落入小瓶，瓶中竟生出一缕青气，俯瞰之下别有天地——灵药入瓶，一夜催熟！这是逆天的至宝。',
      reward:{ cards:['zhangtianping'], stone:300, starchip:5 } },

    { id:'e_tainan', name:'太南小会', chapter:'第二卷 筑基之路',
      unlock:{ condCheck:{ stageN:12 } }, condText:'炼气大圆满',
      story:'十年之期，七派太南小会。你以炼气巅峰之姿，于无数同辈中崭露头角，更觅得一枚筑基灵药。',
      reward:{ stone:500, origin:30, cards:['huangfenggu'], starchip:5 } },

    { id:'e_zhuji', name:'黄枫谷历练', chapter:'第二卷 筑基之路',
      unlock:{ tier:1 }, condText:'筑基期',
      story:'踏入筑基，天地灵气为之一变。你入黄枫谷历练，斩妖除魔，名声渐起。',
      reward:{ cards:['yaodan','baoyan'], stone:600, fortune:2, starchip:4 } },

    { id:'e_xueselindi', name:'血色禁地试炼', chapter:'第三卷 结丹风云',
      unlock:{ tier:2, floor:25 }, condText:'结丹期 + 爬塔 25 层',
      story:'血色禁地开启，凶险万分。你深入其中，与无数妖兽厮杀。生死之间，剑意大成。',
      reward:{ cards:['xueselindi','xueshou'], starchip:10 },
      choices:[
        { text:'冒进夺宝，搏一线生机', reward:{ cards:['qianlanbingyan'], stone:400, starchip:5 }, log:'你险中求胜，夺得乾蓝冰焰！' },
        { text:'谨慎而退，保全自身', reward:{ stone:1200, origin:40 }, log:'你全身而退，满载灵石而归。' },
      ] },

    { id:'e_jiedan', name:'结丹大典', chapter:'第三卷 结丹风云',
      unlock:{ tier:2 }, condText:'结丹期',
      story:'三花聚顶，金丹凝成。你已是一方修士眼中的高人，落云宗向你递来橄榄枝。',
      reward:{ cards:['luoyunzong','yuanyao'], stone:800, starchip:6 } },

    { id:'e_shijinchong', name:'噬金虫之主', chapter:'第三卷 结丹风云',
      unlock:{ cards:['zhangtianping'], tier:2 }, condText:'持掌天瓶 + 结丹期',
      story:'借掌天瓶之力，你成功孵化并喂养出一窝噬金虫。这群小虫噬铁如泥，将成为你纵横诸天的杀手锏。',
      reward:{ cards:['shijinchong'], fortune:3, starchip:8 } },

    { id:'e_yuanying', name:'乱星海漂流', chapter:'第四卷 元婴傲世',
      unlock:{ tier:3 }, condText:'元婴期',
      story:'结成元婴，寿元大增。你远渡乱星海，于群岛之间寻觅机缘，更结识了神秘的银月。',
      reward:{ cards:['luanxinghai','yinyue'], origin:60, starchip:10 } },

    { id:'e_dayan', name:'大衍诀传承', chapter:'第四卷 元婴傲世',
      unlock:{ tier:3, fortune:10 }, condText:'元婴期 + 机缘点 10',
      story:'机缘巧合下，你得大衍神君一缕残识认可，承其《大衍诀》。推衍天机，从此先人一步。',
      reward:{ cards:['dayan'], starchip:15 } },

    { id:'e_huashen', name:'化神之劫', chapter:'第五卷 化神飞升',
      unlock:{ tier:4 }, condText:'化神期',
      story:'化神天劫，九死一生。你以掌天瓶护身、噬金虫开道，硬撼天威，终成化神大能。灵界的大门，正缓缓向你敞开。',
      reward:{ cards:['lingjie','jiyinzudi'], origin:100, starchip:20 } },

    { id:'e_feisheng', name:'飞升灵界', chapter:'终章 诸天之路',
      unlock:{ tier:7 }, condText:'大乘期',
      story:'大乘圆满，渡劫飞升。你撕裂虚空，一步踏入灵界。凡人之躯，终成诸天传说。而这，只是更广阔世界的开始……',
      reward:{ cards:['hanli'], origin:200, starchip:50 } },
  ];

  /* ============================ 爬塔 BOSS 名录 ============================ */
  ZT.TOWER_BOSSES = [
    '豹熊兽','绿甲蜈蚣','铁背苍狼','赤焰蛛','黑煞傀儡','尸魔','血色蝙蝠','幽冥鬼将',
    '万载尸枭','银角魔猿','青翅妖蟒','噬魂蛟','古魔残魂','九幽魔将','灭世凶兽',
  ];

  /* ============================ 成就 / 称号 ============================ */
  // check(state) 返回布尔；reward 给星筹与称号（称号即“收集六维”之一）
  ZT.ACHIEVEMENTS = [
    { id:'a_first_break', name:'初入仙途', title:'练气士', desc:'完成第一次突破', starchip:3,
      check:(s)=> s.stageN >= 1 },
    { id:'a_zhuji', name:'筑基有成', title:'筑基修士', desc:'突破至筑基期', starchip:5,
      check:(s)=> s.stageN >= 13 },
    { id:'a_jiedan', name:'金丹凝成', title:'结丹真人', desc:'突破至结丹期', starchip:8,
      check:(s)=> s.stageN >= 17 },
    { id:'a_yuanying', name:'元婴出窍', title:'元婴老祖', desc:'突破至元婴期', starchip:12,
      check:(s)=> s.stageN >= 21 },
    { id:'a_huashen', name:'神游太虚', title:'化神大能', desc:'突破至化神期', starchip:20,
      check:(s)=> s.stageN >= 25 },
    { id:'a_feisheng', name:'白日飞升', title:'诸天散仙', desc:'突破至渡劫飞升', starchip:50,
      check:(s)=> s.stageN >= ZT.STAGES.length - 1 },
    { id:'a_collect10', name:'小有收藏', title:'寻宝人', desc:'收集 10 种机缘', starchip:5,
      check:(s)=> Object.keys(s.cards).length >= 10 },
    { id:'a_collect20', name:'机缘满怀', title:'机缘客', desc:'收集 20 种机缘', starchip:10,
      check:(s)=> Object.keys(s.cards).length >= 20 },
    { id:'a_collectAll', name:'诸天图鉴', title:'万界藏经人', desc:'集齐全部机缘', starchip:30,
      check:(s)=> Object.keys(s.cards).length >= ZT.CARDS.length },
    { id:'a_tower50', name:'血战禁地', title:'试炼者', desc:'爬塔通关 50 层', starchip:10,
      check:(s)=> s.tower.maxFloor >= 50 },
    { id:'a_tower100', name:'登峰造极', title:'塔主', desc:'爬塔通关 100 层', starchip:25,
      check:(s)=> s.tower.maxFloor >= 100 },
    { id:'a_ur', name:'神品降世', title:'天命之人', desc:'获得任意一张神品(UR)机缘', starchip:15,
      check:(s)=> ZT.CARDS.some((c)=> c.rarity==='UR' && s.cards[c.id]) },
  ];

  /* ============================ 星筹规则（透明展示用） ============================ */
  ZT.STARCHIP_RULES = [
    { src:'突破新大境界', formula:'+ 大境界序号 × 5 星筹', note:'每进入一个全新大境界结算一次' },
    { src:'爬塔里程碑', formula:'每 10 层 → + (层数 ÷ 10) × 2 星筹', note:'仅历史最高层首次达成时结算' },
    { src:'完成事件', formula:'按事件固定星筹', note:'见各事件奖励' },
    { src:'达成成就', formula:'按成就固定星筹', note:'见成就列表' },
    { src:'充值（本源）', formula:'+ 0 星筹', note:'底线 2.5：充值无法获得星筹' },
  ];

})(window.ZT);
