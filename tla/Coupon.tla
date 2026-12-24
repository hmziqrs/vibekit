--------------------------- MODULE Coupon ---------------------------
EXTENDS Integers, FiniteSets
CONSTANTS Users, Requests, MaxRedemptions, Cas, PerUser, Rollback, Answers
VARIABLES times, rows, phase
vars == <<times, rows, phase>>

Slots == Users \X Requests

Init ==
  /\ times = 0
  /\ rows = {}
  /\ phase = [s \in Slots |-> "new"]

Check(s) ==
  /\ phase[s] = "new"
  /\ times < MaxRedemptions
  /\ phase' = [phase EXCEPT ![s] = "checked"]
  /\ UNCHANGED <<times, rows>>

Claimed(s) == PerUser /\ \E o \in rows : o[1] = s[1]
Full == Cas /\ times >= MaxRedemptions

Redeem(s) ==
  /\ phase[s] = "checked"
  /\ ~Claimed(s) /\ ~Full
  /\ phase' = [phase EXCEPT ![s] = "used"]
  /\ rows' = rows \cup {s}
  /\ times' = times + 1

Refuse(s) ==
  /\ Answers
  /\ phase[s] = "checked"
  /\ Claimed(s) \/ Full
  /\ phase' = [phase EXCEPT ![s] = "refused"]
  /\ rows' = IF Rollback \/ Claimed(s) THEN rows ELSE rows \cup {s}
  /\ UNCHANGED times

Next ==
  \/ \E s \in Slots : Check(s)
  \/ \E s \in Slots : Redeem(s)
  \/ \E s \in Slots : Refuse(s)

Settle(s) == Redeem(s) \/ Refuse(s)
Spec == Init /\ [][Next]_vars /\ \A s \in Slots : WF_vars(Settle(s))

CapHolds == Cardinality(rows) <= MaxRedemptions
CounterIsExact == times = Cardinality(rows)
OncePerUser == \A a, b \in rows : (a[1] = b[1]) => a = b
HoldsSettle == \A s \in Slots : (phase[s] = "checked") ~> (phase[s] \in {"used", "refused"})
=====================================================================
