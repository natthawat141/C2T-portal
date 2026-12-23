import { useState, type FormEvent } from "react";
import {
  Alert,
  Button,
  Container,
  Paper,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import logo from "@c2t/brand/c2t-wordmark.svg";
import type { Staff } from "@c2t/types";
import { message, submit } from "@/api/staffApi";
import { DevRolePicker } from "@/components/ui/DevRolePicker";

export function StaffLogin({
  initialContact,
  firstRun = false,
}: { initialContact?: string; firstRun?: boolean } = {}) {
  const cache = useQueryClient();
  const [contact, setContact] = useState(
    initialContact ??
      (import.meta.env.DEV && import.meta.env.VITE_C2T_LOCAL_SETUP !== "true"
        ? "admin@c2t.test"
        : ""),
  );
  const [testCode, setTestCode] = useState("");
  const [requested, setRequested] = useState(false);
  const [code, setCode] = useState("");
  const login = useMutation({
    mutationFn: async () => {
      if (!requested) {
        const result = await submit<{ localCode?: string }>(
          "/auth/otp/request",
          { contact },
        );
        if (import.meta.env.DEV) setTestCode(result.localCode ?? "");
        setRequested(true);
        return;
      }
      const staff = await submit<Staff>("/auth/otp/verify", { contact, code });
      cache.setQueryData(["staff"], staff);
    },
  });
  return (
    <Container size={440} py="12vh" lang="th">
      <Paper
        p="xl"
        shadow="xs"
        component="form"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (!login.isPending) login.mutate();
        }}
      >
        <Stack gap="lg">
          <img src={logo} width={80} alt="C2T" />
          <Title order={1} size="h2">
            เข้าสู่ระบบเจ้าหน้าที่
          </Title>
          {firstRun && !requested && (
            <Text size="sm">ใช้บัญชีผู้อำนวยการที่เพิ่งสร้างเพื่อยืนยันตัวตนและสร้างรุ่นแรก</Text>
          )}
          {import.meta.env.DEV && !requested && (
            <DevRolePicker disabled={login.isPending} />
          )}
          <TextInput
            label="อีเมลเจ้าหน้าที่"
            type="email"
            autoComplete="username"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            required
            readOnly={requested}
            size="md"
          />
          {requested && (
            <>
              <Text size="sm">
                {import.meta.env.DEV && testCode
                  ? "กดกรอกรหัสทดสอบ แล้วกดเข้าสู่ระบบ"
                  : "หากอีเมลนี้ใช้งานได้ โปรดตรวจสอบรหัสยืนยันในอีเมล"}
              </Text>
              <TextInput
                size="md"
                label="รหัสยืนยัน 6 หลัก"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                pattern="[0-9]{6}"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
              {import.meta.env.DEV && testCode && (
                <Button
                  type="button"
                  variant="light"
                  onClick={() => setCode(testCode)}
                >
                  กรอกรหัสทดสอบ
                </Button>
              )}
            </>
          )}
          {login.isError && <Alert color="red">{message(login.error)}</Alert>}
          <Button type="submit" loading={login.isPending}>
            {requested ? "เข้าสู่ระบบ" : "ขอรหัสยืนยัน"}
          </Button>
          {requested && (
            <Button
              type="button"
              variant="subtle"
              onClick={() => {
                setCode("");
                setTestCode("");
                setRequested(false);
                login.reset();
              }}
            >
              เปลี่ยนอีเมลหรือขอรหัสใหม่
            </Button>
          )}
          {import.meta.env.DEV && testCode && (
            <Text c="gray.7" size="sm">
              ทดสอบในเครื่องเท่านั้น ระบบจะไม่ส่งอีเมล
            </Text>
          )}
        </Stack>
      </Paper>
    </Container>
  );
}
