import { expect, test } from "vitest";
import { confirm, useQuestionStore } from "./confirm";

const ask = (title: string) => confirm({ title, message: "", confirmLabel: "أيوه" });

test("a newer question answers the one it replaces with no, and a late yes to the old one changes nothing", async () => {
  const first = ask("ترجع الفلوس؟");
  const shown = useQuestionStore.getState().question;
  const second = ask("تلغي الطلب؟");
  shown?.answer(true);
  expect(await first).toBe(false);
  expect(useQuestionStore.getState().question?.title).toBe("تلغي الطلب؟");
  useQuestionStore.getState().question?.answer(true);
  expect(await second).toBe(true);
  expect(useQuestionStore.getState().question).toBeNull();
});
