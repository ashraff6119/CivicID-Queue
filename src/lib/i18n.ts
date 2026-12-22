import type { LanguageCode, ServiceReason, TokenStatus, CounterStatus } from '../types/queue';

export interface LanguageOption {
  code: LanguageCode;
  label: string;
  nativeLabel: string;
  dir: 'ltr' | 'rtl';
  speechLang: string;
}

export const LANGUAGES: LanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English', dir: 'ltr', speechLang: 'en-US' },
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية', dir: 'rtl', speechLang: 'ar-SA' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español', dir: 'ltr', speechLang: 'es-ES' },
  { code: 'fr', label: 'French', nativeLabel: 'Français', dir: 'ltr', speechLang: 'fr-FR' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', dir: 'ltr', speechLang: 'hi-IN' },
];

export function getLanguageMeta(code: LanguageCode): LanguageOption {
  return LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];
}

export interface Translations {
  brandName: string;
  deptSubtitle: string;
  navCitizen: string;
  navCounters: string;
  navAgent: string;
  navDisplay: string;
  // Citizen portal
  heroTitle: string;
  heroBody: string;
  issuingLabel: string;
  infoLabel: string;
  openCounters: string;
  waitingNow: string;
  estWait: string;
  minutesShort: string;
  stepVerify: string;
  stepService: string;
  stepTicket: string;
  verifyTitle: string;
  verifySubtitle: string;
  methodMobile: string;
  methodEmail: string;
  mobilePlaceholder: string;
  emailPlaceholder: string;
  sendOtp: string;
  sendingOtp: string;
  otpSentTo: string;
  otpPreviewTitle: string;
  otpPreviewNote: string;
  enterOtpLabel: string;
  verifyOtp: string;
  verifyingOtp: string;
  resendOtp: string;
  changeContact: string;
  verifiedAs: string;
  chooseServiceTitle: string;
  chooseServiceSubtitle: string;
  citizenNameLabel: string;
  citizenNamePlaceholder: string;
  priorityToggleLabel: string;
  priorityToggleHint: string;
  getTokenBtn: string;
  creatingToken: string;
  yourToken: string;
  proceedToCounter: string;
  peopleAhead: string;
  youAreNext: string;
  ticketIssuedAt: string;
  showQrHint: string;
  soundAlertOn: string;
  soundAlertOff: string;
  releaseTicket: string;
  releaseRequested: string;
  takeAnotherToken: string;
  lookupExistingTitle: string;
  lookupExistingHint: string;
  continueWithGoogle: string;
  signingInGoogle: string;
  continueWithMicrosoft: string;
  signingInMicrosoft: string;
  microsoftSignInError: string;
  microsoftNotEnabled: string;
  orUseEmailOtp: string;
  googleSignInError: string;
  methodAuthenticator: string;
  authSetupTab: string;
  authExistingTab: string;
  authContactLabel: string;
  authContactPlaceholder: string;
  authStartSetup: string;
  authScanQrHint: string;
  authCopyKey: string;
  authKeyCopied: string;
  authEnterCodeLabel: string;
  authVerifyBtn: string;
  authMemoryNote: string;
  saveToDevice: string;
  savedToDevice: string;
  passDownloaded: string;
  savedTokensHeading: string;
  openSavedToken: string;
  printToken: string;
  oneTimeNotice: string;
  deviceWalkInLabel: string;
  // Reasons
  reasons: Record<ServiceReason, { title: string; subtitle: string; group: 'issuing' | 'info' }>;
  // Statuses
  tokenStatuses: Record<TokenStatus, string>;
  counterStatuses: Record<CounterStatus, string>;
  // Counters view
  countersTitle: string;
  countersSubtitle: string;
  issuingCountersHeading: string;
  infoDeskHeading: string;
  counterPrefix: string;
  infoDeskLabel: string;
  servingNow: string;
  idleReady: string;
  servedToday: string;
  agentLabel: string;
  noCountersSetup: string;
  initializePrompt: string;
  // Agent workstation
  agentSignInTitle: string;
  agentSignInBody: string;
  signInGoogle: string;
  signOut: string;
  agentProfileTitle: string;
  displayNameLabel: string;
  employeeIdLabel: string;
  selectCounterLabel: string;
  spokenLanguagesLabel: string;
  saveProfile: string;
  profileSaved: string;
  counterStatusLabel: string;
  btnOpen: string;
  btnBreak: string;
  btnClosed: string;
  currentTicketHeading: string;
  noCurrentTicket: string;
  callNextIssuing: string;
  callNextInfo: string;
  callNextBtn: string;
  recallBtn: string;
  startServingBtn: string;
  holdBtn: string;
  completeBtn: string;
  noShowBtn: string;
  transferToInfoBtn: string;
  transferToIssuingBtn: string;
  ticketNotesLabel: string;
  saveNotesBtn: string;
  queueWaitingTab: string;
  queueHoldTab: string;
  queueDoneTab: string;
  emptyQueueTitle: string;
  emptyQueueBody: string;
  callThisBtn: string;
  cancelFlagged: string;
  adminSetupHeading: string;
  initCountersBtn: string;
  deptNameLabel: string;
  branchLocationLabel: string;
  avgIssuingLabel: string;
  avgInfoLabel: string;
  bilingualAnnounceLabel: string;
  saveSettingsBtn: string;
  settingsSaved: string;
  // Display screen
  displayTitle: string;
  displaySubtitle: string;
  nowCalling: string;
  waitingCall: string;
  recentCalls: string;
  enableAudio: string;
  audioEnabled: string;
  testAudio: string;
  bilingualLabel: string;
  fullscreenEnter: string;
  fullscreenExit: string;
  queueSummaryIssuing: string;
  queueSummaryInfo: string;
  scanToTakeToken: string;
  priorityShort: string;
  // Generic
  loading: string;
  close: string;
  cancel: string;
  optional: string;
  recallCountLabel: string;
  errorGeneric: string;
  staffPortalLink: string;
  citizenAppLink: string;
  shareLinksHeading: string;
  copyLink: string;
  linkCopied: string;
  // Staff login & accounts
  staffSetupTitle: string;
  staffSetupSubtitle: string;
  staffLoginTitle: string;
  staffLoginSubtitle: string;
  staffUsernameLabel: string;
  staffPasswordLabel: string;
  staffCreateAdminBtn: string;
  staffSignInBtn: string;
  staffOrSso: string;
  staffAccountsHeading: string;
  staffAccountsSubtitle: string;
  addStaffUserBtn: string;
  staffRoleLabel: string;
  staffRoleAdmin: string;
  staffRoleAgent: string;
  connectFirebaseTitle: string;
  connectFirebaseBody: string;
  removeLabel: string;
  // Per-counter queue controls
  nextTokenBtn: string;
  skipBtn: string;
  passBtn: string;
  cancelTokenBtn: string;
  cancelBtnShort: string;
  allCountersControlsHeading: string;
  allCountersControlsSubtitle: string;
  nextWaitingLabel: string;
  connectToControlNotice: string;
  initCountersFirst: string;
  manageCounterBtn: string;
  passToQueueNotice: string;
  skippedToHoldNotice: string;
  cancelledNotice: string;
  viewOnlyLabel: string;
  adminAllCountersHint: string;
  setPasswordBtn: string;
  passwordNotSet: string;
  accountActive: string;
  adminOptionLabel: string;
  assignedToCounterLabel: string;
  passwordUpdatedNotice: string;
}

const EN: Translations = {
  brandName: 'CivicID Queue',
  deptSubtitle: 'Identity Card Department',
  navCitizen: 'Get Token',
  navCounters: 'Counters',
  navAgent: 'Counter Management',
  navDisplay: 'Lobby Screen',
  heroTitle: 'Identity card services, without the lobby wait.',
  heroBody: 'No sign-in needed. Pick your service to generate a one-time token with a QR code, save it to your device, and track your counter live.',
  issuingLabel: 'ID Issuing',
  infoLabel: 'Information',
  openCounters: 'Open Counters',
  waitingNow: 'Waiting',
  estWait: 'Est. Wait',
  minutesShort: 'min',
  stepVerify: '1. Verify',
  stepService: '2. Service',
  stepTicket: '3. Token',
  verifyTitle: 'Quick OTP verification',
  verifySubtitle: 'Register with your mobile number or email address to receive your digital ticket and live call updates.',
  methodMobile: 'Mobile Number',
  methodEmail: 'Email Address',
  mobilePlaceholder: '+1 555 019 4829',
  emailPlaceholder: 'name@example.com',
  sendOtp: 'Send verification code',
  sendingOtp: 'Sending code...',
  otpSentTo: 'Code sent to',
  otpPreviewTitle: 'Preview OTP delivery',
  otpPreviewNote: 'No SMS/email gateway credentials are configured in this preview. Use this verification code:',
  enterOtpLabel: 'Enter 6-digit code',
  verifyOtp: 'Verify & continue',
  verifyingOtp: 'Verifying...',
  resendOtp: 'Resend code',
  changeContact: 'Change contact',
  verifiedAs: 'Verified as',
  chooseServiceTitle: 'Select your service',
  chooseServiceSubtitle: 'Choose ID card issuance for Counters 1–6, or Information Desk for general help.',
  citizenNameLabel: 'First name or label',
  citizenNamePlaceholder: 'Optional display name',
  priorityToggleLabel: 'Priority assistance',
  priorityToggleHint: 'Seniors, expecting visitors, or accessibility support',
  getTokenBtn: 'Generate digital token',
  creatingToken: 'Issuing token...',
  yourToken: 'Your Digital Token',
  proceedToCounter: 'Please proceed to',
  peopleAhead: 'ahead in queue',
  youAreNext: 'You are next in line',
  ticketIssuedAt: 'Issued',
  showQrHint: 'Show this QR code when called at your counter.',
  soundAlertOn: 'Call alert sound on',
  soundAlertOff: 'Enable call alert',
  releaseTicket: 'Release ticket',
  releaseRequested: 'Release requested — agent notified',
  takeAnotherToken: 'Get another token',
  lookupExistingTitle: 'Already have a ticket?',
  lookupExistingHint: 'Verify the same mobile or email to reconnect to your active token.',
  continueWithGoogle: 'Continue with Gmail / Google',
  signingInGoogle: 'Opening Google sign-in...',
  continueWithMicrosoft: 'Continue with Microsoft',
  signingInMicrosoft: 'Opening Microsoft sign-in...',
  microsoftSignInError: 'Microsoft sign-in was cancelled or blocked. Please try again.',
  microsoftNotEnabled: 'Microsoft sign-in is not enabled yet. Turn it on in Firebase Console → Authentication → Sign-in method → Microsoft.',
  orUseEmailOtp: 'or verify with email code',
  googleSignInError: 'Google sign-in was cancelled or blocked. Please try again or use an email code.',
  methodAuthenticator: 'Authenticator',
  authSetupTab: 'First-time setup',
  authExistingTab: 'Already set up',
  authContactLabel: 'Email or mobile number',
  authContactPlaceholder: 'name@example.com or +1 555 019 4829',
  authStartSetup: 'Generate Authenticator QR',
  authScanQrHint: 'Scan with Google Authenticator or Microsoft Authenticator, then enter the 6-digit code.',
  authCopyKey: 'Copy setup key',
  authKeyCopied: 'Copied',
  authEnterCodeLabel: '6-digit Authenticator code',
  authVerifyBtn: 'Verify Authenticator code',
  authMemoryNote: 'Works with both Google Authenticator and Microsoft Authenticator.',
  saveToDevice: 'Save pass to device',
  savedToDevice: 'Saved on this device',
  passDownloaded: 'QR pass saved as PNG',
  savedTokensHeading: 'Saved on this device',
  openSavedToken: 'View',
  printToken: 'Print',
  oneTimeNotice: 'No sign-in required. Your one-time QR token is automatically saved to this device.',
  deviceWalkInLabel: 'One-time · Device',
  reasons: {
    new_id: { title: 'New ID Card', subtitle: 'First-time application & biometric capture', group: 'issuing' },
    renewal: { title: 'ID Card Renewal', subtitle: 'Renew an expiring or expired ID card', group: 'issuing' },
    replacement: { title: 'Lost or Damaged', subtitle: 'Replace a missing or worn ID card', group: 'issuing' },
    inquiry: { title: 'General Inquiry', subtitle: 'Rules, fees, or appointment questions', group: 'info' },
    status_check: { title: 'Application Status', subtitle: 'Check card printing or delivery progress', group: 'info' },
    documents: { title: 'Document Check', subtitle: 'Verify paperwork before joining issuing queue', group: 'info' },
  },
  tokenStatuses: {
    waiting: 'Waiting',
    called: 'Please proceed',
    serving: 'Serving now',
    hold: 'On hold',
    completed: 'Completed',
    noshow: 'Missed call',
    cancelled: 'Released',
  },
  counterStatuses: {
    open: 'Open',
    break: 'On break',
    closed: 'Closed',
  },
  countersTitle: 'Live Counter Board',
  countersSubtitle: 'Real-time status across all 6 ID card issuing counters and the Information Desk.',
  issuingCountersHeading: 'ID Card Issuing Counters (1–6)',
  infoDeskHeading: 'Information Desk',
  counterPrefix: 'Counter',
  infoDeskLabel: 'Information Desk',
  servingNow: 'Now serving',
  idleReady: 'Ready for next',
  servedToday: 'Served today',
  agentLabel: 'Officer',
  noCountersSetup: 'Counters are not initialized yet.',
  initializePrompt: 'An agent or admin can initialize all 7 counters from the Agent Desk.',
  agentSignInTitle: 'Customer Service Agent Desk',
  agentSignInBody: 'Sign in with your Google account to create your agent profile, claim one of the 6 issuing counters or the Information Desk, and manage the live ticket queue.',
  signInGoogle: 'Sign in with Google',
  signOut: 'Sign out',
  agentProfileTitle: 'Agent Profile & Counter Assignment',
  displayNameLabel: 'Agent full name',
  employeeIdLabel: 'Staff ID',
  selectCounterLabel: 'Assigned counter',
  spokenLanguagesLabel: 'Spoken languages',
  saveProfile: 'Save profile & claim counter',
  profileSaved: 'Profile saved',
  counterStatusLabel: 'Counter status',
  btnOpen: 'Open',
  btnBreak: 'Break',
  btnClosed: 'Closed',
  currentTicketHeading: 'Active Ticket',
  noCurrentTicket: 'No active ticket at this counter. Call the next waiting visitor when ready.',
  callNextIssuing: 'Call next issuing',
  callNextInfo: 'Call next info',
  callNextBtn: 'Call next token',
  recallBtn: 'Recall',
  startServingBtn: 'Start serving',
  holdBtn: 'Hold',
  completeBtn: 'Complete',
  noShowBtn: 'No-show',
  transferToInfoBtn: 'Send to Info',
  transferToIssuingBtn: 'Send to Issuing',
  ticketNotesLabel: 'Internal note',
  saveNotesBtn: 'Save note',
  queueWaitingTab: 'Waiting',
  queueHoldTab: 'On hold',
  queueDoneTab: 'Completed',
  emptyQueueTitle: 'Queue is clear',
  emptyQueueBody: 'New digital tokens will appear here automatically as citizens verify and register.',
  callThisBtn: 'Call',
  cancelFlagged: 'Visitor requested release',
  adminSetupHeading: 'Department Administration',
  initCountersBtn: 'Initialize 7 Counters',
  deptNameLabel: 'Department name',
  branchLocationLabel: 'Branch / Hall location',
  avgIssuingLabel: 'Avg. issuing time (min)',
  avgInfoLabel: 'Avg. info time (min)',
  bilingualAnnounceLabel: 'Announce in local language + English',
  saveSettingsBtn: 'Save settings',
  settingsSaved: 'Settings updated',
  displayTitle: 'Identity Card Department',
  displaySubtitle: 'Live Token Display',
  nowCalling: 'Now Calling',
  waitingCall: 'Ready for next token',
  recentCalls: 'Recent Calls',
  enableAudio: 'Enable audio announcements',
  audioEnabled: 'Audio on',
  testAudio: 'Test chime',
  bilingualLabel: 'Bilingual',
  fullscreenEnter: 'Fullscreen',
  fullscreenExit: 'Exit fullscreen',
  queueSummaryIssuing: 'Issuing waiting',
  queueSummaryInfo: 'Info waiting',
  scanToTakeToken: 'Take a token on your phone',
  priorityShort: 'Priority',
  loading: 'Loading live queue...',
  close: 'Close',
  cancel: 'Cancel',
  optional: 'optional',
  recallCountLabel: 'Recalls',
  errorGeneric: 'Something went wrong. Please try again.',
  staffPortalLink: 'Staff Portal',
  citizenAppLink: 'Citizen App',
  shareLinksHeading: 'Linked Web App URLs',
  copyLink: 'Copy link',
  linkCopied: 'Copied',
  staffSetupTitle: 'Initial Admin Setup',
  staffSetupSubtitle: 'No staff admin is configured yet. Create your administrator username and password to lock and open the Staff Portal.',
  staffLoginTitle: 'Staff Portal Sign In',
  staffLoginSubtitle: 'Authorized department staff only. Sign in to access Counters, Lobby Screen, and Counter Management.',
  staffUsernameLabel: 'Username',
  staffPasswordLabel: 'Password',
  staffCreateAdminBtn: 'Create admin & enter portal',
  staffSignInBtn: 'Sign in to Staff Portal',
  staffOrSso: 'or continue with staff SSO',
  staffAccountsHeading: 'Staff Login Accounts',
  staffAccountsSubtitle: 'Create or remove username logins for department agents and administrators.',
  addStaffUserBtn: 'Add staff account',
  staffRoleLabel: 'Role',
  staffRoleAdmin: 'Admin',
  staffRoleAgent: 'Agent',
  connectFirebaseTitle: 'Connect staff account to sync live queue controls',
  connectFirebaseBody: 'You are signed in to the Staff Portal. To claim a counter and update tickets in the shared database, link your verified Google or Microsoft staff account.',
  removeLabel: 'Remove',
  nextTokenBtn: 'Next Token',
  skipBtn: 'Skip',
  passBtn: 'Pass',
  cancelTokenBtn: 'Cancel Token',
  cancelBtnShort: 'Cancel',
  allCountersControlsHeading: 'Counter Queue Controls',
  allCountersControlsSubtitle: 'Operate any counter directly — call the next token, skip to hold, pass back to queue, or cancel.',
  nextWaitingLabel: 'Next waiting',
  connectToControlNotice: 'Connect your verified Google or Microsoft staff account above to save queue changes.',
  initCountersFirst: 'Counters are not initialized yet. Click Initialize 7 Counters to activate all queue controls.',
  manageCounterBtn: 'Manage',
  passToQueueNotice: 'passed back to waiting queue',
  skippedToHoldNotice: 'skipped to hold',
  cancelledNotice: 'cancelled',
  viewOnlyLabel: 'View only',
  adminAllCountersHint: 'Admin access — full control over all counters',
  setPasswordBtn: 'Set password',
  passwordNotSet: 'Password not set',
  accountActive: 'Active',
  adminOptionLabel: 'admin (All counters)',
  assignedToCounterLabel: 'Assigned counter',
  passwordUpdatedNotice: 'Password updated',
};

const AR: Translations = {
  brandName: 'CivicID Queue',
  deptSubtitle: 'إدارة بطاقة الهوية',
  navCitizen: 'حجز تذكرة',
  navCounters: 'النوافذ',
  navAgent: 'إدارة النوافذ',
  navDisplay: 'شاشة العرض',
  heroTitle: 'خدمات بطاقة الهوية دون انتظار في الصالة.',
  heroBody: 'دون الحاجة لتسجيل الدخول. اختر خدمتك لإصدار تذكرة لمرة واحدة مع رمز QR، احفظها على جهازك، وتابع نافذتك مباشرة.',
  issuingLabel: 'إصدار الهوية',
  infoLabel: 'الاستعلامات',
  openCounters: 'النوافذ المفتوحة',
  waitingNow: 'بالانتظار',
  estWait: 'الانتظار المقدر',
  minutesShort: 'دقيقة',
  stepVerify: '1. التحقق',
  stepService: '2. الخدمة',
  stepTicket: '3. التذكرة',
  verifyTitle: 'تحقق سريع برمز OTP',
  verifySubtitle: 'سجل برقم هاتفك المحمول أو بريدك الإلكتروني للحصول على تذكرتك الرقمية والتنبيهات المباشرة.',
  methodMobile: 'رقم الجوال',
  methodEmail: 'البريد الإلكتروني',
  mobilePlaceholder: '+971 50 123 4567',
  emailPlaceholder: 'name@example.com',
  sendOtp: 'إرسال رمز التحقق',
  sendingOtp: 'جاري الإرسال...',
  otpSentTo: 'تم إرسال الرمز إلى',
  otpPreviewTitle: 'رمز التحقق التجريبي',
  otpPreviewNote: 'لم يتم إعداد بوابة رسائل خارجية في وضع المعاينة. استخدم هذا الرمز:',
  enterOtpLabel: 'أدخل الرمز المكون من 6 أرقام',
  verifyOtp: 'تحقق وتابع',
  verifyingOtp: 'جاري التحقق...',
  resendOtp: 'إعادة الإرسال',
  changeContact: 'تغيير الوسيلة',
  verifiedAs: 'تم التحقق عبر',
  chooseServiceTitle: 'اختر نوع الخدمة',
  chooseServiceSubtitle: 'اختر إصدار البطاقة للنوافذ 1 إلى 6، أو مكتب الاستعلامات للمساعدة العامة.',
  citizenNameLabel: 'الاسم الأول',
  citizenNamePlaceholder: 'اسم اختياري للعرض',
  priorityToggleLabel: 'خدمة الأولوية',
  priorityToggleHint: 'كبار السن أو ذوو الإعاقة أو السيدات الحوامل',
  getTokenBtn: 'إصدار تذكرة رقمية',
  creatingToken: 'جاري إصدار التذكرة...',
  yourToken: 'تذكرتك الرقمية',
  proceedToCounter: 'يرجى التوجه إلى',
  peopleAhead: 'أشخاص قبلك',
  youAreNext: 'دورك التالي',
  ticketIssuedAt: 'صدرت في',
  showQrHint: 'أظهر رمز QR هذا عند استدعاء رقمك.',
  soundAlertOn: 'تنبيه النداء مفعل',
  soundAlertOff: 'تفعيل تنبيه الصوت',
  releaseTicket: 'إلغاء التذكرة',
  releaseRequested: 'تم إرسال طلب الإلغاء للموظف',
  takeAnotherToken: 'حجز تذكرة أخرى',
  lookupExistingTitle: 'لديك تذكرة بالفعل؟',
  lookupExistingHint: 'تحقق بنفس الرقم أو البريد لاستعادة تذكرتك النشطة.',
  continueWithGoogle: 'المتابعة باستخدام Gmail / Google',
  signingInGoogle: 'جاري فتح تسجيل الدخول...',
  continueWithMicrosoft: 'المتابعة باستخدام Microsoft',
  signingInMicrosoft: 'جاري فتح حساب Microsoft...',
  microsoftSignInError: 'تم إلغاء تسجيل الدخول عبر Microsoft. يرجى المحاولة مرة أخرى.',
  microsoftNotEnabled: 'لم يتم تفعيل تسجيل الدخول عبر Microsoft بعد في Firebase Console → Authentication → Sign-in method.',
  orUseEmailOtp: 'أو التحقق برمز البريد الإلكتروني',
  googleSignInError: 'تم إلغاء تسجيل الدخول عبر Google. حاول مرة أخرى أو استخدم رمز البريد.',
  methodAuthenticator: 'تطبيق المصادقة',
  authSetupTab: 'إعداد أول مرة',
  authExistingTab: 'مُفعّل مسبقاً',
  authContactLabel: 'البريد الإلكتروني أو رقم الجوال',
  authContactPlaceholder: 'name@example.com أو +971 50 123 4567',
  authStartSetup: 'إنشاء رمز QR للمصادقة',
  authScanQrHint: 'امسح الرمز عبر Google Authenticator أو Microsoft Authenticator ثم أدخل الرمز المكون من 6 أرقام.',
  authCopyKey: 'نسخ المفتاح',
  authKeyCopied: 'تم النسخ',
  authEnterCodeLabel: 'رمز تطبيق المصادقة (6 أرقام)',
  authVerifyBtn: 'تحقق من رمز المصادقة',
  authMemoryNote: 'يعمل مع Google Authenticator و Microsoft Authenticator.',
  saveToDevice: 'حفظ التذكرة على الجهاز',
  savedToDevice: 'محفوظة على هذا الجهاز',
  passDownloaded: 'تم حفظ بطاقة QR كصورة PNG',
  savedTokensHeading: 'التذاكر المحفوظة على هذا الجهاز',
  openSavedToken: 'عرض',
  printToken: 'طباعة',
  oneTimeNotice: 'لا حاجة لتسجيل الدخول. يتم حفظ تذكرة QR تلقائياً على جهازك.',
  deviceWalkInLabel: 'مرة واحدة · الجهاز',
  reasons: {
    new_id: { title: 'بطاقة هوية جديدة', subtitle: 'إصدار لأول مرة وأخذ البصمات', group: 'issuing' },
    renewal: { title: 'تجديد البطاقة', subtitle: 'تجديد بطاقة قاربت على الانتهاء أو منتهية', group: 'issuing' },
    replacement: { title: 'بدل فاقد أو تالف', subtitle: 'استبدال بطاقة مفقودة أو متضررة', group: 'issuing' },
    inquiry: { title: 'استعلام عام', subtitle: 'الرسوم والشروط والمواعيد', group: 'info' },
    status_check: { title: 'حالة الطلب', subtitle: 'متابعة الطباعة أو التسليم', group: 'info' },
    documents: { title: 'تدقيق المستندات', subtitle: 'مراجعة الأوراق قبل الإصدار', group: 'info' },
  },
  tokenStatuses: {
    waiting: 'بالانتظار',
    called: 'يرجى التوجه',
    serving: 'قيد الخدمة',
    hold: 'معلق',
    completed: 'مكتمل',
    noshow: 'لم يحضر',
    cancelled: 'ملغي',
  },
  counterStatuses: {
    open: 'مفتوح',
    break: 'استراحة',
    closed: 'مغلق',
  },
  countersTitle: 'حالة النوافذ المباشرة',
  countersSubtitle: 'متابعة فورية لجميع نوافذ إصدار الهوية الست ومكتب الاستعلامات.',
  issuingCountersHeading: 'نوافذ إصدار الهوية (1–6)',
  infoDeskHeading: 'مكتب الاستعلامات',
  counterPrefix: 'نافذة',
  infoDeskLabel: 'مكتب الاستعلامات',
  servingNow: 'يخدم الآن',
  idleReady: 'جاهز للتالي',
  servedToday: 'أنجز اليوم',
  agentLabel: 'الموظف',
  noCountersSetup: 'لم يتم تهيئة النوافذ بعد.',
  initializePrompt: 'يمكن للموظف أو المسؤول تهيئة النوافذ السبع من مكتب الموظف.',
  agentSignInTitle: 'منصة موظفي خدمة العملاء',
  agentSignInBody: 'سجل الدخول بحساب Google لإنشاء ملفك الشخصي، وتحديد رقم النافذة، وإدارة قائمة الانتظار.',
  signInGoogle: 'تسجيل الدخول بـ Google',
  signOut: 'تسجيل الخروج',
  agentProfileTitle: 'ملف الموظف وتخصيص النافذة',
  displayNameLabel: 'الاسم الكامل للموظف',
  employeeIdLabel: 'الرقم الوظيفي',
  selectCounterLabel: 'النافذة المخصصة',
  spokenLanguagesLabel: 'اللغات المتاحة',
  saveProfile: 'حفظ الملف واستلام النافذة',
  profileSaved: 'تم حفظ الملف',
  counterStatusLabel: 'حالة النافذة',
  btnOpen: 'مفتوح',
  btnBreak: 'استراحة',
  btnClosed: 'مغلق',
  currentTicketHeading: 'التذكرة النشطة',
  noCurrentTicket: 'لا توجد تذكرة نشطة حالياً. استدعِ الزائر التالي عند الجاهزية.',
  callNextIssuing: 'نداء إصدار تالي',
  callNextInfo: 'نداء استعلام تالي',
  callNextBtn: 'نداء التذكرة التالية',
  recallBtn: 'إعادة النداء',
  startServingBtn: 'بدء الخدمة',
  holdBtn: 'تعليق',
  completeBtn: 'إتمام',
  noShowBtn: 'عدم حضور',
  transferToInfoBtn: 'تحويل للاستعلامات',
  transferToIssuingBtn: 'تحويل للإصدار',
  ticketNotesLabel: 'ملاحظة داخلية',
  saveNotesBtn: 'حفظ الملاحظة',
  queueWaitingTab: 'الانتظار',
  queueHoldTab: 'المعلقة',
  queueDoneTab: 'المكتملة',
  emptyQueueTitle: 'قائمة الانتظار فارغة',
  emptyQueueBody: 'ستظهر التذاكر الرقمية الجديدة هنا تلقائياً عند تسجيل المراجعين.',
  callThisBtn: 'نداء',
  cancelFlagged: 'طلب المراجع الإلغاء',
  adminSetupHeading: 'إدارة القسم',
  initCountersBtn: 'تهيئة النوافذ السبع',
  deptNameLabel: 'اسم القسم',
  branchLocationLabel: 'الفرع / الصالة',
  avgIssuingLabel: 'متوسط الإصدار (دقيقة)',
  avgInfoLabel: 'متوسط الاستعلام (دقيقة)',
  bilingualAnnounceLabel: 'النداء باللغة المحلية والإنجليزية',
  saveSettingsBtn: 'حفظ الإعدادات',
  settingsSaved: 'تم تحديث الإعدادات',
  displayTitle: 'إدارة بطاقة الهوية',
  displaySubtitle: 'شاشة عرض الأرقام المباشرة',
  nowCalling: 'الرقم الحالي',
  waitingCall: 'جاهز للنداء التالي',
  recentCalls: 'أحدث النداءات',
  enableAudio: 'تفعيل النداء الصوتي',
  audioEnabled: 'الصوت مفعل',
  testAudio: 'اختبار الجرس',
  bilingualLabel: 'ثنائي اللغة',
  fullscreenEnter: 'ملء الشاشة',
  fullscreenExit: 'إنهاء ملء الشاشة',
  queueSummaryIssuing: 'انتظار الإصدار',
  queueSummaryInfo: 'انتظار الاستعلام',
  scanToTakeToken: 'احجز تذكرتك عبر الهاتف',
  priorityShort: 'أولوية',
  loading: 'جاري تحميل البيانات...',
  close: 'إغلاق',
  cancel: 'إلغاء',
  optional: 'اختياري',
  recallCountLabel: 'مرات النداء',
  errorGeneric: 'حدث خطأ ما. يرجى المحاولة مرة أخرى.',
  staffPortalLink: 'بوابة الموظفين',
  citizenAppLink: 'تطبيق المراجعين',
  shareLinksHeading: 'روابط التطبيقات المرتبطة',
  copyLink: 'نسخ الرابط',
  linkCopied: 'تم النسخ',
  staffSetupTitle: 'إعداد حساب المدير الأول',
  staffSetupSubtitle: 'لم يتم إعداد حساب مدير بعد. أنشئ اسم المستخدم وكلمة المرور لفتح بوابة الموظفين وتأمينها.',
  staffLoginTitle: 'تسجيل دخول الموظفين',
  staffLoginSubtitle: 'للموظفين المصرح لهم فقط. سجل الدخول للوصول إلى النوافذ وشاشة العرض وإدارة النوافذ.',
  staffUsernameLabel: 'اسم المستخدم',
  staffPasswordLabel: 'كلمة المرور',
  staffCreateAdminBtn: 'إنشاء المدير والدخول',
  staffSignInBtn: 'الدخول إلى بوابة الموظفين',
  staffOrSso: 'أو المتابعة بحساب الموظف',
  staffAccountsHeading: 'حسابات دخول الموظفين',
  staffAccountsSubtitle: 'إنشاء أو إزالة حسابات الدخول للموظفين والمديرين.',
  addStaffUserBtn: 'إضافة حساب موظف',
  staffRoleLabel: 'الصلاحية',
  staffRoleAdmin: 'مدير',
  staffRoleAgent: 'موظف',
  connectFirebaseTitle: 'اربط حساب Google أو Microsoft لمزامنة عمليات الانتظار',
  connectFirebaseBody: 'أنت مسجل الدخول في بوابة الموظفين. لتحديد نافذة وإدارة التذاكر مباشرة في قاعدة البيانات، اربط حسابك الموثق.',
  removeLabel: 'إزالة',
  nextTokenBtn: 'التذكرة التالية',
  skipBtn: 'تخطي',
  passBtn: 'تمرير',
  cancelTokenBtn: 'إلغاء التذكرة',
  cancelBtnShort: 'إلغاء',
  allCountersControlsHeading: 'أدوات التحكم بالنوافذ',
  allCountersControlsSubtitle: 'تحكم بكل نافذة مباشرة: نداء التالي، تخطي للتعليق، تمرير لقائمة الانتظار، أو إلغاء.',
  nextWaitingLabel: 'التالي بالانتظار',
  connectToControlNotice: 'اربط حساب Google أو Microsoft الموثق أعلاه لحفظ التغييرات المباشرة.',
  initCountersFirst: 'لم تتم تهيئة النوافذ بعد. اضغط تهيئة النوافذ السبع لتفعيل التحكم.',
  manageCounterBtn: 'إدارة',
  passToQueueNotice: 'أُعيدت إلى قائمة الانتظار',
  skippedToHoldNotice: 'تم تخطيها للتعليق',
  cancelledNotice: 'تم إلغاؤها',
  viewOnlyLabel: 'للعرض فقط',
  adminAllCountersHint: 'صلاحية المدير — تحكم كامل بجميع النوافذ',
  setPasswordBtn: 'تعيين كلمة المرور',
  passwordNotSet: 'غير مُعد',
  accountActive: 'مفعّل',
  adminOptionLabel: 'admin (جميع النوافذ)',
  assignedToCounterLabel: 'النافذة المخصصة',
  passwordUpdatedNotice: 'تم تحديث كلمة المرور',
};

const ES: Translations = {
  ...EN,
  continueWithGoogle: 'Continuar con Gmail / Google',
  signingInGoogle: 'Abriendo Google...',
  continueWithMicrosoft: 'Continuar con Microsoft',
  signingInMicrosoft: 'Abriendo Microsoft...',
  microsoftSignInError: 'Se canceló el inicio con Microsoft. Intenta de nuevo.',
  microsoftNotEnabled: 'Microsoft no está habilitado todavía en Firebase Console → Authentication → Sign-in method.',
  orUseEmailOtp: 'o verifica con código por correo',
  googleSignInError: 'Se canceló el inicio con Google. Intenta de nuevo o usa un código.',
  methodAuthenticator: 'Autenticador',
  authSetupTab: 'Primera vez',
  authExistingTab: 'Ya configurado',
  authContactLabel: 'Correo o número móvil',
  authContactPlaceholder: 'name@example.com o +1 555 019 4829',
  authStartSetup: 'Generar QR de autenticación',
  authScanQrHint: 'Escanea con Google Authenticator o Microsoft Authenticator e ingresa el código de 6 dígitos.',
  authCopyKey: 'Copiar clave',
  authKeyCopied: 'Copiado',
  authEnterCodeLabel: 'Código de 6 dígitos',
  authVerifyBtn: 'Verificar código',
  authMemoryNote: 'Compatible con Google Authenticator y Microsoft Authenticator.',
  deptSubtitle: 'Departamento de Cédula e Identidad',
  navCitizen: 'Pedir turno',
  navCounters: 'Ventanillas',
  navAgent: 'Gestión',
  navDisplay: 'Pantalla',
  heroTitle: 'Trámites de identidad sin esperas en sala.',
  heroBody: 'Sin iniciar sesión. Elige tu trámite para generar un turno único con código QR, guárdalo en tu dispositivo y síguelo en vivo.',
  saveToDevice: 'Guardar en el dispositivo',
  savedToDevice: 'Guardado en este dispositivo',
  passDownloaded: 'Pase QR guardado como PNG',
  savedTokensHeading: 'Guardados en este dispositivo',
  openSavedToken: 'Ver',
  printToken: 'Imprimir',
  oneTimeNotice: 'No requiere inicio de sesión. Tu turno único con QR se guarda automáticamente en este dispositivo.',
  deviceWalkInLabel: 'Único · Dispositivo',
  staffPortalLink: 'Portal de Personal',
  citizenAppLink: 'App Ciudadana',
  shareLinksHeading: 'Enlaces de las apps',
  copyLink: 'Copiar enlace',
  linkCopied: 'Copiado',
  staffSetupTitle: 'Configuración inicial de administrador',
  staffSetupSubtitle: 'Aún no hay un administrador configurado. Crea tu usuario y contraseña para abrir el portal de personal.',
  staffLoginTitle: 'Acceso del Personal',
  staffLoginSubtitle: 'Solo personal autorizado. Inicia sesión para ver Ventanillas, Pantalla y Gestión.',
  staffUsernameLabel: 'Usuario',
  staffPasswordLabel: 'Contraseña',
  staffCreateAdminBtn: 'Crear administrador y entrar',
  staffSignInBtn: 'Entrar al Portal',
  staffOrSso: 'o continúa con SSO',
  staffAccountsHeading: 'Cuentas de Personal',
  staffAccountsSubtitle: 'Crea o elimina usuarios para agentes y administradores.',
  addStaffUserBtn: 'Agregar cuenta',
  staffRoleLabel: 'Rol',
  staffRoleAdmin: 'Admin',
  staffRoleAgent: 'Agente',
  connectFirebaseTitle: 'Conecta tu cuenta para sincronizar los controles en vivo',
  connectFirebaseBody: 'Ya iniciaste sesión en el portal. Vincula tu cuenta verificada de Google o Microsoft para reclamar ventanillas y actualizar turnos.',
  removeLabel: 'Eliminar',
  nextTokenBtn: 'Siguiente',
  skipBtn: 'Saltar',
  passBtn: 'Pasar',
  cancelTokenBtn: 'Cancelar turno',
  cancelBtnShort: 'Cancelar',
  allCountersControlsHeading: 'Controles de Fila por Ventanilla',
  allCountersControlsSubtitle: 'Gestiona cada ventanilla: llamar siguiente, saltar a pausa, pasar a la fila o cancelar.',
  nextWaitingLabel: 'Siguiente en espera',
  connectToControlNotice: 'Conecta tu cuenta verificada de Google o Microsoft arriba para guardar los cambios.',
  initCountersFirst: 'Inicializa las 7 ventanillas para activar los controles.',
  manageCounterBtn: 'Gestionar',
  passToQueueNotice: 'devuelto a la fila',
  skippedToHoldNotice: 'saltado a pausa',
  cancelledNotice: 'cancelado',
  viewOnlyLabel: 'Solo lectura',
  adminAllCountersHint: 'Acceso admin — control total de todas las ventanillas',
  setPasswordBtn: 'Guardar clave',
  passwordNotSet: 'Sin clave',
  accountActive: 'Activo',
  adminOptionLabel: 'admin (Todas las ventanillas)',
  assignedToCounterLabel: 'Ventanilla asignada',
  passwordUpdatedNotice: 'Clave actualizada',
  issuingLabel: 'Emisión ID',
  infoLabel: 'Información',
  openCounters: 'Abiertas',
  waitingNow: 'En espera',
  estWait: 'Espera est.',
  minutesShort: 'min',
  stepVerify: '1. Verificar',
  stepService: '2. Servicio',
  stepTicket: '3. Turno',
  verifyTitle: 'Verificación rápida OTP',
  verifySubtitle: 'Regístrate con tu número móvil o correo para recibir tu turno digital en tiempo real.',
  methodMobile: 'Número móvil',
  methodEmail: 'Correo electrónico',
  sendOtp: 'Enviar código',
  sendingOtp: 'Enviando...',
  otpSentTo: 'Código enviado a',
  otpPreviewTitle: 'Código OTP de vista previa',
  otpPreviewNote: 'No hay proveedor SMS/correo configurado. Usa este código:',
  enterOtpLabel: 'Ingresa el código de 6 dígitos',
  verifyOtp: 'Verificar y continuar',
  verifyingOtp: 'Verificando...',
  resendOtp: 'Reenviar código',
  changeContact: 'Cambiar contacto',
  verifiedAs: 'Verificado como',
  chooseServiceTitle: 'Elige tu servicio',
  chooseServiceSubtitle: 'Selecciona emisión de ID para Ventanillas 1–6, o Información para consultas.',
  citizenNameLabel: 'Nombre',
  citizenNamePlaceholder: 'Nombre opcional',
  priorityToggleLabel: 'Atención prioritaria',
  priorityToggleHint: 'Adultos mayores, embarazadas o accesibilidad',
  getTokenBtn: 'Generar turno digital',
  creatingToken: 'Generando...',
  yourToken: 'Tu Turno Digital',
  proceedToCounter: 'Dirígete a',
  peopleAhead: 'delante en fila',
  youAreNext: 'Eres el siguiente',
  ticketIssuedAt: 'Emitido',
  showQrHint: 'Muestra este QR cuando llamen tu número.',
  releaseTicket: 'Liberar turno',
  releaseRequested: 'Solicitud enviada al agente',
  takeAnotherToken: 'Pedir otro turno',
  reasons: {
    new_id: { title: 'Nueva tarjeta ID', subtitle: 'Primera solicitud y biometría', group: 'issuing' },
    renewal: { title: 'Renovación', subtitle: 'Renovar tarjeta próxima a vencer', group: 'issuing' },
    replacement: { title: 'Pérdida o daño', subtitle: 'Reponer tarjeta extraviada o dañada', group: 'issuing' },
    inquiry: { title: 'Consulta general', subtitle: 'Requisitos, costos y horarios', group: 'info' },
    status_check: { title: 'Estado de trámite', subtitle: 'Verificar impresión o entrega', group: 'info' },
    documents: { title: 'Revisión documental', subtitle: 'Confirmar documentos requeridos', group: 'info' },
  },
  tokenStatuses: {
    waiting: 'En espera',
    called: 'Pase ahora',
    serving: 'Atendiendo',
    hold: 'En pausa',
    completed: 'Completado',
    noshow: 'Ausente',
    cancelled: 'Liberado',
  },
  counterStatuses: { open: 'Abierta', break: 'Pausa', closed: 'Cerrada' },
  countersTitle: 'Estado de Ventanillas',
  countersSubtitle: 'Actualización en vivo de las 6 ventanillas de emisión y el mostrador de información.',
  issuingCountersHeading: 'Ventanillas de Emisión (1–6)',
  infoDeskHeading: 'Mostrador de Información',
  counterPrefix: 'Ventanilla',
  infoDeskLabel: 'Información',
  servingNow: 'Atendiendo',
  idleReady: 'Disponible',
  servedToday: 'Atendidos hoy',
  agentLabel: 'Agente',
  displayTitle: 'Departamento de Identidad',
  displaySubtitle: 'Pantalla de Turnos',
  nowCalling: 'Llamando ahora',
  recentCalls: 'Últimos llamados',
  enableAudio: 'Activar anuncios de audio',
  audioEnabled: 'Audio activo',
  testAudio: 'Probar timbre',
  queueSummaryIssuing: 'Emisión en espera',
  queueSummaryInfo: 'Info en espera',
  scanToTakeToken: 'Toma un turno en tu móvil',
  priorityShort: 'Prioridad',
  callNextBtn: 'Llamar siguiente',
  recallBtn: 'Rellamar',
  startServingBtn: 'Iniciar atención',
  holdBtn: 'Pausar',
  completeBtn: 'Completar',
  noShowBtn: 'Ausente',
};

const FR: Translations = {
  ...EN,
  continueWithGoogle: 'Continuer avec Gmail / Google',
  signingInGoogle: 'Connexion Google...',
  continueWithMicrosoft: 'Continuer avec Microsoft',
  signingInMicrosoft: 'Connexion Microsoft...',
  microsoftSignInError: 'La connexion Microsoft a été annulée. Réessayez.',
  microsoftNotEnabled: 'Microsoft n’est pas encore activé dans Firebase Console → Authentication → Sign-in method.',
  orUseEmailOtp: 'ou vérifier avec un code e-mail',
  googleSignInError: 'La connexion Google a été annulée. Réessayez ou utilisez un code.',
  methodAuthenticator: 'Authentificateur',
  authSetupTab: 'Configuration',
  authExistingTab: 'Déjà configuré',
  authContactLabel: 'E-mail ou mobile',
  authContactPlaceholder: 'name@example.com ou +33 6 12 34 56 78',
  authStartSetup: 'Générer le QR',
  authScanQrHint: 'Scannez avec Google Authenticator ou Microsoft Authenticator puis saisissez le code à 6 chiffres.',
  authCopyKey: 'Copier la clé',
  authKeyCopied: 'Copié',
  authEnterCodeLabel: 'Code à 6 chiffres',
  authVerifyBtn: 'Vérifier le code',
  authMemoryNote: 'Compatible avec Google Authenticator et Microsoft Authenticator.',
  deptSubtitle: 'Service des Cartes d’Identité',
  navCitizen: 'Prendre un ticket',
  navCounters: 'Guichets',
  navAgent: 'Gestion',
  navDisplay: 'Écran',
  heroTitle: 'Votre carte d’identité, sans attendre dans le hall.',
  heroBody: 'Sans connexion. Choisissez votre service pour obtenir un ticket unique avec QR code, enregistrez-le et suivez votre guichet en direct.',
  saveToDevice: 'Enregistrer sur l’appareil',
  savedToDevice: 'Enregistré sur cet appareil',
  passDownloaded: 'Ticket QR enregistré en PNG',
  savedTokensHeading: 'Enregistrés sur cet appareil',
  openSavedToken: 'Voir',
  printToken: 'Imprimer',
  oneTimeNotice: 'Aucune connexion requise. Votre ticket QR unique est enregistré automatiquement sur cet appareil.',
  deviceWalkInLabel: 'Unique · Appareil',
  staffPortalLink: 'Portail Personnel',
  citizenAppLink: 'App Citoyens',
  shareLinksHeading: 'Liens des applications',
  copyLink: 'Copier le lien',
  linkCopied: 'Copié',
  staffSetupTitle: 'Configuration initiale administrateur',
  staffSetupSubtitle: 'Aucun administrateur configuré. Créez vos identifiants pour ouvrir le portail personnel.',
  staffLoginTitle: 'Connexion du Personnel',
  staffLoginSubtitle: 'Réservé au personnel autorisé. Connectez-vous pour accéder aux Guichets, à l’Écran et à la Gestion.',
  staffUsernameLabel: 'Identifiant',
  staffPasswordLabel: 'Mot de passe',
  staffCreateAdminBtn: 'Créer et ouvrir le portail',
  staffSignInBtn: 'Se connecter',
  staffOrSso: 'ou continuer avec SSO',
  staffAccountsHeading: 'Comptes du Personnel',
  staffAccountsSubtitle: 'Ajoutez ou supprimez les comptes agents et administrateurs.',
  addStaffUserBtn: 'Ajouter un compte',
  staffRoleLabel: 'Rôle',
  staffRoleAdmin: 'Admin',
  staffRoleAgent: 'Agent',
  connectFirebaseTitle: 'Connectez votre compte pour synchroniser la file en direct',
  connectFirebaseBody: 'Liez votre compte Google ou Microsoft vérifié pour gérer les guichets et les tickets dans la base partagée.',
  removeLabel: 'Supprimer',
  nextTokenBtn: 'Suivant',
  skipBtn: 'Passer',
  passBtn: 'Remettre',
  cancelTokenBtn: 'Annuler ticket',
  cancelBtnShort: 'Annuler',
  allCountersControlsHeading: 'Contrôles par Guichet',
  allCountersControlsSubtitle: 'Gérez chaque guichet : appeler suivant, mettre en attente, remettre en file ou annuler.',
  nextWaitingLabel: 'Prochain en attente',
  connectToControlNotice: 'Connectez votre compte Google ou Microsoft vérifié ci-dessus pour enregistrer les actions.',
  initCountersFirst: 'Initialisez les 7 guichets pour activer les contrôles.',
  manageCounterBtn: 'Gérer',
  passToQueueNotice: 'remis dans la file',
  skippedToHoldNotice: 'mis en pause',
  cancelledNotice: 'annulé',
  viewOnlyLabel: 'Lecture seule',
  adminAllCountersHint: 'Accès admin — contrôle complet de tous les guichets',
  setPasswordBtn: 'Définir le mot de passe',
  passwordNotSet: 'Non défini',
  accountActive: 'Actif',
  adminOptionLabel: 'admin (Tous les guichets)',
  assignedToCounterLabel: 'Guichet attribué',
  passwordUpdatedNotice: 'Mot de passe mis à jour',
  issuingLabel: 'Délivrance',
  infoLabel: 'Information',
  openCounters: 'Guichets ouverts',
  waitingNow: 'En attente',
  estWait: 'Attente est.',
  minutesShort: 'min',
  stepVerify: '1. Vérifier',
  stepService: '2. Service',
  stepTicket: '3. Ticket',
  verifyTitle: 'Vérification rapide par OTP',
  verifySubtitle: 'Inscrivez-vous avec votre mobile ou e-mail pour recevoir votre ticket numérique en direct.',
  methodMobile: 'Numéro mobile',
  methodEmail: 'Adresse e-mail',
  sendOtp: 'Envoyer le code',
  sendingOtp: 'Envoi...',
  otpSentTo: 'Code envoyé à',
  otpPreviewTitle: 'Code OTP d’aperçu',
  otpPreviewNote: 'Aucune passerelle SMS/e-mail configurée. Utilisez ce code :',
  enterOtpLabel: 'Saisissez le code à 6 chiffres',
  verifyOtp: 'Vérifier et continuer',
  verifyingOtp: 'Vérification...',
  resendOtp: 'Renvoyer',
  changeContact: 'Modifier',
  verifiedAs: 'Vérifié via',
  chooseServiceTitle: 'Choisissez votre service',
  chooseServiceSubtitle: 'Sélectionnez délivrance pour les Guichets 1–6, ou Information pour une demande.',
  citizenNameLabel: 'Prénom',
  citizenNamePlaceholder: 'Nom facultatif',
  priorityToggleLabel: 'Assistance prioritaire',
  priorityToggleHint: 'Seniors, femmes enceintes ou accessibilité',
  getTokenBtn: 'Générer mon ticket',
  creatingToken: 'Création...',
  yourToken: 'Votre Ticket Numérique',
  proceedToCounter: 'Veuillez vous présenter au',
  peopleAhead: 'devant vous',
  youAreNext: 'Vous êtes le prochain',
  releaseTicket: 'Libérer le ticket',
  releaseRequested: 'Demande envoyée à l’agent',
  takeAnotherToken: 'Nouveau ticket',
  reasons: {
    new_id: { title: 'Nouvelle carte', subtitle: 'Première demande et biométrie', group: 'issuing' },
    renewal: { title: 'Renouvellement', subtitle: 'Renouveler une carte expirée', group: 'issuing' },
    replacement: { title: 'Perte ou détérioration', subtitle: 'Remplacer une carte perdue', group: 'issuing' },
    inquiry: { title: 'Renseignement', subtitle: 'Tarifs, règles et horaires', group: 'info' },
    status_check: { title: 'Suivi de dossier', subtitle: 'Vérifier l’impression ou le retrait', group: 'info' },
    documents: { title: 'Vérification pièces', subtitle: 'Contrôler les documents requis', group: 'info' },
  },
  tokenStatuses: {
    waiting: 'En attente',
    called: 'Présentez-vous',
    serving: 'En cours',
    hold: 'En pause',
    completed: 'Terminé',
    noshow: 'Absent',
    cancelled: 'Libéré',
  },
  counterStatuses: { open: 'Ouvert', break: 'Pause', closed: 'Fermé' },
  countersTitle: 'État des Guichets',
  countersSubtitle: 'Suivi en direct des 6 guichets de délivrance et du bureau d’information.',
  issuingCountersHeading: 'Guichets de Délivrance (1–6)',
  infoDeskHeading: 'Bureau d’Information',
  counterPrefix: 'Guichet',
  infoDeskLabel: 'Information',
  servingNow: 'En service',
  idleReady: 'Prêt',
  servedToday: 'Traités aujourd’hui',
  agentLabel: 'Agent',
  displayTitle: 'Service des Cartes d’Identité',
  displaySubtitle: 'Affichage des Tickets',
  nowCalling: 'Numéro appelé',
  recentCalls: 'Appels récents',
  enableAudio: 'Activer les annonces audio',
  audioEnabled: 'Audio actif',
  testAudio: 'Tester le carillon',
  queueSummaryIssuing: 'Délivrance en attente',
  queueSummaryInfo: 'Info en attente',
  scanToTakeToken: 'Prenez un ticket sur mobile',
  priorityShort: 'Priorité',
  callNextBtn: 'Appeler suivant',
  recallBtn: 'Rappeler',
  startServingBtn: 'Démarrer',
  holdBtn: 'Pause',
  completeBtn: 'Terminer',
  noShowBtn: 'Absent',
};

const HI: Translations = {
  ...EN,
  continueWithGoogle: 'Gmail / Google से जारी रखें',
  signingInGoogle: 'Google साइन-इन खुल रहा है...',
  continueWithMicrosoft: 'Microsoft से जारी रखें',
  signingInMicrosoft: 'Microsoft साइन-इन खुल रहा है...',
  microsoftSignInError: 'Microsoft साइन-इन रद्द हो गया। कृपया पुनः प्रयास करें।',
  microsoftNotEnabled: 'Microsoft साइन-इन अभी Firebase Console → Authentication → Sign-in method में चालू नहीं है।',
  orUseEmailOtp: 'या ईमेल कोड से सत्यापित करें',
  googleSignInError: 'Google साइन-इन रद्द कर दिया गया। पुनः प्रयास करें या ईमेल कोड का उपयोग करें।',
  methodAuthenticator: 'ऑथेंटिकेटर',
  authSetupTab: 'पहली बार सेटअप',
  authExistingTab: 'पहले से सेट है',
  authContactLabel: 'ईमेल या मोबाइल नंबर',
  authContactPlaceholder: 'name@example.com या +91 98765 43210',
  authStartSetup: 'QR कोड बनाएं',
  authScanQrHint: 'Google Authenticator या Microsoft Authenticator से स्कैन करें और 6 अंकों का कोड दर्ज करें।',
  authCopyKey: 'कुंजी कॉपी करें',
  authKeyCopied: 'कॉपी हो गया',
  authEnterCodeLabel: '6 अंकों का ऑथेंटिकेटर कोड',
  authVerifyBtn: 'कोड सत्यापित करें',
  authMemoryNote: 'Google Authenticator और Microsoft Authenticator दोनों के साथ काम करता है।',
  deptSubtitle: 'पहचान पत्र विभाग',
  navCitizen: 'टोकन लें',
  navCounters: 'काउंटर',
  navAgent: 'प्रबंधन',
  navDisplay: 'डिस्प्ले स्क्रीन',
  heroTitle: 'पहचान पत्र सेवाएं, बिना लंबी कतार के।',
  heroBody: 'बिना साइन-इन के। अपनी सेवा चुनें, QR कोड वाला वन-टाइम टोकन बनाएं, अपने डिवाइस पर सेव करें और लाइव काउंटर स्थिति देखें।',
  saveToDevice: 'डिवाइस पर सेव करें',
  savedToDevice: 'इस डिवाइस पर सेव किया गया',
  passDownloaded: 'QR पास PNG के रूप में सेव हुआ',
  savedTokensHeading: 'इस डिवाइस पर सेव टोकन',
  openSavedToken: 'देखें',
  printToken: 'प्रिंट',
  oneTimeNotice: 'साइन-इन की आवश्यकता नहीं है। आपका वन-टाइम QR टोकन इस डिवाइस पर अपने आप सेव हो जाता है।',
  deviceWalkInLabel: 'वन-टाइम · डिवाइस',
  staffPortalLink: 'स्टाफ पोर्टल',
  citizenAppLink: 'नागरिक ऐप',
  shareLinksHeading: 'लिंक किए गए वेब ऐप',
  copyLink: 'लिंक कॉपी करें',
  linkCopied: 'कॉपी हो गया',
  staffSetupTitle: 'प्रारंभिक एडमिन सेटअप',
  staffSetupSubtitle: 'अभी कोई एडमिन सेट नहीं है। स्टाफ पोर्टल खोलने और सुरक्षित करने के लिए यूज़रनेम और पासवर्ड बनाएं।',
  staffLoginTitle: 'स्टाफ पोर्टल लॉगिन',
  staffLoginSubtitle: 'केवल अधिकृत कर्मचारियों के लिए। काउंटर, डिस्प्ले स्क्रीन और काउंटर प्रबंधन देखने के लिए साइन इन करें।',
  staffUsernameLabel: 'यूज़रनेम',
  staffPasswordLabel: 'पासवर्ड',
  staffCreateAdminBtn: 'एडमिन बनाएं और पोर्टल खोलें',
  staffSignInBtn: 'स्टाफ पोर्टल में लॉगिन करें',
  staffOrSso: 'या स्टाफ SSO से जारी रखें',
  staffAccountsHeading: 'स्टाफ लॉगिन खाते',
  staffAccountsSubtitle: 'कर्मचारियों और एडमिन के लिए लॉगिन खाते बनाएं या हटाएं।',
  addStaffUserBtn: 'स्टाफ खाता जोड़ें',
  staffRoleLabel: 'भूमिका',
  staffRoleAdmin: 'एडमिन',
  staffRoleAgent: 'कर्मचारी',
  connectFirebaseTitle: 'लाइव कतार सिंक करने के लिए खाता जोड़ें',
  connectFirebaseBody: 'आप स्टाफ पोर्टल में लॉग इन हैं। काउंटर लेने और टिकट अपडेट करने के लिए अपना सत्यापित Google या Microsoft खाता लिंक करें।',
  removeLabel: 'हटाएं',
  nextTokenBtn: 'अगला टोकन',
  skipBtn: 'स्किप',
  passBtn: 'पास',
  cancelTokenBtn: 'टोकन रद्द',
  cancelBtnShort: 'रद्द',
  allCountersControlsHeading: 'काउंटर कतार नियंत्रण',
  allCountersControlsSubtitle: 'हर काउंटर को सीधे संचालित करें — अगला टोकन बुलाएं, स्किप करें, कतार में पास करें, या रद्द करें।',
  nextWaitingLabel: 'अगला प्रतीक्षारत',
  connectToControlNotice: 'कतार में बदलाव सेव करने के लिए ऊपर अपना सत्यापित Google या Microsoft खाता लिंक करें।',
  initCountersFirst: 'सभी 7 काउंटर शुरू करने के लिए Initialize 7 Counters पर क्लिक करें।',
  manageCounterBtn: 'प्रबंधन',
  passToQueueNotice: 'कतार में वापस पास किया गया',
  skippedToHoldNotice: 'होल्ड पर स्किप किया गया',
  cancelledNotice: 'रद्द किया गया',
  viewOnlyLabel: 'केवल देखें',
  adminAllCountersHint: 'एडमिन एक्सेस — सभी काउंटरों पर पूरा नियंत्रण',
  setPasswordBtn: 'पासवर्ड सेट करें',
  passwordNotSet: 'सेट नहीं है',
  accountActive: 'सक्रिय',
  adminOptionLabel: 'admin (सभी काउंटर)',
  assignedToCounterLabel: 'आवंटित काउंटर',
  passwordUpdatedNotice: 'पासवर्ड अपडेट हुआ',
  issuingLabel: 'आईडी जारी करना',
  infoLabel: 'सूचना डेस्क',
  openCounters: 'खुले काउंटर',
  waitingNow: 'प्रतीक्षा में',
  estWait: 'अनुमानित समय',
  minutesShort: 'मिनट',
  stepVerify: '1. सत्यापन',
  stepService: '2. सेवा',
  stepTicket: '3. टोकन',
  verifyTitle: 'त्वरित ओटीपी सत्यापन',
  verifySubtitle: 'डिजिटल टोकन और लाइव कॉल अपडेट पाने के लिए मोबाइल नंबर या ईमेल से पंजीकरण करें।',
  methodMobile: 'मोबाइल नंबर',
  methodEmail: 'ईमेल पता',
  sendOtp: 'ओटीपी भेजें',
  sendingOtp: 'भेजा जा रहा है...',
  otpSentTo: 'कोड भेजा गया',
  otpPreviewTitle: 'पूर्वावलोकन ओटीपी कोड',
  otpPreviewNote: 'बाहरी SMS/ईमेल गेटवे सेट नहीं है। इस कोड का उपयोग करें:',
  enterOtpLabel: '6 अंकों का कोड दर्ज करें',
  verifyOtp: 'सत्यापित करें और आगे बढ़ें',
  verifyingOtp: 'जाँच हो रही है...',
  resendOtp: 'पुनः भेजें',
  changeContact: 'संपर्क बदलें',
  verifiedAs: 'सत्यापित',
  chooseServiceTitle: 'अपनी सेवा चुनें',
  chooseServiceSubtitle: 'काउंटर 1–6 के लिए आईडी जारी करना चुनें, या सहायता के लिए सूचना डेस्क।',
  citizenNameLabel: 'नाम',
  citizenNamePlaceholder: 'वैकल्पिक नाम',
  priorityToggleLabel: 'प्राथमिकता सहायता',
  priorityToggleHint: 'वरिष्ठ नागरिक या विशेष सहायता',
  getTokenBtn: 'डिजिटल टोकन प्राप्त करें',
  creatingToken: 'टोकन बन रहा है...',
  yourToken: 'आपका डिजिटल टोकन',
  proceedToCounter: 'कृपया इस काउंटर पर जाएं',
  peopleAhead: 'लोग आपसे आगे',
  youAreNext: 'अगला नंबर आपका है',
  releaseTicket: 'टोकन रद्द करें',
  releaseRequested: 'रद्द करने का अनुरोध भेजा गया',
  takeAnotherToken: 'नया टोकन लें',
  reasons: {
    new_id: { title: 'नया पहचान पत्र', subtitle: 'पहली बार आवेदन और बायोमेट्रिक', group: 'issuing' },
    renewal: { title: 'नवीनीकरण', subtitle: 'समाप्त होने वाले कार्ड का नवीनीकरण', group: 'issuing' },
    replacement: { title: 'खोया या खराब कार्ड', subtitle: 'नया प्रतिस्थापन कार्ड प्राप्त करें', group: 'issuing' },
    inquiry: { title: 'सामान्य पूछताछ', subtitle: 'शुल्क, नियम और समय संबंधी जानकारी', group: 'info' },
    status_check: { title: 'आवेदन स्थिति', subtitle: 'प्रिंटिंग और वितरण स्थिति जांचें', group: 'info' },
    documents: { title: 'दस्तावेज़ जांच', subtitle: 'आवेदन से पहले कागजात की जांच', group: 'info' },
  },
  tokenStatuses: {
    waiting: 'प्रतीक्षा में',
    called: 'कृपया पधारें',
    serving: 'सेवा जारी',
    hold: 'होल्ड पर',
    completed: 'पूर्ण',
    noshow: 'अनुपस्थित',
    cancelled: 'रद्द',
  },
  counterStatuses: { open: 'खुला', break: 'विराम', closed: 'बंद' },
  countersTitle: 'लाइव काउंटर स्थिति',
  countersSubtitle: 'सभी 6 पहचान पत्र जारी करने वाले काउंटरों और सूचना डेस्क की लाइव जानकारी।',
  issuingCountersHeading: 'पहचान पत्र काउंटर (1–6)',
  infoDeskHeading: 'सूचना डेस्क',
  counterPrefix: 'काउंटर',
  infoDeskLabel: 'सूचना डेस्क',
  servingNow: 'वर्तमान टोकन',
  idleReady: 'अगले के लिए तैयार',
  servedToday: 'आज पूर्ण',
  agentLabel: 'अधिकारी',
  displayTitle: 'पहचान पत्र विभाग',
  displaySubtitle: 'लाइव टोकन डिस्प्ले',
  nowCalling: 'वर्तमान कॉल',
  recentCalls: 'हाल की कॉलें',
  enableAudio: 'ऑडियो घोषणा चालू करें',
  audioEnabled: 'ऑडियो चालू',
  testAudio: 'घंटी जांचें',
  queueSummaryIssuing: 'आईडी प्रतीक्षा',
  queueSummaryInfo: 'सूचना प्रतीक्षा',
  scanToTakeToken: 'अपने फोन पर टोकन लें',
  priorityShort: 'प्राथमिकता',
  callNextBtn: 'अगला बुलाएं',
  recallBtn: 'दोबारा बुलाएं',
  startServingBtn: 'सेवा शुरू करें',
  holdBtn: 'होल्ड करें',
  completeBtn: 'पूर्ण करें',
  noShowBtn: 'अनुपस्थित',
};

const DICTIONARIES: Record<LanguageCode, Translations> = {
  en: EN,
  ar: AR,
  es: ES,
  fr: FR,
  hi: HI,
};

export function getTranslations(lang: LanguageCode): Translations {
  return DICTIONARIES[lang] || EN;
}

export function formatCounterLabel(counterNumber: number, serviceType: 'issuing' | 'info', lang: LanguageCode): string {
  const t = getTranslations(lang);
  if (serviceType === 'info' || counterNumber === 7) return t.infoDeskLabel;
  return `${t.counterPrefix} ${counterNumber}`;
}

export function buildAnnouncementText(
  tokenNumber: string,
  counterNumber: number,
  serviceType: 'issuing' | 'info',
  lang: LanguageCode,
): string {
  const spokenToken = tokenNumber.replace('-', ' ').split('').join(' ');
  const isInfo = serviceType === 'info' || counterNumber === 7;

  switch (lang) {
    case 'ar':
      return isInfo
        ? `انتباه من فضلكم. الرقم ${spokenToken}، يرجى التوجه إلى مكتب الاستعلامات.`
        : `انتباه من فضلكم. الرقم ${spokenToken}، يرجى التوجه إلى النافذة رقم ${counterNumber}.`;
    case 'es':
      return isInfo
        ? `Atención por favor. Turno número ${spokenToken}, pase al mostrador de información.`
        : `Atención por favor. Turno número ${spokenToken}, pase a la ventanilla ${counterNumber}.`;
    case 'fr':
      return isInfo
        ? `Attention s’il vous plaît. Numéro ${spokenToken}, veuillez vous présenter au bureau d’information.`
        : `Attention s’il vous plaît. Numéro ${spokenToken}, veuillez vous présenter au guichet ${counterNumber}.`;
    case 'hi':
      return isInfo
        ? `कृपया ध्यान दें। टोकन नंबर ${spokenToken}, कृपया सूचना डेस्क पर पधारें।`
        : `कृपया ध्यान दें। टोकन नंबर ${spokenToken}, कृपया काउंटर नंबर ${counterNumber} पर पधारें।`;
    default:
      return isInfo
        ? `Attention please. Token number ${spokenToken}, please proceed to the Information Desk.`
        : `Attention please. Token number ${spokenToken}, please proceed to Counter ${counterNumber}.`;
  }
}
