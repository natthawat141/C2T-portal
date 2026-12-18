const DAY = 86_400_000;

export function createProgrammeFixtures(now) {
  const bangkokHour = (days, hour) => {
    const date = new Date(now + days * DAY);
    // Set the local date before translating the hour back to UTC.
    const bangkok = new Date(date.getTime() + 7 * 3_600_000);
    bangkok.setUTCHours(hour, 0, 0, 0);
    return new Date(bangkok.getTime() - 7 * 3_600_000).toISOString();
  };

  const sessions = [
    {
      id: "programme-roundtable",
      title: "Sino–Thai Executive Roundtable",
      description:
        "A guided discussion on market entry, followed by introductions between members with shared interests.",
      startsAt: bangkokHour(2, 9),
      endsAt: bangkokHour(2, 12),
      venue: "Member lounge · Bangkok",
      speaker: "Programme team",
      documentIds: ["programme-roundtable-agenda"],
    },
    {
      id: "cross-border-strategy",
      title: "Cross-border Growth Strategy",
      description:
        "A practical session on comparing business models, choosing a market entry approach and identifying local partners.",
      startsAt: bangkokHour(9, 13),
      endsAt: bangkokHour(9, 16),
      venue: "Programme classroom · Bangkok",
      documentIds: [],
    },
    {
      id: "founding-briefing",
      title: "Founding Cohort Briefing",
      description:
        "An introduction to the programme, the cohort and the member services available throughout the course.",
      startsAt: bangkokHour(-4, 9),
      endsAt: bangkokHour(-4, 11),
      venue: "Programme classroom · Bangkok",
      speaker: "Programme team",
      documentIds: [],
    },
  ];

  const documents = [
    {
      id: "programme-roundtable-agenda",
      title: "Roundtable agenda",
      description:
        "The discussion topics and preparation for the next session.",
      fileName: "roundtable-agenda.txt",
      mimeType: "text/plain",
      publishedAt: new Date(now - DAY).toISOString(),
      sessionId: "programme-roundtable",
      content: [
        "Sino–Thai Executive Roundtable",
        "",
        "09:00  Introductions",
        "09:30  Market entry discussion",
        "10:45  Member introductions and shared interests",
        "11:45  Follow-up actions",
        "",
        "Preparation: bring one question and one area where a local introduction would help.",
        "",
        "Sample document for the C2T Portal preview.",
        "",
      ].join("\n"),
    },
  ];

  return { sessions, documents };
}

export function createChatFixtures(now) {
  const time = (minutesAgo) =>
    new Date(now - minutesAgo * 60_000).toISOString();
  return [
    {
      id: "rm-concierge",
      title: "Member Concierge",
      description: "Private support from the C2T member team",
      kind: "concierge",
      pinned: true,
      readOnly: false,
      unread: 2,
      messages: [
        {
          id: "concierge-welcome",
          sender: "team",
          senderName: "C2T Concierge",
          text: "Welcome, Alex. How can we help you prepare for your first session?",
          createdAt: time(55),
        },
        {
          id: "concierge-reply",
          sender: "team",
          senderName: "C2T Concierge",
          text: "The roundtable agenda is now in My Programme. Let us know if you need any help.",
          createdAt: time(18),
        },
      ],
    },
    {
      id: "cohort-01",
      title: "Founding Cohort",
      description: "Discussion for members of your cohort",
      kind: "cohort",
      pinned: false,
      readOnly: false,
      unread: 1,
      messages: [
        {
          id: "cohort-welcome",
          sender: "team",
          senderName: "Programme Office",
          text: "We look forward to meeting everyone at the roundtable.",
          createdAt: time(31),
        },
      ],
    },
    {
      id: "group-a",
      title: "Group A",
      description: "Your small-group discussion",
      kind: "subgroup",
      pinned: false,
      readOnly: false,
      unread: 0,
      messages: [
        {
          id: "group-welcome",
          sender: "team",
          senderName: "Programme Office",
          text: "Use this thread to exchange questions with your discussion group.",
          createdAt: time(70),
        },
      ],
    },
    {
      id: "direct-wang",
      title: "Wang Li",
      description: "Member conversation",
      kind: "direct",
      pinned: false,
      readOnly: false,
      unread: 0,
      messages: [],
    },
    {
      id: "programme-announcements",
      title: "Programme Announcements",
      description: "Updates from the programme team",
      kind: "announcement",
      pinned: false,
      readOnly: true,
      unread: 1,
      messages: [
        {
          id: "announcement-agenda",
          sender: "system",
          senderName: "Programme Office",
          text: "The roundtable schedule and agenda are available in My Programme.",
          createdAt: time(36),
        },
      ],
    },
  ];
}
