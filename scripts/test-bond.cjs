const assert = require("node:assert/strict");
const E = require("../engine.js");
require("../data/catalog.js");
for (const data of Object.values(globalThis.FGO_CATALOG.regions)) {
  const config = {base:1000, ap:40, runs:1, seconds:60, tea:0, teaMultiplier:2,
    rate:0, flat:0, rateCap:5000, aura:250, cost:114, searchLimit:500, grand:true,
    cards:[910], rows:[{id:206,position:"auto",lockedCe:330}], support:"front",
    supportPrimary:910, supportMlb:true};
  function solve() {
    const {rows,cards,support}=E.resolveBondInputs(data,config);
    return E.optimizeBond(rows,cards,support,config);
  }
  const free=solve();
  assert.equal(free.members[0].ce.id,910);
  assert.equal(free.score,1200);
  const dedicated=data.servants.find(s=>s.id===206).bondGear[0].id;
  config.rows=[{id:206,position:"front",lockedCe:330,grand:true,lockedGrandCe:910,bondCe:dedicated}];
  const crown=solve();
  const [m]=crown.members;
  assert.deepEqual([m.ce.id,m.grandCe.id,m.bondCe.id],[330,910,dedicated]);
  assert.equal(crown.cost,m.row.servant.cost+m.ce.cost);
  assert.equal(crown.score,1300);
  config.quest=4000806;
  config.rows=[{id:1,position:"back",maxBond:true},{id:206,position:"front",room:1500}];
  const mash=solve();
  assert.equal(mash.members[1].row.servant.cost,16);
  assert.equal(mash.members[0].perRun,1600); // The cap makes the paid CE unnecessary.
  assert.equal(mash.cost,32);
  assert.equal(mash.score,1500);
}
console.log("Bond regression checks passed");
