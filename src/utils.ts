import fs from 'fs';
import os from 'os';
import path from 'path';

export function nullToEmptyString(str: string | null): string {
  if (str === null) { return "";}
  else { return str;}
}

export function nl2br(str: string): string {
  return str.replace(/(?:\r\n|\r|\n)/g, '<br>');
}

export function getAPIKey(providerName: string): string {
  if (providerName === "openai") {
    if (process.env["OPENAI_API_KEY"] === undefined) {return "";}
    else {return process.env["OPENAI_API_KEY"];}
  }
  else if (providerName === "googleai") {
    if (process.env["GOOGLEAI_API_KEY"] === undefined) {return "";}
    else {return process.env["GOOGLEAI_API_KEY"];}
  }
  else if (providerName === "anthropic") {
    if (process.env["ANTHROPIC_API_KEY"] === undefined) {return "";}
    else {return process.env["ANTHROPIC_API_KEY"];}
  }
  else {return "";}
}

export function getAuthToken(): string | null {
  const token = process.env["AUTH_TOKEN"];
  if (token === undefined || token === "") {
    // Log a warning on the server side for critical missing configuration
    console.warn("CRITICAL: AUTH_TOKEN environment variable is not set or is empty. Application security is compromised.");
    return null;
  }
  return token;
}

function getGcloudConfigDir(): string {
  const envConfigDir = process.env.CLOUDSDK_CONFIG?.trim();
  if (envConfigDir) {
    return envConfigDir;
  }
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    return path.join(appData, 'gcloud');
  }
  return path.join(os.homedir(), '.config', 'gcloud');
}

export function getGoogleCloudProject(): string | null {
  // Priority 1: Environment variables
  const envCandidates = [
    process.env.GOOGLE_CLOUD_PROJECT,
    process.env.GCLOUD_PROJECT,
    process.env.GCP_PROJECT,
    process.env.CLOUDSDK_CORE_PROJECT,
  ];
  for (const candidate of envCandidates) {
    const trimmed = candidate?.trim();
    if (trimmed) {
      return trimmed;
    }
  }

  const gcloudConfigDir = getGcloudConfigDir();

  // Priority 2: Application Default Credentials (ADC) JSON
  const adcPath =
    process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim() ||
    path.join(gcloudConfigDir, 'application_default_credentials.json');

  try {
    if (fs.existsSync(adcPath)) {
      const adcRaw = fs.readFileSync(adcPath, 'utf8');
      const parsed = JSON.parse(adcRaw);
      if (typeof parsed?.project_id === 'string' && parsed.project_id.trim()) {
        return parsed.project_id.trim();
      }
      if (typeof parsed?.quota_project_id === 'string' && parsed.quota_project_id.trim()) {
        return parsed.quota_project_id.trim();
      }
    }
  } catch {
    // Ignore unreadable or malformed ADC files and fall through to gcloud CLI config
  }

  // Priority 3: Active gcloud CLI configuration file
  try {
    let activeProfile = 'default';
    const activeConfigPath = path.join(gcloudConfigDir, 'active_config');
    if (fs.existsSync(activeConfigPath)) {
      const firstLine = fs.readFileSync(activeConfigPath, 'utf8').split(/\r?\n/)[0]?.trim();
      if (firstLine) {
        activeProfile = firstLine;
      }
    }

    if (/^[a-zA-Z0-9_-]+$/.test(activeProfile)) {
      const configFilePath = path.join(gcloudConfigDir, 'configurations', `config_${activeProfile}`);
      if (fs.existsSync(configFilePath)) {
        const configContent = fs.readFileSync(configFilePath, 'utf8');
        let inCoreSection = false;

        for (const rawLine of configContent.split(/\r?\n/)) {
          const line = rawLine.trim();
          if (!line || line.startsWith('#') || line.startsWith(';')) {
            continue;
          }
          if (line.startsWith('[') && line.endsWith(']')) {
            const section = line.slice(1, -1).trim().toLowerCase();
            inCoreSection = section === 'core';
            continue;
          }
          if (inCoreSection) {
            const match = line.match(/^project\s*=\s*(.+)$/);
            if (match && match[1]) {
              const project = match[1].trim();
              if (project) {
                return project;
              }
            }
          }
        }
      }
    }
  } catch {
    // Ignore unreadable gcloud CLI configuration files
  }

  return null;
}

export function removeMarkdownCodeBlocks(text: string): string {
  // Remove the opening code block with language name
  text = text.replace(/```[a-zA-Z]*\n/g, '');
  // Remove the closing code block
  text = text.replace(/```/g, '');
  return text;
}

