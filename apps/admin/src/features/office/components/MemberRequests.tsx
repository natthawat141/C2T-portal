import { Suspense, useRef } from "react";
import { Group, Loader } from "@mantine/core";
import { BookmarkPlus, HandHelping, MessagesSquare } from "lucide-react";
import { uploadOfficeMedia } from "@c2t/api-client/office";
import { chatCaption } from "@c2t/types/office-chat";
import type { ChatPost, Person } from "@c2t/types/office";
import { useOffice, type Field } from "../lib/context";
import { Button } from "./Controls";
import { RequestDocument, type RequestDraft } from "./RequestDocument";

type Choice = "followUp" | "handoff";

export function useMemberRequests(person?: Person) {
  const { d, can, edit, go, run } = useOffice();
  const { context } = d;
  // Closing the page preserves the unfinished draft in this view only.
  const drafts = useRef(new Map<string, RequestDraft>());
  if (
    !person ||
    person.status !== "approved" ||
    context.role !== "R" ||
    person.owner !== context.grant ||
    !can("need.create") ||
    !can("need.review")
  )
    return;
  const member = person;
  const open = (choice: Choice, post?: ChatPost) => {
    const handoff = choice === "handoff";
    const id = [
      context.id,
      context.cohort,
      context.grant,
      member.id,
      choice,
      post?.id,
    ].join(":");
    const draft = drafts.current.get(id) ?? {
      text: post && !post.hidden ? chatCaption(post) : "",
    };
    const matches = (current: typeof d) =>
      current.context.id === context.id &&
      current.context.grant === context.grant &&
      current.context.cohort === context.cohort &&
      current.people.some(
        (p) =>
          p.id === member.id &&
          p.status === "approved" &&
          p.owner === context.grant,
      );
    const time: Field = {
      key: "due",
      label: "นัดติดตาม (เวลาไทย)",
      type: "time",
      optional: true,
    };
    edit({
      title: (handoff ? "ขอให้หัวหน้าช่วย" : "เก็บไว้ตามต่อ") + " · " + member.name,
      note: handoff
        ? "ส่งถึงหัวหน้าที่ดูแลและ Root Admin เมื่อกดส่ง สมาชิกและ BD จะไม่เห็นสรุปหรือรูปนี้"
        : "เก็บไว้ในงานของคุณโดยไม่แจ้งสมาชิก หากเปลี่ยน RM งานที่ยังไม่ปิดพร้อมบันทึกจะย้ายไปให้ RM คนใหม่",
      initial: { draft },
      size: 660,
      sameRecord: matches,
      fields: [
        {
          key: "draft",
          label: "รายละเอียด",
          type: "custom",
          render: (v, set, close) => (
            <Suspense fallback={<Loader size="sm" />}>
              <RequestDocument
                handoff={handoff}
                disabled={!close}
                value={v.draft as RequestDraft}
                change={(next) => {
                  drafts.current.set(id, next);
                  set("draft", next);
                }}
              />
            </Suspense>
          ),
        },
        ...(handoff ? [] : [time]),
      ],
      more: handoff ? undefined : { summary: "ตั้งนัดติดตาม (ถ้ามี)", keys: ["due"] },
      submit: handoff ? "ส่งให้หัวหน้า" : "เก็บไว้ตามต่อ",
      validate: (values, current) => {
        if (!matches(current)) return "ผู้ดูแลเปลี่ยนแล้ว กรุณาตรวจทะเบียนอีกครั้ง";
        const text = (values.draft as RequestDraft).text.trim();
        if (!text)
          return handoff ? "เขียนเรื่องที่อยากให้หัวหน้าช่วยก่อนส่ง" : "เขียนสิ่งที่ต้องตามต่อ";
        if (text.length > 6000) return "สรุปไม่เกิน 6,000 ตัวอักษร";
      },
      save: async (values) => {
        const { text, image } = values.draft as RequestDraft;
        const file =
          handoff && image
            ? await uploadOfficeMedia(context, image, "review")
            : undefined;
        const result = await run("need.create", {
          person: member.id,
          [choice]: true,
          text,
          uploadId: file?.uploadId,
          origin: post?.id,
          due: values.due || undefined,
        });
        if (result) drafts.current.delete(id);
        return result;
      },
    });
  };
  const actions = (latest?: ChatPost) => {
    const requests = d.needs.filter(
      (n) =>
        n.person === member.id &&
        (n.review?.waitingFor === "manager" ||
          n.review?.waitingFor === "rm" ||
          (n.followUp && n.status === "pending")),
    );
    const current = requests[0];
    const caption = current?.followUp
      ? "เก็บไว้ตามต่อแล้ว"
      : current?.review?.waitingFor === "rm"
        ? "หัวหน้ารอคำตอบ"
        : "รอหัวหน้าพิจารณา";
    return (
      <Group gap={6} wrap="wrap" aria-label="หลังคุยกับสมาชิก" role="group">
        <Button
          kind="quiet"
          icon={HandHelping}
          style={{ background: "var(--accent-soft)" }}
          onClick={() => open("handoff")}
        >
          ขอให้หัวหน้าช่วย
        </Button>
        <Button icon={BookmarkPlus} onClick={() => open("followUp", latest)}>
          เก็บไว้ตามต่อ
        </Button>
        {current && (
          <Button
            kind="quiet"
            icon={MessagesSquare}
            onClick={() => go({ view: "needs", id: current.id })}
          >
            {caption}
          </Button>
        )}
      </Group>
    );
  };
  return { open, actions };
}
