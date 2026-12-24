import { and, desc, eq, isNull } from "drizzle-orm";

import { writeAuditLog } from "#lib/server/audit.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import {
  account,
  apiKey,
  auditLog,
  comment,
  contactSubmission,
  invoice,
  item,
  newsletterSubscriber,
  notification,
  notificationPreference,
  organization,
  organizationMember,
  passkey,
  securityEvent,
  session,
  subscription,
  uploadSession,
  user,
} from "#lib/server/db/tables/index.ts";

function identityData(db: Db, userId: string) {
  return {
    accounts: db
      .select({ accountId: account.accountId, createdAt: account.createdAt, providerId: account.providerId })
      .from(account)
      .where(eq(account.userId, userId))
      .all(),
    apiKeys: db
      .select({
        createdAt: apiKey.createdAt,
        expiresAt: apiKey.expiresAt,
        id: apiKey.id,
        keyPrefix: apiKey.keyPrefix,
        lastUsedAt: apiKey.lastUsedAt,
        name: apiKey.name,
        revokedAt: apiKey.revokedAt,
        scopes: apiKey.scopes,
      })
      .from(apiKey)
      .where(eq(apiKey.userId, userId))
      .all(),
    passkeys: db
      .select({
        backedUp: passkey.backedUp,
        createdAt: passkey.createdAt,
        deviceType: passkey.deviceType,
        name: passkey.name,
      })
      .from(passkey)
      .where(eq(passkey.userId, userId))
      .all(),
    sessions: db
      .select({
        createdAt: session.createdAt,
        expiresAt: session.expiresAt,
        ipAddress: session.ipAddress,
        userAgent: session.userAgent,
      })
      .from(session)
      .where(eq(session.userId, userId))
      .all(),
  };
}

function activityData(db: Db, userId: string) {
  return {
    auditLog: db
      .select({
        action: auditLog.action,
        createdAt: auditLog.createdAt,
        entityId: auditLog.entityId,
        entityType: auditLog.entityType,
        metadata: auditLog.metadata,
      })
      .from(auditLog)
      .where(eq(auditLog.userId, userId))
      .orderBy(desc(auditLog.createdAt))
      .all(),
    securityEvents: db
      .select({
        createdAt: securityEvent.createdAt,
        eventType: securityEvent.eventType,
        ipAddress: securityEvent.ipAddress,
        metadata: securityEvent.metadata,
      })
      .from(securityEvent)
      .where(eq(securityEvent.userId, userId))
      .orderBy(desc(securityEvent.createdAt))
      .all(),
    notifications: db.select().from(notification).where(eq(notification.userId, userId)).all(),
    notificationPreferences: db
      .select()
      .from(notificationPreference)
      .where(eq(notificationPreference.userId, userId))
      .all(),
  };
}

function contentData(db: Db, userId: string, email: string) {
  return {
    comments: db.select().from(comment).where(eq(comment.authorId, userId)).all(),
    contactSubmissions: db
      .select({
        createdAt: contactSubmission.createdAt,
        message: contactSubmission.message,
        name: contactSubmission.name,
        subject: contactSubmission.subject,
        type: contactSubmission.type,
      })
      .from(contactSubmission)
      .where(eq(contactSubmission.email, email))
      .all(),
    items: db
      .select({
        createdAt: item.createdAt,
        description: item.description,
        id: item.id,
        name: item.name,
        status: item.status,
        updatedAt: item.updatedAt,
      })
      .from(item)
      .where(and(eq(item.userId, userId), isNull(item.deletedAt)))
      .all(),
    newsletter: db
      .select({
        confirmedAt: newsletterSubscriber.confirmedAt,
        createdAt: newsletterSubscriber.createdAt,
        email: newsletterSubscriber.email,
        unsubscribedAt: newsletterSubscriber.unsubscribedAt,
      })
      .from(newsletterSubscriber)
      .where(eq(newsletterSubscriber.email, email))
      .all(),
    uploads: db
      .select({
        createdAt: uploadSession.createdAt,
        fileName: uploadSession.fileName,
        fileSize: uploadSession.fileSize,
        fileType: uploadSession.fileType,
        status: uploadSession.status,
        storageKey: uploadSession.storageKey,
      })
      .from(uploadSession)
      .where(eq(uploadSession.userId, userId))
      .all(),
  };
}

function billingData(db: Db, userId: string) {
  return {
    invoices: db.select().from(invoice).where(eq(invoice.userId, userId)).all(),
    organizationMemberships: db
      .select({
        joinedAt: organizationMember.joinedAt,
        organizationId: organizationMember.organizationId,
        organizationName: organization.name,
        role: organizationMember.role,
      })
      .from(organizationMember)
      .innerJoin(organization, eq(organizationMember.organizationId, organization.id))
      .where(and(eq(organizationMember.userId, userId), isNull(organization.deletedAt)))
      .all(),
    subscriptions: db.select().from(subscription).where(eq(subscription.userId, userId)).all(),
  };
}

export async function exportAccount(db: Db, userId: string) {
  const profile = db
    .select({
      bio: user.bio,
      createdAt: user.createdAt,
      displayName: user.displayName,
      email: user.email,
      emailVerified: user.emailVerified,
      id: user.id,
      image: user.image,
      name: user.name,
      role: user.role,
      status: user.status,
      timezone: user.timezone,
      updatedAt: user.updatedAt,
    })
    .from(user)
    .where(eq(user.id, userId))
    .get();
  const data = {
    ...identityData(db, userId),
    ...activityData(db, userId),
    ...contentData(db, userId, profile?.email ?? ""),
    ...billingData(db, userId),
    exportedAt: new Date().toISOString(),
    user: profile,
    version: "1.0",
  };
  await writeAuditLog(db, { action: "account.export", entityId: userId, entityType: "user", userId });
  return data;
}
