---------------------- MODULE NotificationCount ----------------------
EXTENDS Integers, FiniteSets
CONSTANTS Notes, PageSize, SkipArchived, MarkShownOnly
VARIABLES exists, seen, read, archived, badge, stale
vars == <<exists, seen, read, archived, badge, stale>>

Listed == exists \ archived
Unread == IF SkipArchived THEN Listed \ read ELSE exists \ read
Page(p) == {n \in Listed : Cardinality({m \in Listed : m > n}) \div PageSize = p}
Pages == 0..(Cardinality(Notes) - 1)

Init ==
  /\ exists = {}
  /\ seen = {}
  /\ read = {}
  /\ archived = {}
  /\ badge = 0
  /\ stale = FALSE

Create(n) ==
  /\ n = Cardinality(exists) + 1
  /\ exists' = exists \cup {n}
  /\ stale' = TRUE
  /\ UNCHANGED <<seen, read, archived, badge>>

OpenPage(p) ==
  /\ ~(Page(p) \subseteq seen)
  /\ seen' = seen \cup Page(p)
  /\ UNCHANGED <<exists, read, archived, badge, stale>>

UpToNewestShown == {n \in Listed : \E m \in seen : n <= m}

ReadAll ==
  LET marked == IF MarkShownOnly THEN Listed \cap seen ELSE UpToNewestShown
  IN /\ seen # {}
     /\ ~(marked \subseteq read)
     /\ read' = read \cup marked
     /\ stale' = TRUE
     /\ UNCHANGED <<exists, seen, archived, badge>>

Archive(n) ==
  /\ n \in Listed \cap seen
  /\ archived' = archived \cup {n}
  /\ stale' = TRUE
  /\ UNCHANGED <<exists, seen, read, badge>>

Poll ==
  /\ stale
  /\ badge' = Cardinality(Unread)
  /\ stale' = FALSE
  /\ UNCHANGED <<exists, seen, read, archived>>

Next ==
  \/ \E n \in Notes : Create(n)
  \/ \E p \in Pages : OpenPage(p)
  \/ ReadAll
  \/ \E n \in Notes : Archive(n)
  \/ Poll

Spec == Init /\ [][Next]_vars /\ WF_vars(Poll)

NothingReadUnseen == read \subseteq seen
BadgeMatchesList == ~stale => badge = Cardinality(Listed \ read)
BadgeCatchesUp == stale ~> ~stale
======================================================================
