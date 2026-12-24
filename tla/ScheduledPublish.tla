---------------------- MODULE ScheduledPublish ----------------------
EXTENDS Integers, FiniteSets
CONSTANTS Sweeps, Horizon, Recheck, OneStatement
VARIABLES now, status, due, deleted, picked, broken, publishes, logs
vars == <<now, status, due, deleted, picked, broken, publishes, logs>>

Times == 1..Horizon

Init ==
  /\ now = 0
  /\ status = "draft"
  /\ due = 0
  /\ deleted = FALSE
  /\ picked = [s \in Sweeps |-> FALSE]
  /\ broken = FALSE
  /\ publishes = 0
  /\ logs = 0

Tick ==
  /\ now < Horizon
  /\ now' = now + 1
  /\ UNCHANGED <<status, due, deleted, picked, broken, publishes, logs>>

Schedule(t) ==
  /\ status \in {"draft", "scheduled"}
  /\ ~deleted
  /\ t > now
  /\ status' = "scheduled"
  /\ due' = t
  /\ UNCHANGED <<now, deleted, picked, broken, publishes, logs>>

Cancel ==
  /\ status = "scheduled"
  /\ status' = "draft"
  /\ due' = 0
  /\ UNCHANGED <<now, deleted, picked, broken, publishes, logs>>

Delete ==
  /\ ~deleted
  /\ status = "scheduled"
  /\ deleted' = TRUE
  /\ UNCHANGED <<now, status, due, picked, broken, publishes, logs>>

IsDue == status = "scheduled" /\ ~deleted /\ due <= now

Pick(s) ==
  /\ ~OneStatement
  /\ ~picked[s]
  /\ IsDue
  /\ picked' = [picked EXCEPT ![s] = TRUE]
  /\ UNCHANGED <<now, status, due, deleted, broken, publishes, logs>>

Publish(s) ==
  LET hit == status = "scheduled" /\ (Recheck => IsDue)
  IN /\ picked[s]
     /\ picked' = [picked EXCEPT ![s] = FALSE]
     /\ status' = IF hit THEN "published" ELSE status
     /\ due' = IF hit THEN 0 ELSE due
     /\ broken' = (broken \/ (hit /\ ~IsDue))
     /\ publishes' = IF hit THEN publishes + 1 ELSE publishes
     /\ logs' = IF hit \/ ~Recheck THEN logs + 1 ELSE logs
     /\ UNCHANGED <<now, deleted>>

Sweep ==
  /\ OneStatement
  /\ IsDue
  /\ status' = "published"
  /\ due' = 0
  /\ publishes' = publishes + 1
  /\ logs' = logs + 1
  /\ UNCHANGED <<now, deleted, picked, broken>>

Next ==
  \/ Tick
  \/ \E t \in Times : Schedule(t)
  \/ Cancel
  \/ Delete
  \/ \E s \in Sweeps : Pick(s)
  \/ \E s \in Sweeps : Publish(s)
  \/ Sweep

PickAny == \E s \in Sweeps : Pick(s)
Spec ==
  /\ Init
  /\ [][Next]_vars
  /\ WF_vars(Tick)
  /\ WF_vars(PickAny)
  /\ WF_vars(Sweep)
  /\ \A s \in Sweeps : WF_vars(Publish(s))

NeverEarlyOrDeleted == ~broken
OneLogPerPublish == logs = publishes
DuePostsResolve == (status = "scheduled" /\ ~deleted) ~> (status # "scheduled" \/ deleted)
=====================================================================
