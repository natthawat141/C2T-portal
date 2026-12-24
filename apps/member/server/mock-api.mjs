import { feedbackInput, questionInput } from "./programme-feedback.mjs";
import { Buffer, randomUUID } from "./fixture-runtime.mjs";
import { createAccessMockMiddleware } from "./accessMock.mjs";
import { createCommunityMockMiddleware } from "./community.mjs";
import { createSupportMockMiddleware } from "./supportMock.mjs";
import { getSocialNetwork } from "./social.mjs";
import { createChatMock } from "./chat-mock.mjs";
import { createProgrammeFixtures } from "./mock-fixtures.mjs";

const API_PATH = "/api/v1";
const BROWSER_COOKIE = "cuw_demo_session";
const MAX_JSON_BYTES = 16_384;
const DEMO_ID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

class HttpProblem extends Error {
  constructor(status, code, title, detail) {
    super(detail);
    this.status = status;
    this.code = code;
    this.title = title;
  }
}

function problem(status, code, title, detail) {
  return new HttpProblem(status, code, title, detail);
}

function json(response, status, body, contentType = "application/json") {
  response.writeHead(status, {
    "Cache-Control": "no-store",
    "Content-Type": `${contentType}; charset=utf-8`,
  });
  response.end(JSON.stringify(body));
}

function methodNotAllowed(response, allowed) {
  response.setHeader("Allow", allowed.join(", "));
  throw problem(
    405,
    "method_not_allowed",
    "Method not allowed",
    "Use an allowed HTTP method for this resource.",
  );
}

function notFound() {
  return problem(
    404,
    "not_found",
    "Resource not found",
    "The requested resource is unavailable.",
  );
}

function sendProblem(response, error) {
  const failure =
    error instanceof HttpProblem
      ? error
      : problem(
          500,
          "internal_error",
          "Internal server error",
          "The request could not be completed.",
        );
  json(
    response,
    failure.status,
    {
      type: `urn:cuw:problem:${failure.code}`,
      title: failure.title,
      status: failure.status,
      code: failure.code,
      detail: failure.message,
    },
    "application/problem+json",
  );
}

function demoCookie(request, cookieName) {
  const value = request.headers.cookie
    ?.split(";")
    .map((pair) => pair.trim())
    .find((pair) => pair.startsWith(`${cookieName}=`))
    ?.slice(cookieName.length + 1);
  return value && DEMO_ID.test(value) ? value : undefined;
}

function demoClientId(request, response) {
  const header = request.headers["x-cuw-demo-client"];
  if (typeof header === "string" && DEMO_ID.test(header)) {
    return `tab:${header}`;
  }

  const browser = demoCookie(request, BROWSER_COOKIE);
  if (browser) return `browser:${browser}`;

  const id = randomUUID();
  response.setHeader(
    "Set-Cookie",
    `${BROWSER_COOKIE}=${id}; Path=${API_PATH}; HttpOnly; SameSite=Lax`,
  );
  return `browser:${id}`;
}

function requireApprovedMember(request, resolveMembership) {
  const membership = resolveMembership(request);
  if (!membership) {
    throw problem(
      401,
      "session_required",
      "Unauthorized",
      "Sign in to access the member portal.",
    );
  }
  if (membership.status !== "approved" || !membership.memberId) {
    throw problem(
      403,
      "membership_required",
      "Forbidden",
      "An approved membership is required.",
    );
  }
  return membership;
}

async function readBytes(request, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    request.on("data", (chunk) => {
      size += chunk.byteLength;
      if (size <= limit) chunks.push(chunk);
    });
    request.on("end", () => {
      if (size > limit) {
        reject(
          problem(
            413,
            "body_too_large",
            "Request body too large",
            "The request exceeds the upload limit.",
          ),
        );
      } else {
        resolve(Buffer.concat(chunks));
      }
    });
    request.on("error", reject);
  });
}

async function readJson(request) {
  if (!request.headers["content-type"]?.startsWith("application/json")) {
    throw problem(
      415,
      "invalid_content_type",
      "Unsupported media type",
      "Use an application/json request body.",
    );
  }
  const payload = await readBytes(request, MAX_JSON_BYTES);
  try {
    return JSON.parse(payload.toString("utf8"));
  } catch {
    throw problem(
      400,
      "invalid_json",
      "Invalid JSON",
      "The request body must contain valid JSON.",
    );
  }
}

function programme(request, response, path, programmeData) {
  const { sessions, documents } = programmeData;
  const [kind, id, action] = path;
  if (kind === "sessions" && path.length <= 2) {
    if (request.method !== "GET") methodNotAllowed(response, ["GET"]);
    if (!id) {
      json(response, 200, sessions);
      return;
    }
    const session = sessions.find((item) => item.id === id);
    if (!session) throw notFound();
    json(response, 200, session);
    return;
  }
  if (kind !== "documents") throw notFound();
  if (path.length === 1) {
    if (request.method !== "GET") methodNotAllowed(response, ["GET"]);
    json(
      response,
      200,
      documents.map(({ content, ...document }) => document),
    );
    return;
  }
  if (path.length !== 3 || action !== "download") throw notFound();
  if (request.method !== "GET") methodNotAllowed(response, ["GET"]);
  const document = documents.find((item) => item.id === id);
  if (!document) throw notFound();
  response.writeHead(200, {
    "Cache-Control": "no-store",
    "Content-Disposition": `attachment; filename="${document.fileName}"`,
    "Content-Type": `${document.mimeType}; charset=utf-8`,
  });
  response.end(document.content);
}

async function serveReflection(request, response, reflections, key, closed) {
  if (request.method === "GET") {
    json(response, 200, reflections.get(key) ?? null);
    return;
  }
  if (request.method !== "PUT") methodNotAllowed(response, ["GET", "PUT"]);
  const input = await readJson(request);
  if (
    typeof input?.learning !== "string" ||
    typeof input.support !== "string" ||
    [input.improvement, input.questions].some(
      (value) =>
        value !== undefined &&
        (typeof value !== "string" || value.length > 1000),
    ) ||
    (input.rating != null &&
      (!Number.isInteger(input.rating) ||
        input.rating < 1 ||
        input.rating > 5)) ||
    input.learning.length > 1000 ||
    input.support.length > 1000 ||
    typeof input.contactRequested !== "boolean" ||
    !["draft", "submitted"].includes(input.status)
  ) {
    throw problem(
      400,
      "invalid_reflection",
      "Invalid reflection",
      "Check the answers and status.",
    );
  }

  const reflection = {
    learning: input.learning.trim(),
    improvement: input.improvement?.trim() ?? "",
    questions: input.questions?.trim() ?? "",
    rating: input.rating ?? null,
    support: input.support.trim(),
    contactRequested: input.contactRequested,
    status: input.status,
  };
  if (
    reflection.status === "submitted" &&
    !reflection.learning &&
    !reflection.support &&
    !reflection.improvement &&
    !reflection.questions &&
    !reflection.rating &&
    !reflection.contactRequested
  ) {
    throw problem(
      400,
      "empty_reflection",
      "Empty reflection",
      "Provide an answer or request contact.",
    );
  }

  const current = reflections.get(key);
  if (current?.status === "submitted") {
    if (JSON.stringify(current) !== JSON.stringify(reflection)) {
      throw problem(
        409,
        "reflection_submitted",
        "Reflection submitted",
        "This reflection has already been submitted.",
      );
    }
    json(response, 200, current);
    return;
  }

  if (closed())
    throw problem(
      409,
      "reflection_closed",
      "Round closed",
      "This round has closed.",
    );
  reflections.set(key, reflection);
  json(response, 200, reflection);
}

export function createPortalMockApi({
  now = Date.now,
  resolveMembership,
  listApprovedMembers,
} = {}) {
  const programmeData = createProgrammeFixtures(now());
  const reflections = new Map();
  const responses = new Map();
  // The mock assigns one weekly round per completed session.
  for (const session of programmeData.sessions) {
    session.reflectionClosesAt = new Date(
      Date.parse(session.endsAt) + 7 * 86400000,
    ).toISOString();
  }
  const chat = createChatMock({
    network: getSocialNetwork(resolveMembership ?? {}),
    now,
    listApprovedMembers,
    json,
    readJson,
    readBytes,
    problem,
    notFound,
    methodNotAllowed,
  });

  return async (request, response, next) => {
    const target = request.url ?? "/";
    if (!target.startsWith(`${API_PATH}/`)) {
      next();
      return;
    }

    try {
      const url = new URL(target, "http://localhost");
      const path = url.pathname
        .slice(API_PATH.length + 1)
        .split("/")
        .map(decodeURIComponent);
      const [feature, ...rest] = path;
      if (feature !== "programme" && feature !== "chat") throw notFound();

      const membership = resolveMembership
        ? requireApprovedMember(request, resolveMembership)
        : undefined;
      if (feature === "programme") {
        const [kind, sessionId, action] = rest;
        if (
          kind === "sessions" &&
          rest.length === 3 &&
          ["question", "feedback"].includes(action)
        ) {
          const session = programmeData.sessions.find(
            (item) => item.id === sessionId,
          );
          const pre = action === "question";
          if (
            !session ||
            (pre
              ? Date.parse(session.startsAt) <= now()
              : Date.parse(session.endsAt) > now())
          )
            throw notFound();
          const member =
            membership?.memberId ?? demoClientId(request, response);
          const key = JSON.stringify([member, sessionId, action]);
          if (request.method === "GET")
            return json(response, 200, responses.get(key) ?? null);
          if (request.method !== "PUT")
            methodNotAllowed(response, ["GET", "PUT"]);
          const input = await readJson(request);
          const value = pre ? questionInput(input) : feedbackInput(input);
          if (!value)
            throw problem(
              400,
              "invalid_response",
              "Invalid response",
              "Check your response.",
            );
          if (
            responses.has(key) &&
            JSON.stringify(responses.get(key)) !== JSON.stringify(value)
          )
            throw problem(
              409,
              "already_submitted",
              "Already submitted",
              "You have already submitted a response.",
            );
          responses.set(key, value);
          return json(response, 200, value);
        }
        if (
          kind === "sessions" &&
          action === "reflection" &&
          rest.length === 3
        ) {
          const session = programmeData.sessions.find(
            ({ id }) => id === sessionId,
          );
          if (!session || Date.parse(session.endsAt) >= now()) throw notFound();
          const memberId =
            membership?.memberId ?? demoClientId(request, response);
          await serveReflection(
            request,
            response,
            reflections,
            JSON.stringify([memberId, session.id]),
            () => now() >= Date.parse(session.reflectionClosesAt),
          );
          return;
        }
        if (kind === "sessions") {
          const memberId =
            membership?.memberId ?? demoClientId(request, response);
          const sessions = programmeData.sessions.map((item) => {
            const submitted = (kind) =>
              responses.has(JSON.stringify([memberId, item.id, kind]));
            const result = {
              ...item,
              questionSubmitted: submitted("question"),
              feedbackSubmitted: submitted("feedback"),
            };
            if (Date.parse(item.endsAt) >= now()) return result;
            const saved = reflections.get(JSON.stringify([memberId, item.id]));
            return { ...result, reflectionStatus: saved?.status ?? "pending" };
          });
          programme(request, response, rest, { ...programmeData, sessions });
        } else {
          programme(request, response, rest, programmeData);
        }
        return;
      }
      const viewer = membership
        ? {
            id: membership.memberId,
            displayName:
              membership.displayName ||
              listApprovedMembers?.().find(
                (member) => member.id === membership.memberId,
              )?.displayName ||
              membership.registeredName ||
              "C2T member",
            shared: true,
            cohortLabel: membership.cohortLabel || "01",
            groupIds: membership.groupIds || ["group-a"],
            role: membership.role,
          }
        : {
            id: demoClientId(request, response),
            displayName: "Alex Chen",
            shared: false,
          };
      await chat(request, response, url, rest, viewer);
    } catch (error) {
      sendProblem(
        response,
        error instanceof URIError
          ? problem(
              400,
              "invalid_path",
              "Invalid path",
              "Use a valid resource identifier.",
            )
          : error,
      );
    }
  };
}

export function portalMockApiPlugin() {
  function configure(server) {
    const access = createAccessMockMiddleware();
    server.middlewares.use(access.middleware);
    server.middlewares.use(
      createSupportMockMiddleware({
        resolveMembership: access.resolveMembership,
      }),
    );
    server.middlewares.use(
      createCommunityMockMiddleware({
        resolveMembership: access.resolveMembership,
        getStudentId: access.getStudentId,
        saveMemberProfile: access.saveMemberProfile,
        listApprovedMembers: access.listApprovedMembers,
        listMemberProfiles: access.listMemberProfiles,
      }),
    );
    server.middlewares.use(
      createPortalMockApi({
        resolveMembership: access.resolveMembership,
        listApprovedMembers: access.listApprovedMembers,
      }),
    );
  }

  return {
    name: "cuw-portal-mock-api",
    configureServer: configure,
    configurePreviewServer: configure,
  };
}
