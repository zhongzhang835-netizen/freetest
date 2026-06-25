/**
 * economy.js —— 经济系统：灵石/本源/星筹、商店、星筹账本
 * ------------------------------------------------------------------
 * 三种资源各司其职，呼应蓝图“双货币 + 放置资源”的设定：
 *   - 灵石(stone)：放置 + 爬塔产出的软通货，用于灵机盲盒、突破丹。
 *   - 本源(origin)：跨赛季硬通货，可“悟道打赏”模拟充值，用于仙缘盲盒、护道符。
 *   - 星筹(starchip)：仅靠“游戏表现”获取，绝不可充值（底线 2.5），全程记账透明。
 */
window.ZT = window.ZT || {};

(function (ZT) {
  'use strict';

  ZT.Economy = {
    /** 当前每秒放置灵石产出（含卡牌灵石产出加成） */
    stonePerSec(state) {
      const c = ZT.CONFIG.economy;
      const tier = ZT.STAGES[state.stageN].tier;
      const base = c.idleStonePerSec * Math.pow(c.idleStoneGrowth, tier);
      const buff = 1 + ZT.Collection.totalBuffs(state).stone / 100;
      return base * buff;
    },

    /**
     * 记一笔星筹（唯一的星筹入口），写入账本以保证透明。
     * @param {string} source 来源描述
     * @param {number} amount 数量
     * @param {string} formula 计算公式（展示用）
     */
    grantStarchip(state, source, amount, formula) {
      amount = Math.floor(amount);
      if (amount <= 0) return;
      state.starchip += amount;
      state.starchipLedger.unshift({
        t: Date.now(), source, amount, formula,
      });
      if (state.starchipLedger.length > 200) state.starchipLedger.pop();
    },

    /** 模拟充值：仅产出本源，绝不产出星筹（底线 2.5 的代码级保证） */
    recharge(state) {
      const amt = ZT.CONFIG.economy.rechargePack;
      state.origin += amt;
      state.stats.recharge += amt;
      // 注意：此处刻意不调用 grantStarchip，充值与星筹完全隔离。
      return amt;
    },

    /** 花费资源；够则扣除返回 true */
    spend(state, kind, amount) {
      if (state[kind] < amount) return false;
      state[kind] -= amount;
      return true;
    },

    /** 商店：购买突破丹（灵石）/ 护道符（本源） */
    shop: {
      pillPrice(state) {
        // 价格随境界缓涨，避免后期白菜价
        const tier = ZT.STAGES[state.stageN].tier;
        return Math.floor(150 * Math.pow(1.25, tier));
      },
      talismanPrice() { return 20; }, // 本源
      buyPill(state, n = 1) {
        const price = ZT.Economy.shop.pillPrice(state) * n;
        if (!ZT.Economy.spend(state, 'stone', price)) return false;
        state.pills += n;
        return true;
      },
      buyTalisman(state, n = 1) {
        const price = ZT.Economy.shop.talismanPrice() * n;
        if (!ZT.Economy.spend(state, 'origin', price)) return false;
        state.talisman += n;
        return true;
      },
    },
  };

})(window.ZT);
