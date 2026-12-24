--------------------------- MODULE Refund ---------------------------
EXTENDS Integers, FiniteSets
CONSTANTS Requests, Partial, Total, Keyed, MarksFirst
VARIABLES phase, refunded, keyUsed, ledger, budget
vars == <<phase, refunded, keyUsed, ledger, budget>>

Init ==
  /\ phase = [r \in Requests |-> "new"]
  /\ refunded = 0
  /\ keyUsed = FALSE
  /\ ledger = "paid"
  /\ budget = 1

Begin(r) ==
  /\ phase[r] = "new"
  /\ ledger = "paid" \/ (MarksFirst /\ ledger = "refunding")
  /\ phase' = [phase EXCEPT ![r] = "calling"]
  /\ ledger' = IF MarksFirst THEN "refunding" ELSE ledger
  /\ UNCHANGED <<refunded, keyUsed, budget>>

Provider(r, answered) ==
  /\ phase[r] = "calling"
  /\ (Keyed /\ keyUsed) \/ refunded + Partial <= Total
  /\ refunded' = IF Keyed /\ keyUsed THEN refunded ELSE refunded + Partial
  /\ keyUsed' = TRUE
  /\ IF answered
       THEN /\ phase' = [phase EXCEPT ![r] = "answered"]
            /\ UNCHANGED budget
       ELSE /\ budget > 0
            /\ budget' = budget - 1
            /\ phase' = [phase EXCEPT ![r] = "new"]
  /\ UNCHANGED ledger

Record(r) ==
  /\ phase[r] = "answered"
  /\ phase' = [phase EXCEPT ![r] = "done"]
  /\ ledger' = "refunded"
  /\ UNCHANGED <<refunded, keyUsed, budget>>

Next ==
  \/ \E r \in Requests : Begin(r)
  \/ \E r \in Requests, a \in BOOLEAN : Provider(r, a)
  \/ \E r \in Requests : Record(r)

Spec == Init /\ [][Next]_vars

RefundedOnce == refunded <= Partial
MoneyMovedIsRecorded == (refunded > 0) => ledger # "paid"
=====================================================================
