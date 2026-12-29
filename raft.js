// Each action runs to completion. No RPCs remain in flight across actions.
"use strict";
class Cluster {
  constructor() {
    this.nodes = Array.from("ABCDE", (id) => ({
      id,
      role: "follower",
      term: 0,
      vote: null,
      log: [],
      commit: 0,
      side: 0,
    }));
    this.history = [];
    this.prefix = [];
    this.leaders = new Map();
  }

  // Receiving a higher term forces even an isolated old leader to step down.
  learn(node, term) {
    if (term > node.term) {
      Object.assign(node, { term, role: "follower", vote: null });
    }
  }

  campaign(candidate, group) {
    this.learn(candidate, candidate.term + 1);
    candidate.role = "candidate";
    candidate.vote = candidate.id;
    let votes = 1;
    for (const peer of group) {
      if (peer === candidate) continue;
      if (peer.term > candidate.term) {
        this.learn(candidate, peer.term);
        return candidate.id + " stepped down after learning a higher term.";
      }
      this.learn(peer, candidate.term);
      const last = (node) => node.log.at(-1)?.term ?? 0;
      const current =
        last(candidate) > last(peer) ||
        (last(candidate) === last(peer) &&
          candidate.log.length >= peer.log.length);
      if (current && (!peer.vote || peer.vote === candidate.id)) {
        peer.vote = candidate.id;
        votes++;
      }
    }
    const won = votes >= 3;
    if (won) {
      candidate.role = "leader";
      this.leaders.set(candidate.term, candidate.id);
    }
    return (
      candidate.id +
      " received " +
      votes +
      "/5 votes. " +
      (won
        ? "Elected in term " + candidate.term + "."
        : "Three votes required.")
    );
  }

  // Collapse backtracking and retries to the longest matching prefix.
  replicate(leader, group) {
    let copies = 1;
    for (const peer of group) {
      if (peer === leader) continue;
      if (peer.term > leader.term) {
        this.learn(leader, peer.term);
        return "Higher term found. " + leader.id + " stepped down.";
      }
      this.learn(peer, leader.term);
      peer.role = "follower";
      let i = 0;
      while (i < leader.log.length && peer.log[i]?.term === leader.log[i].term)
        i++;
      // A heartbeat cannot discard a longer suffix with no conflicting entry.
      if (i < leader.log.length) {
        if (i < peer.commit)
          throw Error("Attempt to replace committed entries");
        peer.log.splice(i, peer.log.length - i, ...leader.log.slice(i));
      }
      peer.commit = Math.max(peer.commit, leader.commit);
      copies++;
    }
    const tail = leader.log.at(-1);
    if (copies >= 3 && tail?.term === leader.term) {
      // Include the follow-up heartbeat that announces the new commit index.
      for (const peer of group) peer.commit = leader.log.length;
      return (
        leader.id +
        " replicated to " +
        copies +
        "/5 nodes. Committed through #" +
        leader.commit +
        "."
      );
    }
    if (!tail || leader.commit === leader.log.length)
      return "Heartbeat delivered to the reachable group.";
    return copies < 3
      ? "Only " + copies + "/5 copies. The entry is uncommitted."
      : "A current-term entry is needed to commit this prefix.";
  }

  apply(action) {
    const { kind, id, value } = action;
    const node = this.nodes.find((n) => n.id === id);
    const group = this.nodes.filter((n) => n.side === node?.side);
    let result;
    if (kind === "split" || kind === "heal") {
      const split = kind === "split";
      this.nodes.forEach((n, i) => (n.side = Number(split && i >= 2)));
      result = split
        ? "A and B lost contact with C, D and E."
        : "Network restored. Send a heartbeat to synchronize logs.";
    } else if (!node) {
      throw Error("Unknown node");
    } else if (kind === "elect") {
      result = this.campaign(node, group);
    } else if (kind === "write" || kind === "sync") {
      if (node.role !== "leader") throw Error("Choose a leader first");
      if (kind === "write") {
        if (!/^[A-Za-z0-9_-]{1,12}$/.test(value || ""))
          throw Error("Use 1–12 letters, digits, underscores or dashes");
        node.log.push(Object.freeze({ term: node.term, value }));
      }
      result = this.replicate(node, group);
    } else throw Error("Unknown action");
    this.audit();
    this.history.push({ action: { ...action }, result });
    return result;
  }

  audit() {
    for (const n of this.nodes) {
      if (n.role === "leader" && this.leaders.get(n.term) !== n.id)
        throw Error("Two leaders in a term");
      if (n.commit > n.log.length) throw Error("Commit beyond log");
      for (let i = 0; i < n.commit; i++) {
        const entry = n.log[i],
          old = this.prefix[i];
        if (old && (entry.term !== old.term || entry.value !== old.value))
          throw Error("Divergent committed state");
        this.prefix[i] = entry;
      }
    }
  }
}

const scenario = [
  { kind: "elect", id: "A" },
  { kind: "write", id: "A", value: "open" },
  { kind: "split" },
  { kind: "write", id: "A", value: "hold" },
  { kind: "elect", id: "C" },
  { kind: "write", id: "C", value: "sold" },
  { kind: "heal" },
  { kind: "sync", id: "C" },
];
function replay(actions) {
  const c = new Cluster();
  for (const a of actions) c.apply(a);
  return c;
}
if (typeof module !== "undefined")
  module.exports = { Cluster, scenario, replay };
