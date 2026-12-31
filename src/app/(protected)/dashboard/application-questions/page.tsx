import { AiToolGate, ApplicationQuestionsView } from "@/frontend/modules/ai-tools";
import { loadApplicationQuestionsPage } from "@/frontend/modules/ai-tools/server";

export default async function ApplicationQuestionsPage() {
  const { unlocked, ai, skill, savedCvs, savedAnswers } = await loadApplicationQuestionsPage();
  return (
    <AiToolGate feature="Application questions" unlocked={unlocked}>
      <ApplicationQuestionsView ai={ai} skill={skill} savedCvs={savedCvs} savedAnswers={savedAnswers} />
    </AiToolGate>
  );
}
