/**
 * collection.js —— 机缘线：卡牌图鉴、盲盒抽卡、升星、增益聚合
 * ------------------------------------------------------------------
 * 与蓝图底线的对应：
 *  - 底线 2.4（收集可感知）：totalBuffs() 把所有卡牌增益聚合成六维总值，
 *    UI 在战斗面板/突破界面直接展示，玩家“看得见”收集的意义。
 *  - 底线 2.3（不如意给回报）：保底（soft/hard pity）+ 重复卡升星/转灵石，
 *    任何一抽都不会“零回报”。
 *  - 底线 2.5（透明）：抽卡用可验证 RNG，记录种子与抽数，结果可复现。
 */
window.ZT = window.ZT || {};

(function (ZT) {
  'use strict';

  ZT.Collection = {
    /** 根据拥有张数计算星级(1..5) */
    starOf(copies) {
      const th = ZT.CONFIG.star.thresholds;
      let star = 0;
      for (let i = 0; i < th.length; i++) if (copies >= th[i]) star = i + 1;
      return star;
    },

    /** 该卡某项数值增益经星级放大后的值 */
    scaledBuff(card, copies, key) {
      const base = (card.buffs && card.buffs[key]) || 0;
      if (!base) return 0;
      const star = ZT.Collection.starOf(copies);
      return base * (1 + ZT.CONFIG.star.buffPerStar * (star - 1));
    },

    /**
     * 聚合所有已拥有卡牌的六维增益。
     * @returns {{power:number,break:number,exp:number,stone:number,fortune:number}}
     */
    totalBuffs(state) {
      const out = { power: 0, break: 0, exp: 0, stone: 0, fortune: 0 };
      for (const id in state.cards) {
        const copies = state.cards[id];
        const card = ZT.CARD_INDEX[id];
        if (!card || copies <= 0) continue;
        out.power += ZT.Collection.scaledBuff(card, copies, 'power');
        out.break += ZT.Collection.scaledBuff(card, copies, 'break');
        out.exp += ZT.Collection.scaledBuff(card, copies, 'exp');
        out.stone += ZT.Collection.scaledBuff(card, copies, 'stone');
        out.fortune += ZT.Collection.scaledBuff(card, copies, 'fortune');
      }
      // 掌天瓶被动：修为/灵石额外 +40%
      if (state.cards['zhangtianping']) { out.exp += 40; out.stone += 40; }
      // 大衍神君被动：机缘点翻倍
      if (state.cards['dayan']) out.fortune *= 2;
      return out;
    },

    /** 机缘点（用于事件解锁） */
    fortunePoints(state) {
      return Math.floor(ZT.Collection.totalBuffs(state).fortune);
    },

    /** 获得一张卡：增加张数，返回 {card, isNew, starUp, star, dupStone} */
    addCard(state, cardId) {
      const card = ZT.CARD_INDEX[cardId];
      if (!card) return null;
      const before = state.cards[cardId] || 0;
      const beforeStar = ZT.Collection.starOf(before);
      const isNew = before === 0;
      const maxCopies = ZT.CONFIG.star.thresholds[ZT.CONFIG.star.thresholds.length - 1];

      let dupStone = 0;
      if (before >= maxCopies) {
        // 已满星：重复卡转灵石（非零回报）
        dupStone = ZT.CONFIG.star.dupStone[card.rarity] || 30;
        state.stone += dupStone;
      } else {
        state.cards[cardId] = before + 1;
      }
      const after = state.cards[cardId] || before;
      const afterStar = ZT.Collection.starOf(after);
      return { card, isNew, starUp: afterStar > beforeStar, star: afterStar, dupStone };
    },

    /**
     * 抽一次盲盒。处理 soft/hard 双重保底。
     * @param {string} poolKey 'lingji' | 'xianyuan'
     * @returns {object|null} 抽卡结果（含验证信息），资源不足返回 null
     */
    drawOne(state, poolKey) {
      const pool = ZT.CONFIG.gacha[poolKey];
      const currencyKind = pool.currency === 'stone' ? 'stone' : 'origin';
      if (!ZT.Economy.spend(state, currencyKind, pool.cost)) return null;

      const pity = state.gachaPity[poolKey];
      const drawIndex = state.rng.draws; // 本次抽取在 RNG 序列中的位置（可验证）

      // 决定稀有度：先判硬保底，再判软保底，否则按权重
      let rarity;
      pity.sinceHard += 1;
      pity.sinceSoft += 1;
      if (pity.sinceHard >= pool.pity.hard) {
        rarity = pool.pity.hardRarity;
      } else if (pity.sinceSoft >= pool.pity.soft) {
        rarity = pool.pity.softRarity;
        ZT.RNG.next(state.rng); // 仍推进一次 RNG，保持序列一致
      } else {
        rarity = ZT.RNG.weightedPick(state.rng, pool.rates);
      }

      // 命中软保底稀有度或更高 → 重置软保底；命中硬保底稀有度 → 重置硬保底
      const ord = ZT.RARITY[rarity].order;
      if (ord >= ZT.RARITY[pool.pity.softRarity].order) pity.sinceSoft = 0;
      if (ord >= ZT.RARITY[pool.pity.hardRarity].order) pity.sinceHard = 0;

      // 从该稀有度的卡池中挑一张
      const candidates = ZT.CARDS.filter((c) => c.rarity === rarity);
      const pickRoll = ZT.RNG.next(state.rng);
      const card = candidates[Math.floor(pickRoll * candidates.length)] || candidates[0];

      const result = ZT.Collection.addCard(state, card.id);
      state.stats.totalDraws += 1;

      const record = {
        t: Date.now(), pool: poolKey, drawIndex,
        seed: state.rng.seed, cardId: card.id, name: card.name,
        rarity, isNew: result.isNew, star: result.star, dupStone: result.dupStone,
      };
      state.gachaHistory.unshift(record);
      if (state.gachaHistory.length > 100) state.gachaHistory.pop();

      return Object.assign({ pool: poolKey }, record, result);
    },

    /** 抽十连 */
    drawTen(state, poolKey) {
      const results = [];
      for (let i = 0; i < 10; i++) {
        const r = ZT.Collection.drawOne(state, poolKey);
        if (!r) break; // 资源不足提前结束
        results.push(r);
      }
      return results;
    },
  };

})(window.ZT);
