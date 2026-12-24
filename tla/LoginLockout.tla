------------------------ MODULE LoginLockout ------------------------
EXTENDS Integers, FiniteSets
CONSTANTS Attempts, Limit, MaxStep, Reserve
VARIABLES phase, count, locked, step, guesses
vars == <<phase, count, locked, step, guesses>>

LockStep(n) == IF n < Limit THEN 0
               ELSE IF n - Limit + 1 > MaxStep THEN MaxStep ELSE n - Limit + 1

CountFailure ==
  /\ count' = count + 1
  /\ locked' = (count + 1 >= Limit)
  /\ step' = LockStep(count + 1)

Init ==
  /\ phase = [a \in Attempts |-> "new"]
  /\ count = 0
  /\ locked = FALSE
  /\ step = 0
  /\ guesses = 0

Begin(a) ==
  /\ phase[a] = "new"
  /\ ~locked
  /\ phase' = [phase EXCEPT ![a] = "verifying"]
  /\ IF Reserve THEN CountFailure ELSE UNCHANGED <<count, locked, step>>
  /\ UNCHANGED guesses

Refuse(a) ==
  /\ phase[a] = "new"
  /\ locked
  /\ phase' = [phase EXCEPT ![a] = "refused"]
  /\ UNCHANGED <<count, locked, step, guesses>>

Verify(a) ==
  /\ phase[a] = "verifying"
  /\ guesses' = guesses + 1
  /\ phase' = [phase EXCEPT ![a] = IF Reserve THEN "failed" ELSE "wrong"]
  /\ UNCHANGED <<count, locked, step>>

Record(a) ==
  /\ phase[a] = "wrong"
  /\ phase' = [phase EXCEPT ![a] = "failed"]
  /\ CountFailure
  /\ UNCHANGED guesses

Unlock ==
  /\ locked
  /\ \A a \in Attempts : phase[a] \notin {"verifying", "wrong"}
  /\ locked' = FALSE
  /\ count' \in {0, count}
  /\ guesses' = 0
  /\ UNCHANGED <<phase, step>>

Next ==
  \/ \E a \in Attempts : Begin(a)
  \/ \E a \in Attempts : Refuse(a)
  \/ \E a \in Attempts : Verify(a)
  \/ \E a \in Attempts : Record(a)
  \/ Unlock

Work(a) == Verify(a) \/ Record(a)
Spec ==
  /\ Init
  /\ [][Next]_vars
  /\ \A a \in Attempts : WF_vars(Work(a))
  /\ WF_vars(Unlock)

GuessesBounded == guesses <= Limit
LockBounded == step <= MaxStep
LockEnds == locked ~> ~locked
=====================================================================
