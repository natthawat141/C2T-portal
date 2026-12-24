import { Buffer, randomUUID } from "./fixture-runtime.mjs";

const route = "/api/v1/support/requests";
const categories = new Set(["programme", "account", "membership", "other"]);
const statuses = new Set(["received", "in_progress", "resolved"]);

function send(response, status, data, type = "application/json") {
  response.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(data));
}

function problem(response, status, code) {
  send(
    response,
    status,
    { type: "about:blank", title: code, status, code },
    "application/problem+json",
  );
}

async function jsonBody(request) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length <= 12000) chunks.push(chunk);
  }
  if (length > 12000) return null;
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return null;
  }
}

export function createSupportMockMiddleware({ resolveMembership }) {
  const requests = [];

  return async (request, response, next) => {
    const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
    if (pathname !== route && !pathname.startsWith(`${route}/`)) return next();
    const member = resolveMembership(request);
    if (!member) return problem(response, 401, "session_required");
    if (member.status !== "approved" || !member.memberId) {
      return problem(response, 403, "membership_required");
    }
    const canManage = member.role === "care";
    if (pathname === route && request.method === "GET") {
      const items = requests
        .filter((item) => canManage || item.memberId === member.memberId)
        .map((item) =>
          canManage ? { ...item.data, senderName: item.senderName } : item.data,
        );
      return send(response, 200, { items, canManage });
    }
    const shouldUpdate = pathname !== route && request.method === "PATCH";
    const shouldCreate = pathname === route && request.method === "POST";
    if (!shouldUpdate && !shouldCreate) {
      response.setHeader("Allow", pathname === route ? "GET, POST" : "PATCH");
      return problem(response, 405, "method_not_allowed");
    }

    try {
      if (shouldUpdate && !canManage)
        return problem(response, 403, "care_role_required");
      if (shouldCreate && canManage)
        return problem(response, 403, "member_role_required");
      const input = await jsonBody(request);
      if (shouldUpdate) {
        const ticket = requests.find(
          (item) => item.data.id === pathname.slice(route.length + 1),
        );
        if (!ticket) return problem(response, 404, "request_not_found");
        if (!statuses.has(input?.status))
          return problem(response, 422, "invalid_request_status");
        ticket.data = { ...ticket.data, status: input.status };
        return send(response, 200, {
          ...ticket.data,
          senderName: ticket.senderName,
        });
      }
      const subject =
        typeof input?.subject === "string" ? input.subject.trim() : "";
      const description =
        typeof input?.description === "string" ? input.description.trim() : "";
      if (
        !subject ||
        subject.length > 120 ||
        !description ||
        description.length > 3000 ||
        (input?.language !== undefined &&
          !["th", "en", "zh"].includes(input.language)) ||
        !categories.has(input?.category)
      ) {
        return problem(response, 422, "invalid_support_request");
      }
      const clientRequestId = input.clientRequestId;
      if (clientRequestId !== undefined) {
        if (
          typeof clientRequestId !== "string" ||
          !/^[a-f0-9-]{36}$/i.test(clientRequestId)
        )
          return problem(response, 422, "invalid_request_id");
        const original = requests.find(
          (r) =>
            r.memberId === member.memberId &&
            r.data.clientRequestId === clientRequestId,
        )?.data;
        if (original) {
          if (
            original.category !== input.category ||
            original.description !== description ||
            original.subject !== subject ||
            original.language !== (input.language ?? "th")
          )
            return problem(response, 409, "request_changed");
          return send(response, 201, original);
        }
      }
      const id = randomUUID();
      const data = {
        id,
        clientRequestId,
        reference: `CUW-${id.slice(0, 8).toUpperCase()}`,
        category: input.category,
        language: input.language ?? "th",
        subject,
        description,
        status: "received",
        createdAt: new Date().toISOString(),
      };
      requests.unshift({
        memberId: member.memberId,
        senderName: member.displayName || member.registeredName || "Member",
        data,
      });
      return send(response, 201, data);
    } catch {
      if (!response.headersSent)
        return problem(response, 400, "invalid_request");
      response.end();
    }
  };
}
