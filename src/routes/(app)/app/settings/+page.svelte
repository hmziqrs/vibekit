<script lang="ts">
  import { account_log_out } from '#lib/paraglide/messages/account_log_out.js';
  import { common_cancel } from '#lib/paraglide/messages/common_cancel.js';
  import { common_confirm } from '#lib/paraglide/messages/common_confirm.js';
  import { common_continue } from '#lib/paraglide/messages/common_continue.js';
  import { common_generic_error } from '#lib/paraglide/messages/common_generic_error.js';
  import { common_remove } from '#lib/paraglide/messages/common_remove.js';
  import { common_unknown } from '#lib/paraglide/messages/common_unknown.js';
  import { integrations_connect } from '#lib/paraglide/messages/integrations_connect.js';
  import { integrations_connected } from '#lib/paraglide/messages/integrations_connected.js';
  import { nav_app_settings } from '#lib/paraglide/messages/nav_app_settings.js';
  import { search_loading } from '#lib/paraglide/messages/search_loading.js';
  import { security_activity_description } from '#lib/paraglide/messages/security_activity_description.js';
  import { security_activity_empty } from '#lib/paraglide/messages/security_activity_empty.js';
  import { security_activity_title } from '#lib/paraglide/messages/security_activity_title.js';
  import { security_browser_on_os } from '#lib/paraglide/messages/security_browser_on_os.js';
  import { security_disabling } from '#lib/paraglide/messages/security_disabling.js';
  import { security_event_account_locked } from '#lib/paraglide/messages/security_event_account_locked.js';
  import { security_event_account_unlocked } from '#lib/paraglide/messages/security_event_account_unlocked.js';
  import { security_event_login } from '#lib/paraglide/messages/security_event_login.js';
  import { security_event_login_failed } from '#lib/paraglide/messages/security_event_login_failed.js';
  import { security_event_logout } from '#lib/paraglide/messages/security_event_logout.js';
  import { security_event_new_device } from '#lib/paraglide/messages/security_event_new_device.js';
  import { security_event_passkey_added } from '#lib/paraglide/messages/security_event_passkey_added.js';
  import { security_event_passkey_removed } from '#lib/paraglide/messages/security_event_passkey_removed.js';
  import { security_event_password_change } from '#lib/paraglide/messages/security_event_password_change.js';
  import { security_event_social_linked } from '#lib/paraglide/messages/security_event_social_linked.js';
  import { security_event_social_unlinked } from '#lib/paraglide/messages/security_event_social_unlinked.js';
  import { security_event_suspicious } from '#lib/paraglide/messages/security_event_suspicious.js';
  import { security_event_two_factor_disabled } from '#lib/paraglide/messages/security_event_two_factor_disabled.js';
  import { security_event_two_factor_enabled } from '#lib/paraglide/messages/security_event_two_factor_enabled.js';
  import { security_last_active } from '#lib/paraglide/messages/security_last_active.js';
  import { security_passkey_add } from '#lib/paraglide/messages/security_passkey_add.js';
  import { security_passkey_add_failed } from '#lib/paraglide/messages/security_passkey_add_failed.js';
  import { security_passkey_added } from '#lib/paraglide/messages/security_passkey_added.js';
  import { security_passkey_load_failed } from '#lib/paraglide/messages/security_passkey_load_failed.js';
  import { security_passkey_name } from '#lib/paraglide/messages/security_passkey_name.js';
  import { security_passkey_name_placeholder } from '#lib/paraglide/messages/security_passkey_name_placeholder.js';
  import { security_passkey_registering } from '#lib/paraglide/messages/security_passkey_registering.js';
  import { security_passkey_remove_body } from '#lib/paraglide/messages/security_passkey_remove_body.js';
  import { security_passkey_remove_failed } from '#lib/paraglide/messages/security_passkey_remove_failed.js';
  import { security_passkey_remove_title } from '#lib/paraglide/messages/security_passkey_remove_title.js';
  import { security_passkey_unnamed } from '#lib/paraglide/messages/security_passkey_unnamed.js';
  import { security_passkeys_description } from '#lib/paraglide/messages/security_passkeys_description.js';
  import { security_passkeys_title } from '#lib/paraglide/messages/security_passkeys_title.js';
  import { security_push_blocked } from '#lib/paraglide/messages/security_push_blocked.js';
  import { security_push_description } from '#lib/paraglide/messages/security_push_description.js';
  import { security_push_disable } from '#lib/paraglide/messages/security_push_disable.js';
  import { security_push_enable } from '#lib/paraglide/messages/security_push_enable.js';
  import { security_push_enabled } from '#lib/paraglide/messages/security_push_enabled.js';
  import { security_push_enabling } from '#lib/paraglide/messages/security_push_enabling.js';
  import { security_push_title } from '#lib/paraglide/messages/security_push_title.js';
  import { security_push_unsupported } from '#lib/paraglide/messages/security_push_unsupported.js';
  import { security_session_revoke_failed } from '#lib/paraglide/messages/security_session_revoke_failed.js';
  import { security_sessions_description } from '#lib/paraglide/messages/security_sessions_description.js';
  import { security_sessions_load_failed } from '#lib/paraglide/messages/security_sessions_load_failed.js';
  import { security_sessions_revoke_failed } from '#lib/paraglide/messages/security_sessions_revoke_failed.js';
  import { security_sessions_sign_out_others } from '#lib/paraglide/messages/security_sessions_sign_out_others.js';
  import { security_sessions_title } from '#lib/paraglide/messages/security_sessions_title.js';
  import { security_this_device } from '#lib/paraglide/messages/security_this_device.js';
  import { security_two_factor_begin } from '#lib/paraglide/messages/security_two_factor_begin.js';
  import { security_two_factor_cancel_setup } from '#lib/paraglide/messages/security_two_factor_cancel_setup.js';
  import { security_two_factor_code_label } from '#lib/paraglide/messages/security_two_factor_code_label.js';
  import { security_two_factor_code_required } from '#lib/paraglide/messages/security_two_factor_code_required.js';
  import { security_two_factor_codes_hint } from '#lib/paraglide/messages/security_two_factor_codes_hint.js';
  import { security_two_factor_confirm_disable } from '#lib/paraglide/messages/security_two_factor_confirm_disable.js';
  import { security_two_factor_description } from '#lib/paraglide/messages/security_two_factor_description.js';
  import { security_two_factor_disable } from '#lib/paraglide/messages/security_two_factor_disable.js';
  import { security_two_factor_disable_failed } from '#lib/paraglide/messages/security_two_factor_disable_failed.js';
  import { security_two_factor_disable_hint } from '#lib/paraglide/messages/security_two_factor_disable_hint.js';
  import { security_two_factor_disable_password } from '#lib/paraglide/messages/security_two_factor_disable_password.js';
  import { security_two_factor_enable } from '#lib/paraglide/messages/security_two_factor_enable.js';
  import { security_two_factor_enable_failed } from '#lib/paraglide/messages/security_two_factor_enable_failed.js';
  import { security_two_factor_enable_password } from '#lib/paraglide/messages/security_two_factor_enable_password.js';
  import { security_two_factor_invalid_code } from '#lib/paraglide/messages/security_two_factor_invalid_code.js';
  import { security_two_factor_manual } from '#lib/paraglide/messages/security_two_factor_manual.js';
  import { security_two_factor_new_codes } from '#lib/paraglide/messages/security_two_factor_new_codes.js';
  import { security_two_factor_on } from '#lib/paraglide/messages/security_two_factor_on.js';
  import { security_two_factor_qr_alt } from '#lib/paraglide/messages/security_two_factor_qr_alt.js';
  import { security_two_factor_qr_loading } from '#lib/paraglide/messages/security_two_factor_qr_loading.js';
  import { security_two_factor_regenerate } from '#lib/paraglide/messages/security_two_factor_regenerate.js';
  import { security_two_factor_regenerate_failed } from '#lib/paraglide/messages/security_two_factor_regenerate_failed.js';
  import { security_two_factor_regenerate_hint } from '#lib/paraglide/messages/security_two_factor_regenerate_hint.js';
  import { security_two_factor_regenerate_password } from '#lib/paraglide/messages/security_two_factor_regenerate_password.js';
  import { security_two_factor_regenerating } from '#lib/paraglide/messages/security_two_factor_regenerating.js';
  import { security_two_factor_required } from '#lib/paraglide/messages/security_two_factor_required.js';
  import { security_two_factor_scan_hint } from '#lib/paraglide/messages/security_two_factor_scan_hint.js';
  import { security_two_factor_step_codes } from '#lib/paraglide/messages/security_two_factor_step_codes.js';
  import { security_two_factor_step_scan } from '#lib/paraglide/messages/security_two_factor_step_scan.js';
  import { security_two_factor_step_verify } from '#lib/paraglide/messages/security_two_factor_step_verify.js';
  import { security_two_factor_title } from '#lib/paraglide/messages/security_two_factor_title.js';
  import { security_two_factor_unsupported } from '#lib/paraglide/messages/security_two_factor_unsupported.js';
  import { security_two_factor_verify } from '#lib/paraglide/messages/security_two_factor_verify.js';
  import { security_two_factor_verify_failed } from '#lib/paraglide/messages/security_two_factor_verify_failed.js';
  import { security_two_factor_verify_hint } from '#lib/paraglide/messages/security_two_factor_verify_hint.js';
  import { security_two_factor_verifying } from '#lib/paraglide/messages/security_two_factor_verifying.js';
  import { security_unknown_ip } from '#lib/paraglide/messages/security_unknown_ip.js';
  import { settings_account_not_found } from '#lib/paraglide/messages/settings_account_not_found.js';
  import { settings_accounts_description } from '#lib/paraglide/messages/settings_accounts_description.js';
  import { settings_accounts_load_failed } from '#lib/paraglide/messages/settings_accounts_load_failed.js';
  import { settings_accounts_title } from '#lib/paraglide/messages/settings_accounts_title.js';
  import { settings_consent_accept } from '#lib/paraglide/messages/settings_consent_accept.js';
  import { settings_consent_accepted } from '#lib/paraglide/messages/settings_consent_accepted.js';
  import { settings_consent_declined } from '#lib/paraglide/messages/settings_consent_declined.js';
  import { settings_consent_description } from '#lib/paraglide/messages/settings_consent_description.js';
  import { settings_consent_none } from '#lib/paraglide/messages/settings_consent_none.js';
  import { settings_consent_title } from '#lib/paraglide/messages/settings_consent_title.js';
  import { settings_consent_withdraw } from '#lib/paraglide/messages/settings_consent_withdraw.js';
  import { settings_deactivate_description } from '#lib/paraglide/messages/settings_deactivate_description.js';
  import { settings_deactivate_failed } from '#lib/paraglide/messages/settings_deactivate_failed.js';
  import { settings_deactivate_title } from '#lib/paraglide/messages/settings_deactivate_title.js';
  import { settings_deactivating } from '#lib/paraglide/messages/settings_deactivating.js';
  import { settings_delete_body } from '#lib/paraglide/messages/settings_delete_body.js';
  import { settings_delete_description } from '#lib/paraglide/messages/settings_delete_description.js';
  import { settings_delete_failed } from '#lib/paraglide/messages/settings_delete_failed.js';
  import { settings_delete_title } from '#lib/paraglide/messages/settings_delete_title.js';
  import { settings_description } from '#lib/paraglide/messages/settings_description.js';
  import { settings_export_description } from '#lib/paraglide/messages/settings_export_description.js';
  import { settings_export_download } from '#lib/paraglide/messages/settings_export_download.js';
  import { settings_export_failed } from '#lib/paraglide/messages/settings_export_failed.js';
  import { settings_export_preparing } from '#lib/paraglide/messages/settings_export_preparing.js';
  import { settings_export_title } from '#lib/paraglide/messages/settings_export_title.js';
  import { settings_export_wait } from '#lib/paraglide/messages/settings_export_wait.js';
  import { settings_link_failed } from '#lib/paraglide/messages/settings_link_failed.js';
  import { settings_not_connected } from '#lib/paraglide/messages/settings_not_connected.js';
  import { settings_password_change_failed } from '#lib/paraglide/messages/settings_password_change_failed.js';
  import { settings_password_changing } from '#lib/paraglide/messages/settings_password_changing.js';
  import { settings_password_confirm } from '#lib/paraglide/messages/settings_password_confirm.js';
  import { settings_password_confirm_placeholder } from '#lib/paraglide/messages/settings_password_confirm_placeholder.js';
  import { settings_password_confirm_required } from '#lib/paraglide/messages/settings_password_confirm_required.js';
  import { settings_password_current } from '#lib/paraglide/messages/settings_password_current.js';
  import { settings_password_current_placeholder } from '#lib/paraglide/messages/settings_password_current_placeholder.js';
  import { settings_password_current_required } from '#lib/paraglide/messages/settings_password_current_required.js';
  import { settings_password_description } from '#lib/paraglide/messages/settings_password_description.js';
  import { settings_password_mismatch } from '#lib/paraglide/messages/settings_password_mismatch.js';
  import { settings_password_new } from '#lib/paraglide/messages/settings_password_new.js';
  import { settings_password_new_placeholder } from '#lib/paraglide/messages/settings_password_new_placeholder.js';
  import { settings_password_title } from '#lib/paraglide/messages/settings_password_title.js';
  import { settings_provider_password } from '#lib/paraglide/messages/settings_provider_password.js';
  import { settings_push_denied } from '#lib/paraglide/messages/settings_push_denied.js';
  import { settings_push_disable_failed } from '#lib/paraglide/messages/settings_push_disable_failed.js';
  import { settings_push_enable_failed } from '#lib/paraglide/messages/settings_push_enable_failed.js';
  import { settings_reactivate_link } from '#lib/paraglide/messages/settings_reactivate_link.js';
  import { settings_unlink } from '#lib/paraglide/messages/settings_unlink.js';
  import { settings_unlink_blocked } from '#lib/paraglide/messages/settings_unlink_blocked.js';
  import { settings_unlink_failed } from '#lib/paraglide/messages/settings_unlink_failed.js';
  import { settings_your_password } from '#lib/paraglide/messages/settings_your_password.js';
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import Tag from "@hmziqrs/brand-svelte/components/tag.svelte";
  import SettingsSection from "@hmziqrs/brand-svelte/blocks/app/settings/settings-section.svelte";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import { createForm } from '@tanstack/svelte-form'
  import QRCode from 'qrcode'
  import { z } from 'zod/v4'

  import { goto } from '$app/navigation'
  import { page } from '$app/state'
  import PasswordStrength from '#lib/app/password-strength.svelte'
  import TanstackField from '#lib/app/tanstack-field.svelte'
  import { authClient } from '#lib/auth-client.ts'
  import { acceptConsent, getConsentStatus, initConsent, withdrawConsent as withdrawConsentAction } from '#lib/consent.svelte.ts'
  import { extractFormError } from '#lib/form-utils.ts'
  import { formatDate } from '#lib/i18n.svelte.ts'
  import { password } from '#lib/validators/common.ts'
  import { attempt, readApiError } from '#src/routes/(app)/errors.ts'

  const changePasswordSchema = z
    .object({
      confirmPassword: z.string().min(1, settings_password_confirm_required()),
      currentPassword: z.string().min(1, settings_password_current_required()),
      newPassword: password,
    })
    .refine((data) => data.newPassword === data.confirmPassword, {
      message: settings_password_mismatch(),
      path: ['confirmPassword'],
    })
  type ChangePasswordInput = z.infer<typeof changePasswordSchema>

  let showDeleteConfirm = $state(false)
  let passkeyDeleteOpen = $state(false)
  let consentStatus = $derived(getConsentStatus())
  const require2fa = $derived(page.url.searchParams.get('require2fa') === '1')
  let twoFactorState = $state<'idle' | 'enabling' | 'enabled'>('idle')
  let twoFactorError = $state('')
  let twoFactorLoading = $state(false)

  $effect(() => {
    authClient.getSession().then((res) => {
      if (res.data?.user?.twoFactorEnabled) {
        twoFactorState = 'enabled'
      }
    })
  })
  let totpUri = $state('')
  let qrDataUrl = $state('')
  let backupCodes = $state<string[]>([])
  let verifyCode = $state('')
  let disablePassword = $state('')
  let showDisableConfirm = $state(false)
  let showBackupCodes = $state(false)
  let showRegenerateConfirm = $state(false)
  let regeneratePassword = $state('')
  let enablePassword = $state('')
  let showEnableConfirm = $state(false)
  $effect(() => {
    if (totpUri) {
      QRCode.toDataURL(totpUri, { margin: 2, width: 200 }).then(
        (url) => (qrDataUrl = url),
      )
    } else {
      qrDataUrl = ''
    }
  })
  let passkeyLoading = $state(false)
  let passkeyError = $state('')
  let userPasskeys = $state<{ createdAt?: Date | null; id: string; name?: string }[]>([])
  let deletePasskeyId = $state('')
  let passkeyName = $state('')
  let pushSupported = $state(false)
  let pushPermission = $state<NotificationPermission | 'default'>('default')
  let pushLoading = $state(false)
  let pushError = $state('')
  initConsent()

  function withdrawConsent() {
    withdrawConsentAction()
  }

  function grantConsent() {
    acceptConsent()
  }

  async function initPush() {
    pushSupported = 'serviceWorker' in navigator && 'PushManager' in window
    if (pushSupported) {
      pushPermission = Notification.permission
    }
  }

  async function enablePush() {
    pushLoading = true
    pushError = ''
    try {
      const permission = await Notification.requestPermission()
      pushPermission = permission
      if (permission !== 'granted') {
        pushError = settings_push_denied()
        return
      }
      const registration = await navigator.serviceWorker.register('/sw.js')
      await navigator.serviceWorker.ready
      const vapidKey = document.querySelector('meta[name="vapid-key"]')?.getAttribute('content') ?? ''
      const subscription = await registration.pushManager.subscribe({
        applicationServerKey: vapidKey,
        userVisibleOnly: true,
      })
      const res = await fetch('/api/push/subscribe', {
        body: JSON.stringify(subscription.toJSON()),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })
      if (!res.ok) throw new Error(await readApiError(res, settings_push_enable_failed()))
    } catch (error) {
      pushError = error instanceof Error ? error.message : settings_push_enable_failed()
    } finally {
      pushLoading = false
    }
  }

  async function disablePush() {
    pushLoading = true
    pushError = ''
    try {
      const registration = await navigator.serviceWorker.ready
      const subscription = await registration.pushManager.getSubscription()
      if (subscription) {
        const res = await fetch('/api/push/unsubscribe', {
          body: JSON.stringify({ endpoint: subscription.endpoint }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        })
        if (!res.ok) throw new Error(await readApiError(res, settings_push_disable_failed()))
        await subscription.unsubscribe()
      }
    } catch (error) {
      pushError = error instanceof Error ? error.message : settings_push_disable_failed()
    } finally {
      pushLoading = false
    }
  }
  interface SecurityEventEntry {
    createdAt: string | null
    eventType: string
    id: string
    ipAddress: string | null
    metadata: string | null
    userAgent: string | null
  }
  let securityEvents = $state<SecurityEventEntry[]>([])
  let securityEventsLoading = $state(true)

  async function loadSecurityEvents() {
    try {
      const res = await fetch('/api/security-events')
      if (res.ok) {
        const data = (await res.json()) as { events: typeof securityEvents }
        securityEvents = data.events ?? []
      }
    } catch {
      securityEvents = []
    } finally {
      securityEventsLoading = false
    }
  }

  function formatEventType(type: string): string {
    const map: Record<string, () => string> = {
      account_locked: () => security_event_account_locked(),
      account_unlocked: () => security_event_account_unlocked(),
      login: () => security_event_login(),
      login_failed: () => security_event_login_failed(),
      logout: () => security_event_logout(),
      new_device: () => security_event_new_device(),
      passkey_added: () => security_event_passkey_added(),
      passkey_removed: () => security_event_passkey_removed(),
      password_change: () => security_event_password_change(),
      social_account_linked: () => security_event_social_linked(),
      social_account_unlinked: () => security_event_social_unlinked(),
      suspicious_login: () => security_event_suspicious(),
      two_factor_disabled: () => security_event_two_factor_disabled(),
      two_factor_enabled: () => security_event_two_factor_enabled(),
    }
    return map[type]?.() ?? type
  }

  function eventSeverity(type: string): 'info' | 'warn' | 'danger' {
    if (type === 'login_failed' || type === 'account_locked' || type === 'suspicious_login') return 'danger'
    if (type === 'new_device' || type === 'password_change' || type === 'two_factor_disabled') return 'warn'
    return 'info'
  }

  async function loadPasskeys() {
    try {
      const res = await authClient.passkey.listUserPasskeys()
      if (res.data) {
        userPasskeys = res.data
      }
    } catch {
      passkeyError = security_passkey_load_failed()
    }
  }

  async function addPasskey() {
    passkeyLoading = true
    passkeyError = ''
    try {
      const res = await authClient.passkey.addPasskey({
        name: passkeyName || undefined,
      })
      if (res.error) {
        passkeyError = res.error.message ?? security_passkey_add_failed()
        return
      }
      passkeyName = ''
      await loadPasskeys()
    } catch (error) {
      passkeyError = error instanceof Error ? error.message : security_passkey_add_failed()
    } finally {
      passkeyLoading = false
    }
  }

  async function removePasskey() {
    if (!deletePasskeyId) return
    passkeyLoading = true
    passkeyError = ''
    try {
      const res = await authClient.passkey.deletePasskey({ id: deletePasskeyId })
      if (res.error) {
        passkeyError = res.error.message ?? security_passkey_remove_failed()
        return
      }
      deletePasskeyId = ''
      await loadPasskeys()
    } catch (error) {
      passkeyError = error instanceof Error ? error.message : security_passkey_remove_failed()
    } finally {
      passkeyLoading = false
    }
  }

  async function enableTwoFactor() {
    if (!enablePassword.trim()) {
      twoFactorError = security_two_factor_enable_password()
      return
    }
    twoFactorLoading = true
    twoFactorError = ''
    try {
      const res = await authClient.twoFactor.enable({ password: enablePassword })
      if (res?.error) {
        twoFactorError = res.error.message ?? security_two_factor_enable_failed()
        return
      }
      if (res.data) {
        if (!('totpURI' in res.data)) {
          twoFactorError = security_two_factor_unsupported()
          return
        }
        totpUri = res.data.totpURI ?? ''
        backupCodes = res.data.backupCodes ?? []
        twoFactorState = 'enabling'
        showEnableConfirm = false
        enablePassword = ''
      }
    } catch (error) {
      twoFactorError = error instanceof Error ? error.message : security_two_factor_enable_failed()
    } finally {
      twoFactorLoading = false
    }
  }

  async function verifyAndEnable() {
    if (!verifyCode.trim()) {
      twoFactorError = security_two_factor_code_required()
      return
    }
    twoFactorLoading = true
    twoFactorError = ''
    try {
      const res = await authClient.twoFactor.verifyTotp({ code: verifyCode.trim() })
      if (res?.error) {
        twoFactorError = res.error.message ?? security_two_factor_invalid_code()
        return
      }
      twoFactorState = 'enabled'
      verifyCode = ''
    } catch (error) {
      twoFactorError = error instanceof Error ? error.message : security_two_factor_verify_failed()
    } finally {
      twoFactorLoading = false
    }
  }

  function submitVerification(event: SubmitEvent) {
    event.preventDefault()
    void verifyAndEnable()
  }

  async function disableTwoFactor() {
    if (!disablePassword.trim()) {
      twoFactorError = security_two_factor_disable_password()
      return
    }
    twoFactorLoading = true
    twoFactorError = ''
    try {
      const res = await authClient.twoFactor.disable({ password: disablePassword })
      if (res?.error) {
        twoFactorError = res.error.message ?? security_two_factor_disable_failed()
        return
      }
      twoFactorState = 'idle'
      showDisableConfirm = false
      disablePassword = ''
    } catch (error) {
      twoFactorError = error instanceof Error ? error.message : security_two_factor_disable_failed()
    } finally {
      twoFactorLoading = false
    }
  }

  async function regenerateBackupCodes() {
    if (!regeneratePassword) {
      twoFactorError = security_two_factor_regenerate_password()
      return
    }
    twoFactorLoading = true
    twoFactorError = ''
    try {
      const res = await authClient.twoFactor.generateBackupCodes({ password: regeneratePassword })
      if (res?.error) {
        twoFactorError = res.error.message ?? security_two_factor_regenerate_failed()
        return
      }
      if (res.data) {
        backupCodes = res.data.backupCodes ?? []
        showBackupCodes = true
        showRegenerateConfirm = false
        regeneratePassword = ''
      }
    } catch (error) {
      twoFactorError = error instanceof Error ? error.message : security_two_factor_regenerate_failed()
    } finally {
      twoFactorLoading = false
    }
  }
  $effect(() => {
    loadPasskeys()
    initPush()
  })
  let linkedAccounts = $state<{ id: string; providerId: string }[]>([])
  let accountsLoading = $state(false)
  let accountsError = $state('')

  async function loadAccounts() {
    try {
      const res = await authClient.listAccounts()
      if (res.data) {
        linkedAccounts = res.data.map((a: { id: string; providerId: string }) => ({
          id: a.id,
          providerId: a.providerId,
        }))
      }
    } catch {
      accountsError = settings_accounts_load_failed()
    }
  }

  async function linkProvider(provider: 'google' | 'github') {
    accountsLoading = true
    accountsError = ''
    try {
      await authClient.linkSocial({
        callbackURL: '/app/settings',
        provider,
      })
    } catch (error) {
      accountsError = error instanceof Error ? error.message : settings_link_failed({ provider })
      accountsLoading = false
    }
  }

  async function unlinkProvider(providerId: string) {
    accountsLoading = true
    accountsError = ''
    try {
      const account = linkedAccounts.find((a) => a.providerId === providerId)
      if (!account) {
        accountsError = settings_account_not_found()
        return
      }
      const res = await authClient.unlinkAccount({ accountId: account.id })
      if (res.error) {
        accountsError = res.error.message ?? settings_unlink_failed()
      }
      await loadAccounts()
    } catch (error) {
      accountsError = error instanceof Error ? error.message : settings_unlink_failed()
    }
    accountsLoading = false
  }

  const providerNames: Record<string, string> = {
    'email-password': settings_provider_password(),
    github: 'GitHub',
    google: 'Google',
  }
  $effect(() => {
    loadAccounts()
  })
  let activeSessions = $state<
    {
      createdAt?: Date | null
      currentUserAgent?: boolean
      expiresAt?: Date | null
      id: string
      ipAddress?: string | null
      token: string
      updatedAt?: Date | null
      userAgent?: string | null
      userId: string
    }[]
  >([])
  let sessionsLoading = $state(false)
  let sessionsError = $state('')
  let currentSessionId = $state('')

  function parseUserAgent(ua: string | null | undefined): { browser: string; os: string } {
    if (!ua) return { browser: common_unknown(), os: common_unknown() }
    let browser: string = common_unknown()
    let os: string = common_unknown()

    if (ua.includes('Firefox/')) browser = 'Firefox'
    else if (ua.includes('Edg/')) browser = 'Edge'
    else if (ua.includes('Chrome/')) browser = 'Chrome'
    else if (ua.includes('Safari/') && !ua.includes('Chrome')) browser = 'Safari'

    if (ua.includes('Mac OS X')) os = 'macOS'
    else if (ua.includes('Windows')) os = 'Windows'
    else if (ua.includes('Linux')) os = 'Linux'
    else if (ua.includes('Android')) os = 'Android'
    else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS'

    return { browser, os }
  }

  async function loadSessions() {
    try {
      const sessionRes = await authClient.getSession()
      if (sessionRes.data?.session) {
        currentSessionId = sessionRes.data.session.id
      }
      const res = await authClient.listSessions()
      if (res.data) {
        activeSessions = res.data
          .toSorted((a, b) => {
            const aTime = a.updatedAt ? new Date(a.updatedAt).getTime() : 0
            const bTime = b.updatedAt ? new Date(b.updatedAt).getTime() : 0
            return bTime - aTime
          })
          .slice(0, 10)
        const hasCurrent = activeSessions.some((s) => s.id === currentSessionId)
        if (!hasCurrent && sessionRes.data?.session) {
          activeSessions.unshift({
            createdAt: sessionRes.data.session.createdAt ?? null,
            currentUserAgent: false,
            expiresAt: sessionRes.data.session.expiresAt ?? null,
            id: sessionRes.data.session.id,
            ipAddress: sessionRes.data.session.ipAddress ?? null,
            token: sessionRes.data.session.token,
            updatedAt: sessionRes.data.session.updatedAt ?? null,
            userAgent: sessionRes.data.session.userAgent ?? null,
            userId: sessionRes.data.session.userId,
          })
        }
      }
    } catch {
      sessionsError = security_sessions_load_failed()
    }
  }

  async function revokeSession(token: string) {
    sessionsLoading = true
    sessionsError = ''
    try {
      const res = await authClient.revokeSession({ token })
      if (res.error) {
        sessionsError = res.error.message ?? security_session_revoke_failed()
      }
      await loadSessions()
    } catch (error) {
      sessionsError = error instanceof Error ? error.message : security_session_revoke_failed()
    }
    sessionsLoading = false
  }

  async function revokeOtherSessions() {
    sessionsLoading = true
    sessionsError = ''
    try {
      const res = await authClient.revokeOtherSessions()
      if (res.error) {
        sessionsError = res.error.message ?? security_sessions_revoke_failed()
      }
      await loadSessions()
    } catch (error) {
      sessionsError = error instanceof Error ? error.message : security_sessions_revoke_failed()
    }
    sessionsLoading = false
  }
  $effect(() => {
    loadSessions()
  })
  $effect(() => {
    loadSecurityEvents()
  })

  const form = createForm(() => ({
    defaultValues: {
      confirmPassword: '',
      currentPassword: '',
      newPassword: '',
    },
    onSubmit: async ({ value }: { value: ChangePasswordInput }) => {
      try {
        const res = await authClient.changePassword({
          currentPassword: value.currentPassword,
          newPassword: value.newPassword,
          revokeOtherSessions: true,
        })
        if (res.error) {
          return { form: res.error.message || settings_password_change_failed() }
        }
        form.reset()
        return null
      } catch {
        return { form: common_generic_error() }
      }
    },
    validators: {
      onSubmit: changePasswordSchema,
    },
  }))

  let deactivateLoading = $state(false)
  let deactivateError = $state('')
  let exportLoading = $state(false)
  let exportError = $state('')

  function handleDeleteAccount() {
    return attempt(async () => {
      const res = await fetch('/api/account', { method: 'DELETE' })
      if (!res.ok) throw new Error(await readApiError(res, settings_delete_failed()))
      await authClient.signOut()
      await goto('/')
    }, settings_delete_failed())
  }
  async function handleExportData() {
    exportLoading = true
    exportError = ''
    try {
      const res = await fetch('/api/account/export')
      if (!res.ok) {
        exportError =
          res.status === 429
            ? settings_export_wait()
            : settings_export_failed()
        return
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      const disposition = res.headers.get('Content-Disposition') ?? ''
      const match = disposition.match(/filename="(.+)"/)
      a.download = match?.[1] ?? 'vibekit-export.json'
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      exportError = common_generic_error()
    } finally {
      exportLoading = false
    }
  }

  async function handleDeactivateAccount() {
    deactivateLoading = true
    deactivateError = ''
    try {
      const res = await fetch('/api/account/deactivate', { method: 'PATCH' })
      if (!res.ok) {
        deactivateError = await readApiError(res, settings_deactivate_failed())
        return
      }
      await authClient.signOut()
      goto('/')
    } catch {
      deactivateError = common_generic_error()
    } finally {
      deactivateLoading = false
    }
  }
</script>

<ConfirmAction
  bind:open={showDeleteConfirm}
  title={settings_delete_title()}
  description={settings_delete_body()}
  confirmLabel={settings_delete_title()}
  confirmText="DELETE"
  onConfirm={handleDeleteAccount}
/>
<ConfirmAction
  bind:open={passkeyDeleteOpen}
  title={security_passkey_remove_title()}
  description={security_passkey_remove_body()}
  confirmLabel={common_remove()}
  onConfirm={async () => {
    await removePasskey()
    return passkeyError ? { message: passkeyError } : undefined
  }}
/>

<AppPage width="narrow">
  <div class="flex flex-col gap-8">
    <AppPageHeader title={nav_app_settings()} description={settings_description()} />

    <SettingsSection title={settings_password_title()} description={settings_password_description()}>
      <div class="p-4">
        <form onsubmit={form.handleSubmit} novalidate class="flex flex-col gap-4">
          <form.Field name="currentPassword">
            {#snippet children(field)}
              <TanstackField field={field as never} label={settings_password_current()} type="password" placeholder={settings_password_current_placeholder()} />
            {/snippet}
          </form.Field>
          <form.Field name="newPassword">
            {#snippet children(field)}
              <TanstackField field={field as never} label={settings_password_new()} type="password" placeholder={settings_password_new_placeholder()} />
              <PasswordStrength password={field.state.value} />
            {/snippet}
          </form.Field>
          <form.Field name="confirmPassword">
            {#snippet children(field)}
              <TanstackField field={field as never} label={settings_password_confirm()} type="password" placeholder={settings_password_confirm_placeholder()} />
            {/snippet}
          </form.Field>
          <form.Subscribe selector={(state) => extractFormError(state.errorMap?.onSubmit)}>
            {#snippet children(errorMessage)}
              {#if errorMessage}
                <Notice tone="destructive" title={errorMessage} />
              {/if}
            {/snippet}
          </form.Subscribe>
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {#snippet children(isSubmitting)}
              <div>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? settings_password_changing() : settings_password_title()}
                </Button>
              </div>
            {/snippet}
          </form.Subscribe>
        </form>
      </div>
    </SettingsSection>

    <SettingsSection title={security_two_factor_title()} description={security_two_factor_description()}>
      <div class="p-4">
        <div class="flex flex-col gap-4">
          {#if require2fa}
            <Notice tone="warning" title={security_two_factor_required()} />
          {/if}
          {#if twoFactorError}
            <Notice tone="destructive" title={twoFactorError} />
          {/if}
          {#if twoFactorState === 'idle' && !showDisableConfirm}
            {#if !showEnableConfirm}
              <div><Button onclick={() => (showEnableConfirm = true)}>{security_two_factor_enable()}</Button></div>
            {:else}
              <p class="text-sm">{security_two_factor_begin()}</p>
              <Input type="password" bind:value={enablePassword} placeholder={settings_your_password()} aria-label={settings_your_password()} />
              <div class="flex gap-3">
                <Button onclick={enableTwoFactor} disabled={twoFactorLoading}>
                  {twoFactorLoading ? search_loading() : common_continue()}
                </Button>
                <Button
                  variant="outline"
                  onclick={() => {
                    showEnableConfirm = false
                    enablePassword = ''
                    twoFactorError = ''
                  }}
                >
                  {common_cancel()}
                </Button>
              </div>
            {/if}
          {:else if twoFactorState === 'enabling'}
            <h3 class="text-sm font-medium">{security_two_factor_step_scan()}</h3>
            <p class="text-sm text-muted-foreground">{security_two_factor_scan_hint()}</p>
            {#if qrDataUrl}
              <img src={qrDataUrl} alt={security_two_factor_qr_alt()} width="200" height="200" class="rounded-card" />
            {:else}
              <p class="text-sm text-muted-foreground">{security_two_factor_qr_loading()}</p>
            {/if}
            <details>
              <summary class="text-sm">{security_two_factor_manual()}</summary>
              <p class="mt-2 font-mono text-xs break-all" dir="ltr">{totpUri}</p>
            </details>
            <h3 class="text-sm font-medium">{security_two_factor_step_codes()}</h3>
            <p class="text-sm text-muted-foreground">{security_two_factor_codes_hint()}</p>
            <div class="grid grid-cols-2 gap-2">
              {#each backupCodes as code (code)}
                <code dir="ltr">{code}</code>
              {/each}
            </div>
            <h3 class="text-sm font-medium">{security_two_factor_step_verify()}</h3>
            <p class="text-sm text-muted-foreground">{security_two_factor_verify_hint()}</p>
            <form onsubmit={submitVerification} novalidate class="flex gap-3">
              <Input bind:value={verifyCode} placeholder="000000" autocomplete="one-time-code" aria-label={security_two_factor_code_label()} dir="ltr" />
              <Button type="submit" disabled={twoFactorLoading}>
                {twoFactorLoading ? security_two_factor_verifying() : security_two_factor_verify()}
              </Button>
            </form>
            <div>
              <Button
                variant="ghost"
                onclick={() => {
                  twoFactorState = 'idle'
                  verifyCode = ''
                  twoFactorError = ''
                }}
              >
                {security_two_factor_cancel_setup()}
              </Button>
            </div>
          {:else if twoFactorState === 'enabled'}
            <Notice tone="success" title={security_two_factor_on()} />
            {#if showBackupCodes && backupCodes.length > 0}
              <p class="text-sm font-medium">{security_two_factor_new_codes()}</p>
              <div class="grid grid-cols-2 gap-2">
                {#each backupCodes as code (code)}
                  <code dir="ltr">{code}</code>
                {/each}
              </div>
            {/if}
            <div class="flex flex-wrap gap-3">
              <Button
                variant="outline"
                disabled={twoFactorLoading}
                onclick={() => {
                  showRegenerateConfirm = true
                  twoFactorError = ''
                }}
              >
                {security_two_factor_regenerate()}
              </Button>
              <Button
                variant="destructive"
                onclick={() => {
                  showDisableConfirm = true
                  twoFactorError = ''
                }}
              >
                {security_two_factor_disable()}
              </Button>
            </div>
            {#if showRegenerateConfirm}
              <p class="text-sm">{security_two_factor_regenerate_hint()}</p>
              <Input type="password" bind:value={regeneratePassword} placeholder={settings_your_password()} aria-label={settings_your_password()} />
              <div class="flex gap-3">
                <Button onclick={regenerateBackupCodes} disabled={twoFactorLoading}>
                  {twoFactorLoading ? security_two_factor_regenerating() : common_confirm()}
                </Button>
                <Button
                  variant="outline"
                  onclick={() => {
                    showRegenerateConfirm = false
                    regeneratePassword = ''
                    twoFactorError = ''
                  }}
                >
                  {common_cancel()}
                </Button>
              </div>
            {/if}
          {/if}
          {#if showDisableConfirm}
            <p class="text-sm">{security_two_factor_disable_hint()}</p>
            <Input type="password" bind:value={disablePassword} placeholder={settings_your_password()} aria-label={settings_your_password()} />
            <div class="flex gap-3">
              <Button variant="destructive" onclick={disableTwoFactor} disabled={twoFactorLoading}>
                {twoFactorLoading ? security_disabling() : security_two_factor_confirm_disable()}
              </Button>
              <Button
                variant="outline"
                onclick={() => {
                  showDisableConfirm = false
                  disablePassword = ''
                  twoFactorError = ''
                }}
              >
                {common_cancel()}
              </Button>
            </div>
          {/if}
        </div>
      </div>
    </SettingsSection>

    <SettingsSection title={settings_accounts_title()} description={settings_accounts_description()}>
      <div class="p-4">
        <div class="flex flex-col gap-3">
          {#if accountsError}
            <Notice tone="destructive" title={accountsError} />
          {/if}
          {#each ['google', 'github'] as provider (provider)}
            {const isLinked = $derived(linkedAccounts.some((a) => a.providerId === provider))}
            {const canUnlink = $derived(linkedAccounts.length > 1)}
            <div class="flex items-center justify-between gap-3">
              <div>
                <p class="text-sm font-medium">{providerNames[provider] ?? provider}</p>
                <p class="text-xs text-muted-foreground">{isLinked ? integrations_connected() : settings_not_connected()}</p>
              </div>
              {#if isLinked}
                <Button
                  size="sm"
                  variant="outline"
                  onclick={() => unlinkProvider(provider)}
                  disabled={accountsLoading || !canUnlink}
                  title={canUnlink ? settings_unlink() : settings_unlink_blocked()}
                >
                  {common_remove()}
                </Button>
              {:else}
                <Button size="sm" onclick={() => linkProvider(provider as 'google' | 'github')} disabled={accountsLoading}>
                  {integrations_connect()}
                </Button>
              {/if}
            </div>
          {/each}
        </div>
      </div>
    </SettingsSection>

    <SettingsSection title={security_sessions_title()} description={security_sessions_description()}>
      {#snippet actions()}
        {#if activeSessions.length > 1}
          <Button size="sm" variant="outline" onclick={revokeOtherSessions} disabled={sessionsLoading}>
            {security_sessions_sign_out_others()}
          </Button>
        {/if}
      {/snippet}
      <div class="p-4">
        <div class="flex flex-col gap-3">
          {#if sessionsError}
            <Notice tone="destructive" title={sessionsError} />
          {/if}
          {#each activeSessions as session (session.id)}
            {const isCurrent = $derived(session.id === currentSessionId)}
            {const ua = $derived(parseUserAgent(session.userAgent))}
            <div class="flex items-center justify-between gap-3">
              <div class="min-w-0">
                <p class="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {security_browser_on_os({ browser: ua.browser, os: ua.os })}
                  {#if isCurrent}
                    <Tag tone="success">{security_this_device()}</Tag>
                  {/if}
                </p>
                <p class="text-xs text-muted-foreground">
                  <bdi>{session.ipAddress ?? security_unknown_ip()}</bdi>
                  {#if session.updatedAt}
                    · {security_last_active({ date: formatDate(session.updatedAt) })}
                  {/if}
                </p>
              </div>
              {#if !isCurrent}
                <Button size="sm" variant="ghost" onclick={() => revokeSession(session.token)} disabled={sessionsLoading}>
                  {account_log_out()}
                </Button>
              {/if}
            </div>
          {/each}
        </div>
      </div>
    </SettingsSection>

    <SettingsSection title={security_activity_title()} description={security_activity_description()}>
      <div class="p-4">
        {#if securityEventsLoading}
          <Skeleton shape="table-rows" rows={3} />
        {:else if securityEvents.length === 0}
          <p class="text-sm text-muted-foreground">{security_activity_empty()}</p>
        {:else}
          <ul class="flex flex-col gap-3">
            {#each securityEvents as evt (evt.id)}
              {const severity = $derived(eventSeverity(evt.eventType))}
              {const ua = $derived(parseUserAgent(evt.userAgent))}
              <li>
                <Tag tone={severity === 'danger' ? 'destructive' : severity === 'warn' ? 'warning' : 'info'}>
                  {formatEventType(evt.eventType)}
                </Tag>
                <p class="mt-1 text-xs text-muted-foreground">
                  {security_browser_on_os({ browser: ua.browser, os: ua.os })}
                  {#if evt.ipAddress}
                    · <bdi>{evt.ipAddress}</bdi>
                  {/if}
                  {#if evt.createdAt}
                    · {formatDate(evt.createdAt, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  {/if}
                </p>
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    </SettingsSection>

    <SettingsSection title={security_passkeys_title()} description={security_passkeys_description()}>
      <div class="p-4">
        <div class="flex flex-col gap-3">
          {#if passkeyError}
            <Notice tone="destructive" title={passkeyError} />
          {/if}
          {#each userPasskeys as pk (pk.id)}
            <div class="flex items-center justify-between gap-3">
              <div>
                <p class="text-sm font-medium">{pk.name || security_passkey_unnamed()}</p>
                {#if pk.createdAt}
                  <p class="text-xs text-muted-foreground">{security_passkey_added({ date: formatDate(pk.createdAt) })}</p>
                {/if}
              </div>
              <Button
                size="sm"
                variant="ghost"
                onclick={() => {
                  deletePasskeyId = pk.id
                  passkeyDeleteOpen = true
                }}
              >
                {common_remove()}
              </Button>
            </div>
          {/each}
          <div class="flex gap-3">
            <Input bind:value={passkeyName} placeholder={security_passkey_name_placeholder()} aria-label={security_passkey_name()} />
            <Button onclick={addPasskey} disabled={passkeyLoading}>
              {passkeyLoading ? security_passkey_registering() : security_passkey_add()}
            </Button>
          </div>
        </div>
      </div>
    </SettingsSection>

    <SettingsSection title={security_push_title()} description={security_push_description()}>
      <div class="p-4">
        <div class="flex flex-col gap-3">
          {#if pushError}
            <Notice tone="destructive" title={pushError} />
          {/if}
          {#if !pushSupported}
            <p class="text-sm text-muted-foreground">{security_push_unsupported()}</p>
          {:else if pushPermission === 'granted'}
            <p class="text-sm">{security_push_enabled()}</p>
            <div>
              <Button variant="outline" onclick={disablePush} disabled={pushLoading}>
                {pushLoading ? security_disabling() : security_push_disable()}
              </Button>
            </div>
          {:else if pushPermission === 'denied'}
            <p class="text-sm text-muted-foreground">{security_push_blocked()}</p>
          {:else}
            <div>
              <Button onclick={enablePush} disabled={pushLoading}>
                {pushLoading ? security_push_enabling() : security_push_enable()}
              </Button>
            </div>
          {/if}
        </div>
      </div>
    </SettingsSection>

    <SettingsSection title={settings_export_title()} description={settings_export_description()}>
      <div class="p-4">
        <div class="flex flex-col gap-3">
          {#if exportError}
            <Notice tone="destructive" title={exportError} />
          {/if}
          <div>
            <Button variant="outline" onclick={handleExportData} disabled={exportLoading}>
              {exportLoading ? settings_export_preparing() : settings_export_download()}
            </Button>
          </div>
        </div>
      </div>
    </SettingsSection>

    <SettingsSection title={settings_consent_title()} description={settings_consent_description()}>
      <div class="p-4">
        <div class="flex flex-wrap items-center gap-3">
          {#if consentStatus === 'accepted'}
            <Tag tone="success">{settings_consent_accepted()}</Tag>
            <Button variant="outline" size="sm" onclick={withdrawConsent}>{settings_consent_withdraw()}</Button>
          {:else if consentStatus === 'declined'}
            <Tag tone="warning">{settings_consent_declined()}</Tag>
            <Button size="sm" onclick={grantConsent}>{settings_consent_accept()}</Button>
          {:else}
            <p class="text-sm text-muted-foreground">{settings_consent_none()}</p>
          {/if}
        </div>
      </div>
    </SettingsSection>

    <SettingsSection title={settings_deactivate_title()} description={settings_deactivate_description()} tone="destructive">
      <div class="p-4">
        <div class="flex flex-col gap-3">
          {#if deactivateError}
            <Notice tone="destructive" title={deactivateError} />
          {/if}
          <div>
            <Button variant="outline" onclick={handleDeactivateAccount} disabled={deactivateLoading}>
              {deactivateLoading ? settings_deactivating() : settings_deactivate_title()}
            </Button>
          </div>
        </div>
      </div>
    </SettingsSection>

    <SettingsSection title={settings_delete_title()} description={settings_delete_description()} tone="destructive">
      <div class="p-4">
        <div class="flex flex-wrap gap-3">
          <Button variant="destructive" onclick={() => (showDeleteConfirm = true)}>{settings_delete_title()}</Button>
          <Button variant="link" href="/reactivate">{settings_reactivate_link()}</Button>
        </div>
      </div>
    </SettingsSection>
  </div>
</AppPage>
