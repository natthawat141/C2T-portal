import { AdminSelect } from "@/components/ui/AdminSelect";
import { Disclosure } from "@/components/ui/Disclosure";
import { useState } from "react";
import {
  Checkbox,
  SegmentedControl,
  Drawer,
  Group,
  Stack,
  Table,
  TextInput,
  UnstyledButton,
} from "@mantine/core";

import { useMediaQuery } from "@mantine/hooks";
import { ChevronRight, Search, ShieldCheck } from "lucide-react";
import { menuPolicy, menuPages } from "@/shared/menuPolicy";
import { roleNames as names, type Role } from "@c2t/permissions";

type Right = {
  code: string;
  scope: string;
  action: string;
  condition: string;
};
export type RoleCard = {
  role: Role;
  title: string;
  name: string;
  desc: string;
  denied: string;
  rights: Right[];
};

const modules: Record<string, string> = {
  ACC: "บัญชีและสิทธิ์",
  COH: "รุ่นเรียน",
  MEM: "ทะเบียนผู้เรียน",
  SCH: "ตารางเรียน",
  ATT: "การเข้าเรียน",
  SUP: "คำขอช่วยเหลือ",
  REL: "งานดูแลผู้เรียน",
  BD: "ดีลธุรกิจ",
  GRP: "กลุ่มผู้เรียน",
  FBK: "แบบประเมิน",
  SCR: "คะแนน",
  COM: "ชุมชน",
  REP: "รายงานและประวัติ",
};
const moduleName = (r: Right) => {
  const prefix = r.code.replace(/\d+$/, "");
  return modules[prefix] ?? prefix;
};

function roleOptions(cards: RoleCard[]) {
  return cards.map((card) => ({
    label: names[card.role],
    value: card.role,
  }));
}
function ScopeCell({ value }: { value?: string }) {
  return (
    <Table.Td className="tech-scope">
      {value ? (
        <span className="tech-scope-value">{value}</span>
      ) : (
        <span aria-label="ไม่มีสิทธิ์">—</span>
      )}
    </Table.Td>
  );
}

export function TechMatrix({
  cards,
  initial,
}: {
  cards: RoleCard[];
  initial: Role;
}) {
  const compact = useMediaQuery("(max-width: 740px)");
  const [selected, pick] = useState(initial);
  const [second, compare] = useState("");
  const [q, search] = useState("");
  const [section, filter] = useState("");
  const [mode, setMode] = useState("screens");
  const [diff, setDiff] = useState(false);
  const [detail, show] = useState<Right>();
  const primary = cards.find((c) => c.role === selected) ?? cards[0];
  const secondary = cards.find((c) => c.role === second);
  if (!primary) return <div className="tech-empty">ยังไม่มีข้อมูลบทบาท</div>;
  const list = [primary, ...(secondary ? [secondary] : [])];
  const rights = new Map(
    list.flatMap((c) => c.rights.map((r) => [r.code, r] as const)),
  );
  const lookup = (c: RoleCard, r: Right) =>
    c.rights.find((x) => x.code === r.code)?.scope;
  const areas = [...new Set(Array.from(rights.values(), moduleName))];
  const rows = Array.from(rights.values()).filter(
    (r) =>
      (!section || moduleName(r) === section) &&
      (!secondary || !diff || lookup(primary, r) !== lookup(secondary, r)) &&
      [
        r.action,
        r.code,
        moduleName(r),
        r.condition,
        ...list.map((c) => lookup(c, r)),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const matching = areas
    .map((area) => ({
      area,
      items: rows.filter((r) => moduleName(r) === area),
    }))
    .filter((group) => group.items.length);
  const screens = menuPages.filter((page) => {
    const { scopes, title } = menuPolicy[page];
    return (
      list.some((c) => !!scopes[c.role]) &&
      (!diff ||
        !secondary ||
        scopes[primary.role] !== scopes[secondary.role]) &&
      title.includes(q.trim())
    );
  });
  return (
    <Stack gap={14}>
      <SegmentedControl
        size="sm"
        aria-label="แสดงสิทธิ์"
        value={mode}
        onChange={(v) => {
          setMode(v);
          search("");
          filter("");
        }}
        data={[
          { value: "screens", label: "เมนูที่ใช้งานได้" },
          { value: "catalog", label: "แผนสิทธิ์ทั้งหมด" },
        ]}
      />
      <div className="tech-role-choices">
        <AdminSelect
          label="บทบาท"
          data={roleOptions(cards)}
          value={primary.role}
          onChange={(nextValue) => {
            const role = nextValue as Role;
            if (role === second) compare(primary.role);
            pick(role);
            filter("");
          }}
        />
        <AdminSelect
          label="เปรียบเทียบกับ"
          data={[
            { value: "", label: "เลือกบทบาทที่สอง" },
            ...roleOptions(cards.filter((c) => c !== primary)),
          ]}
          value={second}
          onChange={(nextValue) => {
            compare(nextValue);
            filter("");
            setDiff(false);
          }}
        />
      </div>
      <div className="tech-role-info">
        {list.map((c) => (
          <Disclosure
            key={c.role}
            open={!compact && mode === "catalog"}
            summary={
              <>
                {names[c.role]} ·{" "}
                {mode === "screens"
                  ? menuPages.filter((page) => menuPolicy[page].scopes[c.role])
                      .length + " เมนู"
                  : c.rights.length + " รายการ"}
              </>
            }
          >
            <p>{c.desc}</p>
            <p className="tech-muted">{c.denied}</p>
          </Disclosure>
        ))}
      </div>
      <p className="tech-muted">
        {mode === "screens"
          ? "แต่ละบัญชีเห็นเมนูรวมตามสิทธิ์ที่ยังมีผลในรุ่นที่เลือก"
          : "แผนฉบับเต็มรวมงานที่ยังไม่เปิดใช้ ดูสิทธิ์ของแต่ละบัญชีในเมนูรายการสิทธิ์"}
      </p>
      <div className="tech-toolbar">
        <TextInput
          leftSection={<Search size={16} />}
          type="search"
          aria-label="ค้นหาสิทธิ์"
          placeholder={mode === "screens" ? "ค้นหาเมนู" : "ค้นหางาน เงื่อนไข หรือรหัส"}
          value={q}
          onChange={(e) => search(e.currentTarget.value)}
        />
        {mode === "catalog" && (
          <AdminSelect
            aria-label="หมวดงาน"
            value={section}
            data={[
              { value: "", label: "ทุกหมวดงาน" },
              ...areas.map((area) => ({ value: area, label: area })),
            ]}
            onChange={(nextValue) => filter(nextValue)}
          />
        )}
        {!!secondary && (
          <Checkbox
            label="เฉพาะที่ต่างกัน"
            checked={diff}
            onChange={(e) => setDiff(e.currentTarget.checked)}
          />
        )}
      </div>
      <div className="tech-surface">
        {mode === "screens" ? (
          screens.length ? (
            <Table className="tech-grid tech-matrix" aria-label="เปรียบเทียบเมนู">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>เมนู ({screens.length})</Table.Th>
                  {list.map((c) => (
                    <Table.Th className="tech-scope" key={c.role}>
                      {names[c.role]}
                    </Table.Th>
                  ))}
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {screens.map((page) => (
                  <Table.Tr key={page}>
                    <Table.Td>{menuPolicy[page].title}</Table.Td>
                    {list.map((c) => (
                      <ScopeCell
                        key={c.role}
                        value={menuPolicy[page].scopes[c.role]}
                      />
                    ))}
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          ) : (
            <div className="tech-empty">ไม่พบเมนูที่ตรงกับตัวกรอง</div>
          )
        ) : !rows.length ? (
          <div className="tech-empty">ไม่มีสิทธิ์ตรงกับตัวกรอง</div>
        ) : (
          <Table
            className="tech-grid tech-matrix"
            aria-label="เปรียบเทียบขอบเขตงานตามบทบาท"
          >
            <Table.Thead>
              <Table.Tr>
                <Table.Th>งาน ({rows.length})</Table.Th>
                {list.map((c) => (
                  <Table.Th key={c.role} className="tech-scope">
                    {names[c.role]}
                  </Table.Th>
                ))}
              </Table.Tr>
            </Table.Thead>
            {matching.map(({ area, items }) => (
              <Table.Tbody key={area}>
                <Table.Tr>
                  <Table.Th
                    colSpan={list.length + 1}
                    scope="rowgroup"
                    className="tech-area"
                  >
                    {area} · {items.length}
                  </Table.Th>
                </Table.Tr>
                {items.map((r) => (
                  <Table.Tr key={r.code}>
                    <Table.Td>
                      <UnstyledButton
                        type="button"
                        className="tech-matrix-item"
                        onClick={() => show(r)}
                      >
                        {r.action}
                        <ChevronRight size={15} aria-hidden />
                      </UnstyledButton>
                    </Table.Td>
                    {list.map((c) => (
                      <ScopeCell key={c.role} value={lookup(c, r)} />
                    ))}
                  </Table.Tr>
                ))}
              </Table.Tbody>
            ))}
          </Table>
        )}
      </div>
      <Drawer
        opened={!!detail}
        onClose={() => show(undefined)}
        position="right"
        size="min(420px,100vw)"
        title="รายละเอียดสิทธิ์"
        closeButtonProps={{ "aria-label": "ปิดรายละเอียดสิทธิ์" }}
      >
        {detail && (
          <Stack gap="md" className="tech-detail">
            <div>
              <b>{detail.action}</b>
              <p className="tech-muted">
                {moduleName(detail)} · {detail.code}
              </p>
            </div>
            <p>{detail.condition}</p>
            <b>บทบาทที่มีสิทธิ์ตามแผน</b>
            {cards
              .filter((c) => lookup(c, detail))
              .map((c) => (
                <Group key={c.role} justify="space-between" gap="xs">
                  <Group gap={8}>
                    <ShieldCheck size={16} color="#2855c5" aria-hidden />
                    {names[c.role]}
                  </Group>
                  <span className="tech-scope-value">{lookup(c, detail)}</span>
                </Group>
              ))}
          </Stack>
        )}
      </Drawer>
    </Stack>
  );
}
