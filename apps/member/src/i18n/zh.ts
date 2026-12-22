import type { Dictionary } from "./th";

// TODO verify: Simplified Chinese copy derived from Section 01 Figma Thai strings (331:28633 uses Thai body copy in Figma)
export const zh: Dictionary = {
  brand: "C2T",
  common: {
    requestError: "暂时无法完成请求，请重试。",
    back: "返回", // TODO verify
    next: "下一步", // TODO verify
    skipSection: "跳过此部分", // TODO verify
    save: "保存", // TODO verify
    edit: "编辑", // TODO verify
    pause: "稍后继续",
    continue: "继续", // TODO verify
    retry: "重试", // TODO verify
    contactTeam: "联系团队", // TODO verify
    backToLogin: "返回登录", // TODO verify
    progressLabel: "资料设置", // TODO verify
    requiredMark: "*",
    optionalTag: "（选填）", // TODO verify
    cohortPrefix: "第", // TODO verify
    close: "关闭", // TODO verify
  },
  rail: {
    memberArea: "会员专区", // TODO verify
    memberAreaDesc: "一站查看课程表、学习资料并联系服务团队", // TODO verify
    securityNote: "仅供已获批准的学员使用", // TODO verify
    languageChanged: "已切换语言", // TODO verify
  },
  login: {
    title: "登录 C2T",
    subtitle: "我们会使用您注册的手机号或邮箱核实会员身份并发送登录验证码。",
    photoAlt: "课程商业交流现场", // TODO verify
    contactLabel: "手机号或电子邮箱", // TODO verify
    contactPlaceholder: "已登记的联系方式", // TODO verify
    invalidContact: "请检查邮箱格式，或输入 8 至 15 位电话号码。",
    contactError: "请输入已登记的手机号或电子邮箱", // TODO verify
    submit: "获取验证码", // TODO verify
    contactTeam: "联系团队", // TODO verify
    note: "仅限已获批准的会员使用",
    changeLanguage: "选择语言", // TODO verify
    demoTitle: "演示模式 (Demo)", // TODO verify
    demoHint: "可使用任意邮箱或手机号。",
    demoPresets: {
      normal: "已批准会员", // TODO verify
      pending: "审核中", // TODO verify
      savefail: "保存失败", // TODO verify
      suspended: "已停用", // TODO verify
    },
    demoCode: "演示验证码 123456",
  },
  loginLanguage: {
    navTitle: "选择语言", // TODO verify
    thTitle: "ภาษาไทย",
    thSubtitle: "泰语", // TODO verify
    enTitle: "English",
    enSubtitle: "English",
    zhTitle: "中文",
    zhSubtitle: "简体中文",
    currentBadge: "当前语言", // TODO verify
  },
  loginHelp: {
    navTitle: "联系 C2T 团队", // TODO verify
    title: "协助您登录", // TODO verify
    body: "请通过以下方式联系团队。请勿向任何人透露验证码。",
    note: "请将以下信息发给邀请您参加课程的联系人，或直接回复邀请消息。",
    open: "在线联系 C2T",
    message: "您好，我无法登录 C2T，能帮我核实一下账号权限吗？",
    copy: "复制消息",
    copied: "已复制。请将消息粘贴到与课程联系人的对话中。",
    manual: "请长按消息并选择复制。",
  },
  draft: {
    saving: "正在保存…",
    saved: "草稿已保存",
    error: "草稿尚未保存，请重试后再离开。",
    discard: "最新修改尚未保存，确定离开吗？",
    clear: "清空本页内容",
    confirmClear: "确定清空本页的所有信息吗？",
  },
  verify: {
    navTitle: "身份验证", // TODO verify
    title: "输入 6 位验证码", // TODO verify
    subtitle: "我们已向您登记的联系方式发送验证码", // TODO verify
    otpInputLabel: "验证码", // TODO verify
    submit: "验证并登录", // TODO verify
    resend: "重新发送验证码", // TODO verify
    resendCooldown: "{seconds} 秒后可重新发送", // TODO verify
    resentNotice: "已重新发送验证码。",
    errorMessage: "验证码错误或已过期，请重试", // TODO verify
    retryAction: "重试", // TODO verify
    changeContact: "更换联系方式", // TODO verify
  },
  accessStatus: {
    approvedBadge: "已认证会员", // TODO verify
    approvedTitle: "欢迎，{name}", // TODO verify
    approvedMeta: "第 {cohort} 期",
    approvedBody: "设置个人资料，查看日程并选择向其他会员展示的信息。",
    approvedPrimary: "设置资料", // TODO verify
    approvedSecondary: "返回登录", // TODO verify
    pendingBadge: "审核中", // TODO verify
    pendingTitle: "您的账号正在审核中", // TODO verify
    pendingBody: "团队核实信息后将为您开通俱乐部权限，审核通过后即可登录。", // TODO verify
    pendingPrimary: "重新检查状态", // TODO verify
    pendingStillNotice: "账号仍在审核中，如有紧急需求请联系团队。", // TODO verify
    notInvitedTitle: "暂无法登录", // TODO verify
    notInvitedBody: "请核对登记的联系方式，或联系团队确认邀请状态。", // TODO verify
    suspendedTitle: "该账号当前无法使用", // TODO verify
    suspendedBody: "请联系团队核实您的会员状态。", // TODO verify
  },
  photo: {
    crop: "裁剪图片",
    add: "上传头像",
    change: "更换头像",
    remove: "移除头像",
    hint: "JPG、PNG 或 WebP，最大 8 MB",
    invalid: "请选择有效的 JPG、PNG 或 WebP 图片。",
    large: "请选择不超过 8 MB 的图片。",
  },
  basic: {
    skipDetails: "跳过职业和兴趣",
    navTitle: "基本信息", // TODO verify
    title: "个人资料",
    subtitle: "仅需填写显示名称。系统会自动保存草稿。",
    registeredMeta: "登记姓名 · 第 {cohort} 期", // TODO verify
    registeredHint: "如姓名有误，请联系专属顾问团队修改", // TODO verify
    displayNameLabel: "显示名称 *", // TODO verify
    displayNamePlaceholder: "请输入显示名称", // TODO verify
    displayNameError: "请输入显示名称", // TODO verify
    genderLabel: "性别（选填）", // TODO verify
    locationLabel: "城市 / 国家（选填）", // TODO verify
    birthDateLabel: "出生日期（选填）",
    birthDateHint: "出生日期仅自己可见。",
    birthDateError: "请输入有效且不晚于今天的出生日期。",
    locationPlaceholder: "曼谷 · 泰国", // TODO verify
    languageLabel: "应用语言",
    optional: "更多资料（选填）",
  },
  gender: {
    navTitle: "选择性别", // TODO verify
    title: "性别", // TODO verify
    subtitle: "选填内容，不会向其他会员展示", // TODO verify
    male: "男", // TODO verify
    female: "女", // TODO verify
    self: "自定义", // TODO verify
    unspecified: "不愿透露", // TODO verify
    shortUnspecified: "未填写", // TODO verify
    selfNavTitle: "自定义", // TODO verify
    selfTitle: "自定义性别", // TODO verify
    selfSubtitle: "可跳过，无需公开", // TODO verify
    selfInputLabel: "性别（选填）", // TODO verify
    selfInputPlaceholder: "自定义填写", // TODO verify
    selfNote: "此信息不用于会员资格评定或排序", // TODO verify
    selfSkip: "不填写", // TODO verify
  },
  languagePicker: {
    navTitle: "常用语言", // TODO verify
    title: "选择常用语言", // TODO verify
    subtitle: "用于团队沟通及应用界面语言设置", // TODO verify
  },
  work: {
    navTitle: "职业信息", // TODO verify
    title: "职业信息",
    subtitle: "您可以填写职位和公司，也可以跳过此步骤。",
    careerLabel: "职业类别（选填）", // TODO verify
    orgLabel: "公司 / 机构（选填）", // TODO verify
    orgPlaceholder: "填写机构名称", // TODO verify
    positionLabel: "职位（选填）", // TODO verify
    positionPlaceholder: "填写职位", // TODO verify
    industryLabel: "所属行业（选填）", // TODO verify
    industryPlaceholder: "填写行业", // TODO verify
    note: "职务由会员自行填写，未经 C2T 认证。",
  },
  careerPicker: {
    navTitle: "职业类别", // TODO verify
    title: "选择职业类别", // TODO verify
    subtitle: "选择最符合的类别，或暂不填写", // TODO verify
    note: "选择最符合的类别，或留空不填", // TODO verify
    options: {
      owner: "企业主 / 创业者", // TODO verify
      executive: "高管 / 企业职员", // TODO verify
      government: "公务员 / 国企", // TODO verify
      military: "军人", // TODO verify
      police: "警察", // TODO verify
      professional: "自由职业 / 专业人士", // TODO verify
      other: "其他 / 未填写", // TODO verify
    },
  },
  interests: {
    navTitle: "兴趣与人脉需求", // TODO verify
    title: "您的兴趣",
    subtitle: "便于团队推荐活动和人脉，您也可跳过此步骤。",
    hintOptional: "选填", // TODO verify
    topicsLabel: "关注的主题或行业", // TODO verify
    topicsPlaceholder: "例如：投资、跨境贸易 ...", // TODO verify
    goalsLabel: "希望从会员网络获得什么", // TODO verify
    goalsPlaceholder: "例如：寻找合作伙伴、交流行业经验 ...", // TODO verify
    bioLabel: "个人简介", // TODO verify
    bioPlaceholder: "简短介绍自己 ...", // TODO verify
    note: "您可以稍后在“我的”中修改这些信息。",
  },
  dataPurpose: {
    navTitle: "个人信息使用说明",
    title: "我们如何使用您的信息",
    preview:
      "此演示系统将账号和个人资料保存在内存中，直至服务器重启。请使用虚拟信息。",
    accessTitle: "登录",
    accessBody:
      "我们会使用您注册的手机号或邮箱核实会员身份并发送验证码。若两者均不提供，将无法登录。",
    profileTitle: "个人资料",
    profileBody:
      "显示名称用于在 C2T 中识别您的身份。填写过程中系统会自动保存草稿。照片、生日、性别、所在城市、职业和兴趣均为选填项，用于完善资料及提供会员服务。选填的联系方式保存在个人资料中，对其他会员不可见，不会更改登录方式。",
    sharingTitle: "其他会员可见的信息",
    sharingBody:
      "课程团队保存您的资料与会员名录的展示设置相互独立。您可以在确认前选择公开范围，也可以稍后在“我的”中调整。即使隐藏资料，同届学员仍可在聊天中搜索您的姓名并发消息。帖子和聊天中可能显示您的姓名和照片。",
    rightsTitle: "修改资料及行使权利",
    rightsBody:
      "您可以在“我的”中修改个人资料。如需申请删除或限制使用个人信息，请打开“设置”或通过帮助中心联系工作人员。",
    fullNotice: "阅读完整隐私声明",
  },
  review: {
    navTitle: "核对资料", // TODO verify
    title: "确认个人资料",
    subtitle: "请在保存前核对并修改个人资料。",
    metaTemplate: "第 {cohort} 期 · 显示名称", // TODO verify
    editBasic: "修改基本信息", // TODO verify
    workTitle: "职业信息", // TODO verify
    workEmpty: "未填写",
    interestsTitle: "兴趣与人脉需求", // TODO verify
    interestsEmpty: "未填写",
    visibilityHidden:
      "您的个人资料和学员证已对其他会员隐藏。同届学员仍可在聊天中搜索您的姓名并给您发消息。",
    visibilityShare:
      "C2T 网络内的所有会员均可查看您的姓名和照片。新建的个人资料还会分享您填写的简介、工作信息和所在城市。",
    directoryPreview: "预览他人能看到的资料",
    newProfileAudience:
      "您可以在“我的 → 资料可见范围”分别设置每项信息的可见范围。",
    submit: "保存并进入俱乐部", // TODO verify
  },
  done: {
    navTitle: "设置完成", // TODO verify
    title: "个人资料已设置完成",
    subtitle: "您可以在账户中更新个人资料和隐私设置。",
    tierMeta: "{tier} · 第 {cohort} 期", // TODO verify
    cardHint: "您可随时修改头像、职业信息与兴趣偏好", // TODO verify
    footerNote: "下次登录时无需重复填写上述资料", // TODO verify
    submit: "进入首页", // TODO verify
  },
  saveError: {
    navTitle: "保存失败", // TODO verify
    title: "暂时无法保存资料", // TODO verify
    subtitle: "请检查网络连接后重试", // TODO verify
    detail: "您填写的信息仍然保留。可重试或保存草稿。",
    retry: "重试", // TODO verify
  },
  pause: {
    navTitle: "暂停填写",
    title: "保存草稿并退出登录？",
    note: "我们会保存您填写的内容并退出登录。下次登录后，您可以从“{step}”这一步继续。",
    saveAndExit: "保存并退出登录",
    continueSetup: "继续填写",
    saving: "正在保存…",
    saved: "已保存进度并退出登录",
    saveError: "未能保存您的更改。请保持此页面打开并重试。",
    signOutError: "进度已保存，但未能退出登录。请重试。",
  },
  resume: {
    navTitle: "继续设置资料", // TODO verify
    title: "继续完善个人资料", // TODO verify
    draftPrefix: "您有上次保存的草稿 ·", // TODO verify
    note: "草稿已保存，您可以从上次的步骤继续。",
    continueAction: "继续", // TODO verify
    backToLogin: "返回登录", // TODO verify
  },
  returning: {
    navTitle: "欢迎回来", // TODO verify
    welcomeBackBadge: "老会员 · 账号已激活", // TODO verify
    title: "欢迎回来，{name}",
    subtitle: "个人资料已设置完成。",
    memberIdLabel: "会员编号", // TODO verify
    statusLabel: "状态", // TODO verify
    statusActive: "Active", // TODO verify
    profileReadyLabel: "会员资料", // TODO verify
    profileReadyValue: "已完成设置", // TODO verify
    note: "示例状态：老会员通过验证码后无需重复首次引导", // TODO verify
    submit: "进入首页", // TODO verify
    editProfileAction: "查看或修改资料", // TODO verify
    panelTitle: "欢迎回到会员俱乐部", // TODO verify
    panelDesc: "立即查看您的课程表、学习资料、专属活动与会员服务团队。", // TODO verify
  },
  homePlaceholder: {
    greeting: "您好，{name}", // TODO verify
    welcomeSubtitle: "欢迎加入 C2T", // TODO verify
    meta: "第 {cohort} 期 · {tier}", // TODO verify
    foundingBadge: "第 {cohort} 期 · {tier}", // TODO verify
    conciergeName: "会员服务团队", // TODO verify
    conciergeMessage: "本周六的专属活动方便参加吗？", // TODO verify
    conciergeAction: "查看消息", // TODO verify
    bannerTitle: "首页占位 (Home Placeholder)", // TODO verify
    bannerBody:
      "账号激活与首次资料设置已完成。课程表、资料文件与会员聊天将在后续阶段接入。", // TODO verify
    logoutDemo: "退出登录 (demo)", // TODO verify
    reviewProfileDemo: "重新核对资料设置 (demo)", // TODO verify
    servicesTitle: "您的服务", // TODO verify
    comingSoonToast: "「{name}」功能将在下一阶段（Phase 02）开放", // TODO verify
    previewBadge: "界面预览 (Preview)", // TODO verify
    chatInputPlaceholder: "向会员服务团队发送消息...", // TODO verify
    chatSend: "发送", // TODO verify
    chatAutoReply: "已收到，服务团队已记录您的演示消息。", // TODO verify
    rsvpAction: "确认参加", // TODO verify
    rsvpedLabel: "已报名", // TODO verify
    likeAction: "赞", // TODO verify
    nav: {
      home: "首页", // TODO verify
      chats: "聊天", // TODO verify
      events: "活动", // TODO verify
      feed: "动态", // TODO verify
      me: "我", // TODO verify
    },
    services: {
      schedule: "课程表", // TODO verify
      attendance: "考勤记录", // TODO verify
      documents: "学习资料", // TODO verify
      group: "我的小组", // TODO verify
      members: "会员通讯录", // TODO verify
      card: "电子学员证", // TODO verify
    },
  },
  demoNav: {
    trigger: "浏览全部页面", // TODO verify
    title: "切换浏览所有页面", // TODO verify
    subtitle: "可直接跳转至任意页面检查布局与组件（Demo 开放模式）", // TODO verify
    groups: {
      access: "登录与资格状态", // TODO verify
      onboarding: "首次资料设置（第 1–5 步）", // TODO verify
      recovery: "其他状态页面", // TODO verify
      portal: "会员首页", // TODO verify
    },
    items: {
      login: "登录 (/login)", // TODO verify
      verify: "验证码 (/verify)", // TODO verify
      pending: "等待审核 (/status/pending)", // TODO verify
      notInvited: "暂未受邀 (/status/not-invited)", // TODO verify
      suspended: "账号已停用 (/status/suspended)", // TODO verify
      welcome: "欢迎新会员 (/welcome)", // TODO verify
      basic: "1. 基本信息", // TODO verify
      work: "2. 职业信息", // TODO verify
      interests: "3. 兴趣与需求", // TODO verify
      review: "4. 核对资料", // TODO verify
      done: "设置完成 (/onboarding/done)", // TODO verify
      saveError: "保存失败 (/onboarding/save-error)", // TODO verify
      resume: "继续上次草稿 (/onboarding/resume)", // TODO verify
      returning: "老会员回访 (/onboarding/returning)", // TODO verify
      home: "会员首页 (/home)", // TODO verify
      chats: "消息与会话 (/chats)", // TODO verify
    },
  },
  previewCard: {
    title: "实时学员证预览", // TODO verify
    subtitle: "随您填写的内容实时更新", // TODO verify
    workUnset: "尚未填写职业信息", // TODO verify
    interestsUnset: "尚未填写兴趣与简介", // TODO verify
    visibilityPublic: "对已批准俱乐部会员展示", // TODO verify
    visibilityPrivate: "不列入会员名录",
  },
  stepNames: {
    basic: "个人资料",
    work: "职业",
    interests: "兴趣",
    review: "确认",
  },
  chat: {
    pageTitle: "消息",
    pageSubtitle: "您的专属礼宾沟通与班级群聊",
    mobileTitle: "消息",
    listTitle: "会话列表",
    searchThreadsPlaceholder: "搜索会话",
    pinnedSection: "您的专属服务团队",
    allThreadsSection: "全部会话",
    pinnedLabel: "置顶",
    unreadBadge: "条未读",
    settingsButton: "聊天设置",
    searchInThreadButton: "搜聊天记录",
    searchInThreadPlaceholder: "在此会话中搜索消息...",
    searchClear: "清除搜索",
    searchResultCount: "条匹配消息",
    emptyThreadsTitle: "未找到匹配的会话",
    emptyThreadsBody: "请尝试其他关键词或清除筛选条件。",
    backToInbox: "返回会话列表",
    composerPlaceholder: "输入消息...",
    composerHint: "支持直接发送图片与 PDF 文档",
    attachButton: "添加图片或文档",
    attachPhotoOption: "发送图片",
    attachFileOption: "发送 PDF 文档",
    sendButton: "发送消息",
    readOnlyNotice:
      "此频道仅用于接收课程公告与日程安排。如有疑问可随时联系 C2T 专属服务团队。",
    sentStatus: "已发送",
    readStatus: "已读",
    recalledText: "您撤回了一条消息",
    messageActionsLabel: "消息操作",
    copyMessageAction: "复制消息",
    copiedToast: "已复制消息",
    recallMessageAction: "撤回消息",
    deleteLocalAction: "仅从本机删除",
    recallDialogTitle: "确认撤回消息",
    recallDialogBody:
      "此消息将从所有参与者的聊天视图中移除，并显示为已撤回状态。",
    recallConfirm: "确认撤回",
    deleteDialogTitle: "仅从您的设备删除",
    deleteDialogBody: "此操作仅清除您本地设备上的记录，对方仍可正常查看。",
    deleteConfirm: "仅本地删除",
    cancel: "取消",
    helpCenterShortcut: "会员服务中心 (Help Center)",
    helpCenterOpenTicket: "提交服务请求",
    helpCenterModalTitle: "提交 Help Center 服务工单",
    helpCenterModalSubtitle:
      "您的专属客户经理与礼宾团队将受理此请求并生成可追踪的服务编号。",
    helpCategoryLabel: "服务类别",
    helpSubjectLabel: "主题",
    helpSubjectPlaceholder: "例如：申请课程讲义或同学引荐协调",
    helpDetailLabel: "补充说明",
    helpDetailPlaceholder: "请说明期望时间、翻译协助需求或对接背景。",
    helpSubmit: "提交给服务团队",
    helpTicketBadge: "服务工单",
    helpCategories: {
      concierge: "专属经理与翻译协调",
      program: "课程日程与讲义资料",
      matching: "商务对接与资源引荐",
      logistics: "行程安排与企业参访",
    },
    settingsTitle: "聊天设置",
    settingsSubtitle: "管理通知提醒、共享文件以及会话权限。",
    muteLabel: "消息免打扰",
    muteHelp: "新消息仍会保留在记录中，但不再弹出提示。",
    mutedBadge: "已静音",
    tabs: {
      overview: "概览",
      media: "媒体与文件",
      permissions: "权限",
    },
    overviewMembersLabel: "参与成员",
    overviewChannelTypeLabel: "频道类型",
    overviewPinnedNoteLabel: "服务标准",
    overviewPinnedNoteValue: "专属客户经理直连，并自动同步会员服务记录",
    emptyMedia: "此会话暂无共享的图片或文档。",
    permissionItems: {
      memberMessaging: "支持发送消息、图片及 PDF 文档",
      memberReadOnly: "仅支持阅读官方公告与下载资料",
      recallPolicy: "会员可依据俱乐部规则撤回本人发送的消息",
      conciergeEscalation: "服务请求将自动关联至 Help Center 工单跟踪",
    },
    fileAttachedToast: "已附加文件",
    ticketCreatedToast: "已提交服务工单",
  },
};
