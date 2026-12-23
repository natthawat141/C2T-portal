import { useState } from "react";
import { useSearchParams } from "react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Divider,
  Group,
  Loader,
  Modal,
  SimpleGrid,
  Stack,
  Text,
  ThemeIcon,
  UnstyledButton,
} from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import {
  ArrowLeftRight,
  PanelsTopLeft,
  BriefcaseBusiness,
  Headphones,
  ChevronDown,
  ChartNoAxesCombined,
  Check,
  ChevronRight,
  ClipboardCheck,
  ContactRound,
  GraduationCap,
  Headset,
  ShieldCheck,
  UserRoundCheck,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { PortalApiError, sqliteMode } from "@c2t/api-client";
import { roleNames as names, type Role } from "@c2t/permissions";
import type { Staff } from "@c2t/types";
import { message, submit } from "@/api/staffApi";

const accounts = {
  L: ["support", "ทั้งรุ่น · มอบหมายงานและดูแลเคส", Headphones],
  B: ["bd", "ติดตามดีลที่ส่งต่อ", BriefcaseBusiness],
  P: ["admin", "ทะเบียนและตารางเรียน", GraduationCap],
  D: ["director", "ให้คะแนนและพิจารณาคำขอ", UserRoundCheck],
  H: ["lead", "จัดทีมและมอบหมาย RM", UsersRound],
  C: ["center", "รับเรื่องจากคิวภาษาไทย", Headset],
  R: ["rm", "เฉพาะผู้เรียนที่ได้รับมอบหมาย", ContactRound],
  E: ["judge", "ดูคาบที่ได้รับมอบหมาย", ClipboardCheck],
  V: ["viewer", "ดูรายงานภาพรวม", ChartNoAxesCombined],
  S: ["super", "ดูแลบัญชีและสิทธิ์", ShieldCheck],
} satisfies Record<Role, [string, string, LucideIcon]>;

const devRolesEnabled =
  sqliteMode &&
  import.meta.env.VITE_ENABLE_DEMO_ACCOUNTS !== "false" &&
  import.meta.env.VITE_API_BASE_URL === "/api/v1" &&
  ["localhost", "127.0.0.1"].includes(window.location.hostname);

export function DevRolePicker({
  staff,
  disabled,
}: {
  staff?: Staff;
  disabled: boolean;
}) {
  const [more, setMore] = useState(false);
  const cache = useQueryClient();
  const [params, setParams] = useSearchParams();
  const open = params.get("dev") === "roles";
  const compact = useMediaQuery("(max-width: 640px)");
  function setOpen(show: boolean) {
    const next = new URLSearchParams(params);
    if (show) next.set("dev", "roles");
    else next.delete("dev");
    setParams(next, { replace: true });
  }
  const signIn = useMutation({
    mutationFn: async (contact: string) => {
      if (!devRolesEnabled) throw new Error("Local SQLite mode required");
      // Use the normal local challenge. The server always looks up the actual grants.
      const { localCode } = await submit<{ localCode?: string }>(
        "/auth/otp/request",
        { contact },
      );
      if (!localCode) throw new Error("Local delivery unavailable");
      return submit<Staff>("/auth/otp/verify", { contact, code: localCode });
    },
    onSuccess: async (next) => {
      await cache.cancelQueries();
      cache.removeQueries({ predicate: (q) => q.queryKey[0] !== "staff" });
      cache.getMutationCache().clear();
      setParams({}, { replace: true });
      cache.setQueryData(["staff"], next);
      window.scrollTo(0, 0);
    },
    onError: () => void cache.invalidateQueries({ queryKey: ["staff"] }),
  });
  function option(role: Role | "demo", second = false) {
    const [account, summary, Icon] =
      role === "demo"
        ? ([
            "workspace",
            "Support Lead · Director · BD",
            PanelsTopLeft,
          ] as const)
        : accounts[role];
    const contact = (second ? "super2" : account) + "@c2t.test";
    const title = second
      ? "Tech Admin 2"
      : role === "demo"
        ? "สำรวจงานทั้งรุ่น"
        : names[role];
    const selected = staff?.contact === contact;
    return (
      <UnstyledButton
        key={contact}
        type="button"
        aria-label={title}
        aria-current={selected || undefined}
        disabled={signIn.isPending || selected}
        onClick={() => signIn.mutate(contact)}
        px={compact ? 6 : 12}
        py={compact ? 3 : 8}
        bg={selected ? "blue.0" : undefined}
        style={{
          borderRadius: 12,
          border: compact ? "none" : "1px solid var(--mantine-color-gray-3)",
        }}
        className="staff-dev-role"
      >
        <Group wrap="nowrap" gap="sm" mih={46}>
          <ThemeIcon size={36} radius="md" variant="light">
            <Icon size={20} />
          </ThemeIcon>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Text fw={600} size="md">
              {title}
            </Text>
            <Text size="sm" c="gray.7">
              {second ? "ผู้ดูแลคนที่สองสำหรับเปิดสิทธิ์" : summary}
            </Text>
          </div>
          {signIn.isPending && signIn.variables === contact ? (
            <Loader size={18} />
          ) : selected ? (
            <Check color="#1d4e9c" size={18} />
          ) : (
            <ChevronRight size={17} color="#64748b" />
          )}
        </Group>
      </UnstyledButton>
    );
  }
  if (!devRolesEnabled) return null;
  return (
    <>
      <Button
        type="button"
        disabled={disabled}
        leftSection={<ArrowLeftRight size={17} />}
        size={staff ? "sm" : "md"}
        variant="light"
        onClick={() => {
          setMore(
            !!staff?.grants.some((g) =>
              ["P", "H", "C", "E", "V"].includes(g.role),
            ),
          );
          signIn.reset();
          setOpen(true);
        }}
      >
        {staff ? "สลับบทบาท" : "เลือกบทบาททดสอบ"}
      </Button>
      {!staff && <Divider label="หรือใช้อีเมล" />}
      <Modal
        opened={open}
        onClose={() => !signIn.isPending && setOpen(false)}
        withCloseButton={!signIn.isPending}
        fullScreen={compact}
        size={720}
        title={
          <Text fw={650} size="xl">
            เลือกบทบาททดสอบ
          </Text>
        }
      >
        <Stack gap="sm" lang="th">
          <Text size="sm" c="gray.7">
            Dev · แตะเพื่อเข้าใช้บัญชีทดสอบ ข้อมูลที่แก้ไขจะบันทึกในเครื่อง
          </Text>
          {signIn.isError && (
            <Alert color="red" role="alert">
              {signIn.error instanceof PortalApiError &&
              signIn.error.status === 403
                ? "บัญชีทดสอบนี้ไม่พร้อมใช้งาน กรุณาตรวจสอบบัญชีและข้อมูลตัวอย่าง"
                : message(signIn.error)}
            </Alert>
          )}
          <SimpleGrid cols={compact ? 1 : 2} spacing={compact ? 5 : "xs"}>
            {option("demo")}
            {(["L", "R", "B", "D", "S"] as Role[]).map((role) => option(role))}
          </SimpleGrid>
          <Button
            variant="subtle"
            aria-expanded={more}
            onClick={() => setMore(!more)}
            rightSection={<ChevronDown size={17} />}
          >
            บทบาทเฉพาะทางและบัญชีทดสอบ
          </Button>
          {more && (
            <SimpleGrid cols={compact ? 1 : 2} spacing="xs">
              {(["P", "H", "C", "E", "V"] as Role[]).map((role) =>
                option(role),
              )}
              {option("S", true)}
            </SimpleGrid>
          )}
        </Stack>
      </Modal>
    </>
  );
}
