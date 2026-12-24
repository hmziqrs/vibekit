----------------------- MODULE IdempotencyKey -----------------------
EXTENDS Integers, FiniteSets
CONSTANTS Requests, Recheck, SlowHolderLosesLock, FencedUnlock
VARIABLES phase, cached, lock, effects
vars == <<phase, cached, lock, effects>>

Free == "free"

Init ==
  /\ phase = [r \in Requests |-> "new"]
  /\ cached = FALSE
  /\ lock = Free
  /\ effects = 0

Lookup(r) ==
  /\ phase[r] = "new"
  /\ phase' = [phase EXCEPT ![r] = IF cached THEN "replayed" ELSE "missed"]
  /\ UNCHANGED <<cached, lock, effects>>

Lock(r) ==
  /\ phase[r] = "missed"
  /\ IF lock # Free
       THEN /\ phase' = [phase EXCEPT ![r] = "conflict"]
            /\ UNCHANGED lock
       ELSE IF Recheck /\ cached
         THEN /\ phase' = [phase EXCEPT ![r] = "replayed"]
              /\ UNCHANGED lock
         ELSE /\ phase' = [phase EXCEPT ![r] = "locked"]
              /\ lock' = r
  /\ UNCHANGED <<cached, effects>>

Run(r) ==
  /\ phase[r] = "locked"
  /\ phase' = [phase EXCEPT ![r] = "ran"]
  /\ effects' = effects + 1
  /\ UNCHANGED <<cached, lock>>

Finish(r) ==
  /\ phase[r] = "ran"
  /\ phase' = [phase EXCEPT ![r] = "done"]
  /\ cached' = TRUE
  /\ lock' = IF FencedUnlock /\ lock # r THEN lock ELSE Free
  /\ UNCHANGED effects

LockExpires ==
  /\ SlowHolderLosesLock
  /\ lock # Free
  /\ lock' = Free
  /\ UNCHANGED <<phase, cached, effects>>

Next ==
  \/ \E r \in Requests : Lookup(r)
  \/ \E r \in Requests : Lock(r)
  \/ \E r \in Requests : Run(r)
  \/ \E r \in Requests : Finish(r)
  \/ LockExpires

Settle(r) == Lookup(r) \/ Lock(r) \/ Run(r) \/ Finish(r)
Spec == Init /\ [][Next]_vars /\ \A r \in Requests : WF_vars(Settle(r))

OneEffect == effects <= 1
EveryRequestAnswered == \A r \in Requests : <>(phase[r] \in {"done", "replayed", "conflict"})
=====================================================================
