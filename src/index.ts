import express, { NextFunction, Request, Response } from 'express';
import bodyParser from 'body-parser';
import path from 'path';
import cookieParser from 'cookie-parser';
import csrf from 'csurf';
import { getOpenAICoverLetterResult, getOpenAICVResult, OPENAI_MODEL } from './ask-openai';
import { getGoogleAICoverLetterResult, getGoogleAICVResult, GOOGLEAI_MODEL } from './ask-googleai';
import { getAnthropicCoverLetterResult, getAnthropicCVResult, ANTHROPIC_MODEL } from './ask-anthropic';
import { getAuthToken, getGoogleCloudProject } from './utils';
import { PREDEFINED_SPECIAL_NOTES, buildSpecialNotes, normalizeSelectedNoteTitles } from './special-notes';
import {
  WORD_COUNT_OPTIONS,
  getClientValidationConfigJson,
  getRequiredFieldSummary,
  validateForm,
} from './validation';

type GenerationStatus = 'idle' | 'success' | 'error';

interface GenerationResult {
  status: GenerationStatus;
  content: string;
}

interface TemplateResults {
  googleAICV: GenerationResult;
  openAICV: GenerationResult;
  anthropicCV: GenerationResult;
  googleAICoverLetter: GenerationResult;
  openAICoverLetter: GenerationResult;
  anthropicCoverLetter: GenerationResult;
}

const createInitialResults = (): TemplateResults => ({
  googleAICV: {
    status: 'idle',
    content: 'Waiting for your job description for CV generation',
  },
  openAICV: {
    status: 'idle',
    content: 'Waiting for your job description for CV generation',
  },
  anthropicCV: {
    status: 'idle',
    content: 'Waiting for your job description for CV generation',
  },
  googleAICoverLetter: {
    status: 'idle',
    content: 'Waiting for your question for Cover Letter',
  },
  openAICoverLetter: {
    status: 'idle',
    content: 'Waiting for your question for Cover Letter',
  },
  anthropicCoverLetter: {
    status: 'idle',
    content: 'Waiting for your question for Cover Letter',
  },
});

const createUniformResults = (status: GenerationStatus, content: string): TemplateResults => ({
  googleAICV: { status, content },
  openAICV: { status, content },
  anthropicCV: { status, content },
  googleAICoverLetter: { status, content },
  openAICoverLetter: { status, content },
  anthropicCoverLetter: { status, content },
});

const mapSettledResult = (
  result: PromiseSettledResult<string>,
  contexts: { logContext: string; userMessagePrefix: string }
): GenerationResult => {
  if (result.status === 'fulfilled') {
    return { status: 'success', content: result.value };
  }

  const reason = result.reason;
  const message = reason instanceof Error ? reason.message : 'Unknown error occurred';
  console.error(`${contexts.logContext}:`, reason);

  return {
    status: 'error',
    content: `${contexts.userMessagePrefix}: ${message}`,
  };
};

const app = express();
const port = process.env.PORT || 3000;

// Make the predefined special notes and word-count options available to every rendered template.
app.locals.predefinedNotes = PREDEFINED_SPECIAL_NOTES;
app.locals.wordCountOptions = WORD_COUNT_OPTIONS;

// Make the form validation configuration available to every rendered template:
// - `validationConfigJson`: field descriptors and allowed values, consumed by the client-side script;
// - `requiredFieldSummary`: human-readable list of the required fields, shown in the validation modal.
app.locals.validationConfigJson = getClientValidationConfigJson();
app.locals.requiredFieldSummary = getRequiredFieldSummary();

// --- Environment Variable Checks ---
const envErrors: string[] = [];

if (!process.env.OPENAI_API_KEY) {
  envErrors.push('OPENAI_API_KEY is not set. OpenAI features may not work.');
}
if (!process.env.ANTHROPIC_API_KEY) {
  envErrors.push('ANTHROPIC_API_KEY is not set. Anthropic features may not work.');
}

const configuredGoogleProject = getGoogleCloudProject();
if (!configuredGoogleProject) {
  envErrors.push(
    'Google Cloud project ID could not be resolved (checked GOOGLE_CLOUD_PROJECT, ADC credentials, and gcloud config). GoogleAI features will not work.'
  );
}

const configuredAuthToken = getAuthToken();
if (!configuredAuthToken) {
  envErrors.push('AUTH_TOKEN is not set or is empty. The application is insecure, and submissions will be blocked.');
}
// --- End Environment Variable Checks ---

app.use(bodyParser.urlencoded({ extended: true }));
app.use(cookieParser());
const csrfProtection = csrf({ cookie: true });

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '../views'));
app.use(express.static('public'));

app.get('/', csrfProtection, (req: Request, res: Response) => {
  res.render('index', {
    envErrors,
    results: createInitialResults(),
    csrfToken: (req as any).csrfToken(),
    formError: null,
    selectedCombination: 'openai-googleai',
    isInitialLoad: true,
  });
});

app.post('/', csrfProtection, async (req: Request, res: Response) => {
  const csrfTokenValue = (req as any).csrfToken();
  const { job, language, position, words, token: submittedToken, providersCombination } = req.body;
  const companyFromRequest = req.body.company;
  const searchCompanyInfo = req.body.searchCompany === 'true';
  const enableSpecialInstructions = req.body.enableSpecialInstructions === 'true';
  const specialInstructions = req.body.specialInstructions || '';
  const useSeparateCVInstructions = req.body.useSeparateCVInstructions === 'true';
  const cvSpecialInstructions = req.body.cvSpecialInstructions || '';

  // Predefined notes follow the same logic as the custom special instructions:
  // - `predefinedNotes` is the first checkbox set (cover letter, and CV too by default).
  // - `cvPredefinedNotes` is the second checkbox set, only honored when the user
  //   opted in to separate CV instructions.
  const selectedCoverLetterPredefinedNotes = normalizeSelectedNoteTitles(req.body.predefinedNotes);
  const selectedCVPredefinedNotes = useSeparateCVInstructions
    ? normalizeSelectedNoteTitles(req.body.cvPredefinedNotes)
    : selectedCoverLetterPredefinedNotes;

  const validCombinations = ['openai-googleai', 'openai-anthropic', 'googleai-anthropic'];
  const selectedCombination = validCombinations.includes(providersCombination) ? providersCombination : 'openai-googleai';

  const baseRenderOptionsForPost = {
    envErrors,
    results: createUniformResults('error', 'An error occurred or input was missing.'),
    csrfToken: csrfTokenValue,
    formError: null as string | null,
    selectedCombination,
    isInitialLoad: false,
  };

  // Server-side validation. This is only a backup: the browser validates the same
  // rules (see src/validation.ts and views/partials/scripts.ejs) before submitting,
  // so in normal use this branch is never reached.
  const validationIssues = validateForm({
    token: submittedToken,
    company: companyFromRequest,
    position,
    job,
    language,
    words,
    searchCompany: req.body.searchCompany,
  });

  if (validationIssues.length > 0) {
    return res.render('index', {
      ...baseRenderOptionsForPost,
      formError: `Missing or invalid required fields: ${validationIssues.map((issue) => issue.label).join(', ')}.`,
      results: createUniformResults('error', 'Missing or invalid required fields.'),
    });
  }

  // At this point, validation guarantees that `companyFromRequest` is a non-empty
  // string whenever company-specific context is enabled.
  const companyForProcessing = searchCompanyInfo ? String(companyFromRequest).trim() : 'Unknown';

  if (!configuredAuthToken) {
    return res.render('index', {
      ...baseRenderOptionsForPost,
      formError: 'Security Alert: Application AUTH_TOKEN is not configured. Submission rejected.',
      results: createUniformResults('error', 'AUTH_TOKEN not configured.'),
    });
  }

  if (submittedToken !== configuredAuthToken) {
    return res.render('index', {
      ...baseRenderOptionsForPost,
      formError: 'Invalid token.',
      results: createUniformResults('error', 'Invalid token.'),
    });
  }

  // Build the combined special notes for each document: selected predefined notes
  // (in form order, in the selected language) followed by the custom note, if any.
  //
  // - Cover letter: predefined notes = first checkbox set; custom note = shared
  //   special instructions.
  // - CV: by default it reuses the cover-letter predefined notes and the shared
  //   special instructions. When the user opts in to separate CV instructions,
  //   it uses the second checkbox set and the dedicated CV instructions instead.
  // Custom text is only used when custom guidance is enabled; predefined notes
  // do not depend on that toggle.
  const customCoverLetterNote = enableSpecialInstructions ? specialInstructions : '';
  const customCVNote = enableSpecialInstructions
    ? useSeparateCVInstructions
      ? cvSpecialInstructions
      : specialInstructions
    : '';

  const coverLetterSpecialNotes = buildSpecialNotes(selectedCoverLetterPredefinedNotes, language, customCoverLetterNote);
  const cvSpecialNotes = buildSpecialNotes(selectedCVPredefinedNotes, language, customCVNote);

  // The prompt builders only include special instructions when the flag is true
  // and the text is non-empty, so the flag simply reflects whether there is text.
  const enableCoverLetterSpecialNotes = coverLetterSpecialNotes.trim() !== '';
  const enableCVSpecialNotes = cvSpecialNotes.trim() !== '';

  const dryRun = false;

  const runGoogleAI = selectedCombination === 'openai-googleai' || selectedCombination === 'googleai-anthropic';
  const runOpenAI = selectedCombination === 'openai-googleai' || selectedCombination === 'openai-anthropic';
  const runAnthropic = selectedCombination === 'openai-anthropic' || selectedCombination === 'googleai-anthropic';

  const googleAICVPromise = runGoogleAI
    ? getGoogleAICVResult(
        job,
        position,
        language,
        enableCVSpecialNotes,
        cvSpecialNotes,
        dryRun
      )
    : Promise.resolve('Not selected');

  const openAICVPromise = runOpenAI
    ? getOpenAICVResult(
        job,
        position,
        language,
        enableCVSpecialNotes,
        cvSpecialNotes,
        dryRun
      )
    : Promise.resolve('Not selected');

  const anthropicCVPromise = runAnthropic
    ? getAnthropicCVResult(
        job,
        position,
        language,
        enableCVSpecialNotes,
        cvSpecialNotes,
        dryRun
      )
    : Promise.resolve('Not selected');

  const googleAICoverLetterPromise = runGoogleAI
    ? getGoogleAICoverLetterResult(
        companyForProcessing,
        position,
        job,
        language,
        words,
        searchCompanyInfo,
        enableCoverLetterSpecialNotes,
        coverLetterSpecialNotes,
        dryRun
      )
    : Promise.resolve('Not selected');

  const openAICoverLetterPromise = runOpenAI
    ? getOpenAICoverLetterResult(
        companyForProcessing,
        position,
        job,
        language,
        words,
        searchCompanyInfo,
        enableCoverLetterSpecialNotes,
        coverLetterSpecialNotes,
        dryRun
      )
    : Promise.resolve('Not selected');

  const anthropicCoverLetterPromise = runAnthropic
    ? getAnthropicCoverLetterResult(
        companyForProcessing,
        position,
        job,
        language,
        words,
        searchCompanyInfo,
        enableCoverLetterSpecialNotes,
        coverLetterSpecialNotes,
        dryRun
      )
    : Promise.resolve('Not selected');

  const [
    googleAICVResponse,
    openAICVResponse,
    anthropicCVResponse,
    googleAICoverLetterResponse,
    openAICoverLetterResponse,
    anthropicCoverLetterResponse,
  ] = await Promise.allSettled([
    googleAICVPromise,
    openAICVPromise,
    anthropicCVPromise,
    googleAICoverLetterPromise,
    openAICoverLetterPromise,
    anthropicCoverLetterPromise,
  ]);

  const finalResults: TemplateResults = {
    googleAICV: mapSettledResult(googleAICVResponse, {
      logContext: 'Error with GoogleAI CV generation',
      userMessagePrefix: 'Error generating CV with GoogleAI',
    }),
    openAICV: mapSettledResult(openAICVResponse, {
      logContext: 'Error with OpenAI CV generation',
      userMessagePrefix: 'Error generating CV with OpenAI',
    }),
    anthropicCV: mapSettledResult(anthropicCVResponse, {
      logContext: 'Error with Anthropic CV generation',
      userMessagePrefix: 'Error generating CV with Anthropic',
    }),
    googleAICoverLetter: mapSettledResult(googleAICoverLetterResponse, {
      logContext: 'Error with GoogleAI Cover Letter generation',
      userMessagePrefix: 'Error generating Cover Letter with GoogleAI',
    }),
    openAICoverLetter: mapSettledResult(openAICoverLetterResponse, {
      logContext: 'Error with OpenAI Cover Letter generation',
      userMessagePrefix: 'Error generating Cover Letter with OpenAI',
    }),
    anthropicCoverLetter: mapSettledResult(anthropicCoverLetterResponse, {
      logContext: 'Error with Anthropic Cover Letter generation',
      userMessagePrefix: 'Error generating Cover Letter with Anthropic',
    }),
  };

  res.render('index', {
    envErrors,
    results: finalResults,
    csrfToken: csrfTokenValue,
    formError: null,
    selectedCombination,
    isInitialLoad: false,
  });
});

// CSRF error handler middleware
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  if (err.code === 'EBADCSRFTOKEN') {
    console.warn('CSRF Token Validation Failed for request to:', req.path);
    res.status(403).render('index', {
      envErrors,
      results: createInitialResults(),
      csrfToken: (req as any).csrfToken ? (req as any).csrfToken() : '',
      formError:
        'Invalid form submission token. Please refresh the page and try again. Ensure cookies are enabled in your browser.',
      selectedCombination: 'openai-googleai',
      isInitialLoad: true,
    });
  } else {
    next(err);
  }
});

app.listen(port, () => {
  console.log(`Server started on http://localhost:${port}`);
  console.log('Configured Models:');
  console.log(`- OpenAI: ${OPENAI_MODEL}`);
  console.log(`- GoogleAI: ${GOOGLEAI_MODEL} (project: ${configuredGoogleProject || 'not configured'})`);
  console.log(`- Anthropic: ${ANTHROPIC_MODEL}`);
  if (envErrors.length > 0) {
    console.warn('--- Configuration Issues Detected ---');
    envErrors.forEach((err) => console.warn(`- ${err}`));
    console.warn('------------------------------------');
  }
});

