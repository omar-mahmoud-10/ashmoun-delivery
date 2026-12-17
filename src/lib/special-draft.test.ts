import { expect, test, vi } from "vitest";
import { clearDrafts, isEmptyDraft, updateReplyDraft, useReplyDrafts, useSpecialDraft } from "./special-draft";

vi.mock("react-native", () => ({ Platform: { OS: "android" } }));
vi.mock("expo-image-manipulator", () => ({}));
vi.mock("expo-image-picker", () => ({}));
vi.mock("@/lib/toast", () => ({}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));

test("signing out leaves no request or chat reply for the next person on the device", () => {
  const photos = [{ uri: "file:///prescription.jpg" }];
  useSpecialDraft.setState({ text: "دوا الضغط", photos });
  updateReplyDraft("order", (draft) => ({ ...draft, text: "أنا في الدور التالت", photos }));

  clearDrafts();

  expect(isEmptyDraft(useSpecialDraft.getState())).toBe(true);
  expect(useReplyDrafts.getState()).toEqual({});
});
