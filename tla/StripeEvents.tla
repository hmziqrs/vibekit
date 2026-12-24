------------------------ MODULE StripeEvents ------------------------
EXTENDS Integers, FiniteSets
CONSTANTS Handlers, LastEvent, SingleTx, Monotonic, KeepsEarly
VARIABLES ledger, row, seen, emails, run
vars == <<ledger, row, seen, emails, run>>

Events == 1..LastEvent
Idle == [event |-> 0, phase |-> "idle"]

Init ==
  /\ ledger = [e \in Events |-> "none"]
  /\ row = 0
  /\ seen = 0
  /\ emails = [e \in Events |-> 0]
  /\ run = [h \in Handlers |-> Idle]

Newer(e) == Monotonic => e > seen

Applies(e) == Newer(e) /\ (KeepsEarly \/ e = 1 \/ row > 0)

Receive(h, e) ==
  /\ run[h] = Idle
  /\ ledger[e] # "processed"
  /\ run' = [run EXCEPT ![h] = [event |-> e, phase |-> "claimed"]]
  /\ ledger' = IF SingleTx THEN ledger ELSE [ledger EXCEPT ![e] = "pending"]
  /\ UNCHANGED <<row, seen, emails>>

Commit(h) ==
  LET e == run[h].event
  IN /\ SingleTx
     /\ run[h].phase = "claimed"
     /\ run' = [run EXCEPT ![h] = Idle]
     /\ IF ledger[e] = "processed"
          THEN UNCHANGED <<ledger, row, seen, emails>>
          ELSE /\ ledger' = [ledger EXCEPT ![e] = "processed"]
               /\ emails' = [emails EXCEPT ![e] = IF @ < 2 THEN @ + 1 ELSE @]
               /\ row' = IF Applies(e) THEN e ELSE row
               /\ seen' = IF Applies(e) THEN e ELSE seen

Apply(h) ==
  LET e == run[h].event
  IN /\ ~SingleTx
     /\ run[h].phase = "claimed"
     /\ run' = [run EXCEPT ![h].phase = "applied"]
     /\ row' = IF Applies(e) THEN e ELSE row
     /\ seen' = IF Applies(e) THEN e ELSE seen
     /\ emails' = [emails EXCEPT ![e] = IF @ < 2 THEN @ + 1 ELSE @]
     /\ UNCHANGED ledger

Mark(h) ==
  /\ run[h].phase = "applied"
  /\ ledger' = [ledger EXCEPT ![run[h].event] = "processed"]
  /\ run' = [run EXCEPT ![h] = Idle]
  /\ UNCHANGED <<row, seen, emails>>

Crash(h) ==
  /\ run[h] # Idle
  /\ run' = [run EXCEPT ![h] = Idle]
  /\ UNCHANGED <<ledger, row, seen, emails>>

Next ==
  \/ \E h \in Handlers, e \in Events : Receive(h, e)
  \/ \E h \in Handlers : Commit(h)
  \/ \E h \in Handlers : Apply(h)
  \/ \E h \in Handlers : Mark(h)
  \/ \E h \in Handlers : Crash(h)

Spec == Init /\ [][Next]_vars

Quiet ==
  /\ \A h \in Handlers : run[h] = Idle
  /\ \A e \in Events : ledger[e] = "processed"
OneEmailPerEvent == \A e \in Events : emails[e] <= 1
EndsOnNewestEvent == Quiet => row = LastEvent
=====================================================================
