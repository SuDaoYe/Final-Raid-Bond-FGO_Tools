(function (root) {
  "use strict";

  const sum = (values) => values.reduce((a, b) => a + b, 0);
  const attributes = {sky: "天", earth: "地", human: "人", star: "星", beast: "兽"};
  const classes = {
    saber: "剑", archer: "弓", lancer: "枪", rider: "骑", caster: "术",
    assassin: "杀", berserker: "狂", shielder: "盾", ruler: "裁", avenger: "仇",
    alterEgo: "AE", moonCancer: "月", foreigner: "降临者", pretender: "伪装者",
    beast: "兽", demonGodPillar: "魔神柱", unknown: "无相性",
  };
  const traitPresets = {chaoticSeven:{label:"混沌且七骑士", traits:[301,2858]}};

  function hasTrait(traits, id) {
    return id < 0 ? !traits.includes(-id) : traits.includes(id);
  }

  function matches(traits, groups) {
    return !groups.length || groups.some((group) => group.every((id) => hasTrait(traits, id)));
  }

  function fold(value) {
    return String(value ?? "").normalize("NFKC").trim().toLowerCase();
  }

  function compactName(value) {
    return fold(value).replace(/[\p{P}\p{Z}\s]+/gu, "");
  }

  function editDistanceToPart(query, name) {
    let earlier;
    let previous = Array(name.length+1).fill(0);
    for (let i=1;i<=query.length;i+=1) {
      const row=[i];
      for (let j=1;j<=name.length;j+=1) {
        row[j]=Math.min(row[j-1]+1,previous[j]+1,previous[j-1]+Number(query[i-1]!==name[j-1]));
        if (i>1&&j>1&&query[i-1]===name[j-2]&&query[i-2]===name[j-1]) {
          row[j]=Math.min(row[j],earlier[j-2]+1);
        }
      }
      earlier=previous;
      previous=row;
    }
    return Math.min(...previous);
  }

  function nameScore(query, name) {
    if (!name) return Infinity;
    if (name===query) return 0;
    if (name.startsWith(query)) return 10;
    if (name.includes(query)) return 20;
    if (query.length>1) {
      let position=-1;
      const start=name.indexOf(query[0]);
      for (const char of query) {
        position=name.indexOf(char,position+1);
        if (position<0) break;
      }
      if (position>=0) return 30+Math.min(8,position-start+1-query.length);
    }
    if (query.length<3 || name.length<query.length-2) return Infinity;
    const distance=editDistanceToPart(query,name);
    return distance<=(query.length>=6?2:1)?40+distance:Infinity;
  }

  function searchServantNames(servants, term) {
    const normalized=fold(term).replace(/^(?:no\.?|从者|图鉴)\s*(?=\d)/,"");
    const qualifier=Object.entries(classes).find(([,label])=>normalized.startsWith(fold(label)+"阶"));
    const query=compactName(qualifier?normalized.slice(fold(qualifier[1]).length+1):normalized);
    const candidates=qualifier?servants.filter((s)=>s.class===qualifier[0]):servants;
    if (!query) return candidates;
    const number=/^\d+$/.test(query)?query.replace(/^0+(?=\d)/,""):"";
    return candidates.map((s)=>{
      const id=String(s.id);
      const score=number?(id===number?0:id.startsWith(number)?10:Infinity)
        :Math.min(...[s.name,s.native,...(s.aliases||[])].map((name)=>nameScore(query,compactName(name))));
      return {s,score};
    }).filter(({score})=>Number.isFinite(score)).sort((a,b)=>a.score-b.score||a.s.id-b.s.id).map(({s})=>s);
  }

  function bondEligible(servant, card) {
    return Boolean(card?.effects.flat().some((effect) =>
      (effect.rate > 0 || effect.flat > 0) && matches(servant.traits, effect.groups)));
  }

  function conditionMatches(servant, condition, cards) {
    if (Array.isArray(condition.rules)) {
      if (!condition.rules.length) return true;
      return condition.op === "or"
        ? condition.rules.some((rule) => conditionMatches(servant, rule, cards))
        : condition.rules.every((rule) => conditionMatches(servant, rule, cards));
    }
    const {kind, value} = condition;
    switch (kind) {
      case "trait": return hasTrait(servant.traits, Number(value));
      case "preset": return traitPresets[value]?.traits?.every((id) => hasTrait(servant.traits, id)) || false;
      case "ce": return bondEligible(servant, cards.get(Number(value)));
      case "class": return servant.class === value;
      case "attribute": return servant.attribute === value;
      case "rarity": return servant.rarity === Number(value);
      case "npMode": return (servant.npModes || []).includes(value);
      case "npCard": return (servant.npCards || []).includes(Number(value));
      default: return false;
    }
  }

  function filterServants(servants, {term = "", servantId, job = "", rarity = "", attribute = "", groups = [], expression}, cards = new Map()) {
    const matchesName=servantId?servants.filter((s)=>s.id===Number(servantId)):searchServantNames(servants,term);
    return matchesName.filter((s) =>
      (!job || job === s.class) && (!rarity || Number(rarity) === s.rarity) &&
      (!attribute || attribute === s.attribute) &&
      groups.every((group) => !group.length || group.some((id) => s.traits.includes(id))) &&
      (!expression || conditionMatches(s, expression, cards)));
  }

  function conditionGaps(servant, expression, cards) {
    if (!expression || conditionMatches(servant, expression, cards)) return [];
    if (!expression.rules) return [expression];
    if (expression.op === "and" || expression.rules.length === 1) {
      return expression.rules.flatMap((rule) => conditionGaps(servant, rule, cards));
    }
    return [expression];
  }

  function searchCandidates(servants, filters, cards = new Map()) {
    const {expression, ...base} = filters;
    const full = [];
    const near = [];
    for (const servant of filterServants(servants, base, cards)) {
      const missing = conditionGaps(servant, expression, cards);
      if (missing.length) near.push({servant, missing});
      else full.push(servant);
    }
    near.sort((a,b) => a.missing.length - b.missing.length || b.servant.id - a.servant.id);
    return {full, near};
  }

  function bondPoints(base, {front, supportFront, frontBonus, rate, flat, rateCap}) {
    const position = frontBonus ? (front ? 200 : 0) + (supportFront ? 40 : 0) : 0;
    const adjusted = Math.floor(base * (1000 + position) / 1000);
    return Math.max(0, Math.floor(adjusted * (1000 + Math.min(rateCap, rate)) / 1000) + flat);
  }

  function raidBudget(config) {
    const byAp = config.ap > 0 && config.apBudget > 0 ? Math.floor(config.apBudget / config.ap) : Infinity;
    const byTime = config.minutes > 0 ? Math.floor(config.minutes * 60 / config.seconds) : Infinity;
    const runs = Math.min(config.runs || 1, byAp, byTime);
    const tea = Math.min(runs, config.tea);
    return {runs, tea, ap: runs * config.ap, seconds: runs * config.seconds};
  }

  function activeEffects(card, event, support) {
    if (!card) return [];
    const version = card.mlb ? 1 : 0;
    const effects = support && card.supportEffects ? card.supportEffects[version] : card.effects[version];
    return effects.filter((effect) => !effect.event || effect.event === event).map((effect) => {
      if (!support || card.supportEffects || card.id !== 910) return effect;
      return {...effect, rate: effect.rate * 3};
    });
  }

  function servantForm(servant, key) {
    const form = servant?.forms?.find((f) => f.form === key) || servant?.forms?.[0];
    return form ? {...servant,...form} : servant;
  }

  function formBondRate(servant, quest) {
    const passive = servant?.bondPassive;
    return passive && passive.fields.some((id) => quest?.fields?.includes(id)) ? passive.rate : 0;
  }

  function resolveBondInputs(data, config) {
    const servants = new Map(data.servants.map((s) => [s.id, s]));
    const quest = data.quests.find((q) => q.id === config.quest);
    const ces = new Map(data.ces.map((c) => [c.id, c]));
    const normal = new Set(config.unmlb || []);
    const card = (id, mlb = !normal.has(id)) => ces.has(id) ? {...ces.get(id), mlb} : null;
    const bondCard = (servant, id) => {
      if (!id) return null;
      const found = servant?.bondGear?.find((item) => item.id === id);
      if (!found) throw new Error("专属绊礼装应属于装备它的冠位从者。");
      return {...found, cost:0, mlb:true};
    };
    const rows = config.rows.map((row) => {
      const servant = servantForm(servants.get(row.id),row.id === 1 && quest?.mashForm ? quest.mashForm : row.form);
      const lockedCard = row.lockedCe === -1
        ? {id:-row.id, name:"自定义战斗礼装", cost:row.combatCost ?? 12, effects:[[],[]]}
        : card(row.lockedCe);
      const grand = config.grand && row.grand && ["front","back"].includes(row.position);
      return {...row, servant, lockedCard, enabled:row.position !== "off",
        teamBondRate:row.journey === false ? 0 : formBondRate(servant,quest),
        rewardCard:grand ? card(row.lockedGrandCe) : null,
        dedicatedCard:grand ? bondCard(servant,row.bondCe) : null,
        position:row.position === "off" ? "auto" : row.position || "auto"};
    });
    const cards = config.cards.map((id) => card(id)).filter(Boolean);
    const supportGrand = config.support !== "none" && config.grand && config.supportGrand;
    const supportCards = config.support === "none" ? [] : [
      card(config.supportPrimary, config.supportMlb),
      supportGrand ? card(config.supportSecondary, config.supportMlb2) : null,
    ];
    const dedicatedCard = supportGrand ? bondCard(servants.get(config.supportServant),config.supportBondCe) : null;
    return {rows, cards, support:{position:config.support, grand:Boolean(supportGrand), cards:supportCards, dedicatedCard}};
  }

  function loadouts(cards, locked, normalSlots, grandSlots, minCost, config, visit) {
    const count = normalSlots + grandSlots - locked.length;
    const groups = new Map();
    for (const card of cards) {
      const effects = activeEffects(card, config.event, false);
      if (!effects.some((e) => e.rate || e.flat)) continue;
      const key = JSON.stringify([card.cost, effects]);
      if (!groups.has(key)) groups.set(key, {effects, cards: []});
      groups.get(key).cards.push(card);
    }
    const sorted = [...groups.values()].sort((a, b) => {
      const rank = (g) => sum(g.effects.map((e) => e.rate + e.flat * 1000 / Math.max(1, config.base)));
      return rank(b) - rank(a);
    });
    let examined = 0;
    let complete = true;
    function explore(start, picked) {
      if (examined >= config.searchLimit) {
        complete = false;
        return;
      }
      const descending = picked.slice().sort((a, b) => b.cost - a.cost);
      const extra = descending.slice(0, grandSlots);
      const paid = descending.slice(grandSlots);
      const cost = sum(paid.map((c) => c.cost)) + sum(locked.map((c) => c.cost));
      if (cost + minCost > config.cost) return;
      examined += 1;
      visit({extra, paid, cost});
      if (picked.length >= count) return;
      for (let i = start; i < sorted.length && complete; i += 1) {
        const group = sorted[i];
        for (let n = 1; n <= Math.min(count - picked.length, group.cards.length) && complete; n += 1) {
          explore(i + 1, picked.concat(group.cards.slice(0, n)));
        }
      }
    }
    explore(0, []);
    return {complete, examined};
  }

  function optimizeBond(rows, cards, support, config) {
    const optionalBonus = rows.find((row) => row.enabled !== false && row.position === "auto" && row.teamBondRate);
    if (optionalBonus) {
      const alternatives = [{...optionalBonus, enabled:false},
        {...optionalBonus, position:"front"}, {...optionalBonus, position:"back"}];
      const results = [];
      let failure;
      for (const candidate of alternatives) {
        try {
          results.push(optimizeBond(rows.map((row) => row === optionalBonus ? candidate : row),cards,support,config));
        } catch (error) {
          failure = error;
        }
      }
      if (!results.length) throw failure;
      results.sort((a,b) => b.score-a.score || b.useful-a.useful || b.members.length-a.members.length || a.cost-b.cost);
      return {...results[0], complete:results.every((r) => r.complete), examined:sum(results.map((r) => r.examined))};
    }
    const budget = raidBudget(config);
    if (!budget.runs) throw new Error("AP 或可刷时间不足以打一局。");
    const available = rows.filter((row) => row.enabled !== false);
    if (!available.length) throw new Error("请至少加入一名可用从者。");
    const locked = available.filter((row) => row.position !== "auto");
    const optional = available.filter((row) => row.position === "auto");
    const supportFront = support.position === "front";
    const frontSlots = supportFront ? 2 : 3;
    const backSlots = support.position === "back" ? 2 : 3;
    const maxOwn = support.position === "none" ? 6 : 5;
    const frontLocked = locked.filter((row) => row.position === "front").length;
    const backLocked = locked.length - frontLocked;
    if (frontLocked > frontSlots || backLocked > backSlots) throw new Error("锁定的前排或后排人数超出了可用位置。");

    const grand = config.grand ? locked.filter((row) => row.grand) : [];
    const openGrand = grand.filter((row) => !row.rewardCard && row.lockedGrandCe !== -2);
    const normalLocks = locked.map((row) => row.lockedCard).filter(Boolean);
    const rewardLocks = grand.map((row) => row.rewardCard).filter(Boolean);
    const lockedCards = normalLocks.concat(rewardLocks);
    if (new Set(lockedCards.map((card) => card.id)).size !== lockedCards.length) {
      throw new Error("多个礼装位锁定了同一张自有礼装。");
    }
    if (support.cards.filter(Boolean).length > (config.grand && support.grand ? 2 : 1)) {
      throw new Error("助战的第二张礼装需要启用冠位编成并将助战设为冠位。");
    }
    if (support.cards[0] && support.cards[1] && support.cards[0].id === support.cards[1].id) {
      throw new Error("助战的两个礼装位需要使用不同礼装。");
    }
    const candidateCards = cards.filter((card) => !lockedCards.some((lockedCard) => lockedCard.id === card.id));
    const lockedCost = sum(locked.map((row) => row.servant.cost));
    const supportEffects = support.position === "none" ? []
      : support.cards.flatMap((card) => activeEffects(card, config.event, true));
    const lockedEffects = lockedCards.flatMap((card) => activeEffects(card, config.event, false));
    const lockedAura = locked.filter((row) => row.maxBond).length;
    const formAura = sum(locked.map((row) => row.teamBondRate || 0));
    const possibleAura = Math.min(maxOwn - locked.length, optional.filter((row) => row.maxBond).length);
    const minOptional = optional.map((row) => row.servant.cost).sort((a, b) => a - b);
    let best;
    let complete = true;
    let examined = 0;

    for (let ownCount = locked.length || 1; ownCount <= Math.min(maxOwn, available.length); ownCount += 1) {
      const n = ownCount - locked.length;
      const minCost = lockedCost + sum(minOptional.slice(0, n));
      if (minCost + sum(normalLocks.map((card) => card.cost)) > config.cost) continue;
      const search = loadouts(candidateCards, normalLocks, ownCount, openGrand.length, minCost, config, (gear) => {
        const effects = supportEffects.concat(lockedEffects, gear.paid.concat(gear.extra)
          .flatMap((card) => activeEffects(card, config.event, false)));
        for (let aura = 0; aura <= Math.min(n, possibleAura); aura += 1) {
          const bondAura = (lockedAura + aura) * config.aura + formAura;
          function points(row, front) {
            const applied = effects.filter((e) => matches(row.servant.traits, e.groups));
            const perRun = bondPoints(config.base, {
              front, supportFront, frontBonus: config.frontBonus, rateCap: config.rateCap,
              rate: config.rate + (row.bonus || 0) + bondAura + sum(applied.map((e) => e.rate)),
              flat: config.flat + sum(applied.map((e) => e.flat)),
            });
            const boosted = perRun * (budget.runs + budget.tea * (config.teaMultiplier - 1));
            const useful = row.maxBond ? 0 : Math.min(row.room ?? Infinity, boosted);
            const score = (config.goal ? Number(row.servant.id === config.goal) : row.weight ?? 1) * useful;
            return {row, front, perRun, useful, score};
          }

          const fixed = locked.map((row) => points(row, row.position === "front"));
          if (!n && aura === 0) {
            offer(fixed, gear, lockedCost + gear.cost);
            continue;
          }
          const openFront = frontSlots - frontLocked;
          const openBack = backSlots - backLocked;
          const room = config.cost - gear.cost - lockedCost;
          const states = Array.from({length: n + 1}, () => new Map());
          states[0].set("0,0,0", {front: 0, aura: 0, cost: 0, score: 0, useful: 0, members: []});
          const equivalents = new Map();
          for (const row of optional) {
            const f = points(row, true);
            const b = points(row, false);
            const price = row.servant.cost;
            const memberAura = Number(Boolean(row.maxBond));
            const equivalent = [price, memberAura, f.score, b.score, f.useful, b.useful].join(",");
            const seen = equivalents.get(equivalent) || 0;
            if (seen >= n || price > room || memberAura > aura) continue;
            equivalents.set(equivalent, seen + 1);
            for (let used = n - 1; used >= 0; used -= 1) {
              for (const state of states[used].values()) {
                const cost = state.cost + price;
                const nextAura = state.aura + memberAura;
                if (cost > room || nextAura > aura) continue;
                if (state.front < openFront) extend(f, state.front + 1);
                if (used - state.front < openBack) extend(b, state.front);

                function extend(member, front) {
                  const key = [front, nextAura, cost].join(",");
                  const score = state.score + member.score;
                  const useful = state.useful + member.useful;
                  const prior = states[used + 1].get(key);
                  if (prior && (prior.score > score || (prior.score === score && prior.useful >= useful))) return;
                  states[used + 1].set(key, {front, aura: nextAura, cost, score, useful, members: state.members.concat(member)});
                }
              }
            }
          }
          for (const state of states[n].values()) {
            if (state.aura === aura) offer(fixed.concat(state.members), gear, lockedCost + gear.cost + state.cost);
          }
        }
      });
      complete = complete && search.complete;
      examined += search.examined;
    }

    function offer(members, gear, cost) {
      const score = sum(members.map((m) => m.score));
      const useful = sum(members.map((m) => m.useful));
      if (best && (score < best.score || (score === best.score && (useful < best.useful ||
          (useful === best.useful && (members.length < best.members.length ||
            (members.length === best.members.length && cost >= best.cost))))))) return;
      best = {members, gear, cost, score, useful};
    }

    if (!best) throw new Error("没有符合 COST 上限和锁定位置的队伍。");
    const paid = [...best.gear.paid];
    const extra = [...best.gear.extra];
    best.members = best.members.sort((a, b) => Number(b.front) - Number(a.front)).map((m) => {
      const crown = grand.includes(m.row);
      return {...m, grand:crown, ce:(locked.includes(m.row) && m.row.lockedCard) || paid.shift(),
        grandCe:crown ? m.row.rewardCard || (openGrand.includes(m.row) ? extra.shift() : undefined) : undefined,
        bondCe:crown ? m.row.dedicatedCard : undefined};
    });
    return {...best, budget, complete, examined};
  }

  function intrinsicSpecial(np, enemy, overcharge) {
    if (!np) return 1;
    const values = np.special[overcharge - 1] || np.special[0] || {};
    const traits = enemy.traits || [];
    if (np.type === "damageNpIndividual" || np.type === "damageNpStateIndividualFix") {
      const ids = values.TargetList || [values.Target];
      return ids.some((id) => id && hasTrait(traits, id)) ? (values.Correction || 1000) / 1000 : 1;
    }
    if (np.type === "damageNpRare") {
      return values.TargetRarityList?.includes(enemy.rarity) ? (values.Correction || 1000) / 1000 : 1;
    }
    if (np.type === "damageNpAndOrCheckIndividuality") {
      const and = values.AndCheckIndividualityList || [];
      const or = values.OrCheckIndividualityList || [];
      return ((and.length || or.length) && and.every((id) => hasTrait(traits, id)) &&
        (!or.length || or.some((id) => hasTrait(traits, id)))) ? (values.Correction || 1000) / 1000 : 1;
    }
    return 1;
  }

  function npDamage(data, attacker, enemy, options) {
    const classRate = options.classOverride || (data.relations[attacker.class]?.[enemy.class] ?? 1000) / 1000;
    const correction = (data.classAttack[attacker.class] ?? 1000) / 1000;
    const attribute = (data.attributes[attacker.attribute]?.[enemy.attribute] ?? 1000) / 1000;
    const cardRate = {1: 1, 2: 1.5, 3: 0.8}[options.card] || 1;
    const special = options.special > 0 ? options.special / 100 : intrinsicSpecial(options.np, enemy, options.oc);
    const defense = options.np?.type === "damageNpPierce" ? Math.min(0, options.defense) : options.defense;
    const attack = Math.max(0, 1 + (options.atkBuff - defense) / 100);
    const card = Math.max(0, 1 + (options.cardBuff - options.cardResist) / 100);
    const power = Math.max(0.001, 1 + (options.npBuff + options.powerBuff + options.eventBuff) / 100);
    const finalDefense = Math.max(0, 1 - options.specialDefense / 100);
    const specialDamage = Math.max(0.001, 1 + (options.damageSpecial || 0) / 100);
    const variable = options.atk * 0.23 * correction * classRate * attribute * cardRate *
      card * options.multiplier / 100 * attack * power * special * finalDefense * specialDamage;
    const flat = options.flat - options.cut;
    const at = (random) => Math.max(0, Math.floor(variable * random + flat + 1e-8));
    const hits = Array.from({length: 200}, (_, i) => at((900 + i) / 1000)).filter((d) => d >= enemy.hp).length;
    return {min: at(0.9), mid: at(1), max: at(1.099), chance: hits / 2, classRate, attribute, special};
  }

  const api = {attributes, classes, traitPresets, fold, searchServantNames, filterServants, conditionMatches, searchCandidates, bondEligible, matches, activeEffects, bondPoints, raidBudget,
    servantForm, formBondRate, resolveBondInputs, optimizeBond, npDamage};
  if (typeof module === "object") module.exports = api;
  else root.FGO = api;
})(globalThis);
