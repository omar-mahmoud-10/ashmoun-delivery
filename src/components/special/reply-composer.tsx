import { useState } from "react";
import type { MessageContent } from "@/convex/lib/specialOrders";
import { errorMessage } from "@/lib/errors";
import { haptics } from "@/lib/haptics";
import { emptyDraft, useDraftUpload, withoutSent } from "@/lib/special-draft";
import { showToast } from "@/lib/toast";
import { Composer } from "./composer";

type Props = { send: (messages: MessageContent[]) => Promise<unknown>; photoLimit: number; withVoice?: boolean };

export function ReplyComposer({ send, photoLimit, withVoice }: Props) {
  const upload = useDraftUpload();
  const [draft, setDraft] = useState(emptyDraft);
  const [sending, setSending] = useState(false);

  async function onSend() {
    setSending(true);
    try {
      await send(await upload(draft));
      haptics.tap();
      setDraft((latest) => withoutSent(latest, draft));
    } catch (e) {
      showToast({ message: errorMessage(e, "الرسالة ماوصلتش، ابعتها تاني"), tone: "error" });
    } finally {
      setSending(false);
    }
  }

  return (
    <Composer
      draft={draft}
      onChange={setDraft}
      onSend={() => void onSend()}
      sending={sending}
      photoLimit={photoLimit}
      withVoice={withVoice}
    />
  );
}
