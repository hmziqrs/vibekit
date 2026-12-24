----------------------- MODULE WebhookDelivery -----------------------
EXTENDS Integers, FiniteSets
CONSTANTS Senders, Creator, MaxAttempts, Leased, BoundedClaim
VARIABLES status, attempts, posts, run, recorded
vars == <<status, attempts, posts, run, recorded>>

Idle == [n |-> 0, sent |-> FALSE]
Final == {"success", "failed"}

Init ==
  /\ status = IF Leased THEN "sending" ELSE "pending"
  /\ attempts = IF Leased THEN 1 ELSE 0
  /\ posts = 0
  /\ run = [s \in Senders |-> IF s = Creator THEN [n |-> 1, sent |-> FALSE] ELSE Idle]
  /\ recorded = FALSE

Claim(s) ==
  /\ run[s] = Idle
  /\ status = "retrying"
  /\ BoundedClaim => attempts < MaxAttempts
  /\ run' = [run EXCEPT ![s] = [n |-> attempts + 1, sent |-> FALSE]]
  /\ IF Leased
       THEN /\ status' = "sending"
            /\ attempts' = attempts + 1
       ELSE UNCHANGED <<status, attempts>>
  /\ UNCHANGED <<posts, recorded>>

Post(s) ==
  /\ run[s] # Idle
  /\ ~run[s].sent
  /\ run' = [run EXCEPT ![s].sent = TRUE]
  /\ posts' = IF posts > MaxAttempts THEN posts ELSE posts + 1
  /\ UNCHANGED <<status, attempts, recorded>>

MayWrite(s) == Leased => /\ status # "success"
                         /\ attempts = run[s].n

Write(s, ok) ==
  /\ run[s].sent
  /\ run' = [run EXCEPT ![s] = Idle]
  /\ IF MayWrite(s)
       THEN /\ attempts' = run[s].n
            /\ status' = IF ok THEN "success" ELSE IF run[s].n < MaxAttempts THEN "retrying" ELSE "failed"
            /\ recorded' = (recorded \/ ok)
       ELSE UNCHANGED <<attempts, status, recorded>>
  /\ UNCHANGED posts

Crash(s) ==
  /\ run[s] # Idle
  /\ run' = [run EXCEPT ![s] = Idle]
  /\ UNCHANGED <<status, attempts, posts, recorded>>

LeaseExpires ==
  /\ status = "sending"
  /\ status' = IF attempts < MaxAttempts \/ ~BoundedClaim THEN "retrying" ELSE "failed"
  /\ UNCHANGED <<attempts, posts, run, recorded>>

ClaimAny == \E s \in Senders : Claim(s)
Step(s) == Post(s) \/ Write(s, TRUE) \/ Write(s, FALSE) \/ Crash(s)

Next ==
  \/ \E s \in Senders : Claim(s)
  \/ \E s \in Senders : Post(s)
  \/ \E s \in Senders, ok \in BOOLEAN : Write(s, ok)
  \/ \E s \in Senders : Crash(s)
  \/ LeaseExpires

Spec ==
  /\ Init
  /\ [][Next]_vars
  /\ WF_vars(ClaimAny)
  /\ WF_vars(LeaseExpires)
  /\ \A s \in Senders : WF_vars(Step(s))

PostsBounded == posts <= MaxAttempts
SuccessIsSticky == recorded => status = "success"
Settles == <>(status \in Final)
======================================================================
