import type { Person } from "@c2t/types/office";
import { PeopleList } from "../components/Controls";
import { useActions } from "../lib/work";

export const accessLabels = {
  new: "ยังไม่มีบันทึก",
  notified: "แจ้งแล้ว",
  sent: "รอเปิดบัญชีสาธิต",
  failed: "ส่งไม่ถึง",
  expired: "หมดอายุสาธิต",
  help: "ต้องการคนช่วย",
};

export function useMemberAccess() {
  const { simple } = useActions();
  const portal = import.meta.env.MODE === "portal";
  const action = portal ? "บันทึกว่าแจ้งแล้ว" : "บันทึกการแจ้งสาธิต";
  const work = (
    chosen: Person[],
    mode: "notified" | "failed" | "help",
    done?: () => void,
  ) => {
    const notifying = mode === "notified";
    simple(
      "member.access",
      {
        title: notifying
          ? action
          : mode === "failed"
            ? "แจ้งว่าส่งไม่ถึง"
            : "แจ้งปัญหาเข้าใช้งาน",
        note: (
          <>
            <PeopleList
              names={chosen.map((m) =>
                [m.name, m.student, m.contact].filter(Boolean).join(" · "),
              )}
            />
            {notifying && (
              <p>ยืนยันเฉพาะคนที่ทีมแจ้งวิธีเข้า Portal แล้ว การบันทึกนี้จะไม่ส่งข้อความ</p>
            )}
          </>
        ),
        fields: notifying
          ? [
              {
                key: "via",
                label: "ช่องทางที่แจ้งสมาชิก",
                type: "select",
                options: ["โทรศัพท์", "แชต", "อีเมล", "แจ้งต่อหน้า"].map((value) => ({
                  value,
                  label: value,
                })),
              },
            ]
          : [
              {
                key: "reason",
                label: "รายละเอียดสำหรับทีมดูแล",
                type: "textarea",
                max: 400,
              },
            ],
        submit: notifying
          ? "ยืนยันว่าแจ้งแล้ว " + chosen.length + " คน"
          : "บันทึกปัญหา",
      },
      { mode, ids: chosen.map((m) => m.id) },
      done,
    );
  };
  return { work, action, portal };
}
