const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Cluster, scenario, replay } = require("./raft");

test("minority suffix is overwritten, committed prefix survives", () => {
  const c = replay(scenario.slice(0, 6));
  assert.deepEqual(
    c.nodes.map((n) => n.commit),
    [1, 1, 2, 2, 2],
  );
  assert.equal(c.nodes[0].log[1].value, "hold");
  assert.equal(c.prefix[1].value, "sold");
  scenario.slice(6).forEach((a) => c.apply(a));
  for (const n of c.nodes) {
    assert.deepEqual(
      n.log.map((e) => e.value),
      ["open", "sold"],
    );
    assert.equal(n.commit, 2);
  }
  assert.equal(c.nodes[0].role, "follower");
});
test("stale candidate cannot win and cannot write", () => {
  const c = replay(scenario.slice(0, 7));
  c.apply({ kind: "elect", id: "A" });
  assert.equal(c.nodes[0].role, "candidate");
  assert.throws(() => c.apply({ kind: "write", id: "A", value: "bad" }));
});
test("empty heartbeats do not truncate a longer minority log", () => {
  const c = replay(scenario.slice(0, 5));
  c.apply({ kind: "heal" });
  c.apply({ kind: "sync", id: "C" });
  assert.equal(c.nodes[1].log.length, 2);
  assert.equal(c.nodes[1].commit, 1);
});
test("20,000 seeded operations preserve committed prefixes and replay", () => {
  let seed = 37;
  const rand = (n) =>
    ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) >>> 8) % n;
  for (let run = 0; run < 100; run++) {
    const c = new Cluster();
    for (let i = 0; i < 200; i++) {
      const n = c.nodes[rand(5)];
      let kind = ["split", "heal", "elect", "write", "sync", "write"][rand(6)];
      if (["write", "sync"].includes(kind) && n.role !== "leader")
        kind = "elect";
      const saved = c.nodes.map((p) => p.log.slice(0, p.commit));
      c.apply({ kind, id: n.id, value: "x" + i });
      c.nodes.forEach((p, j) => {
        assert.ok(p.commit >= saved[j].length);
        assert.deepEqual(p.log.slice(0, saved[j].length), saved[j]);
      });
    }
    assert.deepEqual(replay(c.history.map((h) => h.action)).nodes, c.nodes);
  }
});
