------------------------- MODULE SessionCap -------------------------
EXTENDS Integers, FiniteSets
CONSTANTS Logins, Cap, Atomic, Bypass, SparesOwn
VARIABLES phase, born, clock, live
vars == <<phase, born, clock, live>>

Init ==
  /\ phase = [l \in Logins |-> "new"]
  /\ born = [l \in Logins |-> 0]
  /\ clock = 0
  /\ live = {}

Newest(s, n) == {l \in s : Cardinality({m \in s : born[m] > born[l]}) < n}

Insert(l) ==
  /\ phase[l] = "new"
  /\ clock' = clock + 1
  /\ born' = [born EXCEPT ![l] = clock + 1]
  /\ IF Atomic
       THEN /\ live' = {l} \cup Newest(live, Cap - 1)
            /\ phase' = [phase EXCEPT ![l] = "done"]
       ELSE /\ live' = live \cup {l}
            /\ phase' = [phase EXCEPT ![l] = IF l \in Bypass THEN "done" ELSE "inserted"]

Evict(l) ==
  /\ phase[l] = "inserted"
  /\ phase' = [phase EXCEPT ![l] = "done"]
  /\ live' = IF SparesOwn
               THEN (live \cap {l}) \cup Newest(live \ {l}, Cap - 1)
               ELSE IF Cardinality(live) >= Cap THEN Newest(live, Cap - 1) ELSE live
  /\ UNCHANGED <<born, clock>>

Next ==
  \/ \E l \in Logins : Insert(l)
  \/ \E l \in Logins : Evict(l)

Spec == Init /\ [][Next]_vars

AtRest == \A l \in Logins : phase[l] \in {"new", "done"}
Created == {l \in Logins : phase[l] # "new"}
CapHolds == AtRest => Cardinality(live) <= Cap
KeepsNewest == AtRest => Newest(Created, Cap) \subseteq live
=====================================================================
