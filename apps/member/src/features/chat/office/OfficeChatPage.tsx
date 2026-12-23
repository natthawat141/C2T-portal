import { useNavigate, useOutletContext, useParams } from "react-router";
import { loadOfficeMember, postOfficeMember } from "@/api/officeSession";
import type { ChatThread } from "@/api/portal";
import { useVisualViewportHeight } from "../hooks/useVisualViewportHeight";
import { chatPath } from "../state/chatDraft";
import { OfficeInbox } from "./OfficeInbox";
import "../components/ChatRoom.css";
import "./member.css";

// Keep the signed-in portal shell, URL history and unread badges while using
// the same conversation and permission checks as the standalone inbox.
export function OfficeChatPage() {
  const { threadId = "" } = useParams();
  const navigate = useNavigate();
  const { showInbox } = useOutletContext<{
    showInbox: (rows: ChatThread[]) => void;
  }>();
  const height = useVisualViewportHeight(Boolean(threadId));
  return (
    <OfficeInbox
      portal={{
        room: threadId,
        height,
        load: loadOfficeMember,
        post: postOfficeMember,
        showInbox,
        select: (id) =>
          navigate(id ? chatPath(id) : "/chats", { replace: !id }),
      }}
    />
  );
}
