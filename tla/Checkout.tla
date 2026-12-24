-------------------------- MODULE Checkout --------------------------
EXTENDS Integers, FiniteSets
CONSTANTS Requests, Free, FailClosed, UniqueActive, PaidReplaces, LapseJob
VARIABLES configured, phase, paid, active, ending, lapsed
vars == <<configured, phase, paid, active, ending, lapsed>>

Billed == Requests \ Free
Live == active \ lapsed

Init ==
  /\ configured \in BOOLEAN
  /\ phase = [r \in Requests |-> "new"]
  /\ paid = {}
  /\ active = {}
  /\ ending = {}
  /\ lapsed = {}

Route(r) ==
  IF Live # {} THEN "refused"
  ELSE IF r \in Free THEN "granting"
  ELSE IF configured THEN "paying"
  ELSE IF FailClosed THEN "refused"
  ELSE "granting"

Start(r) ==
  /\ phase[r] = "new"
  /\ phase' = [phase EXCEPT ![r] = Route(r)]
  /\ UNCHANGED <<configured, paid, active, ending, lapsed>>

Pay(r) ==
  /\ phase[r] = "paying"
  /\ phase' = [phase EXCEPT ![r] = "granting"]
  /\ paid' = paid \cup {r}
  /\ UNCHANGED <<configured, active, ending, lapsed>>

Abandon(r) ==
  /\ phase[r] = "paying"
  /\ phase' = [phase EXCEPT ![r] = "refused"]
  /\ UNCHANGED <<configured, paid, active, ending, lapsed>>

Refused(r) == UniqueActive /\ Live # {} /\ (r \in Free \/ ~PaidReplaces)

Replaced(r) == IF UniqueActive /\ ~Refused(r) THEN active ELSE {}

Grant(r) ==
  /\ phase[r] = "granting"
  /\ phase' = [phase EXCEPT ![r] = "done"]
  /\ active' = IF Refused(r) THEN active ELSE (active \ Replaced(r)) \cup {r}
  /\ ending' = ending \ Replaced(r)
  /\ lapsed' = lapsed \ Replaced(r)
  /\ UNCHANGED <<configured, paid>>

Cancel(r) ==
  /\ r \in Live \ ending
  /\ ending' = ending \cup {r}
  /\ UNCHANGED <<configured, phase, paid, active, lapsed>>

Reactivate(r) ==
  /\ r \in ending \ lapsed
  /\ ending' = ending \ {r}
  /\ UNCHANGED <<configured, phase, paid, active, lapsed>>

PeriodEnds(r) ==
  /\ r \in ending \ lapsed
  /\ lapsed' = lapsed \cup {r}
  /\ UNCHANGED <<configured, phase, paid, active, ending>>

End(ended) ==
  /\ active' = active \ ended
  /\ ending' = ending \ ended
  /\ lapsed' = lapsed \ ended
  /\ UNCHANGED <<configured, phase, paid>>

EndLapsed ==
  /\ LapseJob
  /\ lapsed \cap Free # {}
  /\ End(lapsed \cap Free)

StripeDeleted(r) ==
  /\ r \in ending \cap Billed
  /\ End({r})

Next ==
  \/ \E r \in Requests : Start(r)
  \/ \E r \in Requests : Pay(r)
  \/ \E r \in Requests : Abandon(r)
  \/ \E r \in Requests : Grant(r)
  \/ \E r \in Requests : Cancel(r)
  \/ \E r \in Requests : Reactivate(r)
  \/ \E r \in Requests : PeriodEnds(r)
  \/ \E r \in Requests : StripeDeleted(r)
  \/ EndLapsed

Spec == Init /\ [][Next]_vars /\ WF_vars(EndLapsed) /\ \A r \in Requests : WF_vars(Grant(r))

ActiveMeansPaid == active \cap Billed \subseteq paid
OneActive == Cardinality(active) <= 1
PaidIsHonoured == \A r \in Requests : (r \in paid /\ phase[r] = "granting") ~> (r \in active)
LapsedEnds == \A r \in Free : (r \in lapsed) ~> (r \notin lapsed)
=====================================================================
