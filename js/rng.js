/**
 * rng.js —— 可公开验证的伪随机数发生器
 * ------------------------------------------------------------------
 * 蓝图底线 2.5 要求“所有掉落概率、分配公式、经济数据必须可公开验证”。
 * 这里实现一个带显式种子的 mulberry32 PRNG：
 *   - 种子(seed)与“抽数计数(draws)”都存档并展示在界面上；
 *   - 任何人用相同 seed + 第 k 次抽取，都能复现出同一结果，
 *     从而验证“盲盒没有暗箱操作”。
 *
 * 设计：把 RNG 状态(seed, draws)外置到存档，本模块只提供纯函数式推进。
 */
window.ZT = window.ZT || {};

(function (ZT) {
  'use strict';

  /**
   * mulberry32：输入一个 32 位整数状态，输出 [0,1) 浮点与新状态。
   * @param {number} a 当前状态
   * @returns {{value:number,next:number}}
   */
  function mulberry32(a) {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return { value, next: a };
  }

  ZT.RNG = {
    /** 生成一个随机初始种子（仅在全新存档时调用一次） */
    makeSeed() {
      return (Math.floor(Math.random() * 0xffffffff) >>> 0);
    },

    /**
     * 推进 RNG 一步，返回 [0,1) 随机数，并就地更新 state.rng。
     * @param {object} rng {seed:number, draws:number}
     * @returns {number}
     */
    next(rng) {
      // 用 seed 与 draws 组合派生当前状态，保证可复现
      const state = (rng.seed + Math.imul(rng.draws + 1, 0x9E3779B1)) | 0;
      const r = mulberry32(state);
      rng.draws += 1;
      return r.value;
    },

    /**
     * 纯函数：给定 seed 与第 k 次抽取(从 0 开始)，复现该次随机数。
     * 供“透明验证”页校验，不修改任何状态。
     */
    peek(seed, k) {
      const state = (seed + Math.imul(k + 1, 0x9E3779B1)) | 0;
      return mulberry32(state).value;
    },

    /** 按权重对象 {key:weight} 选择一个 key */
    weightedPick(rng, weights) {
      let total = 0;
      for (const k in weights) total += weights[k];
      let roll = ZT.RNG.next(rng) * total;
      for (const k in weights) {
        roll -= weights[k];
        if (roll <= 0) return k;
      }
      return Object.keys(weights)[0];
    },
  };

})(window.ZT);
