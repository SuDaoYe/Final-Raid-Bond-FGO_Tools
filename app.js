(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const C = globalThis.FGO_CATALOG, E = globalThis.FGO;
  if (!C || !E) {
    $("fatal").hidden = false;
    $("fatal").textContent = "目录或计算器文件缺失。请保留 data 文件夹并重新打开 index.html。";
    return;
  }
  const storeKey = "fgo-tools-v1";
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(storeKey) || "{}") || {}; } catch {}
  let region = C.regions[saved.region] ? saved.region : "CN";
  let R, servants, ces, quests, bond, damage;
  const defaultFilters = () => ({term:"", servantId:0, job:"", rarity:"", attribute:"", expression:{op:"and",rules:[{op:"or",rules:[]}]}});
  let filters = defaultFilters();
  let page = 1, nearPage = 1;
  let nameChoices = [], activeName = -1;
  const nf = new Intl.NumberFormat("zh-CN");
  const fmt = (value) => nf.format(value);
  const esc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"})[c]);
  const opt = (v, label, selected) => `<option value="${esc(v)}"${String(v) === String(selected) ? " selected" : ""}>${esc(label)}</option>`;
  const select = (id, pairs, v) => `<select id="${id}">${pairs.map(([key, name]) => opt(key, name, v)).join("")}</select>`;
  const field = (name, inner) => `<label class="field">${name}${inner}</label>`;
  const input = (id, v, min = 0, max = 1e9, step = 1) => `<input id="${id}" type="number" value="${esc(v)}" min="${min}" max="${max}" step="${step}">`;
  const check = (id, label, v) => `<label class="check"><input id="${id}" type="checkbox"${v ? " checked" : ""}> ${label}</label>`;
  const hint = (message) => `<p class="hint">${esc(message)}</p>`;
  const fail = (message) => `<p class="fatal">${esc(message)}</p>`;
  const link = (url, label) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a>`;
  const trait = (id) => ({203:"星属性",304:"恶属性",301:"混沌",2780:"持有灵衣",2858:"七骑士"})[id] || C.traitNames[id] || `特性 ${id}`;
  const job = (v) => E.classes[v] || v || "未知";
  const locale = (a,b) => a.localeCompare(b,"zh-CN");
  const num = (v, fallback = 0, min = -1e9, max = 1e9) => v === "" || !Number.isFinite(Number(v)) ? fallback : Math.min(max,Math.max(min,Number(v)));
  const atlas = (r, q) => `https://apps.atlasacademy.io/db/${r}/quest/${q.id}/${q.phase}`;
  const jobs = () => [...new Set(R.servants.map((s) => s.class))].map((k) => [k,job(k)]);
  const ceList = () => [...ces.values()].sort((a,b) => locale(a.name,b.name)).map((c) => [c.id,c.name]);
  const servantList = (id) => `<datalist id="${id}">${R.servants.map((s) => `<option value="${esc(s.name)}" label="No.${s.id} ${esc(job(s.class))}"></option>`).join("")}</datalist>`;
  const iconSources = globalThis.FGO_ICON_SOURCES || {};

  function icon(entry, kind, compact = false, interactive = true) {
    const key = `${kind}/${entry?.id}`;
    const source = iconSources[key];
    const face = entry?.face || (entry && kind==="ce" ? ces.get(entry.id)?.face : "");
    const atlasFace = /^https:\/\/static\.atlasacademy\.io\/(CN|JP)\/Faces\/[\w-]+\.png$/i.test(face || "") ? face : "";
    const local = source ? `data/icons/${key}.png` : "";
    const src = entry?.form && atlasFace ? atlasFace : local || atlasFace;
    const fallbackSrc = entry?.form ? local : source ? atlasFace : "";
    const fallback = kind==="ce" ? "礼" : job(entry?.class || "");
    const body=`<span aria-hidden="true">${esc(fallback)}</span>${src ? `<img alt="" src="${esc(src)}" loading="lazy" decoding="async" ${fallbackSrc&&fallbackSrc!==src?`data-icon-fallback="${esc(fallbackSrc)}"`:""}>` : ""}`;
    const cls=`game-icon${compact?" compact":""}`;
    return kind==="servant"&&entry&&interactive
      ? `<button type="button" class="${cls}" data-servant-detail="${entry.id}" data-detail-form="${esc(entry.form||"")}" aria-haspopup="dialog" aria-label="查看${esc(entry.name)}的技能和宝具" title="右键或点击查看技能与宝具">${body}</button>`
      : `<span class="${cls}" aria-hidden="true">${body}</span>`;
  }

  document.addEventListener("error",(event)=>{
    const img=event.target;
    if (img.tagName!=="IMG"||!img.closest(".game-icon")) return;
    if (img.dataset.iconFallback) {
      const url=img.dataset.iconFallback;
      delete img.dataset.iconFallback;
      img.src=url;
    } else img.remove();
  },true);

  const detailDialog=$("servant-detail");
  let detailOpener=null;
  const detailAssets=globalThis.FGO_DETAIL_ICONS || {};

  function effectIcon(path, glyph) {
    const atlas=/^(SkillIcons|BuffIcons)\/[\w-]+\.png$/.test(path||"")
      ? `https://static.atlasacademy.io/${region}/${path}`:"";
    const src=atlas&&detailAssets[path]?`data/detail-icons/${path}`:atlas;
    return `<span class="effect-icon" aria-hidden="true">${esc(glyph)}${src?
      `<img src="${esc(src)}" alt="" ${detailAssets[path]?`data-effect-fallback="${esc(atlas)}"`:""}>`:""}</span>`;
  }

  function detailEffects(entry) {
    return `<div class="effect-list">${entry.effects.map((e)=>{
      const value=e.value==null?"":`${fmt(e.value)}${e.unit}`;
      const timing=[e.turn?`${e.turn} 回合`:"",e.count?`${e.count} 次`:""].filter(Boolean).join(" · ");
      const label=[e.label,value,e.target,timing].filter(Boolean).join(" · ");
      return `<span class="effect-chip" title="${esc(label)}" aria-label="${esc(label)}">
        ${effectIcon(e.icon,e.glyph)}${value?`<strong>${esc(value)}</strong>`:""}
        ${!value?`<span>${esc(e.label)}</span>`:""}${timing?`<small aria-hidden="true">${esc(timing)}</small>`:""}</span>`;
    }).join("")}</div>${entry.note?`<p class="hint">${esc(entry.note)}</p>`:""}`;
  }

  function detailNP(np) {
    const color={1:"蓝卡",2:"红卡",3:"绿卡"}[np.card]||"";
    return `<div class="detail-entry"><div class="detail-entry-title"><strong>${esc(np.name)}</strong>
      <span class="small">${esc([color,np.mode,np.rank].filter(Boolean).join(" · "))}</span></div>
      ${np.values.length?`<p class="small">宝具 Lv.1–5 · ${np.values.map((n)=>`${fmt(n)}%`).join(" / ")}</p>`:""}
      ${detailEffects(np)}</div>`;
  }

  function openServantDetail(id, opener, form) {
    const servant=E.servantForm(servants.get(id),form);
    if (!servant) return;
    const data=servant.details||globalThis.FGO_SERVANT_DETAILS?.[region]?.[id];
    const wikiTitle=globalThis.FGO_MOONCELL_TITLES?.[id];
    const wiki=wikiTitle?`https://fgo.wiki/w/${encodeURIComponent(wikiTitle)}`
      :`https://fgo.wiki/w/Special:Search?search=${encodeURIComponent(servant.name)}`;
    const nps=data?.nps||[];
    $("servant-detail-content").innerHTML=`<div class="detail-header">
      <div class="icon-label">${icon(servant,"servant",false,false)}<div><h2 id="servant-detail-title">${esc(servant.name)}</h2>
        <p class="small">No.${id} · ${esc(job(servant.class))}阶 · ${servant.rarity} 星 · COST ${servant.cost}</p></div></div>
      <button type="button" id="close-servant-detail" class="text-button" aria-label="关闭详情" autofocus>关闭</button></div>
      <div class="detail-body">
        ${servant.forms?.length?field("战斗形态",select("detail-form",formChoices(servant,true),servant.form)):""}
        ${servant.bondPassive?hint(`${servant.bondPassive.name}：指定关卡中全队羁绊 +${servant.bondPassive.rate/10}%，助战时无效。`):""}
        <section aria-label="主动技能"><div class="detail-heading"><h3>主动技能</h3><span class="small">Lv.10 · 当前服优先显示强化版</span></div>
          ${data?.skills.length?data.skills.map((skill)=>`<div class="detail-entry">
            <div class="detail-entry-title icon-label">${effectIcon(skill.icon,skill.slot)}
              <strong>${skill.slot}. ${esc(skill.name)}</strong>${skill.cooldown!=null?`<span class="small">CD ${skill.cooldown}</span>`:""}</div>
            ${detailEffects(skill)}</div>`).join(""):hint("暂无主动技能资料。")}</section>
        <section aria-label="宝具"><div class="detail-heading"><h3>宝具</h3><span class="small">附加效果示例为 Lv.1 / OC 100%</span></div>
          ${nps.length?detailNP(nps[0]):hint("暂无宝具资料。")}
          ${nps.length>1?`<details><summary>其他宝具版本（${nps.length-1}）</summary>${nps.slice(1).map(detailNP).join("")}</details>`:""}</section>
      </div>
      <div class="detail-footer">${link(wiki,wikiTitle?"在 Mooncell 查看完整图鉴 ↗":"在 Mooncell 搜索该从者 ↗")}</div>`;
    detailOpener=opener;
    if (!detailDialog.open) detailDialog.showModal();
    $("close-servant-detail").focus();
  }

  for (const eventName of ["contextmenu","click"]) {
    document.addEventListener(eventName,(e)=>{
      const avatar=e.target.closest("[data-servant-detail]");
      if (!avatar) return;
      e.preventDefault();
      openServantDetail(Number(avatar.dataset.servantDetail),avatar,avatar.dataset.detailForm);
    });
  }
  detailDialog.addEventListener("click",(e)=>{
    if (e.target===detailDialog||e.target.closest("#close-servant-detail")) detailDialog.close();
  });
  detailDialog.addEventListener("close",()=>{ if (detailOpener?.isConnected) detailOpener.focus(); });
  detailDialog.addEventListener("change",(event)=>{
    if (event.target.id!=="detail-form"||!detailOpener) return;
    openServantDetail(Number(detailOpener.dataset.servantDetail),detailOpener,event.target.value);
    $("detail-form").focus();
  });
  detailDialog.addEventListener("error",(e)=>{
    const img=e.target;
    if (!img.closest(".effect-icon")) return;
    if (img.dataset.effectFallback) {
      img.src=img.dataset.effectFallback;
      delete img.dataset.effectFallback;
    } else img.remove();
  },true);

  function findServant(value) {
    const q = value.trim().toLowerCase();
    if (!q) return null;
    const exact = servants.get(Number(q.startsWith("no.") ? q.slice(3) : q)) ||
      R.servants.find((s) => s.name.toLowerCase() === q || s.native.toLowerCase() === q);
    if (exact) return exact;
    const matches = R.servants.filter((s) => s.name.toLowerCase().includes(q));
    return matches.length === 1 ? matches[0] : null;
  }

  function defaultBond() {
    return {
      quest:4000806, base:5436, ap:40, event:80593, runs:30, apBudget:0, minutes:0, seconds:85,
      tea:10, teaMultiplier:2, cost:114, rate:0, flat:0, rateCap:5000, aura:250,
      grand:true, frontBonus:true, support:"front", supportName:"", supportGrand:false,
      supportPrimary:910, supportSecondary:0, supportBondCe:0, supportMlb:true, supportMlb2:true, goal:0, demo:true,
      cards:[910,330,1949,2052,2209,2437,2509,100].filter((id) => ces.has(id)), unmlb:[], pace:{},
      rows:[{id:206,position:"front",grand:true,bondCe:servants.get(206)?.bondGear?.[0]?.id||0},{id:215,position:"front"},{id:1,position:"back",room:0},
        ...[25,117,257,112,159,98,56,196,156].map((id)=>({id}))].filter((r)=>servants.has(r.id)),
    };
  }

  function save() {
    saved.region = region;
    saved[region] = bond;
    persistState();
  }

  function persistState() {
    try {
      localStorage.setItem(storeKey, JSON.stringify(saved));
      return true;
    } catch {
      return false;
    }
  }

  function bindRegion() {
    R = C.regions[region];
    servants = new Map(R.servants.map((s) => [s.id,s]));
    ces = new Map(R.ces.map((c) => [c.id,c]));
    quests = new Map(R.quests.map((q) => [q.id,q]));
    bond = {...defaultBond(), ...saved[region]};
    bond.rows = bond.rows.filter((r) => servants.has(r.id));
    bond.cards = bond.cards.filter((id) => ces.has(id));
    damage = {quest:4000806, attacker:2, wave:0, npIndex:"", level:1, oc:1, atk:servants.get(2).atk,
      extraAtk:1000, card:2, multiplier:300, target:0, atkBuff:0, cardBuff:0, npBuff:0,
      powerBuff:0, eventBuff:0, special:0, defense:0, cardResist:0, specialDefense:0, damageSpecial:0,
      classOverride:0, flat:0, cut:0, manual:[], edited:{}, searched:null, error:""};
    $("region").value = region;
    $("catalog-meta").textContent = ` · ${region === "CN" ? "国服" : "日服"} · ${R.servants.length} 骑 · 数据 ${C.updated}`;
    restoreSearch(searchShelf().last);
    renderSearchMemory();
    renderBond();
    renderSearch();
    renderDamage();
  }

  function showTab() {
    const route = location.hash.slice(1);
    const tab = ["bond","search","damage","resources"].includes(route) ? route : "bond";
    document.querySelectorAll(".page").forEach((p) => { p.hidden = p.id !== tab; });
    document.querySelectorAll("[data-tab]").forEach((a) => {
      if (a.dataset.tab === tab) a.setAttribute("aria-current","page");
      else a.removeAttribute("aria-current");
    });
    if (tab === "search") renderSearchResults();
    window.scrollTo(0,0);
  }

  function questSelect(id, value) {
    const raids = R.quests.filter((q) => q.raid).sort((a,b) => Math.floor((a.id-4000801)/6)-Math.floor((b.id-4000801)/6)||b.id-a.id);
    const other = R.quests.filter((q) => !q.raid);
    const list = (array) => array.map((q) => opt(q.id,`${q.name} (${q.id})`,value)).join("");
    return `<select id="${id}">${opt(0,"自定义关卡",value)}${value === -1 ? opt(-1,"Atlas 导入关卡",value) : ""}
      <optgroup label="终章柱子战 · α 至 ζ">${list(raids)}</optgroup><optgroup label="决断战与自由关卡">${list(other)}</optgroup></select>`;
  }

  function renderBond() {
    renderBondSettings();
    renderRoster();
    renderGear();
    solveBond();
  }

  function renderBondSettings() {
    const b = bond, q = quests.get(b.quest);
    const objectives = [[0,"全队有效羁绊"],...b.rows.map((r)=>[r.id,servants.get(r.id).name])];
    const config = [
      ["基础羁绊","base"],["每局 AP","ap",0,999],["计划局数上限","runs",1,10000],["每局秒数","seconds",1,86400],
      ["剩余分钟（0 为不限）","minutes",0,1440],["可用 AP（0 为不限）","apBudget"],
      ["茶壶数量","tea",0,10000],["自有编队 COST 上限","cost",0,300],
    ];
    $("bond-fields").innerHTML = `
      ${field("关卡阶段",questSelect("bond-quest",b.quest))}
      ${q ? `<p class="hint">基础羁绊 ${fmt(q.bond)} / ${q.ap} AP。${link(atlas(region,q),"查看 Atlas 阶段")}</p>` : ""}
      <div class="fields">${config.map(([label,key,min,max])=>field(label,input(key,b[key],min,max))).join("")}</div>
      ${field("优化目标",select("goal",objectives,b.goal))}
      ${q?.raid ? '<div class="actions"><button type="button" id="compare-raid">对照同柱六档</button></div><div id="raid-comparison"></div>' : ""}
      <details><summary>前排、冠位与额外加成</summary><div class="actions">
        ${check("frontBonus","前排 +20%，助战在前排时全队 +4%",b.frontBonus)}
        ${check("grand","启用冠位额外礼装位",b.grand)}</div>
        <div class="fields">
          ${field("全队额外羁绊 %",input("rate",b.rate/10,0,1000,.1))}
          ${field("全队固定羁绊",input("flat",b.flat))}
          ${field("每骑绊 15 加成 %",input("aura",b.aura/10,0,1000,.1))}
          ${field("百分比加成上限 %",input("rateCap",b.rateCap/10,0,10000,.1))}
          ${field("茶壶倍率",input("teaMultiplier",b.teaMultiplier,1,100,.1))}
          ${field("活动 ID（适用礼装）",input("event",b.event))}
        </div></details>`;
  }

  function renderRoster() {
    const detailsOpen=$("roster-editor").querySelector("details")?.open;
    const rows = bond.rows.map((r) => {
      const quest=quests.get(bond.quest);
      const forced=r.id===1&&quest?.mashForm;
      const s=E.servantForm(servants.get(r.id),forced||r.form);
      const name = esc(s.name);
      const rate=r.journey===false?0:E.formBondRate(s,quest);
      const forms=s.forms?`<select data-row-field="form" aria-label="玛修战斗形态"${forced?" disabled":""}>${formChoices(s).map(([key,label])=>opt(key,label,s.form)).join("")}</select>
        <label class="check"><input type="checkbox" data-row-field="journey"${r.journey!==false?" checked":""}>已解锁占星的旅途</label>
        <div class="small">${forced?"关卡指定圣骑士 · ":""}${rate?`全队羁绊 +${rate/10}%`:"本关占星加成 +0%"}</div>`:"";
      return `<tr data-row="${s.id}"><td><div class="icon-label">${icon(s,"servant")}<div><strong>${name}</strong><br><span class="small">${esc(job(s.class))} · COST ${s.cost}</span>${forms}</div></div></td>
        <td><select data-row-field="position" aria-label="${name}站位">${[["auto","补位池"],["front","锁前排"],["back","锁后排"],["off","排除"]].map(([k,l])=>opt(k,l,r.position||"auto")).join("")}</select></td>
        <td><input data-row-field="maxBond" type="checkbox" aria-label="${name}绊 15"${r.maxBond ? " checked" : ""}></td>
        <td><input data-row-field="room" type="number" min="0" placeholder="不限" value="${esc(r.room??"")}" aria-label="${name}剩余羁绊"></td>
        <td><input data-row-field="bonus" type="number" min="0" step=".1" placeholder="0" value="${(r.bonus||0)/10}" aria-label="${name}额外羁绊百分比"></td>
        <td><input data-row-field="grand" type="checkbox" aria-label="${name}冠位"${r.grand ? " checked" : ""}></td>
        <td><button type="button" data-remove="${s.id}" class="text-button" aria-label="移除${name}">×</button></td></tr>`;
    }).join("");
    const locked = bond.rows.filter((r)=>["front","back"].includes(r.position));
    $("roster-editor").innerHTML = `
      ${bond.demo ? '<p class="hint warning">当前为演示配置。清空或替换为你的账号阵容和礼装后再计算。</p>' : ""}
      <div class="inline-form"><input id="roster-lookup" list="roster-list" placeholder="从者名或图鉴编号" aria-label="加入自有从者">
        <button type="button" id="roster-add">＋ 加入</button><button type="button" id="roster-empty">清空从者池</button></div>
      ${servantList("roster-list")}<a class="search-shortcut small" href="#search">按特性挑选从者</a><p class="hint" id="roster-message"></p>
      <div class="scroll-table"><table class="roster-table"><thead><tr><th>从者</th><th>站位</th><th>绊 15</th><th>剩余点数</th><th>额外 %</th><th>冠位</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="hint">锁定站位并勾选冠位后，可设置普通礼装、奖励礼装和专属绊礼装。普通位与奖励位都能放羁绊加成礼装。</p>
      ${locked.length ? `<details${detailsOpen?" open":""}><summary>设置锁定从者的礼装</summary>
        ${locked.map(renderLockedGear).join("")}</details>` : ""}`;
  }

  function formChoices(servant, battleStates=false) {
    return (servant.forms||[]).filter((f)=>battleStates||f.form!=="paladin-sword")
      .map((f)=>[f.form,`${f.formName}（COST ${f.cost}）`]);
  }

  function renderLockedGear(row) {
    const s=servants.get(row.id);
    const picker=(key,options)=>`<select data-gear-servant="${s.id}" data-gear-key="${key}">${options.map(([id,name])=>opt(id,name,row[key]||0)).join("")}</select>`;
    const ceOptions=ceList(), grand=bond.grand&&row.grand;
    return `<div class="locked-gear"><h3>${esc(s.name)}</h3><div class="fields">
      ${field("普通礼装（计 COST）",picker("lockedCe",[[0,"由计算器分配"],[-1,"自定义战斗礼装"],...ceOptions]))}
      ${row.lockedCe===-1?field("战斗礼装 COST",`<input data-combat-cost="${s.id}" type="number" min="0" max="30" value="${row.combatCost??12}">`):""}
      ${grand?field("奖励礼装（免 COST）",picker("lockedGrandCe",[[0,"由计算器分配"],[-2,"留空"],...ceOptions])):""}
      ${grand?field("专属绊礼装（免 COST）",picker("bondCe",[[0,"未设置"],...(s.bondGear||[]).map((c)=>[c.id,c.name])])):""}
    </div></div>`;
  }

  function renderGear() {
    const o = [[0,"空礼装位"],...ceList()], b = bond;
    const supportServant=findServant(b.supportName);
    const supportCrown=b.support!=="none"&&b.grand&&b.supportGrand;
    $("gear-editor").innerHTML = `<div class="fields">
      ${field("助战站位",select("support",[["front","前排"],["back","后排"],["none","无助战"]],b.support))}
      ${field("助战称呼",`<input id="supportName" list="roster-list" value="${esc(b.supportName)}" placeholder="例如 奥伯龙">`)}
      ${field("助战普通礼装",select("supportPrimary",o,b.supportPrimary))}
      ${supportCrown ? field("助战奖励礼装",select("supportSecondary",o,b.supportSecondary)) : ""}
      ${supportCrown ? field("助战专属绊礼装",select("supportBondCe",[[0,supportServant?"未设置":"先填写助战从者名"],...(supportServant?.bondGear||[]).map((c)=>[c.id,c.name])],b.supportBondCe)) : ""}</div>
      <div class="actions">${check("supportMlb","助战礼装满破",b.supportMlb)}
        ${b.grand ? check("supportGrand","冠位助战",b.supportGrand) : ""}
        ${supportCrown ? check("supportMlb2","助战奖励礼装满破",b.supportMlb2) : ""}</div>
      <details><summary id="ce-summary">编辑自有羁绊礼装池（${b.cards.length} 张）</summary>
        <div class="inline-form"><input id="ce-search" placeholder="筛选礼装名称" aria-label="筛选礼装"><button class="text-button" type="button" id="ce-empty">清空礼装池</button></div>
        <div class="scroll-table" id="ce-pool"></div></details>`;
    renderCePool();
  }

  function renderCePool() {
    const query = $("ce-search").value.trim().toLowerCase();
    const list = [...ces.values()].filter((c)=>c.name.toLowerCase().includes(query)||String(c.id)===query)
      .sort((a,b)=>Number(bond.cards.includes(b.id))-Number(bond.cards.includes(a.id))||locale(a.name,b.name));
    $("ce-pool").innerHTML = `<table><thead><tr><th>持有</th><th>礼装</th><th>COST</th><th>满破</th></tr></thead><tbody>${list.map((c)=>{
      const mlb = !bond.unmlb.includes(c.id);
      const effects = c.effects[Number(mlb)].map((e)=>`${e.rate ? `+${e.rate/10}%` : `+${e.flat} 点`}
        ${e.groups.map((g)=>g.map(trait).join(" ＋ ")).join(" 或 ")}${e.event ? ` · 活动 ${e.event}` : ""}`).join(" / ");
      return `<tr><td><input type="checkbox" data-owned-ce="${c.id}" aria-label="持有${esc(c.name)}"${bond.cards.includes(c.id)?" checked":""}></td>
        <td><div class="icon-label">${icon(c,"ce")}<div>${esc(c.name)}<br><span class="small">${esc(effects)}</span></div></div></td><td>${c.cost}</td>
        <td><input type="checkbox" data-mlb-ce="${c.id}" aria-label="${esc(c.name)}满破"${mlb?" checked":""}></td></tr>`;
    }).join("")}</tbody></table>`;
  }

  function stale(keepUndo=false) {
    if (!keepUndo) undoPlan=null;
    clearResult();
    save();
    if (!$("stale-bond")) $("bond-output").insertAdjacentHTML("afterbegin",'<p class="hint warning" id="stale-bond">配置已修改。点击「计算羁绊」更新结果。</p>');
    if ($("raid-comparison")?.children.length) $("raid-comparison").innerHTML = hint("配置已修改。重新点击「对照同柱六档」更新对照。");
  }

  function addServant(id) {
    if (bond.rows.some((r)=>r.id===id)) return false;
    bond.rows.push({id});
    renderRoster();
    renderBondSettings();
    stale();
    return true;
  }

  function bondConfig() {
    const supportServant=findServant(bond.supportName);
    return {...bond,supportServant:supportServant?.id||0,
      supportBondCe:supportServant?.bondGear?.some((c)=>c.id===bond.supportBondCe)?bond.supportBondCe:0};
  }

  function bondInputs() {
    return E.resolveBondInputs(R,bondConfig());
  }

  function teamGear(primary, reward, bondCard, crown) {
    const marks=crown?[[primary,"普通"],[reward,"奖励"],[bondCard,"专属绊"]]:[[primary,""]];
    return marks.map(([item,label])=>`<span class="icon-label">${item?icon(item,"ce",true):""}
      <span>${label?`${label} · `:""}${item?esc(item.name):"空"}</span></span>`).join("");
  }

  function compareRaid() {
    const current = quests.get(bond.quest), output = $("raid-comparison");
    if (!current?.raid || !output) return;
    const pillar = Math.floor((current.id-4000801)/6);
    const stages = R.quests.filter((q)=>q.raid&&Math.floor((q.id-4000801)/6)===pillar).sort((a,b)=>b.id-a.id);
    output.innerHTML=`<div class="scroll-table"><table><thead><tr><th>档位</th><th>基础羁绊</th><th>每局秒数</th><th>局数</th><th>目标有效羁绊</th><th>每分钟</th></tr></thead><tbody>${stages.map((q)=>
      `<tr><td>${esc(q.name.slice(-1))}</td><td>${fmt(q.bond)}</td><td><input type="number" min="1" max="86400" value="${bond.pace[q.id]||bond.seconds}" data-raid-pace="${q.id}" aria-label="${esc(q.name)}每局秒数"></td><td colspan="3" data-raid-result="${q.id}">计算中…</td></tr>`).join("")}</tbody></table></div>
      <p class="hint">各档分别使用同一套 AP、茶壶和时间预算。修改单局耗时可比较不同难度的周回效率。</p>`;
    setTimeout(()=>{
      if (!output.isConnected) return;
      for (const q of stages) {
        const cell=output.querySelector(`[data-raid-result="${q.id}"]`);
        if (!cell) return;
        try {
          const config={...bondConfig(),quest:q.id,base:q.bond,ap:q.ap,event:q.event,
            seconds:bond.pace[q.id]||bond.seconds,searchLimit:500};
          const {rows,cards,support}=E.resolveBondInputs(R,config);
          const out=E.optimizeBond(rows,cards,support,config);
          cell.outerHTML=`<td>${fmt(out.budget.runs)}</td><td>${fmt(out.score)}${out.complete?"":" *"}</td>
            <td>${fmt(Math.round(out.score*60/out.budget.seconds))}</td>`;
        } catch (err) { cell.textContent=err.message; }
      }
      if (output.textContent.includes(" *")) output.insertAdjacentHTML("beforeend",hint("* 达到搜索上限，显示已找到的最佳方案。"));
    },20);
  }

  let currentPlan=null, undoPlan=null;
  const planBook=()=> (saved.plans??={})[region]??=[];
  const signed=n=>(n>0?"+":"")+fmt(n);

  function makePlan(result,support) {
    const lineup=result.members.map(m=>[
      m.front?"前":"后",m.row.servant.name,
      [m.ce,m.grandCe,m.bondCe].filter(Boolean).map(c=>c.name).join(" / ")||"空",
      m.useful
    ]);
    if (support.position!=="none") lineup.push([support.position==="front"?"前":"后",
      "助战 "+bond.supportName,[...support.cards,support.dedicatedCard].filter(Boolean).map(c=>c.name).join(" / ")||"空",null]);
    return {config:structuredClone(bond),lineup,score:result.score,total:result.useful,
      budget:result.budget,cost:result.cost,complete:result.complete};
  }

  function renderBook() {
    const plans=planBook(), now=currentPlan;
    $("undo-plan").hidden=!undoPlan;
    $("plan-book").hidden=!plans.length;
    $("plan-book").querySelector("summary").textContent=`方案对比 · ${plans.length} / 5`;
    $("plan-list").innerHTML=plans.map((p,i)=>{
      const c=p.config, b=p.budget;
      const comparable=now && c.goal===bond.goal && c.quest===bond.quest && c.base===bond.base &&
        b.runs===now.budget.runs && b.tea===now.budget.tea && c.teaMultiplier===bond.teaMultiplier;
      const diff=comparable ? `当前较此方案 ${signed(now.score-p.score)} 点 · COST ${signed(now.cost-p.cost)}`
        : now?"关卡、目标或局数、茶壶条件不同，仅列出各自收益":"";
      return `<article class="saved-plan">
        <strong>${i+1} · ${esc(quests.get(c.quest)?.name||"自定义关卡")}</strong>
        <div class="small">${esc(servants.get(c.goal)?.name||"全队")} ${fmt(p.score)} 点 · COST ${p.cost}/${c.cost}${p.complete?"":" · 搜索达上限"}</div>
        <div class="small">${b.runs} 局 · 茶壶 ${b.tea} · 全队 ${fmt(p.total)} 点 · ${fmt(Math.round(p.total*60/b.seconds))} / 分钟</div>
        <b class="small">${diff}</b>
        <details><summary>队员与礼装</summary>${p.lineup.map(([pos,name,gear,value])=>
          `<p class="small">${pos} · ${esc(name)} ${value===null?"":fmt(value)}<br>${esc(gear)}</p>`).join("")}</details>
        <div class="plan-actions"><button data-restore="${i}">载入并重算</button><button class="text-button" data-drop="${i}">移除</button></div>
      </article>`;
    }).join("");
  }

  function clearResult() {
    currentPlan=null;
    $("pin-plan").disabled=true;
    $("plan-note").textContent="";
    $("bond-output").querySelectorAll("button,select,input").forEach(el=>el.disabled=true);
    renderBook();
  }

  function rememberPlan() {
    undoPlan=structuredClone(bond);
  }

  function memberActions(m,r,support) {
    const s=m.row.servant, id=s.id;
    const locked=["front","back"].includes(bond.rows.find(row=>row.id===id).position);
    const sources=[];
    function addCard(card,friend) {
      for (const effect of E.activeEffects(card,bond.event,friend)) {
        if (!E.matches(s.traits,effect.groups)) continue;
        sources.push(`${friend?"助战":"自有"} · ${card.name} ${effect.rate?"+"+effect.rate/10+"%":""}${effect.flat?" +"+effect.flat+" 点":""}`);
      }
    }
    support.cards.forEach(c=>addCard(c,true));
    for (const member of r.members) {
      addCard(member.ce,false);
      addCard(member.grandCe,false);
      if (member.row.maxBond) sources.push(`${member.row.servant.name} · 绊 15 +${bond.aura/10}%`);
      if (member.row.teamBondRate) sources.push(`占星的旅途 +${member.row.teamBondRate/10}%`);
    }
    if (bond.rate || bond.flat) sources.push(`全队额外 +${bond.rate/10}% · +${bond.flat} 点`);
    if (m.row.bonus) sources.push(`个人额外 +${m.row.bonus/10}%`);
    const raw=m.perRun*(r.budget.runs+r.budget.tea*(bond.teaMultiplier-1));
    const pos=bond.frontBonus?(m.front?20:0)+(bond.support==="front"?4:0):0;
    return `<div class="member-tools">
      <div class="plan-actions">
        <button data-member="${id}" data-position="${locked?"auto":m.front?"front":"back"}">${locked?"解锁":m.front?"锁前排":"锁后排"}</button>
        <button data-member="${id}" data-position="off"${bond.goal===id?" disabled":""}>${bond.goal===id?"目标从者":"排除重算"}</button>
        <span class="small">COST ${s.cost+(m.ce?.cost||0)}</span>
      </div>
      <details><summary>收益明细${raw>m.useful?" · 溢出 "+fmt(raw-m.useful):""}${locked?" / 改礼装":""}</summary>
        <p class="small">基础 ${fmt(bond.base)} · 站位 +${pos}% · 加成上限 ${bond.rateCap/10}%<br>
        ${sources.map(esc).join("<br>")}<br>含茶壶 ${fmt(raw)} → 有效 ${fmt(m.useful)}</p>
        ${locked?renderLockedGear(m.row):hint("锁定站位后可直接调整礼装。")}
      </details></div>`;
  }

  $("pin-plan").onclick=()=>{
    if (!currentPlan) return;
    const plans=planBook();
    $("plan-book").open=true;
    if (plans.some(p=>JSON.stringify(p)===JSON.stringify(currentPlan))) {
      $("plan-note").textContent="方案已保存";
      return;
    }
    if (plans.length>=5) {
      $("plan-note").textContent="已存满，请先移除一条";
      return;
    }
    plans.unshift(currentPlan);
    $("plan-note").textContent=persistState()?"已保存到本机":"仅本次有效，浏览器存储不可用";
    renderBook();
  };
  $("bond").addEventListener("click",e=>{
    const t=e.target.closest("button");
    if (!t) return;
    if (t.id==="mobile-solve") {
      solveBond(true);
    } else if (t.dataset.drop!==undefined) {
      planBook().splice(Number(t.dataset.drop),1);
      $("plan-note").textContent=persistState()?"已移除":"未能写入本机";
      renderBook();
    } else if (t.dataset.restore!==undefined || t.id==="undo-plan" || t.dataset.member) {
      if (t.id==="undo-plan") {
        if (!undoPlan) return;
        bond=undoPlan;
        undoPlan=null;
      } else {
        rememberPlan();
        if (t.dataset.member) {
          const id=Number(t.dataset.member);
          bond.rows.find(row=>row.id===id).position=t.dataset.position;
        } else {
          bond=structuredClone(planBook()[Number(t.dataset.restore)].config);
          $("plan-book").open=false;
        }
      }
      save();
      renderBond();
    }
  });

  function solveBond(scroll=false) {
    const out = $("bond-output"), button = $("solve-bond");
    clearResult();
    button.disabled = true;
    out.innerHTML = hint("正在搜索队伍和礼装…");
    const snapshot = bond;
    setTimeout(() => {
      if (snapshot !== bond) return;
      try {
        const {rows,cards,support}=bondInputs();
        const r = E.optimizeBond(rows,cards,support,{...bond,searchLimit:500});
        const target = servants.get(bond.goal);
        let html = `<div class="summary-box"><div class="small">${target?esc(target.name):"全队"}有效羁绊</div><div class="big">${fmt(r.score)}</div>
          <div class="small">${fmt(r.budget.runs)} 局 · 茶壶 ${fmt(r.budget.tea)} 个 · ${fmt(r.budget.ap)} AP · 约 ${(r.budget.seconds/60).toFixed(1)} 分钟</div></div>
          <div class="metrics"><div><strong>${r.cost} / ${bond.cost}</strong><span class="small">COST</span></div>
          <div><strong>${r.budget.ap?(r.useful/r.budget.ap).toFixed(1):"—"}</strong><span class="small">全队羁绊 / AP</span></div>
          <div><strong>${(r.useful*60/r.budget.seconds).toFixed(1)}</strong><span class="small">全队羁绊 / 分钟</span></div></div>`;
        if (target) html += hint(`全队合计 ${fmt(r.useful)} 点`);
        for (const front of [true,false]) {
          const members = r.members.filter((m)=>m.front===front);
          const friend = bond.support === (front?"front":"back");
          if (!members.length&&!friend) continue;
          html += `<h3 class="section-label">${front?"前排":"后排"}</h3>`;
          for (const m of members) {
            const gear=teamGear(m.ce,m.grandCe,m.bondCe,m.grand);
            html += `<div class="team-line"><div class="icon-label">${icon(m.row.servant,"servant")}<div><strong>${esc(m.row.servant.name)}</strong>
              ${m.row.servant.formName?`<div class="small">${esc(m.row.servant.formName)} · COST ${m.row.servant.cost}${m.row.teamBondRate?` · 全队羁绊 +${m.row.teamBondRate/10}%`:""}</div>`:""}
              <div class="small">${fmt(m.perRun)} / 局${m.row.maxBond?"，绊 15 已满":""}</div></div></div><span class="points">+${fmt(m.useful)}</span>
              <div class="team-gear small">${gear}</div>
              ${memberActions(m,r,support)}</div>`;
          }
          if (friend) {
            const s=findServant(bond.supportName);
            const gear=teamGear(support.cards[0],support.cards[1],support.dedicatedCard,support.grand);
            html += `<div class="team-line"><div class="icon-label">${s?icon(s,"servant"):""}<strong>${esc(bond.supportName||"助战")}</strong></div><div class="team-gear small">${gear}</div></div>`;
          }
        }
        html += r.complete ? hint("已遍历当前约束下的有效礼装组合与站位。整个计划使用同一队伍。")
          : '<p class="hint warning">礼装组合达到搜索上限。显示已找到的最佳队伍。缩小礼装池可验证全局最优。</p>';
        if (bond.demo) html += '<p class="hint warning">此结果使用演示配置。</p>';
        out.innerHTML = html;
        currentPlan=makePlan(r,support);
        $("pin-plan").disabled=false;
        renderBook();
      } catch (error) { out.innerHTML = fail(error.message); }
      finally {
        button.disabled = false;
        if (scroll===true) $("bond-result-title").scrollIntoView({block:"start"});
      }
    },20);
  }

  for (const id of ["bond-settings","damage-form"]) $(id).addEventListener("submit",(e)=>e.preventDefault());
  $("region").addEventListener("change",()=>{
    save();
    undoPlan=null;
    region = $("region").value;
    bindRegion();
    save();
  });
  window.addEventListener("hashchange",showTab);
  $("bond").addEventListener("input",(e)=>{
    const t=e.target;
    if (t.id==="ce-search") renderCePool();
    if (t.id==="supportName") { bond.supportName=t.value; stale(); }
    if (t.type!=="number" || !(t.id in bond)) return;
    const value = num(t.value,bond[t.id],Number(t.min),Number(t.max));
    bond[t.id]=["aura","rate","rateCap"].includes(t.id)?Math.round(value*10):t.id==="teaMultiplier"?value:Math.trunc(value);
    stale();
  });
  $("bond").addEventListener("change",(e)=>{
    const t=e.target;
    if (t.id==="bond-quest") {
      bond.quest=Number(t.value);
      const q=quests.get(bond.quest);
      if (q) Object.assign(bond,{base:q.bond,ap:q.ap,event:q.event,grand:q.grand});
      renderBondSettings();
      renderRoster();
      renderGear();
    } else if (t.dataset.raidPace) {
      bond.pace[t.dataset.raidPace]=Math.trunc(num(t.value,bond.seconds,1,86400));
      save();
      compareRaid();
      return;
    } else if (t.dataset.rowField) {
      const r=bond.rows.find((row)=>row.id===Number(t.closest("tr").dataset.row)), k=t.dataset.rowField;
      r[k]=t.type==="checkbox"?t.checked:["position","form"].includes(k)?t.value:k==="room"?(t.value===""?null:Math.trunc(num(t.value,0,0))):Math.round(num(t.value,0,0)*10);
      if (["position","grand","form","journey"].includes(k)) renderRoster();
    } else if (t.dataset.gearServant || t.dataset.combatCost) {
      const quick=t.closest("#bond-output");
      if (quick) rememberPlan();
      const r=bond.rows.find((row)=>row.id===Number(t.dataset.gearServant||t.dataset.combatCost));
      if (t.dataset.combatCost) r.combatCost=Math.trunc(num(t.value,12,0,30));
      else {
        r[t.dataset.gearKey]=Number(t.value);
        if (t.dataset.gearKey==="lockedCe") renderRoster();
      }
      if (quick) {
        renderRoster();
        stale(true);
        solveBond();
        return;
      }
    } else if (t.dataset.ownedCe || t.dataset.mlbCe) {
      const key=t.dataset.ownedCe?"cards":"unmlb", id=Number(t.dataset.ownedCe||t.dataset.mlbCe);
      bond[key]=bond[key].filter((v)=>v!==id);
      if (t.dataset.ownedCe?t.checked:!t.checked) bond[key].push(id);
      $("ce-summary").textContent=`编辑自有羁绊礼装池（${bond.cards.length} 张）`;
      if (t.dataset.mlbCe) renderCePool();
    } else if (["goal","supportPrimary","supportSecondary","supportBondCe"].includes(t.id)) {
      bond[t.id]=Number(t.value);
    } else if (t.id==="supportName") {
      bond.supportBondCe=bondConfig().supportBondCe;
      renderGear();
    } else if (["support","frontBonus","grand","supportGrand","supportMlb","supportMlb2"].includes(t.id)) {
      bond[t.id]=t.type==="checkbox"?t.checked:t.value;
      if (t.id==="grand") renderRoster();
      if (["support","grand","supportGrand"].includes(t.id)) renderGear();
    } else return;
    stale();
  });
  $("bond").addEventListener("click",(e)=>{
    const t=e.target.closest("button");
    if (!t) return;
    if (t.id==="compare-raid") compareRaid();
    if (t.id==="roster-add") {
      const s=findServant($("roster-lookup").value);
      if (!s||!addServant(s.id)) $("roster-message").textContent=s?"该从者已在从者池。":"请选择列表中的从者，或输入图鉴编号。";
    }
    if (t.id==="roster-empty"||t.dataset.remove) {
      bond.rows=t.id==="roster-empty"?[]:bond.rows.filter((r)=>r.id!==Number(t.dataset.remove));
      if (!bond.rows.some((r)=>r.id===bond.goal)) bond.goal=0;
      if (t.id==="roster-empty") bond.demo=false;
      renderRoster();
      renderBondSettings();
      stale();
    }
    if (t.id==="ce-empty") {
      bond.cards=[];
      renderGear();
      $("gear-editor").querySelector("details").open=true;
      stale();
    }
  });
  $("bond").addEventListener("keydown",(e)=>{
    if (e.key==="Enter"&&e.target.id==="roster-lookup") { e.preventDefault(); $("roster-add").click(); }
  });
  $("bond-reset").addEventListener("click",()=>{ undoPlan=null;bond=defaultBond();save();renderBond(); });
  $("export-agent").addEventListener("click",()=>{
    const exportData = {version:1, region, ...bondConfig()};
    const url=URL.createObjectURL(new Blob([JSON.stringify(exportData,null,2)],{type:"application/json"}));
    const a=document.createElement("a");
    a.href=url;
    a.download=`fgo-bond-${region.toLowerCase()}.json`;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
  });
  $("solve-bond").addEventListener("click",solveBond);
  $("bond-to-damage").addEventListener("click",()=>{
    damage.quest=bond.quest;
    damage.wave=0;
    const attacker=bond.rows.find((r)=>r.position==="front");
    if (attacker) chooseAttacker(attacker.id,attacker.form);
    renderDamage();
  });

  function renderSearch() {
    $("search-filters").innerHTML=`<div class="fields">
      <div class="name-combobox" id="name-combobox">
        ${field("从者名或图鉴编号",`<input id="term" role="combobox" aria-autocomplete="list" aria-expanded="false"
          aria-controls="name-suggestions" autocomplete="off" value="${esc(filters.term)}" placeholder="如 水提妈、提亚马特、450">`)}
        <div id="name-suggestions" class="name-suggestions" role="listbox" aria-label="匹配从者" hidden></div>
      </div>
      ${field("职阶",select("job",[["","全部"],...jobs()],filters.job))}
      ${field("星级",select("rarity",[["","全部"],...[0,1,2,3,4,5].map((v)=>[v,`${v} 星`])],filters.rarity))}
      ${field("副属性",select("attribute",[["","全部"],...Object.entries(E.attributes)],filters.attribute))}
    </div>`;
    renderGroups();
    renderSearchResults();
  }

  function searchShelf() {
    saved.searches ||= {};
    saved.searches[region] ||= {presets:[]};
    return saved.searches[region];
  }

  function restoreSearch(snapshot) {
    filters={...defaultFilters(),...structuredClone(snapshot?.filters||{})};
    if (filters.servantId&&!servants.has(filters.servantId)) filters.servantId=0;
    $("near-scope").value=snapshot?.nearScope==="all"?"all":"one";
    page=nearPage=1;
  }

  function searchSnapshot() {
    return {filters:structuredClone(filters),nearScope:$("near-scope").value};
  }

  function rememberSearch() {
    const shelf=searchShelf(), state=searchSnapshot();
    if (JSON.stringify(shelf.last)===JSON.stringify(state)) return;
    shelf.last=state;
    persistState();
  }

  function renderSearchMemory(selected="", message="") {
    const control=$("saved-search"), presets=searchShelf().presets;
    control.innerHTML=opt("",presets.length?"选择一个组合":"暂无已保存组合",selected)
      +presets.map(({name})=>opt(name,name,selected)).join("");
    control.disabled=!presets.length;
    $("load-search").disabled=$("remove-search").disabled=!control.value;
    $("search-memory-status").textContent=message;
  }

  function storeSearchPreset() {
    const title=$("search-name");
    const fallback=[filters.term.trim(),describeExpression(searchExpression()),
      filters.job&&job(filters.job),filters.rarity&&`${filters.rarity} 星`,E.attributes[filters.attribute]].filter(Boolean).join(" · ");
    const name=title.value.trim()||(fallback||"全部从者").slice(0,48);
    const presets=searchShelf().presets;
    const index=presets.findIndex((item)=>E.fold(item.name)===E.fold(name));
    if (index>=0) presets.splice(index,1);
    presets.unshift({name,state:searchSnapshot()});
    title.value="";
    const stored=persistState();
    renderSearchMemory(name,stored?`${index<0?"已保存":"已更新"}「${name}」。`:"已暂存。浏览器限制了本地保存。");
  }

  $("saved-search").addEventListener("change",()=>{
    $("load-search").disabled=$("remove-search").disabled=!$("saved-search").value;
  });
  $("save-search").addEventListener("click",storeSearchPreset);
  $("search-name").addEventListener("keydown",(e)=>{
    if (e.key==="Enter"&&!e.isComposing) {e.preventDefault();storeSearchPreset();}
  });
  $("load-search").addEventListener("click",()=>{
    const name=$("saved-search").value;
    const preset=searchShelf().presets.find((item)=>item.name===name);
    if (!preset) return;
    restoreSearch(preset.state);
    renderSearch();
    renderSearchMemory(name,`已应用「${name}」。`);
  });
  $("remove-search").addEventListener("click",()=>{
    const name=$("saved-search").value;
    const shelf=searchShelf();
    shelf.presets=shelf.presets.filter((item)=>item.name!==name);
    persistState();
    renderSearchMemory("",`已删除「${name}」。`);
  });

  function closeNameChoices() {
    $("name-suggestions").hidden=true;
    $("term").setAttribute("aria-expanded","false");
    $("term").removeAttribute("aria-activedescendant");
    activeName=-1;
  }

  function showNameChoices() {
    if (!filters.term.trim()||filters.servantId) {closeNameChoices();return;}
    nameChoices=E.searchServantNames(R.servants,filters.term).slice(0,9);
    const list=$("name-suggestions");
    if (!nameChoices.length) {closeNameChoices();return;}
    activeName=-1;
    list.innerHTML=nameChoices.map((s,index)=>`<div class="name-option icon-label" id="name-option-${index}"
      data-name-choice="${index}" role="option" aria-selected="false">${icon(s,"servant",true,false)}
      <div><strong>${esc(s.name)}</strong><div class="small">${esc(job(s.class))} · No.${s.id}</div></div></div>`).join("");
    list.hidden=false;
    $("term").setAttribute("aria-expanded","true");
    $("term").removeAttribute("aria-activedescendant");
  }

  function pickName(index) {
    const servant=nameChoices[index];
    if (!servant) return;
    filters.servantId=servant.id;
    filters.term=`${job(servant.class)}阶 ${servant.name}`;
    $("term").value=filters.term;
    closeNameChoices();
    page=nearPage=1;
    renderSearchResults();
  }

  function updateNameSearch() {
    filters.term=$("term").value;
    filters.servantId=0;
    page=nearPage=1;
    renderSearchResults();
    showNameChoices();
  }

  const npModes = {aoe:"全体攻击",single:"单体攻击",support:"辅助"};
  const npCards = {1:"蓝卡 Arts",2:"红卡 Buster",3:"绿卡 Quick"};
  const logicChoices = [["and","且 · 全部满足"],["or","或 · 任一满足"]];
  const traitRule = (value) => ({kind:"trait",value});
  const ruleKey = ({kind,value}) => `${kind}:${value}`;
  const readRule = (key) => {
    const [kind,raw] = key.split(":");
    const value = ["trait","ce","rarity","npCard"].includes(kind) ? Number(raw) : raw;
    return {kind,value};
  };
  const groups = () => filters.expression.rules;

  function ruleLabel({kind,value}) {
    switch (kind) {
      case "trait": return trait(value);
      case "preset": return E.traitPresets[value]?.label || String(value);
      case "ce": return ces.get(value)?.name || `礼装 No.${value}`;
      case "class": return `${job(value)}阶`;
      case "attribute": return `${E.attributes[value]}属性`;
      case "rarity": return `${value} 星`;
      case "npMode": return `${npModes[value]}宝具`;
      case "npCard": return `${npCards[value]}宝具`;
      default: return String(value);
    }
  }

  function conditionCatalog() {
    const tags = [...new Set(R.servants.flatMap((s)=>s.traits))].filter((id)=>C.traitNames[id]||[203,304,301,2780,2858].includes(id))
      .sort((a,b)=>locale(trait(a),trait(b)));
    const featured = [...new Set(R.ces.flatMap((c)=>c.effects.flat().flatMap((effect)=>effect.groups.flat())))].filter((id)=>id>0&&tags.includes(id));
    const alignment = (id)=>id>=300&&id<330 || id>=200&&id<=204 || id>=1&&id<=3;
    const basics = (id)=>[1000,2001,2780,2858].includes(id) || (id>=100&&id<180)
      || /^(?:职阶|副属性|性别|稀有度|属性)[:：]/.test(trait(id));
    const pairs = (kind, values) => values.map((value)=>{
      const rule={kind,value};
      return [ruleKey(rule),ruleLabel(rule)];
    });
    return [
      ["羁绊礼装 · 按受益对象",R.ces.filter((c)=>c.effects.flat().some((e)=>e.groups.length))
        .sort((a,b)=>locale(a.name,b.name)).map((c)=>[`ce:${c.id}`,`${c.name} — ${ceCondition(c)}`])],
      ["常用羁绊加成特性",[
        ...pairs("preset",Object.keys(E.traitPresets)), ...pairs("trait",featured.sort((a,b)=>locale(trait(a),trait(b)))),
      ]],
      ["职阶、星级、天地人星兽",[
        ...pairs("class",jobs().map(([key])=>key)), ...pairs("rarity",[0,1,2,3,4,5]),
        ...pairs("attribute",Object.keys(E.attributes)),
      ]],
      ["宝具类型与卡色",[...pairs("npMode",Object.keys(npModes)),...pairs("npCard",[1,2,3])]],
      ["阵营与性别",pairs("trait",tags.filter(alignment))],
      ["通用特性",pairs("trait",tags.filter((id)=>!alignment(id)&&basics(id)))],
      ["其他特性",pairs("trait",tags.filter((id)=>!alignment(id)&&!basics(id)&&!featured.includes(id)))],
    ];
  }

  function ceCondition(card) {
    const group = card.effects[1].find((e)=>e.groups.length) || card.effects[0].find((e)=>e.groups.length);
    if (!group) return "不限特性";
    return `${group.rate ? `+${group.rate/10}%` : `+${group.flat} 点`} ${group.groups.map((items)=>
      items.map((id)=>id<0?`非${trait(-id)}`:trait(id)).join("且")).join(" 或 ")}${group.event ? "（活动限定）" : ""}`;
  }

  function conditionOptions(query="") {
    const words=E.fold(query).split(/\s+/).filter(Boolean);
    return opt("","从分类中选择条件","")+conditionCatalog().map(([label,options])=>{
      const items=options.filter(([id,name])=>words.every((word)=>E.fold(`${id} ${name} ${label}`).includes(word)));
      return items.length?`<optgroup label="${esc(label)}">${items.map(([id,name])=>opt(id,name)).join("")}</optgroup>`:"";
    }).join("");
  }

  function renderGroups() {
    const options=conditionOptions();
    $("trait-groups").innerHTML=`<div class="search-logic">${field("组间关系",select("group-operator",logicChoices,filters.expression.op))}
      <p id="search-expression" class="small" aria-live="polite"></p></div>
      ${groups().map((group,i)=>`<div class="trait-group"><div class="trait-group-head">
        <div class="group-operator">${field(`条件组 ${i+1} · 组内关系`,select(`operator-${i}`,logicChoices,group.op))}</div>
        <button type="button" data-remove-group="${i}" class="text-button">移除组</button></div>
        <div class="condition-chips">${group.rules.map((rule,k)=>`${k?`<span class="or">${group.op==="or"?"或":"且"}</span>`:""}
          <button class="chip" data-remove-rule="${i},${k}" type="button" title="移除此条件">${esc(ruleLabel(rule))} ×</button>`).join("")}</div>
        <div class="condition-picker">
          <input data-condition-query="${i}" placeholder="搜索礼装、特性或编号" aria-label="筛选条件组 ${i+1} 的选项">
          <select data-condition-pick="${i}" aria-label="选择条件组 ${i+1} 的条件">${options}</select>
          <button type="button" data-add-rule="${i}">加入本组</button>
        </div><p data-condition-preview="${i}" class="small"></p></div>`).join("")}`;
  }

  function searchExpression() {
    return {op:filters.expression.op,rules:groups().filter((group)=>group.rules.length)};
  }

  function describeExpression(condition) {
    if (!condition.rules) return ruleLabel(condition);
    return condition.rules.map((rule)=>{
      const label=describeExpression(rule);
      return rule.rules?.length>1?`(${label})`:label;
    }).join(condition.op==="or"?" 或 ":" 且 ");
  }

  function hitRules(servant, expression) {
    const fits=(rule)=>E.conditionMatches(servant,rule,ces);
    if (!expression.rules) return fits(expression)?[expression]:[];
    const rules=expression.op==="or"?expression.rules.filter(fits):expression.rules;
    return rules.flatMap((rule)=>hitRules(servant,rule));
  }

  function searchTags(servant, expression, targeted) {
    const toChip=(label)=>`<span class="chip">${esc(label)}</span>`;
    const hits=[...new Map(hitRules(servant,expression).map((rule)=>[ruleKey(rule),rule])).values()];
    const selectedCes=new Set(hits.flatMap((rule)=>rule.kind==="ce"?[rule.value]:rule.value==="chaoticSeven"?[2509]:[]));
    const selectedTraits=new Set(hits.flatMap((rule)=>rule.kind==="trait"?[rule.value]:
      rule.kind==="preset"?E.traitPresets[rule.value].traits:[]));
    const titles=targeted.filter((ce)=>!selectedCes.has(ce.id)&&ce.effects.flat().some((effect)=>
      effect.groups.length&&(effect.rate>0||effect.flat>0)&&E.matches(servant.traits,effect.groups)))
      .map((ce)=>`${ce.name}${ce.effects.flat().some((effect)=>effect.event)?"（活动）":""}`);
    const priority=[300,301,302,303,304,305,203,200,201,202,204,2780,2858];
    const common=priority.filter((id)=>servant.traits.includes(id)&&!selectedTraits.has(id)).map(trait);
    const details=servant.traits.filter((id)=>C.traitNames[id]&&id!==servant.svtId).map(trait);
    return `<div class="candidate-tags">
      ${hits.length?`<div><span class="small">已满足</span>${hits.map((rule)=>toChip(ruleLabel(rule))).join("")}</div>`:""}
      ${titles.length?`<div><span class="small">${hits.length?"其他加成礼装":"适用加成礼装"}</span>${titles.slice(0,5).map(toChip).join("")}</div>`:""}
      ${titles.length>5?`<details><summary>其余 ${titles.length-5} 张礼装</summary>${titles.slice(5).map(toChip).join("")}</details>`:""}
      ${common.length?`<div>${common.map(toChip).join("")}</div>`:""}
      ${details.length?`<details><summary>图鉴特性（${details.length}）</summary>${details.map(toChip).join("")}</details>`:""}
    </div>`;
  }

  function searchTable(items, expression, targeted, current, near=false) {
    const size=near?20:40;
    const last=Math.max(1,Math.ceil(items.length/size));
    current=Math.min(current,last);
    if (near) nearPage=current;
    else page=current;
    if (!items.length) return hint(near?"当前没有符合缺项范围的候选。":"没有从者符合当前条件。");
    return `<div class="scroll-table"><table class="search-table"><thead><tr><th>从者</th><th>职阶</th><th>星级</th>${near?"<th>缺少条件</th>":""}<th>满足条件与图鉴标签</th><th>操作</th></tr></thead>
      <tbody>${items.slice((current-1)*size,current*size).map((item)=>{
        const s=near?item.servant:item;
        const missing=near?item.missing.map((rule)=>`<span class="chip missing">缺${esc(rule.kind==="trait"&&rule.value===2780?"灵衣":describeExpression(rule))}</span>`).join(""):"";
        return `<tr><td><div class="icon-label">${icon(s,"servant")}<div><strong>${esc(s.name)}</strong><div class="small">No.${s.id}</div></div></div></td>
        <td>${esc(job(s.class))}</td><td>${s.rarity} 星</td>${near?`<td>${missing}</td>`:""}<td>${searchTags(s,expression,targeted)}</td>
        <td><button data-add-roster="${s.id}" class="text-button" type="button">${bond.rows.some((r)=>r.id===s.id)?"已在从者池":"加入编队池"}</button>
        <button data-to-damage="${s.id}" class="text-button" type="button">算伤害</button>
        ${link(`https://apps.atlasacademy.io/db/${region}/servant/${s.id}`,"图鉴")}</td></tr>`;
      }).join("")}</tbody></table></div>
      ${last>1?`<div class="actions"><button data-page="${current-1}" data-page-target="${near?"near":"main"}" ${current===1?"disabled":""}>上一页</button><span class="small">${current} / ${last}</span>
        <button data-page="${current+1}" data-page-target="${near?"near":"main"}" ${current===last?"disabled":""}>下一页</button></div>`:""}`;
  }

  function renderSearchResults() {
    rememberSearch();
    const expression=searchExpression();
    const summary=$("search-expression");
    if (summary) summary.textContent=describeExpression(expression)||"尚未加入组合条件。";
    const {full,near}=E.searchCandidates(R.servants,{...filters,expression},ces);
    const targeted=R.ces.filter((c)=>c.effects.flat().some((effect)=>effect.groups.length));
    $("result-count").textContent=`${full.length} 骑`;
    $("search-results").innerHTML=searchTable(full,expression,targeted,page);
    $("near-section").hidden=!expression.rules.length;
    if (expression.rules.length) {
      const onlyOne=$("near-scope").value==="one";
      const candidates=onlyOne?near.filter(({missing})=>missing.length===1):near;
      $("near-count").textContent=`${candidates.length} 骑${onlyOne?"只差一项":"未完全满足组合条件"}`;
      $("near-results").innerHTML=searchTable(candidates,expression,targeted,nearPage,true);
    } else $("near-results").replaceChildren();
  }

  function addRule(i) {
    const picker=document.querySelector(`[data-condition-pick="${i}"]`);
    if (!picker.value || groups()[i].rules.some((rule)=>ruleKey(rule)===picker.value)) return;
    groups()[i].rules.push(readRule(picker.value));
    page=nearPage=1;
    renderGroups();
    renderSearchResults();
    document.querySelector(`[data-condition-query="${i}"]`).focus();
  }

  $("search-example").addEventListener("click",()=>{
    filters=defaultFilters();
    filters.expression.rules=[{op:"and",rules:[{kind:"preset",value:"chaoticSeven"},traitRule(2780)]},{op:"or",rules:[203,304].map(traitRule)}];
    page=nearPage=1;renderSearch();
  });
  $("clear-filters").addEventListener("click",()=>{
    filters=defaultFilters();page=nearPage=1;$("near-scope").value="one";renderSearch();
  });
  $("add-group").addEventListener("click",()=>{
    groups().push({op:"or",rules:[]});renderGroups();renderSearchResults();
    document.querySelector(`[data-condition-query="${groups().length-1}"]`).focus();
  });
  $("search").addEventListener("input",(e)=>{
    const t=e.target;
    if (t.id==="term") {
      if (!e.isComposing) updateNameSearch();
      return;
    }
    if (t.dataset.conditionQuery!==undefined) {
      const i=t.dataset.conditionQuery;
      const picker=document.querySelector(`[data-condition-pick="${i}"]`);
      picker.innerHTML=conditionOptions(t.value);
      document.querySelector(`[data-condition-preview="${i}"]`).textContent=`${picker.options.length-1} 个可选条目`;
    }
    if (!["job","rarity","attribute"].includes(t.id)) return;
    filters[t.id]=t.value;page=nearPage=1;renderSearchResults();
  });
  $("search").addEventListener("compositionend",(e)=>{if(e.target.id==="term") updateNameSearch();});
  $("search").addEventListener("focusin",(e)=>{if(e.target.id==="term") showNameChoices();});
  $("search").addEventListener("focusout",(e)=>{
    if(e.target.id==="term"&&!$("name-combobox").contains(e.relatedTarget)) closeNameChoices();
  });
  $("search").addEventListener("pointerdown",(e)=>{
    if(e.target.closest("[data-name-choice]")) e.preventDefault();
  });
  $("search").addEventListener("change",(e)=>{
    const t=e.target;
    if (t.id==="near-scope") {nearPage=1;renderSearchResults();return;}
    if (t.dataset.conditionPick!==undefined) {
      const row=document.querySelector(`[data-condition-preview="${t.dataset.conditionPick}"]`);
      if (!t.value) { row.textContent="";return; }
      const rule=readRule(t.value);
      const c=rule.kind==="ce"?ces.get(rule.value):null;
      const count=R.servants.filter((s)=>E.conditionMatches(s,rule,ces)).length;
      row.innerHTML=`<span class="icon-label">${c?icon(c,"ce",true):""}${esc(c?ceCondition(c):ruleLabel(rule))} · 可匹配 ${count} 骑</span>`;
      return;
    }
    if (t.id==="group-operator") filters.expression.op=t.value;
    else if (t.id.startsWith("operator-")) groups()[Number(t.id.slice(9))].op=t.value;
    else return;
    page=nearPage=1;renderGroups();renderSearchResults();
  });
  $("search").addEventListener("keydown",(e)=>{
    if (e.target.id==="term"&&!e.isComposing&&e.keyCode!==229) {
      const list=$("name-suggestions");
      if (e.key==="Escape"&&!list.hidden) {
        e.preventDefault();closeNameChoices();
      } else if (["ArrowDown","ArrowUp"].includes(e.key)) {
        if (list.hidden) showNameChoices();
        if (!list.hidden) {
          e.preventDefault();
          const step=e.key==="ArrowDown"?1:-1;
          activeName=activeName<0?(step>0?0:nameChoices.length-1):
            (activeName+step+nameChoices.length)%nameChoices.length;
          for (const option of list.children) option.setAttribute("aria-selected",String(Number(option.dataset.nameChoice)===activeName));
          const option=$(`name-option-${activeName}`);
          $("term").setAttribute("aria-activedescendant",option.id);
          option.scrollIntoView({block:"nearest"});
        }
      } else if (e.key==="Enter"&&!list.hidden&&activeName>=0) {
        e.preventDefault();pickName(activeName);
      }
      return;
    }
    if (e.key!=="Enter"||e.target.dataset.conditionQuery===undefined) return;
    e.preventDefault();
    const i=e.target.dataset.conditionQuery;
    const picker=document.querySelector(`[data-condition-pick="${i}"]`);
    if (picker.options.length===2) { picker.selectedIndex=1;addRule(Number(i)); }
    else picker.focus();
  });
  $("search").addEventListener("click",(e)=>{
    if(e.target.id==="term") {showNameChoices();return;}
    const choice=e.target.closest("[data-name-choice]");
    if(choice) {pickName(Number(choice.dataset.nameChoice));return;}
    const t=e.target.closest("button");
    if (!t) return;
    if (t.dataset.addRule!==undefined) addRule(Number(t.dataset.addRule));
    if (t.dataset.removeGroup!==undefined||t.dataset.removeRule) {
      if (t.dataset.removeGroup!==undefined) groups().splice(Number(t.dataset.removeGroup),1);
      else { const [group,index]=t.dataset.removeRule.split(",").map(Number);groups()[group].rules.splice(index,1); }
      page=nearPage=1;renderGroups();renderSearchResults();
    }
    if (t.dataset.page) {
      if (t.dataset.pageTarget==="near") nearPage=Number(t.dataset.page);
      else page=Number(t.dataset.page);
      renderSearchResults();
    }
    if (t.dataset.addRoster) { addServant(Number(t.dataset.addRoster));renderSearchResults(); }
    if (t.dataset.toDamage) {
      chooseAttacker(Number(t.dataset.toDamage));renderDamage();location.hash="damage";
    }
  });

  function chooseAttacker(id, form) {
    if (!servants.has(id)) return;
    damage.attacker=id;
    const initial=E.servantForm(servants.get(id),id===1?(quests.get(damage.quest)?.mashForm||form):"");
    damage.form=initial.form;
    damage.atk=initial.atk;
    damage.npIndex="";
    damage.target=0;
  }

  function questData() {
    const q=damage.quest===-1?damage.searched:quests.get(damage.quest);
    if (!q) return {q:null,waves:[{wave:1,enemies:damage.manual}],region};
    if (q.waves.length) return {q,waves:q.waves,region:q.enemyRegion||region};
    if (region==="CN") {
      const jp=C.regions.JP.quests.find((j)=>j.id===q.id&&j.phase===q.phase&&j.waves.length);
      if (jp) return {q,waves:jp.waves,region:"JP"};
    }
    return {q,waves:[{wave:1,enemies:damage.manual}],region};
  }

  function waveEnemies() {
    const data=questData();
    return data.waves.filter((w)=>!damage.wave||w.wave===damage.wave).flatMap((w)=>w.enemies.map((enemy,index)=>{
      const key=[damage.quest,w.wave,index].join(",");
      return {...enemy,...damage.edited[key],key,wave:w.wave,index};
    }));
  }

  function renderDamageQuests() {
    const d=damage, selected=questData();
    const enemyRows=waveEnemies();
    const jobKeys=[...new Set(["unknown",...Object.keys(E.classes),...enemyRows.map((e)=>e.class)])];
    const enemyFields=(e,key)=>{
      const edit=(name,inner)=>field(name,inner.replace("data-enemy-field",`data-enemy-key="${key}" data-enemy-field`));
      return `<div class="fields">
        ${edit("名称",`<input data-enemy-field="name" value="${esc(e.name)}">`)}
        ${edit("HP",`<input data-enemy-field="hp" type="number" min="1" value="${e.hp}">`)}
        ${edit("职阶",`<select data-enemy-field="class">${jobKeys.map((k)=>opt(k,job(k),e.class)).join("")}</select>`)}
        ${edit("副属性",`<select data-enemy-field="attribute">${[["unknown","无相性"],...Object.entries(E.attributes)].map(([k,v])=>opt(k,v,e.attribute)).join("")}</select>`)}
        ${edit("额外特性 ID",`<input data-enemy-field="traits" value="${esc(e.traits?.join(",")||"")}" placeholder="逗号分隔">`)}
      </div>`;
    };
    $("damage-quests").innerHTML=`
      ${field("关卡阶段",questSelect("damage-quest",d.quest))}
      ${selected.q ? `<p class="hint ${selected.region!==region?"warning":""}">${esc(selected.q.name)} ·
        ${selected.region!==region?"国服缺敌方资料，当前引用日服同 ID、同进度的参考数据。":`敌方数据来自 ${region}。`}
        ${link(atlas(selected.region,selected.q),"查看敌方资料")}</p>` : ""}
      ${selected.waves.length>1?field("波次",select("wave",[[0,"全部波次"],...selected.waves.map((w)=>[w.wave,`第 ${w.wave} 波`])],d.wave)):""}
      <details ${enemyRows.length?"":"open"}><summary>导入其他关卡或编辑敌人</summary>
        <div class="inline-form"><input id="quest-import" placeholder="关卡 ID 或 Atlas 关卡链接" aria-label="Atlas 关卡 ID">
          <input id="quest-phase" type="number" min="1" value="1" aria-label="关卡进度" style="max-width:64px">
          <button type="button" id="import-quest">读取 Atlas</button></div>
        ${d.error?fail(d.error):""}
        ${enemyRows.map((e)=>`<div class="enemy"><h3>第 ${e.wave} 波 · 敌人 ${e.index+1}</h3>${enemyFields(e,e.key)}</div>`).join("")}
        ${selected.waves.some((w)=>w.enemies.length)&&d.quest!==0?
          '<button type="button" class="text-button" id="copy-manual">复制为自定义敌阵</button>':
          '<button type="button" id="add-enemy">＋ 添加自定义敌人</button>'}
        ${d.quest===0&&d.manual.length?'<button type="button" class="text-button" id="clear-enemy">清空自定义敌阵</button>':""}
      </details>`;
  }

  function selectedNP() {
    const d=damage, list=E.servantForm(servants.get(d.attacker),d.form).nps;
    if (d.attacker===1&&d.form!=="paladin-sword"&&d.npIndex!=="manual") return null;
    return d.npIndex==="manual"?null:list.find((n)=>String(n.id)===String(d.npIndex))||list[0]||null;
  }

  function renderDamageForm() {
    const d=damage, s=E.servantForm(servants.get(d.attacker),d.form), np=selectedNP();
    const supportForm=s.forms&&s.form!=="paladin-sword";
    const nps=supportForm?[["support",`${s.details.nps[0]?.name||"辅助宝具"} · 无直接伤害`],["manual","自填倍率与卡色"]]:
      [...s.nps.map((n)=>[n.id,`${n.name} · ${n.scope?"全体":"单体"} · ${n.rank>1?"强化版":"基础版"} (${n.id})`]),["manual","自填倍率与卡色"]];
    const baseBuffs=[["攻击力提升 %","atkBuff"],["指令卡性能 %","cardBuff"],["宝具威力 %","npBuff"],
      ["特攻状态／威力 %","powerBuff"],["活动威力 %","eventBuff"],["宝具自带特攻倍率 %（0 自动）","special"]];
    const advanced=[["敌方防御 %","defense"],["敌方卡色耐性 %","cardResist"],["敌方特殊耐性 %","specialDefense"],
      ["独立伤害提升 %","damageSpecial"],["覆盖职阶倍率（0 自动）","classOverride"],["固定伤害增加","flat"],["固定减伤","cut"]];
    const wave=waveEnemies();
    $("damage-form").innerHTML=`
      <div class="inline-form"><input id="attacker-lookup" list="attacker-list" value="${esc(s.name)}" aria-label="打手从者">
        <button type="button" id="choose-attacker">选用从者</button></div>
      ${servantList("attacker-list")}<a class="search-shortcut small" href="#search">按特性挑选从者</a><p id="attacker-message" class="hint"></p>
      <div class="fields two">
        ${s.forms?field("玛修战斗形态",select("damage-form-choice",formChoices(s,true),s.form)):""}
        ${field("宝具版本",select("npIndex",nps,np?.id||(supportForm&&d.npIndex!=="manual"?"support":"manual")))}
        ${field("宝具等级",select("level",[1,2,3,4,5].map((i)=>[i,`宝具 Lv.${i}`]),d.level))}
        ${field("Overcharge",select("oc",[1,2,3,4,5].map((i)=>[i,`${i*100}%`]),d.oc))}
        ${field("从者 ATK（可改为实际等级）",input("atk",d.atk))}
        ${field("芙芙与礼装额外 ATK",input("extraAtk",d.extraAtk))}
        ${!np&&(!supportForm||d.npIndex==="manual")?field("卡色",select("card",[[1,"Arts"],[2,"Buster"],[3,"Quick"]],d.card)):""}
        ${!np&&(!supportForm||d.npIndex==="manual")?field("自填宝具倍率 %",input("multiplier",d.multiplier)):""}
        ${wave.length>1&&(!np||!np.scope)?field("单体目标",select("target",[[0,"逐个敌人分别试算"],...wave.map((e)=>[e.key,`第 ${e.wave} 波 · ${e.name}`])],d.target)):""}
      </div><div class="fields">${baseBuffs.map(([l,k])=>field(l,input(k,d[k],k==="special"?0:-100,10000,.1))).join("")}</div>
      <details><summary>敌方减伤、固定伤害与职阶修正</summary>
        <div class="fields">${advanced.map(([l,k])=>field(l,input(k,d[k],k==="classOverride"||k==="flat"||k==="cut"?0:-100,1000000,.01))).join("")}</div></details>
      <p class="hint">把实际生效的技能、被动、活动 Buff 和敌方减伤填入对应区间。宝具等级与强化状态按账号手动选择。</p>`;
  }

  function renderDamage() {
    renderDamageQuests();
    renderDamageForm();
    calcDamage();
  }

  function calcDamage() {
    const el=$("damage-output");
    const d=damage, np=selectedNP(), s=E.servantForm(servants.get(d.attacker),d.form);
    if (s.forms&&!np&&d.npIndex!=="manual") {
      el.innerHTML=`<div class="summary-box icon-label">${icon(s,"servant")}<div><h3>${esc(s.formName)}</h3>
        <p class="small">${esc(s.details.nps[0]?.name||"此阶段尚无可用宝具")} · 无直接伤害</p></div></div>`;
      return;
    }
    let list=waveEnemies();
    if (d.target&&(!np||!np.scope)) list=list.filter((e)=>e.key===d.target);
    if (!list.length) {
      el.innerHTML=hint("没有敌方资料。请换用预置阶段、从 Atlas 导入，或添加自定义敌人。");
      return;
    }
    const atk=d.atk+d.extraAtk;
    const multi=np?np.levels[d.level-1]:d.multiplier;
    const options={...d,atk,np,card:np?.card||d.card,multiplier:multi};
    const supported=["damageNp","damageNpPierce","damageNpIndividual","damageNpRare","damageNpStateIndividualFix","damageNpAndOrCheckIndividuality"];
    const complex=np&&(!supported.includes(np.type)||np.multi);
    let html=`<div class="summary-box icon-label">${icon(s,"servant")}<div><div class="small">宝具 Lv.${d.level} · 倍率 ${fmt(multi)}%</div>
      <h3>${esc(s.name)} · ${esc(np?.name||"自定义宝具")}</h3>
      <div class="small">总 ATK ${fmt(atk)} · ${np?.scope?"全体":"逐个目标试算"}</div></div></div>`;
    if (complex) html+='<p class="hint warning">此宝具有复合伤害或特殊倍率。本页按主要伤害段估算，可手动覆盖特攻倍率。请到 Laplace 核对。</p>';
    el.innerHTML=html+list.map((enemy)=>{
      const o=E.npDamage(C,s,enemy,options);
      const percent=Number(o.chance.toFixed(1));
      return `<section class="enemy"><h3>第 ${enemy.wave} 波 · ${esc(enemy.name)}</h3><div class="small">HP ${fmt(enemy.hp)} · ${esc(job(enemy.class))} · ${esc(E.attributes[enemy.attribute]||"无相性")}</div>
        <div class="metrics">
          <div><strong>${fmt(o.min)}</strong><span class="small">最低</span></div>
          <div><strong>${fmt(o.mid)}</strong><span class="small">标准</span></div>
          <div><strong>${fmt(o.max)}</strong><span class="small">最高</span></div></div>
        <div class="healthbar" aria-hidden="true"><span style="width:${percent}%"></span></div>
        <div class="small">${percent===100?"最低乱数可击杀":percent===0?"最高乱数也未击杀":`击杀率 ${percent}%`} · 职阶 ×${o.classRate} · 副属性 ×${o.attribute} · 宝具特攻 ×${o.special}</div>
      </section>`;
    }).join("")+hint("击杀率按 0.900–1.099 的 200 档乱数估算。破条、特殊护盾和敌方脚本需在战斗模拟器中核对。");
  }

  async function importQuest() {
    const raw=$("quest-import").value.trim();
    const path=raw.match(/\/quest\/(\d+)(?:\/(\d+))?/);
    const id=path?Number(path[1]):Math.trunc(num(raw,0,0));
    const phase=path?.[2]?Number(path[2]):Math.trunc(num($("quest-phase").value,1,1,100));
    const activeDamage=damage, r=region;
    if (!id) { damage.error="请输入关卡 ID 或含有 /quest/ID 的 Atlas 链接。";renderDamageQuests();return; }
    const button=$("import-quest");
    button.disabled=true;
    button.textContent="正在读取…";
    const parse=(x)=>x.stages.filter((s)=>s.enemies.length).map((s)=>({wave:s.wave,enemies:s.enemies.map((e)=>({
      name:e.svt.name||e.name,hp:e.hp,class:e.svt.className,attribute:e.svt.attribute,rarity:e.svt.rarity,
      traits:e.traits.map((tag)=>tag.id),
    }))}));
    async function request(source) {
      const response=await fetch(`https://api.atlasacademy.io/nice/${source}/quest/${id}/${phase}`,{signal:AbortSignal.timeout(12000)});
      if (!response.ok) throw new Error(`Atlas HTTP ${response.status}`);
      return response.json();
    }
    try {
      const known=quests.get(id);
      if (known?.phase===phase) {
        damage.quest=id;
      } else {
        let q=await request(r), waves=parse(q), enemyRegion=r;
        if (!waves.length&&r==="CN") {
          try { waves=parse(await request("JP"));if (waves.length) enemyRegion="JP"; } catch {}
        }
        if (damage!==activeDamage) return;
        damage.quest=-1;
        damage.searched={id,phase,name:q.name,waves,enemyRegion};
      }
      damage.wave=0;damage.target=0;damage.error="";
    } catch (err) {
      if (damage!==activeDamage) return;
      damage.error=`读取失败（${err.message}）。确认关卡与进度，或手动添加敌人。`;
    }
    if (damage!==activeDamage) return;
    renderDamage();
    $("damage-quests").querySelector("details").open=true;
  }

  $("damage").addEventListener("click",(e)=>{
    const t=e.target.closest("button");
    if (!t) return;
    if (t.id==="choose-attacker") {
      const s=findServant($("attacker-lookup").value);
      if (!s) { $("attacker-message").textContent="请选择一个从者，或输入图鉴编号。";return; }
      chooseAttacker(s.id);renderDamageForm();calcDamage();
    }
    if (t.id==="import-quest") importQuest();
    if (["add-enemy","clear-enemy","copy-manual"].includes(t.id)) {
      if (t.id==="copy-manual") damage.manual=waveEnemies().map((enemy)=>({...enemy}));
      if (t.id==="add-enemy") damage.manual.push({name:`自定义敌人 ${damage.manual.length+1}`,hp:100000,class:"unknown",attribute:"unknown",traits:[]});
      if (t.id==="clear-enemy") damage.manual=[];
      damage.quest=0;damage.wave=0;damage.target=0;
      for (const key of Object.keys(damage.edited)) if (key.startsWith("0,")) delete damage.edited[key];
      renderDamage();
      $("damage-quests").querySelector("details").open=true;
    }
  });
  $("damage").addEventListener("input",(e)=>{
    const t=e.target;
    if (t.dataset.enemyField) {
      const key=t.dataset.enemyKey, name=t.dataset.enemyField;
      damage.edited[key]||={};
      damage.edited[key][name]=name==="traits"?t.value.split(/[,，\s]+/).filter(Boolean).map(Number).filter(Number.isInteger)
        :name==="hp"?Math.trunc(num(t.value,1,1)):t.value;
      if (damage.quest===0) Object.assign(damage.manual[Number(key.split(",").at(-1))],damage.edited[key]);
      calcDamage();return;
    }
    if (t.type==="number"&&Object.hasOwn(damage,t.id)) damage[t.id]=num(t.value,0,Number(t.min),Number(t.max));
  });
  $("damage").addEventListener("change",(e)=>{
    const t=e.target;
    if (t.id==="damage-quest") { damage.quest=Number(t.value);damage.wave=0;damage.target=0;renderDamage();return; }
    if (t.id==="wave") { damage.wave=Number(t.value);damage.target=0;renderDamage();return; }
    if (t.id==="npIndex") { damage.npIndex=t.value;damage.target=0;renderDamageForm(); }
    if (t.id==="damage-form-choice") {
      const form=E.servantForm(servants.get(damage.attacker),t.value);
      damage.form=form.form;damage.atk=form.atk;damage.npIndex="";damage.target=0;renderDamageForm();
    }
    if (["level","oc","card","target"].includes(t.id)) damage[t.id]=t.id==="target"?t.value:Number(t.value);
    calcDamage();
  });
  $("damage").addEventListener("keydown",(e)=>{
    const buttons={ "attacker-lookup":"choose-attacker","quest-import":"import-quest","quest-phase":"import-quest" };
    if (e.key==="Enter"&&buttons[e.target.id]) { e.preventDefault();$(buttons[e.target.id]).click(); }
  });
  $("calc-damage").addEventListener("click",calcDamage);

  function renderResources() {
    const projects=[
      ["FGO 羁绊规划器","支持 Windows 离线、Android、账户库存、茶壶、梦火、分段换人和冠位礼装。适合规划多队轮换。",
        [["https://github.com/Gulzar2000/fgo-bond-planner","GitHub"],["https://github.com/Gulzar2000/fgo-bond-planner/releases/latest","下载"]]],
      ["FGO 羁绊礼装配装","日服数据。适合快速计算已有队伍的羁绊礼装并优化空位。",
        [["https://github.com/xtshen777/fgo-bond","GitHub"],["https://xtshen777.github.io/fgo-bond/","网页版"]]],
      ["Chaldea / Laplace","选择真实关卡、从者和礼装，模拟多回合技能、出卡与宝具伤害。也可查看从者和素材。",
        [["https://github.com/chaldea-center/chaldea","GitHub"],["https://chaldea.center/","网页版"],["https://docs.chaldea.center/zh/laplace/","中文指南"]]],
      ["Atlas Academy","本地工具使用的分服数据源。在线数据库可核对敌人、从者、礼装、阶段与宝具原始倍率。",
        [["https://github.com/atlasacademy/fgo-game-data-api","数据 API 源码"],["https://github.com/atlasacademy/apps","数据库源码"],["https://apps.atlasacademy.io/db/","在线数据库"]]],
      ["Chaldea Data","本地从者检索使用的简中及日文特性映射。",
        [["https://github.com/chaldea-center/chaldea-data","GitHub"]]],
      ["FGO 3T Simulator","可保存英文自定义关卡和从者，计算宝具及三回合周回。注意核对服务器与强化状态。",
        [["https://github.com/gakiloroth/gakiloroth.github.io","GitHub"],["https://gakiloroth.github.io/","网页版"]]],
      ["FGO Damage Calculator","单宝具伤害对照工具。",
        [["https://github.com/maketakunai/maketakunai.github.io","GitHub"],["https://maketakunai.github.io/","网页版"]]],
      ["FGO Servant Tag Search","日文从者标签检索，可查阅其标签组织和查询方式。",
        [["https://github.com/cpro/fgo-servant-tag-search","GitHub"],["https://fgoservanttagsearch.cpro.jp/","网页版"]]],
    ];
    $("project-list").innerHTML=projects.map(([name,description,links])=>`<article class="project"><h2>${esc(name)}</h2><p>${esc(description)}</p>
      <div>${links.map(([url,label])=>link(url,label)).join("")}</div></article>`).join("");
  }
  renderResources();
  bindRegion();
  showTab();
})();
