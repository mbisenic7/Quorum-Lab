const { Cluster, scenario } = require("./raft");
const c = new Cluster();
scenario.forEach((action, i) => console.log(i + 1, c.apply(action)));
console.table(
  c.nodes.map((n) => ({
    id: n.id,
    term: n.term,
    role: n.role,
    committed: n.commit,
    log: n.log.map((x) => x.value).join(", "),
  })),
);
