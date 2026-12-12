// Standard PHQ-9 and GAD-7 wording. Don't paraphrase: the scores are only
// meaningful with the official text. Scoring lives in the database.

export type QuestionnaireType = "PHQ9" | "GAD7";

export const ANSWER_OPTIONS = [
  "Not at all",
  "Several days",
  "More than half the days",
  "Nearly every day",
]; // index = score, 0 to 3

export const QUESTIONNAIRES: Record<
  QuestionnaireType,
  { name: string; title: string; stem: string; questions: string[] }
> = {
  PHQ9: {
    name: "PHQ-9",
    title: "Mood questionnaire",
    stem: "Over the last 2 weeks, how often have you been bothered by any of the following problems?",
    questions: [
      "Little interest or pleasure in doing things",
      "Feeling down, depressed, or hopeless",
      "Trouble falling or staying asleep, or sleeping too much",
      "Feeling tired or having little energy",
      "Poor appetite or overeating",
      "Feeling bad about yourself — or that you are a failure or have let yourself or your family down",
      "Trouble concentrating on things, such as reading the newspaper or watching television",
      "Moving or speaking so slowly that other people could have noticed? Or the opposite — being so fidgety or restless that you have been moving around a lot more than usual",
      "Thoughts that you would be better off dead or of hurting yourself in some way",
    ],
  },
  GAD7: {
    name: "GAD-7",
    title: "Anxiety questionnaire",
    stem: "Over the last 2 weeks, how often have you been bothered by the following problems?",
    questions: [
      "Feeling nervous, anxious or on edge",
      "Not being able to stop or control worrying",
      "Worrying too much about different things",
      "Trouble relaxing",
      "Being so restless that it is hard to sit still",
      "Becoming easily annoyed or irritable",
      "Feeling afraid as if something awful might happen",
    ],
  },
};

export function isQuestionnaireType(value: unknown): value is QuestionnaireType {
  return value === "PHQ9" || value === "GAD7";
}

/** Fixed rule, never AI: any answer above 0 on PHQ-9 question 9. */
export function needsSupport(type: QuestionnaireType, answers: number[]) {
  return type === "PHQ9" && answers[8] > 0;
}

/**
 * Severity bands for the doctor's charts: each starts at `min` and runs up to
 * the next. The cut-offs match score_questionnaire() in the database.
 */
export const SCORE_CHARTS: Record<
  QuestionnaireType,
  { max: number; bands: { min: number; label: string }[] }
> = {
  PHQ9: {
    max: 27,
    bands: [
      { min: 0, label: "Minimal" },
      { min: 5, label: "Mild" },
      { min: 10, label: "Moderate" },
      { min: 15, label: "Mod. severe" },
      { min: 20, label: "Severe" },
    ],
  },
  GAD7: {
    max: 21,
    bands: [
      { min: 0, label: "Minimal" },
      { min: 5, label: "Mild" },
      { min: 10, label: "Moderate" },
      { min: 15, label: "Severe" },
    ],
  },
};
