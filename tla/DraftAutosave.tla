------------------------ MODULE DraftAutosave ------------------------
EXTENDS Integers, FiniteSets
CONSTANTS Tabs, MaxVersion, Versioned, CheckDraftBase, Autosave
VARIABLES server, base, dirty, open, draft, silent, dropped, crashes
vars == <<server, base, dirty, open, draft, silent, dropped, crashes>>

NoDraft == 0

Init ==
  /\ server = 1
  /\ base = [t \in Tabs |-> 1]
  /\ dirty = [t \in Tabs |-> "clean"]
  /\ open = [t \in Tabs |-> FALSE]
  /\ draft = NoDraft
  /\ silent = FALSE
  /\ dropped = FALSE
  /\ crashes = 0

UsesDraft == draft # NoDraft /\ (CheckDraftBase => draft = server)

Open(t) ==
  /\ ~open[t]
  /\ open' = [open EXCEPT ![t] = TRUE]
  /\ base' = [base EXCEPT ![t] = IF UsesDraft THEN draft ELSE server]
  /\ dirty' = [dirty EXCEPT ![t] = IF UsesDraft THEN "stored" ELSE "clean"]
  /\ silent' = (silent \/ (UsesDraft /\ draft # server))
  /\ UNCHANGED <<server, draft, dropped, crashes>>

Type(t) ==
  /\ open[t]
  /\ dirty[t] # "typed"
  /\ dirty' = [dirty EXCEPT ![t] = "typed"]
  /\ UNCHANGED <<server, base, open, draft, silent, dropped, crashes>>

StoreDraft(t) ==
  /\ Autosave
  /\ open[t]
  /\ dirty[t] = "typed"
  /\ dirty' = [dirty EXCEPT ![t] = "stored"]
  /\ draft' = base[t]
  /\ UNCHANGED <<server, base, open, silent, dropped, crashes>>

Save(t) ==
  /\ open[t]
  /\ dirty[t] # "clean"
  /\ server < MaxVersion
  /\ Versioned => base[t] = server
  /\ silent' = (silent \/ base[t] # server)
  /\ server' = server + 1
  /\ base' = [base EXCEPT ![t] = server + 1]
  /\ dirty' = [dirty EXCEPT ![t] = "clean"]
  /\ draft' = IF CheckDraftBase THEN NoDraft ELSE draft
  /\ UNCHANGED <<open, dropped, crashes>>

Merge(t) ==
  /\ Versioned
  /\ open[t]
  /\ dirty[t] # "clean"
  /\ base[t] # server
  /\ base' = [base EXCEPT ![t] = server]
  /\ dirty' = [dirty EXCEPT ![t] = "typed"]
  /\ UNCHANGED <<server, open, draft, silent, dropped, crashes>>

Crash(t) ==
  /\ open[t]
  /\ crashes < 2
  /\ crashes' = crashes + 1
  /\ dropped' = (dropped \/ (dirty[t] = "typed" /\ ~Autosave))
  /\ open' = [open EXCEPT ![t] = FALSE]
  /\ dirty' = [dirty EXCEPT ![t] = "clean"]
  /\ UNCHANGED <<server, base, draft, silent>>

Next ==
  \/ \E t \in Tabs : Open(t)
  \/ \E t \in Tabs : Type(t)
  \/ \E t \in Tabs : StoreDraft(t)
  \/ \E t \in Tabs : Save(t)
  \/ \E t \in Tabs : Merge(t)
  \/ \E t \in Tabs : Crash(t)

Spec == Init /\ [][Next]_vars

NoSilentOverwrite == ~silent
TextSurvivesCrash == ~dropped
======================================================================
