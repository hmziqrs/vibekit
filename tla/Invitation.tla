------------------------- MODULE Invitation -------------------------
EXTENDS Integers, FiniteSets
CONSTANTS AcceptInTransaction, RevokeSkipsAccepted
VARIABLES invite, member, accept, inviter, answers
vars == <<invite, member, accept, inviter, answers>>

Init ==
  /\ invite = "pending"
  /\ member = FALSE
  /\ accept = "idle"
  /\ inviter = "idle"
  /\ answers = {}

Join ==
  /\ accept' = "done"
  /\ member' = TRUE
  /\ invite' = IF invite = "pending" THEN "accepted" ELSE invite
  /\ answers' = answers \cup {"accepted"}
  /\ UNCHANGED inviter

Accept ==
  /\ AcceptInTransaction
  /\ accept = "idle"
  /\ invite = "pending"
  /\ Join

ReadAccept ==
  /\ ~AcceptInTransaction
  /\ accept = "idle"
  /\ invite = "pending"
  /\ accept' = "checked"
  /\ UNCHANGED <<invite, member, inviter, answers>>

WriteAccept ==
  /\ accept = "checked"
  /\ Join

Decline ==
  /\ invite = "pending"
  /\ invite' = "declined"
  /\ answers' = answers \cup {"declined"}
  /\ UNCHANGED <<member, accept, inviter>>

ListForRevoke ==
  /\ inviter = "idle"
  /\ invite = "pending"
  /\ inviter' = "listed"
  /\ UNCHANGED <<invite, member, accept, answers>>

Revoke ==
  LET wins == invite = "pending" \/ (~RevokeSkipsAccepted /\ invite = "accepted")
  IN /\ inviter = "listed"
     /\ inviter' = "done"
     /\ invite' = IF wins THEN "revoked" ELSE invite
     /\ answers' = IF wins THEN answers \cup {"revoked"} ELSE answers
     /\ UNCHANGED <<member, accept>>

Next == Accept \/ ReadAccept \/ WriteAccept \/ Decline \/ ListForRevoke \/ Revoke
Work == Accept \/ ReadAccept \/ WriteAccept
Spec == Init /\ [][Next]_vars /\ WF_vars(Work)

MemberMeansAccepted == member => invite = "accepted"
OneAnswer == Cardinality(answers) <= 1
InviteResolves == <>(invite # "pending")
=====================================================================
