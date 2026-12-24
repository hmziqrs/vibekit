-------------------------- MODULE RateLimit --------------------------
EXTENDS Integers, FiniteSets
CONSTANTS Procs, Limit, Windows, Atomic
VARIABLES window, row, snap, accepted
vars == <<window, row, snap, accepted>>

NoSnap == [taken |-> FALSE, window |-> 0, count |-> 0]

Init ==
  /\ window = 1
  /\ row = [window |-> 0, count |-> 0]
  /\ snap = [p \in Procs |-> NoSnap]
  /\ accepted = 0

Roll ==
  /\ window < Windows
  /\ \A p \in Procs : ~snap[p].taken
  /\ window' = window + 1
  /\ accepted' = 0
  /\ UNCHANGED <<row, snap>>

Accept(count) == IF count <= Limit THEN accepted + 1 ELSE accepted

Saturate(count) == IF count > Limit + 1 THEN Limit + 1 ELSE count

TakeAtomic(p) ==
  LET count == IF row.window = window THEN Saturate(row.count + 1) ELSE 1
  IN /\ Atomic
     /\ row' = [window |-> window, count |-> count]
     /\ accepted' = Accept(count)
     /\ UNCHANGED <<window, snap>>

ReadRow(p) ==
  /\ ~Atomic
  /\ ~snap[p].taken
  /\ snap' = [snap EXCEPT ![p] = [taken |-> TRUE, window |-> row.window, count |-> row.count]]
  /\ UNCHANGED <<window, row, accepted>>

WriteRow(p) ==
  LET fresh == snap[p].window # window
      count == IF fresh THEN 1 ELSE Saturate(snap[p].count + 1)
  IN /\ snap[p].taken
     /\ snap' = [snap EXCEPT ![p] = NoSnap]
     /\ row' = [window |-> window, count |-> IF fresh THEN 1 ELSE Saturate(row.count + 1)]
     /\ accepted' = IF accepted > Limit THEN accepted ELSE Accept(count)
     /\ UNCHANGED window

Next ==
  \/ Roll
  \/ \E p \in Procs : TakeAtomic(p)
  \/ \E p \in Procs : ReadRow(p)
  \/ \E p \in Procs : WriteRow(p)

Spec == Init /\ [][Next]_vars

WindowBound == accepted <= Limit
======================================================================
