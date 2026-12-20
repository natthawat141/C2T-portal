import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Handled gracefully via fallback UI
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] w-full flex items-center justify-center bg-cuw-surface p-6">
          <div className="w-full max-w-md flex flex-col gap-4 bg-background p-6 rounded-2xl border border-border shadow-xs">
            <Alert variant="destructive">
              <AlertCircle />
              <AlertTitle>ไม่สามารถแสดงหน้านี้ได้ชั่วคราว</AlertTitle>
              <AlertDescription>
                กรุณารีเฟรชหน้าเว็บหรือกลับไปหน้าเข้าสู่ระบบใหม่อีกครั้ง
              </AlertDescription>
            </Alert>
            <Button
              size="lg"
              className="h-12 rounded-xl"
              onClick={() => window.location.assign("/login")}
            >
              กลับหน้าเข้าสู่ระบบ
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
