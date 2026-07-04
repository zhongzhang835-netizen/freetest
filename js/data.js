/**
 * data.js —— 《凡人缉凶录》全部数值配置
 * ------------------------------------------------
 * 本文件只放"数据"，不放任何逻辑。想调整游戏平衡（赏金、
 * 血量、价格、掉率……）只需要改这里的数字，不用碰其他代码。
 *
 * 模块索引：
 *   DEBT_PLAN      —— 四期还款计划
 *   LEVELS         —— 练气一层~十三层成长表（含突破本源消耗）
 *   PLAYER_INIT    —— 主角初始面板
 *   TERRITORIES    —— 五大秘境地界（含抖音话题占位与人气值）
 *   BOUNTIES       —— 25 张悬赏令
 *   SPELLS         —— 斗法法术表
 *   SHOP_ITEMS     —— 万宝楼商铺货物
 *   CARDS          —— 四类收集卡（角色/道具/场景/事件）
 *   GACHA          —— 盲盒抽卡配置
 *   STORY_EVENTS   —— 原著事件（网状依赖触发）
 *   MONOLOGUES     —— 主角内心独白（弱点+目标呈现）
 *   ORIGIN_RULE    —— 界域结算本源产出公式参数
 */

(function (root) {
  'use strict';

  var DATA = {};

  /** 四期还款计划：day = 还款日（游戏内第几天），amount = 应还灵石 */
  DATA.DEBT_PLAN = [
    { day: 30,  amount: 1500 },
    { day: 60,  amount: 2000 },
    { day: 90,  amount: 3000 },
    { day: 120, amount: 3500 }
  ];
  DATA.TOTAL_DEBT = 10000;
  DATA.TOTAL_DAYS = 120;

  /**
   * 练气期成长表（索引 = 层数-1）
   * expNeed    ：升到下一层需要的修为
   * originCost ：突破时消耗的本源（核心文档：本源加点成长）
   * gain       ：突破后属性成长 { hp, mp, atk, sense, spd }
   */
  DATA.LEVELS = [
    { layer: 1,  expNeed: 40,   originCost: 0,   gain: { hp: 10, mp: 5,  atk: 2, sense: 1, spd: 1 } },
    { layer: 2,  expNeed: 60,   originCost: 0,   gain: { hp: 10, mp: 5,  atk: 2, sense: 1, spd: 1 } },
    { layer: 3,  expNeed: 90,   originCost: 20,  gain: { hp: 12, mp: 6,  atk: 3, sense: 1, spd: 1 } },
    { layer: 4,  expNeed: 130,  originCost: 30,  gain: { hp: 12, mp: 6,  atk: 3, sense: 1, spd: 1 } },
    { layer: 5,  expNeed: 180,  originCost: 40,  gain: { hp: 15, mp: 8,  atk: 4, sense: 2, spd: 1 } },
    { layer: 6,  expNeed: 240,  originCost: 55,  gain: { hp: 15, mp: 8,  atk: 4, sense: 2, spd: 1 } },
    { layer: 7,  expNeed: 320,  originCost: 70,  gain: { hp: 18, mp: 10, atk: 5, sense: 2, spd: 2 } },
    { layer: 8,  expNeed: 420,  originCost: 90,  gain: { hp: 18, mp: 10, atk: 5, sense: 2, spd: 2 } },
    { layer: 9,  expNeed: 550,  originCost: 110, gain: { hp: 22, mp: 12, atk: 6, sense: 3, spd: 2 } },
    { layer: 10, expNeed: 700,  originCost: 140, gain: { hp: 22, mp: 12, atk: 6, sense: 3, spd: 2 } },
    { layer: 11, expNeed: 900,  originCost: 170, gain: { hp: 26, mp: 15, atk: 8, sense: 3, spd: 2 } },
    { layer: 12, expNeed: 1150, originCost: 210, gain: { hp: 26, mp: 15, atk: 8, sense: 4, spd: 3 } },
    { layer: 13, expNeed: 9999, originCost: 0,   gain: { hp: 0,  mp: 0,  atk: 0, sense: 0, spd: 0 } }
  ];

  /** 主角初始面板（练气三层的四灵根散修） */
  DATA.PLAYER_INIT = {
    layer: 3,          // 练气三层
    exp: 0,            // 小境界进度（修为）
    hp: 80, maxHp: 80,
    mp: 40, maxMp: 40,
    atk: 12,           // 术法
    sense: 4,          // 神识（情报/生擒判定）
    spd: 6,            // 遁速（先手/逃遁判定）
    stones: 200,       // 灵石
    origin: 0,         // 本源
    items: { healPill: 2, manaPill: 1, holdTalisman: 0, fireTalisman: 0, hideTalisman: 0 }
  };

  /**
   * 五大秘境地界
   * distance  ：赶路天数
   * trackDays ：进入后的追踪期（天）
   * popularity：秘境链接人气值（0~100，模拟抖音话题热度，加成赏金）
   * locations ：6 个可探索地点，weights 为各结果概率权重
   *             info=线索 stones=灵石 herb=物资 fight=遭遇战 lore=原著风闻
   */
  DATA.TERRITORIES = [
    {
      id: 'qingniu', name: '青牛镇荒野', distance: 1, trackDays: 7,
      popularity: 88, douyinTag: '#凡人修仙传青牛镇',
      desc: '越国边陲的凡人小镇，农户众多，消息灵通，是新手猎人的起点。',
      locations: [
        { name: '青牛镇集市',   weights: { info: 40, stones: 20, herb: 15, fight: 5,  lore: 20 } },
        { name: '老农田舍',     weights: { info: 45, stones: 10, herb: 20, fight: 5,  lore: 20 } },
        { name: '荒废驿道',     weights: { info: 20, stones: 30, herb: 15, fight: 25, lore: 10 } },
        { name: '乱葬岗',       weights: { info: 15, stones: 25, herb: 10, fight: 40, lore: 10 } },
        { name: '山神破庙',     weights: { info: 30, stones: 20, herb: 20, fight: 15, lore: 15 } },
        { name: '溪边药田',     weights: { info: 10, stones: 15, herb: 50, fight: 15, lore: 10 } }
      ]
    },
    {
      id: 'caixia', name: '彩霞山', distance: 1, trackDays: 6,
      popularity: 72, douyinTag: '#凡人修仙传彩霞山',
      desc: '七玄门昔日盘踞之地，山林间灵草丰茂，也藏着不少旧日恩怨。',
      locations: [
        { name: '七玄门旧址',   weights: { info: 35, stones: 15, herb: 10, fight: 20, lore: 20 } },
        { name: '彩霞山道',     weights: { info: 25, stones: 20, herb: 25, fight: 20, lore: 10 } },
        { name: '猎户木屋',     weights: { info: 45, stones: 10, herb: 15, fight: 10, lore: 20 } },
        { name: '悬崖药圃',     weights: { info: 10, stones: 15, herb: 50, fight: 15, lore: 10 } },
        { name: '废弃矿洞',     weights: { info: 15, stones: 40, herb: 10, fight: 30, lore: 5  } },
        { name: '山腰茶棚',     weights: { info: 45, stones: 15, herb: 10, fight: 5,  lore: 25 } }
      ]
    },
    {
      id: 'taiyue', name: '太岳山脉', distance: 2, trackDays: 6,
      popularity: 64, douyinTag: '#凡人修仙传太岳山脉',
      desc: '绵延千里的大山，妖兽横行，寻常散修不敢深入。',
      locations: [
        { name: '入山猎场',     weights: { info: 30, stones: 15, herb: 20, fight: 25, lore: 10 } },
        { name: '妖兽谷口',     weights: { info: 15, stones: 25, herb: 10, fight: 45, lore: 5  } },
        { name: '采药人营地',   weights: { info: 45, stones: 10, herb: 25, fight: 5,  lore: 15 } },
        { name: '断崖灵泉',     weights: { info: 10, stones: 20, herb: 45, fight: 15, lore: 10 } },
        { name: '古兽骸骨滩',   weights: { info: 15, stones: 40, herb: 10, fight: 30, lore: 5  } },
        { name: '山巅望台',     weights: { info: 50, stones: 10, herb: 5,  fight: 15, lore: 20 } }
      ]
    },
    {
      id: 'heisha', name: '黑煞林', distance: 2, trackDays: 5,
      popularity: 55, douyinTag: '#凡人修仙传黑煞林',
      desc: '终年黑雾缭绕的密林，邪修盘踞之地，一步踏错便是杀身之祸。',
      locations: [
        { name: '黑雾林缘',     weights: { info: 30, stones: 15, herb: 15, fight: 30, lore: 10 } },
        { name: '邪修黑市',     weights: { info: 45, stones: 20, herb: 10, fight: 15, lore: 10 } },
        { name: '腐沼毒潭',     weights: { info: 10, stones: 20, herb: 40, fight: 25, lore: 5  } },
        { name: '断魂石阵',     weights: { info: 20, stones: 35, herb: 5,  fight: 35, lore: 5  } },
        { name: '林中祭坛',     weights: { info: 25, stones: 25, herb: 10, fight: 25, lore: 15 } },
        { name: '逃户窝棚',     weights: { info: 50, stones: 10, herb: 15, fight: 10, lore: 15 } }
      ]
    },
    {
      id: 'xuese', name: '血色禁地边缘', distance: 3, trackDays: 5,
      popularity: 47, douyinTag: '#凡人修仙传血色禁地',
      desc: '五年一开的上古禁地外围，遗迹与凶险并存，唯有亡命之徒在此出没。',
      locations: [
        { name: '禁地裂隙',     weights: { info: 20, stones: 35, herb: 10, fight: 30, lore: 5  } },
        { name: '上古石殿',     weights: { info: 25, stones: 30, herb: 5,  fight: 30, lore: 10 } },
        { name: '亡命客栈',     weights: { info: 50, stones: 15, herb: 5,  fight: 15, lore: 15 } },
        { name: '血藤谷',       weights: { info: 10, stones: 20, herb: 45, fight: 20, lore: 5  } },
        { name: '残碑荒原',     weights: { info: 25, stones: 25, herb: 10, fight: 25, lore: 15 } },
        { name: '哨探土丘',     weights: { info: 45, stones: 10, herb: 10, fight: 20, lore: 15 } }
      ]
    }
  ];

  /**
   * 25 张悬赏令
   * terr     ：所属地界 id
   * layer    ：目标境界（练气 X 层）
   * bounty   ：击杀交差赏金（灵石，未计入地界人气加成）
   * exp      ：击杀修为奖励（生擒 ×1.5）
   * infoNeed ：吃满生擒加成所需线索数
   * hp/atk/spd/sense ：战斗面板
   * requires ：解锁条件（完成悬赏数），无则从头可接
   * dropCard ：首次生擒掉落的收集卡 id（"多入口"原则的原著路径）
   */
  DATA.BOUNTIES = [
    // —— 青牛镇荒野（练气 3~5 层）——
    { id: 'b01', name: '窃丹鼠·王二狗',   terr: 'qingniu', layer: 3, bounty: 380,  exp: 30,  infoNeed: 2, hp: 55,  atk: 9,  spd: 5,  sense: 2, desc: '惯偷出身的散修，专偷各家丹药，得手便钻地窖。' },
    { id: 'b02', name: '假仙师·胡半仙',   terr: 'qingniu', layer: 3, bounty: 420,  exp: 34,  infoNeed: 2, hp: 60,  atk: 10, spd: 4,  sense: 3, desc: '装神弄鬼骗取香火钱的邪散修，坑害了半个镇子的凡人。' },
    { id: 'b03', name: '夺粮妖·黑毛貂',   terr: 'qingniu', layer: 4, bounty: 470,  exp: 38,  infoNeed: 2, hp: 70,  atk: 11, spd: 8,  sense: 2, desc: '开了灵智的貂类妖兽，夜袭粮仓，动作奇快。' },
    { id: 'b04', name: '拦路修·断刀赵',   terr: 'qingniu', layer: 4, bounty: 520,  exp: 42,  infoNeed: 3, hp: 75,  atk: 13, spd: 5,  sense: 3, desc: '在驿道劫掠行商的独行盗修，手中断刀沾过人命。' },
    { id: 'b05', name: '蛊婆·刘老媪',     terr: 'qingniu', layer: 5, bounty: 600,  exp: 50,  infoNeed: 3, hp: 85,  atk: 14, spd: 4,  sense: 5, desc: '以蛊虫害人夺财的老妇，乱葬岗是她的养蛊之地。', dropCard: 'c_it_julingdan' },
    // —— 彩霞山（练气 4~6 层）——
    { id: 'b06', name: '盗矿贼·穿山甲',   terr: 'caixia', layer: 4, bounty: 560,  exp: 45,  infoNeed: 2, hp: 80,  atk: 12, spd: 6,  sense: 3, desc: '霸占废矿私采灵石的盗修，善土遁。' },
    { id: 'b07', name: '采花贼·柳无风',   terr: 'caixia', layer: 5, bounty: 640,  exp: 52,  infoNeed: 3, hp: 85,  atk: 14, spd: 9,  sense: 4, desc: '轻功了得的浪荡邪修，专掳良家女子，人人得而诛之。' },
    { id: 'b08', name: '叛门徒·贾天龙',   terr: 'caixia', layer: 5, bounty: 700,  exp: 56,  infoNeed: 3, hp: 95,  atk: 15, spd: 6,  sense: 4, desc: '七玄门覆灭时卷走门中秘籍的叛徒，藏身旧址一带。', dropCard: 'c_sc_qixuanmen' },
    { id: 'b09', name: '毒手医·孙鬼手',   terr: 'caixia', layer: 6, bounty: 780,  exp: 62,  infoNeed: 3, hp: 100, atk: 16, spd: 5,  sense: 6, desc: '医术高明却以活人试药的邪医，据说曾偷学过神手谷医典。', dropCard: 'c_ch_modaifu' },
    { id: 'b10', name: '山霸王·铁背熊',   terr: 'caixia', layer: 6, bounty: 820,  exp: 66,  infoNeed: 2, hp: 130, atk: 18, spd: 3,  sense: 2, desc: '皮糙肉厚的熊类妖兽，占山为王，力大无穷。' },
    // —— 太岳山脉（练气 6~8 层）——
    { id: 'b11', name: '狼群主·青眼狼王', terr: 'taiyue', layer: 6, bounty: 880,  exp: 72,  infoNeed: 3, hp: 115, atk: 18, spd: 9,  sense: 4, desc: '统领百头山狼的妖狼，猎户闻风丧胆。' },
    { id: 'b12', name: '劫镖修·崔一斧',   terr: 'taiyue', layer: 7, bounty: 950,  exp: 78,  infoNeed: 3, hp: 120, atk: 20, spd: 6,  sense: 4, desc: '连劫三趟灵材镖的悍匪，一柄开山斧势大力沉。' },
    { id: 'b13', name: '炼尸人·阴九幽',   terr: 'taiyue', layer: 7, bounty: 1020, exp: 84,  infoNeed: 4, hp: 125, atk: 19, spd: 5,  sense: 6, desc: '盗掘古兽骸骨炼制傀儡的邪修，行踪诡秘。', dropCard: 'c_ev_tainan' },
    { id: 'b14', name: '双头蛇妖·赤练',   terr: 'taiyue', layer: 8, bounty: 1100, exp: 90,  infoNeed: 3, hp: 150, atk: 22, spd: 7,  sense: 3, desc: '盘踞灵泉的双头毒蛇，泉水已被它的毒气污了大半。' },
    { id: 'b15', name: '夺舍老怪·谭枯荣', terr: 'taiyue', layer: 8, bounty: 1200, exp: 96,  infoNeed: 4, hp: 140, atk: 23, spd: 6,  sense: 7, desc: '寿元将尽、四处寻觅夺舍之体的老魔，神识极强。', dropCard: 'c_it_shenfengzhou' },
    // —— 黑煞林（练气 8~11 层）——
    { id: 'b16', name: '黑市刀客·血无痕', terr: 'heisha', layer: 8,  bounty: 1300, exp: 105, infoNeed: 3, hp: 145, atk: 25, spd: 10, sense: 5, desc: '黑市雇佣的杀手，出刀见血，从无失手。' },
    { id: 'b17', name: '妖僧·枯木大师',   terr: 'heisha', layer: 9,  bounty: 1400, exp: 112, infoNeed: 4, hp: 160, atk: 26, spd: 5,  sense: 7, desc: '披着袈裟的采补邪修，祭坛下埋着累累白骨。' },
    { id: 'b18', name: '双煞·鬼哭+狼嚎',  terr: 'heisha', layer: 9,  bounty: 1550, exp: 120, infoNeed: 4, hp: 185, atk: 27, spd: 7,  sense: 5, desc: '形影不离的邪修兄弟，合击之术极难对付。' },
    { id: 'b19', name: '蚀骨仙子·白娘子', terr: 'heisha', layer: 10, bounty: 1650, exp: 128, infoNeed: 5, hp: 165, atk: 28, spd: 9,  sense: 8, desc: '毒功卓绝的女邪修，腐沼毒潭是她的炼毒场。', dropCard: 'c_it_bichenzhu' },
    { id: 'b20', name: '断魂真人·厉血衣', terr: 'heisha', layer: 11, bounty: 1800, exp: 140, infoNeed: 5, hp: 190, atk: 31, spd: 8,  sense: 8, desc: '黑煞林邪修之首，断魂石阵便是他布下的杀局。', dropCard: 'c_ev_xuese' },
    // —— 血色禁地边缘（练气 10~13 层）——
    { id: 'b21', name: '摸金修·洛阳铲',   terr: 'xuese', layer: 10, bounty: 1900, exp: 150, infoNeed: 4, hp: 180, atk: 30, spd: 9,  sense: 7, desc: '专盗上古遗迹的贼修，禁地裂隙是他常出没之地。' },
    { id: 'b22', name: '血手屠夫·童千斤', terr: 'xuese', layer: 11, bounty: 2100, exp: 162, infoNeed: 4, hp: 220, atk: 34, spd: 6,  sense: 5, desc: '血洗过整支商队的巨汉，双拳可裂石碑。' },
    { id: 'b23', name: '噬金虫盗·金蚕子', terr: 'xuese', layer: 12, bounty: 2300, exp: 175, infoNeed: 5, hp: 200, atk: 33, spd: 11, sense: 8, desc: '豢养噬金虫的神秘盗修。（隐藏悬赏：触发「血色禁地的机缘」事件后现身）', hidden: true, dropCard: 'c_it_zhujidan' },
    { id: 'b24', name: '幽冥老祖·冥河',   terr: 'xuese', layer: 12, bounty: 2500, exp: 188, infoNeed: 5, hp: 230, atk: 36, spd: 8,  sense: 9, desc: '在禁地边缘设坛炼魂的老魔，练气十二层大修士。', requires: 15 },
    { id: 'b25', name: '卷款师弟·钱通宝', terr: 'xuese', layer: 13, bounty: 4000, exp: 240, infoNeed: 6, hp: 260, atk: 38, spd: 10, sense: 9, desc: '你那个卷走一万灵石的好师弟。找到他，把话问清楚。（完成 20 张悬赏后解锁）', requires: 20, final: true }
  ];

  /** 斗法法术表：unlockLayer = 达到该层自动领悟 */
  DATA.SPELLS = [
    { id: 'sword',    name: '御剑术',  unlockLayer: 1,  mpCost: 0,  power: 1.0,  desc: '驱使随身铁剑攻敌，不耗灵力。' },
    { id: 'fireball', name: '火弹术',  unlockLayer: 3,  mpCost: 6,  power: 1.6,  desc: '凝聚火灵力轰出火球，中规中矩的杀伐术。' },
    { id: 'windblade',name: '风刃术',  unlockLayer: 6,  mpCost: 10, power: 2.0,  desc: '数道风刃齐发，练气中期的看家本领。' },
    { id: 'goldblade',name: '金光斩',  unlockLayer: 9,  mpCost: 16, power: 2.6,  desc: '金灵力凝为巨刃当头斩落，威力惊人。' },
    { id: 'thunder',  name: '掌心雷',  unlockLayer: 12, mpCost: 24, power: 3.4,  desc: '练气巅峰方能施展的雷法，一击定乾坤。' }
  ];

  /** 万宝楼商铺（buyCard=true 的条目是收集卡的"多入口"商铺路径） */
  DATA.SHOP_ITEMS = [
    { id: 'healPill',     name: '疗伤丹',   price: 80,   desc: '恢复 50 点气血。战斗内外皆可服用。' },
    { id: 'manaPill',     name: '聚灵丹',   price: 60,   desc: '恢复 30 点灵力。' },
    { id: 'holdTalisman', name: '定身符',   price: 150,  desc: '生擒时使用，成功率 +30%。一次性。' },
    { id: 'fireTalisman', name: '火蟒符',   price: 120,  desc: '战斗中掷出，造成 45 点固定伤害。一次性。' },
    { id: 'hideTalisman', name: '隐匿符',   price: 100,  desc: '战斗中必定遁走，也可在探索遇袭时免战。一次性。' },
    { id: 'card_zhujidan',  cardId: 'c_it_zhujidan',  name: '收集卡·筑基丹',   price: 3000, buyCard: true, desc: '万宝楼镇店之宝。伪灵根散修此生的执念。' },
    { id: 'card_xuese',     cardId: 'c_ev_xuese',     name: '收集卡·血色试炼', price: 1500, buyCard: true, desc: '记录血色试炼见闻的玉简拓本。' }
  ];

  /**
   * 四类收集卡（核心文档第四条：角色/道具/场景/事件）
   * rarity: 1=凡品 2=良品 3=珍品
   */
  DATA.CARDS = [
    // 角色类
    { id: 'c_ch_hanli',     type: '角色', name: '韩立',     rarity: 3, desc: '七玄门出身的四灵根少年，貌不惊人，心细如发。' },
    { id: 'c_ch_lifeiyu',   type: '角色', name: '厉飞雨',   rarity: 2, desc: '七玄门天才弟子，与韩立亦敌亦友。' },
    { id: 'c_ch_modaifu',   type: '角色', name: '墨大夫',   rarity: 2, desc: '神手谷出身的墨居仁，医术通神，心思难测。' },
    { id: 'c_ch_lihuayuan', type: '角色', name: '李化元',   rarity: 2, desc: '黄枫谷筑基修士，引韩立入仙门之人。' },
    { id: 'c_ch_nangong',   type: '角色', name: '南宫婉',   rarity: 3, desc: '掩月宗天之骄女，与韩立有筑基之约。' },
    { id: 'c_ch_zhangtie',  type: '角色', name: '张铁',     rarity: 1, desc: '青牛镇铁匠之子，韩立儿时同伴。' },
    { id: 'c_ch_mocaihuan', type: '角色', name: '墨彩环',   rarity: 1, desc: '墨大夫幼女，天真烂漫。' },
    { id: 'c_ch_wangchan',  type: '角色', name: '王蝉',     rarity: 3, desc: '披着正道皮的魔道妖人，血色试炼中的大敌。' },
    // 道具类
    { id: 'c_it_wulongduo',  type: '道具', name: '乌龙夺',       rarity: 2, desc: '墨大夫的成名法器，黑蛟缠身，凶名赫赫。' },
    { id: 'c_it_jinfu',      type: '道具', name: '金蚨子母刃',   rarity: 2, desc: '子母双飞刃，血色试炼中的夺命之宝。' },
    { id: 'c_it_julingdan',  type: '道具', name: '聚灵丹方',     rarity: 1, desc: '一张残缺的炼丹古方，凡品中的抢手货。' },
    { id: 'c_it_zhujidan',   type: '道具', name: '筑基丹',       rarity: 3, desc: '突破筑基的灵丹，伪灵根修士梦寐以求之物。' },
    { id: 'c_it_shenfengzhou',type:'道具', name: '神风舟',       rarity: 2, desc: '御风而行的小舟法器，日行千里。' },
    { id: 'c_it_bichenzhu',  type: '道具', name: '避尘珠',       rarity: 3, desc: '尘埃不侵的奇珠，来历成谜。' },
    // 场景类
    { id: 'c_sc_qixuanmen',  type: '场景', name: '七玄门',   rarity: 1, desc: '越国江湖门派，韩立仙途的起点。' },
    { id: 'c_sc_shenshougu', type: '场景', name: '神手谷',   rarity: 2, desc: '以医入道的隐世小派，墨大夫的师门。' },
    { id: 'c_sc_huangfenggu',type: '场景', name: '黄枫谷',   rarity: 2, desc: '越国七大仙门之一，韩立的修仙宗门。' },
    { id: 'c_sc_tainangu',   type: '场景', name: '太南谷',   rarity: 1, desc: '太南小会的举办地，散修云集。' },
    { id: 'c_sc_xuese',      type: '场景', name: '血色禁地', rarity: 3, desc: '五年一开的上古禁地，机缘与杀劫并存。' },
    { id: 'c_sc_zhuimogu',   type: '场景', name: '坠魔谷',   rarity: 3, desc: '越国最凶险的禁地，进得去出不来。' },
    // 事件类
    { id: 'c_ev_biwu',   type: '事件', name: '七玄门比武', rarity: 1, desc: '门中弟子三年一度的比武大会。' },
    { id: 'c_ev_xuese',  type: '事件', name: '血色试炼',   rarity: 3, desc: '各派弟子进入血色禁地夺宝的生死试炼。' },
    { id: 'c_ev_tainan', type: '事件', name: '太南小会',   rarity: 2, desc: '散修界十年一度的论道盛会。' },
    { id: 'c_ev_juelie', type: '事件', name: '师徒决裂',   rarity: 2, desc: '墨大夫图穷匕见，韩立绝地反击的那一夜。' }
  ];

  /** 盲盒配置：cost=每抽本源，rates=稀有度概率(%)，dupRefund=重复卡折算本源 */
  DATA.GACHA = { cost: 30, rates: { 1: 60, 2: 30, 3: 10 }, dupRefund: 8 };

  /**
   * 原著事件（核心文档第九条：忠于原著 / 网状依赖 / 多入口）
   * needCards ：触发所需收集卡组合（网状：一张卡可用于多个事件）
   * effect    ：永久增益 key（由 game.js 解释执行）
   */
  DATA.STORY_EVENTS = [
    {
      id: 'ev_mo', name: '墨大夫的传承', needCards: ['c_ch_modaifu', 'c_sc_shenshougu'],
      effect: 'pillBoost',
      story: '你翻阅墨大夫留下的医典残卷，想起原著中韩立随墨大夫习得的医毒之术。此后你炼制与服用丹药的火候大有长进。',
      effectDesc: '丹药效果 +50%'
    },
    {
      id: 'ev_qixuan', name: '七玄门旧谊', needCards: ['c_ch_lifeiyu', 'c_sc_qixuanmen'],
      effect: 'shopDiscount',
      story: '凭着七玄门旧人的情面，万宝楼掌柜对你另眼相看。江湖不大，人情最值钱。',
      effectDesc: '商铺全场九折'
    },
    {
      id: 'ev_huangfeng', name: '黄枫谷的指引', needCards: ['c_ch_lihuayuan', 'c_sc_huangfenggu'],
      effect: 'expBoost',
      story: '李化元前辈的一页手书点破了你行功的滞涩之处。正统仙门的法门，果然不同凡响。',
      effectDesc: '修为获取 +20%'
    },
    {
      id: 'ev_xuese', name: '血色禁地的机缘', needCards: ['c_sc_xuese', 'c_ev_xuese'],
      effect: 'unlockHidden',
      story: '比对试炼玉简与禁地舆图，你锁定了一个豢养噬金虫的盗修的行踪。这份悬赏，非你莫属。',
      effectDesc: '解锁隐藏悬赏「噬金虫盗·金蚕子」'
    },
    {
      id: 'ev_tainan', name: '太南小会问道', needCards: ['c_ch_hanli', 'c_ev_tainan'],
      effect: 'senseUp',
      story: '你在太南小会的记述中读到那个四灵根少年的行止，若有所悟——原来伪灵根，也能走这么远。',
      effectDesc: '神识永久 +8'
    },
    {
      id: 'ev_zhuji', name: '筑基之约', needCards: ['c_it_zhujidan', 'c_ch_nangong'],
      effect: 'trueEndingKey',
      story: '掌心的筑基丹温润生光。你想起传闻中那对道侣的筑基之约——凡人之躯，亦可问鼎仙途。',
      effectDesc: '获得「问鼎筑基」真结局的钥匙'
    }
  ];

  /** 主角内心独白（呈现"弱点+目标"，核心文档第三条） */
  DATA.MONOLOGUES = {
    opening: '「四灵根的伪灵根，修炼比人慢三倍，灵力比人薄一半……师父临终前说，我这辈子能摸到练气顶峰就是天大的造化。可我偏不信命。攒够身家，换一颗筑基丹——这就是我开缉妖堂的原因。现在倒好，钱通宝这混账把家底全卷跑了。」',
    breakthrough: [
      '「经脉里那点可怜的灵力又厚了一分。伪灵根怎么了？水滴石穿罢了。」',
      '「突破的滋味，比灵石入账还要痛快。筑基丹，你等着我。」',
      '「师父，你看到了吗？你说我走不远的那条路，我又往前挪了一步。」'
    ],
    settlement: [
      '「又是一个月。账要还，道也要修，两头都不能塌。」',
      '「万宝楼的人收走灵石时看我的眼神，像在看一个还能榨出油的果子。忍着。」',
      '「离筑基丹又近了一点，也可能远了一点。谁知道呢，先活过这个月再说。」'
    ],
    lowHp: '「不能死在这。伪灵根熬到今天不容易，命比赏金值钱。」',
    finalUnlock: '「钱通宝……找了你四个月。这最后一张悬赏令，我给自己开的。」'
  };

  /** 界域结算本源产出公式参数（核心文档第七条：结算是唯一核心渠道） */
  DATA.ORIGIN_RULE = {
    perBounty: 30,     // 当月每完成一张悬赏
    perCapture: 20,    // 当月每次生擒（额外加成）
    perNewCard: 5,     // 当月每张新收集卡
    diligence: 15      // 当月无违约的勤勉底薪
  };

  /** 地界人气 → 赏金加成公式：bounty * (1 + popularity / POP_DIVISOR) */
  DATA.POP_DIVISOR = 500;

  // 同时支持浏览器 <script> 与 Node require（供自动化测试使用）
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = DATA;
  } else {
    root.GAME_DATA = DATA;
  }
})(typeof window !== 'undefined' ? window : globalThis);
