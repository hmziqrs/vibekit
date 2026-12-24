-------------------------- MODULE Scheduler --------------------------
EXTENDS Integers, FiniteSets
CONSTANTS Procs, LastSlot, MaxFaults, UniqueSlot, Fenced
VARIABLES now, ticked, job, fence, run, commits, faults
vars == <<now, ticked, job, fence, run, commits, faults>>

Slots == 1..LastSlot
Idle == [slot |-> 0, fence |-> 0]

Init ==
  /\ now = 1
  /\ ticked = {}
  /\ job = [s \in Slots |-> "none"]
  /\ fence = [s \in Slots |-> 0]
  /\ run = [p \in Procs |-> Idle]
  /\ commits = [s \in Slots |-> 0]
  /\ faults = 0

Tick ==
  /\ now < LastSlot
  /\ now' = now + 1
  /\ UNCHANGED <<ticked, job, fence, run, commits, faults>>

Enqueue ==
  /\ UniqueSlot => now \notin ticked
  /\ job[now] \in {"none", "done"}
  /\ commits[now] < 2
  /\ ticked' = ticked \cup {now}
  /\ job' = [job EXCEPT ![now] = "queued"]
  /\ UNCHANGED <<now, fence, run, commits, faults>>

Claim(p, s) ==
  /\ run[p] = Idle
  /\ job[s] = "queued"
  /\ job' = [job EXCEPT ![s] = "leased"]
  /\ fence' = [fence EXCEPT ![s] = @ + 1]
  /\ run' = [run EXCEPT ![p] = [slot |-> s, fence |-> fence[s] + 1]]
  /\ UNCHANGED <<now, ticked, commits, faults>>

Owns(p) == Fenced => /\ job[run[p].slot] = "leased"
                     /\ fence[run[p].slot] = run[p].fence

Commit(p) ==
  /\ run[p] # Idle
  /\ run' = [run EXCEPT ![p] = Idle]
  /\ IF Owns(p)
       THEN /\ commits' = [commits EXCEPT ![run[p].slot] = @ + 1]
            /\ job' = [job EXCEPT ![run[p].slot] = "done"]
       ELSE UNCHANGED <<commits, job>>
  /\ UNCHANGED <<now, ticked, fence, faults>>

Crash(p) ==
  /\ run[p] # Idle
  /\ faults < MaxFaults
  /\ faults' = faults + 1
  /\ run' = [run EXCEPT ![p] = Idle]
  /\ UNCHANGED <<now, ticked, job, fence, commits>>

Held(s) == \E p \in Procs : run[p] = [slot |-> s, fence |-> fence[s]]

LeaseExpires(s) ==
  /\ job[s] = "leased"
  /\ Held(s) => faults < MaxFaults
  /\ faults' = IF Held(s) THEN faults + 1 ELSE faults
  /\ job' = [job EXCEPT ![s] = "queued"]
  /\ UNCHANGED <<now, ticked, fence, run, commits>>

LeaseReaped(s) == ~Held(s) /\ LeaseExpires(s)

Next ==
  \/ Tick
  \/ Enqueue
  \/ \E p \in Procs, s \in Slots : Claim(p, s)
  \/ \E p \in Procs : Commit(p)
  \/ \E p \in Procs : Crash(p)
  \/ \E s \in Slots : LeaseExpires(s)

ClaimAny == \E p \in Procs, s \in Slots : Claim(p, s)
Spec ==
  /\ Init
  /\ [][Next]_vars
  /\ WF_vars(Tick)
  /\ WF_vars(Enqueue)
  /\ WF_vars(ClaimAny)
  /\ \A s \in Slots : WF_vars(LeaseReaped(s))
  /\ \A p \in Procs : WF_vars(Commit(p))

OneCommitPerSlot == \A s \in Slots : commits[s] <= 1
CatchesUp == <>(job[LastSlot] = "done")
======================================================================
