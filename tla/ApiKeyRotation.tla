----------------------- MODULE ApiKeyRotation -----------------------
EXTENDS Integers, FiniteSets
CONSTANTS Rotations, Cas, Grace
VARIABLES current, previous, revoked, base, phase, client, broken
vars == <<current, previous, revoked, base, phase, client, broken>>

NoKey == 0

Init ==
  /\ current = 1
  /\ previous = NoKey
  /\ revoked = FALSE
  /\ base = [r \in Rotations |-> NoKey]
  /\ phase = [r \in Rotations |-> "new"]
  /\ client = 1
  /\ broken = FALSE

Read(r) ==
  /\ phase[r] = "new"
  /\ ~revoked
  /\ Grace => previous = NoKey
  /\ base' = [base EXCEPT ![r] = current]
  /\ phase' = [phase EXCEPT ![r] = "minted"]
  /\ UNCHANGED <<current, previous, revoked, client, broken>>

Write(r) ==
  LET wins == Cas => /\ current = base[r]
                     /\ ~revoked
                     /\ (Grace => previous = NoKey)
  IN /\ phase[r] = "minted"
     /\ phase' = [phase EXCEPT ![r] = IF wins THEN "returned" ELSE "conflict"]
     /\ current' = IF wins THEN r ELSE current
     /\ previous' = IF wins /\ Grace THEN current ELSE previous
     /\ broken' = (broken \/ (wins /\ revoked))
     /\ UNCHANGED <<revoked, base, client>>

Switch(r) ==
  /\ phase[r] = "returned"
  /\ base[r] = client
  /\ client' = r
  /\ UNCHANGED <<current, previous, revoked, base, phase, broken>>

GraceEnds ==
  /\ previous # NoKey
  /\ client = current
  /\ previous' = NoKey
  /\ UNCHANGED <<current, revoked, base, phase, client, broken>>

Revoke ==
  /\ ~revoked
  /\ revoked' = TRUE
  /\ previous' = NoKey
  /\ UNCHANGED <<current, base, phase, client, broken>>

Next ==
  \/ \E r \in Rotations : Read(r)
  \/ \E r \in Rotations : Write(r)
  \/ \E r \in Rotations : Switch(r)
  \/ GraceEnds
  \/ Revoke

Spec == Init /\ [][Next]_vars

Accepts(k) == ~revoked /\ (k = current \/ (previous # NoKey /\ k = previous))
NoDeadKeyReturned == \A r \in Rotations :
  (phase[r] = "returned") => \/ current = r
                            \/ \E q \in Rotations : phase[q] = "returned" /\ base[q] = r
RevokedStaysRevoked == ~broken
NoOutage == ~revoked => Accepts(client)
=====================================================================
