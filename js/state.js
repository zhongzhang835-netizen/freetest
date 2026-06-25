/**
 * state.js —— 游戏状态、存档/读档、离线收益结算
 * ------------------------------------------------------------------
 * 单一数据源（single source of truth）：整个游戏只有一份 ZT.state。
 * 所有系统模块读写这份状态，UI 只负责把它渲染出来。
 *
 * 存档策略：localStorage（无后端，呼应技术约束 2）。每隔数秒自动保存。
 */
window.ZT = window.ZT || {};

(function (ZT) {
  'use strict';

  /** 构造一份全新存档 */
  function createNewState() {
    return {
      version: ZT.CONFIG.version,
      createdAt: Date.now(),
      lastSeen: Date.now(),

      // RNG（可验证）
      rng: { seed: ZT.RNG.makeSeed(), draws: 0 },

      // 修炼线
      stageN: 0,            // 当前小境界序号
      exp: 0,               // 当前修为（朝下一阶累积）
      daoyun: 0,            // 道韵保底（失败累加，成功清零）
      maxTier: 0,           // 已结算星筹的最高大境界
      pills: 0,             // 突破丹数量
      talisman: 0,          // 护道符数量（必定成功）

      // 经济
      stone: 0,             // 灵石
      origin: 100,          // 本源（赠送一点开局体验）
      starchip: 0,          // 星筹
      starchipLedger: [],   // 星筹账本（透明）

      // 机缘 / 卡牌：{cardId: 拥有张数}
      cards: {},

      // 盲盒保底计数：{poolKey:{sinceSoft, sinceHard}}
      gachaPity: {
        lingji: { sinceSoft: 0, sinceHard: 0 },
        xianyuan: { sinceSoft: 0, sinceHard: 0 },
      },
      gachaHistory: [],     // 近期抽卡记录（透明 + 验证）

      // 爬塔
      tower: { floor: 1, maxFloor: 0, progress: 0, milestones: {} },

      // 事件
      events: {},           // {eventId: {done:true}}

      // 成就 / 称号
      achievements: {},     // {achId:true}
      titles: [],           // 已获称号

      // 统计
      stats: { totalDraws: 0, totalBreaks: 0, totalFails: 0, recharge: 0 },

      // 设置
      settings: { autoBreak: false },
    };
  }

  ZT.State = {
    create: createNewState,

    /** 读档；不存在或损坏则新建 */
    load() {
      try {
        const raw = localStorage.getItem(ZT.CONFIG.saveKey);
        if (!raw) return createNewState();
        const data = JSON.parse(raw);
        if (!data || data.version !== ZT.CONFIG.version) {
          // 版本不兼容：保守起见新建（演示项目，不做迁移）
          return createNewState();
        }
        return data;
      } catch (e) {
        console.warn('[读档失败] 已重置存档：', e);
        return createNewState();
      }
    },

    /** 存档 */
    save(state) {
      try {
        state.lastSeen = Date.now();
        localStorage.setItem(ZT.CONFIG.saveKey, JSON.stringify(state));
      } catch (e) {
        console.warn('[存档失败]：', e);
      }
    },

    /** 清档（重新开始） */
    reset() {
      localStorage.removeItem(ZT.CONFIG.saveKey);
    },

    /**
     * 离线结算：根据离线时长，补发修为与灵石，并自动推进爬塔。
     * 返回结算摘要，供 UI 弹窗展示（“归来奖励”）。
     */
    settleOffline(state) {
      const now = Date.now();
      const elapsedMs = Math.max(0, now - (state.lastSeen || now));
      let capHours = ZT.CONFIG.economy.offlineCapHours;
      if (state.cards['yinyue']) capHours += 2; // 银月被动
      const capMs = capHours * 3600 * 1000;
      const effMs = Math.min(elapsedMs, capMs);
      const secs = effMs / 1000;
      if (secs < 5) return null; // 短暂离开不弹窗

      const before = { stone: state.stone, exp: state.exp, floor: state.tower.maxFloor };

      // 修为与灵石按当前速率补发（离线按 60% 效率，避免完全挂机最优）
      const expRate = ZT.Cultivation.expPerSec(state);
      const stoneRate = ZT.Economy.stonePerSec(state);
      const offlineFactor = 0.6;
      const gainExp = expRate * secs * offlineFactor;
      const gainStone = Math.floor(stoneRate * secs * offlineFactor);
      ZT.Cultivation.addExp(state, gainExp);
      state.stone += gainStone;

      // 离线爬塔：按可挑战层数推进（不弹太多日志）
      const floorsBefore = state.tower.maxFloor;
      ZT.Battle.offlineClimb(state, secs * offlineFactor);
      const floorsGained = state.tower.maxFloor - floorsBefore;

      return {
        seconds: Math.floor(secs),
        cappedHours: capHours,
        gainExp: Math.floor(gainExp),
        gainStone,
        floorsGained,
        towerStoneNote: floorsGained > 0 ? '（含爬塔掉落）' : '',
        before,
      };
    },
  };

})(window.ZT);
