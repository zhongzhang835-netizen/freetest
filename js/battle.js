/**
 * battle.js —— 战斗线：血色禁地爬塔（放置自动战斗）
 * ------------------------------------------------------------------
 * 蓝图设定：放置挂机，玩家不直接操作战斗，采用“爬塔式”层级。
 * 机制：
 *  - 战力 = 境界战力 ×（1 + 卡牌战力加成%）。
 *  - 在线时每隔若干秒结算一层：战力 ≥ 层需求则胜，产出灵石并进层。
 *  - 离线按时长批量推进（见 offlineClimb）。
 *  - 每 10 层里程碑首次达成结算星筹（表现获取，透明）。
 */
window.ZT = window.ZT || {};

(function (ZT) {
  'use strict';

  ZT.Battle = {
    /** 玩家当前总战力（境界 + 卡牌加成），收集可感知（底线 2.4） */
    combatPower(state) {
      const stage = ZT.STAGES[state.stageN];
      const buff = 1 + ZT.Collection.totalBuffs(state).power / 100;
      return Math.floor(stage.power * buff);
    },

    /** 第 f 层所需战力 */
    floorReq(f) {
      const t = ZT.CONFIG.tower;
      return Math.floor(t.reqBase * Math.pow(t.reqGrowth, f - 1));
    },

    /** 第 f 层灵石奖励（含噬金虫被动 +20%/层、卡牌灵石产出加成） */
    floorReward(state, f) {
      const t = ZT.CONFIG.tower;
      let stone = t.stoneBase * Math.pow(t.stoneGrowth, f - 1);
      stone *= 1 + ZT.Collection.totalBuffs(state).stone / 100;
      if (state.cards['shijinchong']) stone *= 1.2;
      return Math.floor(stone);
    },

    /** 每层结算所需秒数（血色禁地被动加速） */
    secsPerFloor(state) {
      let s = ZT.CONFIG.tower.secsPerFloor;
      if (state.cards['xueselindi']) s *= 0.7;
      return s;
    },

    /** 里程碑结算：返回新获得的星筹（透明记账） */
    checkMilestone(state) {
      const every = ZT.CONFIG.tower.milestoneEvery;
      const reached = Math.floor(state.tower.maxFloor / every) * every;
      let gained = 0;
      for (let m = every; m <= reached; m += every) {
        if (!state.tower.milestones[m]) {
          state.tower.milestones[m] = true;
          const sc = (m / every) * 2;
          gained += sc;
          ZT.Economy.grantStarchip(
            state, '爬塔里程碑：第 ' + m + ' 层',
            sc, '(层数 ' + m + ' ÷ 10) × 2'
          );
        }
      }
      return gained;
    },

    /**
     * 尝试结算当前层一次（在线主循环调用）。
     * @returns {object|null} 战斗结果，未到结算时间返回 null
     */
    tick(state, dt) {
      state.tower.progress += dt;
      const need = ZT.Battle.secsPerFloor(state);
      if (state.tower.progress < need) return null;
      state.tower.progress = 0;

      const f = state.tower.floor;
      const req = ZT.Battle.floorReq(f);
      const power = ZT.Battle.combatPower(state);
      const boss = ZT.TOWER_BOSSES[(f - 1) % ZT.TOWER_BOSSES.length];

      if (power >= req) {
        const reward = ZT.Battle.floorReward(state, f);
        state.stone += reward;
        if (f > state.tower.maxFloor) state.tower.maxFloor = f;
        state.tower.floor += 1;
        const sc = ZT.Battle.checkMilestone(state);
        return { win: true, floor: f, boss, power, req, reward, starchip: sc };
      }
      // 战力不足：停在本层，给出明确反馈（去突破/抽卡变强）
      return { win: false, floor: f, boss, power, req };
    },

    /**
     * 离线批量推进：在给定秒数内尽可能多地通关。
     * 为避免离线无限刷，遇到打不过的层即停止。
     */
    offlineClimb(state, secs) {
      const per = ZT.Battle.secsPerFloor(state);
      let budget = Math.floor(secs / per);
      let totalStone = 0, floorsGained = 0;
      while (budget-- > 0) {
        const f = state.tower.floor;
        if (ZT.Battle.combatPower(state) < ZT.Battle.floorReq(f)) break;
        totalStone += ZT.Battle.floorReward(state, f);
        if (f > state.tower.maxFloor) state.tower.maxFloor = f;
        state.tower.floor += 1;
        floorsGained++;
      }
      state.stone += totalStone;
      ZT.Battle.checkMilestone(state);
      return { totalStone, floorsGained };
    },

    /** 玩家手动“重置到指定层”——允许回退去刷低层灵石（QoL） */
    setFloor(state, f) {
      f = Math.max(1, Math.min(f, state.tower.maxFloor + 1));
      state.tower.floor = f;
      state.tower.progress = 0;
    },
  };

})(window.ZT);
