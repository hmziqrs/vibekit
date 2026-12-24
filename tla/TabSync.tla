--------------------------- MODULE TabSync ---------------------------
EXTENDS Integers, FiniteSets
CONSTANTS Tabs, Listens, Latches
VARIABLES stored, view, inbox, latched, writes
vars == <<stored, view, inbox, latched, writes>>

Choices == {"granted", "denied"}

Init ==
  /\ stored = "denied"
  /\ view = [t \in Tabs |-> "denied"]
  /\ inbox = [t \in Tabs |-> FALSE]
  /\ latched = [t \in Tabs |-> FALSE]
  /\ writes = 0

Choose(t, c) ==
  /\ writes < 3
  /\ writes' = writes + 1
  /\ stored' = c
  /\ view' = [view EXCEPT ![t] = IF latched[t] THEN "granted" ELSE c]
  /\ latched' = [latched EXCEPT ![t] = @ \/ (Latches /\ c = "granted")]
  /\ inbox' = [o \in Tabs |-> IF o # t /\ stored # c THEN TRUE ELSE inbox[o]]

Hear(t) ==
  /\ inbox[t]
  /\ inbox' = [inbox EXCEPT ![t] = FALSE]
  /\ view' = [view EXCEPT ![t] = IF Listens /\ ~latched[t] THEN stored ELSE @]
  /\ latched' = [latched EXCEPT ![t] = @ \/ (Listens /\ Latches /\ stored = "granted")]
  /\ UNCHANGED <<stored, writes>>

Next ==
  \/ \E t \in Tabs, c \in Choices : Choose(t, c)
  \/ \E t \in Tabs : Hear(t)

Spec == Init /\ [][Next]_vars /\ \A t \in Tabs : WF_vars(Hear(t))

Quiet == \A t \in Tabs : ~inbox[t]
TabsAgree == Quiet => \A t \in Tabs : view[t] = stored
NeverTracksAfterDenial == Quiet => \A t \in Tabs : (stored = "denied") => view[t] = "denied"
Settles == \A t \in Tabs : inbox[t] ~> ~inbox[t]
======================================================================
