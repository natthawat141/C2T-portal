import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  useMemo,
} from "react";
import {
  Checkbox,
  SegmentedControl,
  Menu,
  Popover,
  Button as MantineButton,
  ActionIcon as MantineActionIcon,
  UnstyledButton,
  Table as MantineTable,
} from "@mantine/core";

import { useMediaQuery } from "@mantine/hooks";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Columns3,
  Filter,
  RefreshCw,
  Trash2,
  X,
  SearchX,
} from "lucide-react";
import { useOffice } from "../lib/context";
import { Button, Empty, SearchBox, IconButton, Actions } from "./Controls";
export type Col<T> = {
  id: string;
  name: string;
  width?: number;
  grow?: number;
  cell: (r: T) => ReactNode;
  value?: (r: T) => string | number;
  right?: boolean;
  optional?: boolean;
};
export type FilterItem<T> = {
  id: string;
  name: string;
  match: (r: T) => boolean;
};
type Saved = { name: string; filter: string; sort: string; columns: string[] };
type Input<T> = {
  rows: T[];
  columns: Col<T>[];
  filters?: FilterItem<T>[];
  prefix?: ReactNode;
  tools?: ReactNode;
  placeholder?: string;
  empty?: string;
  emptyAction?: ReactNode;
  onOpen?: (r: T) => void;
  bulk?: (rows: T[], clear: () => void) => ReactNode;
  searchText?: (r: T) => string;
  matchWords?: boolean;
  tableId?: string;
  initialFilter?: string;
  noSave?: boolean;
  compact?: boolean;
  privateSearch?: boolean;
};
const positions = new Map<
  string,
  { page: number; size: number; top: number; left: number }
>();
export function List<T extends { id: string }>({
  rows,
  columns,
  filters = [],
  prefix,
  tools,
  placeholder = "ค้นหา",
  empty,
  emptyAction,
  onOpen,
  bulk,
  searchText,
  matchWords = false,
  tableId = "",
  initialFilter = "",
  noSave = false,
  compact = false,
  privateSearch = false,
}: Input<T>) {
  const { d, q, patch, reload, edit, busy } = useOffice();
  const [localQuery, setLocalQuery] = useState("");
  const phrase = privateSearch ? localQuery : (q.query ?? "");
  const narrow = useMediaQuery("(max-width: 760px)");
  const [expanded, expand] = useState("");
  const storage = [
    "office.views",
    d.context.id,
    d.context.grant,
    q.view,
    q.tab ?? "",
    tableId,
  ].join(":");
  const [hidden, hide] = useState(() =>
    columns.filter((c) => c.optional).map((c) => c.id),
  );
  const listKey = JSON.stringify([
    storage,
    d.cohort.id,
    q.event,
    q.group,
    q.owner,
    q.filter,
    privateSearch ? undefined : q.query,
    q.sort,
    q.kind,
    q.start,
    q.end,
  ]);
  const body = useRef<HTMLDivElement>(null);
  const [pageSize, setPageSize] = useState(
      () => positions.get(listKey)?.size ?? 20,
    ),
    [page, setPage] = useState(() => positions.get(listKey)?.page ?? 0);
  useLayoutEffect(() => {
    const el = body.current,
      last = positions.get(listKey);
    setPage(last?.page ?? 0);
    if (last) setPageSize(last.size);
    if (el) el.scrollTo(last?.left ?? 0, last?.top ?? 0);
  }, [listKey]);
  useLayoutEffect(() => {
    const el = body.current;
    return () => {
      if (!el) return;
      if (positions.size >= 100) positions.delete([...positions.keys()][0]);
      positions.set(listKey, {
        page,
        size: pageSize,
        top: el.scrollTop,
        left: el.scrollLeft,
      });
    };
  }, [pageSize, page, listKey, narrow]);
  const [picked, pick] = useState<string[]>([]);
  const [saved, save] = useState<Saved[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(storage) ?? "[]");
    } catch {
      return [];
    }
  });
  const [openSaved, setOpenSaved] = useState(false);
  const [openCols, setOpenCols] = useState(false);
  const filter = q.filter ?? initialFilter;
  const group = filters.find((x) => x.id === filter);
  const query = phrase.toLocaleLowerCase().trim();
  const [sortCol, direction] = (q.sort ?? "").split(":");
  const sort = columns.find((c) => c.id === sortCol && c.value);
  const data = useMemo(() => {
    const terms = matchWords ? query.split(/\s+/) : [query];
    const result = rows.filter((r) => {
      if (group && !group.match(r)) return false;
      if (!query) return true;
      const text = (
        searchText
          ? searchText(r)
          : columns.map((c) => c.value?.(r) ?? "").join(" ")
      ).toLocaleLowerCase();
      return terms.every((term) => text.includes(term));
    });
    if (sort?.value) {
      const value = sort.value,
        collator = new Intl.Collator("th", { numeric: true });
      result.sort(
        (a, b) =>
          collator.compare(String(value(a)), String(value(b))) *
          (direction === "desc" ? -1 : 1),
      );
    }
    return result;
  }, [rows, group, query, searchText, matchWords, columns, sort, direction]);
  const index = Math.min(
      page,
      Math.max(0, Math.ceil(data.length / pageSize) - 1),
    ),
    start = index * pageSize;
  const shown = data.slice(start, start + pageSize);
  const selected = data.filter((r) => picked.includes(r.id));
  const checked = shown.filter((r) => picked.includes(r.id)).length;
  const visible = columns.filter((c, i) => !i || !hidden.includes(c.id));
  const extra = visible.slice(1);
  const status = ["att", "state", "status", "stage", "rsvp", "priority"]
    .map((key) => extra.find((col) => col.id === key))
    .find(Boolean);
  const hints = [
    "ref",
    "student",
    "code",
    "starts",
    "points",
    "person",
    "due",
    "at",
    "role",
    "owner",
    "company",
    "meeting",
    "until",
    "assigned",
    "time",
  ].map((key) => extra.find((col) => col.id === key && col.value));
  const inline = extra.find(
    (c) =>
      c.right ||
      c.id === "work" ||
      c.id === "active" ||
      (q.view === "groups" && c.id === "draft"),
  );

  const visibleCheck = !!checked && checked === shown.length;
  const togglePage = () =>
    pick(
      visibleCheck
        ? picked.filter((id) => !shown.some((row) => row.id === id))
        : [...new Set([...picked, ...shown.map((row) => row.id)])],
    );
  function setFilter(p: string) {
    patch({ filter: p || "all" });
    pick([]);
    setPage(0);
  }
  function updateSaved(views: Saved[]) {
    save(views);
    localStorage.setItem(storage, JSON.stringify(views));
  }
  const doSort = (name: string) => {
    patch({
      sort:
        name === sortCol
          ? direction === "desc"
            ? undefined
            : name + ":desc"
          : name + ":asc",
    });
    setPage(0);
  };
  const toggle = (id: string) =>
    pick((old) =>
      old.includes(id) ? old.filter((x) => x !== id) : [...old, id],
    );
  const totalMin = visible.reduce(
    (n, c) => n + (c.width ?? 118),
    bulk ? 43 : 0,
  );
  return (
    <div className={"list-wrap" + (compact ? " dense" : "")}>
      <div className="toolbar">
        <div className="toolrow">
          {prefix}
          <SearchBox
            value={phrase}
            placeholder={placeholder}
            onChange={(value) => {
              if (privateSearch) setLocalQuery(value);
              else patch({ query: value || undefined }, true);
              setPage(0);
              pick([]);
            }}
          />
        </div>
        <div className="toolrow">
          {tools}
          <IconButton
            icon={RefreshCw}
            title="โหลดข้อมูลล่าสุด"
            disabled={busy}
            onClick={reload}
          />
          {!!filters.length && (
            <Actions
              items={[
                {
                  label: "ทั้งหมด (" + rows.length + ")",
                  icon: !group ? Check : undefined,
                  run: () => setFilter("all"),
                },
                ...filters.map((g) => ({
                  label: g.name + " (" + rows.filter(g.match).length + ")",
                  icon: g.id === filter ? Check : undefined,
                  run: () => setFilter(g.id),
                })),
              ]}
              trigger={
                <MantineButton className={"btn" + (group ? " chosen" : "")}>
                  <Filter size={14} />
                  {group?.name ?? "ตัวกรอง"}
                </MantineButton>
              }
            />
          )}
          <Menu withinPortal position="bottom-end" width={200}>
            <Menu.Target>
              <MantineButton
                className={"btn sort-picker" + (sort ? " chosen" : "")}
              >
                <ArrowUpDown size={14} />
                {sort?.name ?? "เรียงลำดับ"}
              </MantineButton>
            </Menu.Target>
            <Menu.Dropdown>
              {sort && (
                <Menu.Item
                  leftSection={<X size={14} />}
                  onClick={() => patch({ sort: undefined })}
                >
                  ล้างการเรียง
                </Menu.Item>
              )}
              {columns
                .filter((c) => c.value)
                .map((c) => (
                  <Menu.Item
                    key={c.id}
                    rightSection={
                      c.id === sortCol ? (
                        direction === "desc" ? (
                          <ArrowDown size={14} />
                        ) : (
                          <ArrowUp size={14} />
                        )
                      ) : null
                    }
                    onClick={() => doSort(c.id)}
                  >
                    {c.name}
                  </Menu.Item>
                ))}
            </Menu.Dropdown>
          </Menu>
          <Popover
            width={216}
            position="bottom-end"
            shadow="md"
            opened={openCols}
            onChange={setOpenCols}
            withinPortal
          >
            <Popover.Target>
              <MantineButton
                className="btn"
                aria-label="เลือกคอลัมน์"
                onClick={() => setOpenCols(!openCols)}
              >
                <Columns3 size={14} />
                <span className="optional-label">คอลัมน์</span>
              </MantineButton>
            </Popover.Target>
            <Popover.Dropdown className="columns-list">
              {columns.map((c, i) => (
                <Checkbox
                  size="xs"
                  key={c.id}
                  label={c.name}
                  checked={!i || !hidden.includes(c.id)}
                  disabled={!i}
                  onChange={() =>
                    hide((h) =>
                      h.includes(c.id)
                        ? h.filter((x) => x !== c.id)
                        : [...h, c.id],
                    )
                  }
                />
              ))}
              <Button
                kind="flat"
                onClick={() =>
                  hide(columns.filter((c) => c.optional).map((c) => c.id))
                }
              >
                คืนค่าเดิม
              </Button>
            </Popover.Dropdown>
          </Popover>
          {!noSave && (
            <Popover
              width={240}
              position="bottom-end"
              shadow="md"
              opened={openSaved}
              onChange={setOpenSaved}
              withinPortal
            >
              <Popover.Target>
                <MantineActionIcon
                  type="button"
                  className="iconbtn"
                  title="มุมมองของฉัน"
                  aria-label="มุมมองของฉัน"
                  onClick={() => setOpenSaved(!openSaved)}
                >
                  <Bookmark
                    size={16}
                    fill={saved.length ? "currentColor" : "none"}
                  />
                </MantineActionIcon>
              </Popover.Target>
              <Popover.Dropdown className="saved-views">
                <strong>มุมมองของฉัน</strong>
                {saved.map((item) => (
                  <div key={item.name}>
                    <UnstyledButton
                      onClick={() => {
                        patch({
                          filter: item.filter || "all",
                          sort: item.sort || undefined,
                          query: undefined,
                        });
                        setOpenSaved(false);
                        pick([]);
                        setPage(0);
                        hide(item.columns);
                      }}
                    >
                      {item.name}
                    </UnstyledButton>
                    <IconButton
                      title="ลบมุมมอง"
                      icon={Trash2}
                      onClick={() =>
                        updateSaved(saved.filter((s) => s !== item))
                      }
                    />
                  </div>
                ))}
                <Button
                  icon={Bookmark}
                  onClick={() => {
                    setOpenSaved(false);
                    edit({
                      title: "บันทึกมุมมองในเครื่องนี้",
                      note: "บันทึกตัวกรอง การเรียง และคอลัมน์ โดยไม่เก็บคำค้นหรือรายชื่อสมาชิก",
                      fields: [{ key: "name", label: "ชื่อมุมมอง", max: 48 }],
                      submit: "บันทึก",
                      save: (v) =>
                        updateSaved([
                          ...saved.filter((s) => s.name !== String(v.name)),
                          {
                            name: String(v.name),
                            filter,
                            sort: q.sort ?? "",
                            columns: hidden,
                          },
                        ]),
                    });
                  }}
                >
                  บันทึกมุมมองนี้
                </Button>
              </Popover.Dropdown>
            </Popover>
          )}
        </div>
      </div>
      {!!selected.length && bulk && (
        <div className="bulk-bar">
          <Button kind="flat" icon={X} onClick={() => pick([])}>
            เลือก {selected.length} รายการ
          </Button>
          {checked === shown.length && selected.length < data.length && (
            <Button kind="quiet" onClick={() => pick(data.map((x) => x.id))}>
              เลือกทั้งหมด {data.length} ตามตัวกรอง
            </Button>
          )}
          <div className="space" />
          {bulk(selected, () => pick([]))}
        </div>
      )}
      {!data.length ? (
        <Empty
          title={query || group ? "ไม่พบรายการตามเงื่อนไข" : empty}
          icon={query ? SearchX : undefined}
          action={
            query || group ? (
              <Button
                onClick={() => {
                  setFilter("all");
                  setLocalQuery("");
                  patch({ query: undefined, filter: "all" });
                }}
              >
                ล้างตัวกรอง
              </Button>
            ) : (
              emptyAction
            )
          }
        />
      ) : narrow ? (
        <div ref={body} className="grid-scroll compact-records">
          {bulk && (
            <div className="compact-bulk">
              <Checkbox
                aria-label="เลือกทุกรายการในหน้านี้"
                checked={visibleCheck}
                indeterminate={checked > 0 && !visibleCheck}
                onChange={togglePage}
                label={"เลือก " + shown.length + " รายการในหน้านี้"}
              />
            </div>
          )}
          <ul>
            {shown.map((r) => {
              const first = visible[0];
              const summary = hints.find(
                (c) =>
                  c &&
                  c !== inline &&
                  c.value?.(r) !== "" &&
                  c.value?.(r) !== -1,
              );
              const detail = extra.filter(
                (c) => c !== status && c !== summary && c !== inline,
              );
              const isOpen = expanded === r.id;
              const title = String(first.value?.(r) ?? "รายการ");
              const more = !!detail.length;
              const toggleOpen = () => expand(isOpen ? "" : r.id);
              return (
                <li
                  key={r.id}
                  className={picked.includes(r.id) ? "is-selected" : ""}
                >
                  <div className="compact-line">
                    {bulk && (
                      <Checkbox
                        aria-label={"เลือก " + title}
                        checked={picked.includes(r.id)}
                        onChange={() => toggle(r.id)}
                      />
                    )}
                    <div className="compact-body">
                      <div className="compact-summary">
                        {onOpen || more ? (
                          <UnstyledButton
                            className="compact-primary"
                            onClick={() => (onOpen ? onOpen(r) : toggleOpen())}
                          >
                            {first.cell(r)}
                          </UnstyledButton>
                        ) : (
                          <div className="compact-primary">{first.cell(r)}</div>
                        )}
                        {status && (
                          <span className="compact-state">
                            {status.cell(r)}
                          </span>
                        )}
                      </div>
                      {summary && (
                        <div className="compact-meta">
                          <span>{summary.name}</span>
                          {summary.cell(r)}
                        </div>
                      )}
                    </div>
                  </div>
                  {(inline || more) && (
                    <div className="compact-tools">
                      {more && (
                        <UnstyledButton
                          className="compact-expand"
                          aria-expanded={isOpen}
                          aria-label={
                            (isOpen ? "ย่อ" : "ดูรายละเอียด") + " " + title
                          }
                          onClick={toggleOpen}
                        >
                          <ChevronDown size={15} />
                          {isOpen ? "ย่อ" : "รายละเอียด"}
                        </UnstyledButton>
                      )}
                      {inline && (
                        <div className="compact-action">{inline.cell(r)}</div>
                      )}
                    </div>
                  )}
                  {isOpen && more && (
                    <dl className="compact-detail">
                      {detail.map((col) => (
                        <div key={col.id}>
                          <dt>{col.name}</dt>
                          <dd>{col.cell(r)}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <div ref={body} className="grid-scroll">
          <MantineTable className="record-table" style={{ minWidth: totalMin }}>
            <colgroup>
              {bulk && <col style={{ width: 40 }} />}
              {visible.map((c) => (
                <col
                  key={c.id}
                  style={{
                    width:
                      ((c.width ?? 118) /
                        Math.max(1, totalMin - (bulk ? 43 : 0))) *
                        100 +
                      "%",
                  }}
                />
              ))}
            </colgroup>
            <MantineTable.Thead>
              <MantineTable.Tr>
                {bulk && (
                  <MantineTable.Th className="select-cell">
                    <Checkbox
                      aria-label="เลือกทั้งหน้านี้"
                      checked={visibleCheck}
                      indeterminate={checked > 0 && !visibleCheck}
                      onChange={togglePage}
                    />
                  </MantineTable.Th>
                )}
                {visible.map((c) => (
                  <MantineTable.Th
                    key={c.id}
                    className={c.right ? "right" : ""}
                    aria-sort={
                      sortCol === c.id
                        ? direction === "desc"
                          ? "descending"
                          : "ascending"
                        : undefined
                    }
                  >
                    {c.value ? (
                      <UnstyledButton onClick={() => doSort(c.id)}>
                        {c.name}
                        {sortCol === c.id ? (
                          direction === "desc" ? (
                            <ArrowDown size={13} />
                          ) : (
                            <ArrowUp size={13} />
                          )
                        ) : null}
                      </UnstyledButton>
                    ) : (
                      c.name
                    )}
                  </MantineTable.Th>
                ))}
              </MantineTable.Tr>
            </MantineTable.Thead>
            <MantineTable.Tbody>
              {shown.map((r) => (
                <MantineTable.Tr
                  key={r.id}
                  className={
                    (onOpen ? "clickable " : "") +
                    (picked.includes(r.id) ? "picked" : "")
                  }
                  onClick={(e) => {
                    if (
                      !(e.target as Element).closest(
                        "button,a,input,select,label,textarea,[role=button]",
                      )
                    )
                      onOpen?.(r);
                  }}
                >
                  {bulk && (
                    <MantineTable.Td className="select-cell">
                      <Checkbox
                        aria-label={"เลือก " + (columns[0]?.value?.(r) ?? r.id)}
                        checked={picked.includes(r.id)}
                        onChange={() => toggle(r.id)}
                      />
                    </MantineTable.Td>
                  )}
                  {visible.map((c, i) => (
                    <MantineTable.Td
                      key={c.id}
                      title={c.value ? String(c.value(r)) : undefined}
                      className={
                        (c.right ? "right " : "") +
                        (i === 0 ? "primary-cell" : "")
                      }
                    >
                      {onOpen && i === 0 ? (
                        <UnstyledButton
                          className="row-open"
                          onClick={() => onOpen(r)}
                        >
                          {c.cell(r)}
                        </UnstyledButton>
                      ) : (
                        <div className="cell">{c.cell(r)}</div>
                      )}
                    </MantineTable.Td>
                  ))}
                </MantineTable.Tr>
              ))}
            </MantineTable.Tbody>
          </MantineTable>
        </div>
      )}
      <footer className="pager">
        <SegmentedControl
          size="xs"
          className="pagesizes"
          aria-label="จำนวนรายการต่อหน้า"
          data={["20", "50", "100"]}
          value={String(pageSize)}
          onChange={(size) => {
            setPage(0);
            setPageSize(Number(size));
          }}
        />
        <div className="space" />
        <span>
          {data.length ? start + 1 : 0}–{start + shown.length} จาก {data.length}{" "}
          รายการ
        </span>
        <IconButton
          icon={ChevronLeft}
          title="หน้าก่อนหน้า"
          disabled={!index}
          onClick={() => setPage(index - 1)}
        />
        <IconButton
          icon={ChevronRight}
          title="หน้าถัดไป"
          disabled={start + pageSize >= data.length}
          onClick={() => setPage(index + 1)}
        />
      </footer>
    </div>
  );
}
