import type { Meeting } from "@c2t/types/office";
import { Group, ScrollArea, Stack, Text } from "@mantine/core";
import { MessagesSquare } from "lucide-react";
import { dateTime, useOffice } from "../lib/context";
import { draftTime, latestShares } from "../lib/scheduleShares";
import { Button } from "./Controls";

export function DraftShare({ meeting }: { meeting: Meeting }) {
  const { d, go, edit, run } = useOffice();
  const latest = latestShares(d.team?.messages);
  const previous = latest.get(meeting.id);
  const shared = previous?.version === meeting.version;
  const series = meeting.series
    ? d.meetings.filter(
        (row) => row.state === "draft" && row.series === meeting.series,
      )
    : [];
  const remaining = series.filter(
    (row) => row.version !== latest.get(row.id)?.version,
  );
  function share(first: Meeting, rest: Meeting[] = []) {
    const dates = [first, ...rest];
    const reference = (m: Meeting) => ({ event: m.id, version: m.version });
    edit({
      title: "แชร์ร่างให้เจ้าหน้าที่รุ่น " + d.cohort.number,
      note: (
        <Stack gap="sm">
          <Text size="sm">
            ส่ง {dates.length} นัดในห้องรวมของเจ้าหน้าที่
            ผู้เรียนจะได้รับคำเชิญเมื่อเผยแพร่เท่านั้น
          </Text>
          <ScrollArea.Autosize mah="45vh">
            <Stack gap="sm">
              {dates.map((m) => (
                <div key={m.id}>
                  <h3>{m.title}</h3>
                  <p>
                    {draftTime(m.starts, m.ends)} · {m.venue}
                  </p>
                  {m.description && <p className="preline">{m.description}</p>}
                  {latest.has(m.id) && (
                    <small>
                      เคยแชร์ฉบับที่ {latest.get(m.id)?.version} · ครั้งนี้ส่งฉบับที่{" "}
                      {m.version}
                    </small>
                  )}
                </div>
              ))}
            </Stack>
          </ScrollArea.Autosize>
        </Stack>
      ),
      submit: "ส่งเข้าห้องเจ้าหน้าที่",
      save: () =>
        run(
          "event.share",
          {
            ...reference(first),
            ...(rest.length ? { occurrences: rest.map(reference) } : {}),
          },
          d.version,
        ),
    });
  }
  const [first, ...rest] = remaining;
  return (
    <div className="op-entry survey-line">
      <span>
        {shared
          ? "แชร์ร่างให้ทีมแล้ว · " + dateTime(previous.at) + " น."
          : previous
            ? "ปรับร่างหลังแชร์ฉบับที่ " + previous.version + " · ฉบับล่าสุดยังไม่แชร์"
            : "ให้เจ้าหน้าที่ทั้งรุ่นช่วยตรวจร่างก่อนเผยแพร่"}
      </span>
      <Group gap="xs">
        {shared ? (
          <Button
            icon={MessagesSquare}
            onClick={() =>
              go({ view: "team", tab: "chat", owner: "staff:all" })
            }
          >
            เปิดห้องทีม
          </Button>
        ) : (
          <Button icon={MessagesSquare} onClick={() => share(meeting)}>
            แชร์ร่างในแชตทีม
          </Button>
        )}
        {first && (shared || rest.length > 0) && (
          <Button onClick={() => share(first, rest)}>
            {remaining.length === series.length
              ? "แชร์ร่างทั้งชุด"
              : "แชร์ร่างที่เหลือในชุด"}{" "}
            ({remaining.length} นัด)
          </Button>
        )}
      </Group>
    </div>
  );
}
