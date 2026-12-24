------------------------ MODULE GracefulDrain ------------------------
EXTENDS Integers, FiniteSets
CONSTANTS Tasks, MaxRestarts, Outbox, Deadline
VARIABLES phase, http, work, stream, timer, restarts
vars == <<phase, http, work, stream, timer, restarts>>

Init ==
  /\ phase = "running"
  /\ http = [t \in Tasks |-> "new"]
  /\ work = [t \in Tasks |-> "none"]
  /\ stream = "closed"
  /\ timer = FALSE
  /\ restarts = 0

OpenStream ==
  /\ phase = "running"
  /\ stream = "closed"
  /\ stream' = "open"
  /\ UNCHANGED <<phase, http, work, timer, restarts>>

Request(t) ==
  /\ phase = "running"
  /\ http[t] = "new"
  /\ http' = [http EXCEPT ![t] = "inflight"]
  /\ UNCHANGED <<phase, work, stream, timer, restarts>>

Respond(t) ==
  /\ phase \in {"running", "draining"}
  /\ http[t] = "inflight"
  /\ http' = [http EXCEPT ![t] = "answered"]
  /\ work' = [work EXCEPT ![t] = IF Outbox THEN "stored" ELSE "memory"]
  /\ UNCHANGED <<phase, stream, timer, restarts>>

DoWork(t) ==
  /\ phase \in {"running", "draining"}
  /\ work[t] \in {"stored", "memory"}
  /\ work' = [work EXCEPT ![t] = "done"]
  /\ UNCHANGED <<phase, http, stream, timer, restarts>>

Signal ==
  /\ phase = "running"
  /\ restarts < MaxRestarts
  /\ phase' = "draining"
  /\ UNCHANGED <<http, work, stream, timer, restarts>>

TimerFires ==
  /\ phase = "draining"
  /\ Deadline
  /\ ~timer
  /\ timer' = TRUE
  /\ UNCHANGED <<phase, http, work, stream, restarts>>

HttpIdle == stream = "closed" /\ \A t \in Tasks : http[t] # "inflight"

Exit ==
  /\ phase = "draining"
  /\ HttpIdle \/ timer
  /\ phase' = "exited"
  /\ stream' = "closed"
  /\ timer' = FALSE
  /\ http' = [t \in Tasks |-> IF http[t] = "inflight" THEN "new" ELSE http[t]]
  /\ work' = [t \in Tasks |-> IF work[t] = "memory" THEN "lost" ELSE work[t]]
  /\ UNCHANGED restarts

Restart ==
  /\ phase = "exited"
  /\ phase' = "running"
  /\ restarts' = restarts + 1
  /\ UNCHANGED <<http, work, stream, timer>>

Next ==
  \/ OpenStream
  \/ \E t \in Tasks : Request(t)
  \/ \E t \in Tasks : Respond(t)
  \/ \E t \in Tasks : DoWork(t)
  \/ Signal
  \/ TimerFires
  \/ Exit
  \/ Restart

Spec ==
  /\ Init
  /\ [][Next]_vars
  /\ WF_vars(TimerFires)
  /\ WF_vars(Exit)
  /\ WF_vars(Restart)
  /\ \A t \in Tasks : WF_vars(Respond(t))
  /\ \A t \in Tasks : WF_vars(DoWork(t))

AnsweredWorkSurvives == \A t \in Tasks : work[t] # "lost"
DrainEnds == (phase = "draining") ~> (phase = "exited")
AnsweredWorkFinishes == \A t \in Tasks : (http[t] = "answered") ~> (work[t] = "done")
======================================================================
