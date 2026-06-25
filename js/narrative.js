/**
 * narrative.js —— 事件叙事 + 成就系统
 * ------------------------------------------------------------------
 * 事件是“网状结构”：每个事件有解锁条件（境界/卡牌/机缘点/爬塔层/前置事件），
 * 满足后可“经历”，播放故事文本并发放奖励，部分事件提供互动选择（互动小说感）。
 *
 * 重要：事件只“给”增益与故事，绝不作为突破的硬前置（底线 2.2）。
 * 失败友好：事件无“失败”态，是稳定正反馈来源（底线 2.3）。
 */
window.ZT = window.ZT || {};

(function (ZT) {
  'use strict';

  ZT.Narrative = {
    /** 判断单个事件是否满足解锁条件 */
    isUnlocked(state, ev) {
      const u = ev.unlock || {};
      if (u.tier != null) {
        if (ZT.STAGES[state.stageN].tier < u.tier) return false;
      }
      if (u.condCheck && u.condCheck.stageN != null) {
        if (state.stageN < u.condCheck.stageN) return false;
      }
      if (u.fortune != null && ZT.Collection.fortunePoints(state) < u.fortune) return false;
      if (u.floor != null && state.tower.maxFloor < u.floor) return false;
      if (u.cards) {
        for (const cid of u.cards) if (!state.cards[cid]) return false;
      }
      if (u.events) {
        for (const eid of u.events) if (!(state.events[eid] && state.events[eid].done)) return false;
      }
      return true;
    },

    /** 事件状态：locked / available / done */
    statusOf(state, ev) {
      if (state.events[ev.id] && state.events[ev.id].done) return 'done';
      return ZT.Narrative.isUnlocked(state, ev) ? 'available' : 'locked';
    },

    /** 发放一组奖励（事件/选择共用），返回奖励摘要文本数组 */
    applyReward(state, reward) {
      const lines = [];
      if (!reward) return lines;
      if (reward.stone) { state.stone += reward.stone; lines.push('灵石 +' + reward.stone); }
      if (reward.origin) { state.origin += reward.origin; lines.push('本源 +' + reward.origin); }
      if (reward.fortune) { /* 机缘点来自卡牌，此处作为额外故事奖励暂以灵石映射 */ }
      if (reward.exp) {
        const add = ZT.STAGES[state.stageN].req * reward.exp;
        ZT.Cultivation.addExp(state, add);
        lines.push('修为 +' + Math.floor(add));
      }
      if (reward.cards) {
        reward.cards.forEach((cid) => {
          const r = ZT.Collection.addCard(state, cid);
          if (r) lines.push('获得机缘【' + r.card.name + '】' + (r.isNew ? '（新）' : (r.starUp ? '（升星★' + r.star + '）' : '（重复→灵石+' + r.dupStone + '）')));
        });
      }
      if (reward.starchip) {
        ZT.Economy.grantStarchip(state, '完成事件奖励', reward.starchip, '事件固定星筹');
        lines.push('星筹 +' + reward.starchip);
      }
      return lines;
    },

    /**
     * 经历一个事件（无选择的事件直接结算）。
     * 有选择的事件需先 startEvent 展示，再 chooseEvent 结算。
     */
    experience(state, eventId) {
      const ev = ZT.EVENTS.find((e) => e.id === eventId);
      if (!ev) return null;
      if (ZT.Narrative.statusOf(state, ev) !== 'available') return null;
      const lines = ZT.Narrative.applyReward(state, ev.reward);
      // 若无互动选择，立即标记完成
      if (!ev.choices) {
        state.events[ev.id] = { done: true };
      }
      return { ev, lines, needChoice: !!ev.choices };
    },

    /** 结算互动选择并标记事件完成 */
    chooseEvent(state, eventId, choiceIndex) {
      const ev = ZT.EVENTS.find((e) => e.id === eventId);
      if (!ev || !ev.choices) return null;
      if (state.events[ev.id] && state.events[ev.id].done) return null;
      const choice = ev.choices[choiceIndex];
      if (!choice) return null;
      const lines = ZT.Narrative.applyReward(state, choice.reward);
      state.events[ev.id] = { done: true };
      return { ev, choice, lines };
    },
  };

  ZT.Achievements = {
    /** 扫描全部成就，发放新达成的奖励与称号，返回新达成列表 */
    check(state) {
      const newly = [];
      ZT.ACHIEVEMENTS.forEach((a) => {
        if (state.achievements[a.id]) return;
        if (a.check(state)) {
          state.achievements[a.id] = true;
          if (a.title && state.titles.indexOf(a.title) < 0) state.titles.push(a.title);
          if (a.starchip) {
            ZT.Economy.grantStarchip(state, '成就：' + a.name, a.starchip, '成就固定星筹');
          }
          newly.push(a);
        }
      });
      return newly;
    },
  };

})(window.ZT);
