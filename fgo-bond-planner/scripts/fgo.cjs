"use strict";

const fs = require("node:fs");
const path = require("node:path");
const embedded = path.resolve(__dirname, "..");
const project = fs.existsSync(path.join(embedded, "engine.js")) ? embedded : path.dirname(embedded);
const E = require(path.join(project, "engine.js"));
require(path.join(project, "data", "catalog.js"));
const catalog = globalThis.FGO_CATALOG;

function assert(test, message) {
  if (!test) throw new Error(message);
}

function readJson(filename) {
  assert(filename, "请提供 JSON 文件路径，或传入 - 从标准输入读取。");
  const raw = fs.readFileSync(filename === "-" ? 0 : filename, "utf8").replace(/^\uFEFF/, "");
  const data = JSON.parse(raw);
  assert(data && typeof data === "object" && !Array.isArray(data), "JSON 顶层必须是对象。");
  return data;
}

function traitName(id) {
  return ({203:"星属性",304:"恶属性",301:"混沌",2780:"持有灵衣",2858:"七骑士"})[id] || catalog.traitNames[id] || `特性 ${id}`;
}

const summary = ({id, name, native, rarity, cost, attribute, npModes, npCards, ...rest}) =>
  ({id,name,native,rarity,cost,class:rest.class,attribute,npModes,npCards});
const questSummary = ({id,phase,name,ap,bond,grand,raid,event}) => ({id,phase,name,ap,bond,grand,raid,event});
const limitResults = (list, limit = 25) => ({total:list.length, results:list.slice(0,limit)});

function find(list, term, aliases = () => []) {
  const q = E.fold(term).replace(/^no\.?\s*(?=\d)/, "");
  if (!q) return list;
  if (/^\d+$/.test(q)) return list.filter((entry) => entry.id === Number(q));
  return list.filter((entry) => [entry.name,...aliases(entry)].some((a) => E.fold(a).includes(q)));
}

function amount(obj, key, fallback, min = 0, max = 1e9, integer = true) {
  const n = obj[key] ?? fallback;
  assert(typeof n === "number" && Number.isFinite(n) && n >= min && n <= max && (!integer || Number.isInteger(n)),
    `字段 ${key} 超出范围或缺失，应为 ${min} 至 ${max} 的${integer ? "整数" : "数字"}。`);
  return n;
}

function toggle(obj, key, fallback) {
  const value = obj[key] ?? fallback;
  assert(typeof value === "boolean", `字段 ${key} 应为 true 或 false。`);
  return value;
}

function validateExpression(expr, ces, depth = 0) {
  assert(expr && typeof expr === "object" && depth <= 12, "请提供有效的条件树（最多 12 层）。");
  if (Array.isArray(expr.rules)) {
    assert(["and","or"].includes(expr.op) && expr.rules.length > 0, "条件组需要 and/or 及至少一个子条件。");
    expr.rules.forEach((rule) => validateExpression(rule, ces, depth+1));
    return;
  }
  const {kind,value} = expr;
  const test = {
    trait:() => Number.isInteger(value) && value !== 0,
    preset:() => Object.hasOwn(E.traitPresets, value),
    ce:() => ces.has(value),
    class:() => typeof value === "string" && /^[a-z][a-zA-Z0-9]*$/.test(value),
    attribute:() => Object.hasOwn(E.attributes, value),
    rarity:() => [0,1,2,3,4,5].includes(value),
    npMode:() => ["aoe","single","support"].includes(value),
    npCard:() => [1,2,3].includes(value),
  };
  assert(Object.hasOwn(test,kind) && test[kind](), `未知条件或值 ${kind}: ${value}`);
}

function makePlan(data, supplied, quest) {
  const servants = new Map(data.servants.map((s)=>[s.id,s]));
  const ces = new Set(data.ces.map((c)=>c.id));
  assert(Array.isArray(supplied.rows) && supplied.rows.length > 0, "请在 rows 中提供从者池。");
  const rows = supplied.rows.map((row) => {
    assert(row && servants.has(row.id), `该服务器找不到从者图鉴编号 ${row?.id}。`);
    const position = row.position ?? "auto";
    assert(["auto","front","back","off"].includes(position), `从者 ${row.id} 的 position 无效。`);
    const lockedCe = row.lockedCe ?? 0;
    assert(lockedCe === -1 || lockedCe === 0 || ces.has(lockedCe), `找不到锁定礼装编号 ${lockedCe}。`);
    const lockedGrandCe=row.lockedGrandCe??0;
    assert(lockedGrandCe===-2 || lockedGrandCe===0 || ces.has(lockedGrandCe), `找不到奖励礼装编号 ${lockedGrandCe}。`);
    const bondCe=row.bondCe??0;
    assert(bondCe===0||servants.get(row.id).bondGear?.some((c)=>c.id===bondCe), `从者 ${row.id} 的专属绊礼装编号无效。`);
    assert(!row.form||servants.get(row.id).forms?.some((f)=>f.form===row.form&&f.form!=="paladin-sword"), "未知或不可用于编队的从者形态。");
    return {id:row.id, position, form:row.form, journey:toggle(row,"journey",true), lockedCe, lockedGrandCe, bondCe, combatCost:amount(row,"combatCost",12,0,30),
      room:row.room == null ? null : amount(row,"room"), bonus:amount(row,"bonus",0),
      maxBond:toggle(row,"maxBond",false), grand:toggle(row,"grand",false)};
  });
  assert(new Set(rows.map((r) => r.id)).size === rows.length, "从者池含重复图鉴编号。");
  function ceIds(key) {
    const values = supplied[key] ?? [];
    assert(Array.isArray(values) && values.every((id)=>ces.has(id)), `字段 ${key} 包含未知礼装编号。`);
    return [...new Set(values)];
  }
  const support = supplied.support ?? "none";
  assert(["none","front","back"].includes(support), "助战 position 应为 none、front 或 back。");
  for (const key of ["supportPrimary","supportSecondary"]) {
    assert(!supplied[key] || ces.has(supplied[key]), `未知助战礼装编号 ${supplied[key]}。`);
  }
  const supportServant=supplied.supportServant??0, supportBondCe=supplied.supportBondCe??0;
  assert(supportServant===0||servants.has(supportServant), `未知助战从者编号 ${supportServant}。`);
  assert(supportBondCe===0||servants.get(supportServant)?.bondGear?.some((c)=>c.id===supportBondCe),
    "助战绊礼装需要填写对应的助战从者和专属绊礼装编号。");
  const goal = supplied.goal ?? 0;
  assert(!goal || rows.some((r)=>r.id === goal && r.position !== "off"), "主刷从者应在可上场的自有从者池内。");
  const minutes=amount(supplied,"minutes",0,0,100000,false), apBudget=amount(supplied,"apBudget",0);
  return {
    rows, cards:ceIds("cards"), unmlb:ceIds("unmlb"), support, goal, minutes, apBudget,
    quest:quest?.id||0,
    demo:toggle(supplied,"demo",false), supportName:String(supplied.supportName || servants.get(supportServant)?.name || ""),
    supportGrand:toggle(supplied,"supportGrand",false),
    supportServant, supportBondCe,
    supportMlb:toggle(supplied,"supportMlb",true), supportMlb2:toggle(supplied,"supportMlb2",true),
    supportPrimary:supplied.supportPrimary ?? 0, supportSecondary:supplied.supportSecondary ?? 0,
    base:amount(supplied,"base",quest?.bond), ap:amount(supplied,"ap",quest?.ap,0,999),
    event:amount(supplied,"event",quest?.event ?? 0),
    seconds:amount(supplied,"seconds",85,1,86400,false), cost:amount(supplied,"cost",undefined,0,300),
    runs:amount(supplied,"runs",minutes || apBudget ? 10000 : 1,1,10000),
    tea:amount(supplied,"tea",0,0,10000), teaMultiplier:amount(supplied,"teaMultiplier",2,1,100,false),
    frontBonus:toggle(supplied,"frontBonus",true), grand:toggle(supplied,"grand",quest?.grand ?? false),
    rate:amount(supplied,"rate",0), flat:amount(supplied,"flat",0), aura:amount(supplied,"aura",250),
    rateCap:amount(supplied,"rateCap",5000), searchLimit:amount(supplied,"searchLimit",500,1,10000),
  };
}

function solve(data, config) {
  const {rows,cards,support} = E.resolveBondInputs(data, config);
  const out = E.optimizeBond(rows,cards,support,config);
  const equip = (c,cost) => c ? {id:c.id,name:c.name,cost:cost ?? c.cost,mlb:c.mlb ?? null} : null;
  return {
    budget:out.budget, cost:out.cost, costLimit:config.cost, complete:out.complete, combinations:out.examined,
    demo:config.demo, goal:config.goal, effectiveBond:out.useful, goalBond:out.score,
    goalPerMinute:Number((out.score*60/out.budget.seconds).toFixed(2)),
    team:out.members.map((m) => ({
      ...summary(m.row.servant), position:m.front?"front":"back", bond15:Boolean(m.row.maxBond), grand:m.grand,
      form:m.row.servant.form, formName:m.row.servant.formName, teamBondPercent:(m.row.teamBondRate||0)/10,
      bondPerRun:m.perRun, effectiveBond:m.useful, ce:equip(m.ce), grandCe:equip(m.grandCe,0), bondCe:equip(m.bondCe,0),
    })),
    support:support.position==="none" ? null : {position:support.position,name:config.supportName||"助战",grand:support.grand,
      cards:support.cards.filter(Boolean).map((c)=>equip(c,0)),
      ce:equip(support.cards[0],0), grandCe:equip(support.cards[1],0), bondCe:equip(support.dedicatedCard,0)},
  };
}

function main([command, argument, ...rest]) {
  if (!command || ["help","--help","-h"].includes(command)) return {
    usage:["servants|ces|traits|quests CN|JP [关键词]", "search|plan|compare <JSON 文件或 ->"],
  };
  const fileCommand = ["search","plan","compare"].includes(command);
  assert(fileCommand || ["servants","ces","traits","quests"].includes(command), `未知命令 ${command}，请使用 help。`);
  const input = fileCommand ? readJson(argument) : {};
  assert(!fileCommand || input.version == null || input.version === 1, "当前只支持版本 1 的导出文件。");
  const region = String(fileCommand ? input.region ?? "CN" : argument ?? "CN").toUpperCase();
  const data = catalog.regions[region];
  assert(Object.hasOwn(catalog.regions,region), "地区应为 CN 或 JP。");
  const meta = {region, updated:catalog.updated};
  const term = rest.join(" ");
  if (command === "servants") return {...meta,...limitResults(E.searchServantNames(data.servants,term).map((s)=>({
    ...summary(s), aliases:s.aliases, forms:s.forms?.filter((f)=>f.form!=="paladin-sword").map(({form,formName,cost})=>({form,formName,cost})),
    bondGear:(s.bondGear||[]).map(({id,name})=>({id,name})),
  })))};
  if (command === "quests") return {...meta,...limitResults(find(data.quests,term).map(questSummary))};
  if (command === "ces") {
    const describe = (e) => ({...e, ratePercent:e.rate/10, traits:e.groups.map((g)=>g.map((id)=>id<0?`非${traitName(-id)}`:traitName(id)))});
    return {...meta,...limitResults(find(data.ces,term).map(({id,name,cost,effects,supportEffects})=>({
      id,name,cost,effects:effects.map((effects)=>effects.map(describe)),
      supportEffects:supportEffects?.map((effects)=>effects.map(describe)),
    })))};
  }
  if (command === "traits") {
    const ids = [...new Set(data.servants.flatMap((s)=>s.traits))].filter((id)=>catalog.traitNames[id]);
    return {...meta,...limitResults(find(ids.map((id)=>({id,name:traitName(id)})),term,(tag)=>[catalog.traitNames[tag.id]]))};
  }
  if (command === "search") {
    const ceMap = new Map(data.ces.map((c)=>[c.id,c]));
    if (input.expression) validateExpression(input.expression,ceMap);
    const limit=amount(input,"limit",25,1,500);
    if (!toggle(input,"includeNear",false)) {
      return {...meta,...limitResults(E.filterServants(data.servants,input,ceMap).map(summary),limit)};
    }
    const cap=amount(input,"nearMaxMissing",1,0,500);
    const {full,near}=E.searchCandidates(data.servants,input,ceMap);
    const candidates=near.filter(({missing})=>!cap||missing.length<=cap)
      .map(({servant,missing})=>({...summary(servant),missing}));
    return {...meta,...limitResults(full.map(summary),limit),near:limitResults(candidates,limit)};
  }
  const quest = data.quests.find((q)=>q.id===input.quest);
  assert(!input.quest || quest, `目录中没有 ${region} 关卡 ${input.quest}，可用 base 和 ap 自定义。`);
  const config = makePlan(data,input,quest);
  if (command === "plan") return {...meta,quest:quest ? questSummary(quest) : null,...solve(data,config)};
  assert(quest?.raid && quest.id >= 4000801 && quest.id <= 4000848, "对照需要选择一根终章柱子的追忆战阶段。");
  const pillar = Math.floor((quest.id-4000801)/6);
  const stages = data.quests.filter((q)=>q.raid&&Math.floor((q.id-4000801)/6)===pillar).sort((a,b)=>b.id-a.id);
  return {...meta, demo:config.demo, stages:stages.map((q)=>{
    const stagePace = input.pace?.[q.id];
    const seconds = amount({seconds:stagePace},"seconds",config.seconds,1,86400,false);
    const info = {quest:questSummary(q), seconds,
      secondsSource:stagePace!=null?"stage":input.seconds!=null?"shared":"default"};
    try { return {...info,...solve(data,{...config,quest:q.id,base:q.bond,ap:q.ap,event:q.event,seconds})}; }
    catch (error) { return {...info,error:error.message}; }
  })};
}

try {
  process.stdout.write(JSON.stringify(main(process.argv.slice(2)),null,2)+"\n");
} catch (error) {
  process.stderr.write(JSON.stringify({error:error.message})+"\n");
  process.exitCode=1;
}
