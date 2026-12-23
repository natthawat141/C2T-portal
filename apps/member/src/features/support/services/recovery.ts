import { z } from "zod";
import { supportApi, type SupportRequest } from "./support";

const prefix = "c2t.support.pending.v1.";
const operation = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("create"),
    category: z.enum(["programme", "membership", "account", "other"]),
    subject: z.string().max(120),
    description: z.string().max(3000),
    language: z.string().max(12),
  }),
  z.object({
    kind: z.literal("reply"),
    thread: z.string(),
    text: z.string().max(3000),
  }),
]);
const entry = z.object({ id: z.uuid(), input: operation });
type Input = z.infer<typeof operation>;
type Pending = z.infer<typeof entry>;

export class RecoveryUnavailable extends Error {}
export function clearSupportRecovery() {
  try {
    for (const key of Object.keys(sessionStorage))
      if (key.startsWith(prefix)) sessionStorage.removeItem(key);
  } catch {
    /* No session storage access. */
  }
}

// Keep only the sender's unconfirmed submissions in this tab. Never persist
// any server response, support history or other people's messages.
export function recoveryScope(memberId: string, enrollmentId: string) {
  return prefix + JSON.stringify([memberId, enrollmentId]) + ".";
}

function key(scope: string, input: Input) {
  return scope + (input.kind === "create" ? "create" : "reply." + input.thread);
}

export function pendingSubmissions(scope: string): Pending[] {
  try {
    const found: Pending[] = [];
    for (const name of Object.keys(sessionStorage)) {
      if (!name.startsWith(scope)) continue;
      const parsed = entry.safeParse(
        JSON.parse(sessionStorage.getItem(name) ?? "null"),
      );
      if (parsed.success && key(scope, parsed.data.input) === name)
        found.push(parsed.data);
    }
    return found;
  } catch {
    throw new RecoveryUnavailable();
  }
}

function clear(scope: string, record: Pending) {
  try {
    const name = key(scope, record.input);
    if (JSON.parse(sessionStorage.getItem(name) ?? "null")?.id === record.id)
      sessionStorage.removeItem(name);
  } catch {
    /* The server already confirmed the write. */
  }
}

export function reconcile(
  scope: string,
  record: Pending,
  items: SupportRequest[],
) {
  const { input, id } = record;
  const match =
    input.kind === "create"
      ? items.find((ticket) => ticket.clientRequestId === id)
      : items.find(
          (ticket) =>
            ticket.id === input.thread &&
            ticket.messages?.some(
              (m) => m.author === "member" && m.clientMessageId === id,
            ),
        );
  if (match) clear(scope, record);
  return match;
}

export async function submitSupport(
  scope: string,
  input: Input,
  checking: (value: boolean) => void,
) {
  const name = key(scope, input);
  const prior = pendingSubmissions(scope).find(
    (record) => key(scope, record.input) === name,
  );
  const same =
    prior &&
    JSON.stringify(prior.input) === JSON.stringify(operation.parse(input));
  if (prior) {
    checking(true);
    try {
      const result = await supportApi.list();
      const match = reconcile(scope, prior, result.items);
      if (match) return { item: match, keepEdits: !same };
    } finally {
      checking(false);
    }
  }
  const id = prior && same ? prior.id : crypto.randomUUID();
  const record = { input, id };
  try {
    sessionStorage.setItem(name, JSON.stringify(record));
  } catch {
    // A lost response cannot be recovered if we start a write without a key.
    throw new RecoveryUnavailable();
  }
  let item: SupportRequest;
  if (input.kind === "create") {
    const { subject, description, category, language } = input;
    item = await supportApi.create({
      subject,
      description,
      category,
      language,
      clientRequestId: id,
    });
  } else {
    item = await supportApi.followUp(input.thread, input.text, id);
  }
  clear(scope, record);
  return { item, keepEdits: false };
}
