# Generate Custom CV and Cover Letter Using OpenAI, GoogleAI, and Anthropic

A Node.js / TypeScript web application that generates a tailored CV and a cover letter from a single job description. For each submission, two LLM providers are called concurrently so their outputs can be compared side by side.

## Features

- **Side-by-side provider comparison** with three supported pairings:
  - OpenAI + GoogleAI (default)
  - OpenAI + Anthropic
  - GoogleAI + Anthropic
- **Dual document generation**:
  - **Cover letter**: plain-text output (rendered with line breaks) written in first person with a restrained, neutral, factual tone and either a target word count (`100`, `200`, `300`) or model-chosen length (`Use the best length`).
  - **Tailored CV**: HTML fragment reorganized and rephrased from a base Markdown CV to match the job description.
- **Bilingual support**: English (`src/cv-en.md`) and French (`src/cv-fr.md`).
- **Prompt customization**:
  - Optional company-specific context for the cover letter.
  - Predefined special notes selectable with checkboxes, optionally chosen separately for the cover letter and the CV (see below).
  - Optional special instructions shared between the cover letter and CV, or separate instructions for the CV.
- **Client-side form validation**: required fields are checked in the browser before anything is sent, and a full-screen modal lists everything that is missing (see below).
- **Fault isolation**: selected providers run concurrently via `Promise.allSettled()`, so a failure from one provider or document type does not block the other results.
- **Request protection**: cookie-backed CSRF protection (`csurf`) and a static shared `AUTH_TOKEN`.

## Form Validation

Required fields are validated in the browser first, so the user does not have to wait for a server response or fill the form again when something is missing.

### Required fields

| Field | Rule |
| --- | --- |
| Token | Required (whitespace-only counts as empty). |
| Company name | Required only when "Attempt to use specific information about the company" is checked. When the box is unchecked, the field is disabled and is not validated. |
| Position | Required (whitespace-only counts as empty). |
| Job description | Required (whitespace-only counts as empty). |
| Language | Must be `English` or `French`. |
| Number of words | Must be `100`, `200`, `300` (default), or `unlimited` ("Use the best length"). |

### Behavior

- The **Generate** button is never disabled. Clicking it runs the validation first:
  - If everything is valid, the form is submitted normally.
  - If a required field is missing or invalid, **no request is sent**. A full-screen modal opens and lists **all** the missing or invalid fields, one per line. The same fields are also highlighted in the form with an inline message.
- The modal can be closed with the **Close** button, the **OK** button, the close icon, or the `Escape` key. Closing it returns the user to the form (the entered values are untouched) with the focus on the first field to fix. The user can then submit again as many times as needed, without any page reload.
- Fields are also checked while the user fills the form: text fields are checked when they lose focus (and re-checked while typing once they are flagged), and radio groups are checked when the selection changes.
- Toggling the company checkbox clears any previous company error, because the requirement changes.
- The field rules are defined once in `src/validation.ts`. The server uses them directly, and they are serialized into the page (`validation-config` JSON element) for the browser script in `views/partials/scripts.ejs`. To change a rule, edit `FIELD_DESCRIPTORS` in `src/validation.ts`.
- **Server-side validation is kept as a backup**, for clients that bypass the browser script or when the Bootstrap script cannot be loaded. If invalid input reaches the server, the page is rendered with an error listing the missing or invalid fields, and no provider is called. The browser-side modal never triggers a server round-trip.

## Predefined Special Notes

The form offers a fixed set of predefined special notes as checkboxes. They are defined in code in `src/special-notes.ts`. Each note has an English title and two static texts, one in English and one in French:

| Title | English text | French text |
| --- | --- | --- |
| Be humble | Use manager in the job titles where I was Chief officer. | Utilises responsable dans les intitulés de poste où j'étais Directeur |
| Daily rate 150€ | I want to precise that my daily rate is 150€ | Je souhaite mettre en avant que mon TJM est de 150€ |
| Prefer full remote | I prefer to work fully remotely | Je préfère travailler en télétravail complet |

How they are used:

- The user can select zero or more notes.
- The selected language (English or French) decides which text version is used for every selected note.
- The selected texts are concatenated in form order (the order of the table above), without separators. If the user also enters custom guidance, that text is appended after them.
- Predefined notes follow the same logic as the special instructions:
  - By default, a single set of checkboxes is displayed. The notes selected in it are used for both the cover letter and the CV.
  - When "Use separate instructions for the CV" is checked, the checkboxes are duplicated. The first set ("Cover letter") applies to the cover letter only, and the second set ("CV") applies to the CV only. Each set is followed by its own custom guidance text.
  - When "Use separate instructions for the CV" is unchecked, the second set is hidden and disabled, and any value submitted for it is ignored by the server.
- The resulting string for each document is sent verbatim, as the special instructions, in the cover-letter prompt and in the CV prompt respectively. Without separate instructions, the CV receives the same predefined notes and shared custom text as the cover letter. With separate instructions, the CV receives its own predefined notes followed by the CV-only custom text, while the cover letter receives its own predefined notes followed by the shared custom text.
- Predefined notes do not depend on the "Add custom guidance" checkbox. That checkbox only controls the free-text fields. Likewise, "Use separate instructions for the CV" is always available and controls whether the second set of predefined notes is used. The CV-only free-text field appears only when both options are enabled.
- The construction is deterministic and depends only on the form selections. The separator between concatenated texts is the `SPECIAL_NOTES_SEPARATOR` constant in `src/special-notes.ts` (currently empty).

To add or change a predefined note, edit the `PREDEFINED_SPECIAL_NOTES` array in `src/special-notes.ts`. The form renders both sets of checkboxes from that array.

## Requirements

- Node.js 20+
- Credentials for the LLM providers you intend to use:
  - OpenAI API key
  - Anthropic API key
  - Google Cloud Application Default Credentials (ADC) and project ID for Vertex AI

## Installation

Clone the repository and install dependencies:

```bash
git clone <the-repo-url>
cd ai-resume-cover
npm install
```

## Base CV Files

Replace the candidate history in the base CV files with your own before running:

- `src/cv-en.md` — used when generating documents in English.
- `src/cv-fr.md` — used when generating documents in French.

## Configuration

### Environment Variables

- `AUTH_TOKEN` *(required)*: Static shared token that must match the token entered in the form. If unset or empty, the server starts with a warning and rejects all `POST` submissions.
- `PORT` *(optional)*: Port to listen on. Defaults to `3000`.
- `OPENAI_API_KEY`: API key for OpenAI.
- `ANTHROPIC_API_KEY`: API key for Anthropic.
- `GOOGLE_CLOUD_PROJECT` *(or `GCLOUD_PROJECT`, `GCP_PROJECT`, `CLOUDSDK_CORE_PROJECT`)*: Google Cloud project ID for GoogleAI in Vertex AI mode. If none of these variables are set, the app falls back to:
  1. `project_id` / `quota_project_id` in the ADC JSON file (`GOOGLE_APPLICATION_CREDENTIALS` or `~/.config/gcloud/application_default_credentials.json`).
  2. The active `gcloud` CLI configuration (`~/.config/gcloud/configurations/config_<active_profile>`, respecting `CLOUDSDK_CONFIG`).
- `GOOGLE_CLOUD_LOCATION` *(optional)*: Vertex AI location. Defaults to `global`.

Startup configuration warnings are logged to the console and displayed at the top of the web UI.

### Configured Models

Model identifiers are defined as constants in each provider module:

- **OpenAI** (`src/ask-openai.ts`): `gpt-6.2-sol`
- **GoogleAI / Vertex AI** (`src/ask-googleai.ts`): `gemini-4-carbon`
- **Anthropic** (`src/ask-anthropic.ts`): `claude-opus-5-5`

## Usage

Build the TypeScript sources and start the server:

```bash
PATH="./node_modules/.bin:${PATH}"
rm -rfv dist \
  && tsc \
  && node dist/index.js
```

The application listens on `http://localhost:3000` by default (or the configured `PORT`).

Open the page in a browser with cookies enabled (required for CSRF validation), fill in the job details, optionally tick predefined notes (and, if needed, enable separate instructions for the CV to pick a different set of notes for it), select a provider pair, enter your `AUTH_TOKEN`, and submit the form. If a required field is missing, a modal lists what needs to be completed (see [Form Validation](#form-validation)).

## Security Notes

- `AUTH_TOKEN` is a single shared secret intended to block casual unauthorized access, not full user authentication.
- Client-side validation is a convenience only. All required fields are validated again on the server, and the `AUTH_TOKEN` is only ever checked on the server.
- Successful CV outputs are rendered as unescaped HTML fragments without server-side HTML sanitization. Only use this application with trusted prompts and environments.

