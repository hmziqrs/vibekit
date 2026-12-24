------------------------ MODULE UploadSession ------------------------
EXTENDS Integers, FiniteSets
CONSTANTS Chunks, Completers, AtomicMerge, CompleteCas
VARIABLES received, snap, chunk, status, comp, stored
vars == <<received, snap, chunk, status, comp, stored>>

Init ==
  /\ received = {}
  /\ snap = [c \in Chunks |-> {}]
  /\ chunk = [c \in Chunks |-> "new"]
  /\ status = "open"
  /\ comp = [k \in Completers |-> "idle"]
  /\ stored = 0

Read(c) ==
  /\ chunk[c] = "new"
  /\ snap' = [snap EXCEPT ![c] = received]
  /\ chunk' = [chunk EXCEPT ![c] = "writing"]
  /\ UNCHANGED <<received, status, comp, stored>>

Save(c) ==
  /\ chunk[c] = "writing"
  /\ chunk' = [chunk EXCEPT ![c] = "acked"]
  /\ received' = (IF AtomicMerge THEN received ELSE snap[c]) \cup {c}
  /\ status' = IF received' = Chunks THEN "complete" ELSE "open"
  /\ UNCHANGED <<snap, comp, stored>>

Begin(k) ==
  /\ comp[k] = "idle"
  /\ status = "complete"
  /\ comp' = [comp EXCEPT ![k] = "assembling"]
  /\ status' = IF CompleteCas THEN "storing" ELSE status
  /\ UNCHANGED <<received, snap, chunk, stored>>

Store(k) ==
  /\ comp[k] = "assembling"
  /\ comp' = [comp EXCEPT ![k] = "done"]
  /\ stored' = stored + 1
  /\ status' = "stored"
  /\ UNCHANGED <<received, snap, chunk>>

Crash(k) ==
  /\ comp[k] = "assembling"
  /\ comp' = [comp EXCEPT ![k] = "crashed"]
  /\ status' = IF status = "storing" THEN "complete" ELSE status
  /\ UNCHANGED <<received, snap, chunk, stored>>

Next ==
  \/ \E c \in Chunks : Read(c)
  \/ \E c \in Chunks : Save(c)
  \/ \E k \in Completers : Begin(k)
  \/ \E k \in Completers : Store(k)
  \/ \E k \in Completers : Crash(k)

Send(c) == Read(c) \/ Save(c)
Work(k) == Begin(k) \/ Store(k) \/ Crash(k)
Spec ==
  /\ Init
  /\ [][Next]_vars
  /\ \A c \in Chunks : WF_vars(Send(c))
  /\ \A k \in Completers : WF_vars(Work(k))

AckedIsKept == \A c \in Chunks : (chunk[c] = "acked") => c \in received
StoredOnce == stored <= 1
AllAckedCompletes == <>(status \in {"stored", "storing", "complete"})
======================================================================
