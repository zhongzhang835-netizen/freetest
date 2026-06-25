/**
 * cultivation.js —— 修炼线：放置攒修为、境界突破
 * ------------------------------------------------------------------
 * 核心机制与蓝图底线的对应：
 *  - 底线 2.2（双线不卡死）：突破只看修为是否攒够 + 概率，绝不要求“先收集”。
 *  - 底线 2.3（失败给正反馈）：失败 → 保留多数修为 + 返还灵石 + 累积“道韵”，
 *    道韵让下次成功率更高，失败越多越接近必成，把挫败转化为期待。
 *  - 收集线“反哺”修炼：卡牌提供 修为效率 / 突破概率 加成（底线 2.4 可感知）。
 */
window.ZT = window.ZT || {};

(function (ZT) {
  'use strict';

  ZT.Cultivation = {
    /** 当前每秒自动修为产出（含卡牌修为效率加成） */
    expPerSec(state) {
      const stage = ZT.STAGES[state.stageN];
      const buff = 1 + ZT.Collection.totalBuffs(state).exp / 100;
      return stage.rate * buff;
    },

    /** 增加修为（自动/事件/丹药共用入口） */
    addExp(state, amount) {
      if (state.stageN >= ZT.STAGES.length - 1) {
        // 已飞升，封顶修为不再累积，避免数值溢出
        state.exp = ZT.STAGES[state.stageN].req;
        return;
      }
      state.exp += amount;
    },

    /** 是否已攒够修为可尝试突破 */
    canBreak(state) {
      if (state.stageN >= ZT.STAGES.length - 1) return false;
      return state.exp >= ZT.STAGES[state.stageN].req;
    },

    /** 当前突破成功率（基础 + 道韵保底 + 卡牌 + 丹药），上限 100% */
    successRate(state, withPills = 0) {
      const stage = ZT.STAGES[state.stageN];
      const cardBreak = ZT.Collection.totalBuffs(state).break; // 加法概率
      const pillBonus = withPills * 0.10; // 每颗突破丹 +10%
      const rate = stage.baseSuccess + state.daoyun + cardBreak + pillBonus;
      return Math.min(1, rate);
    },

    /**
     * 尝试突破。
     * @param {object} opts {pills:使用突破丹数, talisman:是否用护道符必成}
     * @returns {object} 结算结果，供 UI 动画/弹窗展示
     */
    attemptBreak(state, opts = {}) {
      if (!ZT.Cultivation.canBreak(state)) {
        return { ok: false, reason: 'not_ready' };
      }
      const stage = ZT.STAGES[state.stageN];

      // 消耗道具
      let usePills = Math.min(opts.pills || 0, state.pills);
      let useTalisman = !!opts.talisman && state.talisman > 0;
      const rate = useTalisman ? 1 : ZT.Cultivation.successRate(state, usePills);

      // 投骰（可验证 RNG）
      const roll = ZT.RNG.next(state.rng);
      const success = useTalisman || roll < rate;

      // 扣除道具
      state.pills -= usePills;
      if (useTalisman) state.talisman -= 1;
      state.stats.totalBreaks += 1;

      if (success) {
        const tierBefore = stage.tier;
        state.exp -= stage.req;        // 余出的修为带入下一阶
        if (state.exp < 0) state.exp = 0;
        state.daoyun = 0;              // 道韵清零
        state.stageN += 1;
        const newStage = ZT.STAGES[state.stageN];

        // 进入全新大境界 → 结算星筹（表现获取，透明记账）
        let starchipGained = 0;
        if (newStage.tier > state.maxTier) {
          state.maxTier = newStage.tier;
          starchipGained = newStage.tier * 5;
          ZT.Economy.grantStarchip(
            state, '突破新大境界：' + newStage.realmName,
            starchipGained, '大境界序号(' + newStage.tier + ') × 5'
          );
        }

        return {
          ok: true, success: true, roll, rate,
          from: stage.fullName, to: newStage.fullName,
          newTier: newStage.tier, tierUp: newStage.tier > tierBefore,
          starchipGained, usedTalisman: useTalisman, usedPills: usePills,
        };
      }

      // —— 失败：必给正反馈（底线 2.3）——
      const c = ZT.CONFIG.cultivation;
      state.stats.totalFails += 1;
      let refund = c.failRefund;
      if (state.cards['hanli']) refund = Math.max(refund, 0.85); // 韩立被动：返还更多
      const lostExp = Math.floor(stage.req * (1 - refund));
      state.exp = Math.max(0, state.exp - lostExp);
      state.daoyun += c.daoyunPerFail; // 永久保底累加
      const stoneBack = Math.floor(stage.req * c.failStoneRate);
      state.stone += stoneBack;        // 失败也产出灵石，绝不空耗

      return {
        ok: true, success: false, roll, rate,
        at: stage.fullName, lostExp, stoneBack,
        daoyun: state.daoyun, usedPills: usePills,
      };
    },

    /** 文字描述当前进度百分比 */
    progressPct(state) {
      const stage = ZT.STAGES[state.stageN];
      if (state.stageN >= ZT.STAGES.length - 1) return 100;
      return Math.min(100, (state.exp / stage.req) * 100);
    },
  };

})(window.ZT);
