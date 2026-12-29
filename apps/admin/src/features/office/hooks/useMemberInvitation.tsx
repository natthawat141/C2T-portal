import { useState } from "react";
import { Modal } from "@mantine/core";
import { Link2 } from "lucide-react";
import type { Person } from "@c2t/types/office";
import { byId, useOffice } from "../lib/context";
import { Button } from "../components/Controls";
import { InvitationForm } from "../components/MemberInvitation";

export function useMemberInvitation() {
  const { d, can } = useOffice();
  const [id, select] = useState("");
  const [saving, setSaving] = useState(false);
  const allowed =
    (d.context.role === "X" || d.context.role === "P") && can("member.review");
  const selected = allowed && byId(d.people, id);
  const person = selected && selected.status === "approved" ? selected : null;
  return {
    allowed,
    trigger: (m: Person, label = "ลิงก์เชิญ", primary = false) =>
      allowed &&
      m.status === "approved" && (
        <Button
          kind={primary ? "primary" : ""}
          icon={Link2}
          onClick={() => select(m.id)}
          aria-haspopup="dialog"
          aria-label={"ลิงก์เชิญ " + m.name}
        >
          {label}
        </Button>
      ),
    dialog: (
      <Modal
        opened={!!person}
        title="ลิงก์เชิญเข้า Portal"
        size={468}
        classNames={{ header: "edit-head" }}
        closeOnClickOutside={false}
        closeOnEscape={!saving}
        closeButtonProps={{ "aria-label": "ปิด", disabled: saving }}
        onClose={() => {
          if (!saving) select("");
        }}
      >
        {person && (
          <InvitationForm
            key={person.id}
            person={person}
            saving={saving}
            setSaving={setSaving}
          />
        )}
      </Modal>
    ),
  };
}
