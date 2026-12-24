------------------------ MODULE OwnerTransfer ------------------------
EXTENDS Integers, FiniteSets
CONSTANTS Members, Founder, Transfers, Conditional
VARIABLES role, ownerId, target, phase
vars == <<role, ownerId, target, phase>>

Init ==
  /\ role = [m \in Members |-> IF m = Founder THEN "owner" ELSE "member"]
  /\ ownerId = Founder
  /\ target = [t \in Transfers |-> Founder]
  /\ phase = [t \in Transfers |-> "new"]

Authorize(t, m) ==
  /\ phase[t] = "new"
  /\ role[Founder] = "owner"
  /\ m # Founder
  /\ target' = [target EXCEPT ![t] = m]
  /\ phase' = [phase EXCEPT ![t] = "authorized"]
  /\ UNCHANGED <<role, ownerId>>

Write(t) ==
  LET m == target[t]
      wins == Conditional => ownerId = Founder
  IN /\ phase[t] = "authorized"
     /\ phase' = [phase EXCEPT ![t] = "done"]
     /\ role' = IF wins THEN [role EXCEPT ![Founder] = "admin", ![m] = "owner"] ELSE role
     /\ ownerId' = IF wins THEN m ELSE ownerId
     /\ UNCHANGED target

Next ==
  \/ \E t \in Transfers, m \in Members : Authorize(t, m)
  \/ \E t \in Transfers : Write(t)

Spec == Init /\ [][Next]_vars

Owners == {m \in Members : role[m] = "owner"}
OneOwner == Owners = {ownerId}
======================================================================
