import {
  UnstyledButton,
  ActionIcon as MantineActionIcon,
  Anchor as MantineAnchor,
} from "@mantine/core";
import { useState } from "react";
import {
  ArrowLeftRight,
  Ellipsis,
  PenLine,
  Plus,
  Send,
  Shuffle,
  Trash2,
  UsersRound,
} from "lucide-react";
import type { Person, Team } from "@c2t/types/office";
import { byId, useOffice, type Field } from "../lib/context";
import { useActions } from "../lib/work";
import { List } from "../components/List";
import {
  Actions,
  Button,
  Empty,
  Header,
  Name,
  PeopleList,
  Pick,
  Tabs,
} from "../components/Controls";

export function Groups() {
  const { d, can, run, edit, q, patch } = useOffice();
  const { simple } = useActions();
  const people = d.people.filter((p) => p.status === "approved");
  const waiting = people.filter((m) => !m.group);
  const changes = people.filter((m) => m.group !== m.liveGroup);
  const live = q.tab === "live" || !can("group.save");
  const groupId = (m: Person) => (live ? m.liveGroup : m.group);
  const selected = q.filter ?? "all";
  const target = byId(d.teams, selected);
  const [chosen, set] = useState("");
  const options = [
    { value: "none", label: "ยังไม่จัดกลุ่ม" },
    ...d.teams.map((t) => ({
      value: t.id,
      label: t.name + " · " + t.count + "/" + t.limit,
      disabled: t.count >= t.limit,
    })),
  ];
  function save(t?: Team) {
    const fields: Field[] = [
      { key: "name", label: "ชื่อกลุ่ม", max: 80 },
      { key: "limit", label: "รับได้ต่อกลุ่ม", type: "number", min: 1, max: 1000 },
    ];
    if (!t)
      fields.push({
        key: "count",
        label: "จำนวนกลุ่ม",
        type: "number",
        min: 1,
        max: 50,
        hint: "เมื่อสร้างหลายกลุ่ม ระบบเติม A, B, C ต่อจากชื่อที่ตั้งไว้",
      });
    simple(
      "group.save",
      {
        title: t ? "แก้ไข " + t.name : "สร้างกลุ่มในรุ่น " + d.cohort.number,
        fields,
        initial: {
          name: t?.name ?? "Group",
          limit: t?.limit ?? 12,
          count: t || d.teams.length ? 1 : 10,
        },
        submit: "เก็บร่าง",
      },
      t ? { id: t.id } : {},
    );
  }
  function distribute() {
    const loads = new Map(d.teams.map((g) => [g.id, g.count]));
    const moves: { person: string; group: string }[] = [];
    for (const m of waiting) {
      const available = d.teams
        .filter((g) => loads.get(g.id)! < g.limit)
        .sort((x, y) => loads.get(x.id)! - loads.get(y.id)!)[0];
      if (!available) break;
      moves.push({ person: m.id, group: available.id });
      loads.set(available.id, loads.get(available.id)! + 1);
    }
    if (!moves.length) {
      edit({
        title: "ที่นั่งไม่เพียงพอ",
        note: "เพิ่มความจุหรือสร้างกลุ่มก่อนจัดสมาชิกที่เหลือ",
        submit: "กลับ",
        save: () => true,
      });
      return;
    }
    simple(
      "group.place",
      {
        title: "จัดคนที่ยังไม่มีกลุ่ม " + moves.length + " คน",
        note: "เติมกลุ่มที่มีคนน้อยที่สุดก่อนจนถึงความจุ คงกลุ่มเดิมของคนที่จัดไว้แล้ว",
        fields: [
          {
            key: "moves",
            label: "ตรวจรายชื่อ",
            render: () => (
              <>
                <PeopleList
                  names={moves.map(
                    (r) =>
                      byId(people, r.person)?.name +
                      " → " +
                      byId(d.teams, r.group)?.name,
                  )}
                />
                <p>เหลือรอจัด {waiting.length - moves.length} คน</p>
              </>
            ),
          },
        ],
        submit: "เก็บเป็นร่าง",
      },
      { moves },
    );
  }
  function publish() {
    simple(
      "group.publish",
      {
        title: "ตรวจการเผยแพร่กลุ่ม",
        note: (
          <>
            <p>
              รุ่น {d.cohort.number} · จัดครบ {people.length} คน · {d.teams.length}{" "}
              กลุ่ม
            </p>
            <p>แจ้งเฉพาะ {changes.length} คนที่เปลี่ยนกลุ่ม สิทธิ์ห้องสนทนาเดิมจะสิ้นสุด</p>
            <PeopleList
              names={changes.map(
                (m) =>
                  m.name +
                  " · " +
                  (byId(d.teams, m.liveGroup)?.name || "ยังไม่มีกลุ่ม") +
                  " → " +
                  byId(d.teams, m.group)?.name,
              )}
            />
          </>
        ),
        submit: "เผยแพร่และแจ้งสมาชิก",
      },
      {},
      () => patch({ tab: "live", filter: undefined }),
    );
  }
  function move(rows: Person[], group: string, done: () => void) {
    const dest = group === "none" ? "" : group;
    const list = rows.filter((r) => r.group !== dest);
    const t = byId(d.teams, dest);
    if (!list.length || (t && t.count + list.length > t.limit)) {
      edit({
        title: "ไม่สามารถจัดกลุ่มชุดนี้",
        note: list.length
          ? "จำนวนคนเกินที่ว่างของกลุ่มปลายทาง"
          : "สมาชิกทุกคนอยู่ในกลุ่มนี้แล้ว",
        submit: "ปิด",
        save: () => true,
      });
      return;
    }
    simple(
      "group.place",
      {
        title: "ย้าย " + list.length + " คนไป " + (t?.name || "รอจัดกลุ่ม"),
        note: (
          <PeopleList
            names={list.map(
              (m) => m.name + " · " + (byId(d.teams, m.group)?.name || "รอจัด"),
            )}
          />
        ),
        submit: "ยืนยันร่าง",
      },
      { moves: list.map((m) => ({ person: m.id, group: dest })) },
      () => {
        done();
        set("");
      },
    );
  }
  const filters = [
    { id: "unassigned", name: "ยังไม่มีกลุ่ม", match: (m: Person) => !groupId(m) },
    {
      id: "changed",
      name: "รอเผยแพร่",
      match: (m: Person) => m.group !== m.liveGroup,
    },
    ...d.teams.map((g) => ({
      id: g.id,
      name: g.name,
      match: (m: Person) => groupId(m) === g.id,
    })),
  ];
  return (
    <>
      <Header>
        {can("group.save") && (
          <Button icon={Plus} onClick={() => save()}>
            สร้างกลุ่ม
          </Button>
        )}
        {!live && d.teams.length > 0 && (
          <>
            <Button
              icon={Shuffle}
              disabled={!waiting.length}
              onClick={distribute}
            >
              แบ่งคนที่เหลือ
            </Button>
            <Button
              kind="primary"
              icon={Send}
              disabled={!!waiting.length || !people.length}
              onClick={publish}
            >
              เผยแพร่กลุ่ม
            </Button>
          </>
        )}
      </Header>
      {!live && !!waiting.length && (
        <div className="group-remind">
          ยังขาด {waiting.length} คน จัดทุกคนให้ครบก่อนเผยแพร่{" "}
          <MantineAnchor
            component="button"
            type="button"
            className="text-link"
            onClick={() => patch({ filter: "unassigned", query: undefined })}
          >
            ดูรายชื่อ
          </MantineAnchor>
        </div>
      )}
      <div className="groups-work">
        <aside className="group-nav">
          <UnstyledButton
            className={selected === "all" ? "active" : ""}
            onClick={() => patch({ filter: "all" })}
          >
            <UsersRound size={15} />
            ทุกกลุ่ม<span>{people.length}</span>
          </UnstyledButton>
          <UnstyledButton
            className={selected === "unassigned" ? "active" : ""}
            onClick={() => patch({ filter: "unassigned" })}
          >
            รอจัดกลุ่ม<span>{people.filter((p) => !groupId(p)).length}</span>
          </UnstyledButton>
          {d.teams.map((t) => (
            <UnstyledButton
              key={t.id}
              className={selected === t.id ? "active" : ""}
              onClick={() => patch({ filter: t.id, query: undefined })}
            >
              <i />
              {t.name}
              <span>{live ? t.published : t.count + "/" + t.limit}</span>
            </UnstyledButton>
          ))}
        </aside>
        <div className="groups-data">
          <Tabs
            active={live ? "live" : "draft"}
            tabs={[
              can("group.save") && {
                id: "draft",
                label: "ร่างจัดกลุ่ม",
                count: changes.length,
              },
              {
                id: "live",
                label: "ที่สมาชิกเห็น",
                count: people.filter((m) => !!m.liveGroup).length,
              },
            ]}
            onChange={(tab) => patch({ tab, query: undefined })}
          />
          {!d.teams.length ? (
            <Empty
              title="ยังไม่ได้จัดกลุ่ม"
              hint="เมนูกลุ่มของสมาชิกจะเปิดหลังเผยแพร่"
              action={
                can("group.save") ? (
                  <Button kind="primary" icon={Plus} onClick={() => save()}>
                    สร้างกลุ่ม
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <List<Person>
              key={selected}
              rows={people}
              filters={filters}
              placeholder="ค้นหาสมาชิก"
              columns={[
                {
                  id: "name",
                  name: "สมาชิก",
                  width: 156,
                  value: (m) => m.name,
                  cell: (m) => <Name value={m.name} />,
                },
                {
                  id: "student",
                  name: "รหัสผู้เรียน",
                  value: (m) => m.student,
                  cell: (m) => m.student,
                },
                {
                  id: "company",
                  name: "บริษัท",
                  value: (m) => m.company,
                  cell: (m) => m.company || "—",
                  optional: d.context.role === "D",
                },
                {
                  id: "live",
                  name: "กลุ่มปัจจุบัน",
                  value: (m) => m.liveGroup,
                  cell: (m) => byId(d.teams, m.liveGroup)?.name || "—",
                },
                ...(!live
                  ? [
                      {
                        id: "draft",
                        name: "กลุ่มในร่าง",
                        width: 168,
                        value: (m: Person) => m.group,
                        cell: (m: Person) => (
                          <Pick
                            label={"กลุ่มของ " + m.name}
                            value={m.group || "none"}
                            options={options.map((o) =>
                              o.value === m.group
                                ? { ...o, disabled: false }
                                : o,
                            )}
                            width="100%"
                            onChange={(id) =>
                              void run("group.place", {
                                moves: [
                                  {
                                    person: m.id,
                                    group: id === "none" ? "" : id,
                                  },
                                ],
                              })
                            }
                          />
                        ),
                      },
                    ]
                  : []),
              ]}
              tools={
                target &&
                !live && (
                  <Actions
                    trigger={
                      <MantineActionIcon
                        className="iconbtn"
                        aria-label="เมนูกลุ่ม"
                      >
                        <Ellipsis size={16} />
                      </MantineActionIcon>
                    }
                    items={[
                      {
                        label: "แก้ " + target.name,
                        icon: PenLine,
                        run: () => save(target),
                      },
                      {
                        label: "ยุบกลุ่มว่าง",
                        icon: Trash2,
                        danger: true,
                        disabled: !!target.count || !!target.published,
                        run: () =>
                          simple(
                            "group.remove",
                            {
                              title: "ยุบ " + target.name,
                              submit: "ยุบกลุ่ม",
                              danger: true,
                            },
                            { id: target.id },
                            () => patch({ filter: "all" }),
                          ),
                      },
                    ]}
                  />
                )
              }
              bulk={
                !live
                  ? (rows, clear) => (
                      <>
                        <Pick
                          value={chosen}
                          label="ย้ายไปกลุ่ม"
                          options={options}
                          width={169}
                          onChange={set}
                        />
                        <Button
                          kind="primary"
                          disabled={!chosen}
                          onClick={() => move(rows, chosen, clear)}
                        >
                          ย้ายกลุ่ม
                        </Button>
                        {rows.length === 2 &&
                          rows[0].group !== rows[1].group && (
                            <Button
                              icon={ArrowLeftRight}
                              onClick={() =>
                                simple(
                                  "group.place",
                                  {
                                    title: "สลับกลุ่มในร่าง",
                                    note: rows.map((m) => m.name).join(" ↔ "),
                                    submit: "สลับกลุ่ม",
                                  },
                                  {
                                    moves: rows.map((m, i) => ({
                                      person: m.id,
                                      group: rows[1 - i].group,
                                    })),
                                  },
                                  clear,
                                )
                              }
                            >
                              สลับกัน
                            </Button>
                          )}
                      </>
                    )
                  : undefined
              }
            />
          )}
        </div>
      </div>
    </>
  );
}
