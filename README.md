# Quorum Lab

Two ticket servers both think they lead the same cluster. One records a hold and another records a sale. Which reply can a client trust?

![Two leaders in different terms and a pending hold](preview.png)

## Try the replay

Open [index.html](index.html) locally in a browser. Start at step six. Move forward twice to heal the network and reconcile the logs. Move the slider back to the first election to trace the conflict.

Under **Try your own sequence**, clear the log, elect A and split the network. Append a value on A, elect C and append a different value on C. Reconnect. Send a heartbeat from A first, then from C. Watch which leader steps down. Undo replays the action history from the start.

## How the experiment works

[raft.js](raft.js) models five fixed members. Elections compare last-log term before length. A candidate needs three votes, even if it can only reach two servers. Replication finds the common prefix and replaces conflicting suffixes. A leader advances its commit index by counting replicas of a current-term entry. A heartbeat without conflicting entries leaves any longer suffix alone.

Each action is a synchronous round within one connected component. The model compresses retries and the follow-up commit notification. It omits disk, timers, RPC reordering, membership changes, crashes and application-level booking logic. It is a deterministic teaching simulator.

## Check the model

With Node.js 22 or later and Make, run `make demo` and `make test`. The tests cover conflicting writes, stale candidates and empty heartbeats. They also replay 100 seeded sequences of 200 actions, checking committed prefixes after every action. These checks exercise the model without proving protocol safety.
