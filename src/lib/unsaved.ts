import { usePreventRemove } from "expo-router";
import { confirm } from "@/lib/confirm";

/** Asks before the screen is left while it has unsaved edits. `discard` must drop them. */
export function useLeaveQuestion(unsaved: boolean, discard: () => void) {
  usePreventRemove(unsaved, ({ repeat }) => {
    void confirm({ title: "تخرج من غير حفظ؟", message: "التعديلات اللي ماتحفظتش هتضيع.", confirmLabel: "اخرج من غير حفظ" }).then((leave) => {
      if (!leave) return;
      discard();
      repeat();
    });
  });
}
