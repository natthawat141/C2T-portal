import type { Dictionary } from "./th";

// TODO verify: English copy derived from Section 01 Figma Thai strings (331:28591 uses Thai body copy in Figma)
export const en: Dictionary = {
  brand: "C2T",
  common: {
    back: "Back", // TODO verify
    next: "Next", // TODO verify
    skipSection: "Skip this step", // TODO verify
    save: "Save", // TODO verify
    edit: "Edit", // TODO verify
    pause: "Save & exit", // TODO verify
    continue: "Continue", // TODO verify
    retry: "Try again", // TODO verify
    requestError: "We couldn’t complete that request. Please try again.",
    contactTeam: "Contact team", // TODO verify
    backToLogin: "Back to sign in", // TODO verify
    progressLabel: "Profile setup", // TODO verify
    requiredMark: "*",
    optionalTag: "(Optional)", // TODO verify
    cohortPrefix: "Cohort", // TODO verify
    close: "Close", // TODO verify
  },
  rail: {
    memberArea: "Member Portal", // TODO verify
    memberAreaDesc:
      "View schedules, access documents, and contact your team in one place.", // TODO verify
    securityNote: "For verified members only", // TODO verify
    languageChanged: "Language updated", // TODO verify
  },
  login: {
    title: "Sign in to C2T",
    subtitle: "Enter your registered phone number or email to receive a code.",
    photoAlt: "Executive networking session in the programme", // TODO verify
    contactLabel: "Phone number or email", // TODO verify
    contactPlaceholder: "Registered contact details", // TODO verify
    contactError: "Please enter your registered phone number or email.", // TODO verify
    submit: "Request verification code", // TODO verify
    contactTeam: "Contact team", // TODO verify
    note: "For approved members only",
    changeLanguage: "Language", // TODO verify
    demoTitle: "Demo mode", // TODO verify
    demoHint: "Use any email or phone number.",
    demoPresets: {
      normal: "Approved member", // TODO verify
      pending: "Pending", // TODO verify
      savefail: "Save error", // TODO verify
      suspended: "Suspended", // TODO verify
    },
    demoCode: "Demo code 123456",
  },
  loginLanguage: {
    navTitle: "Select language", // TODO verify
    thTitle: "ภาษาไทย",
    thSubtitle: "Thai", // TODO verify
    enTitle: "English",
    enSubtitle: "English",
    zhTitle: "中文",
    zhSubtitle: "简体中文",
    currentBadge: "Current language", // TODO verify
  },
  loginHelp: {
    navTitle: "Contact C2T Team", // TODO verify
    title: "Let us help you sign in", // TODO verify
    body: "Please reach out through the official programme channel if you have not received an invitation or cannot access your account.", // TODO verify
    note: "Official contact channels await team confirmation.", // TODO verify
    backAction: "Back to sign in", // TODO verify
  },
  verify: {
    navTitle: "Verify identity", // TODO verify
    title: "Enter 6-digit code", // TODO verify
    subtitle: "We sent a verification code to your registered contact.", // TODO verify
    otpInputLabel: "Verification code", // TODO verify
    submit: "Verify & sign in", // TODO verify
    resend: "Resend code", // TODO verify
    resendCooldown: "Resend code in {seconds}s", // TODO verify
    resentNotice: "A new verification code was sent.",
    errorMessage: "Invalid or expired code. Please try again.", // TODO verify
    retryAction: "Try again", // TODO verify
    changeContact: "Change contact details", // TODO verify
  },
  accessStatus: {
    approvedBadge: "Verified member", // TODO verify
    approvedTitle: "Welcome, {name}", // TODO verify
    approvedMeta: "Cohort {cohort}",
    approvedBody:
      "Set up your profile to see your schedule and choose what other members can see.",
    approvedPrimary: "Set up profile", // TODO verify
    approvedSecondary: "Back to sign in", // TODO verify
    pendingBadge: "Under review", // TODO verify
    pendingTitle: "Your account is awaiting approval", // TODO verify
    pendingBody:
      "Our team reviews your details before enabling club access. You can sign in once approved.", // TODO verify
    pendingPrimary: "Check status again", // TODO verify
    pendingStillNotice:
      "Your account is still under review. Please contact our team if urgent.", // TODO verify
    notInvitedTitle: "Unable to sign in yet", // TODO verify
    notInvitedBody:
      "Please check your registered contact details or ask our team about your invitation.", // TODO verify
    suspendedTitle: "Account unavailable right now", // TODO verify
    suspendedBody: "Please contact our team to check your membership status.", // TODO verify
  },
  photo: {
    add: "Add photo",
    change: "Change photo",
    remove: "Remove photo",
    hint: "JPG, PNG or WebP · up to 8 MB",
    invalid: "Please choose a valid JPG, PNG or WebP image.",
    large: "Please choose a photo under 8 MB.",
  },
  basic: {
    skipDetails: "Skip work and interests, go to privacy",
    navTitle: "Basic information", // TODO verify
    title: "Your profile",
    subtitle: "Only your display name is required.",
    registeredMeta: "Registered name · Cohort {cohort}", // TODO verify
    registeredHint: "If your name is incorrect, contact our care team.", // TODO verify
    displayNameLabel: "Display name *", // TODO verify
    displayNamePlaceholder: "Enter display name", // TODO verify
    displayNameError: "Please enter a display name.", // TODO verify
    genderLabel: "Gender (Optional)", // TODO verify
    locationLabel: "City / Country (Optional)", // TODO verify
    birthDateLabel: "Date of birth (optional)",
    birthDateHint: "Only you can see your date of birth.",
    birthDateError: "Enter a valid date of birth that is not in the future.",
    locationPlaceholder: "Bangkok · Thailand", // TODO verify
    languageLabel: "App language",
    optional: "More details (optional)",
  },
  gender: {
    navTitle: "Select gender", // TODO verify
    title: "Gender", // TODO verify
    subtitle: "Optional, and never shown to other members on your profile.", // TODO verify
    male: "Male", // TODO verify
    female: "Female", // TODO verify
    self: "Self-describe", // TODO verify
    unspecified: "Prefer not to say", // TODO verify
    shortUnspecified: "Not specified", // TODO verify
    selfNavTitle: "Self-describe", // TODO verify
    selfTitle: "Describe your gender", // TODO verify
    selfSubtitle: "Optional, you do not need to disclose this.", // TODO verify
    selfInputLabel: "Gender (Optional)", // TODO verify
    selfInputPlaceholder: "Self-describe", // TODO verify
    selfNote:
      "This information is not used for membership eligibility or ranking.", // TODO verify
    selfSkip: "Prefer not to say", // TODO verify
  },
  languagePicker: {
    navTitle: "Preferred language", // TODO verify
    title: "Choose preferred language", // TODO verify
    subtitle: "Used for team communication and app language.", // TODO verify
  },
  work: {
    navTitle: "Work & career", // TODO verify
    title: "Your work",
    subtitle: "Share your role and organisation, or skip this step.",
    careerLabel: "Career track (Optional)", // TODO verify
    orgLabel: "Company / Organisation (Optional)", // TODO verify
    orgPlaceholder: "Enter organisation name (optional)", // TODO verify
    positionLabel: "Title / Position (Optional)", // TODO verify
    positionPlaceholder: "Enter position (optional)", // TODO verify
    industryLabel: "Industry (Optional)", // TODO verify
    industryPlaceholder: "Enter industry (optional)", // TODO verify
    note: "Career details are self-reported and do not represent official verification by C2T.", // TODO verify
  },
  careerPicker: {
    navTitle: "Career track", // TODO verify
    title: "Select career track", // TODO verify
    subtitle: "Choose what fits best, or leave unspecified.", // TODO verify
    note: "Select the closest match, or leave unspecified.", // TODO verify
    options: {
      owner: "Business / Owner", // TODO verify
      executive: "Executive / Corporate", // TODO verify
      government: "Government / State Enterprise", // TODO verify
      military: "Military", // TODO verify
      police: "Police", // TODO verify
      professional: "Independent Professional", // TODO verify
      other: "Other / Unspecified", // TODO verify
    },
  },
  interests: {
    navTitle: "Interests & Networking", // TODO verify
    title: "Your interests",
    subtitle:
      "Help our team suggest activities and introductions, or skip this step.",
    hintOptional: "Optional", // TODO verify
    topicsLabel: "Topics or industries of interest", // TODO verify
    topicsPlaceholder: "e.g. Investment, cross-border trade ...", // TODO verify
    goalsLabel: "What you seek from the network", // TODO verify
    goalsPlaceholder: "e.g. Find partners or share insights ...", // TODO verify
    bioLabel: "Short profile introduction", // TODO verify
    bioPlaceholder: "Write a brief introduction ...", // TODO verify
    note: "You can add or update this later. This does not authorise sharing with BD or partners.", // TODO verify
  },
  privacy: {
    navTitle: "Privacy", // TODO verify
    title: "Choose what you share", // TODO verify
    subtitle: "Details visible to other approved members", // TODO verify
    clubBasicTitle: "Basic club identity", // TODO verify
    clubBasicBody:
      "Display name · Cohort · Member status for approved club members", // TODO verify
    visibilitySectionTitle: "Photo, career, city and introduction", // TODO verify
    optionShare: "Show only to approved club members", // TODO verify
    optionHidden: "Do not show to other members", // TODO verify
    privateCareTitle: "Private details for member care", // TODO verify
    privateCareBody1:
      "Phone, email, gender, and interests for RM support are never shared with other members automatically.", // TODO verify
    privateCareBody2:
      "Any BD or partner introduction requires separate purpose verification.", // TODO verify
    dataPurposeLink: "Read how your data is used", // TODO verify
    submit: "Review & save", // TODO verify
  },
  dataPurpose: {
    navTitle: "Data usage", // TODO verify
    title: "How your data is used", // TODO verify
    subtitle:
      "System principles summary · Formal policy must be published before launch.", // TODO verify
    card1Title: "Membership & service", // TODO verify
    card1Body:
      "Verify eligibility and coordinate programme sessions, events, and assigned care.", // TODO verify
    card2Title: "Networking & profile", // TODO verify
    card2Body:
      "Only shows fields you permit to club members; never published externally by default.", // TODO verify
    card3Title: "Data sharing", // TODO verify
    card3Body:
      "No automatic sharing with BD or partners; purpose and permission are always checked first.", // TODO verify
    footerNote:
      "You can edit your profile, visibility, and exercise data rights anytime later.", // TODO verify
    backButton: "Back to settings", // TODO verify
  },
  review: {
    navTitle: "Review profile", // TODO verify
    title: "Review your profile",
    subtitle: "Review your name and preferences before first entry.", // TODO verify
    metaTemplate: "Cohort {cohort} · Display name", // TODO verify
    editBasic: "Edit basic info", // TODO verify
    workTitle: "Work & career", // TODO verify
    workEmpty: "Not specified",
    interestsTitle: "Interests & Networking", // TODO verify
    interestsEmpty: "Not specified",
    visibilityTitle: "Visibility", // TODO verify
    visibilityHidden:
      "Photo, career, city and introduction hidden from other club members", // TODO verify
    visibilityShare:
      "Photo, career, city and introduction visible to approved members", // TODO verify
    note: "Saves your preferences only; does not authorise partner data sharing.", // TODO verify
    submit: "Save & enter club", // TODO verify
  },
  done: {
    navTitle: "Setup complete", // TODO verify
    title: "Your profile is ready",
    subtitle:
      "You can update your details and privacy settings in your account.",
    tierMeta: "{tier} · Cohort {cohort}", // TODO verify
    cardHint: "You can edit your avatar, career, and interests anytime.", // TODO verify
    footerNote: "Next time you sign in, you will go straight to Home.", // TODO verify
    submit: "Go to Home", // TODO verify
  },
  saveError: {
    navTitle: "Save failed", // TODO verify
    title: "Could not save profile", // TODO verify
    subtitle: "Check your connection and try again.", // TODO verify
    detail: "Your details are still here. You can try again or save a draft.",
    retry: "Retry", // TODO verify
  },
  pause: {
    navTitle: "Pause setup", // TODO verify
    title: "Save draft for later", // TODO verify
    lastStepPrefix: "Last step:", // TODO verify
    note: "Drafts are stored only for authorised accounts. Club access opens once setup is finished.", // TODO verify
    saveAndExit: "Save draft & exit", // TODO verify
    continueSetup: "Continue setup", // TODO verify
  },
  resume: {
    navTitle: "Resume setup", // TODO verify
    title: "Continue profile setup", // TODO verify
    draftPrefix: "Saved draft from earlier ·", // TODO verify
    note: "Your changes are saved. Continue where you left off.",
    continueAction: "Continue", // TODO verify
    backToLogin: "Back to sign in", // TODO verify
  },
  returning: {
    navTitle: "Welcome back", // TODO verify
    welcomeBackBadge: "Active Member", // TODO verify
    title: "Welcome back, {name}",
    subtitle: "Your profile is ready.",
    memberIdLabel: "Member ID", // TODO verify
    statusLabel: "Status", // TODO verify
    statusActive: "Active", // TODO verify
    profileReadyLabel: "Member profile", // TODO verify
    profileReadyValue: "Completed", // TODO verify
    note: "Sample state: returning verified members skip first-time onboarding.", // TODO verify
    submit: "Go to Home", // TODO verify
    editProfileAction: "Review or edit profile", // TODO verify
    panelTitle: "Welcome Back to the Club", // TODO verify
    panelDesc:
      "Access your schedule, briefing documents, events, and concierge team right away.", // TODO verify
  },
  homePlaceholder: {
    greeting: "Hello, {name}", // TODO verify
    welcomeSubtitle: "Welcome to C2T", // TODO verify
    meta: "Cohort {cohort} · {tier}", // TODO verify
    foundingBadge: "Cohort {cohort} · {tier}", // TODO verify
    conciergeName: "Member Concierge", // TODO verify
    conciergeMessage: "Are you available to join this Saturday's session?", // TODO verify
    conciergeAction: "Open chat", // TODO verify
    bannerTitle: "Home (Placeholder)", // TODO verify
    bannerBody:
      "Account activation and first-time onboarding are complete. Schedule, documents, and member chat will connect in the next phase.", // TODO verify
    logoutDemo: "Sign out (demo)", // TODO verify
    reviewProfileDemo: "Review profile setup (demo)", // TODO verify
    servicesTitle: "Your services", // TODO verify
    comingSoonToast: '"{name}" will open in the next phase (Phase 02).', // TODO verify
    previewBadge: "Interactive Preview", // TODO verify
    chatInputPlaceholder: "Write a message to concierge...", // TODO verify
    chatSend: "Send", // TODO verify
    chatAutoReply: "Thank you — the concierge team received your preview note.", // TODO verify
    rsvpAction: "RSVP", // TODO verify
    rsvpedLabel: "Confirmed", // TODO verify
    likeAction: "Like", // TODO verify
    nav: {
      home: "Home", // TODO verify
      chats: "Chats", // TODO verify
      events: "Events", // TODO verify
      feed: "Feed", // TODO verify
      me: "Me", // TODO verify
    },
    services: {
      schedule: "Schedule", // TODO verify
      attendance: "Attendance", // TODO verify
      documents: "Documents", // TODO verify
      group: "My group", // TODO verify
      members: "Members", // TODO verify
      card: "Student card", // TODO verify
    },
  },
  demoNav: {
    trigger: "All Screens", // TODO verify
    title: "Explore All Portal Screens", // TODO verify
    subtitle:
      "Jump directly to any screen to inspect layout and components (Demo Open Mode).", // TODO verify
    groups: {
      access: "Access & Eligibility", // TODO verify
      onboarding: "Profile Setup (Steps 1–5)", // TODO verify
      recovery: "Edge & Recovery States", // TODO verify
      portal: "Member Home", // TODO verify
    },
    items: {
      login: "Sign in (/login)", // TODO verify
      verify: "Verify OTP (/verify)", // TODO verify
      pending: "Pending Approval (/status/pending)", // TODO verify
      notInvited: "Not Invited (/status/not-invited)", // TODO verify
      suspended: "Suspended (/status/suspended)", // TODO verify
      welcome: "Approved Welcome (/welcome)", // TODO verify
      basic: "1. Basic Info", // TODO verify
      work: "2. Work & Career", // TODO verify
      interests: "3. Interests & Networking", // TODO verify
      privacy: "4. Privacy", // TODO verify
      review: "5. Review Profile", // TODO verify
      done: "Setup Complete (/onboarding/done)", // TODO verify
      saveError: "Save Error (/onboarding/save-error)", // TODO verify
      resume: "Resume Draft (/onboarding/resume)", // TODO verify
      returning: "Returning Member (/onboarding/returning)", // TODO verify
      home: "Member Home (/home)", // TODO verify
      chats: "Messages & Chat (/chats)", // TODO verify
    },
  },
  previewCard: {
    title: "Student card preview", // TODO verify
    subtitle: "Updates live as you complete your setup", // TODO verify
    workUnset: "Work details not added yet", // TODO verify
    interestsUnset: "Interests and intro not added yet", // TODO verify
    visibilityPublic: "Visible to approved club members", // TODO verify
    visibilityPrivate: "Hidden from other members", // TODO verify
  },
  stepNames: {
    basic: "Profile",
    work: "Work",
    interests: "Interests",
    privacy: "Privacy", // TODO verify
    review: "Review",
  },
  chat: {
    pageTitle: "Messages",
    pageSubtitle: "Your private concierge and cohort conversations",
    mobileTitle: "Chats",
    listTitle: "Conversations",
    searchThreadsPlaceholder: "Search conversations",
    pinnedSection: "Your Concierge Team",
    allThreadsSection: "All Conversations",
    pinnedLabel: "Pinned",
    unreadBadge: "unread",
    settingsButton: "Chat settings",
    searchInThreadButton: "Search in chat",
    searchInThreadPlaceholder: "Search messages in this conversation...",
    searchClear: "Clear search",
    searchResultCount: "matching messages",
    emptyThreadsTitle: "No matching conversations",
    emptyThreadsBody: "Try another keyword or clear your search filter.",
    backToInbox: "Back to conversations",
    composerPlaceholder: "Write a message...",
    composerHint: "Attach images or PDF briefs directly",
    attachButton: "Attach photo or file",
    attachPhotoOption: "Attach photo",
    attachFileOption: "Attach PDF document",
    sendButton: "Send message",
    readOnlyNotice:
      "This channel delivers official cohort schedules and briefings. Reach out to your C2T RM team anytime with questions.",
    sentStatus: "Sent",
    readStatus: "Read",
    recalledText: "You recalled this message",
    messageActionsLabel: "Message actions",
    copyMessageAction: "Copy message",
    copiedToast: "Message copied",
    recallMessageAction: "Recall message",
    deleteLocalAction: "Delete for me",
    recallDialogTitle: "Recall this message?",
    recallDialogBody:
      "This message will be removed for everyone in the conversation and replaced with a recall notice.",
    recallConfirm: "Recall message",
    deleteDialogTitle: "Delete from your view only",
    deleteDialogBody:
      "This removes the message from your device history only. Other participants will still see it.",
    deleteConfirm: "Delete for me",
    cancel: "Cancel",
    helpCenterShortcut: "Member Help Center",
    helpCenterOpenTicket: "Open service request",
    helpCenterModalTitle: "Open Help Center Request",
    helpCenterModalSubtitle:
      "Your Relationship Manager and Concierge desk will log this ticket with a tracked reference.",
    helpCategoryLabel: "Request category",
    helpSubjectLabel: "Subject",
    helpSubjectPlaceholder:
      "e.g. Executive briefing deck or member introduction",
    helpDetailLabel: "Details",
    helpDetailPlaceholder:
      "Share preferred timing, translation support, or coordination context.",
    helpSubmit: "Submit request",
    helpTicketBadge: "Service ticket",
    helpCategories: {
      concierge: "RM & Interpreter Coordination",
      program: "Schedule & Curriculum Materials",
      matching: "Business Matching & Introductions",
      logistics: "Travel & Field Visits",
    },
    settingsTitle: "Conversation Settings",
    settingsSubtitle:
      "Manage alerts, shared documents, and channel permissions.",
    muteLabel: "Mute notifications for this chat",
    muteHelp: "New messages stay in your conversation history without alerts.",
    mutedBadge: "Muted",
    tabs: {
      overview: "Overview",
      media: "Media & Files",
      permissions: "Permissions",
    },
    overviewMembersLabel: "Participants",
    overviewChannelTypeLabel: "Channel type",
    overviewPinnedNoteLabel: "Concierge standard",
    overviewPinnedNoteValue:
      "Direct RM conversation synced with member service records",
    emptyMedia: "No shared images or documents in this conversation yet.",
    permissionItems: {
      memberMessaging: "Send messages, images, and PDF files",
      memberReadOnly: "Read announcements and download materials only",
      recallPolicy: "Members may recall their own messages per club policy",
      conciergeEscalation:
        "Service tickets route directly to Help Center tracking",
    },
    fileAttachedToast: "File attached",
    ticketCreatedToast: "Help Center request submitted",
  },
};
