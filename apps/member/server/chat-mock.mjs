import { socialDirectory } from "./social.mjs";
import { Buffer, randomUUID } from "./fixture-runtime.mjs";
import { createChatFixtures } from "./mock-fixtures.mjs";

const PAGE_SIZE = 20;
const ATTACHMENT_LIMIT = 10 * 1024 * 1024;
const STORAGE_LIMIT = 80 * 1024 * 1024;
const MAX_TEXT = 4000;
const CLIENT_MESSAGE_ID = /^[A-Za-z0-9_-]{1,128}$/;
const STICKERS = new Set([
  "hello",
  "thanks",
  "ok",
  "great",
  "welcome",
  "yes",
  "meet",
  "cheers",
  "agree",
  "done",
  "nice",
  "bye",
]);
const EMOJI = ["👍", "❤️", "😂", "🙌", "🎉", "👏"];
const FILE_TYPES = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  pdf: "application/pdf",
  txt: "text/plain",
};

function decorateRoom(room) {
  return {
    ...room,
    seedReadThrough: Math.max(0, room.messages.length - room.unread),
    seedMessageCount: room.messages.length,
    readBy: new Map(),
    mutedBy: new Set(),
    pinOverrides: new Map(),
    nicknames: new Map(),
    attachments: new Map(),
  };
}

function sameSendPayload(message, payload) {
  return (
    message.originalText === payload.text &&
    message.originalStickerId === payload.stickerId &&
    message.originalAttachmentId === payload.attachmentId &&
    message.replyToId === payload.replyToId
  );
}

function humanSender(viewer, message) {
  if (!message.authorId) return message.sender;
  if (message.authorId === viewer.id) return "member";
  return message.senderRole === "care" ? "team" : "participant";
}

function getPreview(room, message) {
  if (!message) return undefined;
  if (message.text) return message.text;
  if (message.stickerId) return "Sent a sticker";
  return room.attachments.get(message.attachmentId)?.name ?? "";
}

function showReply(room, id, viewer) {
  if (!id) return undefined;
  const source = room.messages.find((message) => message.id === id);
  if (!source || source.hiddenBy?.has(viewer.id)) return undefined;
  return {
    id,
    senderName: source.senderName,
    text: source.deletedAt ? "" : (getPreview(room, source) ?? ""),
    stickerId: source.deletedAt ? undefined : source.stickerId,
    deletedAt: source.deletedAt,
  };
}

function showAttachment(file) {
  return {
    id: file.id,
    name: file.name,
    mimeType: file.mimeType,
    size: file.bytes.byteLength,
  };
}

function showMessage(room, viewer, message) {
  const summary = {
    id: message.id,
    authorId: message.authorId,
    clientMessageId:
      message.authorId === viewer.id ? message.clientMessageId : undefined,
    sender: humanSender(viewer, message),
    senderName: message.senderName,
    text: message.deletedAt ? "" : message.text,
    createdAt: message.createdAt,
    editedAt: message.editedAt,
    deletedAt: message.deletedAt,
  };

  if (!message.deletedAt) {
    summary.stickerId = message.stickerId;
    const file = room.attachments.get(message.attachmentId);
    summary.attachment = file ? showAttachment(file) : undefined;
    summary.replyTo = showReply(room, message.replyToId, viewer);
    summary.reactions = EMOJI.flatMap((emoji) => {
      const atEmoji = message.reactions?.get(emoji);
      return atEmoji?.size
        ? [{ emoji, count: atEmoji.size, reacted: atEmoji.has(viewer.id) }]
        : [];
    });
  }
  return summary;
}

function safeAttachmentName(request) {
  const value = request.headers["x-cuw-file-name"];
  if (typeof value !== "string") return undefined;
  try {
    const filename = decodeURIComponent(value).trim();
    return filename &&
      filename.length <= 180 &&
      !/[\x00-\x1f\x7f/\\]/u.test(filename)
      ? filename
      : undefined;
  } catch {
    return undefined;
  }
}

function matchesFileType(bytes, mimeType) {
  switch (mimeType) {
    case "image/png":
      return bytes
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    case "image/jpeg":
      return bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
    case "image/gif":
      return ["GIF87a", "GIF89a"].includes(bytes.toString("ascii", 0, 6));
    case "image/webp":
      return (
        bytes.toString("ascii", 0, 4) === "RIFF" &&
        bytes.toString("ascii", 8, 12) === "WEBP"
      );
    case "application/pdf":
      return bytes.toString("ascii", 0, 5) === "%PDF-";
    case "text/plain":
      try {
        new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        return !bytes.includes(0);
      } catch {
        return false;
      }
    default:
      return false;
  }
}

export function createChatMock({
  now,
  listApprovedMembers = () => [],
  network,
  json,
  readJson,
  readBytes,
  problem,
  notFound,
  methodNotAllowed,
}) {
  const roomsByCohort = new Map();
  const roomsByMember = new Map();
  const directRooms = new Map();
  const groupsByMember = new Map();
  let usedAttachmentBytes = 0;

  function ownRoomsFor(memberId, shared) {
    if (!roomsByMember.has(memberId)) {
      const fixtures = createChatFixtures(now());
      const wang = fixtures.find((room) => room.id === "direct-wang");
      wang.participants = [memberId, "wang-li"];
      wang.messages.push({
        id: "wang-thanks",
        sender: "participant",
        senderName: "Wang Li",
        text: "谢谢你的帮助！",
        createdAt: new Date(now() - 45 * 60000).toISOString(),
      });
      roomsByMember.set(
        memberId,
        fixtures
          .filter(
            (room) => !shared || ["concierge", "direct"].includes(room.kind),
          )
          .map((room) => decorateRoom({ ...room, ownerId: memberId })),
      );
    }
    return roomsByMember.get(memberId);
  }

  function roomsFor(viewer) {
    if (viewer.role === "care") {
      return membersFor(viewer).map((member) =>
        ownRoomsFor(member.id, true).find((room) => room.kind === "concierge"),
      );
    }
    const ownRooms = ownRoomsFor(viewer.id, viewer.shared);
    if (!viewer.shared) return ownRooms;
    const accessibleDirect = (room) => {
      const other = room.participants?.find((id) => id !== viewer.id);
      return !other || !network || network.canMessage(viewer.id, other);
    };
    if (!roomsByCohort.has(viewer.cohortLabel)) {
      roomsByCohort.set(
        viewer.cohortLabel,
        createChatFixtures(now())
          .filter((room) =>
            ["cohort", "subgroup", "announcement"].includes(room.kind),
          )
          .map(decorateRoom),
      );
    }
    const sharedRooms = roomsByCohort
      .get(viewer.cohortLabel)
      .filter(
        (room) => room.kind !== "subgroup" || viewer.groupIds.includes(room.id),
      );
    return [
      ...ownRooms.filter(accessibleDirect),
      ...sharedRooms,
      ...(groupsByMember.get(viewer.id) ?? []).filter(
        (room) =>
          !room.memberIds.some((id) => network?.isBlocked(viewer.id, id)),
      ),
      ...[...directRooms.values()].filter(
        (room) =>
          room.participants.includes(viewer.id) && accessibleDirect(room),
      ),
    ];
  }

  function directoryFor(viewer) {
    const examples =
      viewer.shared && viewer.role !== "care"
        ? socialDirectory.map(({ id, displayName }) => ({ id, displayName }))
        : [];
    return [...listApprovedMembers(), ...examples];
  }

  function membersFor(viewer) {
    return directoryFor(viewer)
      .filter(
        (member) =>
          viewer.role === "care" ||
          !network ||
          network.canMessage(viewer.id, member.id),
      )
      .filter((member) => member.id !== viewer.id)
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  }

  function publicRoomId(room, viewer) {
    return viewer.role === "care" && room.kind === "concierge"
      ? `care-${room.ownerId}`
      : room.id;
  }

  function showRoom(room, viewer) {
    const participantId =
      viewer.role === "care"
        ? room.ownerId
        : room.participants?.find((id) => id !== viewer.id);
    const participant = participantId
      ? membersFor(viewer).find((member) => member.id === participantId)
      : undefined;
    let participants;
    if (room.memberIds) {
      const directory = new Map(
        directoryFor(viewer).map((member) => [member.id, member]),
      );
      participants = room.memberIds
        .map((id) => directory.get(id))
        .filter(Boolean);
    }
    const last = room.messages.findLast(
      (message) => !message.deletedAt && !message.hiddenBy?.has(viewer.id),
    );
    const readThrough =
      room.readBy.get(viewer.id) ??
      (viewer.role === "care" ? room.seedMessageCount : room.seedReadThrough);
    const unreadMessages = room.messages
      .slice(readThrough)
      .filter(
        (message) =>
          !message.deletedAt &&
          !message.hiddenBy?.has(viewer.id) &&
          message.authorId !== viewer.id,
      );
    return {
      id: publicRoomId(room, viewer),
      title: participant?.displayName ?? room.title,
      description:
        viewer.role === "care"
          ? "Private member care conversation"
          : room.description,
      kind: room.kind,
      pinned: room.pinOverrides.get(viewer.id) ?? room.pinned,
      nickname: room.nicknames.get(viewer.id),
      participants,
      readOnly: room.readOnly,
      unread: unreadMessages.length,
      firstUnreadId: unreadMessages[0]?.id,
      muted: room.mutedBy.has(viewer.id),
      lastMessage: last
        ? {
            id: last.id,
            text: getPreview(room, last),
            createdAt: last.createdAt,
          }
        : undefined,
      participant,
    };
  }

  function listMessages(response, room, viewer, cursor) {
    const end =
      cursor === null
        ? room.messages.length
        : room.messages.findIndex((message) => message.id === cursor);
    if (end < 0) {
      throw problem(
        400,
        "invalid_cursor",
        "Invalid cursor",
        "Request the latest page and use its next cursor.",
      );
    }
    const visible = room.messages
      .slice(0, end)
      .filter((message) => !message.hiddenBy?.has(viewer.id));
    const start = Math.max(0, visible.length - PAGE_SIZE);
    json(response, 200, {
      firstUnreadId: showRoom(room, viewer).firstUnreadId,
      items: visible
        .slice(start)
        .map((message) => showMessage(room, viewer, message)),
      nextCursor: start > 0 ? visible[start].id : null,
      hiddenIds: room.messages
        .filter((message) => message.hiddenBy?.has(viewer.id))
        .map((message) => message.id),
      recalledIds: room.messages
        .filter(
          (message) => message.deletedAt && !message.hiddenBy?.has(viewer.id),
        )
        .map((message) => message.id),
    });
  }

  function invalidMessage(detail) {
    throw problem(422, "invalid_message", "Invalid message", detail);
  }

  function chatLabel(value, maxLength) {
    if (
      typeof value !== "string" ||
      /[\x00-\x1F\x7F]/u.test(value) ||
      [...value].length > maxLength
    )
      invalidMessage(
        `Supply a single line of at most ${maxLength} characters.`,
      );
    return value.trim();
  }

  function createGroup(viewer, input) {
    const title = chatLabel(input?.title, 60);
    const ids = input?.memberIds;
    if (
      !title ||
      !Array.isArray(ids) ||
      ids.length < 1 ||
      ids.length > 49 ||
      new Set(ids).size !== ids.length ||
      ids.includes(viewer.id) ||
      ids.some((id) => typeof id !== "string" || !id)
    )
      invalidMessage("Choose a group name and 1 to 49 distinct other members.");

    const available = new Set(membersFor(viewer).map((member) => member.id));
    if (
      ids.some(
        (id) =>
          !available.has(id) ||
          ids.some((other) => network?.isBlocked(id, other)),
      )
    )
      throw notFound();

    const room = decorateRoom({
      id: `group-${randomUUID()}`,
      title,
      kind: "subgroup",
      description: "",
      pinned: false,
      readOnly: false,
      unread: 0,
      memberIds: [viewer.id, ...ids],
      messages: [],
    });
    for (const id of room.memberIds) {
      if (!groupsByMember.has(id)) groupsByMember.set(id, []);
      groupsByMember.get(id).push(room);
    }
    return room;
  }

  function requireWritable(room) {
    if (room.readOnly)
      throw problem(
        403,
        "thread_read_only",
        "Forbidden",
        "This conversation is read-only.",
      );
  }

  function textValue(value) {
    if (value === undefined) return "";
    if (typeof value !== "string" || [...value.trim()].length > MAX_TEXT) {
      invalidMessage(`Supply at most ${MAX_TEXT} characters of text.`);
    }
    return value.trim();
  }

  async function submitMessage(request, response, room, viewer) {
    requireWritable(room);
    const input = await readJson(request);
    const id = input?.clientMessageId;
    const text = textValue(input?.text);
    const { stickerId, attachmentId, replyToId } = input ?? {};
    if (
      typeof id !== "string" ||
      !CLIENT_MESSAGE_ID.test(id) ||
      (!text && !stickerId && !attachmentId) ||
      (stickerId !== undefined && !STICKERS.has(stickerId)) ||
      (attachmentId !== undefined && typeof attachmentId !== "string") ||
      (replyToId !== undefined && typeof replyToId !== "string")
    ) {
      invalidMessage(
        "Supply a message identifier and text, a supported sticker, or an attachment.",
      );
    }

    const payload = { text, stickerId, attachmentId, replyToId };
    const existing = room.messages.find(
      (message) =>
        message.authorId === viewer.id && message.clientMessageId === id,
    );
    if (existing) {
      if (existing.hiddenBy?.has(viewer.id)) throw notFound();
      if (!sameSendPayload(existing, payload)) {
        throw problem(
          409,
          "message_id_conflict",
          "Message identifier already used",
          "Retry the same message with its original content.",
        );
      }
      json(response, 200, showMessage(room, viewer, existing));
      return;
    }

    const attachment = attachmentId
      ? room.attachments.get(attachmentId)
      : undefined;
    if (
      attachmentId &&
      (!attachment || attachment.authorId !== viewer.id || attachment.messageId)
    ) {
      invalidMessage(
        "Upload an attachment to this conversation before sending it.",
      );
    }
    if (
      replyToId &&
      !room.messages.some(
        (message) =>
          message.id === replyToId &&
          !message.deletedAt &&
          !message.hiddenBy?.has(viewer.id),
      )
    ) {
      invalidMessage(
        "The original message is unavailable in this conversation.",
      );
    }

    const message = {
      id: randomUUID(),
      authorId: viewer.id,
      clientMessageId: id,
      senderName: viewer.role === "care" ? "C2T Concierge" : viewer.displayName,
      senderRole: viewer.role,
      text,
      stickerId,
      attachmentId,
      replyToId,
      originalText: text,
      originalStickerId: stickerId,
      originalAttachmentId: attachmentId,
      createdAt: new Date(now()).toISOString(),
    };
    room.messages.push(message);
    if (attachment) attachment.messageId = message.id;
    json(response, 201, showMessage(room, viewer, message));
  }

  async function mutateMessage(
    request,
    response,
    room,
    viewer,
    messageId,
    action,
  ) {
    const message = room.messages.find((item) => item.id === messageId);
    if (!message) throw notFound();

    if (action === "hide") {
      if (request.method !== "DELETE") methodNotAllowed(response, ["DELETE"]);
      requireWritable(room);
      message.hiddenBy ??= new Set();
      message.hiddenBy.add(viewer.id);
      response.writeHead(204, { "Cache-Control": "no-store" });
      response.end();
      return;
    }
    if (message.hiddenBy?.has(viewer.id)) throw notFound();
    if (!action) {
      if (!["PATCH", "DELETE"].includes(request.method))
        methodNotAllowed(response, ["PATCH", "DELETE"]);
      requireWritable(room);
      if (message.authorId !== viewer.id) {
        throw problem(
          403,
          "message_not_owned",
          "Forbidden",
          "Only the sender can change this message.",
        );
      }
      if (request.method === "DELETE") {
        if (!message.deletedAt) {
          message.deletedAt = new Date(now()).toISOString();
          message.text = "";
          message.stickerId = undefined;
          message.reactions = undefined;
          const file = room.attachments.get(message.attachmentId);
          if (file) usedAttachmentBytes -= file.bytes.byteLength;
          room.attachments.delete(message.attachmentId);
          message.attachmentId = undefined;
        }
      } else {
        if (message.deletedAt) throw notFound();
        const input = await readJson(request);
        const text = textValue(input?.text);
        if (!text && !message.stickerId && !message.attachmentId)
          invalidMessage("Supply text for this message.");
        if (message.text !== text) {
          message.text = text;
          message.editedAt = new Date(now()).toISOString();
        }
      }
    } else if (action === "reaction") {
      if (request.method !== "PUT") methodNotAllowed(response, ["PUT"]);
      requireWritable(room);
      if (message.deletedAt) throw notFound();
      const input = await readJson(request);
      if (!EMOJI.includes(input?.emoji) || typeof input?.active !== "boolean") {
        invalidMessage("Use a supported reaction and an active setting.");
      }
      message.reactions ??= new Map();
      if (!message.reactions.has(input.emoji))
        message.reactions.set(input.emoji, new Set());
      const reactors = message.reactions.get(input.emoji);
      if (input.active) reactors.add(viewer.id);
      else reactors.delete(viewer.id);
    } else {
      throw notFound();
    }
    json(response, 200, showMessage(room, viewer, message));
  }

  async function attachmentRoute(
    request,
    response,
    room,
    viewer,
    attachmentId,
  ) {
    if (attachmentId) {
      if (request.method !== "GET") methodNotAllowed(response, ["GET"]);
      const file = room.attachments.get(attachmentId);
      if (
        !file ||
        (!file.messageId && file.authorId !== viewer.id) ||
        (file.messageId &&
          room.messages
            .find((message) => message.id === file.messageId)
            ?.hiddenBy?.has(viewer.id))
      )
        throw notFound();
      response.writeHead(200, {
        "Cache-Control": "no-store",
        "Content-Type": file.mimeType,
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name).replace(/[!'()*]/g, (char) => "%" + char.charCodeAt(0).toString(16))}`,
        "Content-Length": file.bytes.byteLength,
        "X-Content-Type-Options": "nosniff",
      });
      response.end(file.bytes);
      return;
    }

    if (request.method !== "POST") methodNotAllowed(response, ["POST"]);
    requireWritable(room);
    const name = safeAttachmentName(request);
    const mimeType =
      name && name.lastIndexOf(".") > 0
        ? FILE_TYPES[name.split(".").at(-1)?.toLowerCase()]
        : undefined;
    const claimed = request.headers["content-type"]?.split(";")[0];
    if (
      !name ||
      !mimeType ||
      (claimed &&
        claimed !== mimeType &&
        claimed !== "application/octet-stream")
    ) {
      throw problem(
        415,
        "attachment_type",
        "Unsupported attachment",
        "Attach a PNG, JPEG, GIF, WebP, PDF or TXT file.",
      );
    }
    const bytes = await readBytes(request, ATTACHMENT_LIMIT);
    if (!bytes.length || !matchesFileType(bytes, mimeType)) {
      throw problem(
        415,
        "attachment_type",
        "Unsupported attachment",
        "The file content does not match the allowed attachment type.",
      );
    }
    const staged = [...room.attachments.values()].filter(
      (file) => file.authorId === viewer.id && !file.messageId,
    );
    const reclaimedBytes = staged.reduce(
      (total, file) => total + file.bytes.byteLength,
      0,
    );
    if (
      usedAttachmentBytes - reclaimedBytes + bytes.byteLength >
      STORAGE_LIMIT
    ) {
      throw problem(
        503,
        "attachment_capacity",
        "Attachment storage unavailable",
        "The local preview attachment limit has been reached.",
      );
    }
    for (const file of staged) room.attachments.delete(file.id);
    const file = {
      id: randomUUID(),
      authorId: viewer.id,
      name,
      mimeType,
      bytes,
    };
    room.attachments.set(file.id, file);
    usedAttachmentBytes += file.bytes.byteLength;
    json(response, 201, showAttachment(file));
  }

  return async (request, response, url, path, viewer) => {
    if (path.length === 1 && path[0] === "members") {
      if (request.method !== "GET") methodNotAllowed(response, ["GET"]);
      json(response, 200, viewer.role === "care" ? [] : membersFor(viewer));
      return;
    }

    if (path[0] !== "threads") throw notFound();
    if (path.length === 1) {
      if (request.method !== "GET") methodNotAllowed(response, ["GET"]);
      json(
        response,
        200,
        roomsFor(viewer).map((room) => showRoom(room, viewer)),
      );
      return;
    }

    if (path.length === 2 && path[1] === "group") {
      if (request.method !== "POST") methodNotAllowed(response, ["POST"]);
      if (viewer.role === "care" || !viewer.shared) throw notFound();
      const room = createGroup(viewer, await readJson(request));
      json(response, 201, showRoom(room, viewer));
      return;
    }

    if (path.length === 2 && path[1] === "direct") {
      if (request.method !== "POST") methodNotAllowed(response, ["POST"]);
      if (viewer.role === "care") throw notFound();
      const input = await readJson(request);
      const target = membersFor(viewer).find(
        (member) => member.id === input?.memberId,
      );
      if (!target) throw notFound();
      if (target.id === "wang-li") {
        const existing = roomsFor(viewer).find(
          (room) => room.id === "direct-wang",
        );
        if (!existing) throw notFound();
        json(response, 200, showRoom(existing, viewer));
        return;
      }
      const participants = [viewer.id, target.id].sort();
      const key = participants.join(":");
      let room = directRooms.get(key);
      if (!room) {
        room = decorateRoom({
          id: `direct-${randomUUID()}`,
          title: "Direct message",
          kind: "direct",
          description: "Private member conversation",
          pinned: false,
          readOnly: false,
          unread: 0,
          participants,
          messages: [],
        });
        directRooms.set(key, room);
      }
      json(response, 200, showRoom(room, viewer));
      return;
    }

    const room = roomsFor(viewer).find(
      (item) => publicRoomId(item, viewer) === path[1],
    );
    if (!room) throw notFound();
    const [, , collection, item, action] = path;

    if (collection === "messages") {
      if (!item && path.length === 3) {
        if (request.method === "GET")
          listMessages(response, room, viewer, url.searchParams.get("cursor"));
        else if (request.method === "POST")
          await submitMessage(request, response, room, viewer);
        else methodNotAllowed(response, ["GET", "POST"]);
        return;
      }
      if (item && path.length <= 5 && action !== "hide") {
        const scope = url.searchParams.get("scope") ?? "everyone";
        if (
          scope !== "everyone" &&
          (scope !== "me" || action || request.method !== "DELETE")
        ) {
          invalidMessage("Use scope=me or scope=everyone for deletion.");
        }
        await mutateMessage(
          request,
          response,
          room,
          viewer,
          item,
          scope === "me" ? "hide" : action,
        );
        return;
      }
    }
    if (collection === "attachments" && path.length <= 4) {
      await attachmentRoute(request, response, room, viewer, item);
      return;
    }
    if (collection === "read" && path.length === 3) {
      if (request.method !== "PUT") methodNotAllowed(response, ["PUT"]);
      const through = url.searchParams.get("through");
      const end =
        through === null
          ? room.messages.length
          : room.messages.findIndex(
              (m) => m.id === through && !m.hiddenBy?.has(viewer.id),
            ) + 1;
      if (through !== null && !end) throw notFound();
      const previous =
        room.readBy.get(viewer.id) ??
        (viewer.role === "care" ? room.seedMessageCount : room.seedReadThrough);
      room.readBy.set(viewer.id, Math.max(previous, end));
      response.writeHead(204, { "Cache-Control": "no-store" });
      response.end();
      return;
    }
    if (collection === "pin" && path.length === 3) {
      if (request.method !== "PUT") methodNotAllowed(response, ["PUT"]);
      const input = await readJson(request);
      if (typeof input?.pinned !== "boolean")
        invalidMessage("Choose a pin setting.");
      if (input.pinned === room.pinned) room.pinOverrides.delete(viewer.id);
      else room.pinOverrides.set(viewer.id, input.pinned);
      json(response, 200, showRoom(room, viewer));
      return;
    }
    if (collection === "nickname" && path.length === 3) {
      if (room.kind !== "direct") throw notFound();
      if (request.method !== "PUT") methodNotAllowed(response, ["PUT"]);
      const input = await readJson(request);
      const nickname = chatLabel(input?.nickname, 40);
      if (nickname) room.nicknames.set(viewer.id, nickname);
      else room.nicknames.delete(viewer.id);
      json(response, 200, showRoom(room, viewer));
      return;
    }
    if (collection === "mute" && path.length === 3) {
      if (request.method !== "PUT") methodNotAllowed(response, ["PUT"]);
      const input = await readJson(request);
      if (typeof input?.muted !== "boolean")
        invalidMessage("Choose a mute setting.");
      if (input.muted) room.mutedBy.add(viewer.id);
      else room.mutedBy.delete(viewer.id);
      json(response, 200, showRoom(room, viewer));
      return;
    }
    throw notFound();
  };
}
