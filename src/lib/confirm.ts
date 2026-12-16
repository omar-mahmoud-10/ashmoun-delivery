import { create } from "zustand";

type Ask = {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** How the confirm button looks: "danger" for what can't be undone, "primary" for a step forward. */
  kind?: "danger" | "primary";
};

export type Question = Required<Ask> & { answer: (yes: boolean) => void };

export const useQuestionStore = create<{ question: Question | null }>(() => ({ question: null }));

/** Answers "no" to the question on screen, if there is one. */
export function dismissQuestion() {
  useQuestionStore.getState().question?.answer(false);
}

/** Asks in the app's own sheet. Back, a tap outside, leaving the page and a newer question all answer "no". */
export function confirm({ cancelLabel = "لا، رجوع", kind = "danger", ...ask }: Ask) {
  dismissQuestion();
  return new Promise<boolean>((resolve) => {
    const question: Question = {
      ...ask,
      cancelLabel,
      kind,
      answer: (yes) => {
        useQuestionStore.setState((state) => (state.question === question ? { question: null } : state));
        resolve(yes);
      },
    };
    useQuestionStore.setState({ question });
  });
}
