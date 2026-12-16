import { UNLIMITED_WORD_COUNT } from './validation';

export interface ConversationTurn {
  role: 'user' | 'assistant';
  content: string;
}

/**
 * Builds the final user turn for the cover-letter conversation, either specifying
 * a target word count or instructing the model to choose the best length.
 */
function buildCoverLetterFinalPrompt(
  language: string,
  position: string,
  company: string,
  words: string,
  searchCompanyInfo: boolean
): string {
  const includeCompany = Boolean(searchCompanyInfo && company && company !== 'Unknown');
  const isUnlimited = !words || words.trim() === '' || words === UNLIMITED_WORD_COUNT;

  if (language === 'French') {
    const target = includeCompany
      ? `au poste de "${position}" au sein de l'entreprise "${company}"`
      : `au poste de "${position}"`;

    if (isUnlimited) {
      return `S'il te plaît, rédiges une lettre de motivation en francais pour postuler ${target}. Il n'y a pas de limite de mots : choisis la longueur la plus adaptée au contenu.`;
    }
    return `S'il te plaît, rédiges une lettre de motivation de ${words} mots en francais pour postuler ${target}.`;
  }

  const target = includeCompany
    ? `for the "${position}" position at the "${company}" company`
    : `for the "${position}" position`;

  if (isUnlimited) {
    return `Please write a cover letter in english to apply ${target}. Do not restrict the word count; choose the best length for the content.`;
  }
  return `Please write a ${words} words cover letter in english to apply ${target}.`;
}

export function getCoverLetterConversation(
  language: string,
  cv: string,
  job: string,
  position: string,
  company: string,
  words: string,
  searchCompanyInfo: boolean,
  enableSpecialInstructions?: boolean,
  specialInstructions?: string
): ConversationTurn[] {
  const finalPrompt = buildCoverLetterFinalPrompt(language, position, company, words, searchCompanyInfo);

  if (language === 'French') {
    const turns: ConversationTurn[] = [
      { role: 'user', content: "Peux-tu m'aider à rédiger une lettre de motivation ?" },
      { role: 'assistant', content: "Bien sûr, veuillez fournir votre historique professionnel source." },
      { role: 'user', content: cv },
      { role: 'assistant', content: "Merci. Maintenant, veuillez fournir la description du poste." },
      { role: 'user', content: job },
    ];

    if (enableSpecialInstructions && specialInstructions && specialInstructions.trim() !== '') {
      turns.push(
        { role: 'assistant', content: "Y a-t-il des instructions particulières ou des directives que je devrais suivre lors de la rédaction ?" },
        { role: 'user', content: specialInstructions.trim() }
      );
    }
    turns.push(
      { role: 'assistant', content: "C'est noté. Que voulez-vous que je fasse ensuite ?" },
      { role: 'user', content: finalPrompt }
    );
    return turns;
  } else {
    const turns: ConversationTurn[] = [
      { role: 'user', content: "Can you help me write a cover letter?" },
      { role: 'assistant', content: "Sure, please provide your source professional history." },
      { role: 'user', content: cv },
      { role: 'assistant', content: "Thank you. Now please provide the job description." },
      { role: 'user', content: job },
    ];

    if (enableSpecialInstructions && specialInstructions && specialInstructions.trim() !== '') {
      turns.push(
        { role: 'assistant', content: "Are there any specific instructions or guidelines I should follow while writing?" },
        { role: 'user', content: specialInstructions.trim() }
      );
    }
    turns.push(
      { role: 'assistant', content: "Got it. What would you like me to do next?" },
      { role: 'user', content: finalPrompt }
    );
    return turns;
  }
}

export function getCVConversation(
  language: string,
  cv: string,
  job: string,
  position: string,
  enableSpecialInstructions?: boolean,
  specialInstructions?: string
): ConversationTurn[] {
  if (language === 'French') {
    const turns: ConversationTurn[] = [
      { role: 'user', content: "Peux-tu m'aider à générer un CV personnalisé ?" },
      { role: 'assistant', content: "Bien sûr, veuillez fournir votre historique professionnel source." },
      { role: 'user', content: cv },
      { role: 'assistant', content: "Merci. Maintenant, veuillez fournir la description du poste." },
      { role: 'user', content: job },
    ];

    if (enableSpecialInstructions && specialInstructions && specialInstructions.trim() !== '') {
      turns.push(
        { role: 'assistant', content: "Y a-t-il des instructions particulières ou des directives que je devrais suivre lors de la génération du CV ?" },
        { role: 'user', content: specialInstructions.trim() }
      );
    }
    turns.push(
      { role: 'assistant', content: "C'est noté. Que voulez-vous que je fasse ensuite ?" },
      { role: 'user', content: `En te basant sur la description de poste fournie pour le rôle de "${position}", génère un CV personnalisé en français.` }
    );
    return turns;
  } else {
    const turns: ConversationTurn[] = [
      { role: 'user', content: "Can you help me generate a tailored CV?" },
      { role: 'assistant', content: "Sure, please provide your source professional history." },
      { role: 'user', content: cv },
      { role: 'assistant', content: "Thank you. Now please provide the job description." },
      { role: 'user', content: job },
    ];

    if (enableSpecialInstructions && specialInstructions && specialInstructions.trim() !== '') {
      turns.push(
        { role: 'assistant', content: "Are there any specific instructions or guidelines I should follow while generating the CV?" },
        { role: 'user', content: specialInstructions.trim() }
      );
    }
    turns.push(
      { role: 'assistant', content: "Got it. What would you like me to do next?" },
      { role: 'user', content: `Based on the provided job description for the "${position}" role, generate a tailored CV in english.` }
    );
    return turns;
  }
}

