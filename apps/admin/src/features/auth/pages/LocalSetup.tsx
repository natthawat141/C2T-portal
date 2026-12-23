import { useState, type FormEvent, type ReactNode } from "react";
import {
  Alert,
  Button,
  Container,
  Divider,
  Loader,
  NumberInput,
  Paper,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import logo from "@c2t/brand/c2t-wordmark.svg";
import { apiRequest, PortalApiError } from "@c2t/api-client";
import type { Staff } from "@c2t/types";
import { message, submit } from "@/api/staffApi";
import { StaffLogin } from "./StaffLogin";

type Progress = { step: "account" | "cohort" | "ready" };
const key = ["local-setup"];
const emailProps = {
  type: "email",
  autoComplete: "off",
  required: true,
  maxLength: 254,
  pattern: "[^@ ]+@[cC]2[tT]\\.[tT][eE][sS][tT]",
  title: "ใช้อีเมลทดสอบที่ลงท้ายด้วย @c2t.test",
};

export default function LocalSetup({
  staff,
  children,
}: {
  staff: Staff | null;
  children: ReactNode;
}) {
  const cache = useQueryClient();
  const [contact, setContact] = useState("");
  const [error, setError] = useState("");
  const [number, setNumber] = useState<string | number>(1);
  const state = useQuery({
    queryKey: key,
    queryFn: () => apiRequest<Progress>("/admin/local-setup"),
  });
  const save = useMutation({
    mutationFn: (fields: Record<string, unknown>) =>
      submit<Progress>("/local-setup", fields),
    onSuccess: async (next, fields) => {
      if (next.step === "cohort") setContact(String(fields.contact));
      if (next.step === "ready")
        await cache.invalidateQueries({ queryKey: ["staff"] });
      cache.setQueryData(key, next);
    },
    onError: (err) => {
      setError(message(err));
      if (err instanceof PortalApiError && [401, 409].includes(err.status)) {
        void state.refetch();
        void cache.invalidateQueries({ queryKey: ["staff"] });
      }
    },
  });
  if (state.isPending) return <Loader m="xl" />;
  if (state.isError)
    return (
      <Alert m="lg" color="red">
        {message(state.error)}{" "}
        <Button onClick={() => void state.refetch()}>ลองใหม่</Button>
      </Alert>
    );
  if (state.data.step === "ready") return children;
  const first = state.data.step === "account";
  if (!first && !staff) return <StaffLogin initialContact={contact} firstRun />;
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    const data = new FormData(event.currentTarget);
    const value = (field: string) => String(data.get(field) ?? "").trim();
    const email = (field: string) => value(field).toLowerCase();
    setError("");
    if (first) return save.mutate({ contact: email("contact") });
    const support = email("support");
    const tech = email("tech");
    if (new Set([support, tech, staff?.contact]).size !== 3)
      return setError("ผู้อำนวยการ หัวหน้าทีมดูแลสมาชิก และผู้ดูแลระบบต้องใช้อีเมลคนละบัญชี");
    if (!value("label")) return setError("กรอกชื่อรุ่นก่อนสร้างรุ่น");
    save.mutate({
      number: Number(number),
      label: value("label"),
      support,
      tech,
    });
  }
  return (
    <Container size={520} py={first ? "10vh" : "xl"} lang="th">
      <Paper
        key={state.data.step}
        component="form"
        p="xl"
        withBorder
        onSubmit={onSubmit}
      >
        <Stack gap="md">
          <img src={logo} width={76} alt="C2T" />
          <Title order={1} size="h2">
            {first ? "สร้างบัญชีแรก" : "สร้างรุ่นแรก"}
          </Title>
          {first ? (
            <>
              <Text size="sm">
                เริ่มด้วยบัญชีผู้อำนวยการหลักสูตร เมื่อยืนยันอีเมลแล้ว
                คุณจะสร้างรุ่นและตั้งทีมดูแลสมาชิกได้
              </Text>
              <TextInput
                {...emailProps}
                name="contact"
                label="อีเมลผู้อำนวยการหลักสูตร"
                placeholder="director@c2t.test"
              />
              <Text size="sm" c="dimmed">
                ใช้เฉพาะอีเมลทดสอบที่ลงท้ายด้วย @c2t.test
                ระบบแสดงรหัสยืนยันในเครื่องและไม่ส่งอีเมลออกไป
              </Text>
            </>
          ) : (
            <>
              <Text size="sm">ผู้อำนวยการหลักสูตร · {staff?.contact}</Text>
              <NumberInput
                label="เลขรุ่น"
                value={number}
                onChange={setNumber}
                min={1}
                max={999}
                allowDecimal={false}
                required
              />
              <TextInput
                label="ชื่อรุ่น"
                name="label"
                placeholder="เช่น Founding Edition"
                maxLength={150}
                required
              />
              <Divider />
              <Title order={2} size="h4">
                ทีมงานเริ่มต้น
              </Title>
              <Text size="sm">
                สร้างอีก 2 บัญชีด้วยอีเมล @c2t.test คนละบัญชี ผู้ดูแลระบบจะเพิ่มบัญชี RM
                ได้หลังสร้างรุ่น
              </Text>
              <TextInput
                {...emailProps}
                name="support"
                label="หัวหน้าทีมดูแลสมาชิก"
                description="เพิ่มสมาชิก ขอสิทธิ์ให้ RM และมอบหมายผู้ดูแล"
                placeholder="lead@c2t.test"
              />
              <TextInput
                {...emailProps}
                name="tech"
                label="ผู้ดูแลระบบ"
                description="สร้างบัญชีเจ้าหน้าที่และเปิดสิทธิ์ที่ผ่านการอนุมัติ"
                placeholder="super@c2t.test"
              />
            </>
          )}
          {error && (
            <Alert color="red" role="alert">
              {error}
            </Alert>
          )}
          <Button type="submit" size="md" loading={save.isPending}>
            {first ? "สร้างบัญชี" : "สร้างรุ่นและบัญชีทีมงาน"}
          </Button>
        </Stack>
      </Paper>
    </Container>
  );
}
