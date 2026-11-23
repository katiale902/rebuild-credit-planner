const test = require("node:test");
const assert = require("node:assert/strict");
const { analyzeCards, makeRoadmap } = require("../roadmap");

test("card analysis excludes missing or invalid limits rather than treating them as zero", () => {
  const analysis = analyzeCards([
    { balance: 500, limit: 1000 },
    { balance: 100, limit: null },
    { balance: -1, limit: 100 }
  ]);
  assert.equal(analysis.utilization, 50);
  assert.equal(analysis.included, 1);
  assert.equal(analysis.omitted, 2);
});

test("empty or incomplete card data does not produce an analysis", () => {
  assert.equal(analyzeCards([]), null);
  assert.equal(analyzeCards([{ balance: 500, limit: 0 }]), null);
});

test("roadmap includes five time horizons and does not claim score predictions", () => {
  const analysis = analyzeCards([{ balance: 500, limit: 1000 }]);
  const roadmap = makeRoadmap("utilization", "minimums", 150, analysis);
  assert.deepEqual(roadmap.steps.map(step => step.period), [
    "Immediate", "Next seven days", "Next 30 days", "Next 90 days", "Longer term"
  ]);
  assert.match(roadmap.finding, /50.0%/);
  assert.match(roadmap.finding, /not a score guarantee/);
  assert.match(roadmap.steps[2].text, /\$150\.00/);
});

test("restoring a profile does not invent a saved card analysis", () => {
  const roadmap = makeRoadmap("general", "reports", 0, null);
  assert.match(roadmap.finding, /No card data has been analyzed/);
  assert.match(roadmap.steps[0].text, /credit reports/);
});
