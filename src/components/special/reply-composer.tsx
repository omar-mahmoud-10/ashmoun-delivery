import type { MessageContent } from "@/convex/lib/specialOrders";
import { errorMessage } from "@/lib/errors";
import { haptics } from "@/lib/haptics";
import { emptyDraft, updateReplyDraft, useDraftUpload, useReplyDrafts, useReplySending, withoutSent } from "@/lib/special-draft";
import { showToast } from "@/lib/toast";
import { Composer } from "./composer";

type Props = {
  orderId: string;
  send: (messages: MessageContent[]) => Promise<unknown>;
  photoLimit: number;
  withVoice?: boolean;
};

export function ReplyComposer({ orderId, send, photoLimit, withVoice }: Props) {
  const upload = useDraftUpload();
  const draft = useReplyDrafts((drafts) => drafts[orderId]) ?? emptyDraft;
  const sending = useReplySending((orders) => orders[orderId]) ?? false;

  async function onSend() {
    useReplySending.setState({ [orderId]: true });
    try {
      await send(await upload(draft));
      haptics.tap();
      updateReplyDraft(orderId, (latest) => withoutSent(latest, draft));
    } catch (e) {
      showToast({ message: errorMessage(e, "الرسالة ماوصلتش، ابعتها تاني"), tone: "error" });
    } finally {
      useReplySending.setState({ [orderId]: false });
    }
  }

  return (
    <Composer
      draft={draft}
      onChange={(update) => updateReplyDraft(orderId, update)}
      onSend={() => void onSend()}
      sending={sending}
      photoLimit={photoLimit}
      withVoice={withVoice}
    />
  );
}
