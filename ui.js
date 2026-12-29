const el = (id) => document.getElementById(id);
const slider = document.querySelector("input[type=range]");
const notes = [
  [
    "Start with five connected replicas",
    "Every log is empty. Each node starts as a follower.",
  ],
  [
    "A wins the first election",
    "All five nodes can talk. Three votes are enough to elect a leader.",
  ],
  [
    "The ticket is available",
    "All five replicas acknowledge open. No future leader may replace this entry.",
  ],
  [
    "The network splits",
    "A can reach only B. It still believes it is the leader.",
  ],
  [
    "A records a hold",
    "Only two nodes have the hold. A cannot promise the seat to the buyer.",
  ],
  [
    "C wins an election in term 2",
    "C, D and E form a majority. A has no way to learn of the election yet.",
  ],
  [
    "Only one of the two writes is safe",
    "C has three copies of sold. A has just two copies of hold. Reconnect the network and send a heartbeat to see which entry survives.",
  ],
  [
    "Connected again",
    "Connectivity alone does not change the logs. C needs to contact the older leader.",
  ],
  [
    "All five replicas agree",
    "A learns about term 2 and steps down. The conflicting hold is replaced by sold. The original open entry survives.",
  ],
];
let cluster;
function part(tag, text, cls = "") {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  return e;
}
function draw(step = null) {
  const guided = step !== null;
  const divided = cluster.nodes.at(-1).side === 1;
  el("network").textContent = divided ? "Partitioned · 2 + 3" : "Connected · 5";
  el("net").textContent = divided ? "Reconnect" : "Split network";
  el("progress").textContent = guided ? step + " / 8" : "Custom";
  el("undo").disabled = !cluster.history.length;
  el("back").disabled = guided && step === 0;
  el("next").disabled = guided && step === 8;
  el("next").textContent = guided ? "Next step →" : "Return to tour";
  const [title, explain] = guided
    ? notes[step]
    : [
        "Custom experiment",
        cluster.history.at(-1)?.result || "Run an election to start.",
      ];
  el("caption").textContent = title;
  el("why").textContent = explain;
  const table = el("cluster");
  table.replaceChildren();
  for (const n of cluster.nodes) {
    if (n.id === "A" || (divided && n.id === "C"))
      table.append(
        part(
          "div",
          divided ? (n.side ? "Group 2" : "Group 1") : "All nodes",
          "group",
        ),
      );
    const row = part("div", "", "row");
    row.append(
      part("span", n.id, "id " + n.role),
      part("span", n.role, "role"),
      part("span", "T" + n.term, "term"),
    );
    if (!n.log.length) row.append(part("small", "Empty log"));
    n.log.forEach((v, i) => {
      const committed = i < n.commit;
      const box = part(
        "span",
        (committed ? "✓ " : "◷ ") + v.value,
        committed ? "entry" : "entry pending",
      );
      box.append(part("small", "T" + v.term));
      row.append(box);
    });
    table.append(row);
  }
  el("history").replaceChildren(
    ...cluster.history.map((h) => part("li", h.result)),
  );
  el("feedback").textContent = "";
}
function gotoStep(s) {
  slider.value = s;
  const i = Number(slider.value);
  cluster = replay(scenario.slice(0, i));
  draw(i);
}
slider.oninput = () => gotoStep(slider.value);
el("back").onclick = () => gotoStep(Number(slider.value) - 1);
el("next").onclick = () =>
  gotoStep(
    Number(slider.value) + (el("progress").textContent === "Custom" ? 0 : 1),
  );
function perform(kind) {
  try {
    cluster.apply({ kind, id: el("node").value, value: el("value").value });
    draw();
  } catch (e) {
    el("feedback").textContent = e.message;
  }
}
for (const id of ["elect", "sync", "write"]) el(id).onclick = () => perform(id);
el("net").onclick = () => perform(cluster.nodes.at(-1).side ? "heal" : "split");
el("reset").onclick = () => {
  cluster = new Cluster();
  draw();
};
el("undo").onclick = () => {
  cluster = replay(cluster.history.slice(0, -1).map((h) => h.action));
  draw();
};
gotoStep(6);
