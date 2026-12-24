-------------------------- MODULE JobQueue --------------------------
EXTENDS Integers, FiniteSets
CONSTANTS Jobs, Workers, MaxAttempts, MaxReleases, Fenced, CountAtClaim
VARIABLES status, attempts, token, run, settles, releases, permanent
vars == <<status, attempts, token, run, settles, releases, permanent>>

NoRun == [job |-> "none", token |-> 0]
Terminal == {"done", "dead"}
NextToken(t) == IF t > MaxAttempts + MaxReleases THEN 1 ELSE t + 1

Init ==
  /\ status = [j \in Jobs |-> "queued"]
  /\ attempts = [j \in Jobs |-> 0]
  /\ token = [j \in Jobs |-> 0]
  /\ run = [w \in Workers |-> NoRun]
  /\ settles = [j \in Jobs |-> 0]
  /\ releases = 0
  /\ permanent = {}

Claim(w, j) ==
  /\ run[w] = NoRun
  /\ status[j] = "queued"
  /\ status' = [status EXCEPT ![j] = "leased"]
  /\ token' = [token EXCEPT ![j] = NextToken(@)]
  /\ attempts' = IF CountAtClaim THEN [attempts EXCEPT ![j] = @ + 1] ELSE attempts
  /\ run' = [run EXCEPT ![w] = [job |-> j, token |-> NextToken(token[j])]]
  /\ UNCHANGED <<settles, releases, permanent>>

MaySettle(w) ==
  Fenced => /\ status[run[w].job] = "leased"
            /\ token[run[w].job] = run[w].token

Succeed(w) ==
  /\ run[w] # NoRun
  /\ run' = [run EXCEPT ![w] = NoRun]
  /\ IF MaySettle(w)
       THEN /\ status' = [status EXCEPT ![run[w].job] = "done"]
            /\ settles' = [settles EXCEPT ![run[w].job] = @ + 1]
       ELSE UNCHANGED <<status, settles>>
  /\ UNCHANGED <<attempts, token, releases, permanent>>

Fail(w) ==
  LET j == run[w].job
      used == IF CountAtClaim THEN attempts[j] ELSE attempts[j] + 1
  IN /\ run[w] # NoRun
     /\ run' = [run EXCEPT ![w] = NoRun]
     /\ IF MaySettle(w)
          THEN /\ attempts' = [attempts EXCEPT ![j] = used]
               /\ status' = [status EXCEPT ![j] = IF used >= MaxAttempts THEN "dead" ELSE "queued"]
               /\ settles' = [settles EXCEPT ![j] = IF used >= MaxAttempts THEN @ + 1 ELSE @]
          ELSE UNCHANGED <<attempts, status, settles>>
     /\ UNCHANGED <<token, releases, permanent>>

FailPermanently(w) ==
  LET j == run[w].job
  IN /\ run[w] # NoRun
     /\ run' = [run EXCEPT ![w] = NoRun]
     /\ IF MaySettle(w)
          THEN /\ status' = [status EXCEPT ![j] = "dead"]
               /\ settles' = [settles EXCEPT ![j] = @ + 1]
               /\ permanent' = permanent \cup {j}
          ELSE UNCHANGED <<status, settles, permanent>>
     /\ UNCHANGED <<attempts, token, releases>>

Release(w) ==
  LET j == run[w].job
  IN /\ run[w] # NoRun
     /\ releases < MaxReleases
     /\ releases' = releases + 1
     /\ run' = [run EXCEPT ![w] = NoRun]
     /\ IF MaySettle(w)
          THEN /\ status' = [status EXCEPT ![j] = "queued"]
               /\ attempts' = IF CountAtClaim THEN [attempts EXCEPT ![j] = @ - 1] ELSE attempts
          ELSE UNCHANGED <<status, attempts>>
     /\ UNCHANGED <<token, settles, permanent>>

Crash(w) ==
  /\ run[w] # NoRun
  /\ run' = [run EXCEPT ![w] = NoRun]
  /\ UNCHANGED <<status, attempts, token, settles, releases, permanent>>

Expire(j) ==
  /\ status[j] = "leased"
  /\ status' = [status EXCEPT ![j] = IF attempts[j] >= MaxAttempts THEN "dead" ELSE "queued"]
  /\ settles' = [settles EXCEPT ![j] = IF attempts[j] >= MaxAttempts THEN @ + 1 ELSE @]
  /\ UNCHANGED <<attempts, token, run, releases, permanent>>

ClaimAny == \E w \in Workers, j \in Jobs : Claim(w, j)
Finish(w) == Succeed(w) \/ Fail(w) \/ Crash(w) \/ FailPermanently(w) \/ Release(w)

Next ==
  \/ \E w \in Workers, j \in Jobs : Claim(w, j)
  \/ \E w \in Workers : Succeed(w)
  \/ \E w \in Workers : Fail(w)
  \/ \E w \in Workers : Crash(w)
  \/ \E w \in Workers : FailPermanently(w)
  \/ \E w \in Workers : Release(w)
  \/ \E j \in Jobs : Expire(j)

Spec ==
  /\ Init
  /\ [][Next]_vars
  /\ WF_vars(ClaimAny)
  /\ \A w \in Workers : WF_vars(Finish(w))
  /\ \A j \in Jobs : WF_vars(Expire(j))

SettledOnce == \A j \in Jobs : settles[j] <= 1
TerminalIsFinal == \A j \in Jobs : (settles[j] >= 1) => status[j] \in Terminal
AttemptsBounded == \A j \in Jobs : attempts[j] <= MaxAttempts
DeadIsEarned == \A j \in Jobs : (status[j] = "dead") => (attempts[j] >= MaxAttempts \/ j \in permanent)
EveryJobSettles == \A j \in Jobs : <>(status[j] \in Terminal)
=====================================================================
