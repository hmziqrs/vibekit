---------------------- MODULE NotificationCount ----------------------
EXTENDS Integers, FiniteSets
CONSTANTS Notes, SkipArchived, ReadUpToSeen
VARIABLES exists, seen, read, archived, badge, stale
vars == <<exists, seen, read, archived, badge, stale>>

Listed == exists \ archived
Unread == IF SkipArchived THEN Listed \ read ELSE exists \ read

Init ==
  /\ exists = {}
  /\ seen = {}
  /\ read = {}
  /\ archived = {}
  /\ badge = 0
  /\ stale = FALSE

Create(n) ==
  /\ n \notin exists
  /\ exists' = exists \cup {n}
  /\ stale' = TRUE
  /\ UNCHANGED <<seen, read, archived, badge>>

OpenList ==
  /\ seen # Listed \cup seen
  /\ seen' = seen \cup Listed
  /\ UNCHANGED <<exists, read, archived, badge, stale>>

ReadAll ==
  LET marked == IF ReadUpToSeen THEN Listed \cap seen ELSE exists
  IN /\ seen # {}
     /\ marked \ read # {}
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
  \/ OpenList
  \/ ReadAll
  \/ \E n \in Notes : Archive(n)
  \/ Poll

Spec == Init /\ [][Next]_vars /\ WF_vars(Poll)

NothingReadUnseen == read \subseteq seen
BadgeMatchesList == ~stale => badge = Cardinality(Listed \ read)
BadgeCatchesUp == stale ~> ~stale
======================================================================
