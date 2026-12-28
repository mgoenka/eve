/* generated from app-platform/ui-kit — edit there and re-sync. */
// Mohit's app kit — barrel export. Import from './ui-kit' (path relative to your file).

// components
export { AppHeader } from './components/AppHeader';
export type { AppHeaderProps, HeaderMenuItem } from './components/AppHeader';
export { AppFooter, footerLinkClass, lastUpdatedText } from './components/AppFooter';
export { pageBuiltAt } from './utils/builtAt';
export type { AppFooterProps } from './components/AppFooter';
export { StatusChip, RoomChip, JoinNetworkHint } from './components/StatusChip';
export type { StatusChipProps, RoomChipProps, ChipTone } from './components/StatusChip';
export { PlayerSetupRow } from './components/PlayerSetupRow';
export type { PlayerSetupRowProps } from './components/PlayerSetupRow';
export { EditablePlayerName } from './components/EditablePlayerName';
// The number in a − n + stepper: tap to type a value.
export { RankBadge } from './components/RankBadge';
export { MEDALS, placeLabel, placeMark, placesOf, placeText } from './utils/places';
export { EditableNumber } from './components/EditableNumber';
export { asciiDigits, parseTypedNumber } from './utils/typedNumber';
export { ellipsizeToWidth } from './utils/canvasText';
export type { EditablePlayerNameProps, PlayerColorOption } from './components/EditablePlayerName';
export { GameHero } from './components/GameHero';
export { AppMark } from './components/AppMark';
export type { AppMarkProps } from './components/AppMark';
export type { GameHeroProps } from './components/GameHero';
export { InstallButton, installApp } from './components/InstallButton';
export type { InstallButtonProps } from './components/InstallButton';
export { Button, buttonVariants, buttonSizes } from './components/Button';
export type { ButtonProps, ButtonVariant, ButtonSize } from './components/Button';
export { IconButton } from './components/IconButton';
export type { IconButtonProps } from './components/IconButton';
export { Modal } from './components/Modal';
export type { ModalProps } from './components/Modal';
export { ConfirmDialog, useConfirm } from './components/ConfirmDialog';
export { ActionMenu } from './components/ActionMenu';
export { SwipeRow, swipeOffset, swipeThreshold } from './components/SwipeRow';
export type { SwipeAction, SwipeRowProps } from './components/SwipeRow';
export type { ActionMenuItem, ActionMenuProps } from './components/ActionMenu';
export type { ConfirmDialogProps, ConfirmOptions } from './components/ConfirmDialog';
export { ToastProvider, useToast } from './components/Toast';
export type { ToastApi, ToastProviderProps } from './components/Toast';
// Lazy under both names (its own chunk): apps importing RulesOverlay from the kit keep working unchanged, and a
// lazyWithRetry(() => import('./ui-kit/components/RulesOverlay')) in an app is a real split point again.
export { LazyRulesOverlay, LazyRulesOverlay as RulesOverlay } from './components/LazyRulesOverlay';
export type { RulesOverlayProps, RuleSection } from './components/RulesOverlay';
export { SettingsSheet } from './components/SettingsSheet';
export type { SettingsSheetProps } from './components/SettingsSheet';
export { Switch } from './components/Switch';
export type { SwitchProps } from './components/Switch';
export { ErrorBoundary } from './components/ErrorBoundary';
export type { ErrorBoundaryProps } from './components/ErrorBoundary';
export { Skeleton, SkeletonText } from './components/Skeleton';
export type { SkeletonProps, SkeletonTextProps } from './components/Skeleton';
export { Spinner, LoadingDots } from './components/Spinner';
export type { SpinnerProps, LoadingDotsProps } from './components/Spinner';
export { EmptyState } from './components/EmptyState';
export type { EmptyStateProps } from './components/EmptyState';
export { OfflineBanner, OfflinePill } from './components/OfflineBanner';
export type { OfflineBannerProps } from './components/OfflineBanner';
export { ReportContentButton, ReportContentDialog, aiContentRuleSection } from './components/ReportContentButton';
export type { ReportContentButtonProps, ReportContentDialogProps } from './components/ReportContentButton';
export { AiCreditsHost, CreditsChip, CreditsSheet, useCredits, aiCreditsRuleSections } from './components/AiCredits';
export type { CreditsChipProps } from './components/AiCredits';
export { JoinScanButton, useNativeJoinScan } from './components/JoinScanButton';
export type { JoinScanButtonProps, UseNativeJoinScanOptions, NativeJoinScan } from './components/JoinScanButton';
// "Join an open room" (docs/open-rooms.md): rooms on this Wi-Fi, nearby and from before, one tap to join.
export { OpenRooms } from './components/OpenRooms';
export type { OpenRoomsProps } from './components/OpenRooms';
export { watchOpenRooms, mergeOpenRooms, openRoomsUrl, OPEN_ROOM_TAGS, type OpenRoomRow, type OpenRoomSource, type WatchOpenRoomsOptions } from './utils/openRooms';
export { rememberRoom, recentRooms, forgetRoom, RECENT_ROOMS_MAX, RECENT_ROOMS_TTL_MS, type RecentRoom } from './utils/recentRooms';
// Party games: "Invite a friend" from a phone in a room, and the room's "Won 2 of 3 in this room" tally.
export { InviteFriendButton } from './components/InviteFriendButton';
export type { InviteFriendButtonProps } from './components/InviteFriendButton';
export { NO_ROOM_WINS, addRoomGame, addRoomWinners, roomRenamedWins, renameRoomWins, roomWinsOf, roomWinsNote, roomWinsForPhones, readRoomWins, type RoomWins } from './utils/roomWins';
// Opt-in game features (docs/kit-features-r5.md): one-tap result share, stats and streaks per player, colour-blind
// friendly player colours (and "Bigger text" in SettingsSheet show.largeText / show.colorBlind).
export { ShareResultButton } from './components/ShareResultButton';
export type { ShareResultButtonProps } from './components/ShareResultButton';
export { resultShareText, shareResultCard, type ResultShareTextOptions } from './utils/resultShare';
export { recordGameResult, playerStats, allPlayerStats, renamePlayerStats, resetPlayerStats, playerStatsNote, PLAYER_STATS_MAX, type PlayerStats, type GameResultPlayer } from './utils/playerStats';
export { COLOR_BLIND_SAFE, PLAYER_MARKS, playerMark, playerPalette, shownPlayerColor, colorBlindOn, type SafeColor } from './utils/playerColors';
export { NotifyTurnPrompt } from './components/NotifyTurnPrompt';
export type { NotifyTurnPromptProps } from './components/NotifyTurnPrompt';
export { LazyQRCode } from './components/LazyQRCode';
export { LazyShareSheet } from './components/LazyShareSheet';
export { LocalAiSetting } from './components/LocalAiSetting';
export type { ShareSheetProps } from './components/ShareSheet';
export type { CardShareSheetProps, CardFormat } from './components/CardShareSheet';
// Light: the card's body, painter and QR encoder load the first time it shows (components/ResultsCardImpl.tsx).
export { LazyResultsCard, ResultsCard, preloadResultsCard } from './components/ResultsCard';
export { MoreApps } from './components/MoreApps';
export type { MoreAppsProps } from './components/MoreApps';
export { GuestOutro } from './components/GuestOutro';
export { DailyReminderPrompt } from './components/DailyReminderPrompt';
export { PublicCounter } from './components/PublicCounter';
export type { PublicCounterProps } from './components/PublicCounter';
export type { DailyReminderPromptProps } from './components/DailyReminderPrompt';
export type { GuestOutroProps } from './components/GuestOutro';
export { APPS, currentApp, appLink, siblingApps, isAndroidWeb } from './utils/apps';
export type { CatalogApp, AppKind } from './utils/apps';
// Light: the modal's body loads the first time it opens (components/BackupModalImpl.tsx).
export { BackupModal, BackupMessageError, useBackupEntry } from './components/BackupModal';
export { BackupButton, useBackupStatus } from './components/BackupButton';
export type { BackupModalProps } from './components/BackupModal';
export { SearchSuggestions } from './components/SearchSuggestions';
export { isSearchSuggestionsHtml } from './utils/searchSuggestions';
export type { SearchSuggestionsProps } from './components/SearchSuggestions';
export type { ResultsCardProps } from './components/ResultsCard';
export { SCORER_FEED_URL, reportToScorer } from './utils/scorerFeed';
export { trackPulse, trackGamePulse, gameFingerprint } from './utils/pulse';
// The card's painter (drawScoreCard, scoreCardRowBoxes, PNG/MP4) is utils/scoreCardDraw, kept out of the index: it loads lazily.
export { scoreCardAccent, scoreText, scoreUnit, showsPlayFooter } from './utils/scoreCard';
// Text shared in a link's #fragment (never sent to a server): Trivio boards, Ascend quizzes, Spello puzzles.
export { clearFragment, fragmentValue, packText, shareLinkUrl, unpackText } from './utils/shareLink';
export { phoneTitle } from './utils/headerTitle';
export type { QRCodeProps } from './components/QRCode';
// Static QRCode (pulls the encoder into the importing chunk): import { QRCode } from './ui-kit/components/QRCode'
export * from './components/icons';

// hooks
export { useLocalStorage } from './hooks/useLocalStorage';
export type { UseLocalStorageOptions } from './hooks/useLocalStorage';
export { useBackedUpState } from './hooks/useBackedUpState';
export { FirstUseTip } from './components/FirstUseTip';
export type { FirstUseTipProps } from './components/FirstUseTip';
export { NextDailyCountdown } from './components/NextDailyCountdown';
export type { NextDailyCountdownProps } from './components/NextDailyCountdown';
export { firstUseSeen, markFirstUseSeen, resetFirstUseTips } from './utils/firstUse';
export { localDayKey, dayLabel, shiftDayKey, msUntilNextDay, formatUntil, recordDailyPlay, currentStreak, mergeStreaks, streakMilestone } from './utils/daily';
export type { DailyStreak } from './utils/daily';
export type { UseBackedUpStateOptions } from './hooks/useBackedUpState';
export { useMediaQuery, useIsPhone } from './hooks/useMediaQuery';
export { useLongPress } from './hooks/useLongPress';
export { useSwipeNav } from './hooks/useSwipeNav';
export type { SwipeNavOptions } from './hooks/useSwipeNav';
export type { LongPressOptions } from './hooks/useLongPress';
export { useReducedMotion, prefersReducedMotion, scrollBehavior, scrollToTop } from './hooks/useReducedMotion';
export { useOnline } from './hooks/useOnline';
export { useWakeLock } from './hooks/useWakeLock';
export { useLocalAi } from './hooks/useLocalAi';
export { useSettings } from './hooks/useSettings';
export { useInstallPrompt, promptInstall } from './hooks/useInstallPrompt';
export { useKeyShortcut } from './hooks/useKeyShortcut';
export { createKeyShortcut, isBackKey, isImeEnter } from './utils/keyShortcut';
export type { KeyShortcutOptions, ShortcutKey } from './utils/keyShortcut';
export type { InstallPromptState } from './hooks/useInstallPrompt';

// utils
export { cx } from './utils/cx';
export { HUB_URL, HUB_LABEL, PRIVACY_URL, TERMS_URL, COPYRIGHT } from './utils/constants';
export { getSettings, setSettings, DEFAULT_SETTINGS, SETTINGS_KEY } from './utils/settingsStore';
export type { MgSettings } from './utils/settingsStore';
export { showToast, dismissToast } from './utils/toastBus';
export type { ToastOptions, ToastTone } from './utils/toastBus';
export { enableHapticsSetting, haptic, haptics, hapticsSettingEnabled } from './utils/haptics';
export { shareOrCopy, copyToClipboard, tagShareUrl, tagShareText } from './utils/share';
export type { ShareData, ShareResult } from './utils/share';
export type { ScoreCardData, ScoreCardPlayer, ScoreCardStat, ScoreCardFormat } from './utils/scoreCard';
export { adaptiveSkill, aiSucceeds, skillToError, skillToDelay, createSkillTracker } from './utils/adaptiveAi';
export type { AdaptiveSkillInput, SkillTracker } from './utils/adaptiveAi';
export { fetchJson, FetchError } from './utils/fetchJson';
export type { FetchJsonOptions, FetchErrorKind } from './utils/fetchJson';
export { lazyWithRetry, importWithRetry, isChunkLoadError, reloadOnceForNewVersion } from './utils/lazyWithRetry';
export { registerServiceWorker } from './utils/serviceWorker';
export type { RegisterServiceWorkerOptions } from './utils/serviceWorker';
export { createLazySocket, IDLE_DISCONNECT_EVENT } from './utils/lazySocket';
export { createLinkCheck, LINK_PING_EVENT, type LinkCheckOptions } from './utils/liveLink';
export { watchRoomLink, phoneLinkNotice, ROOM_LINK_UP } from './utils/roomLink';
export type { RoomLink, RoomLinkSocket, RoomLinkOptions } from './utils/roomLink';
export { useRoomLink } from './hooks/useRoomLink';
export { createStateSender } from './utils/stateSender';
export type { StateSender } from './utils/stateSender';
export { busyRetryAfter, retryOnceWhenBusy } from './utils/busyRetry';
export type { BusyRetryOptions } from './utils/busyRetry';
export { createRoomRoute, routeCode, ROUTE_AUTH_KEY, type RoomRoute } from './utils/roomRoute';
// Rooms with no internet (docs/nearby-play.md): a room server on the host's device, phone-to-phone links, and one
// game socket that moves between the server and a device room.
export { LocalServer, LocalServerSocket, LocalClientSocket, loopbackPair, LOCAL_ROOM_PROTOCOL, KEEPALIVE_MS, DEAD_AFTER_MS, type Link, type LocalServerOptions, type LocalClientOptions } from './utils/localRoom';
export { nearbyAvailable, nearbyTransport, nativeNearbyTransport, devNearbyTransport, browseNearby, type NearbyTransport, type NearbyRoomOffer, type NearbyRoomSeen, type NearbyBrowse, type NearbyBrowseOptions } from './utils/nearby';
export { createRoomSocket, type RoomSocket, type RoomSocketLike, type RoomSocketMode } from './utils/roomTransport';
// Side effect: automated browsers tag their requests so AI routes answer with free fixtures.
export { isAutomatedBrowser, AI_TEST_HEADER } from './utils/testMode';
export type { LazySocketOptions } from './utils/lazySocket';
export { safeGet, safeSet, safeRemove, readJson, sameKind, onStoredKeyChange, keepUnreadable, takeUnreadable, UNREADABLE_SUFFIX } from './utils/storage';
export { parkGame, parkedGame, resumeParkedGame, dropParkedGame, PARKED_GAME_MAX_AGE, type ParkedGame } from './utils/parkedGame';
export { isNativeApp, nativePlatform, goToHub, NATIVE_UA_TOKEN, isTvDevice, applyTvClass, installDpadNav } from './utils/native';
export {
  nativeShell,
  hasNativeScanner,
  nativeScanQr,
  nativeScanQrResult,
  onAppShortcut,
  onNotificationOpen,
  pushAvailable,
  notificationPermission,
  getPushToken,
  requestPushToken,
  scheduleDailyReminder,
  cancelReminder,
  dailyRemindersAvailable,
  requestNotificationPermission,
  SHORTCUT_EVENT,
  NOTIFICATION_EVENT,
} from './utils/nativeShell';
export type { MGNativeShell, MGNativeShellNotifications, NativeScanResult, NativePermission, NativeDailyReminder, NotificationOpenDetail } from './utils/nativeShell';
export { parseJoinCode, roomJoinUrl, JOIN_NETWORK_HINT, JOIN_NEARBY_HINT, JOIN_OFFLINE_HINT } from './utils/joinCode';
export type { ParseJoinCodeOptions } from './utils/joinCode';
export { nameKey, sameName, capFirst, capTyped, displayRoomName, cleanPlayerName, fitLength, graphemes, truncateText, findByName, spacingSafe, roomCodeKey, makeRoomCode, ROOM_CODE_MAX, ROOM_WORDS_SHARED } from './utils/names';
export { useBackButton, handleBack as backButtonPress, topLayer, releaseBackEntry } from './hooks/useBackButton';
export type { BackButtonOptions } from './hooks/useBackButton';
export { useCapTyped } from './hooks/useCapTyped';
export { registerSeatPush, notifySeats, pushConsent, setPushConsent, PUSH_CONSENT_KEY, PUSH_ALLOWED_EVENT, PUSH_CONSENT_EVENT } from './utils/pushClient';
export type { PushConsent, PushSocketLike, RegisterSeatPushOptions, NotifySeatsInput, NotifyKind } from './utils/pushClient';
export { reportContent, REPORT_CONTENT_URL, REPORT_REASONS, REPORT_LIMITS } from './utils/reportContent';
export type { ReportContentInput, ReportReason } from './utils/reportContent';
export {
  aiFetchJson,
  isInsufficientCredits,
  openCreditsSheet,
  closeCreditsSheet,
  refreshCredits,
  buyCredits,
  creditsEnabled,
  creditsHeaders,
  enterOwnerCode,
  redeemPromoCode,
  createDeviceLinkCode,
  linkThisDevice,
  buyGiftCode,
  buyTip,
  listGiftCodes,
  createBackupCode,
  restoreFromBackupCode,
  activeCreditsProvider,
  registerWebCreditsProvider,
  AI_CREDIT_PACKS,
  AI_STARTER_CREDITS,
  INSUFFICIENT_CREDITS,
  AI_BUSY,
  AiBusyError,
  isAiBusyError,
  speculativeAiAllowed,
  speculativeAiAllowedAsync,
  aiCallAllowed,
  sparksUsedText,
  updateAppText,
  whenCreditsLoaded,
  newRequestId,
  REQUEST_ID_HEADER,
} from './utils/credits';
export { creditsPlatform, sheetParts, nativeSparksRuleItems, nativeSheetNote } from './utils/creditsSheetParts';
export type { CreditsPlatform, SheetParts } from './utils/creditsSheetParts';
export type { AiFetchJsonOptions, CreditsProvider, CreditsProviderEvents, CreditsState } from './utils/credits';
export type { GiftCode, PurchaseExtras } from './utils/credits';
export { playCreditsProvider, getAppUserId, nativeBridge } from './utils/creditsPlay';
export { webCreditsProvider, CREDITS_CHECKOUT_URL, CREDITS_CONFIRM_URL } from './utils/creditsWeb';
export type { NativeBridge, NativeBilling, NativeProduct, NativePurchase } from './utils/creditsPlay';
export { runLocalFirst, canRunLocally, localPrompt, localJson, parseLooseJson, prepareLocalAi, refreshLocalAi, getLocalAiInfo, subscribeLocalAi, localAiEnabled, enableLocalAiSetting, localAiSettingEnabled } from './utils/localAi';
export type { LocalAiInfo, LocalAiState, LocalAiEngine, LocalPromptOptions, RunLocalFirstOptions } from './utils/localAi';
export { createBackup, createKeyBackup, backupKeys, backupLabel } from './utils/backup';
export type { Backup, BackupOptions, BackupStatus, BackupKeySpec, BackupKeysOptions } from './utils/backup';
export { formatKey, normalizeKey, normalizeLinkCode } from './utils/backupProtocol';
export type { SyncRecord, BackupFile } from './utils/backupProtocol';

// Mojo: the play currency of every game. Sign Ɱ (U+2C6E) everywhere, on screen and in plain text.
export { Mojo, MojoSign, MojoText, withMojoMark } from './components/Mojo';
export { MOJO_NAME, MOJO_SYMBOL, MOJO_FONT_STACK, MOJO_LEGACY_SYMBOL, MOJO_RULE_LINE, formatMojo, mojoWords, mojoSpoken, withMojoSymbol, splitMojoSign, splitMojoAmounts, mojoRuleSection, type MojoFormatOptions, type MojoMarkWeight } from './utils/mojo';
export { RegionSwitch, useRegion } from './components/RegionSwitch';
export type { RegionSwitchProps } from './components/RegionSwitch';
export { REGION_OPTIONS, cleanRegion, isIndia, defaultRegion, loadRegion, saveRegion, regionPromptLine, regionTag, activeRegion, setActiveRegion } from './utils/region';
export type { Region } from './utils/region';
export { isAdultTheme, adultThemeRule, adultThemeSafety, ADULT_SAFETY_SETTINGS, ADULT_THEME_LABEL } from './utils/adultTheme';
